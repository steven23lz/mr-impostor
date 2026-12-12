/* ==========================================================================
   SoundEngine — Safari-Safe Synthesized Web Audio SFX & Haptics
   ========================================================================== */

export class SoundEngine {
  #ctx = null;
  #masterGain = null;
  #unlocked = false;
  #soundEnabled = true;
  #vibrationEnabled = true;

  constructor({ sound = true, vibration = true } = {}) {
    this.#soundEnabled = Boolean(sound);
    this.#vibrationEnabled = Boolean(vibration);
    this.#bindSafariUnlock();
  }

  setOptions({ sound, vibration }) {
    if (typeof sound === "boolean") this.#soundEnabled = sound;
    if (typeof vibration === "boolean") this.#vibrationEnabled = vibration;
  }

  // Explicit unlock for iOS Safari (safe to call on any user tap)
  unlock() {
    this.#ensureContext();
    if (!this.#ctx) return;
    try {
      if (this.#ctx.state === "suspended") this.#ctx.resume();
      if (!this.#unlocked) {
        const buffer = this.#ctx.createBuffer(1, 1, 22050);
        const src = this.#ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(this.#ctx.destination);
        src.start(0);
        src.onended = () => src.disconnect();
        this.#unlocked = true;
      }
    } catch {}
  }

  // iOS Safari requires AudioContext resume + silent buffer inside a user gesture
  #bindSafariUnlock() {
    const onGesture = () => {
      if (!this.#unlocked) this.unlock();
    };

    const opts = { capture: true, passive: true };
    window.addEventListener("touchstart", onGesture, opts);
    window.addEventListener("pointerdown", onGesture, opts);
    window.addEventListener("keydown", onGesture, opts);
  }

  #ensureContext() {
    if (this.#ctx) return this.#ctx;
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      this.#ctx = new AudioCtor();
      this.#masterGain = this.#ctx.createGain();
      this.#masterGain.gain.value = 1.0;
      this.#masterGain.connect(this.#ctx.destination);
    } catch {
      this.#ctx = null;
    }
    return this.#ctx;
  }

  #note({ freq, freqEnd = null, delay = 0, duration = 0.08, gain = 0.14, wave = "sine" }) {
    const ctx = this.#ctx;
    if (!ctx || !this.#masterGain) return;
    const start = ctx.currentTime + delay;
    const stop = start + duration;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, start);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), stop);
    }

    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(gain, start + Math.min(0.015, duration * 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, stop);

    osc.connect(env);
    env.connect(this.#masterGain);
    osc.start(start);
    osc.stop(stop + 0.02);
    osc.onended = () => {
      osc.disconnect();
      env.disconnect();
    };
  }

  vibrate(pattern) {
    if (!this.#vibrationEnabled) return;
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch {}
  }

  play(effect) {
    if (!this.#soundEnabled) return;
    const ctx = this.#ensureContext();
    if (!ctx) return;

    try {
      if (ctx.state === "suspended") ctx.resume();

      switch (effect) {
        case "tap":
          this.#note({ freq: 620, freqEnd: 460, duration: 0.045, gain: 0.11, wave: "triangle" });
          break;
        case "toggleOn":
          this.#note({ freq: 480, freqEnd: 720, duration: 0.07, gain: 0.11, wave: "sine" });
          break;
        case "toggleOff":
          this.#note({ freq: 600, freqEnd: 400, duration: 0.07, gain: 0.1, wave: "sine" });
          break;
        case "add":
          this.#note({ freq: 523.25, duration: 0.07, gain: 0.12, wave: "triangle" });
          this.#note({ freq: 659.25, delay: 0.055, duration: 0.09, gain: 0.12, wave: "triangle" });
          break;
        case "error":
          this.#note({ freq: 310, freqEnd: 260, duration: 0.11, gain: 0.14, wave: "sawtooth" });
          this.#note({ freq: 260, freqEnd: 210, delay: 0.12, duration: 0.14, gain: 0.14, wave: "sawtooth" });
          break;
        case "reveal":
          this.#note({ freq: 493.88, duration: 0.11, gain: 0.13, wave: "sine" });
          this.#note({ freq: 622.25, delay: 0.06, duration: 0.13, gain: 0.12, wave: "triangle" });
          this.#note({ freq: 739.99, delay: 0.12, duration: 0.2, gain: 0.13, wave: "sine" });
          break;
        case "hide":
          this.#note({ freq: 660, freqEnd: 330, duration: 0.095, gain: 0.11, wave: "sine" });
          break;
        case "next":
          this.#note({ freq: 523.25, duration: 0.075, gain: 0.12, wave: "triangle" });
          this.#note({ freq: 659.25, delay: 0.06, duration: 0.1, gain: 0.12, wave: "triangle" });
          break;
        case "tick":
          this.#note({ freq: 920, duration: 0.045, gain: 0.1, wave: "sine" });
          break;
        case "alarm":
          this.#note({ freq: 784, duration: 0.13, gain: 0.16, wave: "triangle" });
          this.#note({ freq: 622.25, delay: 0.15, duration: 0.16, gain: 0.16, wave: "triangle" });
          this.#note({ freq: 784, delay: 0.33, duration: 0.18, gain: 0.16, wave: "triangle" });
          break;
        case "elimCivilian":
          // Regretful "uh-oh!" descending trombone fall (clearly audible on phone speakers)
          this.#note({ freq: 587.33, duration: 0.16, gain: 0.16, wave: "triangle" });
          this.#note({ freq: 554.37, delay: 0.15, duration: 0.16, gain: 0.16, wave: "triangle" });
          this.#note({ freq: 523.25, delay: 0.3, duration: 0.16, gain: 0.16, wave: "triangle" });
          this.#note({ freq: 493.88, freqEnd: 415.3, delay: 0.45, duration: 0.38, gain: 0.17, wave: "sawtooth" });
          break;
        case "elimImpostor":
          // Triumphant "busted!" detective catch fanfare
          this.#note({ freq: 523.25, duration: 0.11, gain: 0.17, wave: "triangle" });
          this.#note({ freq: 659.25, delay: 0.09, duration: 0.11, gain: 0.17, wave: "triangle" });
          this.#note({ freq: 783.99, delay: 0.18, duration: 0.13, gain: 0.18, wave: "triangle" });
          this.#note({ freq: 1046.5, delay: 0.28, duration: 0.32, gain: 0.18, wave: "square" });
          break;
        case "elimMrWhite":
          // Suspenseful spy mystery stinger for Mr. White's last chance
          this.#note({ freq: 440, duration: 0.14, gain: 0.15, wave: "triangle" });
          this.#note({ freq: 622.25, delay: 0.12, duration: 0.16, gain: 0.16, wave: "triangle" });
          this.#note({ freq: 587.33, delay: 0.26, duration: 0.16, gain: 0.16, wave: "sine" });
          this.#note({ freq: 880, delay: 0.4, duration: 0.3, gain: 0.16, wave: "sine" });
          break;
        case "winCivilian":
        case "win":
          // Bright heroic major victory fanfare for Civilians
          this.#note({ freq: 523.25, duration: 0.12, gain: 0.16, wave: "triangle" });
          this.#note({ freq: 659.25, delay: 0.09, duration: 0.12, gain: 0.16, wave: "triangle" });
          this.#note({ freq: 783.99, delay: 0.18, duration: 0.14, gain: 0.17, wave: "triangle" });
          this.#note({ freq: 1046.5, delay: 0.28, duration: 0.36, gain: 0.18, wave: "sine" });
          break;
        case "winImpostor":
          // Dramatic spy-villain payoff fanfare when the Impostor escapes / wins
          this.#note({ freq: 440, duration: 0.14, gain: 0.16, wave: "sawtooth" });
          this.#note({ freq: 523.25, delay: 0.12, duration: 0.14, gain: 0.16, wave: "sawtooth" });
          this.#note({ freq: 622.25, delay: 0.24, duration: 0.16, gain: 0.17, wave: "triangle" });
          this.#note({ freq: 880, delay: 0.38, duration: 0.42, gain: 0.18, wave: "triangle" });
          this.#note({ freq: 440, delay: 0.38, duration: 0.42, gain: 0.14, wave: "sawtooth" });
          break;
        case "winMrWhite":
          // Shimmering golden mystery flourish for Mr. White victory
          this.#note({ freq: 587.33, duration: 0.11, gain: 0.16, wave: "sine" });
          this.#note({ freq: 739.99, delay: 0.09, duration: 0.12, gain: 0.16, wave: "triangle" });
          this.#note({ freq: 880, delay: 0.18, duration: 0.14, gain: 0.17, wave: "sine" });
          this.#note({ freq: 1174.66, delay: 0.29, duration: 0.38, gain: 0.18, wave: "triangle" });
          break;
        default:
          this.#note({ freq: 560, duration: 0.05, gain: 0.1, wave: "sine" });
      }
    } catch {}
  }
}
