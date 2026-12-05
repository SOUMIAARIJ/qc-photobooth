class BoothSound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    try {
      this.muted = localStorage.getItem("qc_booth_muted") === "1";
    } catch {
      // ignore
    }
  }

  init() {
    if (typeof window === "undefined") return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!this.ctx) this.ctx = new AC();
    // FIX: Browsers start AudioContext suspended until a user gesture resumes it.
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem("qc_booth_muted", this.muted ? "1" : "0");
    } catch {
      // ignore
    }
    return this.muted;
  }

  playTone(freq, type = "sine", duration = 0.1, volume = 0.08, delay = 0) {
    if (this.muted) return;
    const ctx = this.init();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + delay;
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    } catch {
      // best-effort audio only
    }
  }

  playBeep() {
    this.playTone(800, "sine", 0.08, 0.06);
  }

  playSuccess() {
    this.playTone(600, "sine", 0.1, 0.07);
    this.playTone(900, "sine", 0.15, 0.07, 0.08);
  }

  playSwipe() {
    // FIX: Original playSwipe ended in a no-op `this.ctx` reference and played nothing.
    this.playTone(440, "triangle", 0.06, 0.05);
    this.playTone(740, "triangle", 0.08, 0.05, 0.05);
  }

  playCapture() {
    this.playTone(1200, "square", 0.05, 0.05);
    this.playTone(500, "sine", 0.18, 0.07, 0.05);
  }
}

export const boothSound = new BoothSound();
