"""Image cut-out -> untextured 3D shape with Tencent Hunyuan3D-2mini-Turbo, on the CPU, in limited RAM.

Setup (once, outside the repo; ~4 GB on disk):
  git clone --depth 1 https://github.com/Tencent/Hunyuan3D-2.git <dir>/src
  py -3.12 -m venv <dir>/venv
  <dir>/venv/Scripts/pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
  <dir>/venv/Scripts/pip install "transformers>=4.46,<4.50" "diffusers>=0.31,<0.34" einops omegaconf trimesh pymeshlab opencv-python-headless scikit-image safetensors accelerate pillow pyyaml
  Put tencent/Hunyuan3D-2mini's hunyuan3d-dit-v2-mini-turbo/{config.yaml,model.fp16.safetensors} in
  ~/.cache/hy3dgen/tencent/Hunyuan3D-2mini/hunyuan3d-dit-v2-mini-turbo/ (the .ckpt beside it is not needed).
Run:
  set HY3D_SRC=<dir>/src
  <dir>/venv/Scripts/python scripts/blender/hunyuan_shape.py <out_dir> design-refs/cast/cut/ringmaster.png [...]
then scripts/blender/cast3d.py in Blender for each output. About 9 minutes a figure on a 24-thread CPU.

The stock loader reads the whole 3.8 GB checkpoint, builds every network in float32 next to it and then
copies: ~15 GB at peak. Here the 1.1B-parameter image encoder and the DiT live in bfloat16, the
weights are copied in one tensor at a time, and only the (small) VAE stays in float32 so the surface
it extracts is clean.
"""
import gc
import json
import os
import struct
import sys
import time

sys.path.insert(0, os.environ.get('HY3D_SRC') or os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src'))
import torch
import yaml
from PIL import Image
from hy3dgen.shapegen import DegenerateFaceRemover, FaceReducer, FloaterRemover, Hunyuan3DDiTFlowMatchingPipeline
from hy3dgen.shapegen.pipelines import instantiate_from_config
from hy3dgen.shapegen.utils import smart_load_model

out_dir = sys.argv[1]
os.makedirs(out_dir, exist_ok=True)
torch.set_num_threads(max(1, (os.cpu_count() or 8) - 4))
LOW = torch.bfloat16
DTYPES = {'F16': torch.float16, 'BF16': torch.bfloat16, 'F32': torch.float32}
t0 = time.time()

config_path, ckpt_path = smart_load_model('tencent/Hunyuan3D-2mini', 'hunyuan3d-dit-v2-mini-turbo', True, 'fp16')
config = yaml.safe_load(open(config_path))


def build(part, dtype):
    torch.set_default_dtype(dtype)
    try:
        net = instantiate_from_config(config[part])
    finally:
        torch.set_default_dtype(torch.float32)
    net.eval().requires_grad_(False)
    own = net.state_dict()
    loaded = 0
    # plain reads, one tensor at a time: memory-mapped reads fault under memory pressure on Windows
    with open(ckpt_path, 'rb') as f:
        n = struct.unpack('<Q', f.read(8))[0]
        header = json.loads(f.read(n))
        base = 8 + n
        for key, info in header.items():
            if key == '__metadata__' or not key.startswith(part + '.'):
                continue
            name = key[len(part) + 1:]
            if name not in own:
                continue
            a, b = info['data_offsets']
            f.seek(base + a)
            buf = bytearray(f.read(b - a))
            t = torch.frombuffer(buf, dtype=DTYPES[info['dtype']]).reshape(info['shape']) if b > a else torch.empty(info['shape'], dtype=DTYPES[info['dtype']])
            own[name].copy_(t.to(own[name].dtype))
            del t, buf
            loaded += 1
    print(f'{part}: {loaded} of {len(own)} tensors, {dtype}', flush=True)
    gc.collect()
    return net


model = build('model', LOW)
conditioner = build('conditioner', LOW)
vae = build('vae', torch.float32)
pipe = Hunyuan3DDiTFlowMatchingPipeline(
    vae=vae, model=model, conditioner=conditioner,
    image_processor=instantiate_from_config(config['image_processor']),
    scheduler=instantiate_from_config(config['scheduler']),
    device='cpu', dtype=None,
    from_pretrained_kwargs=dict(model_path='tencent/Hunyuan3D-2mini', subfolder='hunyuan3d-dit-v2-mini-turbo', use_safetensors=True),
)
# Weights are stored in bfloat16 but every layer computes in float32: CPUs without native bf16 (this
# i9 has none) run bf16 matrix maths on a very slow fallback. Each layer's weights are widened only
# while that layer runs, so memory stays at the bf16 size.
F = torch.nn.functional


def widen(m):
    if isinstance(m, torch.nn.Linear):
        m.forward = lambda x, m=m: F.linear(x.float(), m.weight.float(), None if m.bias is None else m.bias.float())
    elif isinstance(m, torch.nn.LayerNorm):
        m.forward = lambda x, m=m: F.layer_norm(x.float(), m.normalized_shape, None if m.weight is None else m.weight.float(), None if m.bias is None else m.bias.float(), m.eps)
    elif isinstance(m, torch.nn.GroupNorm):
        m.forward = lambda x, m=m: F.group_norm(x.float(), m.num_groups, None if m.weight is None else m.weight.float(), None if m.bias is None else m.bias.float(), m.eps)
    elif isinstance(m, torch.nn.Conv2d):
        m.forward = lambda x, m=m: m._conv_forward(x.float(), m.weight.float(), None if m.bias is None else m.bias.float())
    elif isinstance(m, torch.nn.Conv1d):
        m.forward = lambda x, m=m: m._conv_forward(x.float(), m.weight.float(), None if m.bias is None else m.bias.float())
    elif isinstance(m, torch.nn.Embedding):
        m.forward = lambda x, m=m: F.embedding(x, m.weight.float(), m.padding_idx)


for net in (model, conditioner):
    net.apply(widen)
pipe.dtype = torch.float32
# the VAE runs in float32 whatever the latents arrive in
_vae_forward = pipe.vae.forward
pipe.vae.forward = lambda latents, *a, **k: _vae_forward(latents.float(), *a, **k)
pipe.enable_flashvdm(topk_mode='merge', mc_algo='mc', replace_vae=False)
print(f'loaded in {time.time() - t0:.0f}s', flush=True)

for src in sys.argv[2:]:
    name = os.path.splitext(os.path.basename(src))[0]
    im = Image.open(src).convert('RGBA')
    im.thumbnail((1024, 1024), Image.LANCZOS)
    t = time.time()
    with torch.inference_mode():
        mesh = pipe(image=im, num_inference_steps=5, octree_resolution=320, num_chunks=20000,
                    generator=torch.manual_seed(12345), output_type='trimesh')[0]
    print(f'{name}: generated in {time.time() - t:.0f}s, {len(mesh.faces)} faces', flush=True)
    mesh = FloaterRemover()(mesh)
    mesh = DegenerateFaceRemover()(mesh)
    mesh = FaceReducer()(mesh, max_facenum=80000)
    out = os.path.join(out_dir, f'{name}.glb')
    mesh.export(out)
    print(f'{name}: saved {out} ({len(mesh.faces)} faces) total {time.time() - t:.0f}s', flush=True)
    gc.collect()
