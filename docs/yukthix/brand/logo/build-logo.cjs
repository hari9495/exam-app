// Builds the YukthiX logo files from one geometry, so every size and colour stays the same shape.
// Run: node docs/yukthix/brand/logo/build-logo.cjs   (writes SVG masters + logo-sheet.html next to this file)
const fs = require('fs'), path = require('path');
const fontkit = require('fontkit');
const OUT = __dirname;
const FONT = path.join(__dirname, '../../../../node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-600-normal.woff2');
const AZ = '#3B5FE3', INK = '#0B1220', WHITE = '#FFFFFF';
const r2 = (n) => Math.round(n * 100) / 100;

// The mark on a 48-unit grid. Centre C, arm direction U (9 across, 10 down: slightly taller than wide, like the letters).
// Three drawn arms = the three products today (HR, Hire, Assess); the fourth arm is only a dot = the products still to come.
const C = [24, 24], U = [9, 10];
function mark(fg, w, opts = {}) {
  const dotAt = opts.dotAt ?? 0.97;            // how far along the missing arm the dot sits
  const dotR = w * (opts.dotScale ?? 0.58);    // a circle looks smaller than a stroke of the same width, so it is drawn larger
  const [cx, cy] = C, [ux, uy] = U;
  const long = `M${cx + ux} ${cy - uy} L${cx - ux} ${cy + uy}`;
  const short = `M${cx - ux} ${cy - uy} L${cx} ${cy}`;
  return `<path d="${long} ${short}" fill="none" stroke="${fg}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<circle cx="${r2(cx + ux * dotAt)}" cy="${r2(cy + uy * dotAt)}" r="${r2(dotR)}" fill="${fg}"/>`;
}
// Stroke widths by use. White on a colour looks bolder than colour on white, so reversed art is drawn a little thinner,
// and the 16 px art a little heavier so it survives the pixel grid.
const W = { positive: 7, reversed: 6.6, small: 8 };
const SMALL = { dotScale: 0.58, dotAt: 1.05 };
// In the word logo the dot sits closer, as the stub of the fourth arm, so the letter still reads as X and not "Y.".
const WORD = { dotScale: 0.6, dotAt: 0.9 };
const tile = (bg, fg, w, o) => `<rect width="48" height="48" rx="12" fill="${bg}"/>${mark(fg, w, o)}`;
const svg = (vb, body, label) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-label="${label}">${body}</svg>\n`;

// Word logo: "Yukthi" outlined from IBM Plex Sans SemiBold, then the mark drawn as the X at cap height.
const font = fontkit.openSync(FONT);
const upm = font.unitsPerEm, capH = font.capHeight;
const stem = font.glyphForCodePoint('l'.codePointAt(0)).bbox; // the plain stem of "l" gives the letters' stroke width
const stemW = stem.maxX - stem.minX;
function wordmark(textFill, xFill, xW) {
  const size = 100, s = size / upm, track = -0.02 * size;      // 100 px type, tracking −2 %
  const run = font.layout('Yukthi');
  let x = 0, paths = '';
  run.glyphs.forEach((g, i) => {
    const d = g.path.scale(s, -s).translate(x, 0).toSVG();
    paths += `<path d="${d}" fill="${textFill}"/>`;
    x += run.positions[i].xAdvance * s + track;
  });
  // Mark ink box on the 48 grid (round caps included), mapped to cap height with a 2 % overshoot above and 1 % below.
  const [cx, cy] = C, [ux, uy] = U;
  const hw = W.positive / 2;
  const top = cy - uy - hw, bottom = cy + uy + hw, left = cx - ux - hw;
  const k = (capH * s * 1.03) / (bottom - top);
  const xStroke = (stemW * s) / k * 0.92 * (xW ?? 1);                  // X stroke matches the letters' stems
  const gap = 0.06 * size;                                        // space between "i" and the X, set by eye
  const tx = x + gap - left * k, ty = -capH * s * 1.02 - top * k;
  const markG = `<g transform="translate(${r2(tx)} ${r2(ty)}) scale(${r2(k)})">${mark(xFill, xStroke, WORD)}</g>`;
  const width = x + gap + (2 * ux + W.positive) * k;
  const yTop = -capH * s * 1.3, height = capH * s * 1.3 + 0.25 * size; // room for the descender of "Y"? none; keep a small foot
  return { body: paths + markG, vb: `0 ${r2(yTop)} ${r2(width)} ${r2(height)}`, width, height };
}

const files = {
  'yukthix-mark-azure.svg': svg('0 0 48 48', mark(AZ, W.positive), 'YukthiX'),
  'yukthix-mark-ink.svg': svg('0 0 48 48', mark(INK, W.positive), 'YukthiX'),
  'yukthix-icon-azure.svg': svg('0 0 48 48', tile(AZ, WHITE, W.reversed), 'YukthiX'),
  'yukthix-icon-ink.svg': svg('0 0 48 48', tile(INK, WHITE, W.reversed), 'YukthiX'),
  'yukthix-icon-16.svg': svg('0 0 48 48', tile(AZ, WHITE, W.small, SMALL), 'YukthiX'),
};
const wm = {
  azure: wordmark(INK, AZ), ink: wordmark(INK, INK), white: wordmark(WHITE, WHITE, 0.95),
};
files['yukthix-logo-azure.svg'] = svg(wm.azure.vb, wm.azure.body, 'YukthiX');
files['yukthix-logo-ink.svg'] = svg(wm.ink.vb, wm.ink.body, 'YukthiX');
files['yukthix-logo-white.svg'] = svg(wm.white.vb, wm.white.body, 'YukthiX');
// ---------------------------------------------------------------- the product family (direction A, founder pick 8 Dec 2026)
// Every product icon = its own simple sign + the company dot, in exactly the place and size it has in the company icon.
// Rules: the sign uses the company icon's stroke (6.6 reversed), lives in the 10–30 box (top left), keeps at least
// 3 units from the dot, and the tile colour is a cool hue with at least 3:1 contrast against white (icons, WCAG 1.4.11).
const DOT = { x: r2(C[0] + U[0] * 0.97), y: r2(C[1] + U[1] * 0.97), r: r2(W.reversed * 0.58) };
const SIGNS = {
  hr:      { name: 'HR',      d: 'M12 14 H29 M12 24 H22',                    why: 'lines of one record' },
  hire:    { name: 'Hire',    d: 'M11 20 H27 M21 13 L28 20 L21 27',          why: 'someone joining' },
  assess:  { name: 'Assess',  d: 'M11 21 L17.5 27.5 L29 13',                 why: 'a check' },
  writing: { name: 'Writing', d: 'M18.5 12 V27 M13 11 H24 M13 28 H24', why: 'the text cursor', example: true },
  voice:   { name: 'Voice',   d: 'M11.5 17 V24 M20.5 11.5 V29.5 M29.5 17 V24', why: 'a sound wave', example: true },
};
const COLOURS = { hr: AZ, hire: '#0B8A7B', assess: '#6D4FD8', writing: '#1478C2', voice: '#363C99' };
const productIcon = (k, bg = COLOURS[k]) => `<rect width="48" height="48" rx="12" fill="${bg}"/>` +
  `<path d="${SIGNS[k].d}" fill="none" stroke="${WHITE}" stroke-width="${W.reversed}" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<circle cx="${DOT.x}" cy="${DOT.y}" r="${DOT.r}" fill="${WHITE}"/>`;
for (const k of Object.keys(SIGNS)) if (!SIGNS[k].example) files[`yukthix-${k}-icon.svg`] = svg('0 0 48 48', productIcon(k), `YukthiX ${SIGNS[k].name}`);

for (const [n, c] of Object.entries(files)) fs.writeFileSync(path.join(OUT, n), c);

// Sanity checks on the geometry (fails loudly if an edit breaks the rules above).
const assert = require('assert');
const gap16 = (Math.hypot(...U) * SMALL.dotAt - W.small * SMALL.dotScale - W.small / 2 / Math.sin(Math.acos(((U[0] * -U[0] * 2) + (U[1] * U[1] * 2)) / (Math.hypot(...U) * Math.hypot(2 * U[0], 2 * U[1]))))) * 16 / 48;
assert(gap16 >= 1.5, `dot must stay at least 1.5 px clear of the arms at 16 px (is ${gap16.toFixed(2)})`);
assert(W.small * 16 / 48 >= 2.5, 'strokes must be at least 2.5 px at 16 px');
// Each sign keeps 3 units clear of the dot and stays inside the tile's safe area (sampled along every segment).
const segs = (d) => { const out = []; let p = null, start = null; for (const [, c, a] of d.matchAll(/([MLHV])\s*([\d.]+(?:\s+[\d.]+)?)/g)) {
  const n = a.trim().split(/\s+/).map(Number); let q;
  if (c === 'M') { q = n; start = q; p = q; continue; } q = c === 'L' ? n : c === 'H' ? [n[0], p[1]] : [p[0], n[0]];
  out.push([p, q]); p = q; } return out; };
const lum = (hex) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
for (const [k, s] of Object.entries(SIGNS)) {
  let minGap = Infinity;
  for (const [a, b] of segs(s.d)) for (let t = 0; t <= 1; t += 0.02) {
    const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
    minGap = Math.min(minGap, Math.hypot(x - DOT.x, y - DOT.y) - DOT.r - W.reversed / 2);
    assert(x - W.reversed / 2 >= 6 && y - W.reversed / 2 >= 6, `${k}: sign leaves the safe area`);
  }
  assert(minGap >= 3, `${k}: sign must keep 3 units from the dot (is ${minGap.toFixed(2)})`);
  const contrast = (1.05) / (lum(COLOURS[k]) + 0.05);
  assert(contrast >= 3, `${k}: white on ${COLOURS[k]} is ${contrast.toFixed(2)}:1, needs 3:1`);
}
console.log('stem', stemW, 'capH', capH, 'gap at 16px', gap16.toFixed(2), 'files', Object.keys(files).length);

// ---------------------------------------------------------------- the logo sheet (for review)
const inline = (n, h, extra = '') => files[n].replace('<svg ', `<svg height="${h}" ${extra} `);
const grid = (() => {
  let g = '';
  for (let i = 0; i <= 48; i += 4) g += `<line x1="${i}" y1="0" x2="${i}" y2="48" stroke="#C9D2EA" stroke-width="${i % 12 ? 0.08 : 0.18}"/><line x1="0" y1="${i}" x2="48" y2="${i}" stroke="#C9D2EA" stroke-width="${i % 12 ? 0.08 : 0.18}"/>`;
  const [cx, cy] = C, [ux, uy] = U;
  g += `<line x1="${cx - ux * 1.5}" y1="${cy - uy * 1.5}" x2="${cx + ux * 1.5}" y2="${cy + uy * 1.5}" stroke="#E0533D" stroke-width="0.15" stroke-dasharray="0.6 0.6"/>`;
  g += `<circle cx="${cx}" cy="${cy}" r="0.6" fill="#E0533D"/>`;
  return `<svg viewBox="0 0 48 48" height="300"><rect width="48" height="48" fill="#fff"/>${g}<g opacity="0.85">${mark(AZ, W.positive)}</g>${grid2()}</svg>`;
  function grid2() { return `<text x="1" y="47" font-size="1.25" fill="#5B6475" font-family="Plex">48-unit grid · stroke 7 · arms 9 across, 10 down · dot 1.16 × stroke, on the missing arm's line</text>`; }
})();
const lockup = (name) => `<span style="display:inline-flex;align-items:center;gap:14px">${inline('yukthix-logo-azure.svg', 40)}<span style="font:400 29px Plex;color:${INK};letter-spacing:-0.01em;transform:translateY(-1px)">${name}</span></span>`;
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>YukthiX logo, round 4</title><style>
@font-face{font-family:Plex;font-weight:600;src:url('${path.relative(OUT, FONT).replace(/\\/g, '/')}')}
@font-face{font-family:Plex;font-weight:400;src:url('${path.relative(OUT, FONT).replace(/\\/g, '/').replace('600', '400')}')}
body{margin:0;font-family:Plex,system-ui,sans-serif;color:${INK};background:#F6F7FA}
h1{font:600 30px Plex;margin:0 0 8px}h2{font:600 20px Plex;margin:0 0 14px}
p{margin:0;color:#5B6475;line-height:1.55;max-width:74ch;font-size:15px}
.page{padding:44px 56px}.card{background:#fff;border:1px solid #E3E7EF;border-radius:16px;padding:28px;margin-top:24px}
.row{display:flex;gap:28px;align-items:flex-end;flex-wrap:wrap}.lbl{font-size:12px;color:#5B6475;margin-top:8px}
.box{border:1px solid #E3E7EF;border-radius:12px;padding:24px;display:flex;flex-direction:column;align-items:flex-start;gap:10px}
.dark{background:${INK}}.az{background:${AZ}}.x{position:relative}.x:after{content:'';position:absolute;inset:0;background:linear-gradient(to top right,transparent 48%,#E0533D 49%,#E0533D 51%,transparent 52%)}
ol{margin:10px 0 0;padding-left:20px;color:#5B6475;line-height:1.7;font-size:15px}
</style></head><body><div class="page">
<h1>YukthiX logo, round 4: the YukthiX dot (direction A)</h1>
<p>Three arms are drawn: HR, Hire and Assess, the products on one employee record today. The fourth arm is only a dot: every product still to come. Read whole, it is the X of YukthiX; the top half is also its Y. Described in one sentence: <b>"a Y-shaped X with a dot where the last arm goes."</b></p>

<div class="card"><h2>How it is built</h2><div class="row" style="align-items:flex-start">${grid}
<ol>
<li>One shape on a 48-unit grid: a long stroke, a short stroke and a dot. Nothing else, so it survives 16 px and one colour.</li>
<li>Arms run 9 across for every 10 down, a little taller than wide, so the X stands like the letters beside it.</li>
<li>Round ends and a round dot: calm and friendly, and no sharp "✕" that reads as close or wrong.</li>
<li>The dot sits on the missing arm's line and is drawn 16 % wider than the stroke, because a circle looks smaller than a line of the same width.</li>
<li>White on a colour looks bolder, so reversed art uses a 6.6 stroke instead of 7. The 16 px icon has its own heavier drawing (stroke 8, dot moved out) so the gap stays 1.8 px.</li>
<li>In the word logo the X's stroke matches the stem of the letters (IBM Plex Sans SemiBold), rises 2 % above the capitals like round letters do, its dot sits closer in (the stub of the fourth arm) so the name reads YukthiX and not "YukthiY.", and its colour carries the brand: Azure X, Ink letters.</li>
</ol></div></div>

<div class="card"><h2>Icon sizes</h2><div class="row">
<div>${inline('yukthix-icon-azure.svg', 200)}<div class="lbl">200 px</div></div>
<div>${inline('yukthix-icon-azure.svg', 96)}<div class="lbl">96</div></div>
<div>${inline('yukthix-icon-azure.svg', 48)}<div class="lbl">48</div></div>
<div>${inline('yukthix-icon-azure.svg', 32)}<div class="lbl">32</div></div>
<div>${inline('yukthix-icon-16.svg', 16)}<div class="lbl">16 (own drawing)</div></div>
<div>${inline('yukthix-icon-ink.svg', 48)}<div class="lbl">Ink</div></div>
<div>${inline('yukthix-mark-azure.svg', 96)}<div class="lbl">Mark alone</div></div>
</div></div>

<div class="card"><h2>Word logo and colours</h2>
<div class="row" style="align-items:stretch">
<div class="box">${inline('yukthix-logo-azure.svg', 90)}<div class="lbl">Main: Ink letters, Azure X</div></div>
<div class="box az">${inline('yukthix-logo-white.svg', 56)}<div class="lbl" style="color:#fff">White on Azure</div></div>
<div class="box dark">${inline('yukthix-logo-white.svg', 56)}<div class="lbl" style="color:#fff">White on Ink</div></div>
<div class="box">${inline('yukthix-logo-ink.svg', 56)}<div class="lbl">One colour (print, stamps, embroidery)</div></div>
</div></div>

<div class="card"><h2>The product family</h2>
<p>Every product is its own simple sign plus the YukthiX dot, in exactly the place and size it has in the company icon. A new product needs only a new sign: one idea, drawn with the same stroke, inside the same box, kept clear of the dot. "Writing" and "Voice" are examples to show the rule, not product names.</p>
<div class="row" style="margin-top:20px;align-items:flex-start">
<div>${inline('yukthix-icon-azure.svg', 88)}<div class="lbl">Company</div></div>
${Object.entries(SIGNS).map(([k, s]) => `<div>${svg('0 0 48 48', productIcon(k), s.name).replace('<svg ', '<svg height="88" ')}<div class="lbl">${s.name}${s.example ? ' (example)' : ''}<br>${s.why}</div></div>`).join('')}
</div>
<div class="row" style="margin-top:18px;gap:10px;align-items:center"><span class="lbl" style="margin:0">At 16 px:</span>${inline('yukthix-icon-16.svg', 16)}${Object.keys(SIGNS).map((k) => svg('0 0 48 48', productIcon(k), k).replace('<svg ', '<svg height="16" ')).join('')}
<span class="lbl" style="margin:0 0 0 18px">At 32 px:</span>${inline('yukthix-icon-azure.svg', 32)}${Object.keys(SIGNS).map((k) => svg('0 0 48 48', productIcon(k), k).replace('<svg ', '<svg height="32" ')).join('')}</div>
<h2 style="margin-top:28px">Product names</h2><div class="row" style="flex-direction:column;align-items:flex-start;gap:18px">${['hr', 'hire', 'assess'].map((k) => `<span style="display:inline-flex;align-items:center;gap:14px">${svg('0 0 48 48', productIcon(k), k).replace('<svg ', '<svg height="44" ')}${lockup(SIGNS[k].name)}</span>`).join('')}</div>
<p style="margin-top:14px">Product icon, then the word logo, then the product name in IBM Plex Sans Regular. Colours: HR Azure ${AZ}, Hire teal ${COLOURS.hire}, Assess violet ${COLOURS.assess}; each passes 3:1 against white. Red, orange and yellow stay out (they mean status in the product).</p></div>

<div class="card"><h2>Space and smallest size</h2><div class="row">
<div class="box" style="padding:0;border:0"><div style="outline:1px dashed #E0533D;padding:22px;display:inline-block">${inline('yukthix-logo-azure.svg', 48)}</div><div class="lbl">Clear space on every side: the height of the X's dot × 2. Nothing else enters it.</div></div>
<div class="box" style="border:0">${inline('yukthix-logo-azure.svg', 20)}<div class="lbl">Smallest word logo: 20 px tall (72 px wide). Smaller than that, use the icon.</div></div>
</div></div>

<div class="card"><h2>Do not</h2><div class="row">
<div class="box x">${inline('yukthix-logo-azure.svg', 40, 'style="transform:scaleX(1.4);transform-origin:left"')}<div class="lbl">Stretch it</div></div>
<div class="box x">${files['yukthix-logo-azure.svg'].replace('<svg ', '<svg height="40" ').replace(new RegExp(AZ, 'g'), '#E0533D')}<div class="lbl">Recolour it (red, orange and yellow mean status in the product)</div></div>
<div class="box x">${inline('yukthix-icon-azure.svg', 48, 'style="transform:rotate(45deg)"')}<div class="lbl">Rotate it</div></div>
<div class="box x">${files['yukthix-icon-azure.svg'].replace('<svg ', '<svg height="48" ').replace(/<circle[^>]*\/>/, '')}<div class="lbl">Drop the dot (it is the story)</div></div>
<div class="box x" style="background:linear-gradient(135deg,#ffb36b,#7b5cff)">${inline('yukthix-logo-azure.svg', 40)}<div class="lbl" style="color:#fff">Put it on busy backgrounds</div></div>
</div></div>

<div class="card"><h2>Before it becomes the official logo</h2><p>A trademark lawyer should search it in India (classes 9 and 42) before we print anything. The nearest well-known mark found in a quick look is Y Combinator's white Y on an orange square. Ours differs in colour, the drawn X and the dot, but the lawyer decides.</p></div>
</div></body></html>`;
fs.writeFileSync(path.join(OUT, 'logo-sheet.html'), html);
