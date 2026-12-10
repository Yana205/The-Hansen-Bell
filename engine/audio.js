// Music with crossfades + one-shot SFX. A track with `warp: true` plays slightly wrong:
// detuned, wobbling speed — "reality breaking". If its url is empty it warps the clean lullaby.
export class Audio {
  constructor() { this.tracks = {}; this.current = null; this.key = null; this.warpTimer = null; this.unlocked = false; }
  setLibrary(lib) { this.lib = lib || {}; }

  resolve(key) {
    const t = this.lib[key];
    if (!t) return null;
    if (!t.url && t.warp) return { ...this.lib.lullaby, ...t, url: this.lib.lullaby?.url };
    return t;
  }

  play(key, { fade = 1.5, volume } = {}) {
    if (key === this.key && this.current) { if (volume != null) this.ramp(this.current, volume, fade); return; }
    const old = this.current;
    if (old) this.ramp(old, 0, fade, () => old.pause());
    clearInterval(this.warpTimer);
    this.key = key; this.current = null;
    const t = key && this.resolve(key);
    if (!t?.url) return;
    const a = new window.Audio(t.url);
    a.loop = t.loop !== false; a.volume = 0; a.preservesPitch = false;
    const target = volume ?? t.volume ?? 0.6;
    a.play().catch(() => {});
    this.ramp(a, target, fade);
    if (t.warp) {
      let ph = 0;
      this.warpTimer = setInterval(() => { ph += 0.13; a.playbackRate = 0.94 + Math.sin(ph) * 0.035 + (Math.random() < 0.04 ? -0.08 : 0); }, 120);
    }
    this.current = a;
  }

  sfx(key) {
    const t = this.lib[key];
    if (!t?.url) return;
    const a = new window.Audio(t.url); a.volume = t.volume ?? 1; a.play().catch(() => {});
  }

  ramp(a, to, secs, done) {
    const from = a.volume, start = performance.now(), ms = Math.max(1, secs * 1000);
    const step = (now) => {
      const k = Math.min(1, (now - start) / ms);
      a.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k < 1) requestAnimationFrame(step); else done?.();
    };
    requestAnimationFrame(step);
  }
}
