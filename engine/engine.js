// The Hansen Bell — data-driven panel engine. All content lives in game data (data/game.json or Supabase).
//
// goto targets:  "panelId" (same scene) | "scene:sceneId" | "end:endingId" | "@next" (the scene's `next`)
// conditions:    { flag: true/false, ... }   all must match
import { loadGame, watchGame } from './data.js';
import { Audio } from './audio.js';

const params = new URLSearchParams(location.search);
const DEV = params.has('dev');
const SAVE_KEY = 'hansen-save-v1';
const SEEN_KEY = 'hansen-endings';

const $stage = document.getElementById('stage');
const audio = new Audio();
let G = null;               // game data
let S = null;               // state { scene, panel, line, flags }
let typing = null;          // active typewriter
let busy = false;           // waiting on choices

// ---------------- helpers ----------------
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FONT_HOSTS = ['https://fonts.googleapis.com/', 'https://fonts.bunny.net/'];
const titleEl = (text) => { const t = el('h1'); t.textContent = text; t.style.fontFamily = fontFamily('title'); return t; };
const test = (cond) => !cond || Object.entries(cond).every(([k, v]) => !!S.flags[k] === !!v);
const scene = () => G.scenes[S.scene];
const panel = () => scene()?.panels[S.panel];
const cssUrl = (u) => `url("${encodeURI(String(u)).replace(/["()]/g, (c) => '%' + c.charCodeAt(0).toString(16))}")`;
const fontFamily = (key) => G.fonts?.[key]?.family || key || 'Georgia, serif';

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

// ---------------- state ----------------
function freshState(sceneId = G.meta.startScene) { return { scene: sceneId, panel: 0, line: 0, flags: { ...(G.flags || {}) } }; }
function save() { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); }
function seenEndings() { return JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); }

function enterScene(id, panelRef = 0) {
  if (!G.scenes[id]) return showError(`Unknown scene "${id}"`);
  S.scene = id; S.line = 0;
  const sc = scene();
  for (const [k, v] of Object.entries(sc.onEnter?.set || {})) S.flags[k] = v;
  playMusic(sc.music);
  S.panel = typeof panelRef === 'string' ? Math.max(0, sc.panels.findIndex((p) => p.id === panelRef)) : panelRef;
  settle();
}

// Skip panels whose `if` fails and resolve branch panels, then render.
function settle(guard = 0) {
  if (guard > 200) return showError('Branch loop detected');
  const sc = scene();
  if (S.panel >= sc.panels.length) return go(sc.next ? `scene:${sc.next}` : 'end:');
  const p = panel();
  if (!test(p.if)) { S.panel++; return settle(guard + 1); }
  if (p.branch) {
    const hit = p.branch.find((b) => test(b.if));
    return go(hit ? hit.goto : (p.goto || null), guard + 1);
  }
  save(); render();
}

function go(target, guard = 0) {
  S.line = 0;
  if (!target) { S.panel++; return settle(guard); }
  if (target === '@next') return go(scene().next ? `scene:${scene().next}` : 'end:', guard);
  if (target.startsWith('scene:')) return enterScene(target.slice(6));
  if (target.startsWith('end:')) return showEnding(target.slice(4));
  const i = scene().panels.findIndex((p) => p.id === target);
  if (i < 0) return showError(`Unknown panel "${target}" in ${S.scene}`);
  S.panel = i; settle(guard);
}

// ---------------- world variant (warm -> night) ----------------
// The whole world sours at once: settings and character poses swap together.
// meta.variants: [{ if: {truth_found: true}, variant: 'night' }]; a scene can force one with `variant`.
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
// One portrait at a time, chosen by the speaking line; crossfades when it changes.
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
  return url ? { who, pose, url, side: ch.portrait.side || 'left', height: ch.portrait.height || 60 } : null;
}

function setPortrait(pt) {
  const key = pt ? `${pt.who}:${pt.pose}` : null;
  if (key === portraitKey) return;
  portraitKey = key;
  const ms = (G.meta.portraitFade ?? 0.2) * 1000;
  $portrait.style.setProperty('--pfade', `${ms}ms`);
  for (const old of [...$portrait.children]) { old.classList.remove('on'); setTimeout(() => old.remove(), ms); }
  $stage.classList.toggle('has-portrait', !!pt);
  if (!pt) return;
  const box = el('div', `portrait side-${pt.side}`);
  box.style.height = `${pt.height}%`;
  const img = el('img'); img.src = pt.url; img.alt = G.characters[pt.who]?.name || pt.who;
  box.append(img); $portrait.append(box);
  requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('on')));
}

// ---------------- background layers ----------------
// Each background = still image + optional living layers. Stillness is the default.
function bgLayers(cam, st, p) {
  const bgUrl = p.bg ?? st.bg;
  if (bgUrl) { const b = el('img', 'bg'); b.src = bgUrl; b.alt = ''; if (st.focus) b.style.objectPosition = st.focus; cam.append(b); }
  if (st.sky?.texture && st.sky?.mask) {           // sky strip drifting sideways, masked to the sky shape
    const s = el('div', 'sky');
    s.style.backgroundImage = cssUrl(st.sky.texture);
    s.style.backgroundSize = `200% ${st.sky.height ?? 40}%`;
    s.style.setProperty('--mask', cssUrl(st.sky.mask));
    s.style.setProperty('--sky-dur', `${st.sky.speed ?? 60}s`);
    cam.append(s);
  }
  if (st.shimmer) { const s = el('img', 'shimmer'); s.src = st.shimmer; s.alt = ''; cam.append(s); }   // same frame, alt light: crossfades
  if (st.stars) { const s = el('img', 'stars'); s.src = st.stars; s.alt = ''; cam.append(s); }
  if (st.glow) { const g = el('img', 'glow'); g.src = st.glow; g.alt = ''; cam.append(g); }
  if (st.dust) {                                    // a few motes drifting in the light
    const d = el('div', 'dust'), r = st.dust;
    for (let i = 0; i < (r.count ?? 14); i++) {
      const m = el('i');
      m.style.left = `${r.x + Math.random() * r.w}%`; m.style.top = `${r.y + Math.random() * r.h}%`;
      m.style.animationDelay = `${-Math.random() * 14}s`; m.style.animationDuration = `${10 + Math.random() * 8}s`;
      d.append(m);
    }
    cam.append(d);
  }
  if (st.mist) cam.append(el('div', 'mist'));
  if (st.ambient) cam.classList.add(`amb-${st.ambient}`);   // e.g. cold-flicker
}

// Place a CG inside the frame. view = {x,y,w,h} in % of the image: that rect fills the frame (page scroll beats).
function placeCG(frame, img, p) {
  if (!p.view) { img.style.inset = '0'; img.style.width = img.style.height = '100%'; img.style.objectFit = p.fit || 'cover'; return; }
  const fit = () => {
    const fw = frame.clientWidth, fh = frame.clientHeight, iw = img.naturalWidth, ih = img.naturalHeight;
    if (!fw || !iw) return;
    const v = p.view, vw = iw * v.w / 100, vh = ih * v.h / 100;
    const s = Math.max(fw / vw, fh / vh);
    img.style.width = `${iw * s}px`; img.style.height = `${ih * s}px`;
    img.style.left = `${(fw - vw * s) / 2 - iw * v.x / 100 * s}px`;
    img.style.top = `${(fh - vh * s) / 2 - ih * v.y / 100 * s}px`;
  };
  img.addEventListener('load', fit);
  requestAnimationFrame(fit);               // after the frame is in the DOM and has a size
  addEventListener('resize', fit);
}

// Panel animation: push | flicker | cold-flicker | glow | punch | strands (an array combines them; keep it to one per scene)
function applyFx(frame, cam, fx) {
  if (Array.isArray(fx)) return fx.forEach((x) => applyFx(frame, cam, x));
  if (!fx) return;
  const f = typeof fx === 'string' ? { type: fx } : fx;
  if (f.type === 'push') {
    cam.style.transition = `transform ${f.duration ?? 8}s ${f.ease || 'cubic-bezier(.3,0,.2,1)'}`;
    cam.style.transformOrigin = f.origin || 'center';
    requestAnimationFrame(() => requestAnimationFrame(() => { cam.style.transform = `scale(${f.scale ?? 1.05})`; }));
  } else if (f.type === 'flicker' || f.type === 'cold-flicker') {
    cam.classList.add(`amb-${f.type}`);
  } else if (f.type === 'glow') {
    const g = el('div', 'fx-glow');
    g.style.left = `${f.x ?? 50}%`; g.style.top = `${f.y ?? 50}%`; g.style.width = g.style.height = `${f.r ?? 15}%`;
    g.style.transitionDuration = `${f.duration ?? 2.5}s`;
    cam.append(g); setTimeout(() => g.classList.add('on'), (f.delay ?? 1) * 1000);
  } else if (f.type === 'punch') {
    cam.classList.add('fx-punch'); frame.append(el('div', 'fx-flash'));
  } else if (f.type === 'strands') {
    const s = el('div', 'fx-strands');
    s.innerHTML = [0, 1, 2, 3].map((i) => `<svg viewBox="0 0 40 200" style="left:${18 + i * 19}%;animation-delay:${-i * 2.3}s"><path d="M20 0 C 5 50, 35 100, 18 200" /></svg>`).join('');
    cam.append(s);
  }
}

// ---------------- rendering ----------------
let autoTimer = null;

function render() {
  const p = panel(), st = settingFor(p);
  busy = false;
  clearTimeout(autoTimer);
  $stage.innerHTML = '';
  $stage.style.setProperty('--aspect', G.meta.aspect || '2/3');

  const wrap = el('div', `layout-${p.cg || p.black ? 'full' : p.layout || 'full'}`);
  const frame = el('div', `frame in-${p.anim?.in || 'fade'}`);
  frame.style.setProperty('--dur', `${p.anim?.duration ?? 0.8}s`);
  const cam = el('div', 'cam');
  frame.append(cam);

  if (p.black) {
    // hard cut to black: nothing on screen
  } else if (p.cg) {
    // CG takeover: the illustration replaces background, sprites and portraits
    const a = el('img', 'cg'); a.src = p.cg; a.alt = ''; cam.append(a); placeCG(frame, a, p);
  } else {
    bgLayers(cam, st, p);
    if (p.image) { const a = el('img', 'art'); a.src = p.image; a.alt = ''; a.style.objectFit = p.imageFit || 'cover'; cam.append(a); }
    const sprites = el('div', 'sprites');
    for (const s of p.sprites || []) {
      const ch = G.characters?.[s.char] || {};
      const url = ch.sprites?.[s.pose || ch.defaultPose || 'neutral'];
      const x = { left: 25, center: 50, right: 75 }[s.pos] ?? parseFloat(s.pos ?? 50);
      let node;
      if (url) { node = el('img', `sprite in-${s.anim || 'fade'}${s.flip ? ' flip' : ''}`); node.src = url; }
      else if (DEV) node = el('div', 'sprite-missing', `${esc(ch.name || s.char)}<br>${esc(s.pose || 'neutral')}`);
      if (!node) continue;
      node.style.left = `${x}%`; if (s.scale) node.style.height = `${88 * s.scale}%`;
      sprites.append(node);
    }
    cam.append(sprites);
    frame.append(el('div', `tint tint-${p.filter?.tint ?? st.tint ?? 'none'}`));
    const tone = el('div', 'tone'); tone.style.setProperty('--tone', p.filter?.screentone ?? st.screentone ?? 0); frame.append(tone);
  }
  document.body.classList.toggle('warp', !!(p.filter?.warp ?? (S.flags.truth_found && G.meta.warpAfterTruth)));

  wrap.append(frame);
  $stage.append(wrap, $portrait);
  if (p.cg || p.black) setPortrait(null);
  applyFx(frame, cam, p.fx);

  playMusic(p.music);
  if (p.sfx) audio.sfx(p.sfx);

  if (p.auto) {   // timed beat (no click needed): e.g. fade in, hold, move on
    const here = `${S.scene}|${S.panel}`;
    autoTimer = setTimeout(() => { if (`${S.scene}|${S.panel}` === here && !busy) go(p.goto || null); }, p.auto * 1000);
  }

  renderLine();
  if (DEV) renderDev();
}

function renderLine() {
  $stage.querySelector('.text')?.remove();
  const p = panel(), line = p.lines?.[S.line];
  if (!line) return showChoices();
  setPortrait(portraitFor(line));
  const style = { ...(G.styles?.[line.style || (line.speaker ? 'dialog' : 'narration')] || {}), ...(p.text || {}), ...(line.css || {}) };
  const box = el('div', `text pos-${line.position || style.position || 'bottom'} box-${style.box || 'dark'}${style.align === 'center' ? ' align-center' : ''}`);
  box.style.fontFamily = fontFamily(style.font || G.meta.defaultFont);
  box.style.fontSize = `calc(${style.size || 22}px * var(--scale, 1))`;
  if (style.color) box.style.color = style.color;
  if (style.italic) box.style.fontStyle = 'italic';
  if (line.speaker) {
    const ch = G.characters?.[line.speaker];
    const sp = el('span', 'speaker', esc(ch?.name || line.speaker)); if (ch?.color) sp.style.color = ch.color; box.append(sp);
  }
  const body = el('span'); box.append(body);
  $stage.append(box);
  if (line.sfx) audio.sfx(line.sfx);
  type(body, line.text || '', line.speed ?? G.meta.textSpeed ?? 28, box);
}

function type(node, text, cps, box) {
  clearInterval(typing?.timer);
  if (!cps || cps <= 0) { node.textContent = text; box.classList.add('cursor'); typing = null; return; }
  let i = 0;
  typing = { finish: () => { clearInterval(typing.timer); node.textContent = text; box.classList.add('cursor'); typing = null; } };
  typing.timer = setInterval(() => { node.textContent = text.slice(0, ++i); if (i >= text.length) typing?.finish(); }, 1000 / cps);
}

function showChoices() {
  const p = panel(), list = (p.choices || []).filter((c) => test(c.if));
  if (!list.length) return false;
  busy = true;
  const box = el('div', 'choices');
  list.forEach((c, i) => {
    const b = el('button', 'choice', esc(c.label));
    b.onclick = (e) => { e.stopPropagation(); for (const [k, v] of Object.entries(c.set || {})) S.flags[k] = v; busy = false; go(c.goto || null); };
    box.append(b); if (i === 0) setTimeout(() => b.focus(), 50);
  });
  $stage.append(box);
  return true;
}

function advance() {
  if (!G || busy || $stage.querySelector('.screen')) return;
  if (typing) return typing.finish();
  const p = panel();
  if (p.auto && !p.lines?.length) return;   // timed beats play out; clicks don't skip them
  if (S.line < (p.lines?.length || 0) - 1) { S.line++; save(); return renderLine(); }
  if (p.choices?.length && showChoices()) return;
  go(p.goto || null);
}

// ---------------- screens ----------------
function titleScreen() {
  setPortrait(null);
  const saved = localStorage.getItem(SAVE_KEY);
  const seen = seenEndings();
  const s = el('div', 'screen');
  s.append(titleEl(G.meta.title), el('div', 'small', 'Jerusalem, 1900'));
  const begin = el('button', '', 'Begin'); begin.onclick = (e) => { e.stopPropagation(); start(true); };
  s.append(begin);
  if (saved) { const c = el('button', '', 'Continue'); c.onclick = (e) => { e.stopPropagation(); start(false); }; s.append(c); }
  if (seen.length) s.append(el('div', 'small', `Endings found: ${seen.length}/${Object.keys(G.endings || {}).length}`));
  $stage.innerHTML = ''; $stage.append(s);
}

function start(fresh) {
  if (fresh || !localStorage.getItem(SAVE_KEY)) { S = freshState(); enterScene(S.scene); return; }
  S = JSON.parse(localStorage.getItem(SAVE_KEY));
  if (!G.scenes[S.scene]) S = freshState();
  const sc = scene(); playMusic(sc.music);
  settle();
}

function showEnding(id) {
  setPortrait(null);
  if (id) { const seen = new Set(seenEndings()); seen.add(id); localStorage.setItem(SEEN_KEY, JSON.stringify([...seen])); }
  localStorage.removeItem(SAVE_KEY);
  const s = el('div', 'screen');
  s.append(titleEl(G.endings?.[id]?.title || 'The End'));
  const b = el('button', '', 'Return'); b.onclick = (e) => { e.stopPropagation(); audio.play(null, { fade: 2 }); titleScreen(); };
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
  d.querySelector('#devjump').onchange = (e) => { const [sid, i] = e.target.value.split('|'); S.line = 0; enterScene(sid, +i); };
  d.querySelectorAll('.flag').forEach((f) => f.onclick = () => { S.flags[f.dataset.k] = !S.flags[f.dataset.k]; renderDev(); });
}

// ---------------- boot ----------------
function applyData(data, source) {
  const first = !G;
  G = data; audio.setLibrary(G.audio); loadFonts();
  document.title = G.meta.title;
  if (first) return;
  if (!S || $stage.querySelector('.screen')) return titleScreen();
  // hot reload: stay on the same panel (by id) if it still exists
  const curId = scene()?.panels[S.panel]?.id;
  if (!G.scenes[S.scene]) S = freshState();
  const idx = scene().panels.findIndex((p) => p.id === curId);
  S.panel = idx >= 0 ? idx : Math.min(S.panel, scene().panels.length - 1);
  S.line = Math.min(S.line, Math.max(0, (panel()?.lines?.length || 1) - 1));
  for (const k of Object.keys(G.flags || {})) if (!(k in S.flags)) S.flags[k] = G.flags[k];
  const sc = scene(); playMusic(sc.music);
  settle();
  toast(`live update · ${source}`);
}

async function boot() {
  const { data, source } = await loadGame();
  applyData(data, source);
  watchGame(applyData);
  if (DEV) console.info('[hansen] data source:', source);
  if (params.get('scene')) { S = freshState(params.get('scene')); enterScene(S.scene, isNaN(+params.get('panel')) ? params.get('panel') : +(params.get('panel') || 0)); }
  else titleScreen();
}

$stage.addEventListener('click', advance);
addEventListener('keydown', (e) => {
  if (e.key === ' ' || e.key === 'Enter') { if (!busy) { e.preventDefault(); advance(); } }
  if (!DEV || !S) return;
  if (e.key === 'ArrowRight') go(null);
  if (e.key === 'ArrowLeft') { S.panel = Math.max(0, S.panel - 1); S.line = 0; render(); }
  if (e.key === 'r') { S = freshState(); enterScene(S.scene); }
});
addEventListener('resize', () => document.documentElement.style.setProperty('--scale', $stage.clientHeight / 900));
dispatchEvent(new Event('resize'));
boot();
