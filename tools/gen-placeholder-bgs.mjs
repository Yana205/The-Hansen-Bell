// Generates stylized placeholder backgrounds (SVG, 1200x1800 portrait) for every setting,
// following the CLAUDE.md night palette: teal-black sky, amber arches, one cold-blue window max.
// Replace them with mangafied photos (tools/mangafy.html) when ready.
//   node tools/gen-placeholder-bgs.mjs
import { writeFileSync, mkdirSync } from 'node:fs';

const W = 1200, H = 1800;
const out = new URL('../assets/bg/', import.meta.url);
mkdirSync(out, { recursive: true });

const defs = (sky = ['#06121a', '#0d2a33', '#123942']) => `
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${sky[0]}"/><stop offset=".6" stop-color="${sky[1]}"/><stop offset="1" stop-color="${sky[2]}"/>
  </linearGradient>
  <linearGradient id="stone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3428"/><stop offset="1" stop-color="#1c1912"/></linearGradient>
  <radialGradient id="amber"><stop offset="0" stop-color="#ffd08a"/><stop offset=".45" stop-color="#e09a42" stop-opacity=".85"/><stop offset="1" stop-color="#e09a42" stop-opacity="0"/></radialGradient>
  <radialGradient id="cold"><stop offset="0" stop-color="#e8f6ff"/><stop offset=".4" stop-color="#8fcaf0" stop-opacity=".8"/><stop offset="1" stop-color="#5aa0d0" stop-opacity="0"/></radialGradient>
  <filter id="blur"><feGaussianBlur stdDeviation="40"/></filter>
  <filter id="soft"><feGaussianBlur stdDeviation="8"/></filter>
  <pattern id="tone" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="4.5" cy="4.5" r="1.6" fill="#000" opacity=".45"/></pattern>
  <pattern id="bricks" width="120" height="60" patternUnits="userSpaceOnUse"><rect width="120" height="60" fill="none" stroke="#000" stroke-opacity=".28" stroke-width="2"/><line x1="60" y1="30" x2="60" y2="60" stroke="#000" stroke-opacity=".28" stroke-width="2"/><line x1="0" y1="30" x2="120" y2="30" stroke="#000" stroke-opacity=".28" stroke-width="2"/></pattern>
</defs>`;

const clouds = (op = 0.35, color = '#1f4a55') => [
  [250, 180, 380, 70], [820, 120, 420, 80], [600, 330, 520, 60], [150, 420, 300, 50], [1000, 380, 330, 60],
].map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${color}" opacity="${op}" filter="url(#blur)"/>`).join('');

const arch = (x, y, w, h, lit) => {
  const r = w / 2;
  const path = `M${x},${y + h} V${y + r} A${r},${r} 0 0 1 ${x + w},${y + r} V${y + h} Z`;
  const fill = lit === 'amber' ? '#c98838' : lit === 'cold' ? '#a9d8f5' : '#0b0d10';
  const glow = lit ? `<ellipse cx="${x + r}" cy="${y + h * .7}" rx="${w * 1.4}" ry="${h * .9}" fill="url(#${lit})" opacity=".55"/>` : '';
  return `${glow}<path d="${path}" fill="${fill}"/><path d="${path}" fill="none" stroke="#000" stroke-width="5"/>`;
};

const tone = (op = 1) => `<rect width="${W}" height="${H}" fill="url(#tone)" opacity="${op}"/>`;
const svg = (body, sky) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${defs(sky)}${body}</svg>`;

const facade = (yTop, rows, cold = [1, 3], amber = [[0, 0], [0, 2], [1, 1], [0, 4]]) => {
  let s = `<rect x="0" y="${yTop}" width="${W}" height="${1300 - yTop}" fill="url(#stone)"/><rect x="0" y="${yTop}" width="${W}" height="${1300 - yTop}" fill="url(#bricks)"/>`;
  const rowH = (1300 - yTop) / rows;
  for (let r = 0; r < rows; r++) for (let c = 0; c < 5; c++) {
    const lit = cold[0] === r && cold[1] === c ? 'cold' : amber.some(([ar, ac]) => ar === r && ac === c) ? 'amber' : null;
    s += arch(70 + c * 225, yTop + r * rowH + 40, 150, rowH - 70, lit);
  }
  return s + `<rect x="0" y="${yTop - 18}" width="${W}" height="22" fill="#2a251c"/>`;
};

const paving = (y = 1300, warm = true) => {
  let s = `<rect x="0" y="${y}" width="${W}" height="${H - y}" fill="#221e17"/>`;
  for (let i = 0; i < 14; i++) { const yy = y + Math.pow(i / 13, 1.6) * (H - y); s += `<line x1="0" y1="${yy}" x2="${W}" y2="${yy}" stroke="#000" stroke-opacity=".35" stroke-width="3"/>`; }
  for (let i = -10; i <= 10; i++) s += `<line x1="${600 + i * 40}" y1="${y}" x2="${600 + i * 260}" y2="${H}" stroke="#000" stroke-opacity=".3" stroke-width="3"/>`;
  if (warm) s += `<ellipse cx="600" cy="${y + 120}" rx="700" ry="200" fill="url(#amber)" opacity=".35"/>`;
  return s;
};

const scenes = {
  gate: () => svg(`
    <rect width="${W}" height="${H}" fill="url(#sky)"/>${clouds()}
    <rect x="0" y="700" width="${W}" height="700" fill="url(#stone)"/><rect x="0" y="700" width="${W}" height="700" fill="url(#bricks)"/>
    <rect x="0" y="680" width="${W}" height="30" fill="#2a251c"/>
    ${arch(360, 820, 480, 580, 'amber')}
    <rect x="380" y="1000" width="440" height="400" fill="none" stroke="#000" stroke-width="10"/>
    ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<line x1="${400 + i * 57}" y1="960" x2="${400 + i * 57}" y2="1400" stroke="#120d08" stroke-width="12"/>`).join('')}
    <ellipse cx="250" cy="880" rx="90" ry="90" fill="url(#amber)" opacity=".9"/><rect x="240" y="860" width="20" height="40" fill="#ffcf8a"/>
    ${paving(1400)}${tone(.7)}`),

  courtyard: () => svg(`<rect width="${W}" height="${H}" fill="url(#sky)"/>${clouds()}${facade(500, 2)}${paving()}${tone(.6)}`),

  courtyard_dusk: () => svg(`<rect width="${W}" height="${H}" fill="url(#sky)"/>${clouds(.5, '#4a3a5a')}${facade(500, 2, [-1, -1], [[1, 2]])}${paving(1300, false)}${tone(.65)}`,
    ['#1a1a33', '#3c3050', '#7a5560']),

  corridor: () => {
    let s = `<rect width="${W}" height="${H}" fill="#0e0d0b"/>`;
    for (let i = 0; i < 8; i++) {
      const k = Math.pow(0.78, i), w = W * k, hh = H * 0.8 * k, x = (W - w) / 2, y = H * 0.48 - hh * 0.55;
      s += `<path d="M${x},${y + hh} V${y + w / 2} A${w / 2},${w / 2} 0 0 1 ${x + w},${y + w / 2} V${y + hh}" fill="none" stroke="#3b3326" stroke-width="${30 * k}"/>`;
      if (i % 2 === 1) s += `<ellipse cx="${x + w * .12}" cy="${y + hh * .5}" rx="${120 * k}" ry="${160 * k}" fill="url(#amber)" opacity=".7"/>`;
    }
    s += `<rect x="560" y="820" width="80" height="140" fill="#cfe9ff" opacity=".9"/><ellipse cx="600" cy="890" rx="160" ry="180" fill="url(#cold)" opacity=".5"/>`;
    s += `<path d="M0,${H} L520,960 L680,960 L${W},${H} Z" fill="#1d1a14"/>`;
    for (let i = 0; i < 16; i++) { const yy = 960 + Math.pow(i / 15, 2) * (H - 960); s += `<line x1="0" y1="${yy}" x2="${W}" y2="${yy}" stroke="#000" stroke-opacity=".4" stroke-width="3"/>`; }
    return svg(s + tone(.55));
  },

  doctor_room: () => svg(`
    <rect width="${W}" height="${H}" fill="#2b2117"/><rect width="${W}" height="${H}" fill="url(#bricks)" opacity=".5"/>
    <rect x="380" y="260" width="440" height="620" fill="url(#sky)"/>${''}
    <path d="M380,880 V480 A220,220 0 0 1 820,480 V880 Z" fill="none" stroke="#000" stroke-width="18"/>
    <line x1="600" y1="270" x2="600" y2="880" stroke="#000" stroke-width="12"/><line x1="380" y1="600" x2="820" y2="600" stroke="#000" stroke-width="12"/>
    <ellipse cx="260" cy="1000" rx="380" ry="420" fill="url(#amber)" opacity=".7"/>
    <rect x="100" y="1150" width="1000" height="60" fill="#140e08"/><rect x="140" y="1210" width="40" height="420" fill="#140e08"/><rect x="1020" y="1210" width="40" height="420" fill="#140e08"/>
    <rect x="220" y="1040" width="40" height="110" fill="#3a2a18"/><ellipse cx="240" cy="1030" rx="70" ry="40" fill="#ffd08a"/>
    <rect x="720" y="1080" width="160" height="70" fill="#5a3b1c" stroke="#000" stroke-width="6"/><rect x="730" y="1040" width="140" height="40" fill="#7a5226" stroke="#000" stroke-width="6" transform="rotate(-18 730 1080)"/>
    <rect x="0" y="1630" width="${W}" height="170" fill="#120c07"/>${tone(.55)}`),

  cistern: () => {
    let s = `<rect width="${W}" height="${H}" fill="#03070c"/>`;
    s += `<ellipse cx="600" cy="260" rx="200" ry="60" fill="#d8f0ff"/><path d="M420,260 L780,260 L1050,1200 L150,1200 Z" fill="url(#cold)" opacity=".35"/>`;
    for (let i = 0; i < 4; i++) { const k = 1 - i * .18; s += `<path d="M${600 - 620 * k},1250 V${700 - 200 * k} A${620 * k},${520 * k} 0 0 1 ${600 + 620 * k},${700 - 200 * k} V1250" fill="none" stroke="#1b2a36" stroke-width="${50 * k}"/>`; }
    s += `<rect x="0" y="1250" width="${W}" height="550" fill="#06121c"/><ellipse cx="600" cy="1380" rx="420" ry="60" fill="#9fd4f5" opacity=".25" filter="url(#soft)"/>`;
    s += `<rect x="470" y="1140" width="260" height="110" fill="#bcd6e6" transform="rotate(-4 600 1195)"/><line x1="600" y1="1140" x2="596" y2="1250" stroke="#334" stroke-width="4"/>`;
    return svg(s + tone(.5));
  },

  orchard_dawn: () => svg(`
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    <ellipse cx="900" cy="760" rx="500" ry="260" fill="#ffe2b0" opacity=".55" filter="url(#blur)"/>
    ${clouds(.4, '#f3c6b0')}
    ${[[150, 700, 220], [420, 640, 260], [760, 690, 230], [1050, 660, 250]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#2a3a2a"/><rect x="${x - 18}" y="${y}" width="36" height="420" fill="#1e1a14"/>`).join('')}
    <rect x="0" y="1000" width="${W}" height="420" fill="#8a7a5c"/><rect x="0" y="1000" width="${W}" height="420" fill="url(#bricks)"/>
    <rect x="0" y="985" width="${W}" height="30" fill="#6e6048"/>
    <rect x="0" y="1420" width="${W}" height="380" fill="#4a4030"/>${tone(.35)}`,
    ['#5b6f8a', '#c9a6a0', '#f2d2a8']),
};

for (const [name, fn] of Object.entries(scenes)) {
  writeFileSync(new URL(`${name}.svg`, out), fn());
  console.log('wrote assets/bg/' + name + '.svg');
}
