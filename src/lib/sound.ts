import { stage, stageEvents } from './store'

/**
 * Procedural sound design — everything is synthesised with Web Audio, no files:
 *  · a slightly broken music box playing a minor-key waltz
 *  · a low, breathing drone under it
 *  · an electrical clunk + buzz whenever the lights black out
 *  · a velvet whoosh when the curtains part
 * The music box pans with the camera and sags (slower, flatter) the deeper
 * the visitor scrolls. Sound is strictly opt-in: nothing plays until the
 * visitor presses the toggle.
 */

/** Set to `true` once the custom audio is ready to re-enable sound and its toggle. */
export const SOUND_ENABLED = false

const KEY = 'elan-sound-v1'
type Listener = (on: boolean) => void

// [midi note, beats] — 0 is a rest. A minor waltz with a few notes that land wrong.
const MELODY: [number, number][] = [
  [76, 2], [69, 1], [72, 1], [71, 1], [69, 1],
  [76, 2], [69, 1], [74, 1], [72, 1], [71, 1],
  [76, 2], [68, 1], [71, 1], [69, 1], [68, 1],
  [69, 3], [0, 3],
  [72, 2], [64, 1], [69, 1], [67, 1], [65, 1],
  [64, 2], [63, 1], [64, 1], [71, 1], [68, 1],
  [69, 3], [0, 3],
]
const BASS = [57, 57, 52, 52, 57, 57, 52, 57, 53, 52, 52, 57]

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12)

class SoundEngine {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private boxBus!: GainNode
  private pan!: StereoPannerNode
  private reverb!: ConvolverNode
  private droneGain!: GainNode
  private timer = 0
  private step = 0
  private nextTime = 0
  private bar = 0
  private listeners = new Set<Listener>()
  private decay = 0
  on = false

  constructor() {
    stageEvents.addEventListener('blackout', () => this.blackout())
    stageEvents.addEventListener('curtain', () => this.whoosh())
    stageEvents.addEventListener('bulb', () => this.tick())
    stageEvents.addEventListener('surge', () => this.surge())
  }

  get preferred() {
    if (!SOUND_ENABLED) return false
    try {
      return localStorage.getItem(KEY) === 'on'
    } catch {
      return false
    }
  }

  subscribe(fn: Listener) {
    this.listeners.add(fn)
    return () => void this.listeners.delete(fn)
  }

  /** 0 at the top of the page → 1 at the bottom; the music box winds down with it */
  setDecay(p: number) {
    this.decay = Math.max(0, Math.min(1, p))
  }

  async toggle(force?: boolean) {
    if (!SOUND_ENABLED) return
    const next = force ?? !this.on
    if (next) await this.start()
    else this.stop()
    try {
      localStorage.setItem(KEY, next ? 'on' : 'off')
    } catch {
      /* ignore */
    }
  }

  private build() {
    const ctx = new AudioContext()
    this.ctx = ctx
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -18
    comp.ratio.value = 4
    comp.connect(ctx.destination)
    this.master = ctx.createGain()
    this.master.gain.value = 0
    this.master.connect(comp)

    // generated hall reverb: stereo noise with an exponential tail
    this.reverb = ctx.createConvolver()
    const len = Math.floor(ctx.sampleRate * 3.2)
    const ir = ctx.createBuffer(2, len, ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c)
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2)
    }
    this.reverb.buffer = ir
    const wet = ctx.createGain()
    wet.gain.value = 0.42
    this.reverb.connect(wet).connect(this.master)

    // music box bus → pan → dry + reverb
    this.boxBus = ctx.createGain()
    this.boxBus.gain.value = 0.5
    this.pan = ctx.createStereoPanner()
    this.boxBus.connect(this.pan)
    this.pan.connect(this.master)
    this.pan.connect(this.reverb)

    // drone: two detuned saws through a low filter, breathing slowly
    this.droneGain = ctx.createGain()
    this.droneGain.gain.value = 0.05
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 190
    lp.Q.value = 0.8
    lp.connect(this.droneGain).connect(this.master)
    this.droneGain.connect(this.reverb)
    for (const f of [55, 55.35, 82.6]) {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = f
      const g = ctx.createGain()
      g.gain.value = f > 60 ? 0.25 : 0.5
      o.connect(g).connect(lp)
      o.start()
    }
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.07
    const lfoAmt = ctx.createGain()
    lfoAmt.gain.value = 0.025
    lfo.connect(lfoAmt).connect(this.droneGain.gain)
    lfo.start()
  }

  private async start() {
    if (!this.ctx) this.build()
    const ctx = this.ctx!
    await ctx.resume()
    this.on = true
    this.master.gain.cancelScheduledValues(ctx.currentTime)
    this.master.gain.setTargetAtTime(0.75, ctx.currentTime, 0.6)
    this.nextTime = ctx.currentTime + 0.1
    window.clearInterval(this.timer)
    this.timer = window.setInterval(() => this.schedule(), 40)
    this.listeners.forEach((l) => l(true))
  }

  private stop() {
    if (!this.ctx) return
    const ctx = this.ctx
    this.on = false
    this.master.gain.setTargetAtTime(0, ctx.currentTime, 0.25)
    window.clearInterval(this.timer)
    window.setTimeout(() => !this.on && ctx.suspend(), 1200)
    this.listeners.forEach((l) => l(false))
  }

  /** look-ahead scheduler: queue every note that starts within the next 0.25s */
  private schedule() {
    const ctx = this.ctx!
    this.pan.pan.setTargetAtTime(Math.max(-0.8, Math.min(0.8, -stage.look * 0.7)), ctx.currentTime, 0.2)
    const beat = 0.44 * (1 + this.decay * 0.45)
    while (this.nextTime < ctx.currentTime + 0.25) {
      const [note, beats] = MELODY[this.step]
      if (note) this.tine(midiHz(note), this.nextTime)
      // bass on the downbeat of each 3/4 bar
      const beatIndex = MELODY.slice(0, this.step).reduce((n, [, b]) => n + b, 0)
      if (beatIndex % 3 === 0) {
        this.tine(midiHz(BASS[this.bar % BASS.length]), this.nextTime, 0.45)
        this.bar++
      }
      this.nextTime += beats * beat * (1 + (Math.random() - 0.5) * 0.06) // a worn mechanism never keeps time
      this.step = (this.step + 1) % MELODY.length
    }
  }

  /** a music-box tine: bright inharmonic partials, instant attack, long decay, slightly out of tune */
  private tine(freq: number, at: number, level = 0.32) {
    const ctx = this.ctx!
    const sag = Math.pow(2, (-this.decay * 90 + (Math.random() - 0.5) * 18) / 1200)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(level, at + 0.004)
    g.gain.exponentialRampToValueAtTime(0.0008, at + 2.2)
    g.connect(this.boxBus)
    for (const [mult, amp] of [[1, 1], [2.01, 0.28], [3.98, 0.12], [5.43, 0.05]] as const) {
      const o = ctx.createOscillator()
      o.type = 'sine'
      o.frequency.value = freq * mult * sag
      const og = ctx.createGain()
      og.gain.value = amp
      o.connect(og).connect(g)
      o.start(at)
      o.stop(at + 2.3)
    }
  }

  private noise(duration: number) {
    const ctx = this.ctx!
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duration), ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    const src = ctx.createBufferSource()
    src.buffer = buf
    return src
  }

  private blackout() {
    if (!this.on || !this.ctx) return
    const ctx = this.ctx
    const t = ctx.currentTime
    // relay clunk
    const clunk = this.noise(0.12)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 380
    const cg = ctx.createGain()
    cg.gain.setValueAtTime(0.9, t)
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.12)
    clunk.connect(lp).connect(cg).connect(this.master)
    clunk.start(t)
    // mains buzz that stutters with the lights, then dies
    const buzz = ctx.createOscillator()
    buzz.type = 'sawtooth'
    buzz.frequency.value = 100
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 900
    bp.Q.value = 3
    const bg = ctx.createGain()
    bg.gain.setValueAtTime(0, t)
    for (const [k, v] of [[0.02, 0.14], [0.4, 0.02], [0.45, 0.12], [0.75, 0.01], [0.8, 0.1], [1.15, 0]] as const) bg.gain.linearRampToValueAtTime(v, t + k)
    buzz.connect(bp).connect(bg).connect(this.master)
    bg.connect(this.reverb)
    buzz.start(t)
    buzz.stop(t + 1.2)
    // the music box falters for a moment
    this.boxBus.gain.cancelScheduledValues(t)
    this.boxBus.gain.setValueAtTime(0.5, t)
    this.boxBus.gain.linearRampToValueAtTime(0.08, t + 0.1)
    this.boxBus.gain.linearRampToValueAtTime(0.5, t + 1.6)
  }

  /** the high-striker's bell, rung by nobody: a struck brass bell, far off, `level` 0..1 */
  bell(level = 1) {
    if (!this.on || !this.ctx) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.12 * level, t + 0.003)
    g.gain.exponentialRampToValueAtTime(0.0005, t + 2.6)
    g.connect(this.master)
    g.connect(this.reverb)
    // a bell's partials: hum, prime, tierce, quint, nominal
    for (const [f, a] of [[0.5, 0.5], [1, 1], [1.19, 0.45], [1.5, 0.3], [2, 0.5], [2.74, 0.2]] as const) {
      const o = ctx.createOscillator()
      o.frequency.value = 1180 * f
      const og = ctx.createGain()
      og.gain.value = a
      o.connect(og).connect(g)
      o.start(t)
      o.stop(t + 2.7)
    }
  }

  /** a firework far off: a thud, then crackle */
  firework() {
    if (!this.on || !this.ctx) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const sub = ctx.createOscillator()
    sub.frequency.setValueAtTime(120, t)
    sub.frequency.exponentialRampToValueAtTime(40, t + 0.4)
    const sg = ctx.createGain()
    sg.gain.setValueAtTime(0.3, t)
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.5)
    sub.connect(sg).connect(this.master)
    sub.start(t)
    sub.stop(t + 0.55)
    const n = this.noise(1.2)
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 2500
    const ng = ctx.createGain()
    ng.gain.setValueAtTime(0.0001, t)
    ng.gain.linearRampToValueAtTime(0.08, t + 0.35)
    ng.gain.exponentialRampToValueAtTime(0.001, t + 1.2)
    n.connect(hp).connect(ng).connect(this.reverb)
    n.start(t)
  }

  scare() {
    if (!this.on || !this.ctx) return
    const ctx = this.ctx
    const t = ctx.currentTime
    // Sudden cold breath / ghostly whisper sweep
    const noise = this.noise(0.7)
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(1200, t)
    bp.frequency.exponentialRampToValueAtTime(300, t + 0.7)
    bp.Q.value = 3.5
    const ng = ctx.createGain()
    ng.gain.setValueAtTime(0.35, t)
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.7)
    noise.connect(bp).connect(ng).connect(this.master)
    ng.connect(this.reverb)
    noise.start(t)

    // Deep sub-bass pulse
    const sub = ctx.createOscillator()
    sub.type = 'sine'
    sub.frequency.setValueAtTime(90, t)
    sub.frequency.exponentialRampToValueAtTime(45, t + 0.6)
    const sg = ctx.createGain()
    sg.gain.setValueAtTime(0.4, t)
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.6)
    sub.connect(sg).connect(this.master)
    sub.start(t)
    sub.stop(t + 0.65)
  }

  /** a tungsten filament catching: a tiny dry click */
  private tick() {
    if (!this.on || !this.ctx) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const src = this.noise(0.03)
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 2200 + Math.random() * 1800
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.16, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.03)
    src.connect(hp).connect(g).connect(this.master)
    src.start(t)
  }

  /** the house lights coming up: a low relay thump and a mains hum that swells and dies */
  private surge() {
    if (!this.on || !this.ctx) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const thump = ctx.createOscillator()
    thump.type = 'sine'
    thump.frequency.setValueAtTime(90, t)
    thump.frequency.exponentialRampToValueAtTime(38, t + 0.4)
    const tg = ctx.createGain()
    tg.gain.setValueAtTime(0.5, t)
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.5)
    thump.connect(tg).connect(this.master)
    thump.start(t)
    thump.stop(t + 0.55)
    const hum = ctx.createOscillator()
    hum.type = 'sawtooth'
    hum.frequency.value = 50
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 400
    bp.Q.value = 2
    const hg = ctx.createGain()
    hg.gain.setValueAtTime(0, t)
    hg.gain.linearRampToValueAtTime(0.09, t + 0.25)
    hg.gain.linearRampToValueAtTime(0, t + 1.6)
    hum.connect(bp).connect(hg).connect(this.master)
    hg.connect(this.reverb)
    hum.start(t)
    hum.stop(t + 1.7)
  }

  private whoosh() {
    if (!this.on || !this.ctx) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const src = this.noise(3.4)
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.value = 0.9
    bp.frequency.setValueAtTime(260, t)
    bp.frequency.exponentialRampToValueAtTime(1400, t + 1.6)
    bp.frequency.exponentialRampToValueAtTime(320, t + 3.3)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.22, t + 1.2)
    g.gain.linearRampToValueAtTime(0, t + 3.3)
    src.connect(bp).connect(g).connect(this.master)
    g.connect(this.reverb)
    src.start(t)
  }
}

export const sound = new SoundEngine()
