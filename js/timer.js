// Accurate wall-clock Rest Timer + Web Audio chime + Wake Lock manager

class RestTimerManager {
  constructor() {
    this.endTime = null;
    this.totalDuration = 0;
    this.label = 'Descanso';
    this.intervalId = null;
    this.onTick = null;
    this.onFinish = null;
    this.audioCtx = null;
    this.wakeLock = null;
  }

  ensureAudioContext() {
    try {
      if (!this.audioCtx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.audioCtx = new AudioCtx();
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }
    } catch (_) {
      // Ignore audio errors on restricted devices
    }
  }

  playDoneChime() {
    try {
      this.ensureAudioContext();
      if (!this.audioCtx) return;
      const ctx = this.audioCtx;
      const now = ctx.currentTime;
      const freqs = [660, 880, 1100];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);
        gain.gain.setValueAtTime(0.001, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.22, now + idx * 0.14 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.25);
      });
    } catch (_) {
      // Ignore
    }
  }

  vibrate(pattern = [220, 100, 220, 100, 320]) {
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch (_) {
      // Ignore
    }
  }

  start(seconds, label = 'Descanso') {
    const secs = Math.max(5, Math.round(Number(seconds) || 60));
    this.ensureAudioContext();
    this.totalDuration = secs;
    this.label = label;
    this.endTime = Date.now() + secs * 1000;

    if (this.intervalId) clearInterval(this.intervalId);
    this._tick();
    this.intervalId = setInterval(() => this._tick(), 250);
  }

  adjust(deltaSeconds) {
    if (!this.endTime) return;
    const remainingMs = this.endTime - Date.now();
    const newRemainingMs = Math.max(1000, remainingMs + deltaSeconds * 1000);
    this.endTime = Date.now() + newRemainingMs;
    if (newRemainingMs / 1000 > this.totalDuration) {
      this.totalDuration = Math.ceil(newRemainingMs / 1000);
    }
    this._tick();
  }

  stop() {
    this.endTime = null;
    this.totalDuration = 0;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    if (this.onTick) this.onTick(null);
  }

  isRunning() {
    return this.endTime !== null;
  }

  _tick() {
    if (!this.endTime) return;
    const remainingMs = this.endTime - Date.now();
    if (remainingMs <= 0) {
      const doneLabel = this.label;
      this.stop();
      if (this.onFinish) this.onFinish(doneLabel);
      return;
    }
    const remainingSec = Math.ceil(remainingMs / 1000);
    const pct = Math.max(0, Math.min(100, (remainingMs / (this.totalDuration * 1000)) * 100));
    if (this.onTick) {
      this.onTick({
        remainingSec,
        totalDuration: this.totalDuration,
        pct,
        label: this.label
      });
    }
  }

  async requestWakeLock() {
    try {
      if ('wakeLock' in navigator && !this.wakeLock) {
        this.wakeLock = await navigator.wakeLock.request('screen');
        this.wakeLock.addEventListener('release', () => {
          this.wakeLock = null;
        });
      }
    } catch (_) {
      // Unsupported or rejected
    }
  }

  async releaseWakeLock() {
    try {
      if (this.wakeLock) {
        await this.wakeLock.release();
        this.wakeLock = null;
      }
    } catch (_) {
      // Ignore
    }
  }
}

export const restTimer = new RestTimerManager();

export function formatSeconds(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function formatDuration(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
