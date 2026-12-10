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
let lastChapter = null;     // chapter cards play when this changes
let waitUntil = 0;          // a beat's animation is still playing
let history = [];           // steps the player has seen: { scene, panel, line, flags } (back arrow, same chapter only)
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
function enterScene(id, panelRef = 0, { hold = true, card = true } = {}) {
  if (!G.scenes[id]) return showError(`Unknown scene "${id}"`);
  const chap = chapterOf(id);
  const go_ = (opts = { fromBlack: true }) => {
    lastChapter = chap?.id ?? lastChapter;
    S.scene = id; S.line = 0; sceneStart = performance.now();
    const sc = scene();
    for (const [k, v] of Object.entries(sc.onEnter?.set || {})) S.flags[k] = v;
    playMusic(sc.music);
    S.panel = typeof panelRef === 'string' ? Math.max(0, sc.panels.findIndex((p) => p.id === panelRef)) : panelRef;
    busy = false;
    settle(opts);
  };
  if (card && chap?.card && chap.id !== lastChapter) return chapterTransition(chap.card, () => go_({ fromBlack: true, fadeIn: G.meta.chapterFadeIn ?? 1.8 }));
  const secs = G.meta.sceneHold ?? 1;
  if (!hold || !secs || !$stage.querySelector('.wrap')) return go_();
  clearTimers(); busy = true; clearText(); setPortrait(null);
  const black = el('div', 'wrap black-hold'); $stage.insertBefore(black, $portrait.isConnected ? $portrait : null);
  later(() => { $stage.querySelectorAll('.wrap:not(.black-hold)').forEach((w) => w.remove()); go_(); }, (secs + 0.4) * 1000);
}

// Chapter change: black out slowly, the chapter title fades in and out of the dark, then the next scene fades up.
function chapterTransition(text, then) {
  clearTimers(); busy = true; clearText(); setPortrait(null);
  const out = G.meta.chapterFadeOut ?? 1.4, hold = G.meta.chapterHold ?? 1.8;
  const black = el('div', 'wrap black-hold slow'); black.style.setProperty('--dur', `${out}s`);
  $stage.insertBefore(black, $portrait.isConnected ? $portrait : null);
  later(() => {
    $stage.querySelectorAll('.wrap:not(.black-hold)').forEach((w) => w.remove());
    const c = el('div', 'chapter-card'); c.textContent = text; c.style.fontFamily = fontFamily('menu');
    black.append(c);
    later(() => c.classList.add('out'), (1.2 + hold) * 1000);
    later(() => { black.remove(); then(); }, (1.2 + hold + 1.1) * 1000);
  }, (out + 0.5) * 1000);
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
  if (!line || p?.cg || p?.black || p?.burst) return null;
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
  return url ? { who, pose, url, side: ch.portrait.side || 'left', height: ch.portrait.height || 60, enter: line.enter, fade: ch.fade } : null;
}

function setPortrait(pt, fadeSecs) {
  const key = pt ? `${pt.who}:${pt.pose}` : null;
  if (key === portraitKey) return;
  const sameWho = portraitKey && pt && portraitKey.split(':')[0] === pt.who;
  portraitKey = key;
  const ms = (fadeSecs ?? panel()?.portraitFade ?? pt?.fade ?? G.meta.portraitFade ?? 0.2) * 1000;   // a character can change expression more softly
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
  const LEAF = ['<svg viewBox="0 0 20 12"><path d="M1 6 C 6 0, 14 0, 19 6 C 14 12, 6 12, 1 6 Z M1 6 L 19 6" /></svg>',
    '<svg viewBox="0 0 20 14"><path d="M2 7 C 5 1, 12 0, 18 3 C 16 9, 9 14, 2 7 Z M2 7 L 15 4" /></svg>',
    '<svg viewBox="0 0 16 16"><path d="M8 1 L10 6 L15 7 L10 9 L8 15 L6 9 L1 7 L6 6 Z" /></svg>'];
  const fl = st.flyers || (st.leaf ? { leaves: 1 } : null);
  if (fl) {
    const box = el('div', 'flyers');
    for (let i = 0; i < (fl.leaves ?? 0); i++) {           // leaves crossing on the wind, each on its own path and time
      const l = el('div', `leaf${fl.tone ? ` tone-${fl.tone}` : ''}`, LEAF[i % LEAF.length]);
      const dur = 16 + Math.random() * 14;
      l.style.top = `${6 + Math.random() * 55}%`; l.style.width = `${2.4 + Math.random() * 2.4}%`;
      l.style.animationDuration = `${dur}s`; l.style.animationDelay = `${-Math.random() * dur}s`;
      l.style.setProperty('--dy', `${180 + Math.random() * 380}%`); l.style.setProperty('--spin', `${300 + Math.random() * 500}deg`);
      box.append(l);
    }
    for (const m of fl.moths || []) {                       // moths fluttering around a lit window
      const e = el('div', 'moth', '<svg viewBox="0 0 20 12"><path d="M10 6 C 6 0, 0 1, 2 6 C 0 11, 6 12, 10 6 C 14 12, 20 11, 18 6 C 20 1, 14 0, 10 6 Z" /></svg>');
      e.style.left = `${m.x}%`; e.style.top = `${m.y}%`; e.style.animationDuration = `${5 + Math.random() * 4}s`; e.style.animationDelay = `${-Math.random() * 5}s`;
      box.append(e);
    }
    plate.append(box);
  }
  if (st.ripple) {                                 // drip ripple every N seconds (+ drip sound)
    const r = st.ripple, rip = el('div', 'ripple');
    rip.style.left = `${r.x}%`; rip.style.top = `${r.y}%`; rip.style.setProperty('--every', `${r.every ?? 8}s`);
    plate.append(rip);
    if (r.sfx) { later(() => audio.sfx(r.sfx), 50); every(() => audio.sfx(r.sfx), (r.every ?? 8) * 1000); }
  }
  if (st.ambient) plate.classList.add(`amb-${st.ambient}`);
}

// Place a CG on the plate. view = {x,y,w,h} in % of the image: that rect fills the plate (page scroll beats).
// views = [{view, dur, hold, warp, layer}]: a slow camera scroll across one page (e.g. hold -> her face -> his face -> zoom out).
function placeCG(plate, img, p) {
  const views = p.views || (p.view ? [{ view: p.view }] : null);
  if (!views) { img.style.inset = '0'; img.style.width = img.style.height = '100%'; img.style.objectFit = p.fit || 'cover'; if (p.focus) img.style.objectPosition = p.focus; return; }
  let cur = views[0].view;
  const fit = () => {
    const fw = plate.clientWidth, fh = plate.clientHeight, iw = img.naturalWidth, ih = img.naturalHeight;
    if (!fw || !iw) return;
    const v = cur, vw = iw * v.w / 100, vh = ih * v.h / 100;
    const s = v.fit === 'contain' ? Math.min(fw / vw, fh / vh) : Math.max(fw / vw, fh / vh);
    img.style.width = `${iw * s}px`; img.style.height = `${ih * s}px`;
    img.style.left = `${(fw - vw * s) / 2 - iw * v.x / 100 * s}px`;
    img.style.top = `${(fh - vh * s) / 2 - ih * v.y / 100 * s}px`;
  };
  img.addEventListener('load', fit);
  requestAnimationFrame(fit);
  addEventListener('resize', fit);
  let t = (views[0].hold ?? 0);
  const step = (v) => () => {
    img.style.transition = ['left', 'top', 'width', 'height'].map((k) => `${k} ${v.dur ?? 3}s cubic-bezier(.45,0,.3,1)`).join(',');
    cur = v.view; fit();
    if (v.warp != null) audio.setWarp(v.warp, v.dur ?? 3);
    if (v.layer) audio.play(v.layer.track, v.layer, 'layer');
  };
  if (views[0].warp != null) audio.setWarp(views[0].warp);
  if (views[0].layer) audio.play(views[0].layer.track, views[0].layer, 'layer');
  for (const v of views.slice(1)) { later(step(v), t * 1000); t += (v.dur ?? 3) + (v.hold ?? 0); }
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
    const approach = f.approach ?? 0;               // harvest: seen from afar first, the camera creeps in
    const slam = () => {
      cam.style.transition = `transform ${f.ms ?? 100}ms cubic-bezier(.2,1.4,.4,1)`;
      cam.style.transformOrigin = `${f.x ?? 50}% ${f.y ?? 50}%`;
      cam.style.transform = `scale(${f.close ?? f.scale ?? 1.15})`;
      const flash = el('div', 'fx-flash'); flash.style.setProperty('--flash-ms', `${f.flash ?? 150}ms`); frame.append(flash);
      if (f.type === 'harvest') {                   // the only red in the game, then it drains to black
        const red = el('div', 'fx-red'); red.style.left = `${f.x ?? 50}%`; red.style.top = `${f.y ?? 50}%`;
        cam.querySelector('.plate').append(red);
        if (f.drain) {                              // optional: drain to black (off = the moment holds until the player moves on)
          const drain = el('div', 'fx-drain'); drain.style.setProperty('--drain', `${f.drain}s`); frame.append(drain);
          later(() => drain.classList.add('on'), (f.drainDelay ?? 2) * 1000);
        }
      }
    };
    if (approach) {
      cam.style.transformOrigin = '50% 50%'; cam.style.transform = `scale(${f.from ?? 0.7})`;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        cam.style.transition = `transform ${approach}s cubic-bezier(.5,0,.4,1)`; cam.style.transform = 'scale(1)';
      }));
      later(slam, approach * 1000);
    } else slam();
  } else if (f.type === 'shadows') {               // darkness creeping in from the edges, shapes drifting across
    const sh = el('div', 'fx-shadows');
    sh.style.setProperty('--shadow-max', f.strength ?? 0.75);
    sh.style.setProperty('--shadow-in', `${f.duration ?? 8}s`);
    sh.innerHTML = '<i class="vig"></i><i class="blob b1"></i><i class="blob b2"></i><i class="blob b3"></i>';
    frame.append(sh);
  } else if (f.type === 'strands') {
    const s = el('div', 'fx-strands');
    s.innerHTML = [0, 1, 2, 3].map((i) => `<svg viewBox="0 0 40 200" style="left:${18 + i * 19}%;animation-delay:${-i * 2.3}s"><path d="M20 0 C 5 50, 35 100, 18 200" /></svg>`).join('');
    cam.querySelector('.plate').append(s);
  }
}

// Clickable zones on the plate (secret door, the records on the desk).
const HS_ICONS = {
  enter: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 28V12a7 7 0 0 1 14 0v16" /><path d="M16 15v8M12.5 19.5 16 23l3.5-3.5" /></svg>',
  down: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 8h7v6h6v6h7" /><path d="M16 23v6M12.5 25.5 16 29l3.5-3.5" /></svg>',
  examine: '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="14" cy="14" r="7.5" /><path d="M19.5 19.5 26 26" /></svg>',
};
let armed = null;          // touch: first tap shows what a spot is, second tap does it
let lastPointer = 'mouse'; // the kind of pointer that started the current tap
addEventListener('pointerdown', (e) => { lastPointer = e.pointerType || 'mouse'; }, true);

// Clickable places in the picture. Nothing points at them; every few seconds they catch the light for a moment
// (`hint` seconds in), hovering reveals the action and its label, and the cursor changes. On touch, tap once to see, tap again to go.
function addHotspots(plate, p) {
  for (const h of p.hotspots || []) {
    if (!test(h.if)) continue;
    const type = h.type || 'examine';
    const z = el('button', `hotspot type-${type}${h.always ? ' always' : ''}${h.secret && secretRevealed() ? ' revealed' : ''}`);
    const label = h.label || (type === 'examine' ? 'Look closer' : 'Go');
    z.setAttribute('aria-label', label);
    Object.assign(z.style, { left: `${h.x}%`, top: `${h.y}%`, width: `${h.w}%`, height: `${h.h}%` });
    z.style.setProperty('--shine-every', `${h.every ?? 9}s`);
    const mark = el('span', 'hs-mark', HS_ICONS[type] || HS_ICONS.examine);
    const lbl = el('span', 'hs-label'); lbl.textContent = label;
    mark.append(lbl); z.append(mark, el('span', 'hs-shine'));
    later(() => z.classList.add('clue'), (h.hint ?? 4) * 1000);
    z.onpointerenter = () => z.classList.add('found');
    z.onclick = (e) => {
      e.stopPropagation();
      if (busy) return;
      if (lastPointer !== 'mouse' && armed !== z) { armed?.classList.remove('armed'); armed = z; z.classList.add('armed', 'found'); return; }
      armed = null;
      busy = true; typing?.finish(); holdUntil = 0; clearText(); setPortrait(null);
      for (const [k, v] of Object.entries(h.set || {})) S.flags[k] = v;
      z.classList.add('chosen');
      const cam = z.closest('.cam'), r = z.getBoundingClientRect(), c = cam.getBoundingClientRect();
      const secs = h.zoomSecs ?? (type === 'examine' ? 1.4 : 2.8);
      cam.style.transformOrigin = `${((r.left + r.width / 2 - c.left) / c.width * 100).toFixed(1)}% ${((r.top + r.height / 2 - c.top) / c.height * 100).toFixed(1)}%`;
      cam.style.transition = `transform ${secs}s cubic-bezier(.55,0,.35,1)`;
      cam.style.transform = `scale(${h.zoom ?? (type === 'examine' ? 1.5 : 2.6)})`;
      if (type !== 'examine') { const dk = el('div', 'fx-drain'); dk.style.setProperty('--drain', `${secs * 0.6}s`); cam.parentNode.append(dk); later(() => dk.classList.add('on'), secs * 400); }
      later(() => { busy = false; go(h.goto || null); }, secs * 1000);
    };
    plate.append(z);
  }
}

// Clicking the picture where nothing is: the places you can go catch the light together.
function hintHotspots() {
  $stage.querySelectorAll('.hotspot').forEach((z) => { z.classList.remove('nudge'); void z.offsetWidth; z.classList.add('nudge'); });
}
$stage.addEventListener('click', (e) => { if (armed && !e.target.closest('.hotspot')) { armed.classList.remove('armed'); armed = null; } }, true);

// Manga thought panel: speed lines bursting round an inner thought, on black (or white).
function burstSVG(mode = 'black', seed = 7) {
  let r = seed; const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  const lines = [];
  for (let i = 0; i < 150; i++) {
    const a = (i / 150) * Math.PI * 2 + rnd() * 0.03, inner = 0.62 + rnd() * 0.18, outer = 1.0 + rnd() * 0.35;
    const w = 0.5 + rnd() * 1.6, cx = 50, cy = 50, rx = 34, ry = 44;
    const x1 = cx + Math.cos(a) * rx * inner, y1 = cy + Math.sin(a) * ry * inner, x2 = cx + Math.cos(a) * rx * outer, y2 = cy + Math.sin(a) * ry * outer;
    const nx = -Math.sin(a) * w * 0.35, ny = Math.cos(a) * w * 0.35;
    lines.push(`<polygon points="${x1.toFixed(2)},${y1.toFixed(2)} ${(x2 + nx).toFixed(2)},${(y2 + ny).toFixed(2)} ${(x2 - nx).toFixed(2)},${(y2 - ny).toFixed(2)}"/>`);
  }
  return `<svg class="burst burst-${mode}" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><g>${lines.join('')}</g></svg>`;
}

// ---------------- rendering ----------------
function clearText() { stopTyping(); $stage.querySelectorAll('.text, .choices').forEach((n) => n.remove()); }

function render({ fromBlack = false, fadeIn } = {}) {
  const p = panel(), st = settingFor(p);
  busy = false; clearTimers(); clearText();
  for (const [k, v] of Object.entries(p.set || {})) S.flags[k] = v;   // flags set on arrival (e.g. the palette swap)

  const cut = p.cut || p.anim?.in === 'none';
  const dur = fadeIn ?? (fromBlack ? (p.anim?.duration ?? G.meta.sceneFade ?? 0.6) : (p.xfade ?? p.anim?.duration ?? G.meta.xfade ?? 0.6));
  // panels with text keep a dialog band at the bottom, so the box never sits on the art
  const wrap = el('div', `wrap${p.lines?.length && !p.black && !p.burst ? ' banded' : ''}`);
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

  if (p.burst) {
    plate.classList.add(`burst-bg-${p.burst}`);
    plate.insertAdjacentHTML('beforeend', burstSVG(p.burst, (S.panel + 3) * 7));
  } else if (p.black) {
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
  if (!$home.isConnected || !$music.isConnected || !$back.isConnected) mountMusic();
  if (cut) olds.forEach((o) => o.remove()); else later(() => olds.forEach((o) => o.remove()), dur * 1000 + 50);

  if (p.cg || p.black || p.burst) setPortrait(null);
  applyFx(frame, cam, p.fx);

  playMusic(p.music);
  if (p.layer && 'track' in p.layer) audio.play(p.layer.track, p.layer, 'layer');
  if (p.musicWarp != null) audio.setWarp(p.musicWarp);
  if (p.silence) audio.duck(p.silence);
  if (p.sfx) audio.sfx(p.sfx);
  if (p.stopMusicAfter != null) later(() => audio.stopNow(), p.stopMusicAfter * 1000);

  // No timers decide anything: `auto` is how long a beat's animation needs; after that a quiet ▾ invites the next click.
  waitUntil = p.auto ? Date.now() + p.auto * 1000 : 0;
  if (p.auto && !p.lines?.length) later(() => { const n = el('div', 'continue-hint', '▾'); wrap.append(n); }, p.auto * 1000);

  renderLine();
  if (DEV) renderDev();
}

function snapshot() {
  const top = history[history.length - 1];
  if (top && top.scene === S.scene && top.panel === S.panel && top.line === S.line) return;
  history.push({ scene: S.scene, panel: S.panel, line: S.line, flags: { ...S.flags } });
  if (history.length > 400) history.shift();
  syncBack();
}

if (DEV) window.__audio = audio;
if (DEV) window.__line = () => {   // who should be on screen for the current line (QA)
  const p = panel(), l = p?.lines?.[S.line]; if (!l) return null;
  const who = l.portrait ?? l.speaker ?? (!l.speaker && l.style === 'thought' ? G.meta.thoughtSpeaker : null);
  return { who: G.characters?.[who]?.portrait ? who : null, cg: !!p.cg, burst: !!p.burst };
};
if (DEV) window.__hb = () => ({ scene: S?.scene, panel: panel()?.id, line: S?.line, expected: panel()?.lines?.[S?.line]?.text ?? null });

function renderLine() {
  stopTyping();
  $stage.querySelector('.text')?.remove();
  const p = panel(), line = p.lines?.[S.line];
  if (line || !p.lines?.length) snapshot();
  if (!line) return p.auto ? null : showChoices();
  setPortrait(portraitFor(line));
  const style = { ...(G.styles?.[line.style || (line.speaker ? 'dialog' : 'narration')] || {}), ...(p.text || {}), ...(line.css || {}) };
  const inBurst = !!p.burst;
  const box = el('div', inBurst ? `text burst-text on-${p.burst}` : `text pos-${line.position || style.position || 'bottom'} box-${style.box || 'dark'}${style.align === 'center' ? ' align-center' : ''}`);
  box.style.fontFamily = fontFamily(style.font || G.meta.defaultFont);
  box.style.fontSize = `calc(${style.size || 22}px * var(--scale, 1))`;
  if (style.color && !inBurst) box.style.color = style.color;
  if (style.italic) box.style.fontStyle = 'italic';
  if (line.speaker) {
    const ch = G.characters?.[line.speaker];
    const sp = el('span', 'speaker'); sp.textContent = ch?.name || line.speaker; if (ch?.color) sp.style.color = ch.color; box.append(sp);
  }
  const body = el('span'); box.append(body);
  $stage.append(box);
  if (line.sfx) audio.sfx(line.sfx);
  if (line.silence) audio.duck(line.silence);                 // the music falls away for a moment
  const go_ = () => type(body, line.text || '', line.speed ?? G.meta.textSpeed ?? 25, box, () => {
    if (line.heavy) holdUntil = Date.now() + (G.meta.heavyHold ?? 1.5) * 1000;   // let it land
  });
  if (line.pause) {   // a beat of silence before the words; a click skips the wait
    stopTyping();
    const hold = { timer: null }; typing = hold;
    const start = () => { if (typing === hold && panel()?.lines?.[S.line] === line) { typing = null; go_(); } };
    hold.finish = start;
    later(start, line.pause * 1000);
  } else go_();
}

// Each line owns its typewriter: an older one can never stop, finish or overwrite a newer line.
function stopTyping() { if (typing?.timer) clearInterval(typing.timer); typing = null; }
function type(node, text, cps, box, done) {
  stopTyping();
  const me = { timer: null };
  me.finish = () => { clearInterval(me.timer); node.textContent = text; box.classList.add('cursor'); if (typing === me) typing = null; done?.(); };
  if (!cps || cps <= 0) return me.finish();
  let i = 0;
  typing = me;
  me.timer = setInterval(() => { node.textContent = text.slice(0, ++i); if (i >= text.length) me.finish(); }, 1000 / cps);
}

function showChoices() {
  const p = panel(), list = (p.choices || []).filter((c) => test(c.if));
  if (!list.length) return false;
  busy = true;
  $back.classList.toggle('off', history.length < 2 || chapterOf(history[history.length - 2].scene)?.id !== chapterOf(S.scene)?.id);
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
  if (Date.now() < waitUntil && !p.lines?.length) return;   // let the beat finish
  if (S.line < (p.lines?.length || 0) - 1) { S.line++; save(); return renderLine(); }
  if (Date.now() < waitUntil) return;
  if (p.choices?.length && showChoices()) return;
  if (p.explore) return hintHotspots();              // the way on is somewhere in the picture: find it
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
// Home: back to the main menu (progress is kept, so Continue picks it up; Start begins again).
const $home = el('button', 'music-btn home-btn');
$home.innerHTML = `${FRAME_SVG(64, 64, 12)}<svg class="notes" viewBox="0 0 64 64" aria-hidden="true"><g><path d="M32 13 L10 31 h6 v19 h12 V38 h8 v12 h12 V31 h6 Z"/></g></svg>`;
$home.setAttribute('aria-label', 'Main menu');
$home.onclick = (e) => { e.stopPropagation(); audio.stopNow(); audio.setWarp(0, 0.1); titleScreen(); };
// Back: one step at a time, within the current chapter. Flags go back too, so choices and clues can be redone.
const $back = el('button', 'music-btn back-btn');
$back.innerHTML = `${FRAME_SVG(64, 64, 12)}<svg class="notes" viewBox="0 0 64 64" aria-hidden="true"><g><path d="M38 16 L20 32 L38 48 L43 43 L30 32 L43 21 Z"/></g></svg>`;
$back.setAttribute('aria-label', 'Back');
$back.onclick = (e) => { e.stopPropagation(); goBack(); };
function canGoBack() {
  if (!S || history.length < 2 || $stage.querySelector('.screen')) return false;
  if (busy && !$stage.querySelector('.choices')) return false;   // mid-transition / zooming into a spot
  const prev = history[history.length - 2];
  return chapterOf(prev.scene)?.id === chapterOf(S.scene)?.id;
}
function syncBack() { $back.classList.toggle('off', !canGoBack()); }
function goBack() {
  if (!canGoBack()) return;
  history.pop();                                   // where we are
  const prev = history.pop();                      // where we go (it is pushed again when shown)
  clearTimers(); stopTyping(); holdUntil = 0; waitUntil = 0; armed = null;
  const sceneChanged = prev.scene !== S.scene;
  S.scene = prev.scene; S.panel = prev.panel; S.line = prev.line; S.flags = { ...prev.flags };
  if (sceneChanged) { sceneStart = performance.now(); playMusic(scene().music); }
  busy = false; save(); render({});
}

const mountMusic = () => { syncMusic(); $stage.append($music); if (!$stage.querySelector('.screen.menu')) $stage.append($home, $back); else { $home.remove(); $back.remove(); } syncBack(); };

function titleScreen() {
  clearTimers(); setPortrait(null); history = [];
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
  if (seen.length) {
    const list = el('div', 'endings-list');
    for (const [eid, e] of Object.entries(G.endings || {})) {
      const row = el('div', `ending-row${seen.includes(eid) ? ' got' : ''}`);
      row.textContent = seen.includes(eid) ? e.title : `???  ·  ${e.hint || ''}`;
      list.append(row);
    }
    btns.append(list);
  }
  s.append(btns);
  $stage.innerHTML = ''; $stage.append(s); mountMusic();
  // menu music starts with the first touch (browsers block sound before that)
  const kick = () => { audio.unlock(); if (!audio.muted && $stage.querySelector('.screen.menu')) audio.play(G.meta.menuMusic, { fade: 2 }); };
  if (audio.ctx?.state === 'running') kick(); else s.addEventListener('pointerdown', kick, { once: true });
}

function start(fresh) {
  audio.unlock();
  // menu music fades out, unless the first scene keeps the same track (then it simply carries on)
  const firstTrack = G.scenes[fresh ? G.meta.startScene : JSON.parse(localStorage.getItem(SAVE_KEY) || '{}').scene || G.meta.startScene]?.music?.track;
  if (firstTrack !== G.meta.menuMusic) audio.play(null, { fade: 1.2 });
  $stage.innerHTML = ''; mountMusic();
  audio.setWarp(0, 0.1);
  history = [];
  if (fresh || !localStorage.getItem(SAVE_KEY)) { S = freshState(); lastChapter = null; return enterScene(S.scene, 0, { hold: false }); }
  S = JSON.parse(localStorage.getItem(SAVE_KEY));
  if (!G.scenes[S.scene]) S = freshState();
  lastChapter = chapterOf(S.scene)?.id ?? null;
  playMusic(scene().music);
  settle({ fromBlack: true });
}

function showEnding(id) {
  clearTimers(); clearText(); setPortrait(null); audio.setWarp(0, 4);
  if (id) { const seen = new Set(seenEndings()); seen.add(id); localStorage.setItem(SEEN_KEY, JSON.stringify([...seen])); }
  localStorage.removeItem(SAVE_KEY);
  const end = G.endings?.[id] || {};
  const s = el('div', 'screen ending-card');
  s.append(titleEl(end.title || 'The End'));
  if (end.cause) { const c = el('p', 'ending-cause'); c.textContent = end.cause; s.append(c); }
  const found = seenEndings().length, total = Object.keys(G.endings || {}).length;
  s.append(el('div', 'small', `Endings found: ${found} / ${total}`));
  const b = menuButton('Back to the menu', () => { audio.play(null, { fade: 1.5 }); titleScreen(); }, 'secondary');
  s.append(b); $stage.append(s); syncBack();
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
  d.querySelector('#devjump').onchange = (e) => { const [sid, i] = e.target.value.split('|'); S.line = 0; enterScene(sid, +i, { hold: false, card: false }); };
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
    enterScene(S.scene, isNaN(+params.get('panel')) ? params.get('panel') : +(params.get('panel') || 0), { hold: false, card: params.has('cards') });
  } else titleScreen();
}

$stage.addEventListener('click', advance);
addEventListener('pointerdown', () => audio.unlock(), { once: true });
addEventListener('keydown', (e) => {
  if (e.key === ' ' || e.key === 'Enter') { if (!busy) { e.preventDefault(); advance(); } }
  if (e.key === 'ArrowLeft' || e.key === 'Backspace') { e.preventDefault(); goBack(); }
  if (!DEV || !S) return;
  if (e.key === 'ArrowRight') go(null);

  if (e.key === 'r') { S = freshState(); lastChapter = null; enterScene(S.scene, 0, { hold: false }); }
});
const rescale = () => document.documentElement.style.setProperty('--scale', Math.min($stage.clientWidth / 600, $stage.clientHeight / 900).toFixed(3));
addEventListener('resize', rescale);
new ResizeObserver(rescale).observe($stage);
rescale();
boot();
