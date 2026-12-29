/* ============================================================================
 * js/sound.js
 * Efeitos sonoros leves via Web Audio API (sem arquivos externos).
 * ============================================================================ */
(function (global) {
  'use strict';

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    tone(freq, dur, type = 'triangle', vol = 0.08, slideTo = null, delay = 0) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + dur);
      }
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    click() {
      this.tone(520, 0.055, 'triangle', 0.05, 680);
    }

    step() {
      this.tone(160, 0.045, 'sine', 0.028, 110);
    }

    slash() {
      this.tone(440, 0.09, 'sawtooth', 0.06, 140);
      this.tone(760, 0.06, 'triangle', 0.04, 240, 0.03);
    }

    hit(isCrit = false, eff = 1) {
      if (eff === 0) {
        this.tone(220, 0.14, 'sine', 0.05, 190);
        return;
      }
      if (isCrit) {
        this.tone(280, 0.08, 'square', 0.08, 110);
        this.tone(660, 0.14, 'triangle', 0.08, 980, 0.04);
        this.tone(880, 0.18, 'triangle', 0.07, 1320, 0.09);
      } else if (eff >= 2) {
        this.tone(240, 0.09, 'sawtooth', 0.08, 120);
        this.tone(560, 0.12, 'triangle', 0.07, 820, 0.05);
      } else {
        this.tone(200, 0.09, 'square', 0.055, 95);
      }
    }

    slimeHop() {
      this.tone(260, 0.07, 'sine', 0.03, 410);
    }

    orbThrow() {
      this.tone(360, 0.16, 'sine', 0.05, 760);
    }

    orbShake() {
      this.tone(320, 0.08, 'triangle', 0.06, 220);
    }

    captureSuccess() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => this.tone(n, 0.16, 'triangle', 0.08, null, i * 0.09));
    }

    captureFail() {
      this.tone(300, 0.14, 'sawtooth', 0.05, 160);
      this.tone(200, 0.2, 'sawtooth', 0.045, 110, 0.12);
    }

    levelUp() {
      const notes = [440, 554.37, 659.25, 880, 1108.73];
      notes.forEach((n, i) => this.tone(n, 0.18, 'triangle', 0.085, null, i * 0.075));
    }

    heal() {
      this.tone(440, 0.12, 'sine', 0.06, 660);
      this.tone(660, 0.16, 'sine', 0.06, 880, 0.09);
    }

    coin() {
      this.tone(987.77, 0.075, 'triangle', 0.075);
      this.tone(1318.51, 0.16, 'triangle', 0.08, null, 0.06);
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }
  }

  global.Sound = new SoundEngine();
})(window);
