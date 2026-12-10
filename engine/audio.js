// Two channels: `music` (one track, crossfaded) and `layer` (e.g. a heartbeat under the music), plus one-shot SFX.
// A library entry is a file { url, loop, volume } and/or a synth fallback { synth: 'musicbox'|'bell'|'heartbeat'|'drip' }.
// Files play through Web Audio so they can be bent: setWarp(0..3) slows, detunes and muffles whatever is playing
// (the lullaby going wrong). duck(secs) pulls everything to silence for a moment, then lets it back in.

const MELODY = [ // original synth lullaby (fallback when there is no file), A minor, 3/4. [midi, beats]
  [76, 1], [72, 1], [69, 1], [71, 1], [72, 1], [74, 1], [72, 1], [71, 1], [69, 1], [64, 3],
  [65, 1], [69, 1], [72, 1], [76, 1], [74, 1], [72, 1], [71, 1], [68, 1], [71, 1], [69, 3],
  [72, 1], [76, 1], [79, 1], [77, 1], [76, 1], [74, 1], [72, 2], [71, 1], [69, 3],
  [65, 1], [64, 1], [62, 1], [64, 2], [68, 1], [69, 3], [0, 3],
];
const BASS = { 0: 45, 3: 52, 6: 45, 9: 40, 12: 41, 15: 45, 18: 40, 21: 45, 24: 45, 27: 41, 30: 40, 33: 45, 36: 38, 39: 40, 42: 45 };
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
// warp levels: base playback rate, wobble depth, lowpass cutoff
const WARP = [{ rate: 1, wob: 0, lp: 20000 }, { rate: 0.97, wob: 0.012, lp: 9000 }, { rate: 0.92, wob: 0.03, lp: 3200 }, { rate: 0.84, wob: 0.05, lp: 1300 }];

export class Audio {
  constructor() {
    this.lib = {}; this.ch = { music: { key: null, cur: null }, layer: { key: null, cur: null } };
    this.muted = localStorage.getItem('hansen-muted') === '1'; this.warp = 0;
  }
  setLibrary(lib) { this.lib = lib || {}; }

  unlock() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      this.ctx = new C();
      this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.9;
      this.duckGain = this.ctx.createGain();
      this.lp = this.ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000;
      this.duckGain.connect(this.lp); this.lp.connect(this.master); this.master.connect(this.ctx.destination);
      const pending = this.pending; this.pending = null;
      if (pending) for (const [ch, key, o] of pending) this.play(key, o, ch);   // tracks asked for before the first tap
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(m) {
    this.muted = m; localStorage.setItem('hansen-muted', m ? '1' : '0');
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
  }

  // ---------- channels ----------
  play(key, { fade = 1.5, volume, bpm } = {}, channel = 'music') {
    const ch = this.ch[channel];
    if (bpm) this.hbBpm = bpm;   // the heartbeat quickens without restarting
    if (!this.ctx) { (this.pending ||= []).push([channel, key, { fade, volume }]); ch.key = key; return; }
    if (key === ch.key && ch.cur) { if (volume != null) ch.cur.setVolume(volume, fade); return; }
    ch.cur?.stop(fade);
    ch.key = key; ch.cur = null;
    const t = key && this.lib[key];
    if (!t) return;
    const vol = volume ?? t.volume ?? 0.6;
    if (t.url) ch.cur = this.fileTrack(t, vol, fade);
    else if (t.synth) ch.cur = this.synthTrack(t, vol, fade);
    if (t.warp != null) this.setWarp(t.warp);
  }

  stopNow() { for (const c of Object.values(this.ch)) { c.cur?.stop(0); c.cur = null; c.key = null; } }   // cut mid-beat

  setWarp(level, secs = 2.5) {
    this.warp = Math.max(0, Math.min(3, level | 0));
    if (!this.ctx) return;
    this.lp.frequency.setTargetAtTime(WARP[this.warp].lp, this.ctx.currentTime, secs / 3);
  }

  duck(holdSecs = 2, fadeSecs = 0.8) {   // a moment of silence, then the sound comes back
    if (!this.ctx) return;
    const g = this.duckGain.gain, now = this.ctx.currentTime;
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, now + fadeSecs);
    g.setValueAtTime(0, now + fadeSecs + holdSecs);
    g.linearRampToValueAtTime(1, now + fadeSecs + holdSecs + 1.6);
  }

  out(vol, fade) {
    const g = this.ctx.createGain(); const now = this.ctx.currentTime;
    g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(vol, now + Math.max(0.01, fade));
    g.connect(this.duckGain); return g;
  }

  fileTrack(t, vol, fade) {
    const a = new window.Audio(t.url); a.loop = t.loop !== false; a.preservesPitch = false; a.crossOrigin = 'anonymous';
    const src = this.ctx.createMediaElementSource(a), g = this.out(vol, fade);
    this.el = a;   // the element now playing (handy for debugging)
    src.connect(g); a.play().catch(() => {});
    let ph = 0;
    const wob = setInterval(() => {   // the lullaby slowly going wrong
      const w = WARP[this.warp]; ph += 0.11;
      a.playbackRate = w.rate + Math.sin(ph) * w.wob + (this.warp >= 2 && Math.random() < 0.05 ? -w.wob * 2 : 0);
    }, 110);
    return this.handle(g, () => { clearInterval(wob); a.pause(); src.disconnect(); });
  }

  synthTrack(t, vol, fade) {
    const ctx = this.ctx, out = this.out(vol, fade);
    let next = ctx.currentTime + 0.1, i = 0, beat = 0, alive = true;
    const loop = t.loop !== false;
    const schedule = () => {
      if (!alive) return;
      while (next < ctx.currentTime + 0.3) {
        if (t.synth === 'musicbox') {
          const w = WARP[this.warp], spb = 60 / (t.bpm ?? 76) / w.rate * (1 + Math.sin(beat * 0.7) * w.wob * 2);
          if (i >= MELODY.length) { if (!loop) return; i = 0; beat = 0; }
          const [m, len] = MELODY[i];
          const detune = this.warp ? Math.sin(beat * 1.3) * 12 * this.warp + (Math.random() - 0.5) * 14 * this.warp : 0;
          if (m) pluck(ctx, out, hz(m), next, 1.6, 0.32, detune);
          if (BASS[beat] != null) pluck(ctx, out, hz(BASS[beat]), next, 2.4, 0.16, detune);
          next += len * spb; beat += len; i++;
        } else if (t.synth === 'heartbeat') {
          thump(ctx, out, next, 1); thump(ctx, out, next + 0.28, 0.7);
          next += 60 / (this.hbBpm || t.bpm || 62);
          if (!loop) { alive = false; return; }
        } else { alive = false; return; }
      }
    };
    schedule(); const timer = setInterval(schedule, 60);
    return this.handle(out, () => { alive = false; clearInterval(timer); });
  }

  handle(g, end) {
    return {
      setVolume: (v, f) => { const now = this.ctx.currentTime; g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now); g.gain.linearRampToValueAtTime(v, now + Math.max(0.01, f)); },
      stop: (f) => {
        const now = this.ctx.currentTime; g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(g.gain.value, now);
        g.gain.linearRampToValueAtTime(0, now + Math.max(0.005, f));
        setTimeout(() => { end(); g.disconnect(); }, Math.max(0.005, f) * 1000 + 60);
      },
    };
  }

  // ---------- one-shots ----------
  sfx(key) {
    const t = this.lib[key]; if (!t || !this.ctx) return;
    const out = this.ctx.createGain(); out.gain.value = t.volume ?? 1; out.connect(this.master);   // SFX are not ducked
    if (t.url) {
      const a = new window.Audio(t.url); const s = this.ctx.createMediaElementSource(a); s.connect(out); a.play().catch(() => {});
      a.onended = () => out.disconnect(); return;
    }
    const now = this.ctx.currentTime + 0.02;
    if (t.synth === 'bell') bell(this.ctx, out, now);
    else if (t.synth === 'drip') drip(this.ctx, out, now);
    setTimeout(() => out.disconnect(), 9000);
  }
}

// ---------- instruments (synth fallbacks) ----------
function pluck(ctx, out, f, t, decay, amp, detune = 0) {
  const g = ctx.createGain(); g.connect(out);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + decay);
  for (const [mult, a] of [[1, 1], [2.0, 0.28], [3.01, 0.12], [5.4, 0.05]]) {
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f * mult; o.detune.value = detune; og.gain.value = a;
    o.connect(og); og.connect(g); o.start(t); o.stop(t + decay + 0.05);
  }
}

function bell(ctx, out, t) {   // one deep strike, long inharmonic decay
  for (const [mult, a, d] of [[0.5, 0.5, 9], [1, 0.9, 8], [2.0, 0.45, 6], [2.4, 0.35, 5], [3.0, 0.25, 4], [4.2, 0.18, 3], [5.4, 0.12, 2.5]]) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = 98 * mult * (1 + (Math.random() - 0.5) * 0.004);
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
