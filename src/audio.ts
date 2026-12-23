export class UnderwaterAudio {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private ambientStarted = false;
  public muted = false;

  public unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = this.muted ? 0 : 0.75;
      this.gain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (!this.ambientStarted && this.ctx && this.gain) {
      this.ambientStarted = true;
      const osc = this.ctx.createOscillator();
      const sub = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth'; osc.frequency.value = 42;
      sub.type = 'sine'; sub.frequency.value = 56;
      lp.type = 'lowpass'; lp.frequency.value = 110;
      g.gain.value = 0.08;
      osc.connect(lp); sub.connect(lp); lp.connect(g); g.connect(this.gain);
      osc.start(); sub.start();
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.gain) this.gain.gain.value = m ? 0 : 0.75;
  }

  public ping(freq = 1040, duration = 0.8, vol = 0.14): void {
    if (this.muted || !this.ctx || !this.gain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.78, now + duration);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g); g.connect(this.gain);
    osc.start(now); osc.stop(now + duration);
  }

  public chime(): void {
    this.ping(587, 0.28, 0.12);
    setTimeout(() => this.ping(880, 0.42, 0.14), 120);
  }

  public powerRumble(): void {
    this.ping(85, 1.4, 0.22);
    setTimeout(() => this.ping(170, 0.9, 0.12), 200);
  }
}
