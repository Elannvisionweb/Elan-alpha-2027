import * as THREE from 'three'

/**
 * Whether the GPU has finished everything queued so far, asked without waiting (a WebGL2 fence, polled each frame).
 * Shader compiles finish on the GPU process after the calls that cause them return, so a warm-up is only done once this
 * says so. WebGL1: reports done at once.
 */
export function gpuFence(gl: THREE.WebGLRenderer): () => boolean {
  const c = gl.getContext() as WebGL2RenderingContext
  if (typeof c.fenceSync !== 'function') return () => true
  const f = c.fenceSync(c.SYNC_GPU_COMMANDS_COMPLETE, 0)
  c.flush()
  let done = !f
  return () => {
    if (done) return true
    const r = c.clientWaitSync(f!, 0, 0)
    if (r === c.ALREADY_SIGNALED || r === c.CONDITION_SATISFIED || r === c.WAIT_FAILED) {
      done = true
      c.deleteSync(f)
    }
    return done
  }
}

/**
 * The extensions three.js asks for lazily, asked for now. Each first `getExtension` is a synchronous round trip to the
 * GPU process: asked right after a batch of compiles had been queued (the anisotropy check in the first render-target
 * set-up), it waited ~390 ms on an Intel UHD behind the driver translating every shader (measured 2026-12-26).
 */
export function askExtensions(gl: THREE.WebGLRenderer) {
  for (const name of ['KHR_parallel_shader_compile', 'EXT_texture_filter_anisotropic', 'EXT_color_buffer_float', 'EXT_color_buffer_half_float', 'OES_texture_float_linear', 'EXT_float_blend', 'WEBGL_multi_draw', 'EXT_clip_control', 'WEBGL_render_shared_exponent']) gl.extensions.has(name)
  gl.capabilities.getMaxAnisotropy()
}

/**
 * three.js's `compileAsync` without its blocking polls. three asks every pending program `COMPLETION_STATUS_KHR`
 * every 10 ms from the first moment: each ask is a synchronous round trip to the GPU process, which is busy
 * translating the very shaders just queued, so each waited behind that queue (461 asks, 1.15 s of main thread on an
 * Intel UHD, up to 381 ms for one). Here nothing is asked until a fence says the GPU process has worked through the
 * queue, then one program per check (they finish roughly in order). The programs and their keys are three's own
 * (`compile`), so nothing drawn differs.
 */
export function compileQuiet(gl: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera, target: THREE.Scene | null = null): Promise<void> {
  let pending: Set<THREE.Material>
  try {
    pending = gl.compile(scene, camera, target) as unknown as Set<THREE.Material>
  } catch {
    return Promise.resolve()
  }
  const drained = gpuFence(gl)
  const props = gl.properties
  return new Promise((resolve) => {
    const check = () => {
      if (drained()) {
        for (const m of pending) {
          const program = (props.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram
          if (program === undefined || program.isReady()) pending.delete(m)
          else break
        }
        if (!pending.size) return resolve()
      }
      window.setTimeout(check, 10)
    }
    check()
  })
}
