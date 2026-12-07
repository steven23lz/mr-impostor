/* ==========================================================================
   CountdownTimer (Drift-Free) & WakeLockManager
   ========================================================================== */

export class CountdownTimer {
  #intervalId = null;
  #endTime = 0;
  #remainingMs = 0;
  #lastWholeSec = -1;
  #paused = false;
  #callbacks = null;

  start(seconds, callbacks) {
    this.stop();
    const secs = Math.max(1, Number(seconds) || 30);
    this.#remainingMs = secs * 1000;
    this.#endTime = Date.now() + this.#remainingMs;
    this.#lastWholeSec = secs;
    this.#paused = false;
    this.#callbacks = callbacks;

    callbacks.onTick(secs, secs <= 5);
    this.#intervalId = setInterval(() => this.#step(), 250);
  }

  #step() {
    if (this.#paused || !this.#callbacks) return;
    this.#remainingMs = Math.max(0, this.#endTime - Date.now());
    const wholeSec = Math.ceil(this.#remainingMs / 1000);

    if (wholeSec !== this.#lastWholeSec) {
      this.#lastWholeSec = wholeSec;
      this.#callbacks.onTick(wholeSec, wholeSec <= 5);
      if (wholeSec > 0 && wholeSec <= 5) {
        this.#callbacks.onUrgent(wholeSec);
      }
    }

    if (this.#remainingMs <= 0) {
      const cb = this.#callbacks;
      this.stop();
      cb.onExpire();
    }
  }

  togglePause() {
    if (!this.#intervalId) return false;
    if (this.#paused) {
      this.#paused = false;
      this.#endTime = Date.now() + this.#remainingMs;
    } else {
      this.#paused = true;
      this.#remainingMs = Math.max(0, this.#endTime - Date.now());
    }
    return this.#paused;
  }

  stop() {
    if (this.#intervalId) {
      clearInterval(this.#intervalId);
      this.#intervalId = null;
    }
    this.#paused = false;
    this.#callbacks = null;
  }
}

export class WakeLockManager {
  #sentinel = null;
  #shouldBeActive = false;

  constructor() {
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && this.#shouldBeActive) {
        this.acquire();
      }
    });
  }

  async acquire() {
    this.#shouldBeActive = true;
    if (!("wakeLock" in navigator) || this.#sentinel) return;
    try {
      this.#sentinel = await navigator.wakeLock.request("screen");
      this.#sentinel.addEventListener("release", () => {
        this.#sentinel = null;
      });
    } catch {
      this.#sentinel = null;
    }
  }

  release() {
    this.#shouldBeActive = false;
    if (!this.#sentinel) return;
    try {
      this.#sentinel.release();
    } catch {}
    this.#sentinel = null;
  }
}
