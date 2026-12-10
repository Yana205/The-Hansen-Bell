// The Hansen Bell — data-driven panel engine. All content lives in data/game.json (or Supabase when configured).
//
// goto targets:  "panelId" (same scene) | "scene:sceneId" | "end:endingId" | "@next" (the scene's `next`)
// conditions:    { flag: true/false, ... }   all must match
import { loadGame, watchGame } from './data.js';
import { Audio } from './audio.js';

const params = new URLSearchParams(location.search);
const DEV = params.has('dev');
const SAVE_KEY = 'hansen-save-v2';
const SEEN_KEY = 'hansen-endings';

const $stage = document.getElementById('stage');
const audio = new Audio();
let G = null;               // game data
let S = null;               // state { scene, panel, line, flags }
let typing = null;          // active typewriter
let busy = false;           // waiting on choices / scene hold
let holdUntil = 0;          // heavy lines block advancing until this time
let sceneStart = performance.now();   // camera moves run on the scene's clock, so they never reset between panels
const timers = new Set();   // per-panel timers, cleared on every render

// ---------------- helpers ----------------
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cssUrl = (u) => `url("${encodeURI(String(u)).replace(/["()]/g, (c) => '%' + c.charCodeAt(0).toString(16))}")`;
const FONT_HOSTS = ['https://fonts.googleapis.com/', 'https://fonts.bunny.net/'];
const fontFamily = (key) => G.fonts?.[key]?.family || key || 'Georgia, serif';
const titleEl = (text) => { const t = el('h1'); t.textContent = text; t.style.fontFamily = fontFamily('title'); return t; };
const test = (cond) => !cond || Object.entries(cond).every(([k, v]) => !!S.flags[k] === !!v);
const scene = () => G.scenes[S.scene];
const panel = () => scene()?.panels[S.panel];
const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
const every = (fn, ms) => { const t = setInterval(fn, ms); timers.add(t); return t; };
const clearTimers = () => { for (const t of timers) { clearTimeout(t); clearInterval(t); } timers.clear(); };
const secretRevealed = () => JSON.parse(localStorage.getItem(SEEN_KEY) || '[]').length > 0;

function playMusic(m) { if (m && 'track' in m) audio.play(m.track, m); }

function loadFonts() {
  for (const f of Object.values(G.fonts || {})) {
    if (!f.url || !FONT_HOSTS.some((h) => f.url.startsWith(h)) || [...document.querySelectorAll('link')].some((l) => l.href === f.url)) continue;
    const l = el('link'); l.rel = 'stylesheet'; l.href = f.url; document.head.append(l);
  }
}

function toast(msg) {
  let t = document.getElementById('toast'); if (!t) { t = el('div'); t.id = 'toast'; document.body.append(t); }
  t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 1600);
}

// ---------------- state + flow ----------------
function freshState(sceneId = G.meta.startScene) { return { scene: sceneId, panel: 0, line: 0, flags: { ...(G.flags || {}) } }; }
function save() { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); }
function seenEndings() { return JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); }

// Between scenes: everything goes black and holds (meta.sceneHold seconds) before the next background fades in.
function enterScene(id, panelRef = 0, { hold = true } = {}) {
  if (!G.scenes[id]) return showError(`Unknown scene "${id}"`);
  const go_ = () => {
    S.scene = id; S.line = 0; sceneStart = performance.now();
    const sc = scene();
    for (const [k, v] of Object.entries(sc.onEnter?.set || {})) S.flags[k] = v;
    playMusic(sc.music);
    S.panel = typeof panelRef === 'string' ? Math.max(0, sc.panels.findIndex((p) => p.id === panelRef)) : panelRef;
    busy = false;
    settle({ fromBlack: true });
  };
  const secs = G.meta.sceneHold ?? 1;
  if (!hold || !secs || !$stage.querySelector('.wrap')) return go_();
  clearTimers(); busy = true; clearText(); setPortrait(null);
  const black = el('div', 'wrap black-hold'); $stage.insertBefore(black, $portrait.isConnected ? $portrait : null);
  later(() => { $stage.querySelectorAll('.wrap:not(.black-hold)').forEach((w) => w.remove()); go_(); }, (secs + 0.4) * 1000);
}

// Skip panels whose `if` fails and resolve branch panels, then render.
function settle(opts = {}, guard = 0) {
  if (guard > 200) return showError('Branch loop detected');
  const sc = scene();
  if (S.panel >= sc.panels.length) return go(sc.next ? `scene:${sc.next}` : 'end:');
  const p = panel();
  if (!test(p.if)) { S.panel++; return settle(opts, guard + 1); }
  if (p.branch) {
    const hit = p.branch.find((b) => test(b.if));
    return go(hit ? hit.goto : (p.goto || null), guard + 1);
  }
  save(); render(opts);
}

function go(target, guard = 0) {
  S.line = 0;
  if (!target) { S.panel++; return settle({}, guard); }
  if (target === '@next') return go(scene().next ? `scene:${scene().next}` : 'end:', guard);
  if (target.startsWith('scene:')) return enterScene(target.slice(6));
  if (target.startsWith('end:')) return showEnding(target.slice(4));
  const i = scene().panels.findIndex((p) => p.id === target);
  if (i < 0) return showError(`Unknown panel "${target}" in ${S.scene}`);
  S.panel = i; settle({}, guard);
}

// ---------------- world variant (warm -> night) ----------------
const chapterOf = (sid) => (G.chapters || []).find((c) => c.scenes.includes(sid));
function worldVariant() {
  if (scene()?.variant) return scene().variant;
  return (G.meta.variants || []).find((r) => test(r.if))?.variant || null;
}
function settingFor(p) {
  const base = G.settings?.[p.setting || scene().setting] || {};
  const v = worldVariant();
  return v && base.variants?.[v] ? { ...base, ...base.variants[v] } : base;
}

// ---------------- dialog portraits ----------------
// One portrait at a time (the speaker). Crossfades on change; breathes while on screen.
// pose = line.pose > thoughtPose (thought lines) > scene.poses > chapter.poses > defaultPose, then variant remap
const $portrait = el('div', 'portraits');
let portraitKey = null;

function portraitFor(line) {
  const p = panel();
  if (!line || p?.cg || p?.black) return null;
  const isThought = !line.speaker && line.style === 'thought';
  const who = line.portrait ?? line.speaker ?? (isThought ? G.meta.thoughtSpeaker : null);
  const ch = G.characters?.[who];
  if (!ch?.portrait || !ch.sprites) return null;   // no portrait config = name-only dialog
  const chap = chapterOf(S.scene);
  let pose = line.pose ?? (isThought ? ch.thoughtPose : null) ?? scene().poses?.[who] ?? chap?.poses?.[who] ?? ch.defaultPose ?? 'neutral';
  const allowed = ch.poseChapters?.[pose];
  if (allowed && !allowed.includes(chap?.id)) {
    console.warn(`[hansen] ${who}:${pose} is only allowed in ${allowed.join(', ')} (now ${chap?.id}); using ${ch.defaultPose}`);
    pose = ch.defaultPose ?? 'neutral';
  }
  pose = ch.variants?.[worldVariant()]?.[pose] ?? pose;
  const url = ch.sprites[pose];
  return url ? { who, pose, url, side: ch.portrait.side || 'left', height: ch.portrait.height || 60, enter: line.enter } : null;
}

function setPortrait(pt, fadeSecs) {
  const key = pt ? `${pt.who}:${pt.pose}` : null;
  if (key === portraitKey) return;
  const sameWho = portraitKey && pt && portraitKey.split(':')[0] === pt.who;
  portraitKey = key;
  const ms = (fadeSecs ?? panel()?.portraitFade ?? G.meta.portraitFade ?? 0.2) * 1000;
  $portrait.style.setProperty('--pfade', `${ms}ms`);
  for (const old of [...$portrait.children]) { old.classList.remove('on'); setTimeout(() => old.remove(), ms); }
  $stage.classList.toggle('has-portrait', !!pt);
  if (!pt) return;
  const box = el('div', `portrait side-${pt.side}${pt.enter && !sameWho ? ` enter-${pt.enter}` : ''}`);
  box.style.height = `${pt.height}%`;
  const img = el('img'); img.src = pt.url; img.alt = G.characters[pt.who]?.name || pt.who; img.draggable = false;
  box.append(img); $portrait.append(box);
  box.addEventListener('animationend', (e) => { if (e.target === box) box.className = box.className.replace(/ enter-\w+/, ''); });
  requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('on')));
}

// ---------------- background layers ----------------
// Everything visual lives on a 2:3 "plate" that covers the stage (so phones in portrait crop the sides, never stretch).
function bgLayers(plate, st, p) {
  const bgUrl = p.bg ?? st.bg;
  if (bgUrl) { const b = el('img', 'bg'); b.src = bgUrl; b.alt = ''; b.draggable = false; plate.append(b); }
  if (st.shimmer) { const s = el('img', 'shimmer'); s.src = st.shimmer; s.alt = ''; plate.append(s); }
  if (st.sky?.texture && st.sky?.mask) {           // sky strip drifting sideways, masked to the sky shape
    const s = el('div', 'sky');
    s.style.backgroundImage = cssUrl(st.sky.texture);
    s.style.backgroundSize = `200% ${st.sky.height ?? 40}%`;
    s.style.setProperty('--mask', cssUrl(st.sky.mask));
    s.style.setProperty('--sky-dur', `${st.sky.speed ?? 60}s`);
    s.style.setProperty('--sky-drift', `${st.sky.drift ?? 200}%`);
    plate.append(s);
  }
  if (st.stars) { const s = el('img', 'stars'); s.src = st.stars; s.alt = ''; plate.append(s); }
  if (st.chandelier) {
    const c = el('img', 'chandelier'); c.src = st.chandelier.src; c.alt = '';
    c.style.transformOrigin = st.chandelier.origin || '50% 0%'; plate.append(c);
  }
  for (const g of st.glows || []) {                // breathing light in a doorway / window
    const d = el('div', 'glowspot');
    d.style.left = `${g.x}%`; d.style.top = `${g.y}%`; d.style.width = `${g.r}%`;
    plate.append(d);
  }
  if (st.dust) {
    const d = el('div', `dust${st.dust.dir === 'down' ? ' down' : ''}`), r = st.dust;
    for (let i = 0; i < (r.count ?? 14); i++) {
      const m = el('i');
      m.style.left = `${r.x + Math.random() * r.w}%`; m.style.top = `${r.y + Math.random() * r.h}%`;
      m.style.animationDelay = `${-Math.random() * 16}s`; m.style.animationDuration = `${12 + Math.random() * 8}s`;
      d.append(m);
    }
    plate.append(d);
  }
  if (st.leaf) plate.append(el('div', 'leaf', '<svg viewBox="0 0 20 12"><path d="M1 6 C 6 0, 14 0, 19 6 C 14 12, 6 12, 1 6 Z M1 6 L 19 6" /></svg>'));
  if (st.ripple) {                                 // drip ripple every N seconds (+ drip sound)
    const r = st.ripple, rip = el('div', 'ripple');
    rip.style.left = `${r.x}%`; rip.style.top = `${r.y}%`; rip.style.setProperty('--every', `${r.every ?? 8}s`);
    plate.append(rip);
    if (r.sfx) { later(() => audio.sfx(r.sfx), 50); every(() => audio.sfx(r.sfx), (r.every ?? 8) * 1000); }
  }
  if (st.ambient) plate.classList.add(`amb-${st.ambient}`);
}

// Place a CG on the plate. view = {x,y,w,h} in % of the image: that rect fills the plate (page scroll beats).
function placeCG(plate, img, p) {
  if (!p.view) { img.style.inset = '0'; img.style.width = img.style.height = '100%'; img.style.objectFit = p.fit || 'cover'; return; }
  const fit = () => {
    const fw = plate.clientWidth, fh = plate.clientHeight, iw = img.naturalWidth, ih = img.naturalHeight;
    if (!fw || !iw) return;
    const v = p.view, vw = iw * v.w / 100, vh = ih * v.h / 100;
    const s = Math.max(fw / vw, fh / vh);
    img.style.width = `${iw * s}px`; img.style.height = `${ih * s}px`;
    img.style.left = `${(fw - vw * s) / 2 - iw * v.x / 100 * s}px`;
    img.style.top = `${(fh - vh * s) / 2 - ih * v.y / 100 * s}px`;
  };
  img.addEventListener('load', fit);
  requestAnimationFrame(fit);
  addEventListener('resize', fit);
}

// Panel animation. Strings or {type,...}; an array combines them.
function applyFx(frame, cam, fx) {
  if (Array.isArray(fx)) return fx.forEach((x) => applyFx(frame, cam, x));
  if (!fx) return;
  const f = typeof fx === 'string' ? { type: fx } : fx;
  const at = (fn) => (f.delay ? later(fn, f.delay * 1000) : requestAnimationFrame(() => requestAnimationFrame(fn)));
  if (f.type === 'push') {
    at(() => {
      cam.style.transition = `transform ${f.duration ?? 8}s ${f.ease || 'cubic-bezier(.3,0,.2,1)'}`;
      cam.style.transform = `scale(${f.scale ?? 1.05})`;
    });
  } else if (f.type === 'nudge') {                  // fingers tighten: a tiny involuntary scale
    at(() => { cam.classList.add('fx-nudge'); });
  } else if (f.type === 'punch' || f.type === 'harvest') {
    cam.style.setProperty('--punch', f.scale ?? 1.15);
    cam.style.setProperty('--punch-ms', `${f.ms ?? 100}ms`);
    cam.classList.add('fx-punch');
    const flash = el('div', 'fx-flash'); flash.style.setProperty('--flash-ms', `${f.flash ?? 150}ms`); frame.append(flash);
    if (f.type === 'harvest') {                     // the only red in the game, then it drains to black
      const red = el('div', 'fx-red'); red.style.left = `${f.x ?? 50}%`; red.style.top = `${f.y ?? 50}%`;
      cam.querySelector('.plate').append(red);
      const drain = el('div', 'fx-drain'); drain.style.setProperty('--drain', `${f.drain ?? 3}s`); frame.append(drain);
      later(() => drain.classList.add('on'), (f.drainDelay ?? 2) * 1000);
    }
  } else if (f.type === 'strands') {
    const s = el('div', 'fx-strands');
    s.innerHTML = [0, 1, 2, 3].map((i) => `<svg viewBox="0 0 40 200" style="left:${18 + i * 19}%;animation-delay:${-i * 2.3}s"><path d="M20 0 C 5 50, 35 100, 18 200" /></svg>`).join('');
    cam.querySelector('.plate').append(s);
  }
}

// Clickable zones on the plate (secret door, the records on the desk).
function addHotspots(plate, p) {
  for (const h of p.hotspots || []) {
    if (!test(h.if)) continue;
    const z = el('button', `hotspot hint-${h.hint || 'none'}${h.secret && secretRevealed() ? ' revealed' : ''}`);
    z.setAttribute('aria-label', h.label || 'Look closer');
    Object.assign(z.style, { left: `${h.x}%`, top: `${h.y}%`, width: `${h.w}%`, height: `${h.h}%` });
    z.onclick = (e) => {
      e.stopPropagation();
      if (busy) return;
      for (const [k, v] of Object.entries(h.set || {})) S.flags[k] = v;
      typing?.finish(); holdUntil = 0;
      go(h.goto || null);
    };
    plate.append(z);
  }
}

// ---------------- rendering ----------------
function clearText() { $stage.querySelectorAll('.text, .choices').forEach((n) => n.remove()); }

function render({ fromBlack = false } = {}) {
  const p = panel(), st = settingFor(p);
  busy = false; clearTimers(); clearText();
  for (const [k, v] of Object.entries(p.set || {})) S.flags[k] = v;   // flags set on arrival (e.g. the palette swap)

  const cut = p.cut || p.anim?.in === 'none';
  const dur = fromBlack ? (p.anim?.duration ?? G.meta.sceneFade ?? 0.6) : (p.xfade ?? p.anim?.duration ?? G.meta.xfade ?? 0.6);
  const wrap = el('div', 'wrap');
  const frame = el('div', `frame ${cut ? 'in-none' : `in-${p.anim?.in || 'fade'}`}`);
  frame.style.setProperty('--dur', `${dur}s`);
  const cam = el('div', 'cam'), rig = el('div', 'rig'), plate = el('div', 'plate');
  rig.append(plate); cam.append(rig); frame.append(cam); wrap.append(frame);
  // movie camera: a slow move per setting (dolly / pan / tilt), continuous across the scene's panels. CGs stay still.
  const camMove = !p.cg && !p.black && (p.camera ?? st.camera);
  if (camMove) {
    rig.classList.add(`move-${camMove.move}`);
    rig.style.animationDuration = `${camMove.dur ?? 45}s`;
    rig.style.animationDelay = `${-((performance.now() - sceneStart) / 1000).toFixed(2)}s`;
  }

  if (p.black) {
    // hard cut to black / title card background
  } else if (p.cg) {
    const a = el('img', 'cg'); a.src = p.cg; a.alt = ''; a.draggable = false; plate.append(a); placeCG(plate, a, p);
  } else {
    bgLayers(plate, st, p);
    if (p.image) { const a = el('img', 'art'); a.src = p.image; a.alt = ''; a.style.objectFit = p.imageFit || 'cover'; plate.append(a); }
    frame.append(el('div', `tint tint-${p.filter?.tint ?? st.tint ?? 'none'}`));
  }
  addHotspots(plate, p);

  // crossfade over whatever is on screen; hard cuts replace it at once
  const olds = [...$stage.querySelectorAll('.wrap')];
  $stage.insertBefore(wrap, $portrait.isConnected ? $portrait : null);
  if (!$portrait.isConnected) $stage.append($portrait);
  if (cut) olds.forEach((o) => o.remove()); else later(() => olds.forEach((o) => o.remove()), dur * 1000 + 50);

  if (p.cg || p.black) setPortrait(null);
  applyFx(frame, cam, p.fx);

  playMusic(p.music);
  if (p.sfx) audio.sfx(p.sfx);
  if (p.stopMusicAfter != null) later(() => audio.stopNow(), p.stopMusicAfter * 1000);

  if (p.auto) {   // timed beat: plays out, then moves on by itself
    const here = `${S.scene}|${S.panel}`;
    later(() => { if (`${S.scene}|${S.panel}` === here) go(p.goto || null); }, p.auto * 1000);
  }

  renderLine();
  if (DEV) renderDev();
}

function renderLine() {
  $stage.querySelector('.text')?.remove();
  const p = panel(), line = p.lines?.[S.line];
  if (!line) return p.auto ? null : showChoices();
  setPortrait(portraitFor(line));
  const style = { ...(G.styles?.[line.style || (line.speaker ? 'dialog' : 'narration')] || {}), ...(p.text || {}), ...(line.css || {}) };
  const box = el('div', `text pos-${line.position || style.position || 'bottom'} box-${style.box || 'dark'}${style.align === 'center' ? ' align-center' : ''}`);
  box.style.fontFamily = fontFamily(style.font || G.meta.defaultFont);
  box.style.fontSize = `calc(${style.size || 22}px * var(--scale, 1))`;
  if (style.color) box.style.color = style.color;
  if (style.italic) box.style.fontStyle = 'italic';
  if (line.speaker) {
    const ch = G.characters?.[line.speaker];
    const sp = el('span', 'speaker'); sp.textContent = ch?.name || line.speaker; if (ch?.color) sp.style.color = ch.color; box.append(sp);
  }
  const body = el('span'); box.append(body);
  $stage.append(box);
  if (line.sfx) audio.sfx(line.sfx);
  type(body, line.text || '', line.speed ?? G.meta.textSpeed ?? 25, box, () => {
    if (line.heavy) holdUntil = Date.now() + (G.meta.heavyHold ?? 1.5) * 1000;   // let it land
  });
}

function type(node, text, cps, box, done) {
  clearInterval(typing?.timer);
  const finish = () => { clearInterval(typing?.timer); node.textContent = text; box.classList.add('cursor'); typing = null; done?.(); };
  if (!cps || cps <= 0) { typing = null; return finish(); }
  let i = 0;
  typing = { finish };
  typing.timer = setInterval(() => { node.textContent = text.slice(0, ++i); if (i >= text.length) finish(); }, 1000 / cps);
}

function showChoices() {
  const p = panel(), list = (p.choices || []).filter((c) => test(c.if));
  if (!list.length) return false;
  busy = true;
  const box = el('div', 'choices');
  list.forEach((c, i) => {
    const b = el('button', 'choice'); b.textContent = c.label;
    b.onclick = (e) => { e.stopPropagation(); for (const [k, v] of Object.entries(c.set || {})) S.flags[k] = v; busy = false; go(c.goto || null); };
    box.append(b); if (i === 0 && !matchMedia('(pointer: coarse)').matches) setTimeout(() => b.focus(), 50);
  });
  $stage.append(box);
  return true;
}

function advance() {
  if (!G || !S || busy || $stage.querySelector('.screen')) return;
  if (typing) return typing.finish();                 // first click completes the line
  if (Date.now() < holdUntil) return;                // heavy line still landing
  const p = panel();
  if (p.auto && !p.lines?.length) return;            // timed beats play out
  if (S.line < (p.lines?.length || 0) - 1) { S.line++; save(); return renderLine(); }
  if (p.auto) return;                                // last line of a timed beat: wait for it
  if (p.choices?.length && showChoices()) return;
  go(p.goto || null);
}

// ---------------- screens ----------------
// Framed buttons drawn as SVG (chamfered gold frame, inner line, diamonds) so they stay crisp at any size.
const FRAME_SVG = (w, h, c = 14) => `<svg class="frame-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
  <polygon class="f-outer" vector-effect="non-scaling-stroke" points="${c},1.5 ${w - c},1.5 ${w - 1.5},${c} ${w - 1.5},${h - c} ${w - c},${h - 1.5} ${c},${h - 1.5} 1.5,${h - c} 1.5,${c}"/>
  <polygon class="f-inner" vector-effect="non-scaling-stroke" points="${c + 4},7 ${w - c - 4},7 ${w - 7},${c + 4} ${w - 7},${h - c - 4} ${w - c - 4},${h - 7} ${c + 4},${h - 7} 7,${h - c - 4} 7,${c + 4}"/></svg>`;
const NOTES_SVG = `<svg class="notes" viewBox="0 0 64 64" aria-hidden="true"><g>
  <ellipse cx="21" cy="46" rx="8" ry="6" transform="rotate(-18 21 46)"/><ellipse cx="45" cy="41" rx="8" ry="6" transform="rotate(-18 45 41)"/>
  <rect x="25.5" y="17" width="4" height="29"/><rect x="49.5" y="12" width="4" height="29"/><polygon points="25.5,17 53.5,10 53.5,18 25.5,25"/></g>
  <g class="slash"><line x1="13" y1="13" x2="52" y2="52" stroke-width="8"/><line x1="13" y1="13" x2="52" y2="52" stroke-width="4"/></g></svg>`;

function menuButton(label, onClick, cls = '') {
  const b = el('button', `menu-btn ${cls}`);
  b.innerHTML = `${FRAME_SVG(520, 90)}<i class="dia l"></i><span class="lbl"></span><i class="dia r"></i>`;
  b.querySelector('.lbl').textContent = label;
  b.onclick = (e) => { e.stopPropagation(); onClick(); };
  return b;
}

// One music toggle, on the menu and in game (top-right). Remembers the choice.
const $music = el('button', 'music-btn');
$music.innerHTML = `${FRAME_SVG(64, 64, 12)}${NOTES_SVG}`;
const syncMusic = () => { $music.classList.toggle('muted', audio.muted); $music.setAttribute('aria-label', audio.muted ? 'Music off' : 'Music on'); $music.setAttribute('aria-pressed', String(!audio.muted)); };
$music.onclick = (e) => {
  e.stopPropagation(); audio.unlock(); audio.setMuted(!audio.muted); syncMusic();
  if (!audio.muted && $stage.querySelector('.screen.menu')) audio.play(G.meta.menuMusic, { fade: 2 });
};
const mountMusic = () => { syncMusic(); $stage.append($music); };

function titleScreen() {
  clearTimers(); setPortrait(null);
  const saved = localStorage.getItem(SAVE_KEY);
  const seen = seenEndings();
  const s = el('div', 'screen menu');
  if (G.meta.menuBg) { const bg = el('img', 'menu-bg'); bg.src = G.meta.menuBg; bg.alt = ''; bg.draggable = false; s.append(bg); }
  s.append(el('div', 'menu-shade'));
  if (G.meta.logo) { const lg = el('img', 'menu-logo'); lg.src = G.meta.logo; lg.alt = G.meta.title; lg.draggable = false; s.append(lg); }
  else s.append(titleEl(G.meta.title));
  const btns = el('div', 'menu-buttons');
  btns.append(menuButton('Start', () => start(true)));
  if (saved) btns.append(menuButton('Continue', () => start(false), 'secondary'));
  if (seen.length) btns.append(el('div', 'small', `Endings found: ${seen.length} / ${Object.keys(G.endings || {}).length}`));
  s.append(btns);
  $stage.innerHTML = ''; $stage.append(s); mountMusic();
  // menu music starts with the first touch (browsers block sound before that)
  const kick = () => { audio.unlock(); if (!audio.muted && $stage.querySelector('.screen.menu')) audio.play(G.meta.menuMusic, { fade: 2 }); };
  if (audio.ctx?.state === 'running') kick(); else s.addEventListener('pointerdown', kick, { once: true });
}

function start(fresh) {
  audio.unlock();
  audio.play(null, { fade: 1.2 });          // menu music out; scenes bring their own
  $stage.innerHTML = ''; mountMusic();
  if (fresh || !localStorage.getItem(SAVE_KEY)) { S = freshState(); return enterScene(S.scene, 0, { hold: false }); }
  S = JSON.parse(localStorage.getItem(SAVE_KEY));
  if (!G.scenes[S.scene]) S = freshState();
  playMusic(scene().music);
  settle({ fromBlack: true });
}

function showEnding(id) {
  clearTimers(); clearText(); setPortrait(null);
  if (id) { const seen = new Set(seenEndings()); seen.add(id); localStorage.setItem(SEEN_KEY, JSON.stringify([...seen])); }
  localStorage.removeItem(SAVE_KEY);
  const s = el('div', 'screen ending-card');
  s.append(titleEl(G.endings?.[id]?.title || 'The End'));
  const b = el('button', '', 'Return');
  b.onclick = (e) => { e.stopPropagation(); audio.play(null, { fade: 1.5 }); start(true); };   // replay (spec); the secret door now glows
  s.append(b); $stage.append(s);
}

function showError(msg) { console.error('[hansen]', msg); toast(msg); }

// ---------------- dev overlay ----------------
function renderDev() {
  let d = document.getElementById('dev'); if (!d) { d = el('div'); d.id = 'dev'; document.body.append(d); }
  const opts = Object.entries(G.scenes).flatMap(([sid, sc]) => sc.panels.map((p, i) =>
    `<option value="${esc(sid)}|${i}" ${sid === S.scene && i === S.panel ? 'selected' : ''}>${esc(sid)} › ${esc(p.id || i)}</option>`)).join('');
  d.innerHTML = `<b>DEV</b> ${esc(S.scene)} › ${esc(panel()?.id)} · line ${S.line}<br>
    <select id="devjump">${opts}</select><br>
    ${Object.keys(S.flags).map((k) => `<span class="flag ${S.flags[k] ? 'on' : ''}" data-k="${esc(k)}">${esc(k)}</span>`).join(' · ')}<br>
    <span class="small">click flag to toggle · R restart · ←/→ panel</span>`;
  d.querySelector('#devjump').onchange = (e) => { const [sid, i] = e.target.value.split('|'); S.line = 0; enterScene(sid, +i, { hold: false }); };
  d.querySelectorAll('.flag').forEach((f) => f.onclick = () => { S.flags[f.dataset.k] = !S.flags[f.dataset.k]; renderDev(); });
}

// ---------------- boot ----------------
function applyData(data, source) {
  const first = !G;
  G = data; audio.setLibrary(G.audio); loadFonts();
  document.title = G.meta.title;
  if (first) return;
  if (!S || $stage.querySelector('.screen')) return titleScreen();
  const curId = scene()?.panels[S.panel]?.id;            // hot reload: stay on the same panel
  if (!G.scenes[S.scene]) S = freshState();
  const idx = scene().panels.findIndex((p) => p.id === curId);
  S.panel = idx >= 0 ? idx : Math.min(S.panel, scene().panels.length - 1);
  S.line = Math.min(S.line, Math.max(0, (panel()?.lines?.length || 1) - 1));
  for (const k of Object.keys(G.flags || {})) if (!(k in S.flags)) S.flags[k] = G.flags[k];
  playMusic(scene().music);
  settle();
  toast(`live update · ${source}`);
}

// Warm the cache in story order, one image at a time, so crossfades never wait on the network (matters on phones).
function preload() {
  const urls = [...new Set(JSON.stringify(G.settings).concat(JSON.stringify(G.characters), JSON.stringify(G.scenes)).match(/assets\/[^"]+\.(?:jpe?g|png|webp|svg)/g) || [])];
  const next = () => { const u = urls.shift(); if (!u) return; const i = new Image(); i.onload = i.onerror = next; i.src = u; };
  next(); next();
}

async function boot() {
  const { data, source } = await loadGame();
  applyData(data, source);
  preload();
  watchGame(applyData);
  if (DEV) console.info('[hansen] data source:', source);
  if (params.get('scene')) {
    S = freshState(params.get('scene'));
    for (const f of (params.get('flags') || '').split(',').filter(Boolean)) S.flags[f] = true;
    enterScene(S.scene, isNaN(+params.get('panel')) ? params.get('panel') : +(params.get('panel') || 0), { hold: false });
  } else titleScreen();
}

$stage.addEventListener('click', advance);
addEventListener('pointerdown', () => audio.unlock(), { once: true });
addEventListener('keydown', (e) => {
  if (e.key === ' ' || e.key === 'Enter') { if (!busy) { e.preventDefault(); advance(); } }
  if (!DEV || !S) return;
  if (e.key === 'ArrowRight') go(null);
  if (e.key === 'ArrowLeft') { S.panel = Math.max(0, S.panel - 1); S.line = 0; render(); }
  if (e.key === 'r') { S = freshState(); enterScene(S.scene, 0, { hold: false }); }
});
const rescale = () => document.documentElement.style.setProperty('--scale', Math.min($stage.clientWidth / 600, $stage.clientHeight / 900).toFixed(3));
addEventListener('resize', rescale);
new ResizeObserver(rescale).observe($stage);
rescale();
boot();
