// WebAudio Geodesic Echo Synthesizer for Day 74: FIFTH CORNER
// Plays cast-bronze modal chimes through discrete early geodesic echo taps computed per manifold.

export class GeodesicAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playStepChime(manifoldId, turnIdx) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const scale = [293.66, 329.63, 392.00, 440.00, 523.25, 587.33];
    const baseFreq = scale[turnIdx % scale.length];

    // Echo delay taps representing each manifold's geodesic path return spectrum
    let taps = [];
    if (manifoldId === 0) {
      taps = [[0.0, 0.22], [0.14, 0.09], [0.29, 0.05], [0.46, 0.03]];
    } else if (manifoldId === 1) {
      // S3: bright antipodal refocusing pulses at 0.26s and 0.52s
      taps = [[0.0, 0.22], [0.13, 0.06], [0.26, 0.16], [0.52, 0.14], [0.78, 0.08]];
    } else if (manifoldId === 2) {
      // H3: rapid airy exponential echo wash
      taps = [[0.0, 0.22], [0.10, 0.10], [0.17, 0.09], [0.24, 0.08], [0.33, 0.07], [0.43, 0.06], [0.55, 0.05], [0.69, 0.04]];
    } else {
      // Nil: shimmering helical double-arrivals
      taps = [[0.0, 0.22], [0.12, 0.09], [0.23, 0.08], [0.37, 0.07], [0.51, 0.05]];
    }

    for (const [dt, amp] of taps) {
      const t0 = now + dt;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(amp * 0.45, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.75);
      g.connect(ctx.destination);

      for (const ratio of [1.0, 1.50, 2.0]) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(baseFreq * ratio, t0);
        const og = ctx.createGain();
        og.gain.value = ratio === 1.0 ? 0.65 : (ratio === 1.5 ? 0.25 : 0.18);
        osc.connect(og);
        og.connect(g);
        osc.start(t0);
        osc.stop(t0 + 0.80);
      }
    }
  }
}
