// Music channel (one track at a time, crossfaded) + one-shot SFX.
// A library entry is either a file { url, loop, volume } or a synth { synth: 'musicbox'|'bell'|'heartbeat'|'drip' }.
// Synths are generated in the browser so the game has sound before real recordings exist; give an entry a `url` to replace one.
// `warp: true` plays the track slightly wrong (detuned, wobbling) — reality breaking.

const MELODY = [ // original lullaby, A minor, 3/4. [midi, beats]; 0 = rest
  [76, 1], [72, 1], [69, 1], [71, 1], [72, 1], [74, 1], [72, 1], [71, 1], [69, 1], [64, 3],
  [65, 1], [69, 1], [72, 1], [76, 1], [74, 1], [72, 1], [71, 1], [68, 1], [71, 1], [69, 3],
  [72, 1], [76, 1], [79, 1], [77, 1], [76, 1], [74, 1], [72, 2], [71, 1], [69, 3],
  [65, 1], [64, 1], [62, 1], [64, 2], [68, 1], [69, 3], [0, 3],
];
const BASS = { 0: 45, 3: 52, 6: 45, 9: 40, 12: 41, 15: 45, 18: 40, 21: 45, 24: 45, 27: 41, 30: 40, 33: 45, 36: 38, 39: 40, 42: 45 };
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

export class Audio {
  constructor() { this.lib = {}; this.key = null; this.cur = null; this.files = new Set(); this.muted = localStorage.getItem('hansen-muted') === '1'; }

  setMuted(m) {
    this.muted = m; localStorage.setItem('hansen-muted', m ? '1' : '0');
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
    for (const a of this.files) a.muted = m;
  }
  setLibrary(lib) { this.lib = lib || {}; }

  unlock() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      this.ctx = new C(); this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.9; this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  // ---------- music ----------
  play(key, { fade = 1.5, volume } = {}) {
    if (key === this.key && this.cur) { if (volume != null) this.cur.setVolume(volume, fade); return; }
    this.cur?.stop(fade);
    this.key = key; this.cur = null;
    const t = key && this.lib[key];
    if (!t) return;
    const vol = volume ?? t.volume ?? 0.6;
    if (t.url) this.cur = this.fileTrack(t, vol, fade);
    else if (t.synth && this.ctx) this.cur = this.synthTrack(t, vol, fade);
  }

  stopNow() { this.cur?.stop(0); this.cur = null; this.key = null; }   // cut mid-beat

  fileTrack(t, vol, fade) {
    const a = new window.Audio(t.url); a.loop = t.loop !== false; a.volume = 0; a.preservesPitch = false; a.muted = this.muted; this.files.add(a);
    a.play().catch(() => {});
    const ramp = (to, secs, done) => {
      const from = a.volume, t0 = performance.now(), ms = Math.max(1, secs * 1000);
      const step = (now) => { const k = Math.min(1, (now - t0) / ms); a.volume = Math.max(0, Math.min(1, from + (to - from) * k)); k < 1 ? requestAnimationFrame(step) : done?.(); };
      requestAnimationFrame(step);
    };
    ramp(vol, fade);
    let wob; if (t.warp) { let ph = 0; wob = setInterval(() => { ph += 0.13; a.playbackRate = 0.94 + Math.sin(ph) * 0.035; }, 120); }
    const end = () => { a.pause(); this.files.delete(a); };
    return { setVolume: (v, f) => ramp(v, f), stop: (f) => { clearInterval(wob); if (!f) return end(); ramp(0, f, end); } };
  }

  synthTrack(t, vol, fade) {
    const ctx = this.ctx, out = ctx.createGain();
    out.gain.setValueAtTime(0, ctx.currentTime); out.gain.linearRampToValueAtTime(vol, ctx.currentTime + Math.max(0.01, fade));
    out.connect(this.master);
    let next = ctx.currentTime + 0.1, i = 0, beat = 0, alive = true;
    const loop = t.loop !== false;
    const schedule = () => {
      if (!alive) return;
      while (next < ctx.currentTime + 0.3) {
        if (t.synth === 'musicbox') {
          const spb = 60 / (t.bpm ?? 76) * (t.warp ? 1 + Math.sin(beat * 0.7) * 0.06 : 1);
          if (i >= MELODY.length) { if (!loop) return; i = 0; beat = 0; }
          const [m, len] = MELODY[i];
          const detune = t.warp ? (Math.sin(beat * 1.3) * 28 + (Math.random() - 0.5) * 30) : 0;
          if (m) pluck(ctx, out, hz(m), next, 1.6, 0.32, detune);
          if (BASS[beat] != null) pluck(ctx, out, hz(BASS[beat]), next, 2.4, 0.16, detune);
          next += len * spb; beat += len; i++;
        } else if (t.synth === 'heartbeat') {
          thump(ctx, out, next, 1); thump(ctx, out, next + 0.28, 0.7);
          next += 60 / (t.bpm ?? 62);
          if (!loop) { alive = false; return; }
        } else { alive = false; return; }
      }
    };
    schedule(); const timer = setInterval(schedule, 60);
    return {
      setVolume: (v, f) => out.gain.linearRampToValueAtTime(v, ctx.currentTime + Math.max(0.01, f)),
      stop: (f) => {
        alive = false; clearInterval(timer);
        const now = ctx.currentTime; out.gain.cancelScheduledValues(now); out.gain.setValueAtTime(out.gain.value, now);
        out.gain.linearRampToValueAtTime(0, now + Math.max(0.005, f)); setTimeout(() => out.disconnect(), (f + 0.1) * 1000 + 3000);
      },
    };
  }

  // ---------- one-shots ----------
  sfx(key) {
    const t = this.lib[key]; if (!t) return;
    if (t.url) { if (this.muted) return; const a = new window.Audio(t.url); a.volume = t.volume ?? 1; a.play().catch(() => {}); return; }
    if (!this.ctx) return;
    const out = this.ctx.createGain(); out.gain.value = t.volume ?? 1; out.connect(this.master);
    const now = this.ctx.currentTime + 0.02;
    if (t.synth === 'bell') bell(this.ctx, out, now);
    else if (t.synth === 'drip') drip(this.ctx, out, now);
    else if (t.synth === 'musicbox') MELODY.slice(0, 4).reduce((tt, [m, l]) => (pluck(this.ctx, out, hz(m), tt, 1.4, 0.3), tt + l * 0.8), now);
    setTimeout(() => out.disconnect(), 9000);
  }
}

// ---------- instruments ----------
function pluck(ctx, out, f, t, decay, amp, detune = 0) {   // music-box tine: bright attack, ringing partials
  const g = ctx.createGain(); g.connect(out);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + decay);
  for (const [mult, a] of [[1, 1], [2.0, 0.28], [3.01, 0.12], [5.4, 0.05]]) {
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f * mult; o.detune.value = detune; og.gain.value = a;
    o.connect(og); og.connect(g); o.start(t); o.stop(t + decay + 0.05);
  }
}

function bell(ctx, out, t) {   // one deep strike, long inharmonic decay
  const base = 98;
  for (const [mult, a, d] of [[0.5, 0.5, 9], [1, 0.9, 8], [2.0, 0.45, 6], [2.4, 0.35, 5], [3.0, 0.25, 4], [4.2, 0.18, 3], [5.4, 0.12, 2.5]]) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = base * mult * (1 + (Math.random() - 0.5) * 0.004);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * 0.5, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0005, t + d);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.1);
  }
}

function thump(ctx, out, t, amp) {   // heartbeat: low, muffled
  const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 140;
  o.frequency.setValueAtTime(72, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.16);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
  o.connect(lp); lp.connect(g); g.connect(out); o.start(t); o.stop(t + 0.25);
}

function drip(ctx, out, t) {
  for (const [dt, a, f0, f1] of [[0, 0.35, 1500, 420], [0.11, 0.12, 1100, 500]]) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(f0, t + dt); o.frequency.exponentialRampToValueAtTime(f1, t + dt + 0.07);
    g.gain.setValueAtTime(0, t + dt); g.gain.linearRampToValueAtTime(a, t + dt + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, t + dt + 0.16);
    o.connect(g); g.connect(out); o.start(t + dt); o.stop(t + dt + 0.2);
  }
}
