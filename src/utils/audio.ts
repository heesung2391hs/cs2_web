/**
 * CS2 Web Audio API Sound Synthesizer
 * Procedurally generates AK-47 gunfire, headshot 'dink', body hit, and reload sounds
 * without needing any external audio assets.
 */

class CS2SoundEngine {
  private ctx: AudioContext | null = null;
  private isMuted: boolean = false;
  private masterVolume: number = 0.7;

  private initContext() {
    if (!this.ctx) {
      const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioContextClass();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    return this.isMuted;
  }

  public setVolume(vol: number) {
    this.masterVolume = Math.max(0, Math.min(1, vol));
  }

  public getVolume(): number {
    return this.masterVolume;
  }

  /**
   * AK-47 Rifle Gunshot:
   * Layer 1: Sub-bass punch (thumping low-pitch drop)
   * Layer 2: White noise explosive burst (filtered gunfire crack)
   * Layer 3: Metallic bolt mechanism click
   */
  public playAK47Shot() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const master = this.ctx.createGain();
      master.gain.setValueAtTime(this.masterVolume, now);
      master.connect(this.ctx.destination);

      // Layer 1: Low-end explosive thump
      const osc = this.ctx.createOscillator();
      const oscGain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(170, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.16);

      oscGain.gain.setValueAtTime(0.85, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      osc.connect(oscGain);
      oscGain.connect(master);
      osc.start(now);
      osc.stop(now + 0.23);

      // Layer 2: Noise blast (Powder burn & supersonic crack)
      const bufferSize = this.ctx.sampleRate * 0.25;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.04));
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1200, now);
      filter.frequency.exponentialRampToValueAtTime(350, now + 0.18);
      filter.Q.setValueAtTime(1.8, now);

      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(1.0, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.002, now + 0.25);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(master);
      noise.start(now);

      // Layer 3: Mechanical click snap (AK steel bolt)
      const clickOsc = this.ctx.createOscillator();
      const clickGain = this.ctx.createGain();
      clickOsc.type = 'triangle';
      clickOsc.frequency.setValueAtTime(950, now);
      clickOsc.frequency.exponentialRampToValueAtTime(200, now + 0.035);

      clickGain.gain.setValueAtTime(0.4, now);
      clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

      clickOsc.connect(clickGain);
      clickGain.connect(master);
      clickOsc.start(now);
      clickOsc.stop(now + 0.045);
    } catch {
      // Audio autoplay policy fallback
    }
  }

  /**
   * Headshot 'Dink' Sound:
   * Crisp high-frequency metallic helmet deflection
   */
  public playDink() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const master = this.ctx.createGain();
      master.gain.setValueAtTime(this.masterVolume * 0.9, now);
      master.connect(this.ctx.destination);

      // Primary metallic ping
      const ping1 = this.ctx.createOscillator();
      const pingGain1 = this.ctx.createGain();
      ping1.type = 'sine';
      ping1.frequency.setValueAtTime(3200, now);
      ping1.frequency.exponentialRampToValueAtTime(2800, now + 0.35);

      pingGain1.gain.setValueAtTime(0.8, now);
      pingGain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      ping1.connect(pingGain1);
      pingGain1.connect(master);
      ping1.start(now);
      ping1.stop(now + 0.36);

      // Harmonic chime
      const ping2 = this.ctx.createOscillator();
      const pingGain2 = this.ctx.createGain();
      ping2.type = 'triangle';
      ping2.frequency.setValueAtTime(4950, now);

      pingGain2.gain.setValueAtTime(0.45, now);
      pingGain2.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

      ping2.connect(pingGain2);
      pingGain2.connect(master);
      ping2.start(now);
      ping2.stop(now + 0.22);
    } catch {
      // Audio fallback
    }
  }

  /**
   * Flesh / Body Hit Thud
   */
  public playBodyHit() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const master = this.ctx.createGain();
      master.gain.setValueAtTime(this.masterVolume * 0.7, now);
      master.connect(this.ctx.destination);

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(45, now + 0.1);

      gain.gain.setValueAtTime(0.6, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      osc.connect(gain);
      gain.connect(master);
      osc.start(now);
      osc.stop(now + 0.13);
    } catch {
      // Audio fallback
    }
  }

  /**
   * Weapon Reload / Bolt cycle
   */
  public playReload() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const master = this.ctx.createGain();
      master.gain.setValueAtTime(this.masterVolume * 0.6, now);
      master.connect(this.ctx.destination);

      // Mag out
      const click1 = this.ctx.createOscillator();
      const gain1 = this.ctx.createGain();
      click1.type = 'triangle';
      click1.frequency.setValueAtTime(600, now);
      click1.frequency.exponentialRampToValueAtTime(180, now + 0.08);
      gain1.gain.setValueAtTime(0.5, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      click1.connect(gain1);
      gain1.connect(master);
      click1.start(now);
      click1.stop(now + 0.1);

      // Mag in & bolt rack (delayed)
      const click2 = this.ctx.createOscillator();
      const gain2 = this.ctx.createGain();
      click2.type = 'sawtooth';
      click2.frequency.setValueAtTime(320, now + 0.2);
      click2.frequency.exponentialRampToValueAtTime(800, now + 0.3);
      gain2.gain.setValueAtTime(0.001, now);
      gain2.gain.setValueAtTime(0.55, now + 0.2);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      click2.connect(gain2);
      gain2.connect(master);
      click2.start(now + 0.2);
      click2.stop(now + 0.36);
    } catch {
      // Audio fallback
    }
  }

  /**
   * Empty Chamber Dry Click
   */
  public playEmptyClick() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1400, now);
      osc.frequency.exponentialRampToValueAtTime(400, now + 0.03);

      gain.gain.setValueAtTime(0.3 * this.masterVolume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.04);
    } catch {
      // Audio fallback
    }
  }
}

export const soundEngine = new CS2SoundEngine();
