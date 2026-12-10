// Live WebAudio sound synthesizer for Day 75: NO REST (brass spin hum, hover harmonic fifth, ceramic clack).

export class LevitronAudio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.master = null;
    this.osc1 = null;
    this.osc2 = null;
    this.humGain = null;
    this.padGain = null;
  }

  toggle() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.0;
      this.master.connect(this.ctx.destination);

      this.humGain = this.ctx.createGain();
      this.humGain.gain.value = 0.0;
      this.humGain.connect(this.master);

      this.osc1 = this.ctx.createOscillator();
      this.osc1.type = 'sine';
      this.osc1.frequency.value = 110;
      this.osc1.connect(this.humGain);
      this.osc1.start();

      this.osc2 = this.ctx.createOscillator();
      this.osc2.type = 'triangle';
      this.osc2.frequency.value = 220;
      const g2 = this.ctx.createGain();
      g2.gain.value = 0.25;
      this.osc2.connect(g2);
      g2.connect(this.humGain);
      this.osc2.start();

      this.padGain = this.ctx.createGain();
      this.padGain.gain.value = 0.0;
      this.padGain.connect(this.master);
      for (const freq of [146.83, 220.0, 329.63]) {
        const o = this.ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = freq;
        const g = this.ctx.createGain();
        g.gain.value = 0.14;
        o.connect(g);
        g.connect(this.padGain);
        o.start();
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.enabled = !this.enabled;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.enabled ? 0.32 : 0.0, t, 0.04);
    return this.enabled;
  }

  update(rpm, tiltDeg, impacted) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const fBase = Math.max(45, (rpm / 60) * 4.0);
    this.osc1.frequency.setTargetAtTime(fBase, t, 0.03);
    this.osc2.frequency.setTargetAtTime(fBase * 2.0, t, 0.03);
    const alive = (!impacted && rpm > 80) ? Math.max(0, 1.0 - Math.max(0, tiltDeg - 35) / 30) : 0.0;
    this.humGain.gain.setTargetAtTime(0.18 * alive, t, 0.04);
    const stable = (!impacted && rpm >= 1045 && rpm <= 2470 && tiltDeg < 8.0) ? 1.0 : 0.0;
    this.padGain.gain.setTargetAtTime(0.14 * stable, t, 0.08);
  }

  playClack(strength = 1.0) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    for (const [freq, tau, amp] of [[1420, 0.024, 0.45], [2680, 0.016, 0.30], [615, 0.032, 0.25]]) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(amp * strength, t + 0.001);
      g.gain.exponentialRampToValueAtTime(0.0005, t + tau * 4);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + tau * 4.5);
    }
  }

  playTap() {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(1880, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.28, t + 0.001);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.06);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.07);
  }
}
