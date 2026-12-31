const MUTE_KEY = 'mamena_burger_muted_v1';

const BGM_VOLUME = 0.32;
const GET_VOLUME = 0.3;
const CAT_VOLUME = 0.34;
const PROCEDURAL_SCALE = 0.52;

type SoundSampleKey = 'bgm' | 'get' | 'cat';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private seGain: GainNode | null = null;

  private buffers = new Map<SoundSampleKey, AudioBuffer>();
  private loading = new Map<SoundSampleKey, Promise<AudioBuffer | null>>();
  private bgmSource: AudioBufferSourceNode | null = null;
  private bgmPlaying = false;
  private bgmWantPlay = false;

  private muted = false;
  private unlocked = false;
  private lastStepAt = 0;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  private getAudioUrl(file: string): string {
    return `${import.meta.env.BASE_URL}assets/audio/${file}`;
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 1;
      master.connect(ctx.destination);

      const bgmGain = ctx.createGain();
      bgmGain.gain.value = BGM_VOLUME;
      bgmGain.connect(master);

      const seGain = ctx.createGain();
      seGain.gain.value = 1;
      seGain.connect(master);

      this.ctx = ctx;
      this.masterGain = master;
      this.bgmGain = bgmGain;
      this.seGain = seGain;
      return ctx;
    } catch {
      return null;
    }
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      if (!this.unlocked) {
        // 1-sample silent buffer for iOS Safari / mobile Chrome audio unlock
        const silent = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = silent;
        src.connect(ctx.destination);
        src.start(0);
        this.unlocked = true;
      }
    } catch {
      // Ignore mobile autoplay restriction errors until next tap
    }

    void this.preloadAll();

    if (this.bgmWantPlay && !this.bgmPlaying) {
      this.startBgmInternal();
    }
  }

  public async preloadAll(): Promise<void> {
    await Promise.all([
      this.loadSample('get', 'get.mp3'),
      this.loadSample('cat', 'cat.mp3'),
      this.loadSample('bgm', 'bgm.mp3'),
    ]);
    if (this.bgmWantPlay && !this.bgmPlaying) {
      this.startBgmInternal();
    }
  }

  private loadSample(key: SoundSampleKey, filename: string): Promise<AudioBuffer | null> {
    const existing = this.buffers.get(key);
    if (existing) return Promise.resolve(existing);
    const pending = this.loading.get(key);
    if (pending) return pending;

    const ctx = this.ensureContext();
    if (!ctx) return Promise.resolve(null);

    const p = fetch(this.getAudioUrl(filename))
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((arr) => ctx.decodeAudioData(arr))
      .then((buf) => {
        this.buffers.set(key, buf);
        return buf;
      })
      .catch((err) => {
        console.warn(`[soundEngine] failed loading ${filename}:`, err);
        return null;
      });

    this.loading.set(key, p);
    return p;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.02);
    }
    return this.muted;
  }

  public startBgm(): void {
    this.bgmWantPlay = true;
    this.unlock();
    this.startBgmInternal();
  }

  private startBgmInternal(): void {
    if (!this.bgmWantPlay || this.bgmPlaying) return;
    const ctx = this.ensureContext();
    const buf = this.buffers.get('bgm');
    if (!ctx || !buf || !this.bgmGain) return;

    try {
      this.stopBgmNode();
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(this.bgmGain);
      src.start(0);
      this.bgmSource = src;
      this.bgmPlaying = true;
    } catch {
      this.bgmPlaying = false;
    }
  }

  private stopBgmNode(): void {
    if (this.bgmSource) {
      try {
        this.bgmSource.stop();
        this.bgmSource.disconnect();
      } catch {
        // ignore
      }
      this.bgmSource = null;
    }
    this.bgmPlaying = false;
  }

  public stopBgm(): void {
    this.bgmWantPlay = false;
    this.stopBgmNode();
  }

  private playSample(key: 'get' | 'cat', volume: number): boolean {
    if (this.muted) return true;
    const ctx = this.ensureContext();
    const buf = this.buffers.get(key);
    if (!ctx || !buf || !this.seGain) return false;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = volume;
      src.connect(g);
      g.connect(this.seGain);
      src.start(0);
      return true;
    } catch {
      return false;
    }
  }

  public playGet(): void {
    if (!this.playSample('get', GET_VOLUME)) {
      this.playToneSequence([587.3, 880], 0.08, 'triangle', 0.28);
    }
  }

  public playCatMeow(): void {
    if (!this.playSample('cat', CAT_VOLUME)) {
      // Friendly Web Audio meow fallback only if cat.mp3 failed to load
      this.playSynthMeow();
    }
  }

  private playSynthMeow(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.seGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(790, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(460, now + 0.34);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28 * PROCEDURAL_SCALE, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    osc.connect(gain);
    gain.connect(this.seGain);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  private playToneSequence(
    freqs: number[],
    stepDur: number,
    type: OscillatorType,
    peakVol: number,
  ): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.seGain) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const vol = peakVol * PROCEDURAL_SCALE;
    const start = ctx.currentTime;
    freqs.forEach((f, idx) => {
      const t0 = start + idx * stepDur;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.014);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + stepDur * 1.15);
      osc.connect(g);
      g.connect(this.seGain!);
      osc.start(t0);
      osc.stop(t0 + stepDur * 1.2);
    });
  }

  private playFilteredNoise(duration: number, centerHz: number, peakVol: number): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.seGain) return;

    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      ch[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = centerHz;
    filter.Q.value = 1.6;

    const g = ctx.createGain();
    const now = ctx.currentTime;
    const vol = peakVol * PROCEDURAL_SCALE;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.seGain);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public playStep(): void {
    const now = performance.now();
    if (now - this.lastStepAt < 230) return;
    this.lastStepAt = now;
    this.playToneSequence([185 + Math.random() * 35], 0.04, 'sine', 0.12);
  }

  public playClick(): void {
    this.playToneSequence([620], 0.05, 'triangle', 0.2);
  }

  public playFryStart(): void {
    this.playFilteredNoise(0.26, 2200, 0.22);
  }

  public playFryDone(): void {
    // Friendly "Pi-pi-pi!" fryer ready chime
    this.playToneSequence([987.7, 1174.6, 1318.5], 0.075, 'triangle', 0.25);
  }

  public playGrillStart(): void {
    this.playFilteredNoise(0.28, 1500, 0.22);
  }

  public playGrillDone(): void {
    this.playToneSequence([659.2, 880], 0.08, 'triangle', 0.24);
  }

  public playAssemble(): void {
    this.playToneSequence([523.2, 659.2, 784], 0.065, 'sine', 0.24);
  }

  public playPour(): void {
    this.playFilteredNoise(0.22, 1100, 0.18);
    this.playToneSequence([440, 587.3], 0.07, 'sine', 0.2);
  }

  public playOrderTaken(): void {
    this.playToneSequence([587.3, 784], 0.07, 'triangle', 0.24);
  }

  public playRegisterOk(): void {
    this.playToneSequence([784, 1046.5, 1318.5], 0.075, 'triangle', 0.26);
  }

  public playRegisterRetry(): void {
    this.playToneSequence([440, 392], 0.09, 'sine', 0.2);
  }

  public playClean(): void {
    this.playToneSequence([698.4, 880, 1046.5], 0.065, 'sine', 0.22);
  }

  public playWake(): void {
    this.playToneSequence([523.2, 740], 0.075, 'triangle', 0.22);
  }

  public playPurr(): void {
    this.playToneSequence([330, 392, 493.8], 0.09, 'sine', 0.2);
  }

  public playBow(): void {
    this.playToneSequence([440, 554.3], 0.08, 'triangle', 0.2);
  }

  public playLastOrder(): void {
    this.playToneSequence([587.3, 659.2, 784, 1046.5], 0.11, 'triangle', 0.28);
  }

  public playFinish(): void {
    this.playToneSequence([523.2, 659.2, 784, 1046.5, 1318.5], 0.11, 'triangle', 0.3);
  }
}

export const soundEngine = new SoundEngine();
