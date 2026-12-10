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

// ---------------- rendering ----------------
function render() {
  const sc = scene(), p = panel(), setting = G.settings?.[p.setting || sc.setting] || {};
  busy = false;
  $stage.innerHTML = '';
  $stage.style.setProperty('--aspect', G.meta.aspect || '2/3');

  const wrap = el('div', `layout-${p.layout || 'full'}`);
  const frame = el('div', `frame in-${p.anim?.in || 'fade'}`);
  frame.style.setProperty('--dur', `${p.anim?.duration ?? 0.8}s`);

  const bgUrl = p.bg ?? setting.bg;
  if (bgUrl) { const b = el('img', 'bg' + (p.anim?.kenburns ? ' kenburns' : '')); b.src = bgUrl; b.alt = ''; frame.append(b); }
  if (p.image) { const a = el('img', 'art'); a.src = p.image; a.alt = ''; a.style.objectFit = p.imageFit || 'cover'; frame.append(a); }

  const sprites = el('div', 'sprites');
  for (const s of p.sprites || []) {
    const ch = G.characters?.[s.char] || {};
    const url = ch.sprites?.[s.pose || 'neutral'];
    const x = { left: 25, center: 50, right: 75 }[s.pos] ?? parseFloat(s.pos ?? 50);
    let node;
    if (url) { node = el('img', `sprite in-${s.anim || 'fade'}${s.flip ? ' flip' : ''}`); node.src = url; }
    else if (DEV) node = el('div', 'sprite-missing', `${esc(ch.name || s.char)}<br>${esc(s.pose || 'neutral')}`);
    if (!node) continue;
    node.style.left = `${x}%`; if (s.scale) node.style.height = `${88 * s.scale}%`;
    sprites.append(node);
  }
  frame.append(sprites);

  const tint = p.filter?.tint ?? setting.tint ?? 'none';
  frame.append(el('div', `tint tint-${tint}`));
  const tone = el('div', 'tone'); tone.style.setProperty('--tone', p.filter?.screentone ?? setting.screentone ?? 0); frame.append(tone);
  document.body.classList.toggle('warp', !!(p.filter?.warp ?? (S.flags.truth_found && G.meta.warpAfterTruth)));

  wrap.append(frame);
  $stage.append(wrap);

  playMusic(p.music);
  if (p.sfx) audio.sfx(p.sfx);

  renderLine();
  if (DEV) renderDev();
}

function renderLine() {
  $stage.querySelector('.text')?.remove();
  const p = panel(), line = p.lines?.[S.line];
  if (!line) return showChoices();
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
  if (S.line < (p.lines?.length || 0) - 1) { S.line++; save(); return renderLine(); }
  if (p.choices?.length && showChoices()) return;
  go(p.goto || null);
}

// ---------------- screens ----------------
function titleScreen() {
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
