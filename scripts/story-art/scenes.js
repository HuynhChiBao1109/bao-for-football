#!/usr/bin/env node
'use strict';
/*
 * Story mode scene backgrounds.
 *
 * Reads story/art/manifest.json and writes one SVG per scene to
 * story/art/scenes/<scene id>.svg (1600x900, used like CSS "cover").
 *
 *   node scripts/story-art/scenes.js            # every scene in the manifest
 *   node scripts/story-art/scenes.js san-dem    # only the ids given
 *
 * Node built-ins only. Every random choice comes from a seeded generator keyed
 * on the scene id, so a re-run writes byte-identical files.
 *
 * Layout rules for every scene: the dialogue box covers the bottom ~35%, the
 * portraits stand in the middle, so the focal detail sits in the top ~60% and
 * the bottom third stays calm. No text, letters or numbers anywhere; only
 * plain shapes and gradients (no filters, masks, rasters or external refs) so
 * the files render the same in browsers, react-native-svg and Android.
 *
 * Shared parts: the Da Bac karst skyline (daBacKarst) and the whole town
 * stadium (stadiumHills / stadiumMeadow / stadiumPitch / woodenStand /
 * loudspeakerPole / rustyGoal) are reused by san-da-bac, san-mua, san-dem and
 * san-noi-bo with only the STADIUM palette changing; thi-tran and quan-banh-da
 * reuse the karst rows. bai-bien and san-hai-dong share the Hai Dong headland,
 * lighthouse and port cranes (haiDongHeadland / gantryCrane).
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const MANIFEST = path.join(ROOT, 'story', 'art', 'manifest.json');
const OUT_DIR = path.join(ROOT, 'story', 'art', 'scenes');
const W = 1600;
const H = 900;

// ---------------------------------------------------------------- numbers

function num(v) {
  const m = Math.abs(v);
  const p = m >= 100 ? 1 : m >= 10 ? 10 : 100;
  const x = Math.round(v * p) / p;
  return Object.is(x, -0) ? 0 : x;
}

/** Tagged template for path data: rounds every number. */
function d(strings, ...vals) {
  let s = '';
  strings.forEach((str, i) => {
    s += str;
    if (i < vals.length) s += typeof vals[i] === 'number' ? num(vals[i]) : vals[i];
  });
  return s;
}

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------------------------------------------------------------- colour

function hexToRgb(h) {
  let s = h.replace('#', '');
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  const n = parseInt(s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex(rgb) {
  return '#' + rgb.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
}
function mix(a, b, t) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex(A.map((v, i) => v + (B[i] - v) * t));
}
const darken = (c, t) => mix(c, '#000000', t);
const lighten = (c, t) => mix(c, '#ffffff', t);

// ---------------------------------------------------------------- random

function hashStr(s) {
  let h = 2166136261;
  for (const ch of s) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed) {
  let a = (typeof seed === 'string' ? hashStr(seed) : seed) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (lo, hi) => lo + (hi - lo) * next(),
    int: (lo, hi) => Math.floor(lo + (hi - lo + 1) * next()),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
  };
}

// ---------------------------------------------------------------- elements

const KEEP_CASE = new Set(['viewBox', 'preserveAspectRatio', 'gradientUnits', 'gradientTransform', 'clipPathUnits', 'spreadMethod']);

function attrs(a) {
  let s = '';
  for (const k of Object.keys(a)) {
    const v = a[k];
    if (v === undefined || v === null || v === false) continue;
    const key = KEEP_CASE.has(k) ? k : k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
    s += ` ${key}="${typeof v === 'number' ? num(v) : v}"`;
  }
  return s;
}
const el = (tag, a, inner) => (inner === undefined ? `<${tag}${attrs(a)}/>` : `<${tag}${attrs(a)}>${inner}</${tag}>`);
const join = (x) => (Array.isArray(x) ? x.flat(Infinity).filter(Boolean).join('') : x || '');
const ptsStr = (pts) => pts.map((p) => `${num(p[0])},${num(p[1])}`).join(' ');

const rect = (x, y, w, h, fill, a = {}) => el('rect', { x, y, width: w, height: h, fill, ...a });
const poly = (pts, fill, a = {}) => el('polygon', { points: ptsStr(pts), fill, ...a });
const pth = (dd, fill, a = {}) => el('path', { d: dd, fill, ...a });
const circ = (cx, cy, r, fill, a = {}) => el('circle', { cx, cy, r, fill, ...a });
const ell = (cx, cy, rx, ry, fill, a = {}) => el('ellipse', { cx, cy, rx, ry, fill, ...a });
const line = (x1, y1, x2, y2, stroke, w = 1, a = {}) => el('line', { x1, y1, x2, y2, stroke, strokeWidth: w, ...a });
const pline = (pts, stroke, w = 1, a = {}) => el('polyline', { points: ptsStr(pts), fill: 'none', stroke, strokeWidth: w, ...a });
const g = (inner, a = {}) => el('g', a, join(inner));

/** Smooth path through points (Catmull-Rom as cubic Bezier). */
function smooth(pts, closed = false, k = 1) {
  const n = pts.length;
  const at = (i) => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]);
  let s = d`M${pts[0][0]} ${pts[0][1]}`;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    s += d`C${p1[0] + ((p2[0] - p0[0]) / 6) * k} ${p1[1] + ((p2[1] - p0[1]) / 6) * k} ${p2[0] - ((p3[0] - p1[0]) / 6) * k} ${p2[1] - ((p3[1] - p1[1]) / 6) * k} ${p2[0]} ${p2[1]}`;
  }
  return closed ? s + 'Z' : s;
}

/** Sagging cable between two points. */
const wire = (x1, y1, x2, y2, sag) => d`M${x1} ${y1}Q${(x1 + x2) / 2} ${(y1 + y2) / 2 + sag * 2} ${x2} ${y2}`;

/** Irregular rounded blob (puddles, worn grass, stains). */
function blob(R, cx, cy, rx, ry, n = 9, jit = 0.28) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + R.range(-jit, jit);
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return smooth(pts, true);
}

/** Flake of peeled paint: jagged plaster patch with a dark lip and a little brick. */
function peel(R, x, y, w, h, wall, plaster, brick) {
  const outer = blob(R, x, y, w, h, 14, 0.42);
  return g([
    pth(outer, darken(wall, 0.25), { transform: 'translate(2 3)', opacity: 0.6 }),
    pth(outer, plaster),
    brick ? pth(blob(R, x + w * 0.1, y + h * 0.1, w * 0.45, h * 0.4, 9, 0.35), brick, { opacity: 0.85 }) : '',
  ]);
}

// ---------------------------------------------------------------- document

class Scene {
  constructor(id) {
    this.id = id;
    this.defs = [];
    this.body = [];
    this.n = 0;
    this.cache = new Map();
    this.R = rng(id);
  }
  uid(p) {
    return `${this.id}-${p}${(this.n++).toString(36)}`;
  }
  stops(list) {
    return list
      .map(([o, c, op]) => el('stop', { offset: o, stopColor: c, stopOpacity: op === undefined || op === 1 ? undefined : op }))
      .join('');
  }
  /** Linear gradient. Coords are fractions of the shape's box unless user=true. */
  lin(list, x1 = 0, y1 = 0, x2 = 0, y2 = 1, user = false) {
    const key = 'l' + JSON.stringify([list, x1, y1, x2, y2, user]);
    if (this.cache.has(key)) return this.cache.get(key);
    const id = this.uid('l');
    this.defs.push(el('linearGradient', { id, x1, y1, x2, y2, gradientUnits: user ? 'userSpaceOnUse' : undefined }, this.stops(list)));
    const url = `url(#${id})`;
    this.cache.set(key, url);
    return url;
  }
  /** Radial gradient that fills the shape's box (ellipses stretch it). */
  rad(list, cx = 0.5, cy = 0.5, r = 0.5, fx, fy) {
    const key = 'r' + JSON.stringify([list, cx, cy, r, fx, fy]);
    if (this.cache.has(key)) return this.cache.get(key);
    const id = this.uid('r');
    this.defs.push(el('radialGradient', { id, cx, cy, r, fx, fy }, this.stops(list)));
    const url = `url(#${id})`;
    this.cache.set(key, url);
    return url;
  }
  clip(inner) {
    const id = this.uid('c');
    this.defs.push(el('clipPath', { id }, join(inner)));
    return `url(#${id})`;
  }
  add(...parts) {
    for (const p of parts) this.body.push(join(p));
    return this;
  }
  toString() {
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">` +
      `<defs>${this.defs.join('')}</defs>` +
      this.body.join('') +
      `</svg>\n`
    );
  }
}

// ---------------------------------------------------------------- shared atmosphere

function sky(s, stops, y0 = 0, y1 = H) {
  s.add(rect(0, 0, W, y1, s.lin(stops, 0, y0, 0, y1, true)));
}

/** Soft round light. */
function glow(s, cx, cy, rx, ry, color, op = 1, core = 0) {
  const list = core > 0 ? [[0, color, op], [core, color, op * 0.6], [1, color, 0]] : [[0, color, op], [0.45, color, op * 0.35], [1, color, 0]];
  return ell(cx, cy, rx, ry, s.rad(list));
}

/** Horizontal band that fades in from transparent (top) to colour (bottom). */
function mist(s, y0, y1, color, op = 1, down = true) {
  const list = down ? [[0, color, 0], [1, color, op]] : [[0, color, op], [1, color, 0]];
  return rect(-5, y0, W + 10, y1 - y0, s.lin(list));
}

function vignette(s, op = 0.55, cy = 0.42) {
  return rect(0, 0, W, H, s.rad([[0, '#000000', 0], [0.6, '#000000', 0], [1, '#000000', op]], 0.5, cy, 0.78));
}

/** Darkens the bottom so the dialogue box area stays quiet. */
function calmBottom(s, op = 0.32, y0 = 600) {
  return rect(0, y0, W, H - y0, s.lin([[0, '#000000', 0], [1, '#000000', op]]));
}

function stars(s, R, n, x0, y0, x1, y1, color = '#f4f4f2') {
  const out = [];
  for (let i = 0; i < n; i++) {
    const x = R.range(x0, x1);
    const y = y0 + (y1 - y0) * Math.pow(R.next(), 1.6);
    const r = R.chance(0.08) ? R.range(1.4, 2) : R.range(0.5, 1.1);
    out.push(circ(x, y, r, color, { opacity: num(R.range(0.35, 0.95) * (1 - (y - y0) / (y1 - y0) * 0.6)) }));
  }
  return g(out);
}

/** Slanted rain streaks drawn as one path. */
function rain(R, n, len, slant, stroke, w, op, x0 = -100, y0 = -40, x1 = W + 100, y1 = H) {
  let dd = '';
  for (let i = 0; i < n; i++) {
    const x = R.range(x0, x1);
    const y = R.range(y0, y1);
    const l = len * R.range(0.6, 1.3);
    dd += d`M${x} ${y}l${slant * l} ${l}`;
  }
  return pth(dd, 'none', { stroke, strokeWidth: w, opacity: op, strokeLinecap: 'round' });
}

/** Soft cloud: a cluster of overlapping ellipses. */
function cloud(R, cx, cy, w, h, fill, op = 1) {
  const parts = [];
  const n = Math.max(4, Math.round(w / 40));
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const x = cx - w / 2 + t * w;
    const bulge = Math.sin(t * Math.PI);
    parts.push(ell(x, cy - bulge * h * 0.35 + R.range(-4, 4), w / n + R.range(10, 30) * bulge + 14, h * (0.35 + 0.5 * bulge), fill));
  }
  parts.push(ell(cx, cy + h * 0.15, w * 0.55, h * 0.3, fill));
  return g(parts, { opacity: op });
}

// ---------------------------------------------------------------- shared land shapes

/** One limestone karst tower: steep walls, an uneven crown of 1-3 bumps. */
function karstTower(cx, base, w, h, R, lean = 0) {
  const L = cx - w / 2;
  const Rt = cx + w / 2;
  const sh = lean * w;
  const pts = [[L, base]];
  pts.push([L + w * R.range(0.02, 0.06), base - h * R.range(0.24, 0.34)]);
  pts.push([L + w * R.range(0.05, 0.1) + sh * 0.3, base - h * R.range(0.55, 0.66)]);
  pts.push([L + w * R.range(0.11, 0.17) + sh * 0.6, base - h * R.range(0.8, 0.88)]);
  const bumps = 1 + Math.floor(R.next() * 2.6);
  const cl = L + w * 0.25 + sh;
  const cr = Rt - w * 0.25 + sh * 0.8;
  for (let i = 0; i <= bumps * 2; i++) {
    const t = i / (bumps * 2);
    const peak = i % 2 === 1 || bumps === 1;
    const y = base - h * (peak ? R.range(0.94, 1) : R.range(0.86, 0.93));
    if (bumps === 1 && i !== 1) continue;
    pts.push([lerp(cl, cr, t) + R.range(-w, w) * 0.02, y]);
  }
  pts.push([Rt - w * R.range(0.11, 0.17) + sh * 0.6, base - h * R.range(0.78, 0.86)]);
  pts.push([Rt - w * R.range(0.04, 0.09) + sh * 0.3, base - h * R.range(0.52, 0.64)]);
  pts.push([Rt - w * R.range(0.01, 0.05), base - h * R.range(0.22, 0.32)]);
  pts.push([Rt, base]);
  return smooth(pts) + 'Z';
}

/**
 * A row of karst towers. spec = [[cx, w, h, lean?], ...]. Each tower is lit
 * from the left with a hard terminator; `cliff` adds pale limestone scars on
 * the lit faces (near rows only).
 */
function karstRow(s, spec, base, fill, opts = {}) {
  const R = rng(opts.seed || 'karst');
  const lit = opts.lit || fill;
  const shade = opts.shade || fill;
  const grad = s.lin([[0, lit], [0.42, fill], [0.56, fill], [0.6, shade], [1, shade]], 0, 0, 1, 0);
  const out = [];
  let scars = '';
  for (const [cx, w, h, lean = 0] of spec) {
    out.push(pth(karstTower(cx, base, w, h, R, lean), grad));
    if (opts.cliff) {
      const n = 1 + Math.floor(R.next() * 2.5);
      for (let i = 0; i < n; i++) {
        const x = cx - w * R.range(0.1, 0.32) + lean * w * 0.5;
        const top = base - h * R.range(0.6, 0.84);
        const len = h * R.range(0.25, 0.45);
        const cw = w * R.range(0.015, 0.035);
        scars += d`M${x} ${top}C${x + cw * 1.6} ${top + len * 0.3} ${x + cw * 1.2} ${top + len * 0.7} ${x + cw * 0.3} ${top + len}C${x - cw * 0.2} ${top + len * 0.6} ${x - cw * 0.4} ${top + len * 0.3} ${x} ${top}Z`;
      }
    }
  }
  if (scars) out.push(pth(scars, opts.cliff, { opacity: opts.cliffOp ?? 0.35 }));
  return g(out);
}

/** Rolling ridge across the frame, closed down to `bottom`. */
function ridge(seed, y, amp, waves, bottom = H, x0 = -20, x1 = W + 20, step = 40) {
  const R = rng(seed);
  const ph = [R.range(0, 6.28), R.range(0, 6.28), R.range(0, 6.28)];
  const pts = [];
  for (let x = x0; x <= x1 + 0.1; x += step) {
    const t = (x - x0) / (x1 - x0);
    const v =
      Math.sin(t * Math.PI * waves + ph[0]) * 0.55 +
      Math.sin(t * Math.PI * waves * 2.3 + ph[1]) * 0.3 +
      Math.sin(t * Math.PI * waves * 5.1 + ph[2]) * 0.15;
    pts.push([x, y - v * amp]);
  }
  return smooth(pts) + d`L${x1} ${bottom}L${x0} ${bottom}Z`;
}

/** Band of rounded tree crowns. */
function treeLine(R, x0, x1, y, hMin, hMax, fill, step = 24) {
  let dd = '';
  for (let x = x0; x < x1; x += step * R.range(0.6, 1.2)) {
    const r = R.range(hMin, hMax);
    const cy = y - r * 0.6;
    dd += d`M${x - r} ${y + 4}A${r} ${r} 0 0 1 ${x + r} ${y + 4}Z`;
    if (R.chance(0.35)) {
      const r2 = r * 0.7;
      dd += d`M${x - r2 + r * 0.4} ${cy + 6}A${r2} ${r2} 0 0 1 ${x + r2 + r * 0.4} ${cy + 6}Z`;
    }
  }
  return pth(dd + d`M${x0} ${y}H${x1}V${y + 14}H${x0}Z`, fill);
}

/** Bamboo clump: a spray of thin arcs. */
function bambooClump(R, x, y, h, stroke, w = 2) {
  let dd = '';
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i / (n - 1) - 0.5) * 1.3 + R.range(-0.08, 0.08);
    const hh = h * R.range(0.75, 1);
    const tx = x + Math.sin(a) * hh * 0.7;
    const ty = y - Math.cos(a) * hh;
    dd += d`M${x + R.range(-6, 6)} ${y}Q${x + Math.sin(a) * hh * 0.2} ${y - hh * 0.6} ${tx} ${ty}`;
  }
  return pth(dd, 'none', { stroke, strokeWidth: w, strokeLinecap: 'round' });
}

// ---------------------------------------------------------------- shared props

/** A simple cow silhouette, ~100 px long at s = 1, feet at (x, y). */
function cow(x, y, sc, fill, opts = {}) {
  const f = opts.flip ? -1 : 1;
  const graze = !!opts.graze;
  const head = graze
    ? 'L44 -46 L54 -24 L60 -8 L54 -4 L46 -12 L36 -32'
    : 'L46 -52 L56 -50 L62 -40 L56 -36 L44 -38 L36 -32';
  const body = `M-42 -48 C-40 -57 -20 -59 0 -57 C14 -56 24 -60 32 -56 ${head} L32 -24 C12 -20 -20 -21 -36 -25 C-41 -30 -44 -40 -42 -48 Z`;
  const legs = 'M-37 -28h6v28h-5zM-28 -26h5v26h-5zM20 -26h5v26h-5zM28 -27h6v27h-5z';
  const tail = 'M-42 -47 C-48 -40 -47 -30 -46 -22';
  const horns = graze ? 'M50 -30 l4 -5' : 'M50 -50 l-3 -6M54 -50 l2 -6';
  return g(
    [
      el('path', { d: body + legs, fill }),
      el('path', { d: tail + horns, fill: 'none', stroke: fill, strokeWidth: 3, strokeLinecap: 'round' }),
      opts.patch ? el('path', { d: 'M-10 -55 C0 -50 -2 -40 -14 -38 C-22 -42 -20 -52 -10 -55Z', fill: opts.patch }) : '',
    ],
    { transform: `translate(${num(x)} ${num(y)}) scale(${num(sc * f)} ${num(sc)})` },
  );
}

/** Vietnamese plastic stool seen from the front. */
function stool(x, y, h, fill) {
  const w = h * 1.05;
  const top = h * 0.16;
  const hole = d`M${x - w * 0.18} ${y}L${x - w * 0.12} ${y - h * 0.45}H${x + w * 0.12}L${x + w * 0.18} ${y}Z`;
  return g([
    pth(d`M${x - w / 2} ${y}L${x - w * 0.38} ${y - h + top}H${x + w * 0.38}L${x + w / 2} ${y}Z` + hole, fill, { fillRule: 'evenodd' }),
    rect(x - w * 0.42, y - h, w * 0.84, top, lighten(fill, 0.12), { rx: top * 0.4 }),
  ]);
}

/** Plastic chair (monobloc) seen from the front-ish. */
function plasticChair(x, y, h, fill, back = true) {
  const w = h * 0.62;
  const seat = y - h * 0.48;
  const parts = [
    pth(d`M${x - w / 2} ${y}L${x - w * 0.42} ${seat}H${x + w * 0.42}L${x + w / 2} ${y}H${x + w * 0.38}L${x + w * 0.3} ${seat + h * 0.08}H${x - w * 0.3}L${x - w * 0.38} ${y}Z`, darken(fill, 0.15)),
    rect(x - w * 0.48, seat - h * 0.05, w * 0.96, h * 0.09, fill, { rx: h * 0.03 }),
  ];
  if (back) parts.unshift(pth(d`M${x - w * 0.4} ${seat}L${x - w * 0.36} ${y - h}Q${x} ${y - h * 1.06} ${x + w * 0.36} ${y - h}L${x + w * 0.4} ${seat}Z`, fill));
  return g(parts);
}

/** Corrugation: evenly spaced lines in a box, one path. */
function ribs(x, y, w, h, gap, stroke, sw = 1, op = 1, vertical = true) {
  let dd = '';
  if (vertical) for (let i = x + gap / 2; i < x + w; i += gap) dd += d`M${i} ${y}V${y + h}`;
  else for (let j = y + gap / 2; j < y + h; j += gap) dd += d`M${x} ${j}H${x + w}`;
  return pth(dd, 'none', { stroke, strokeWidth: sw, opacity: op });
}

/** Concrete electric pole with a crossarm. Returns [pole, crossarm ends]. */
function utilityPole(x, base, top, fill, shade, wBase = 14) {
  const wTop = wBase * 0.6;
  return g([
    poly([[x - wBase / 2, base], [x - wTop / 2, top], [x + wTop / 2, top], [x + wBase / 2, base]], fill),
    poly([[x + wBase * 0.1, base], [x + wTop * 0.1, top], [x + wTop / 2, top], [x + wBase / 2, base]], shade),
    rect(x - 34, top + 10, 68, 5, shade),
    rect(x - 30, top + 4, 4, 7, fill),
    rect(x - 2, top + 4, 4, 7, fill),
    rect(x + 26, top + 4, 4, 7, fill),
  ]);
}

/** A horn loudspeaker (loa phuong) pointing along angle a (radians, 0 = right). */
function hornSpeaker(x, y, len, mouth, a, fill, rim, inside) {
  const c = Math.cos(a);
  const sn = Math.sin(a);
  const P = (u, v) => [x + u * c - v * sn, y + u * sn + v * c];
  const neck = mouth * 0.22;
  const body = [P(0, -neck), P(len, -mouth / 2), P(len, mouth / 2), P(0, neck)];
  const m = P(len, 0);
  const deg = (a * 180) / Math.PI;
  return g([
    rect(...P(-len * 0.35, -neck * 0.9), len * 0.4, neck * 1.8, fill, { transform: `rotate(${num(deg)} ${num(P(-len * 0.35, -neck * 0.9)[0])} ${num(P(-len * 0.35, -neck * 0.9)[1])})` }),
    poly(body, fill),
    poly([P(0, neck * 0.2), P(len, mouth * 0.15), P(len, mouth / 2), P(0, neck)], darken(fill, 0.18)),
    ell(m[0], m[1], mouth * 0.16, mouth / 2, inside, { transform: `rotate(${num(deg)} ${num(m[0])} ${num(m[1])})` }),
    ell(m[0], m[1], mouth * 0.16, mouth / 2, 'none', { stroke: rim, strokeWidth: 2, transform: `rotate(${num(deg)} ${num(m[0])} ${num(m[1])})` }),
  ]);
}

/** Tiny seated/standing person: head and shoulders blob. */
function figure(x, y, h, fill) {
  const r = h * 0.17;
  return pth(
    d`M${x - h * 0.24} ${y}C${x - h * 0.26} ${y - h * 0.5} ${x - h * 0.16} ${y - h * 0.64} ${x} ${y - h * 0.64}C${x + h * 0.16} ${y - h * 0.64} ${x + h * 0.26} ${y - h * 0.5} ${x + h * 0.24} ${y}Z` +
      d`M${x - r} ${y - h + r}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`,
    fill,
  );
}

/** Umbrella dome over a small figure. */
function umbrella(x, y, r, fill, pole) {
  return g([
    line(x, y - r * 0.9, x + r * 0.08, y + r * 0.5, pole, 1.5),
    pth(d`M${x - r} ${y - r * 0.55}Q${x - r * 0.9} ${y - r * 1.4} ${x} ${y - r * 1.45}Q${x + r * 0.9} ${y - r * 1.4} ${x + r} ${y - r * 0.55}Q${x + r * 0.66} ${y - r * 0.75} ${x + r * 0.33} ${y - r * 0.55}Q${x} ${y - r * 0.75} ${x - r * 0.33} ${y - r * 0.55}Q${x - r * 0.66} ${y - r * 0.75} ${x - r} ${y - r * 0.55}Z`, fill),
  ]);
}

/** Window light: grid of small rectangles, some lit. */
function windowGrid(R, x, y, cols, rows, cw, ch, gx, gy, lit, dark, pLit = 0.4, litOp = 1) {
  let on = '';
  let off = '';
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = x + c * (cw + gx);
      const wy = y + r * (ch + gy);
      const dd = d`M${wx} ${wy}h${cw}v${ch}h${-cw}Z`;
      if (R.chance(pLit)) on += dd;
      else off += dd;
    }
  }
  return g([off ? pth(off, dark) : '', on ? pth(on, lit, { opacity: litOp }) : '']);
}

// ================================================================ the Da Bac stadium
//
// One composition shared by san-da-bac (day), san-mua (rain), san-dem (night)
// and san-noi-bo (golden afternoon). One-point perspective looking across the
// pitch: wooden stand on the far touchline (left), the loudspeaker pole, the
// cow meadow behind a fence (right), the right goal seen at an angle, and the
// same row of karst hills behind.

const ST = { f: 1461, hy: 455, camH: 3.5 };
/** Ground/world point: X metres right of the camera axis, D metres deep, Y up. */
const gp = (X, D, Y = 0) => [800 + (ST.f * X) / D, ST.hy - (ST.f * (Y - ST.camH)) / D];

/** Painted ground line between two ground points, w metres wide. */
function groundStrip(X1, D1, X2, D2, w = 0.12) {
  const dx = X2 - X1;
  const dz = D2 - D1;
  const L = Math.hypot(dx, dz);
  const nx = (-dz / L) * (w / 2);
  const nz = (dx / L) * (w / 2);
  return [gp(X1 + nx, D1 + nz), gp(X2 + nx, D2 + nz), gp(X2 - nx, D2 - nz), gp(X1 - nx, D1 - nz)];
}

// Karst towers behind the town: identical in every Da Bac scene.
const DA_BAC_FARTHEST = [
  [60, 200, 120], [250, 170, 150], [470, 210, 135], [700, 160, 165], [930, 220, 140],
  [1130, 170, 160], [1360, 210, 130], [1560, 180, 150],
];
const DA_BAC_FAR = [
  [-40, 200, 160], [150, 170, 215, 0.05], [330, 150, 150], [470, 130, 190, -0.06], [690, 210, 230, -0.04],
  [880, 160, 170], [1060, 150, 215, 0.06], [1210, 120, 150], [1370, 200, 200], [1560, 170, 235, -0.05],
];
const DA_BAC_NEAR = [
  [30, 210, 210], [215, 130, 165, 0.06], [350, 180, 270, 0.04], [560, 200, 330, -0.04], [735, 120, 190, 0.05],
  [880, 150, 150], [1030, 190, 265, 0.06], [1255, 230, 300, -0.02], [1440, 140, 200, 0.05], [1590, 190, 235, -0.04],
];

const STADIUM = {
  day: {
    sky: [[0, '#93a7b3'], [0.45, '#bcc6c5'], [0.75, '#d5d4c8'], [1, '#d9d4c3']],
    sun: [1240, 120, '#f6efd9', 0.7],
    karstFarthest: '#bcc3bd', karstFar: '#a3aea8', karstFarLit: '#b2bbb3', karstNear: '#7b8b80', karstNearLit: '#8d9b8e', karstShade: '#67766c', cliff: '#c9cbc0', mist: '#d3d3c6',
    trees: '#5d6d55', roofs: '#9a8f80', meadow: '#8d9a64', meadowFar: '#9da674',
    pitchFar: '#6f8150', pitchNear: '#506a3d', stripe: '#ffffff', dirt: '#9c8a68', line: '#e2ded2', lineOp: 0.6,
    wood: '#7a6552', woodDark: '#4d3f34', woodLight: '#a08a70', interior: '#2f2723', tin: '#8c6c57', tinDark: '#5e4a3e',
    pole: '#b0ada3', poleShade: '#858278', horn: '#c9c8bd', hornIn: '#3a3934',
    rust: '#8e4b2f', paint: '#d6cfc1', net: '#ece8de', netOp: 0.45,
    cow: '#b48756', cowPatch: '#e2cfae', fence: '#8a7a62', wires: '#3b3a38',
    shadow: '#1d2a17', shadowOp: 0.22, banner: '#c4142a', bannerStripe: '#e8e2d6',
  },
  golden: {
    sky: [[0, '#6f4b5e'], [0.35, '#b5684e'], [0.7, '#e39a5c'], [1, '#f2c47e']],
    sun: [210, 402, '#ffd99a', 1],
    karstFarthest: '#d08f72', karstFar: '#b0716a', karstFarLit: '#c98a72', karstNear: '#784b4a', karstNearLit: '#a8644f', karstShade: '#5a3a3e', cliff: '#e0a47a', mist: '#e9a56c',
    trees: '#4f3c34', roofs: '#7a5546', meadow: '#a88f4c', meadowFar: '#bf9a58',
    pitchFar: '#8a8443', pitchNear: '#5c6233', stripe: '#ffe0a8', dirt: '#ab8150', line: '#f2dcb4', lineOp: 0.55,
    wood: '#8a5f45', woodDark: '#4a3129', woodLight: '#c08a5e', interior: '#2a1c19', tin: '#9a5c42', tinDark: '#5e3a2e',
    pole: '#a68670', poleShade: '#6d5449', horn: '#c7a48a', hornIn: '#3a2a25',
    rust: '#934a2b', paint: '#e8c9a3', net: '#f4dcbc', netOp: 0.45,
    cow: '#9a643e', cowPatch: '#d9b07e', fence: '#6e4f3b', wires: '#3a2522',
    shadow: '#2a1a1e', shadowOp: 0.42, banner: '#d0142a', bannerStripe: '#f2dcc0',
  },
  rain: {
    sky: [[0, '#2c353e'], [0.5, '#4a555d'], [1, '#626d71']],
    karstFarthest: '#788286', karstFar: '#687276', karstFarLit: '#6e787c', karstNear: '#525c5f', karstNearLit: '#596366', karstShade: '#475154', cliff: '#7a8384', mist: '#717b7f',
    trees: '#3c4740', roofs: '#5a5c5a', meadow: '#4f5a45', meadowFar: '#5a6450',
    pitchFar: '#4f5340', pitchNear: '#3a3d2f', stripe: '#ffffff', dirt: '#5a4f3e', line: '#b8bab2', lineOp: 0.35,
    wood: '#4f4741', woodDark: '#302b28', woodLight: '#6a625a', interior: '#1d1a19', tin: '#544840', tinDark: '#3a322d',
    pole: '#7d7f7c', poleShade: '#5d5f5d', horn: '#8f918d', hornIn: '#2a2b2a',
    rust: '#6a3d2a', paint: '#9c9a92', net: '#b9bdb8', netOp: 0.3,
    cow: '#6d5640', fence: '#4e4840', wires: '#2a2c2d',
    shadow: '#101410', shadowOp: 0.2, banner: '#9e1424', bannerStripe: '#a9a69e',
  },
  night: {
    sky: [[0, '#050a19'], [0.45, '#0f1d3c'], [0.8, '#1c3159'], [1, '#22375e']],
    karstFarthest: '#1d2c4a', karstFar: '#15223b', karstFarLit: '#1b2a46', karstNear: '#0b1427', karstNearLit: '#111d36', karstShade: '#08101f', cliff: '#2a3a58', mist: '#23365a',
    trees: '#0a1220', roofs: '#162036', meadow: '#0f1a22', meadowFar: '#13202b',
    pitchFar: '#13241f', pitchNear: '#0a1712', stripe: '#ffffff', dirt: '#1e231f', line: '#8a95a6', lineOp: 0.28,
    wood: '#2a2a34', woodDark: '#16161d', woodLight: '#3b3b48', interior: '#0b0b10', tin: '#2a2830', tinDark: '#18171d',
    pole: '#2d3445', poleShade: '#1c2230', horn: '#3e4659', hornIn: '#0e1119',
    rust: '#3e2a28', paint: '#59606e', net: '#7d8899', netOp: 0.22,
    cow: '#151a22', fence: '#1c2028', wires: '#0a0d14',
    shadow: '#000000', shadowOp: 0.3, banner: '#5a0c18', bannerStripe: '#4d5060',
  },
};

function stadiumBackdrop(s, P, mode) {
  sky(s, P.sky, 0, 560);
  if (P.sun) {
    const [x, y, c, op] = P.sun;
    s.add(glow(s, x, y, 520, 380, c, op * 0.55));
    if (mode === 'golden') s.add(glow(s, x, y, 140, 140, '#fff1cf', 1, 0.25));
  }
}

/** The Da Bac karst skyline: three rows, lit from the left. Shared with thi-tran. */
function daBacKarst(s, P, mode, dx = 0, dy = 0) {
  const shift = (spec) => spec.map(([x, w, h, l]) => [x + dx, w, h, l]);
  const night = mode === 'night';
  s.add(karstRow(s, shift(DA_BAC_FARTHEST), 492 + dy, P.karstFarthest, { seed: 'dabac-farthest' }));
  s.add(mist(s, 360 + dy, 492 + dy, P.mist, night ? 0.3 : 0.5));
  s.add(karstRow(s, shift(DA_BAC_FAR), 502 + dy, P.karstFar, { seed: 'dabac-far', lit: P.karstFarLit, shade: mix(P.karstFar, P.karstShade, 0.35) }));
  s.add(mist(s, 380 + dy, 502 + dy, P.mist, night ? 0.3 : 0.5));
  s.add(
    karstRow(s, shift(DA_BAC_NEAR), 512 + dy, P.karstNear, {
      seed: 'dabac-near',
      lit: P.karstNearLit,
      shade: P.karstShade,
      cliff: night ? null : P.cliff,
      cliffOp: mode === 'rain' ? 0.22 : 0.32,
    }),
  );
  s.add(mist(s, 420 + dy, 512 + dy, P.mist, night ? 0.25 : 0.45));
}

function stadiumHills(s, P, mode) {
  const R = rng('dabac-hills');
  daBacKarst(s, P, mode);
  // tree line, bamboo and a few far roofs at the foot of the hills
  s.add(treeLine(R, -30, 1640, 494, 9, 20, P.trees, 26));
  const roofs = [];
  for (const [x, w] of [[120, 46], [410, 38], [1180, 52], [1420, 40], [1540, 30]]) {
    roofs.push(rect(x, 481, w, 15, darken(P.roofs, 0.1)), poly([[x - 4, 483], [x + w / 2, 473], [x + w + 4, 483]], P.roofs));
  }
  s.add(g(roofs));
  s.add(bambooClump(R, 1330, 497, 48, P.trees, 2.2), bambooClump(R, 70, 497, 40, P.trees, 2));
}

function stadiumMeadow(s, P, mode) {
  s.add(rect(-5, 492, W + 10, 58, s.lin([[0, P.meadowFar], [1, P.meadow]])));
  if (mode === 'day') {
    const [x1, y1] = gp(10.5, 62);
    s.add(ell(x1, y1, 30, 3, '#000000', { opacity: 0.12 }), cow(x1, y1, 0.55, P.cow, { graze: true, patch: P.cowPatch }));
    const [x2, y2] = gp(20.5, 72);
    s.add(ell(x2, y2, 26, 3, '#000000', { opacity: 0.12 }), cow(x2, y2, 0.47, darken(P.cow, 0.1), { flip: true }));
  } else if (mode === 'golden') {
    const [x1, y1] = gp(20.5, 72);
    s.add(cow(x1, y1, 0.47, P.cow, { graze: true }));
  }
  // post-and-rail fence along the back of the pitch, right of the stand
  const posts = [];
  const [fx0, fy] = gp(4.5, 57);
  const [fx1] = gp(40, 57);
  const top = gp(0, 57, 1.1)[1];
  for (let X = 4.5; X <= 40; X += 2.6) {
    const [x] = gp(X, 57);
    posts.push(d`M${x - 2} ${fy}V${top - 3}h4V${fy}Z`);
  }
  const rails = d`M${fx0} ${top + 2}H${fx1}M${fx0} ${top + 13}H${fx1}`;
  s.add(pth(posts.join(''), P.fence), pth(rails, 'none', { stroke: P.fence, strokeWidth: 2.5 }));
}

function stadiumPitch(s, P, mode) {
  const top = gp(0, 57)[1] - 2;
  s.add(rect(-5, top, W + 10, H - top + 5, s.lin([[0, P.pitchFar], [0.35, mix(P.pitchFar, P.pitchNear, 0.5)], [1, P.pitchNear]])));
  // faint mowing bands, growing toward the camera
  let bands = '';
  const ds = [55, 47, 40, 34, 29, 25, 21.5, 18.5, 16, 14, 12.2, 10.6, 9.2];
  for (let i = 0; i < ds.length - 1; i += 2) {
    const y0 = gp(0, ds[i])[1];
    const y1 = gp(0, ds[i + 1])[1];
    bands += d`M-5 ${y0}H${W + 5}V${y1}H-5Z`;
  }
  s.add(pth(bands, P.stripe, { opacity: mode === 'night' ? 0.015 : 0.035 }));
  // worn patches: bald goalmouth, a path along the touchline, scuffs
  const R = rng('dabac-patches');
  const patches = [[1330, 616, 125, 19], [1205, 680, 80, 16], [610, 590, 70, 7], [905, 573, 50, 5], [330, 632, 110, 12], [140, 583, 60, 5], [430, 566, 160, 5]];
  if (mode !== 'rain') {
    let outer = '';
    let inner = '';
    for (const [x, y, rx, ry] of patches) {
      outer += blob(R, x, y, rx, ry, 10, 0.3);
      inner += blob(R, x + rx * 0.1, y, rx * 0.6, ry * 0.55, 8, 0.35);
    }
    s.add(pth(outer, P.dirt, { opacity: 0.32 }), pth(inner, P.dirt, { opacity: 0.42 }));
  }
  // faded lines: far touchline, right goal line, penalty box, goal area, spot, arc
  const strips = [
    groundStrip(-40, 55, 11.7, 55),
    groundStrip(11.7, 8, 11.7, 55),
    groundStrip(-4.8, 9, -4.8, 50),
    groundStrip(-4.8, 50, 11.7, 50),
    groundStrip(6.2, 20.8, 6.2, 39.2),
    groundStrip(6.2, 39.2, 11.7, 39.2),
    groundStrip(6.2, 20.8, 11.7, 20.8),
  ];
  const arc = [];
  for (let a = 128; a <= 232; a += 8) {
    const t = (a * Math.PI) / 180;
    arc.push(gp(0.7 + 9.15 * Math.cos(t), 30 + 9.15 * Math.sin(t)));
  }
  const spot = gp(0.7, 30);
  s.add(
    g(
      [
        pth(strips.map((q) => d`M${q[0][0]} ${q[0][1]}L${q[1][0]} ${q[1][1]}L${q[2][0]} ${q[2][1]}L${q[3][0]} ${q[3][1]}Z`).join(''), P.line),
        pline(arc, P.line, 2.6),
        ell(spot[0], spot[1], 5, 1.6, P.line),
      ],
      { opacity: P.lineOp },
    ),
  );
  // tufts along the far touchline
  let tufts = '';
  for (let x = -10; x < W; x += R.range(18, 46)) {
    const y = top + R.range(4, 12);
    tufts += d`M${x} ${y}l2 -6 1 6 2 -5 1 5Z`;
  }
  s.add(pth(tufts, darken(P.pitchFar, 0.25), { opacity: 0.6 }));
  return patches;
}

function woodenStand(s, P, mode) {
  const x0 = gp(-25, 57)[0];
  const x1 = gp(3, 57)[0];
  const base = gp(0, 57)[1];
  const tier = 14;
  const nT = 6;
  const topTier = base - tier * nT;
  const roofBot = 384;
  const roofTop = 362;
  const out = [];
  // back wall / dark interior under the roof
  out.push(rect(x0, roofBot - 4, x1 - x0, topTier - roofBot + 6, P.interior));
  // back wall planks with a few gaps of light
  let planks = '';
  for (let y = roofBot + 8; y < topTier; y += 9) planks += d`M${x0} ${y}H${x1}`;
  out.push(pth(planks, 'none', { stroke: P.woodDark, strokeWidth: 1, opacity: 0.8 }));
  const gaps = [];
  for (const [gx, gy, gw] of [[250, 404, 60], [520, 416, 40], [700, 398, 70], [820, 424, 30]]) gaps.push(rect(gx, gy, gw, 3, P.sky[P.sky.length - 1][1], { opacity: mode === 'night' ? 0.15 : 0.5 }));
  out.push(g(gaps));
  // tiers: riser + bench board
  for (let i = 0; i < nT; i++) {
    const yTop = base - tier * (i + 1);
    const shadeT = i / nT;
    out.push(rect(x0, yTop, x1 - x0, tier, mix(P.wood, P.woodDark, 0.25 + shadeT * 0.35)));
    out.push(rect(x0, yTop, x1 - x0, 3.5, P.woodLight));
    out.push(rect(x0, yTop + 3.5, x1 - x0, 1.5, P.woodDark, { opacity: 0.7 }));
  }
  // central stair
  const sx = gp(-12.5, 57)[0];
  for (let i = 0; i < nT; i++) {
    const yTop = base - tier * (i + 1);
    out.push(rect(sx - 16, yTop, 32, tier, P.woodLight, { opacity: 0.55 }));
    out.push(rect(sx - 16, yTop + tier - 2, 32, 2, P.woodDark, { opacity: 0.6 }));
  }
  // vertical board joints on the risers
  let joints = '';
  for (let x = x0 + 40; x < x1; x += 63) joints += d`M${x} ${topTier}V${base}`;
  out.push(pth(joints, 'none', { stroke: P.woodDark, strokeWidth: 1, opacity: 0.5 }));
  // front barrier
  out.push(rect(x0 - 4, base - 16, x1 - x0 + 8, 16, P.wood), rect(x0 - 4, base - 16, x1 - x0 + 8, 3, P.woodLight));
  let barrier = '';
  for (let x = x0 + 20; x < x1; x += 34) barrier += d`M${x} ${base - 13}V${base}`;
  out.push(pth(barrier, 'none', { stroke: P.woodDark, strokeWidth: 1, opacity: 0.55 }));
  // red banner on the barrier (blank)
  out.push(rect(588, base - 30, 190, 24, P.banner), rect(588, base - 21, 190, 5, P.bannerStripe, { opacity: 0.75 }));
  out.push(line(588, base - 30, 584, base - 34, P.woodDark, 1.5), line(778, base - 30, 782, base - 34, P.woodDark, 1.5));
  // roof posts with knee braces
  const posts = [x0 + 6, x0 + 186, sx + 26, x0 + 540, x1 - 6];
  let braces = '';
  for (const px of posts) {
    out.push(rect(px - 4.5, roofBot, 9, base - 16 - roofBot, P.woodDark));
    out.push(rect(px - 4.5, roofBot, 3, base - 16 - roofBot, P.woodLight, { opacity: 0.35 }));
    braces += d`M${px - 26} ${roofBot}L${px} ${roofBot + 24}L${px + 26} ${roofBot}`;
  }
  out.push(pth(braces, 'none', { stroke: P.woodDark, strokeWidth: 4 }));
  // roof: underside strip and a rusty corrugated fascia
  out.push(rect(x0 - 16, roofBot - 6, x1 - x0 + 32, 8, darken(P.tinDark, 0.3)));
  out.push(poly([[x0 - 18, roofTop + 2], [x1 + 18, roofTop - 3], [x1 + 16, roofBot - 4], [x0 - 16, roofBot - 4]], P.tin));
  out.push(ribs(x0 - 14, roofTop, x1 - x0 + 28, roofBot - roofTop - 4, 7, P.tinDark, 2, 0.7));
  out.push(poly([[x0 - 18, roofTop + 2], [x1 + 18, roofTop - 3], [x1 + 18, roofTop], [x0 - 18, roofTop + 5]], lighten(P.tin, 0.2)));
  // rust runs
  const R = rng('stand-rust');
  let runs = '';
  for (let i = 0; i < 14; i++) {
    const x = R.range(x0, x1);
    runs += d`M${x} ${roofTop + 6}v${R.range(6, 14)}h${R.range(4, 10)}V${roofTop + 6}Z`;
  }
  out.push(pth(runs, P.tinDark, { opacity: 0.55 }));
  s.add(g(out));
  return { x0, x1, base, topTier, roofBot, roofTop, tier };
}

function loudspeakerPole(s, P, mode) {
  const [px, base] = gp(6.7, 56);
  const top = gp(6.7, 56, 11.5)[1];
  const out = [];
  // wires first (behind the pole head)
  out.push(
    pth(wire(px - 30, top + 12, -20, 300, 26) + wire(px + 30, top + 12, W + 20, 278, 20) + wire(px - 30, top + 6, -20, 290, 22) + wire(px + 30, top + 6, W + 20, 268, 18), 'none', {
      stroke: P.wires,
      strokeWidth: 1.6,
      opacity: 0.8,
    }),
  );
  out.push(utilityPole(px, base, top, P.pole, P.poleShade, 15));
  // bracket and two horns
  const hy = top + 48;
  out.push(rect(px - 26, hy - 3, 52, 6, P.poleShade));
  out.push(hornSpeaker(px - 22, hy, 46, 34, Math.PI + 0.22, P.horn, lighten(P.horn, 0.2), P.hornIn));
  out.push(hornSpeaker(px + 22, hy + 2, 46, 34, 0.12, P.horn, lighten(P.horn, 0.2), P.hornIn));
  // junction box and a coil of cable
  out.push(rect(px - 9, top + 120, 18, 26, P.poleShade), rect(px - 9, top + 120, 18, 4, P.pole));
  out.push(pth(d`M${px + 2} ${top + 146}C${px + 14} ${top + 170} ${px - 12} ${top + 180} ${px + 2} ${top + 210}`, 'none', { stroke: P.wires, strokeWidth: 1.6 }));
  // ground shadow
  if (mode === 'golden') out.push(poly([[px - 6, base], [px + 6, base], [px + 470, H + 10], [px + 420, H + 10]], P.shadow, { opacity: P.shadowOp }));
  s.add(g(out));
  return { px, base, top };
}

function rustyGoal(s, P, mode) {
  const Xg = 11.7;
  const Xb = 13.4;
  const Dn = 27.6;
  const Df = 34.92;
  const nb = gp(Xg, Dn);
  const nt = gp(Xg, Dn, 2.44);
  const fb = gp(Xg, Df);
  const ft = gp(Xg, Df, 2.44);
  const bnb = gp(Xb, Dn);
  const bnt = gp(Xb, Dn, 1.5);
  const bfb = gp(Xb, Df);
  const bft = gp(Xb, Df, 1.5);
  const out = [];
  // shadow on the grass
  if (mode === 'golden') {
    out.push(poly([nb, fb, [fb[0] + 220, fb[1] + 60], [nb[0] + 300, nb[1] + 130]], P.shadow, { opacity: P.shadowOp * 0.8 }));
  } else if (mode === 'day') {
    out.push(poly([nb, fb, [fb[0] + 40, fb[1] + 8], [nb[0] + 50, nb[1] + 12]], P.shadow, { opacity: P.shadowOp }));
  }
  // net panels
  let mesh = '';
  const quad = (a, b, c, dd2, nu, nv) => {
    for (let i = 1; i < nu; i++) {
      const t = i / nu;
      mesh += d`M${lerp(a[0], b[0], t)} ${lerp(a[1], b[1], t)}L${lerp(dd2[0], c[0], t)} ${lerp(dd2[1], c[1], t)}`;
    }
    for (let j = 1; j < nv; j++) {
      const t = j / nv;
      mesh += d`M${lerp(a[0], dd2[0], t)} ${lerp(a[1], dd2[1], t)}L${lerp(b[0], c[0], t)} ${lerp(b[1], c[1], t)}`;
    }
  };
  quad(ft, nt, bnt, bft, 10, 4); // roof of the net
  quad(bft, bnt, bnb, bfb, 10, 6); // back
  quad(nt, bnt, bnb, nb, 4, 8); // near side
  out.push(poly([nt, bnt, bnb, nb], P.net, { opacity: 0.08 }), poly([ft, nt, bnt, bft], P.net, { opacity: 0.06 }));
  out.push(pth(mesh, 'none', { stroke: P.net, strokeWidth: 0.9, opacity: P.netOp }));
  // a torn, sagging corner of the net
  out.push(pth(d`M${bnb[0] - 10} ${bnb[1] - 20}q12 10 4 22`, 'none', { stroke: P.net, strokeWidth: 1, opacity: P.netOp }));
  // back frame (thin)
  out.push(pline([bfb, bft, bnt, bnb], P.rust, 2.4, { strokeLinejoin: 'round' }), pline([ft, bft], P.rust, 2), pline([nt, bnt], P.rust, 2.4));
  // posts and crossbar
  out.push(line(fb[0], fb[1], ft[0], ft[1], P.rust, 5, { strokeLinecap: 'round' }));
  out.push(line(ft[0], ft[1], nt[0], nt[1], P.rust, 5.5, { strokeLinecap: 'round' }));
  out.push(line(nb[0], nb[1], nt[0], nt[1], P.rust, 6.5, { strokeLinecap: 'round' }));
  // flakes of old white paint
  const flakes = [
    [nb[0], nt[1] + 14, nb[0], nt[1] + 40],
    [nb[0], nt[1] + 70, nb[0], nt[1] + 86],
    [fb[0], ft[1] + 20, fb[0], ft[1] + 50],
    [lerp(ft[0], nt[0], 0.3), lerp(ft[1], nt[1], 0.3), lerp(ft[0], nt[0], 0.5), lerp(ft[1], nt[1], 0.5)],
  ];
  out.push(g(flakes.map(([a, b, c, e]) => line(a - 1, b, c - 1, e, P.paint, 2.5, { opacity: 0.8 }))));
  s.add(g(out));
}

// ---------------------------------------------------------------- stadium scenes

const BUILD = {};

BUILD['san-da-bac'] = (s) => {
  const P = STADIUM.day;
  stadiumBackdrop(s, P, 'day');
  const R = s.R;
  s.add(cloud(R, 360, 120, 380, 50, '#e6e4da', 0.55), cloud(R, 1080, 80, 300, 36, '#e9e6dc', 0.45));
  stadiumHills(s, P, 'day');
  stadiumMeadow(s, P, 'day');
  stadiumPitch(s, P, 'day');
  woodenStand(s, P, 'day');
  loudspeakerPole(s, P, 'day');
  rustyGoal(s, P, 'day');
  // a ball resting by the stand
  const [bx, by] = gp(-6, 52);
  s.add(ell(bx + 4, by + 1, 9, 2.5, '#000000', { opacity: 0.2 }), circ(bx, by - 6, 7, '#e8e4da'), pth(d`M${bx - 3} ${by - 9}l3 -2 3 2 -1 3h-4z`, '#3a3a36'));
  s.add(rect(0, 0, W, H, s.lin([[0, '#efe8d6', 0.1], [1, '#efe8d6', 0]])));
  s.add(calmBottom(s, 0.3), vignette(s, 0.4));
};

BUILD['san-noi-bo'] = (s) => {
  const P = STADIUM.golden;
  stadiumBackdrop(s, P, 'golden');
  const R = s.R;
  s.add(cloud(R, 760, 150, 520, 40, '#f0b07a', 0.35), cloud(R, 1300, 90, 380, 34, '#d98a66', 0.4));
  stadiumHills(s, P, 'golden');
  // sun rim on the left flanks of the near hills
  s.add(glow(s, 210, 430, 420, 200, '#ffcf8a', 0.35));
  stadiumMeadow(s, P, 'golden');
  stadiumPitch(s, P, 'golden');
  const st = woodenStand(s, P, 'golden');
  // long shadow of the stand across the pitch
  s.add(poly([[st.x0, st.base], [st.x1, st.base], [st.x1 + 330, H + 10], [st.x0 + 380, H + 10]], P.shadow, { opacity: P.shadowOp * 0.55 }));
  // half-full stand: spectators on the left half
  const fig = [];
  const RR = rng('noi-bo-crowd');
  for (let i = 0; i < 5; i++) {
    const y = st.base - st.tier * i - 6;
    for (let x = st.x0 + 14; x < 560; x += RR.range(14, 30)) {
      if (RR.chance(0.62)) fig.push(figure(x, y, RR.range(17, 21), mix('#2a1a18', '#5a3a30', RR.next())));
    }
  }
  s.add(g(fig));
  loudspeakerPole(s, P, 'golden');
  rustyGoal(s, P, 'golden');
  // two camps of plastic chairs on the touchline, facing each other
  const chairs = [];
  const left = [[470, 585], [500, 590], [530, 584], [455, 600], [488, 606], [520, 602], [552, 598]];
  for (const [x, y] of left) chairs.push(plasticChair(x, y, 30, '#b8323a'));
  const right = [[1060, 584], [1092, 588], [1124, 584], [1048, 600], [1080, 605], [1112, 602]];
  for (const [x, y] of right) chairs.push(plasticChair(x, y, 30, '#3f5f86'));
  // chair shadows
  const sh = [...left, ...right].map(([x, y]) => poly([[x - 9, y], [x + 9, y], [x + 40, y + 16], [x + 22, y + 16]], P.shadow, { opacity: 0.35 }));
  s.add(g(sh), g(chairs));
  // warm wash
  s.add(rect(0, 0, W, H, s.lin([[0, '#ff9a4a', 0.12], [0.6, '#ff9a4a', 0.05], [1, '#5a2a3a', 0.2]])));
  s.add(calmBottom(s, 0.35), vignette(s, 0.5));
};

BUILD['san-mua'] = (s) => {
  const P = STADIUM.rain;
  stadiumBackdrop(s, P, 'rain');
  const R = s.R;
  stadiumHills(s, P, 'rain');
  // low clouds swallow the hilltops
  s.add(cloud(R, 300, 230, 760, 120, '#5f6a70', 0.85), cloud(R, 1150, 200, 900, 130, '#5a656b', 0.85), mist(s, 150, 470, '#69747a', 0.7, true));
  stadiumMeadow(s, P, 'rain');
  stadiumPitch(s, P, 'rain');
  const st = woodenStand(s, P, 'rain');
  // a few umbrellas on the stand
  const um = [[300, st.base - 18, 15, '#2f3c4a'], [348, st.base - 31, 14, '#3a4040'], [640, st.base - 44, 15, '#a2202e'], [455, st.base - 18, 14, '#2c2f33']];
  s.add(g(um.map(([x, y, r, c]) => g([figure(x, y + 6, 18, '#1a1c1e'), umbrella(x, y, r, c, '#1a1a1a')]))));
  // the single bulb by the stand, on
  const bx = st.x1 - 6;
  const by = st.roofBot + 22;
  s.add(line(bx, st.roofBot, bx, by - 4, '#1a1a1a', 1.5), circ(bx, by, 4, '#ffd9a0'), glow(s, bx, by, 150, 120, '#ffc07a', 0.35));
  // blur the stand with a rain veil
  s.add(rect(st.x0 - 30, st.roofTop - 20, st.x1 - st.x0 + 60, st.base - st.roofTop + 24, s.lin([[0, '#6b767c', 0.38], [1, '#6b767c', 0.22]])));
  loudspeakerPole(s, P, 'rain');
  rustyGoal(s, P, 'rain');
  // mud puddles reflecting the grey sky and the bulb
  const RP = rng('mud');
  const pud = [];
  const puddles = [[1300, 620, 115, 13], [1170, 690, 85, 13], [620, 588, 95, 6], [880, 598, 60, 5], [330, 636, 125, 11], [700, 676, 120, 12], [120, 598, 70, 6], [1010, 648, 70, 8], [420, 760, 150, 16], [1420, 760, 120, 14]];
  let mud = '';
  let water = '';
  let sheen = '';
  for (const [x, y, rx, ry] of puddles) {
    mud += blob(RP, x, y, rx * 1.3, ry * 1.7, 11, 0.3);
    water += blob(RP, x, y, rx, ry, 10, 0.25);
    sheen += blob(RP, x - rx * 0.15, y - ry * 0.25, rx * 0.55, ry * 0.3, 8, 0.2);
  }
  pud.push(pth(mud, '#3f3829', { opacity: 0.8 }), pth(water, '#6a777f'), pth(sheen, '#9aa7ae', { opacity: 0.55 }));
  // reflections: bulb and pole
  pud.push(rect(bx - 3, 586, 6, 9, '#ffc98a', { opacity: 0.7 }), rect(966, 595, 10, 11, '#4a4f52', { opacity: 0.6 }));
  s.add(g(pud));
  // ripples
  let rip = '';
  for (let i = 0; i < 40; i++) {
    const [x, y, rx, ry] = RP.pick(puddles);
    const cx = x + RP.range(-rx * 0.7, rx * 0.7);
    const cy = y + RP.range(-ry * 0.4, ry * 0.4);
    const r = RP.range(3, 9);
    rip += d`M${cx - r} ${cy}a${r} ${r * 0.28} 0 1 0 ${r * 2} 0a${r} ${r * 0.28} 0 1 0 ${-r * 2} 0`;
  }
  s.add(pth(rip, 'none', { stroke: '#c5d0d6', strokeWidth: 0.9, opacity: 0.55 }));
  // rain: far fine streaks, then heavier near ones
  s.add(rain(rng('rain-far'), 520, 26, 0.32, '#c8d2d8', 1, 0.28));
  s.add(rain(rng('rain-near'), 160, 60, 0.32, '#d8e0e4', 1.6, 0.3));
  s.add(rect(0, 0, W, H, s.lin([[0, '#1b2229', 0.35], [0.5, '#1b2229', 0.05], [1, '#10151a', 0.3]])));
  s.add(calmBottom(s, 0.3), vignette(s, 0.55));
};

BUILD['san-dem'] = (s) => {
  const P = STADIUM.night;
  stadiumBackdrop(s, P, 'night');
  const R = s.R;
  s.add(stars(s, R, 170, 0, 0, W, 420));
  // thin moon
  s.add(glow(s, 1330, 110, 130, 130, '#9fb4dd', 0.22), pth('M1330 92A18 18 0 1 0 1330 128A12 18 0 1 1 1330 92Z', '#e6e9ec'));
  stadiumHills(s, P, 'night');
  stadiumMeadow(s, P, 'night');
  stadiumPitch(s, P, 'night');
  const st = woodenStand(s, P, 'night');
  loudspeakerPole(s, P, 'night');
  rustyGoal(s, P, 'night');
  // the single bulb by the stand
  const bx = st.x1 - 6;
  const by = st.roofBot + 22;
  s.add(glow(s, bx, by + 40, 420, 260, '#ff9d45', 0.28));
  // warm light falling on the right end of the stand and the ground
  s.add(glow(s, bx - 20, st.base + 14, 380, 46, '#ffad5a', 0.4));
  s.add(rect(bx - 260, st.roofBot, 266, st.base - st.roofBot, s.lin([[0, '#ffa04f', 0], [1, '#ffa04f', 0.22]], 0, 0, 1, 0)));
  s.add(line(bx, st.roofBot - 2, bx, by - 5, '#0c0c0f', 1.5), rect(bx - 4, by - 8, 8, 5, '#3a3530'), circ(bx, by, 5, '#fff0d2'), glow(s, bx, by, 60, 60, '#ffd08a', 0.9, 0.12));
  // moonlit rim on the goal and pole
  s.add(rect(0, 0, W, H, s.lin([[0, '#000000', 0.15], [0.6, '#000000', 0], [1, '#000000', 0.25]])));
  s.add(calmBottom(s, 0.35), vignette(s, 0.6));
};

// ================================================================ rooms and cities

/**
 * One-point room. Frame space: fx 0..1600, fy 0..900 is the cross-section at
 * the picture plane (q = 1); deeper sections shrink toward the vanishing point.
 */
class Room {
  constructor(vp, qb) {
    this.vx = vp[0];
    this.vy = vp[1];
    this.qb = qb;
  }
  P(fx, fy, q) {
    return [this.vx + (fx - this.vx) * q, this.vy + (fy - this.vy) * q];
  }
  /** Rect parallel to the picture plane at depth q: [x, y, w, h]. */
  face(fx0, fy0, fx1, fy1, q) {
    const a = this.P(fx0, fy0, q);
    const b = this.P(fx1, fy1, q);
    return [a[0], a[1], b[0] - a[0], b[1] - a[1]];
  }
  /** Horizontal quad (floor, desk top) at height fy between depths qa (near) and qf (far). */
  flat(fx0, fx1, fy, qa, qf) {
    return [this.P(fx0, fy, qa), this.P(fx1, fy, qa), this.P(fx1, fy, qf), this.P(fx0, fy, qf)];
  }
  /** Quad on the wall plane fx between heights fy0..fy1 and depths qa..qf. */
  side(fx, fy0, fy1, qa, qf) {
    return [this.P(fx, fy0, qa), this.P(fx, fy0, qf), this.P(fx, fy1, qf), this.P(fx, fy1, qa)];
  }
  /** Depth that is `dz` further than q (depth steps are even in 1/q). */
  deeper(q, dz) {
    return 1 / (1 / q + dz);
  }
}
const rectOf = (r, fill, a) => rect(r[0], r[1], r[2], r[3], fill, a);

/** Ceiling, floor, side walls and back wall of a room. */
function roomShell(s, rm, c, fxL = 0, fxR = W, fyT = 0, fyB = H) {
  const q = rm.qb;
  const back = rm.face(fxL, fyT, fxR, fyB, q);
  s.add(
    poly([rm.P(fxL, fyT, 1), rm.P(fxR, fyT, 1), rm.P(fxR, fyT, q), rm.P(fxL, fyT, q)], c.ceil),
    poly([rm.P(fxL, fyB, 1), rm.P(fxR, fyB, 1), rm.P(fxR, fyB, q), rm.P(fxL, fyB, q)], c.floor),
    poly(rm.side(fxL, fyT, fyB, 1, q), c.left),
    poly(rm.side(fxR, fyT, fyB, 1, q), c.right),
    rectOf(back, c.back),
  );
  return back;
}

/** Floor tile grid on the floor plane. */
function floorTiles(rm, fx0, fx1, fy, qa, qf, step, dz, stroke, op) {
  let dd = '';
  for (let fx = fx0; fx <= fx1; fx += step) {
    const a = rm.P(fx, fy, qa);
    const b = rm.P(fx, fy, qf);
    dd += d`M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;
  }
  for (let z = 1 / qa; z <= 1 / qf; z += dz) {
    const a = rm.P(fx0, fy, 1 / z);
    const b = rm.P(fx1, fy, 1 / z);
    dd += d`M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;
  }
  return pth(dd, 'none', { stroke, strokeWidth: 1, opacity: op });
}

/** Row of buildings (one path) with optional lit windows. */
function skyline(R, x0, x1, base, hMin, hMax, wMin, wMax, fill, win) {
  let dd = '';
  let lit = '';
  let x = x0;
  while (x < x1) {
    const w = R.range(wMin, wMax);
    const h = R.range(hMin, hMax) * (R.chance(0.18) ? 1.45 : 1);
    dd += d`M${x} ${base}V${base - h}H${x + w}V${base}Z`;
    if (R.chance(0.35)) {
      const bw = w * R.range(0.15, 0.35);
      dd += d`M${x + w * 0.2} ${base - h + 1}v${-R.range(4, 12)}h${bw}v${R.range(4, 12)}Z`;
    }
    if (R.chance(0.2)) dd += d`M${x + w * 0.7} ${base - h}v${-R.range(10, 26)}h1.5v${R.range(10, 26)}Z`;
    if (win) {
      const cols = Math.max(1, Math.floor((w - 6) / win.gx));
      const rows = Math.floor((h - 10) / win.gy);
      const ox = x + (w - cols * win.gx) / 2 + (win.gx - win.w) / 2;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (R.chance(win.p)) lit += d`M${ox + c * win.gx} ${base - h + 8 + r * win.gy}h${win.w}v${win.h}h${-win.w}Z`;
        }
      }
    }
    x += w + R.range(-w * 0.15, w * 0.12);
  }
  return g([pth(dd, fill), lit ? pth(lit, win.color, { opacity: win.op ?? 1 }) : '']);
}

/** Iron window grille: vertical bars and one decorative band. */
function grille(x, y, w, h, stroke, n = 7, sw = 2.5) {
  let dd = '';
  for (let i = 1; i < n; i++) dd += d`M${x + (w * i) / n} ${y}V${y + h}`;
  const by = y + h * 0.3;
  dd += d`M${x} ${by}H${x + w}M${x} ${by + 12}H${x + w}`;
  for (let i = 0; i < n; i++) {
    const cx = x + (w * (i + 0.5)) / n;
    dd += d`M${cx - w / n / 2 + 2} ${by + 6}Q${cx} ${by - 4} ${cx + w / n / 2 - 2} ${by + 6}Q${cx} ${by + 16} ${cx - w / n / 2 + 2} ${by + 6}`;
  }
  return pth(dd, 'none', { stroke, strokeWidth: sw, strokeLinecap: 'round' });
}

/** Old pedestal fan, head centred at (x, y). */
function standingFan(x, y, r, base, body, cage) {
  let spokes = '';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    spokes += d`M${x} ${y}L${x + Math.cos(a) * r} ${y + Math.sin(a) * r}`;
  }
  return g([
    ell(x, base, r * 0.75, r * 0.16, body),
    rect(x - 4, y + r * 0.5, 8, base - y - r * 0.5, body),
    rect(x - 14, y + r * 0.7, 28, 18, darken(body, 0.2), { rx: 5 }),
    pth(d`M${x - r * 0.75} ${y}A${r * 0.75} ${r * 0.75} 0 0 1 ${x + r * 0.75} ${y}Q${x + r * 0.5} ${y + r * 0.3} ${x} ${y + r * 0.1}Q${x - r * 0.5} ${y + r * 0.3} ${x - r * 0.75} ${y}Z`, body, { opacity: 0.55 }),
    circ(x, y, r, 'none', { stroke: cage, strokeWidth: 2.2 }),
    circ(x, y, r * 0.6, 'none', { stroke: cage, strokeWidth: 1, opacity: 0.6 }),
    pth(spokes, 'none', { stroke: cage, strokeWidth: 0.8, opacity: 0.6 }),
    circ(x, y, r * 0.16, cage),
  ]);
}

/** Wall calendar: picture board on top, blank tear-off pad below. */
function wallCalendar(x, y, w, h, board, pad, picture) {
  const ph = h * 0.48;
  return g([
    line(x + w / 2, y - 10, x + w / 2, y + 2, '#2a2522', 1.2),
    circ(x + w / 2, y - 11, 2.2, '#2a2522'),
    rect(x, y, w, h, board),
    rect(x + w * 0.08, y + h * 0.05, w * 0.84, ph, picture[0]),
    pth(d`M${x + w * 0.08} ${y + h * 0.05 + ph}L${x + w * 0.3} ${y + h * 0.05 + ph * 0.45}L${x + w * 0.5} ${y + h * 0.05 + ph * 0.75}L${x + w * 0.7} ${y + h * 0.05 + ph * 0.35}L${x + w * 0.92} ${y + h * 0.05 + ph}Z`, picture[1]),
    circ(x + w * 0.72, y + h * 0.05 + ph * 0.25, w * 0.07, picture[2]),
    rect(x + w * 0.22, y + h * 0.6, w * 0.56, h * 0.34, pad),
    rect(x + w * 0.22, y + h * 0.6, w * 0.56, h * 0.05, darken(pad, 0.12)),
  ]);
}

/** Ceiling fan seen slightly from below. */
function ceilingFan(cx, top, rodLen, span, ry, fill, rot = 0) {
  const hub = top + rodLen;
  const blades = [];
  for (let i = 0; i < 3; i++) {
    const a = rot + (i * Math.PI * 2) / 3;
    const tx = cx + Math.cos(a) * span;
    const ty = hub + Math.sin(a) * ry;
    const nx = -Math.sin(a) * 18;
    const ny = Math.cos(a) * ry * 0.18;
    blades.push(
      pth(
        d`M${cx + nx * 0.4} ${hub + ny * 0.4}L${tx + nx} ${ty + ny}Q${tx + Math.cos(a) * 12} ${ty + Math.sin(a) * 3} ${tx - nx} ${ty - ny}L${cx - nx * 0.4} ${hub - ny * 0.4}Z`,
        fill,
      ),
    );
  }
  return g([rect(cx - 2.5, top, 5, rodLen, darken(fill, 0.2)), ...blades, ell(cx, hub, 24, 11, darken(fill, 0.1)), ell(cx, hub - 4, 18, 7, lighten(fill, 0.1)), rect(cx - 9, top, 18, 6, darken(fill, 0.25))]);
}

/** Fluorescent tube: fixture plus glow. */
function tubeLight(s, x, y, w, on, fixture = '#b9b8b0') {
  return g([
    on ? glow(s, x + w / 2, y + 4, w * 0.9, 70, '#e6f0f4', 0.35) : '',
    rect(x - 6, y - 3, w + 12, 9, fixture, { rx: 2 }),
    rect(x, y + 4, w, 5, on ? '#f6fbfc' : '#d9d8d0', { rx: 2.5 }),
  ]);
}

// ---------------------------------------------------------------- van-phong

BUILD['van-phong'] = (s) => {
  const R = s.R;
  const rm = new Room([800, 340], 0.62);
  // dusk through the glass wall
  sky(s, [[0, '#1f2442'], [0.28, '#43385c'], [0.5, '#93587a'], [0.66, '#d47e70'], [0.78, '#eea068'], [0.9, '#f5bb7c']], 0, 700);
  s.add(glow(s, 1190, 455, 640, 280, '#ffbe78', 0.55), glow(s, 1190, 470, 150, 90, '#ffe3b6', 0.85, 0.3));
  s.add(cloud(R, 420, 225, 520, 26, '#b86d80', 0.4), cloud(R, 1010, 175, 420, 20, '#9b5f7c', 0.45), cloud(R, 1350, 290, 360, 18, '#e39a7c', 0.5));
  // city: three layers, the farthest hazy pink
  s.add(skyline(rng('vp-far'), -20, 1620, 470, 50, 140, 30, 80, '#b47a86', { gx: 9, gy: 10, w: 3, h: 4, p: 0.04, color: '#ffd9a0', op: 0.7 }));
  s.add(mist(s, 340, 470, '#e7a27c', 0.55));
  s.add(skyline(rng('vp-mid'), -20, 1620, 505, 70, 210, 50, 120, '#5a4566', { gx: 12, gy: 14, w: 5, h: 6, p: 0.1, color: '#ffcb85', op: 0.85 }));
  s.add(mist(s, 400, 505, '#c87a78', 0.35));
  s.add(skyline(rng('vp-near'), -20, 1620, 540, 60, 190, 90, 190, '#2d2840', { gx: 16, gy: 18, w: 7, h: 9, p: 0.12, color: '#ffc27a', op: 0.9 }));
  // interior shell (room wider than the frame, so only ceiling, floor and glass)
  const L = -800;
  const Rr = 2400;
  const q = rm.qb;
  s.add(poly([rm.P(L, 0, 1), rm.P(Rr, 0, 1), rm.P(Rr, 0, q), rm.P(L, 0, q)], s.lin([[0, '#141a26'], [1, '#252c3c']], 0, 0, 0, 130, true)));
  s.add(poly([rm.P(L, H, 1), rm.P(Rr, H, 1), rm.P(Rr, H, q), rm.P(L, H, q)], s.lin([[0, '#2c3344'], [1, '#161b26']], 0, 687, 0, 900, true)));
  // warm dusk light lying on the carpet
  const beams = [[-200, 140], [380, 230], [1180, 260], [1700, 180]];
  s.add(g(beams.map(([fx, w]) => poly([rm.P(fx, H, q), rm.P(fx + w, H, q), rm.P(fx + w * 1.6, H, 0.98), rm.P(fx - w * 0.2, H, 0.98)], s.lin([[0, '#f0a26a', 0.22], [1, '#f0a26a', 0]])))));
  // ceiling T-grid and light panels
  let grid = '';
  for (let fx = L; fx <= Rr; fx += 300) {
    const a = rm.P(fx, 0, 1);
    const b = rm.P(fx, 0, q);
    grid += d`M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;
  }
  for (let z = 1; z <= 1 / q; z += 0.09) {
    const a = rm.P(L, 0, 1 / z);
    const b = rm.P(Rr, 0, 1 / z);
    grid += d`M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;
  }
  s.add(pth(grid, 'none', { stroke: '#323a4c', strokeWidth: 1.2, opacity: 0.8 }));
  const panels = [];
  for (const z of [1.02, 1.2, 1.38, 1.53]) {
    for (let fx = -650; fx < Rr; fx += 600) panels.push(poly(rm.flat(fx, fx + 300, 0, 1 / z, 1 / (z + 0.09)), '#dfe9f2'));
  }
  s.add(glow(s, 800, 60, 900, 120, '#cfe0f0', 0.18), g(panels, { opacity: 0.92 }));
  // mullions and sill of the glass wall
  let mull = '';
  for (let fx = L; fx <= Rr; fx += 400) {
    const a = rm.P(fx, 0, q);
    mull += d`M${a[0] - 4} ${a[1]}h8V${rm.P(fx, H, q)[1]}h-8Z`;
  }
  const sill = rm.P(L, 640, q)[1];
  s.add(pth(mull, '#121722'), rect(0, sill, W, rm.P(L, H, q)[1] - sill, s.lin([[0, '#2a3242'], [1, '#1a202c']])), rect(0, sill - 4, W, 5, '#4a5366'));
  let units = '';
  for (let fx = L + 120; fx < Rr; fx += 400) {
    const a = rm.face(fx, 700, fx + 160, 800, q);
    units += d`M${a[0]} ${a[1]}h${a[2]}v${a[3]}h${-a[2]}Z`;
  }
  s.add(pth(units, '#323a4b'));
  // desks: back row, middle row, front row at the sides; aisle in the middle
  const desk = (qq, fx0, fx1, screens) => {
    const qBack = rm.deeper(qq, 0.1);
    const out = [];
    out.push(rectOf(rm.face(fx0, 470, fx1, 659, qBack), '#56637a'));
    out.push(rectOf(rm.face(fx0, 470, fx1, 482, qBack), '#7d889b'));
    const mon = rm.deeper(qq, 0.06);
    for (let mx = fx0 + 140; mx < fx1 - 80; mx += 330) {
      const m = rm.face(mx - 100, 455, mx + 100, 585, mon);
      out.push(rectOf(rm.face(mx - 12, 585, mx + 12, 659, mon), '#1c212b'));
      out.push(rectOf(m, '#1a1f29', { rx: 2 }));
      if (screens) out.push(rect(m[0] + 3, m[1] + 3, m[2] - 6, m[3] - 6, s.lin([[0, '#a9c4dd'], [1, '#6f8fb0']]), { opacity: num(R.range(0.55, 0.9)) }));
    }
    out.push(poly(rm.flat(fx0, fx1, 659, qq, qBack), '#8a93a3'));
    out.push(rectOf(rm.face(fx0, 659, fx1, 675, qq), '#3b4352'));
    out.push(rectOf(rm.face(fx0 + 20, 675, fx1 - 20, 860, qq), '#252b37'));
    return g(out);
  };
  const chairRow = (qq, xs) =>
    g(
      xs.map((fx) => {
        const c = rm.deeper(qq, -0.07);
        const b = rm.face(fx - 80, 540, fx + 80, 700, c);
        return g([rectOf(rm.face(fx - 8, 700, fx + 8, 820, c), '#10141c'), rect(b[0], b[1], b[2], b[3], '#151a24', { rx: b[2] * 0.22 })]);
      }),
    );
  s.add(desk(0.67, -800, 620, true), desk(0.67, 980, 2400, true));
  s.add(desk(0.78, -800, 560, true), desk(0.78, 1040, 2400, true));
  s.add(chairRow(0.78, [-300, 30, 360, 1500, 1830]));
  // the cardboard box on the middle row, right block
  const bq = rm.deeper(0.78, 0.03);
  const bx0 = 1150;
  const bx1 = 1400;
  const bf = rm.face(bx0, 530, bx1, 659, bq);
  const btop = rm.flat(bx0, bx1, 530, bq, rm.deeper(bq, 0.07));
  s.add(
    g([
      poly(btop, '#4a3524'),
      pth(d`M${btop[3][0] + 8} ${btop[3][1] + 2}l10 -26 14 3 -6 26Z`, '#3d4a3a'),
      rect(btop[3][0] + 30, btop[3][1] - 18, 22, 18, '#c9c1ae'),
      circ(btop[2][0] - 26, btop[2][1] - 14, 13, '#4f6a46'),
      rect(btop[2][0] - 33, btop[2][1] - 8, 14, 12, '#7a5236'),
      rectOf(bf, '#a57d55'),
      rect(bf[0], bf[1] + bf[3] * 0.42, bf[2], 5, '#c9a77a', { opacity: 0.6 }),
      poly([btop[0], btop[1], [btop[1][0] + 4, btop[1][1] - 26], [btop[0][0] - 4, btop[0][1] - 26]], '#b98f62'),
      poly([btop[1], btop[2], [btop[2][0] + 14, btop[2][1] - 18], [btop[1][0] + 16, btop[1][1] - 14]], '#9a744e'),
      poly([btop[0], btop[3], [btop[3][0] - 14, btop[3][1] - 18], [btop[0][0] - 16, btop[0][1] - 14]], '#8f6a46'),
    ]),
  );
  // cool interior light, warm edge where the dusk comes in
  s.add(rect(0, 0, W, H, s.lin([[0, '#5e86c4', 0.1], [0.5, '#5e86c4', 0.04], [1, '#0d1220', 0.35]])));
  s.add(calmBottom(s, 0.35, 620), vignette(s, 0.55));
};

// ---------------------------------------------------------------- lop-hoc

BUILD['lop-hoc'] = (s) => {
  const R = s.R;
  const rm = new Room([700, 380], 0.6);
  const q = rm.qb;
  // the view through the back window first (the wall is drawn over it)
  const win = rm.face(1080, 200, 1500, 560, q);
  s.add(rect(win[0], win[1], win[2], win[3], s.lin([[0, '#e3c79a'], [0.55, '#f1dcb4'], [1, '#f1dcb4']])));
  s.add(pth(ridge('lh-trees', win[1] + win[3] * 0.48, 6, 4, win[1] + win[3] * 0.62, win[0], win[0] + win[2], 20), '#93a073'));
  const ty = win[1] + win[3] * 0.6;
  s.add(rect(win[0], ty, win[2], win[3] * 0.4, '#a8a77a'));
  s.add(pth(d`M${win[0]} ${ty + 6}H${win[0] + win[2] * 0.72}A${win[2] * 0.3} ${win[3] * 0.17} 0 0 1 ${win[0] + win[2] * 0.72} ${ty + win[3] * 0.38}H${win[0]}Z`, '#b06e55'));
  s.add(pth(d`M${win[0]} ${ty + 16}H${win[0] + win[2] * 0.66}A${win[2] * 0.22} ${win[3] * 0.1} 0 0 1 ${win[0] + win[2] * 0.66} ${ty + win[3] * 0.3}H${win[0]}Z`, '#7f9a5c'));
  let lanes = '';
  for (const k of [10, 13]) lanes += d`M${win[0]} ${ty + k}H${win[0] + win[2] * 0.7}`;
  s.add(pth(lanes, 'none', { stroke: '#efe3d0', strokeWidth: 1, opacity: 0.8 }), rect(win[0] + win[2] * 0.25, ty + 26, 4, 22, '#efe3d0', { opacity: 0.7 }));
  // shell
  const back = rm.face(0, 0, W, H, q);
  s.add(poly([rm.P(0, 0, 1), rm.P(W, 0, 1), rm.P(W, 0, q), rm.P(0, 0, q)], '#cbbf9f'));
  s.add(poly([rm.P(0, H, 1), rm.P(W, H, 1), rm.P(W, H, q), rm.P(0, H, q)], s.lin([[0, '#b3a58a'], [1, '#8f8370']], 0, back[1] + back[3], 0, 900, true)));
  s.add(poly(rm.side(0, 0, H, 1, q), s.lin([[0, '#b9ab8c'], [1, '#d3c6a6']], 0, 0, 280, 0, true)));
  s.add(poly(rm.side(W, 0, H, 1, q), s.lin([[0, '#d9cba9'], [1, '#c7b998']], 1240, 0, 1600, 0, true)));
  // back wall with a window hole: draw as four rects around it
  const bw = [back[0], back[1], back[2], back[3]];
  s.add(rect(bw[0], bw[1], win[0] - bw[0], bw[3], '#d6c9aa'), rect(win[0] + win[2], bw[1], bw[0] + bw[2] - win[0] - win[2], bw[3], '#d6c9aa'));
  s.add(rect(win[0], bw[1], win[2], win[1] - bw[1], '#d6c9aa'), rect(win[0], win[1] + win[3], win[2], bw[1] + bw[3] - win[1] - win[3], '#d6c9aa'));
  // green-grey dado on the walls
  const dado = 640;
  s.add(rectOf(rm.face(0, dado, W, H, q), '#859482'), poly(rm.side(0, dado, H, 1, q), '#748370'), poly(rm.side(W, dado, H, 1, q), '#8d9b88'));
  s.add(rectOf(rm.face(0, dado - 8, W, dado, q), '#5f6e5d'));
  s.add(floorTiles(rm, -400, 2000, H, 1, q, 200, 0.12, '#6f6556', 0.35));
  // window frame and panes
  s.add(rect(win[0] - 6, win[1] - 6, win[2] + 12, win[3] + 12, 'none', { stroke: '#6b5440', strokeWidth: 8 }));
  s.add(pth(d`M${win[0] + win[2] / 3} ${win[1]}V${win[1] + win[3]}M${win[0] + (win[2] * 2) / 3} ${win[1]}V${win[1] + win[3]}M${win[0]} ${win[1] + win[3] * 0.45}H${win[0] + win[2]}`, 'none', { stroke: '#6b5440', strokeWidth: 5 }));
  s.add(rect(win[0] - 10, win[1] + win[3] + 4, win[2] + 20, 7, '#8a7258'));
  // whiteboard with a tactics sketch (shapes only)
  const wb = rm.face(130, 170, 980, 500, q);
  const [wx, wy, ww, wh] = wb;
  s.add(rect(wx - 5, wy - 5, ww + 10, wh + 10, '#9aa0a2', { rx: 3 }), rect(wx, wy, ww, wh, '#efeeea'), rect(wx - 8, wy + wh + 3, ww + 16, 6, '#8b9194'));
  s.add(pth(blob(R, wx + ww * 0.2, wy + wh * 0.3, 60, 22) + blob(R, wx + ww * 0.75, wy + wh * 0.72, 70, 18), '#c9c9c4', { opacity: 0.35 }));
  const px = wx + 24;
  const py = wy + 18;
  const pw = ww - 48;
  const ph = wh - 36;
  s.add(g([rect(px, py, pw, ph, 'none'), line(px + pw / 2, py, px + pw / 2, py + ph, '#3d6fb0', 1.6), circ(px + pw / 2, py + ph / 2, ph * 0.18, 'none'), rect(px, py + ph * 0.28, pw * 0.13, ph * 0.44, 'none'), rect(px + pw * 0.87, py + ph * 0.28, pw * 0.13, ph * 0.44, 'none')], { stroke: '#3d6fb0', strokeWidth: 1.6, opacity: 0.75 }));
  const home = [[0.12, 0.5], [0.26, 0.2], [0.26, 0.42], [0.26, 0.6], [0.26, 0.82], [0.42, 0.3], [0.42, 0.7], [0.5, 0.5], [0.62, 0.22], [0.64, 0.78], [0.7, 0.5]];
  const away = [[0.8, 0.35], [0.8, 0.65], [0.72, 0.3], [0.58, 0.55], [0.86, 0.5]];
  s.add(g(home.map(([u, v]) => circ(px + pw * u, py + ph * v, 8, 'none', { stroke: '#c0262f', strokeWidth: 2.4 }))));
  s.add(g(away.map(([u, v]) => poly([[px + pw * u, py + ph * v - 8], [px + pw * u + 8, py + ph * v + 6], [px + pw * u - 8, py + ph * v + 6]], 'none', { stroke: '#1e2a3a', strokeWidth: 2.2 }))));
  const arrow = (x1, y1, cx, cy, x2, y2, col, dash) => {
    const a = Math.atan2(y2 - cy, x2 - cx);
    const h1 = [x2 - Math.cos(a - 0.45) * 13, y2 - Math.sin(a - 0.45) * 13];
    const h2 = [x2 - Math.cos(a + 0.45) * 13, y2 - Math.sin(a + 0.45) * 13];
    return g([pth(d`M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}`, 'none', { stroke: col, strokeWidth: 2.6, strokeDasharray: dash ? '7 6' : undefined, strokeLinecap: 'round' }), pth(d`M${h1[0]} ${h1[1]}L${x2} ${y2}L${h2[0]} ${h2[1]}`, 'none', { stroke: col, strokeWidth: 2.6, strokeLinecap: 'round', strokeLinejoin: 'round' })]);
  };
  const H2 = (u, v) => [px + pw * u, py + ph * v];
  s.add(arrow(...H2(0.27, 0.2), ...H2(0.45, 0.05), ...H2(0.6, 0.18), '#c0262f'));
  s.add(arrow(...H2(0.43, 0.7), ...H2(0.55, 0.95), ...H2(0.62, 0.78), '#c0262f'));
  s.add(arrow(...H2(0.5, 0.5), ...H2(0.6, 0.4), ...H2(0.68, 0.5), '#1e2a3a', true));
  s.add(arrow(...H2(0.64, 0.75), ...H2(0.78, 0.7), ...H2(0.83, 0.56), '#1e2a3a', true));
  // notice board and a door on the left wall
  s.add(poly(rm.side(0, 120, 860, 0.94, 0.8), '#6b5242'), poly(rm.side(0, 150, 860, 0.92, 0.82), '#5a4436'));
  s.add(poly(rm.side(0, 260, 520, 0.76, 0.66), '#a27c58'));
  const notes = [];
  for (const [qa, qf, y0, y1, c] of [[0.75, 0.73, 290, 380, '#efe8d8'], [0.72, 0.7, 300, 360, '#e9d9b0'], [0.745, 0.725, 410, 490, '#dfe4e6'], [0.705, 0.685, 390, 480, '#efe8d8']]) notes.push(poly(rm.side(0, y0, y1, qa, qf), c));
  s.add(g(notes));
  // right wall windows letting in the sun
  const rw1 = rm.side(W, 180, 600, 0.95, 0.8);
  const rw2 = rm.side(W, 180, 600, 0.76, 0.66);
  s.add(poly(rw1, '#fbe6bd'), poly(rw2, '#fbe6bd'));
  s.add(pline([...rw1, rw1[0]], '#6b5440', 6), pline([...rw2, rw2[0]], '#6b5440', 5));
  // ceiling tubes (off)
  for (const [qa, qf] of [[0.85, 0.8], [0.7, 0.67]]) {
    s.add(poly(rm.flat(500, 900, 0, qa, qf), '#e3ded2'), poly(rm.flat(500, 900, 0, qa, rm.deeper(qa, 0.02)), '#a7a294'));
  }
  // teacher's desk
  const tq = 0.64;
  s.add(poly(rm.flat(1120, 1500, 660, tq, rm.deeper(tq, 0.12)), '#9a7a58'), rectOf(rm.face(1120, 660, 1500, 900, tq), '#7a5d42'));
  // chair rows (backs toward us)
  const chair = (fx, qq) => {
    const back = rm.face(fx - 80, 540, fx + 80, 690, qq);
    const seat = rm.face(fx - 88, 700, fx + 88, 722, qq);
    const foot = rm.P(0, H, qq)[1];
    const lw = 5 * qq;
    const slot = rm.face(fx - 40, 565, fx + 40, 585, qq);
    return g([
      rect(seat[0] + seat[2] * 0.08, seat[1], lw, foot - seat[1], '#2f343b'),
      rect(seat[0] + seat[2] * 0.92 - lw, seat[1], lw, foot - seat[1], '#2f343b'),
      rect(seat[0], seat[1], seat[2], seat[3], '#284f76', { rx: 3 }),
      rect(back[0] + back[2] * 0.42, back[1] + back[3] - 4, back[2] * 0.16, seat[1] - back[1] - back[3] + 6, '#2b5279'),
      rect(back[0], back[1], back[2], back[3], '#3a6a96', { rx: back[2] * 0.18 }),
      rect(back[0], back[1], back[2], back[3] * 0.16, '#5683ad', { rx: back[2] * 0.1 }),
      rect(slot[0], slot[1], slot[2], slot[3], '#284f76', { rx: slot[3] / 2 }),
    ]);
  };
  const rows = [
    [0.67, [200, 450, 700, 1000, 1250]],
    [0.75, [150, 420, 700, 1020, 1300]],
    [0.86, [90, 370, 1090, 1370]],
  ];
  for (const [qq, xs] of rows) s.add(g(xs.map((fx) => chair(fx, qq))));
  // afternoon sun shafts from the right windows
  const shaft = (fy0, fy1, qa, qf, dx) => poly([rm.P(W, fy0, qa), rm.P(W, fy0, qf), rm.P(W - dx, H, rm.deeper(qf, -0.05)), rm.P(W - dx, H, rm.deeper(qa, -0.15))], s.lin([[0, '#ffd590', 0.35], [1, '#ffd590', 0]], 1, 0, 0, 1));
  s.add(shaft(180, 600, 0.95, 0.8, 900), shaft(180, 600, 0.76, 0.66, 800));
  s.add(rect(0, 0, W, H, s.lin([[0, '#ffb35a', 0.1], [1, '#5a3a20', 0.18]])));
  s.add(calmBottom(s, 0.3, 620), vignette(s, 0.45));
};

// ---------------------------------------------------------------- nha-bo-me

BUILD['nha-bo-me'] = (s) => {
  const R = s.R;
  const rm = new Room([800, 400], 0.64);
  const q = rm.qb;
  // the street outside the window first
  const win = rm.face(1000, 170, 1460, 470, q);
  s.add(rect(win[0], win[1], win[2], win[3], s.lin([[0, '#34405f'], [0.55, '#8a6a78'], [1, '#d99a72']])));
  s.add(skyline(rng('nbm-street'), win[0] - 10, win[0] + win[2] + 10, win[1] + win[3], 70, 150, 40, 70, '#3b3440', { gx: 14, gy: 18, w: 7, h: 9, p: 0.35, color: '#ffc982', op: 0.9 }));
  s.add(pth(wire(win[0], win[1] + 40, win[0] + win[2], win[1] + 30, 10) + wire(win[0], win[1] + 52, win[0] + win[2], win[1] + 48, 8), 'none', { stroke: '#1d1a20', strokeWidth: 1.2 }));
  s.add(glow(s, win[0] + win[2] * 0.7, win[1] + win[3] * 0.6, 90, 60, '#ffb66a', 0.6));
  // shell
  const back = rm.face(0, 0, W, H, q);
  s.add(poly([rm.P(0, 0, 1), rm.P(W, 0, 1), rm.P(W, 0, q), rm.P(0, 0, q)], s.lin([[0, '#55524a'], [1, '#77735f']], 0, 0, 0, 144, true)));
  s.add(poly([rm.P(0, H, 1), rm.P(W, H, 1), rm.P(W, H, q), rm.P(0, H, q)], s.lin([[0, '#bfb39a'], [1, '#8f8572']], 0, back[1] + back[3], 0, 900, true)));
  s.add(floorTiles(rm, -1200, 2800, H, 1, q, 200, 0.1, '#7d7462', 0.5));
  s.add(poly(rm.side(0, 0, H, 1, q), s.lin([[0, '#7f8270'], [1, '#a7a78d']], 0, 0, 290, 0, true)));
  s.add(poly(rm.side(W, 0, H, 1, q), s.lin([[0, '#9a9c84'], [1, '#868a74']], 1310, 0, 1600, 0, true)));
  const wallC = '#b4b496';
  const [bx, by, bw, bh] = back;
  s.add(rect(bx, by, win[0] - bx, bh, wallC), rect(win[0] + win[2], by, bx + bw - win[0] - win[2], bh, wallC));
  s.add(rect(win[0], by, win[2], win[1] - by, wallC), rect(win[0], win[1] + win[3], win[2], by + bh - win[1] - win[3], wallC));
  s.add(rect(bx, by, bw, bh, s.lin([[0, '#000000', 0.12], [0.5, '#000000', 0], [1, '#000000', 0.1]], 0, 0, 1, 0)));
  // tiled skirting
  s.add(rectOf(rm.face(0, 790, W, H, q), '#a8a28c'), rectOf(rm.face(0, 790, W, 796, q), '#8a846f'));
  s.add(poly(rm.side(0, 790, H, 1, q), '#8e8a76'), poly(rm.side(W, 790, H, 1, q), '#97947f'));
  // window: open shutters and an iron grille
  s.add(rect(win[0] - 48, win[1] - 4, 44, win[3] + 8, '#5f7f7a'), rect(win[0] + win[2] + 4, win[1] - 4, 44, win[3] + 8, '#5f7f7a'));
  s.add(pth(d`M${win[0] - 40} ${win[1] + 10}h28v${win[3] - 20}h-28ZM${win[0] + win[2] + 12} ${win[1] + 10}h28v${win[3] - 20}h-28Z`, 'none', { stroke: '#4c6763', strokeWidth: 2 }));
  s.add(rect(win[0] - 4, win[1] - 4, win[2] + 8, win[3] + 8, 'none', { stroke: '#e7e2d0', strokeWidth: 6 }));
  s.add(grille(win[0], win[1], win[2], win[3], '#2b2b2a', 8, 2.6));
  // evening light falling in from the window
  s.add(poly([[win[0], win[1] + win[3]], [win[0] + win[2], win[1] + win[3]], [win[0] + win[2] + 120, H], [win[0] - 260, H]], s.lin([[0, '#ffb070', 0.16], [1, '#ffb070', 0]])));
  // ancestral shelf high on the wall
  const sh = rm.face(130, 150, 430, 300, q);
  const [sx, sy, sw, shh] = sh;
  s.add(glow(s, sx + sw / 2, sy + shh * 0.6, 220, 130, '#ff4a3a', 0.22));
  s.add(rect(sx + 4, sy, sw - 8, shh * 0.78, '#7e2620'), rect(sx + 12, sy + 6, sw - 24, shh * 0.68, '#93322a'));
  s.add(pth(d`M${sx + 4} ${sy}Q${sx + sw / 2} ${sy - 26} ${sx + sw - 4} ${sy}Z`, '#a8402e'), pth(d`M${sx + 20} ${sy - 2}Q${sx + sw / 2} ${sy - 18} ${sx + sw - 20} ${sy - 2}`, 'none', { stroke: '#c9a056', strokeWidth: 2 }));
  s.add(rect(sx - 10, sy + shh * 0.78, sw + 20, 10, '#5e1e18'), poly([[sx + 10, sy + shh * 0.78 + 10], [sx + 30, sy + shh * 0.78 + 10], [sx + 14, sy + shh + 16]], '#5e1e18'), poly([[sx + sw - 10, sy + shh * 0.78 + 10], [sx + sw - 30, sy + shh * 0.78 + 10], [sx + sw - 14, sy + shh + 16]], '#5e1e18'));
  const shelfY = sy + shh * 0.78;
  s.add(rect(sx + sw / 2 - 24, shelfY - 50, 48, 50, '#3a2a20'), rect(sx + sw / 2 - 18, shelfY - 44, 36, 38, '#8f877a'), rect(sx + sw / 2 - 10, shelfY - 36, 20, 24, '#6f675c'));
  s.add(pth(d`M${sx + sw / 2 - 52} ${shelfY}h30l-4 -16h-22Z`, '#b08a48'));
  let sticks = '';
  for (const k of [-44, -38, -32]) sticks += d`M${sx + sw / 2 + k} ${shelfY - 16}l${(k + 38) * 0.15} -26`;
  s.add(pth(sticks, 'none', { stroke: '#7a3a22', strokeWidth: 1.5 }));
  for (const lx of [sx + 26, sx + sw - 26]) s.add(rect(lx - 4, shelfY - 22, 8, 22, '#d9b25a'), circ(lx, shelfY - 26, 6, '#ff5a3c'), glow(s, lx, shelfY - 26, 26, 26, '#ff6a3c', 0.8));
  s.add(ell(sx + sw / 2 + 50, shelfY - 3, 22, 5, '#c9b9a0'), circ(sx + sw / 2 + 42, shelfY - 11, 8, '#e08a3a'), circ(sx + sw / 2 + 56, shelfY - 10, 7, '#d9a03a'), circ(sx + sw / 2 + 49, shelfY - 18, 7, '#e5953f'));
  // wall calendar
  const cal = rm.face(560, 190, 690, 450, q);
  s.add(wallCalendar(cal[0], cal[1], cal[2], cal[3], '#b8302a', '#efe9dc', ['#9fb7c4', '#6a8a6a', '#f2d9a0']));
  // fluorescent tube above the cabinet (on)
  const tl = rm.P(330, 110, q);
  s.add(tubeLight(s, tl[0], tl[1], 170, true));
  // wooden TV cabinet
  const cq = 0.66;
  const top = rm.flat(150, 780, 600, cq, rm.deeper(cq, 0.04));
  const cab = rm.face(150, 600, 780, 860, cq);
  s.add(poly(top, '#6b4430'), rectOf(cab, '#5a3726'), rect(cab[0], cab[1], cab[2], 6, '#7a5038'));
  const doors = [cab[0] + 12, cab[0] + cab[2] / 2 + 4];
  for (const dx of doors) s.add(rect(dx, cab[1] + 16, cab[2] / 2 - 16, cab[3] * 0.48, '#3a2a24'), rect(dx + 4, cab[1] + 20, cab[2] / 2 - 24, cab[3] * 0.48 - 8, '#4f4844', { opacity: 0.8 }), line(dx + 10, cab[1] + 24, dx + 26, cab[1] + cab[3] * 0.4, '#9a948a', 2, { opacity: 0.35 }));
  s.add(rect(cab[0] + 12, cab[1] + cab[3] * 0.62, cab[2] - 24, cab[3] * 0.3, '#4c2f21'), rect(cab[0] + cab[2] / 2 - 14, cab[1] + cab[3] * 0.74, 28, 5, '#c9a46a'));
  s.add(rect(cab[0] + 4, cab[1] + cab[3], 10, 14, '#3a2418'), rect(cab[0] + cab[2] - 14, cab[1] + cab[3], 10, 14, '#3a2418'));
  // old CRT TV with a lace doily
  const tvq = rm.deeper(cq, 0.015);
  const tv = rm.face(290, 330, 640, 600, tvq);
  const [tx, ty, tw, th] = tv;
  s.add(poly([[tx + 14, ty], [tx + tw - 14, ty], [tx + tw - 40, ty - 18], [tx + 40, ty - 18]], '#7d786d'));
  s.add(rect(tx, ty, tw, th, '#8f8a7e', { rx: 12 }), rect(tx + 10, ty + 10, tw * 0.7, th - 20, '#2b3337', { rx: 22 }));
  s.add(rect(tx + 16, ty + 16, tw * 0.7 - 12, th - 32, s.rad([[0, '#4b5a60'], [1, '#1f272b']], 0.35, 0.35, 0.7), { rx: 18 }));
  s.add(pth(d`M${tx + 30} ${ty + 30}q30 -8 60 0`, 'none', { stroke: '#a9b6ba', strokeWidth: 3, opacity: 0.35, strokeLinecap: 'round' }));
  s.add(circ(tx + tw * 0.86, ty + th * 0.25, 7, '#5a564e'), circ(tx + tw * 0.86, ty + th * 0.45, 7, '#5a564e'), rect(tx + tw * 0.8, ty + th * 0.62, tw * 0.12, th * 0.22, '#6d685e'));
  let lace = d`M${tx + 50} ${ty - 16}H${tx + tw - 50}L${tx + tw - 30} ${ty + 2}`;
  for (let x = tx + tw - 30; x > tx + 30; x -= 14) lace += d`Q${x - 7} ${ty + 12} ${x - 14} ${ty + 2}`;
  s.add(pth(lace + 'Z', '#ece8de', { opacity: 0.92 }));
  s.add(pth(d`M${tx + tw * 0.55} ${ty - 16}l-40 -70M${tx + tw * 0.58} ${ty - 16}l46 -64`, 'none', { stroke: '#4a4740', strokeWidth: 2 }), rect(tx + tw * 0.52, ty - 22, 30, 8, '#3a3833', { rx: 3 }));
  // vase with plastic flowers on the cabinet
  const vx = cab[0] + cab[2] - 50;
  s.add(rect(vx - 10, cab[1] - 42, 20, 42, '#c9d2d4', { rx: 6 }));
  for (const [fx, fy, c] of [[-12, -70, '#d06a6a'], [8, -76, '#e0c070'], [0, -60, '#e08a8a'], [16, -62, '#c06070']]) s.add(line(vx, cab[1] - 40, vx + fx, cab[1] + fy, '#5a7a4a', 1.5), circ(vx + fx, cab[1] + fy, 7, c));
  // wooden sofa (salon go) under the window
  const sq = 0.67;
  const sb = rm.face(930, 520, 1520, 720, sq);
  const seat = rm.flat(930, 1520, 720, rm.deeper(sq, -0.12), sq);
  const sf = rm.face(930, 720, 1520, 780, rm.deeper(sq, -0.12));
  s.add(rect(sb[0], sb[1] - 14, sb[2], sb[3] + 14, '#4e2a1c', { rx: 10 }));
  for (let i = 0; i < 3; i++) s.add(rect(sb[0] + 20 + (i * (sb[2] - 40)) / 3, sb[1] + 6, (sb[2] - 40) / 3 - 14, sb[3] * 0.6, '#64382a', { rx: 6 }), pth(d`M${sb[0] + 40 + (i * (sb[2] - 40)) / 3} ${sb[1] + sb[3] * 0.32}q${(sb[2] - 40) / 6 - 26} -24 ${(sb[2] - 40) / 3 - 54} 0`, 'none', { stroke: '#8a5a3e', strokeWidth: 2.5 }));
  s.add(poly(seat, '#7a4535'), rectOf(sf, '#4a2618'));
  const legs = [rm.P(940, 780, rm.deeper(sq, -0.12)), rm.P(1510, 780, rm.deeper(sq, -0.12))];
  for (const [lx, ly] of legs) s.add(rect(lx - 6, ly, 12, rm.P(0, H, rm.deeper(sq, -0.12))[1] - ly, '#3e2116'));
  for (const fx of [930, 1520]) {
    const a = rm.P(fx, 600, sq);
    const b = rm.P(fx, 640, rm.deeper(sq, -0.12));
    s.add(pth(d`M${a[0] - 8} ${a[1]}L${b[0] - 8} ${b[1]}L${b[0] + 8} ${b[1] + 12}L${b[0] + 8} ${rm.P(fx, 780, rm.deeper(sq, -0.12))[1]}L${b[0] - 8} ${rm.P(fx, 780, rm.deeper(sq, -0.12))[1]}L${a[0] - 8} ${a[1] + 120}Z`, '#5a2f1f'));
  }
  s.add(rect(sb[0] + 40, sb[1] + sb[3] * 0.72, 70, 44, '#9a5a4a', { rx: 10, transform: `rotate(-8 ${num(sb[0] + 75)} ${num(sb[1] + sb[3] * 0.8)})` }));
  // ceiling fan
  s.add(ceilingFan(800, 0, 70, 280, 34, '#3f3c36', 0.5));
  // curtained doorway on the left wall
  s.add(poly(rm.side(0, 140, H, 0.92, 0.76), '#3a3029'));
  const cur = rm.side(0, 150, 880, 0.91, 0.77);
  s.add(poly(cur, '#8f6e74'));
  let folds = '';
  for (let t = 0.15; t < 1; t += 0.17) {
    const a = [lerp(cur[0][0], cur[1][0], t), lerp(cur[0][1], cur[1][1], t)];
    const b = [lerp(cur[3][0], cur[2][0], t), lerp(cur[3][1], cur[2][1], t)];
    folds += d`M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;
  }
  s.add(pth(folds, 'none', { stroke: '#6e525a', strokeWidth: 5, opacity: 0.6 }));
  // warm evening tint
  s.add(rect(0, 0, W, H, s.lin([[0, '#ffb77a', 0.08], [1, '#2a1a20', 0.28]])));
  s.add(calmBottom(s, 0.3, 640), vignette(s, 0.5));
};

// ---------------------------------------------------------------- phong-dem

BUILD['phong-dem'] = (s) => {
  const R = s.R;
  const rm = new Room([820, 330], 0.6);
  const q = rm.qb;
  // night outside: the other dormitory block and the streetlight
  const win = rm.face(300, 220, 900, 600, q);
  s.add(rect(win[0], win[1], win[2], win[3], s.lin([[0, '#0c1430'], [1, '#22304f']])));
  s.add(stars(s, rng('pd-stars'), 18, win[0], win[1], win[0] + win[2], win[1] + win[3] * 0.3));
  s.add(rect(win[0] - 5, win[1] + win[3] * 0.35, win[2] * 0.75, win[3] * 0.7, '#141a2a'));
  s.add(windowGrid(rng('pd-block'), win[0] + 6, win[1] + win[3] * 0.4, 6, 4, 20, 16, 14, 18, '#ffc57a', '#1c2335', 0.28));
  s.add(pth(wire(win[0], win[1] + 50, win[0] + win[2], win[1] + 70, 12) + wire(win[0], win[1] + 60, win[0] + win[2], win[1] + 82, 10), 'none', { stroke: '#05070c', strokeWidth: 1.4 }));
  const lx = win[0] + win[2] * 0.82;
  const ly = win[1] + win[3] * 0.3;
  s.add(rect(lx + 10, ly, 6, win[3], '#0a0d14'), pth(d`M${lx + 13} ${ly}q-6 -10 -26 -6`, 'none', { stroke: '#0a0d14', strokeWidth: 4 }), rect(lx - 22, ly - 9, 18, 6, '#1a1a1a'));
  s.add(glow(s, lx - 13, ly - 2, 210, 170, '#ff9c45', 0.55), glow(s, lx - 13, ly - 2, 40, 26, '#ffe2a8', 1, 0.3));
  // shell
  const back = rm.face(0, 0, W, H, q);
  s.add(poly([rm.P(0, 0, 1), rm.P(W, 0, 1), rm.P(W, 0, q), rm.P(0, 0, q)], '#11151f'));
  s.add(poly([rm.P(0, H, 1), rm.P(W, H, 1), rm.P(W, H, q), rm.P(0, H, q)], s.lin([[0, '#232838'], [1, '#12151e']], 0, back[1] + back[3], 0, 900, true)));
  s.add(floorTiles(rm, -1200, 2800, H, 1, q, 220, 0.12, '#2e3446', 0.6));
  s.add(poly(rm.side(0, 0, H, 1, q), s.lin([[0, '#151a27'], [1, '#1f2638']], 0, 0, 330, 0, true)));
  s.add(poly(rm.side(W, 0, H, 1, q), s.lin([[0, '#1c2233'], [1, '#161b29']], 1290, 0, 1600, 0, true)));
  const wallC = '#222a3d';
  const [bx, by, bw, bh] = back;
  s.add(rect(bx, by, win[0] - bx, bh, wallC), rect(win[0] + win[2], by, bx + bw - win[0] - win[2], bh, wallC));
  s.add(rect(win[0], by, win[2], win[1] - by, wallC), rect(win[0], win[1] + win[3], win[2], by + bh - win[1] - win[3], wallC));
  s.add(pth(blob(R, bx + 120, by + 60, 70, 40) + blob(R, bx + bw - 140, by + bh - 120, 90, 50), '#2a3348', { opacity: 0.6 }));
  // window frame, grille and the warm light it throws
  s.add(rect(win[0] - 6, win[1] - 6, win[2] + 12, win[3] + 12, 'none', { stroke: '#3a4152', strokeWidth: 9 }), line(win[0] + win[2] / 2, win[1], win[0] + win[2] / 2, win[1] + win[3], '#3a4152', 6));
  s.add(grille(win[0], win[1], win[2], win[3], '#0b0e15', 9, 2.4));
  const patch = [rm.P(60, 728, 0.7), rm.P(420, 728, 0.7), rm.P(560, 728, 0.9), rm.P(140, 728, 0.92)];
  s.add(poly(patch, s.lin([[0, '#ff9c4a', 0.28], [1, '#ff9c4a', 0.06]])));
  let bars = '';
  for (let t = 0.1; t < 1; t += 0.11) bars += d`M${lerp(patch[0][0], patch[1][0], t)} ${lerp(patch[0][1], patch[1][1], t)}L${lerp(patch[3][0], patch[2][0], t)} ${lerp(patch[3][1], patch[2][1], t)}`;
  s.add(pth(bars, 'none', { stroke: '#11141c', strokeWidth: 6, opacity: 0.35 }));
  // calendar, curled
  const cal = rm.face(1020, 200, 1190, 460, q);
  s.add(wallCalendar(cal[0], cal[1], cal[2], cal[3], '#6a5a48', '#bdb3a0', ['#56677a', '#3f5246', '#a8977a']), poly([[cal[0] + cal[2] * 0.78, cal[1] + cal[3]], [cal[0] + cal[2] * 0.78, cal[1] + cal[3] * 0.9], [cal[0] + cal[2] * 0.66, cal[1] + cal[3]]], '#8a8172'));
  // towel on a nail
  const tw = rm.face(1280, 260, 1380, 520, q);
  s.add(rect(tw[0], tw[1], tw[2], tw[3], '#3d4a5e', { rx: 4 }), rect(tw[0], tw[1] + tw[3] * 0.75, tw[2], 6, '#4e5d74'));
  // the narrow iron bed along the left wall
  const bq0 = 0.62;
  const bq1 = 0.95;
  const head = rm.face(20, 560, 520, 740, bq0);
  let hb = '';
  for (let i = 0; i <= 8; i++) hb += d`M${head[0] + (head[2] * i) / 8} ${head[1]}V${head[1] + head[3] + 30}`;
  s.add(pth(hb + d`M${head[0]} ${head[1]}H${head[0] + head[2]}M${head[0]} ${head[1] + 26}H${head[0] + head[2]}`, 'none', { stroke: '#3b4253', strokeWidth: 3 }));
  const mat = rm.flat(20, 520, 730, bq1, bq0);
  s.add(poly(rm.side(520, 730, 790, bq1, bq0), '#2b3142'), poly(mat, '#4d5770'));
  s.add(poly(rm.side(520, 790, 806, bq1, bq0), '#3b4253'));
  const pil = rm.flat(80, 460, 712, 0.68, 0.635);
  s.add(pth(smooth([pil[0], pil[1], pil[2], pil[3]].map(([x, y], i) => [x + (i % 3 ? 4 : -4), y]), true, 0.6), '#a3adc2'));
  const fold = rm.flat(30, 510, 722, 0.94, 0.78);
  s.add(poly(fold, '#3d5a7e'), poly(rm.flat(30, 510, 722, 0.94, 0.9), '#4c6a90'));
  let stripes = '';
  for (let fx = 80; fx < 510; fx += 90) {
    const a = rm.P(fx, 722, 0.94);
    const b = rm.P(fx, 722, 0.78);
    stripes += d`M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;
  }
  s.add(pth(stripes, 'none', { stroke: '#6e88aa', strokeWidth: 3, opacity: 0.5 }));
  // mosquito net tied up above the bed
  const nt = rm.P(250, 0, 0.75);
  s.add(line(nt[0], nt[1], nt[0], nt[1] + 30, '#4a5266', 1.5));
  s.add(pth(d`M${nt[0] - 4} ${nt[1] + 30}C${nt[0] - 34} ${nt[1] + 70} ${nt[0] - 26} ${nt[1] + 130} ${nt[0] - 40} ${nt[1] + 190}L${nt[0] + 30} ${nt[1] + 190}C${nt[0] + 22} ${nt[1] + 130} ${nt[0] + 30} ${nt[1] + 70} ${nt[0] + 4} ${nt[1] + 30}Z`, '#6e7a94', { opacity: 0.55 }));
  s.add(pth(d`M${nt[0] - 24} ${nt[1] + 100}h44M${nt[0] - 10} ${nt[1] + 60}v120M${nt[0] + 8} ${nt[1] + 60}v120`, 'none', { stroke: '#4a5470', strokeWidth: 1.4, opacity: 0.7 }));
  // desk with the glowing laptop
  const dq = 0.67;
  const deskTop = rm.flat(980, 1460, 650, dq, rm.deeper(dq, 0.1));
  const deskF = rm.face(980, 650, 1460, 690, dq);
  const sc = rm.face(1090, 470, 1300, 640, rm.deeper(dq, 0.05));
  s.add(glow(s, sc[0] + sc[2] / 2, sc[1] + sc[3] / 2, 360, 260, '#8fb8f0', 0.28));
  s.add(poly(deskTop, '#5d5040'), rectOf(deskF, '#3d3328'));
  for (const fx of [995, 1445]) {
    const a = rm.P(fx, 690, dq);
    s.add(rect(a[0] - 5, a[1], 10, rm.P(fx, H, dq)[1] - a[1], '#2b241d'));
  }
  s.add(poly([rm.P(1080, 650, rm.deeper(dq, 0.02)), rm.P(1310, 650, rm.deeper(dq, 0.02)), rm.P(1300, 640, rm.deeper(dq, 0.05)), rm.P(1090, 640, rm.deeper(dq, 0.05))], '#3c4150'));
  s.add(rectOf(sc, '#1a1d24', { rx: 3 }), rect(sc[0] + 4, sc[1] + 4, sc[2] - 8, sc[3] - 8, s.lin([[0, '#d9e8ff'], [1, '#93b6e6']])));
  s.add(pth(d`M${sc[0] + sc[2] * 0.62} ${sc[1] + 4}l-10 22 8 10 -14 26`, 'none', { stroke: '#4a5a78', strokeWidth: 1.2, opacity: 0.8 }));
  s.add(rect(deskTop[3][0] + 20, deskTop[3][1] - 8, 60, 10, '#cfc6b2'), rect(deskTop[3][0] + 24, deskTop[3][1] - 14, 52, 6, '#e3dccb'));
  s.add(rect(deskTop[2][0] - 40, deskTop[2][1] - 24, 18, 22, '#8a3a34', { rx: 3 }));
  // plastic stool at the desk
  const st = rm.P(1200, H, 0.78);
  s.add(stool(st[0], st[1], 120, '#6a2a32'));
  // standing fan
  const fq = 0.76;
  const fh = rm.P(1520, 470, fq);
  s.add(standingFan(fh[0], fh[1], 78, rm.P(1520, H, fq)[1], '#556479', '#8fa1b8'));
  // cool screen light over the room, deep blue shadow
  s.add(rect(0, 0, W, H, s.lin([[0, '#0a0f1e', 0.35], [0.5, '#0a0f1e', 0.05], [1, '#05070d', 0.4]])));
  s.add(calmBottom(s, 0.3, 620), vignette(s, 0.6));
};

// ---------------------------------------------------------------- van-phong-clb

/** Small trophy cup standing on y. */
function trophy(x, y, h, fill, dust) {
  const w = h * 0.55;
  return g([
    rect(x - w * 0.5, y - h * 0.16, w, h * 0.16, darken(fill, 0.35)),
    rect(x - w * 0.12, y - h * 0.42, w * 0.24, h * 0.27, darken(fill, 0.1)),
    pth(d`M${x - w * 0.5} ${y - h}H${x + w * 0.5}L${x + w * 0.3} ${y - h * 0.48}Q${x} ${y - h * 0.38} ${x - w * 0.3} ${y - h * 0.48}Z`, fill),
    pth(d`M${x - w * 0.46} ${y - h * 0.92}q${-w * 0.35} ${h * 0.05} ${-w * 0.05} ${h * 0.32}M${x + w * 0.46} ${y - h * 0.92}q${w * 0.35} ${h * 0.05} ${w * 0.05} ${h * 0.32}`, 'none', { stroke: fill, strokeWidth: 2 }),
    rect(x - w * 0.5, y - h, w, h * 0.06, dust, { opacity: 0.8 }),
  ]);
}

BUILD['van-phong-clb'] = (s) => {
  const R = s.R;
  const rm = new Room([800, 300], 0.5);
  const q = rm.qb;
  const back = roomShell(s, rm, {
    ceil: '#4a3c34',
    floor: s.lin([[0, '#6a665c'], [1, '#4b4841']], 0, 600, 0, 900, true),
    left: s.lin([[0, '#5e7672'], [1, '#7a928d']], 0, 0, 400, 0, true),
    right: s.lin([[0, '#80978f'], [1, '#6c827c']], 1200, 0, 1600, 0, true),
    back: '#86a09a',
  });
  // corrugated tin underside and timber purlins
  let corr = '';
  for (let fx = -400; fx <= 2000; fx += 40) {
    const a = rm.P(fx, 0, 1);
    const b = rm.P(fx, 0, q);
    corr += d`M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;
  }
  s.add(pth(corr, 'none', { stroke: '#2f2622', strokeWidth: 2, opacity: 0.55 }));
  const purl = [];
  for (const z of [1.08, 1.4, 1.75]) purl.push(poly(rm.flat(-200, 1800, 0, 1 / z, 1 / (z + 0.05)), '#3a2a20'), poly([rm.P(-200, 0, 1 / (z + 0.05)), rm.P(1800, 0, 1 / (z + 0.05)), rm.P(1800, 40, 1 / (z + 0.05)), rm.P(-200, 40, 1 / (z + 0.05))], '#2a1e17'));
  s.add(g(purl));
  s.add(pth(blob(R, 620, 60, 120, 14) + blob(R, 1050, 105, 80, 10), '#6a4430', { opacity: 0.3 }));
  // pinholes of daylight in the tin
  s.add(g([[540, 40], [980, 70], [1180, 30], [700, 110]].map(([x, y]) => circ(x, y, 1.8, '#e9eef0', { opacity: 0.9 }))));
  // peeling paint and a water stain under the leak
  const [bx, by, bw, bh] = back;
  s.add(peel(R, bx + 70, by + 50, 26, 15, '#86a09a', '#a2ae9f', '#8a5a48'), peel(R, bx + bw - 40, by + 300, 16, 22, '#86a09a', '#9eab9c'), peel(R, bx + 200, by + bh - 50, 30, 10, '#86a09a', '#9ba796'));
  s.add(pth(d`M${bx + 310} ${by}C${bx + 290} ${by + 60} ${bx + 350} ${by + 110} ${bx + 320} ${by + 170}C${bx + 340} ${by + 200} ${bx + 372} ${by + 180} ${bx + 368} ${by + 130}C${bx + 390} ${by + 80} ${bx + 360} ${by + 40} ${bx + 400} ${by}Z`, '#6a8580', { opacity: 0.35 }));
  // shelf of dusty trophies
  const shelf = rm.face(120, 330, 640, 345, q);
  s.add(rect(shelf[0], shelf[1], shelf[2], 6, '#6b5040'), rect(shelf[0] + 8, shelf[1] + 6, 4, 10, '#4a3628'), rect(shelf[0] + shelf[2] - 12, shelf[1] + 6, 4, 10, '#4a3628'));
  const ty = shelf[1];
  s.add(trophy(shelf[0] + 24, ty, 34, '#a8915a', '#cfc6a8'), trophy(shelf[0] + 62, ty, 46, '#9c8a5e', '#cfc6a8'), trophy(shelf[0] + 104, ty, 30, '#a0947a', '#d4cfbe'), trophy(shelf[0] + 140, ty, 40, '#a8915a', '#cfc6a8'));
  s.add(rect(shelf[0] + 166, ty - 26, 34, 26, '#5d4a3a'), rect(shelf[0] + 170, ty - 22, 26, 18, '#8a8270'));
  s.add(circ(shelf[0] + shelf[2] - 24, ty - 15, 15, '#d8d2c4'), pth(d`M${shelf[0] + shelf[2] - 30} ${ty - 20}l6 -4 6 4 -2 6h-8z`, '#4a4740'));
  s.add(pth(d`M${shelf[0] + 40} ${ty + 16}h70l-35 38Z`, '#a3242e'), rect(shelf[0] + 40, ty + 14, 70, 3, '#6b5040'));
  // the faded team photo
  const ph = rm.face(760, 230, 1120, 470, q);
  const [px, py, pw, phh] = ph;
  s.add(rect(px - 7, py - 7, pw + 14, phh + 14, '#4a3628'), rect(px, py, pw, phh, '#e3dccb'), rect(px + 8, py + 8, pw - 16, phh - 16, s.lin([[0, '#bfae90'], [1, '#a69273']])));
  const team = [];
  for (let i = 0; i < 7; i++) team.push(figure(px + 20 + i * ((pw - 40) / 6), py + phh * 0.62, 30, '#8f5a50'));
  for (let i = 0; i < 6; i++) team.push(figure(px + 30 + i * ((pw - 60) / 5), py + phh - 12, 26, '#e4d9c4'));
  s.add(g(team, { opacity: 0.75 }), poly([[px + pw * 0.55, py + 8], [px + pw * 0.75, py + 8], [px + pw * 0.4, py + phh - 8], [px + pw * 0.2, py + phh - 8]], '#ffffff', { opacity: 0.12 }));
  // wall tube light
  const tl = rm.P(860, 120, q);
  s.add(tubeLight(s, tl[0], tl[1], 150, true));
  // louvred window on the left wall, grey rain light
  const lw = rm.side(0, 220, 560, 0.86, 0.68);
  s.add(poly(lw, '#b7c4c8'));
  let louv = '';
  for (let t = 0.08; t < 1; t += 0.1) {
    const a = [lerp(lw[0][0], lw[3][0], t), lerp(lw[0][1], lw[3][1], t)];
    const b = [lerp(lw[1][0], lw[2][0], t), lerp(lw[1][1], lw[2][1], t)];
    louv += d`M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;
  }
  s.add(pth(louv, 'none', { stroke: '#5a5048', strokeWidth: 6 }), pline([...lw, lw[0]], '#4a3e36', 7));
  s.add(poly([lw[0], lw[1], lw[2], lw[3], [lw[3][0] + 380, H], [lw[0][0] + 160, H]], s.lin([[0, '#c9d6dc', 0.18], [1, '#c9d6dc', 0]], 0, 0, 1, 1)));
  // plastic table with the ledger, thermos and cups
  const tq = 0.6;
  const tTop = rm.flat(900, 1420, 640, rm.deeper(tq, -0.12), tq);
  const chairsBack = [[1000, 0.56], [1300, 0.56]];
  for (const [fx, qq] of chairsBack) {
    const p = rm.P(fx, H, qq);
    s.add(plasticChair(p[0], p[1], 285 * qq, '#a8323a'));
  }
  for (const [fx, qq] of [[930, tq], [1390, tq], [930, rm.deeper(tq, -0.11)], [1390, rm.deeper(tq, -0.11)]]) {
    const a = rm.P(fx, 650, qq);
    s.add(rect(a[0] - 4, a[1], 8, rm.P(fx, H, qq)[1] - a[1], '#8f9da3'));
  }
  s.add(poly(tTop, '#c6d0d2'), poly([tTop[0], tTop[1], [tTop[1][0], tTop[1][1] + 10], [tTop[0][0], tTop[0][1] + 10]], '#9aa8ad'));
  const T = (u, v) => [lerp(lerp(tTop[0][0], tTop[1][0], u), lerp(tTop[3][0], tTop[2][0], u), v), lerp(lerp(tTop[0][1], tTop[1][1], u), lerp(tTop[3][1], tTop[2][1], u), v)];
  const led = T(0.3, 0.5);
  s.add(poly([[led[0] - 50, led[1] + 10], [led[0] + 30, led[1] + 10], [led[0] + 40, led[1] - 12], [led[0] - 36, led[1] - 12]], '#2f4a3a'), poly([[led[0] - 50, led[1] + 10], [led[0] + 30, led[1] + 10], [led[0] + 30, led[1] + 14], [led[0] - 50, led[1] + 14]], '#e3dccb'));
  const pap = T(0.62, 0.4);
  s.add(poly([[pap[0] - 34, pap[1] + 8], [pap[0] + 30, pap[1] + 12], [pap[0] + 36, pap[1] - 8], [pap[0] - 26, pap[1] - 12]], '#efece4'), poly([[pap[0] - 28, pap[1] + 4], [pap[0] + 26, pap[1] + 8], [pap[0] + 30, pap[1] - 10], [pap[0] - 22, pap[1] - 14]], '#e2ded4'));
  const th = T(0.85, 0.65);
  s.add(rect(th[0] - 13, th[1] - 74, 26, 74, '#b83a3a', { rx: 6 }), rect(th[0] - 13, th[1] - 54, 26, 28, '#e3d8b8'), circ(th[0] - 2, th[1] - 40, 6, '#c96a6a'), rect(th[0] - 9, th[1] - 82, 18, 9, '#5a2a2a', { rx: 3 }));
  for (const [u, v] of [[0.12, 0.3], [0.5, 0.75], [0.7, 0.85]]) {
    const c = T(u, v);
    s.add(rect(c[0] - 8, c[1] - 14, 16, 14, '#e8e4da', { rx: 3 }), ell(c[0], c[1] - 14, 8, 2.5, '#9a7a4a'));
  }
  const sideChair = rm.P(1520, H, 0.7);
  s.add(plasticChair(sideChair[0], sideChair[1], 285 * 0.7, '#a8323a'));
  // the leak: drip line, drops, the bucket and its puddle
  const leak = rm.P(700, 0, 0.56);
  const bk = rm.P(700, H, 0.56);
  const bh2 = 70;
  s.add(pth(blob(R, bk[0], bk[1] + 2, 110, 16), '#3a3c3c', { opacity: 0.45 }), pth(blob(R, bk[0] + 60, bk[1] + 6, 50, 7), '#7c8a8e', { opacity: 0.4 }));
  s.add(pth(d`M${bk[0] - 40} ${bk[1] - bh2}L${bk[0] - 32} ${bk[1]}H${bk[0] + 32}L${bk[0] + 40} ${bk[1] - bh2}Z`, '#3f6fa0'), rect(bk[0] - 42, bk[1] - bh2 - 6, 84, 8, '#4f80b2', { rx: 3 }));
  s.add(ell(bk[0], bk[1] - bh2 - 2, 38, 7, '#2b3e4e'), ell(bk[0], bk[1] - bh2 - 1, 30, 5, '#5d7a8a'), ell(bk[0], bk[1] - bh2 - 1, 16, 3, 'none', { stroke: '#a9c0cc', strokeWidth: 1.2 }));
  s.add(pth(d`M${bk[0] - 40} ${bk[1] - bh2 + 6}Q${bk[0]} ${bk[1] - bh2 - 36} ${bk[0] + 40} ${bk[1] - bh2 + 6}`, 'none', { stroke: '#2a4a6a', strokeWidth: 2 }));
  s.add(line(leak[0], leak[1] + 6, bk[0], bk[1] - bh2 - 6, '#b9cbd4', 1.2, { opacity: 0.35, strokeDasharray: '10 18' }));
  for (const t of [0.18, 0.47, 0.76]) {
    const y = lerp(leak[1] + 8, bk[1] - bh2 - 8, t);
    s.add(pth(d`M${leak[0]} ${y - 9}Q${leak[0] + 5} ${y} ${leak[0]} ${y + 3}Q${leak[0] - 5} ${y} ${leak[0]} ${y - 9}Z`, '#c9dbe4', { opacity: 0.9 }));
  }
  s.add(pth(d`M${leak[0] - 6} ${leak[1]}q6 12 12 0`, '#5a4a40'), circ(leak[0], leak[1] + 4, 3, '#c9dbe4'));
  s.add(pth(d`M${bk[0] - 10} ${bk[1] - bh2 - 2}l-6 -10M${bk[0] + 10} ${bk[1] - bh2 - 2}l6 -10M${bk[0]} ${bk[1] - bh2 - 3}v-12`, 'none', { stroke: '#c9dbe4', strokeWidth: 1.6, strokeLinecap: 'round' }));
  // grey rainy light overall
  s.add(rect(0, 0, W, H, s.lin([[0, '#2a3238', 0.3], [0.5, '#2a3238', 0.05], [1, '#14181a', 0.35]])));
  s.add(calmBottom(s, 0.3, 640), vignette(s, 0.55));
};

// ---------------------------------------------------------------- phong-thay-do

/** A shirt hanging on a nail. */
function jersey(x, y, w, fill, trim) {
  const h = w * 1.05;
  return g([
    circ(x, y - 6, 2.5, '#2a2622'),
    line(x, y - 6, x, y + 2, '#2a2622', 1),
    pth(
      d`M${x - w * 0.18} ${y}L${x - w * 0.5} ${y + h * 0.12}L${x - w * 0.42} ${y + h * 0.36}L${x - w * 0.3} ${y + h * 0.32}L${x - w * 0.32} ${y + h}H${x + w * 0.32}L${x + w * 0.3} ${y + h * 0.32}L${x + w * 0.42} ${y + h * 0.36}L${x + w * 0.5} ${y + h * 0.12}L${x + w * 0.18} ${y}Q${x} ${y + h * 0.16} ${x - w * 0.18} ${y}Z`,
      fill,
    ),
    pth(d`M${x - w * 0.18} ${y}Q${x} ${y + h * 0.16} ${x + w * 0.18} ${y}L${x + w * 0.13} ${y}Q${x} ${y + h * 0.1} ${x - w * 0.13} ${y}Z`, trim),
    pth(d`M${x - w * 0.47} ${y + h * 0.22}L${x - w * 0.42} ${y + h * 0.36}M${x + w * 0.47} ${y + h * 0.22}L${x + w * 0.42} ${y + h * 0.36}`, 'none', { stroke: trim, strokeWidth: 2 }),
    pth(d`M${x - w * 0.05} ${y + h * 0.3}L${x - w * 0.1} ${y + h}H${x + w * 0.04}Z`, darken(fill, 0.25), { opacity: 0.45 }),
  ]);
}

BUILD['phong-thay-do'] = (s) => {
  const R = s.R;
  const rm = new Room([800, 320], 0.55);
  const q = rm.qb;
  const back = roomShell(s, rm, {
    ceil: '#707464',
    floor: s.lin([[0, '#5f625c'], [1, '#3e403c']], 0, 630, 0, 900, true),
    left: s.lin([[0, '#6e7a66'], [1, '#8b9681']], 0, 0, 360, 0, true),
    right: s.lin([[0, '#8f9a84'], [1, '#79846f']], 1240, 0, 1600, 0, true),
    back: '#97a28b',
  });
  const [bx, by, bw, bh] = back;
  // tiled lower half, grimy
  const tile = 560;
  s.add(rectOf(rm.face(0, tile, W, H, q), '#c2c0b2'), poly(rm.side(0, tile, H, 1, q), '#a9a898'), poly(rm.side(W, tile, H, 1, q), '#b3b2a3'));
  let tg = '';
  const tb = rm.face(0, tile, W, H, q);
  for (let x = tb[0]; x <= tb[0] + tb[2]; x += 22) tg += d`M${x} ${tb[1]}V${tb[1] + tb[3]}`;
  for (let y = tb[1]; y <= tb[1] + tb[3]; y += 22) tg += d`M${tb[0]} ${y}H${tb[0] + tb[2]}`;
  s.add(pth(tg, 'none', { stroke: '#8f8e80', strokeWidth: 1, opacity: 0.6 }), rect(tb[0], tb[1], tb[2], tb[3], s.lin([[0, '#6a5a40', 0], [1, '#6a5a40', 0.3]])));
  s.add(rectOf(rm.face(0, tile - 10, W, tile, q), '#6f7a64'));
  // peeling paint
  s.add(peel(R, bx + 70, by + 36, 36, 20, '#97a28b', '#cfcab6', '#9a6a52'), peel(R, bx + bw - 50, by + 150, 26, 36, '#97a28b', '#cfcab6', '#9a6a52'), peel(R, bx + 600, by + 26, 40, 14, '#97a28b', '#cfcab6'));
  s.add(pth(blob(R, 150, 380, 60, 120) + blob(R, 1460, 260, 50, 90), '#c9c6b2', { opacity: 0.35 }));
  // small tactics board
  const tb2 = rm.face(70, 150, 420, 340, q);
  s.add(rect(tb2[0] - 5, tb2[1] - 5, tb2[2] + 10, tb2[3] + 10, '#5a4636'), rect(tb2[0], tb2[1], tb2[2], tb2[3], '#2f5a3e'));
  s.add(g([rect(tb2[0] + 10, tb2[1] + 8, tb2[2] - 20, tb2[3] - 16, 'none'), line(tb2[0] + tb2[2] / 2, tb2[1] + 8, tb2[0] + tb2[2] / 2, tb2[1] + tb2[3] - 8, '#e4e8e0', 1.2), circ(tb2[0] + tb2[2] / 2, tb2[1] + tb2[3] / 2, 12, 'none')], { stroke: '#e4e8e0', strokeWidth: 1.2, opacity: 0.7 }));
  for (const [u, v, c] of [[0.2, 0.3, '#d23a3a'], [0.2, 0.7, '#d23a3a'], [0.35, 0.5, '#d23a3a'], [0.45, 0.25, '#d23a3a'], [0.45, 0.75, '#d23a3a'], [0.7, 0.4, '#eeeeea'], [0.62, 0.62, '#eeeeea'], [0.8, 0.55, '#eeeeea']]) s.add(circ(tb2[0] + tb2[2] * u, tb2[1] + tb2[3] * v, 5, c));
  // the strip light
  const sl = rm.P(900, 70, q);
  s.add(tubeLight(s, sl[0], sl[1], 190, true, '#8d8c82'));
  // muddy team photo pinned under the fan
  const mp = rm.face(720, 190, 880, 300, q);
  s.add(rect(mp[0], mp[1], mp[2], mp[3], '#d9d2bf', { transform: `rotate(-3 ${num(mp[0] + mp[2] / 2)} ${num(mp[1])})` }));
  const ppl = [];
  for (let i = 0; i < 6; i++) ppl.push(figure(mp[0] + 10 + i * ((mp[2] - 20) / 5), mp[1] + mp[3] * 0.72, 18, '#a3343a'));
  s.add(g([rect(mp[0] + 5, mp[1] + 5, mp[2] - 10, mp[3] - 10, '#8f9a7a'), ...ppl, pth(blob(R, mp[0] + mp[2] * 0.7, mp[1] + mp[3] * 0.6, 22, 12) + blob(R, mp[0] + 16, mp[1] + mp[3] * 0.3, 10, 14), '#6a4a2e', { opacity: 0.8 })], { transform: `rotate(-3 ${num(mp[0] + mp[2] / 2)} ${num(mp[1])})` }));
  s.add(circ(mp[0] + mp[2] / 2, mp[1] + 4, 4, '#c0262f'));
  // red jerseys on nails, one nail empty
  const jy = rm.P(0, 345, q)[1];
  const jx = [];
  for (let fx = 230; fx <= 1400; fx += 165) jx.push(rm.P(fx, 0, q)[0]);
  jx.forEach((x, i) => {
    if (i === 4) s.add(circ(x, jy - 6, 2.5, '#2a2622'));
    else s.add(jersey(x, jy, 76, i === 2 ? '#9e2630' : '#b3262f', '#e6e2d8'));
  });
  // bench along the back wall
  const bench = (q0, fx0, fx1, fySeat) => {
    const qf = rm.deeper(q0, 0.06);
    const top = rm.flat(fx0, fx1, fySeat, q0, qf);
    const front = rm.face(fx0, fySeat, fx1, fySeat + 26, q0);
    const out = [];
    for (const fx of [fx0 + 40, fx1 - 40]) {
      const a = rm.P(fx, fySeat + 26, q0);
      out.push(rect(a[0] - 5, a[1], 10, rm.P(fx, H, q0)[1] - a[1], '#4a3426'));
    }
    out.push(poly(top, '#9a7452'), rectOf(front, '#6e5038'));
    return g(out);
  };
  s.add(bench(rm.deeper(q, -0.05), 120, 1480, 730));
  // boots and a towel on the back bench
  const bt = rm.P(380, 730, rm.deeper(q, -0.03));
  s.add(rect(bt[0] - 50, bt[1] - 10, 70, 12, '#e8e4dc', { rx: 3 }));
  const boot = (x, y, c) => pth(d`M${x} ${y}h30l4 -8 -8 -14h-12l-2 10h-12Z`, c);
  const bb = rm.P(1100, H, 0.66);
  s.add(boot(bb[0], bb[1], '#2a2826'), boot(bb[0] + 40, bb[1] + 4, '#33302d'), pth(blob(R, bb[0] + 30, bb[1] + 2, 50, 6), '#5a4a32', { opacity: 0.45 }));
  // drain and wet concrete
  const dr = rm.P(800, H, 0.72);
  s.add(pth(blob(R, dr[0] - 40, dr[1], 120, 14), '#2e302c', { opacity: 0.35 }), ell(dr[0], dr[1], 16, 5, '#2a2b28'));
  // centre bench (calm, low)
  s.add(bench(0.78, 180, 1420, 760));
  // creaky ceiling fan
  s.add(ceilingFan(800, 0, 86, 300, 34, '#2c2d29', 0.2));
  s.add(pth(d`M560 110q-30 10 -40 30M1050 76q30 6 40 26`, 'none', { stroke: '#6a6a60', strokeWidth: 1.5, opacity: 0.6 }));
  // high louvre window on the right wall with a warm shaft
  const hw = rm.side(W, 120, 300, 0.9, 0.75);
  s.add(poly(hw, '#f1d9a8'));
  s.add(poly([hw[0], hw[1], hw[2], hw[3], [hw[3][0] - 600, H], [hw[0][0] - 520, H]], s.lin([[0, '#ffd08a', 0.22], [1, '#ffd08a', 0]], 1, 0, 0, 1)));
  // door on the left wall
  s.add(poly(rm.side(0, 160, H, 0.96, 0.8), '#5b4a3a'), poly(rm.side(0, 200, 470, 0.93, 0.83), '#b9c2b4', { opacity: 0.6 }));
  s.add(rect(0, 0, W, H, s.lin([[0, '#203028', 0.25], [0.5, '#203028', 0.05], [1, '#101410', 0.35]])));
  s.add(calmBottom(s, 0.3, 640), vignette(s, 0.55));
};

// ---------------------------------------------------------------- tap-hoa

BUILD['tap-hoa'] = (s) => {
  const R = s.R;
  sky(s, [[0, '#0a0f1c'], [1, '#151b2a']]);
  // facade
  s.add(rect(0, 0, W, 660, s.lin([[0, '#1b2130'], [1, '#232a3a']])));
  s.add(pth(blob(R, 160, 420, 120, 160) + blob(R, 1450, 300, 90, 200), '#151a26', { opacity: 0.7 }));
  // left neighbour: shutter fully down
  s.add(rect(30, 140, 260, 500, '#2a303c'), ribs(30, 140, 260, 500, 11, '#1a1f2a', 2, 1, false), rect(30, 620, 260, 20, '#363c48'), rect(150, 618, 14, 16, '#7a6a4a'));
  // right: meter boxes and wire bundle
  s.add(rect(1350, 210, 54, 70, '#3a404c'), rect(1414, 222, 46, 58, '#3a404c'), rect(1358, 222, 38, 22, '#1d2230'));
  s.add(pth(d`M1377 210C1380 150 1420 120 1460 0M1437 222C1440 160 1470 100 1500 0M1377 210C1360 120 1330 70 1300 0`, 'none', { stroke: '#0c0f16', strokeWidth: 3 }));
  // balcony slab and railing above
  s.add(rect(0, 40, W, 34, '#2b3242'), rect(0, 74, W, 8, '#151a24'));
  let rail = '';
  for (let x = 10; x < W; x += 28) rail += d`M${x} 0V40`;
  s.add(pth(rail, 'none', { stroke: '#0f131c', strokeWidth: 4 }), rect(0, 0, W, 6, '#0f131c'));
  s.add(g([[220, 40, 46], [1200, 40, 40]].map(([x, y, r]) => g([rect(x - 16, y - 18, 32, 18, '#4a2f28'), pth(d`M${x - r / 2} ${y - 18}Q${x - r} ${y - 60} ${x} ${y - 50}Q${x + r} ${y - 66} ${x + r / 2} ${y - 18}Z`, '#1d2a22')]))));
  // blank sign board over the shop
  s.add(rect(360, 92, 880, 46, '#5a1a22'), rect(360, 108, 880, 8, '#8a2a30', { opacity: 0.7 }), rect(360, 92, 880, 3, '#7a2a30'));
  // the opening: interior lit by one bulb
  const ox0 = 340;
  const ox1 = 1260;
  const oy0 = 150;
  const floorY = 640;
  s.add(rect(ox0, oy0, ox1 - ox0, floorY - oy0, s.lin([[0, '#6a4a2e'], [0.6, '#a8783f'], [1, '#7a5634']])));
  // shelves and goods
  const shelves = [400, 470, 540];
  for (const y of shelves) s.add(rect(ox0 + 20, y, ox1 - ox0 - 40, 8, '#5a3e26'), rect(ox0 + 20, y + 8, ox1 - ox0 - 40, 4, '#3a2818', { opacity: 0.6 }));
  const goods = [];
  // top shelf: cartons of noodles
  for (let x = ox0 + 30; x < ox1 - 60; x += 64) goods.push(rect(x, 362, 56, 38, R.pick(['#b8742e', '#a8562e', '#c99a4a'])), rect(x, 370, 56, 6, '#e8d8b0', { opacity: 0.5 }));
  // fish sauce bottles and oil
  for (let x = ox0 + 34; x < ox1 - 40; x += 22) {
    const oil = R.chance(0.25);
    const c = oil ? '#c9a23a' : '#7a3a1a';
    goods.push(rect(x, 428, 15, 42, c, { rx: 3 }), rect(x + 4, 418, 7, 12, c), rect(x + 3, 413, 9, 6, oil ? '#2f6a3a' : '#b0262f'), rect(x, 444, 15, 12, '#e3dcc8', { opacity: 0.8 }));
  }
  // sacks of MSG
  for (let x = ox0 + 30; x < ox1 - 70; x += 58) {
    goods.push(rect(x, 492, 52, 48, '#e8e5dc', { rx: 8 }), rect(x, 508, 52, 12, '#3f6fb0'), rect(x + 14, 492, 24, 6, '#d0ccc2'));
  }
  s.add(g(goods));
  // hanging snack strips
  const strips = [];
  for (const x of [ox0 + 60, ox0 + 110, ox1 - 120, ox1 - 70]) {
    for (let i = 0; i < 6; i++) strips.push(rect(x - 9, 338 + i * 18, 18, 15, R.pick(['#d8b23a', '#c0423a', '#3a8a6a', '#e0e0d8']), { rx: 2 }));
    strips.push(line(x, 332, x, 338, '#2a2018', 1));
  }
  s.add(g(strips));
  // big rice sacks on the floor at the back
  for (const [x, w] of [[ox0 + 30, 90], [ox0 + 130, 80], [ox1 - 120, 90]]) s.add(pth(d`M${x} ${floorY - 10}Q${x - 6} ${floorY - 70} ${x + 10} ${floorY - 82}H${x + w - 10}Q${x + w + 6} ${floorY - 70} ${x + w} ${floorY - 10}Z`, '#d9d2c0'), rect(x + 10, floorY - 60, w - 20, 10, '#3a8a5a', { opacity: 0.6 }));
  // the bare bulb
  const bulbX = 760;
  const bulbY = 352;
  s.add(glow(s, bulbX, bulbY, 460, 330, '#ffc06a', 0.45));
  s.add(line(bulbX, oy0, bulbX, bulbY - 10, '#1a120a', 1.5), rect(bulbX - 4, bulbY - 12, 8, 6, '#3a3028'), circ(bulbX, bulbY, 9, '#fff4d6'), glow(s, bulbX, bulbY, 48, 48, '#ffe0a0', 1, 0.2));
  // counter: glass case with a wooden top
  const cx0 = 520;
  const cx1 = 1100;
  const cy = 548;
  s.add(rect(cx0, cy, cx1 - cx0, floorY - cy, '#4a3424'), rect(cx0 + 10, cy + 12, cx1 - cx0 - 20, 58, '#2f3a40', { opacity: 0.85 }));
  const jars = [];
  for (let x = cx0 + 24; x < cx1 - 40; x += 46) jars.push(rect(x, cy + 30, 32, 38, '#c9d6d8', { opacity: 0.4, rx: 6 }), rect(x + 4, cy + 44, 24, 22, R.pick(['#d0a040', '#c05040', '#e0d0a0', '#6a9a5a']), { opacity: 0.8, rx: 3 }));
  s.add(g(jars), rect(cx0 - 6, cy - 6, cx1 - cx0 + 12, 10, '#6a4a30'), line(cx0 + 30, cy + 16, cx0 + 80, cy + 64, '#ffffff', 2, { opacity: 0.18 }));
  // laptop with a cracked screen
  const lx = 860;
  s.add(glow(s, lx + 60, cy - 50, 260, 160, '#8fb8f0', 0.35));
  s.add(poly([[lx - 10, cy - 6], [lx + 140, cy - 6], [lx + 128, cy - 18], [lx + 4, cy - 18]], '#4a4e58'));
  s.add(poly([[lx + 4, cy - 18], [lx + 128, cy - 18], [lx + 138, cy - 104], [lx + 14, cy - 110]], '#1d2028'), poly([[lx + 10, cy - 23], [lx + 123, cy - 23], [lx + 132, cy - 99], [lx + 19, cy - 104]], s.lin([[0, '#dbe9ff'], [1, '#8fb2e2']])));
  s.add(pth(d`M${lx + 88} ${cy - 102}l-12 26 10 10 -16 30`, 'none', { stroke: '#4a5a78', strokeWidth: 1.2 }));
  s.add(rect(cx0 + 40, cy - 12, 70, 8, '#d8d2c0'), rect(cx0 + 46, cy - 18, 58, 6, '#cfc8b4'), rect(cx1 - 80, cy - 30, 22, 26, '#e8e4da', { rx: 3 }), ell(cx1 - 69, cy - 30, 11, 3, '#8a6a3a'));
  // half-down roller shutter
  const shBot = 330;
  s.add(rect(ox0 - 10, oy0 - 10, ox1 - ox0 + 20, shBot - oy0 + 10, '#5d6372'), ribs(ox0 - 10, oy0 - 10, ox1 - ox0 + 20, shBot - oy0 + 10, 10, '#3d424e', 2.5, 1, false));
  s.add(rect(ox0 - 10, shBot - 30, ox1 - ox0 + 20, 30, s.lin([[0, '#ffb060', 0], [1, '#ffb060', 0.35]])), rect(ox0 - 10, shBot - 6, ox1 - ox0 + 20, 10, '#7a7f8a'), rect(ox0 + 200, shBot, 40, 6, '#3a3e48'), rect(ox1 - 240, shBot, 40, 6, '#3a3e48'));
  s.add(rect(ox0 - 10, oy0 - 18, ox1 - ox0 + 20, 12, '#3a3e48'));
  // pillars
  s.add(rect(ox0 - 34, 82, 26, floorY - 82, '#2e3546'), rect(ox1 + 8, 82, 26, floorY - 82, '#2e3546'));
  // step and pavement with spilled light
  s.add(rect(0, floorY, W, 22, '#2e3442'), rect(0, floorY, W, 4, '#4a5060'), rect(0, floorY + 22, W, H - floorY - 22, s.lin([[0, '#1d2230'], [1, '#0d1018']])));
  let pav = '';
  for (let y = floorY + 50; y < H; y += 46 + (y - floorY) * 0.25) pav += d`M0 ${y}H${W}`;
  s.add(pth(pav, 'none', { stroke: '#2a3040', strokeWidth: 1.5, opacity: 0.6 }));
  s.add(poly([[ox0, floorY], [ox1, floorY], [ox1 + 260, H], [ox0 - 260, H]], s.lin([[0, '#ffb060', 0.28], [1, '#ffb060', 0]])));
  // a stool and a crate of empty bottles outside
  s.add(stool(1330, 704, 56, '#2f5a8a'));
  s.add(rect(150, 676, 110, 34, '#7a2a2a'), ribs(150, 676, 110, 34, 22, '#5a1a1a', 3));
  for (let x = 160; x < 250; x += 18) s.add(rect(x, 652, 10, 26, '#2e5a3e', { rx: 3 }), rect(x + 3, 644, 4, 10, '#2e5a3e'));
  s.add(calmBottom(s, 0.35, 650), vignette(s, 0.6));
};

// ---------------------------------------------------------------- xe-dem

BUILD['xe-dem'] = (s) => {
  const R = s.R;
  const rm = new Room([800, 400], 0.16);
  const qE = rm.qb;
  const L = -60;
  const Rt = W + 60;
  const top = -40;
  // far end: windshield onto the night road
  const ws = rm.face(L, 150, Rt, 600, qE);
  s.add(rect(0, 0, W, H, '#05070d'));
  s.add(rect(ws[0], ws[1], ws[2], ws[3], s.lin([[0, '#0c1428'], [1, '#141a26']])));
  s.add(poly([[ws[0], ws[1] + ws[3]], [ws[0] + ws[2], ws[1] + ws[3]], [ws[0] + ws[2] * 0.56, ws[1] + ws[3] * 0.5], [ws[0] + ws[2] * 0.44, ws[1] + ws[3] * 0.5]], '#2a2a2e'));
  s.add(poly([[ws[0] + ws[2] * 0.1, ws[1] + ws[3]], [ws[0] + ws[2] * 0.9, ws[1] + ws[3]], [ws[0] + ws[2] * 0.55, ws[1] + ws[3] * 0.52], [ws[0] + ws[2] * 0.45, ws[1] + ws[3] * 0.52]], s.lin([[0, '#f6e2b0', 0.0], [1, '#f6e2b0', 0.4]], 0, 1, 0, 0)));
  s.add(glow(s, ws[0] + ws[2] * 0.75, ws[1] + ws[3] * 0.42, 30, 18, '#ff9a40', 0.8), glow(s, ws[0] + ws[2] * 0.2, ws[1] + ws[3] * 0.45, 22, 14, '#ff9a40', 0.6));
  s.add(rect(ws[0], ws[1] + ws[3] * 0.82, ws[2], ws[3] * 0.18, '#090b12'), circ(ws[0] + ws[2] * 0.3, ws[1] + ws[3] * 0.88, 2, '#5fe08a'), circ(ws[0] + ws[2] * 0.36, ws[1] + ws[3] * 0.88, 2, '#ffb040'));
  s.add(line(ws[0] + ws[2] * 0.6, ws[1], ws[0] + ws[2] * 0.6, ws[1] + ws[3] * 0.32, '#6a1a1a', 1), rect(ws[0] + ws[2] * 0.6 - 3, ws[1] + ws[3] * 0.32, 6, 10, '#c0262f'));
  // shell: ceiling, floor, side walls
  s.add(poly([rm.P(L, top, 1), rm.P(Rt, top, 1), rm.P(Rt, top, qE), rm.P(L, top, qE)], s.lin([[0, '#080b14'], [1, '#121a2c']], 0, 0, 0, 380, true)));
  s.add(poly([rm.P(L, H, 1), rm.P(Rt, H, 1), rm.P(Rt, H, qE), rm.P(L, H, qE)], s.lin([[0, '#151a26'], [1, '#07090e']], 0, 460, 0, 900, true)));
  s.add(poly(rm.flat(680, 920, H, 1, qE), '#2a1418', { opacity: 0.8 }));
  for (const fx of [L, Rt]) s.add(poly(rm.side(fx, top, H, 1, qE), '#0d111c'));
  // windows with passing orange streetlights
  const zs = [1, 1.3, 1.65, 2.05, 2.55, 3.15, 3.9, 4.8, 6.25];
  for (const fx of [L, Rt]) {
    for (let i = 0; i < zs.length - 1; i++) {
      const pane = rm.side(fx, 120, 520, 1 / zs[i] - 0.004, 1 / zs[i + 1] + 0.004);
      s.add(poly(pane, '#04060c'));
    }
    const band = rm.side(fx, 140, 330, 1, qE);
    const RS = rng('xe-lights' + fx);
    for (let k = 0; k < 7; k++) {
      const t = RS.range(0.05, 0.75);
      const u = RS.range(0.25, 0.75);
      const a = [lerp(lerp(band[0][0], band[1][0], t), lerp(band[3][0], band[2][0], t), u), lerp(lerp(band[0][1], band[1][1], t), lerp(band[3][1], band[2][1], t), u)];
      const sc = 1 - t * 0.85;
      s.add(glow(s, a[0], a[1], 120 * sc, 9 * sc, '#ff9a3a', 0.75), glow(s, a[0], a[1], 40 * sc, 4 * sc, '#ffd9a0', 0.9));
    }
    // window pillars and bunched curtains
    let pil = '';
    for (const z of zs) {
      const a = rm.P(fx, 120, 1 / z);
      const b = rm.P(fx, 520, 1 / z);
      const w = 26 / z;
      pil += d`M${a[0] - w / 2} ${a[1]}L${a[0] + w / 2} ${a[1]}L${b[0] + w / 2} ${b[1]}L${b[0] - w / 2} ${b[1]}Z`;
    }
    s.add(pth(pil, '#141a28'));
    let cur = '';
    for (const z of zs.slice(1, 6)) {
      const a = rm.P(fx, 120, 1 / z);
      const b = rm.P(fx, 420, 1 / z);
      const w = 44 / z;
      cur += d`M${a[0] - w / 2} ${a[1]}C${a[0] - w} ${(a[1] + b[1]) / 2} ${b[0] - w * 0.4} ${b[1]} ${b[0]} ${b[1]}C${b[0] + w * 0.4} ${b[1]} ${a[0] + w} ${(a[1] + b[1]) / 2} ${a[0] + w / 2} ${a[1]}Z`;
    }
    s.add(pth(cur, '#3a1a22'));
  }
  // luggage racks with blue strips
  for (const [fx0, fx1] of [[L, 300], [1300, Rt]]) {
    s.add(poly(rm.flat(fx0, fx1, 70, 1, qE), '#0a0e18'), poly([rm.P(fx0 < 0 ? fx1 : fx0, 70, 1), rm.P(fx0 < 0 ? fx1 : fx0, 70, qE), rm.P(fx0 < 0 ? fx1 : fx0, 100, qE), rm.P(fx0 < 0 ? fx1 : fx0, 100, 1)], '#111827'));
    const e = fx0 < 0 ? fx1 : fx0;
    const a = rm.P(e, 102, 1);
    const b = rm.P(e, 102, qE);
    s.add(line(a[0], a[1], b[0], b[1], '#3f7cff', 3, { opacity: 0.7 }), pth(d`M${a[0]} ${a[1]}L${b[0]} ${b[1]}`, 'none', { stroke: '#3f7cff', strokeWidth: 16, opacity: 0.08 }));
  }
  // ceiling aisle lights
  for (const z of [1.2, 1.6, 2.1, 2.8, 3.7, 4.9]) {
    const p = rm.P(800, top, 1 / z);
    s.add(glow(s, p[0], p[1] + 6 / z, 70 / z, 18 / z, '#4a86ff', 0.6), ell(p[0], p[1] + 4 / z, 16 / z, 4 / z, '#a9c8ff'));
  }
  // aisle floor lights
  for (const z of [1.3, 1.75, 2.3, 3, 4]) {
    for (const fx of [690, 910]) {
      const p = rm.P(fx, H, 1 / z);
      s.add(glow(s, p[0], p[1], 30 / z, 8 / z, '#3f7cff', 0.8));
    }
  }
  s.add(glow(s, 800, 560, 260, 300, '#2a5adf', 0.12));
  // seat rows, far to near, with sleeping heads
  const rows = [6, 4.9, 3.9, 3.1, 2.45, 1.95, 1.55, 1.22];
  const heads = rng('xe-heads');
  let phoneDone = false;
  for (const z of rows) {
    const qq = 1 / z;
    for (const [fx0, fx1, win] of [[-20, 650, -1], [950, 1620, 1]]) {
      const back = rm.face(fx0, 360, fx1, 980, qq);
      const out = [];
      for (const k of [0.27, 0.73]) {
        if (!heads.chance(0.7)) continue;
        const hx = lerp(fx0, fx1, k) + heads.range(-30, 30);
        const tilt = (k < 0.5 ? -1 : 1) * win * heads.range(0.15, 0.4);
        const hp = rm.P(hx + win * 40 * tilt, 300, qq);
        const r = 62 * qq;
        out.push(ell(hp[0], hp[1], r * 0.86, r, '#080a10', { transform: `rotate(${num(tilt * 40)} ${num(hp[0])} ${num(hp[1])})` }));
        if (heads.chance(0.3)) out.push(ell(hp[0], hp[1] - r * 0.7, r * 0.9, r * 0.35, '#141826'));
      }
      if (!phoneDone && z < 2.2 && win < 0) {
        const pp = rm.P(610, 345, qq);
        out.push(glow(s, pp[0], pp[1], 220 * qq, 180 * qq, '#a9cfff', 0.5));
        out.push(ell(pp[0] - 30 * qq, pp[1] - 30 * qq, 52 * qq, 60 * qq, '#0b0e16'), pth(d`M${pp[0] - 3 * qq} ${pp[1] - 70 * qq}a${52 * qq} ${60 * qq} 0 0 1 ${10 * qq} ${70 * qq}`, 'none', { stroke: '#7fa8e0', strokeWidth: 3 * qq, opacity: 0.8 }));
        out.push(rect(pp[0] + 6 * qq, pp[1] - 30 * qq, 30 * qq, 54 * qq, '#e6f2ff', { rx: 4 * qq, transform: `rotate(-12 ${num(pp[0])} ${num(pp[1])})` }));
        phoneDone = true;
      }
      out.push(rect(back[0], back[1], back[2], back[3], '#161c2c', { rx: 70 * qq }));
      const seatW = (fx1 - fx0) / 2;
      for (let i = 0; i < 2; i++) {
        const hr = rm.face(fx0 + i * seatW + 40, 380, fx0 + (i + 1) * seatW - 40, 470, qq);
        out.push(rect(hr[0], hr[1], hr[2], hr[3], '#9aa3b8', { rx: 14 * qq, opacity: 0.55 }), rect(hr[0], hr[1] + hr[3] - 6 * qq, hr[2], 5 * qq, '#3f7cff', { opacity: 0.35 }));
      }
      out.push(line(back[0] + back[2] / 2, back[1] + 30 * qq, back[0] + back[2] / 2, back[1] + back[3], '#0c101a', 3 * qq));
      s.add(g(out));
    }
  }
  s.add(rect(0, 0, W, H, s.lin([[0, '#000000', 0.15], [0.55, '#000000', 0], [1, '#000000', 0.45]])));
  s.add(calmBottom(s, 0.3, 620), vignette(s, 0.65));
};

// ---------------------------------------------------------------- shared outdoor props

/** Parked scooter silhouette, rear wheel at x, ground y, ~1 = 110 px long. */
function motorbike(x, y, sc, fill, flip = false) {
  const f = flip ? -1 : 1;
  return g(
    [
      circ(-38, -16, 16, fill),
      circ(40, -16, 16, fill),
      pth('M-52 -24C-50 -46 -30 -52 -6 -50L18 -50L30 -70L40 -70L36 -50L50 -30L56 -20L30 -24L-20 -22Z', fill),
      pth('M-30 -50C-26 -62 -4 -64 8 -56L4 -50Z', darken(fill, 0.2)),
      rect(34, -82, 20, 4, fill),
    ],
    { transform: `translate(${num(x + 52 * sc * f)} ${num(y)}) scale(${num(sc * f)} ${num(sc)})` },
  );
}

/** Long vertical festival banner hanging from (x, y). */
function banner(x, y, w, h, fill, wave = 6) {
  return pth(
    d`M${x} ${y}H${x + w}C${x + w + wave} ${y + h * 0.3} ${x + w - wave} ${y + h * 0.6} ${x + w + wave * 0.5} ${y + h}L${x + w * 0.5 + wave * 0.5} ${y + h - w * 0.6}L${x + wave * 0.5} ${y + h}C${x - wave} ${y + h * 0.6} ${x + wave} ${y + h * 0.3} ${x} ${y}Z`,
    fill,
  );
}

/** Bunting: small triangle flags along a sagging line. */
function bunting(R, x1, y1, x2, y2, sag, colors, size = 14) {
  const out = [pth(wire(x1, y1, x2, y2, sag), 'none', { stroke: '#3a3228', strokeWidth: 1.2 })];
  const n = Math.floor(Math.hypot(x2 - x1, y2 - y1) / (size * 1.6));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const x = lerp(x1, x2, t);
    const y = lerp(y1, y2, t) + 4 * sag * t * (1 - t);
    out.push(poly([[x - size / 2, y], [x + size / 2, y], [x, y + size * 1.2]], colors[i % colors.length]));
  }
  return g(out);
}

// ---------------------------------------------------------------- san-phong-trao

BUILD['san-phong-trao'] = (s) => {
  const R = s.R;
  const hy = 470;
  const T = (X, D, Y = 0) => [800 + (1300 * X) / D, hy - (1300 * (Y - 1.7)) / D];
  sky(s, [[0, '#04060d'], [0.5, '#0e1424'], [0.8, '#241f2e'], [1, '#3a2c34']], 0, 560);
  s.add(glow(s, 800, 520, 1100, 260, '#a8704a', 0.25));
  // apartment blocks behind, far then near
  s.add(skyline(rng('spt-far'), -40, 1640, 560, 330, 460, 160, 280, '#1b2133', { gx: 16, gy: 18, w: 7, h: 8, p: 0.12, color: '#d9b57a', op: 0.6 }));
  s.add(mist(s, 250, 560, '#3a3040', 0.45));
  const near = rng('spt-near');
  const blocks = [[60, 560, 240], [580, 900, 300], [940, 1220, 260], [1240, 1640, 220]];
  for (const [x0, x1, top] of blocks) {
    s.add(rect(x0, top, x1 - x0, 560 - top, '#121725'), rect(x0 - 6, top - 6, x1 - x0 + 12, 8, '#181e2e'));
    if (near.chance(0.7)) s.add(rect(x0 + 30, top - 30, 40, 26, '#181e2e'), rect(x0 + 90, top - 18, 26, 14, '#181e2e'));
    let lit = '';
    let cool = '';
    let balc = '';
    for (let y = top + 18; y < 540; y += 30) {
      balc += d`M${x0} ${y + 20}H${x1}`;
      for (let x = x0 + 14; x < x1 - 20; x += 34) {
        const r = near.next();
        if (r < 0.22) lit += d`M${x} ${y}h18v14h-18Z`;
        else if (r < 0.32) cool += d`M${x} ${y}h18v14h-18Z`;
      }
    }
    s.add(pth(balc, 'none', { stroke: '#1d2436', strokeWidth: 3 }), pth(lit, '#f0bf72', { opacity: 0.85 }), pth(cool, '#9fbad6', { opacity: 0.7 }));
  }
  // laundry and AC units on a near block
  s.add(g([[640, 330], [700, 390], [1010, 360], [1110, 450]].map(([x, y]) => rect(x, y, 22, 14, '#2a3040'))));
  // the four floodlights: two on the far side, two by us at the edges
  // turf
  const tl = T(0, 25)[1];
  s.add(rect(-5, tl - 6, W + 10, H - tl + 10, s.lin([[0, '#3f7550'], [0.4, '#356846'], [1, '#22462f']])));
  let bands = '';
  for (const [a, b] of [[25, 21], [17.6, 15], [12.9, 11.2], [9.8, 8.6], [7.6, 6.8]]) bands += d`M-5 ${T(0, a)[1]}H${W + 5}V${T(0, b)[1]}H-5Z`;
  s.add(pth(bands, '#ffffff', { opacity: 0.045 }));
  // lines: far touchline, halfway line, centre circle
  const lw = (X1, D1, X2, D2) => groundStripT(T, X1, D1, X2, D2, 0.1);
  const strips = [lw(-30, 25, 30, 25), lw(6, 25, 6, 5)];
  const circle = [];
  for (let a = 0; a <= 360; a += 10) {
    const t = (a * Math.PI) / 180;
    circle.push(T(6 + 5 * Math.cos(t), 15 + 5 * Math.sin(t)));
  }
  s.add(g([pth(strips.map((q) => d`M${q[0][0]} ${q[0][1]}L${q[1][0]} ${q[1][1]}L${q[2][0]} ${q[2][1]}L${q[3][0]} ${q[3][1]}Z`).join(''), '#eef2ee'), pline(circle, '#eef2ee', 2.4)], { opacity: 0.75 }));
  // netting fence: kick board, poles, mesh
  const fb = T(0, 26.5)[1];
  const ft = T(0, 26.5, 8.5)[1];
  let mesh = '';
  for (let x = -10; x < W + 10; x += 13) mesh += d`M${x} ${ft}V${fb}`;
  for (let y = ft; y < fb; y += 13) mesh += d`M-10 ${y}H${W + 10}`;
  s.add(pth(mesh, 'none', { stroke: '#4f7a5e', strokeWidth: 1, opacity: 0.28 }));
  s.add(rect(-10, ft - 3, W + 20, 4, '#2c3e33'), rect(-10, (ft + fb) / 2, W + 20, 3, '#2c3e33', { opacity: 0.7 }));
  let poles = '';
  for (let X = -16; X <= 16; X += 4) {
    const [x] = T(X, 26.5);
    poles += d`M${x - 3} ${fb}V${ft - 4}h6V${fb}Z`;
  }
  s.add(pth(poles, '#2a3a30'), rect(-10, fb - 14, W + 20, 14, '#1f3a2a'));
  // small portable goal and stools along the fence
  const g0 = T(-12, 25.8);
  const g1 = T(-7.5, 25.8);
  const gt = T(-12, 25.8, 2)[1];
  let gm = '';
  for (let x = g0[0] + 10; x < g1[0]; x += 10) gm += d`M${x} ${gt}V${g0[1]}`;
  for (let y = gt + 10; y < g0[1]; y += 10) gm += d`M${g0[0]} ${y}H${g1[0]}`;
  s.add(pth(gm, 'none', { stroke: '#e6ece6', strokeWidth: 0.8, opacity: 0.4 }), pline([g0, [g0[0], gt], [g1[0], gt], g1], '#eef2ee', 4));
  const stools = [];
  for (let X = -4; X <= 2.5; X += 0.75) {
    const [x, y] = T(X, 25.8);
    stools.push(stool(x, y, 22, R.pick(['#c23a42', '#2f6aa8', '#c23a42', '#2f6aa8', '#d0a03a'])));
  }
  for (let X = 8; X <= 10; X += 0.75) {
    const [x, y] = T(X, 25.8);
    stools.push(stool(x, y, 22, R.pick(['#c23a42', '#2f6aa8'])));
  }
  const [bx, by] = T(4.5, 25.6);
  stools.push(rect(bx - 18, by - 16, 36, 16, '#2a2f3a', { rx: 4 }), rect(bx + 22, by - 18, 7, 18, '#9fc4e0', { rx: 2, opacity: 0.8 }), rect(bx + 32, by - 18, 7, 18, '#9fc4e0', { rx: 2, opacity: 0.8 }));
  s.add(g(stools));
  // floodlight poles and lamp banks
  for (const X of [-10.5, 10.5]) {
    const [x, b] = T(X, 27);
    const top = T(X, 27, 10.5)[1];
    s.add(rect(x - 4, top, 8, b - top, '#2a2f38'));
    s.add(poly([[x, top + 10], [x - 340 * Math.sign(X) - 220, H + 20], [x - 340 * Math.sign(X) + 260, H + 20]], s.lin([[0, '#f4f8ff', 0.16], [1, '#f4f8ff', 0]])));
    s.add(rect(x - 46, top - 18, 92, 30, '#3a404c'), glow(s, x, top - 3, 260, 160, '#eef4ff', 0.45));
    for (let i = 0; i < 3; i++) s.add(rect(x - 40 + i * 28, top - 13, 24, 20, '#ffffff'));
  }
  for (const x of [26, 1574]) {
    s.add(rect(x - 16, -10, 32, 760, s.lin([[0, '#3a404a'], [1, '#1a1d24']], 0, 0, 1, 0)));
    s.add(glow(s, x, -30, 420, 300, '#f4f8ff', 0.55), glow(s, x, -10, 140, 90, '#ffffff', 0.9, 0.3));
  }
  s.add(rect(0, 0, W, H, s.lin([[0, '#000000', 0.1], [0.6, '#000000', 0], [1, '#000000', 0.35]])));
  s.add(calmBottom(s, 0.3, 620), vignette(s, 0.5));
};

/** groundStrip for a custom projector. */
function groundStripT(T, X1, D1, X2, D2, w) {
  const dx = X2 - X1;
  const dz = D2 - D1;
  const L = Math.hypot(dx, dz);
  const nx = (-dz / L) * (w / 2);
  const nz = (dx / L) * (w / 2);
  return [T(X1 + nx, D1 + nz), T(X2 + nx, D2 + nz), T(X2 - nx, D2 - nz), T(X1 - nx, D1 - nz)];
}

// ---------------------------------------------------------------- quan-banh-da

BUILD['quan-banh-da'] = (s) => {
  const R = s.R;
  sky(s, [[0, '#1b1d3a'], [0.3, '#3d3358'], [0.55, '#8a5070'], [0.75, '#d47c6e'], [0.88, '#efa366'], [1, '#f6c27e']], 0, 560);
  s.add(glow(s, 1180, 500, 700, 250, '#ffb06a', 0.5), glow(s, 1180, 500, 160, 70, '#ffe0b0', 0.8, 0.3));
  s.add(cloud(R, 360, 200, 520, 24, '#a05a78', 0.45), cloud(R, 1060, 140, 420, 20, '#6e4a6e', 0.5), cloud(R, 1350, 330, 300, 16, '#e38f78', 0.5));
  // far Da Bac karst dissolving in the dusk, then rolling ridges
  s.add(karstRow(s, DA_BAC_FAR.map(([x, w, h, l]) => [x, w * 0.8, h * 0.55, l]), 470, '#b57d96', { seed: 'dabac-far', lit: '#c48c9c', shade: '#a97290' }));
  s.add(mist(s, 360, 470, '#dc9688', 0.7));
  const layers = [['#b07a96', 450, 22, 3], ['#8f6283', 478, 26, 4], ['#6d4c6e', 505, 24, 5], ['#4f3a58', 532, 20, 3]];
  layers.forEach(([c, y, a, wv], i) => {
    s.add(pth(ridge('qbd-r' + i, y, a, wv, 600), c));
    s.add(mist(s, y - 40, y + 30, '#e3a089', 0.25));
  });
  // ground at the top of the slope and the road dipping over the crest
  s.add(pth(d`M-10 586C300 570 900 560 1200 566C1400 570 1520 580 1610 590V910H-10Z`, s.lin([[0, '#3d3040'], [1, '#221a26']])));
  s.add(pth(d`M1610 900H1240C1220 760 1180 640 1150 572C1190 566 1240 566 1300 570C1380 640 1480 760 1610 830Z`, s.lin([[0, '#4a3f4e'], [1, '#2c2532']])));
  s.add(pth(d`M1300 570C1380 640 1480 760 1610 830`, 'none', { stroke: '#8a7a80', strokeWidth: 2, opacity: 0.5 }));
  // electric pole on the right
  s.add(utilityPole(1420, 640, 250, '#4a3f4a', '#3a3040', 12), pth(wire(1390, 262, -20, 300, 30) + wire(1450, 262, 1620, 270, 8), 'none', { stroke: '#1a1420', strokeWidth: 1.4 }));
  // framing tree on the left
  s.add(pth(d`M70 640C80 520 74 420 92 300L112 300C120 420 118 520 130 640Z`, '#1c1622'));
  s.add(pth(blob(rng('qbd-tree'), 100, 170, 230, 150, 14, 0.25) + blob(rng('qbd-tree2'), 260, 120, 150, 90, 12, 0.3), '#1e1826'));
  // tarp canopy over the cart
  s.add(poly([[190, 330], [640, 300], [660, 330], [210, 366]], '#3e5a78'), poly([[190, 330], [640, 300], [642, 306], [192, 336]], '#5a7898'));
  s.add(rect(206, 360, 6, 250, '#4a3a2e'), rect(640, 326, 6, 280, '#4a3a2e'));
  // cooking cart with steam
  const cx = 300;
  s.add(rect(cx, 470, 230, 110, '#5a6470'), rect(cx, 470, 230, 8, '#8a949e'), rect(cx + 10, 486, 210, 76, '#46505a'));
  s.add(rect(cx + 10, 400, 210, 72, '#cfd6d8', { opacity: 0.35 }), rect(cx + 10, 400, 210, 72, 'none', { stroke: '#9aa4aa', strokeWidth: 3 }));
  for (let i = 0; i < 4; i++) s.add(ell(cx + 60 + i * 38, 455 - i * 2, 24, 7, '#d9b27a'), ell(cx + 60 + i * 38, 448 - i * 2, 24, 7, '#e3c28a'));
  s.add(circ(cx + 30, 596, 16, '#1c1820'), circ(cx + 200, 596, 16, '#1c1820'));
  s.add(rect(cx + 238, 500, 70, 50, '#2a2428'), glow(s, cx + 273, 500, 60, 22, '#ff8a3a', 0.8), rect(cx + 232, 452, 82, 52, '#a9b0b4', { rx: 6 }), ell(cx + 273, 452, 41, 8, '#c9d0d4'));
  let steam = '';
  for (let i = 0; i < 4; i++) {
    const x = cx + 250 + i * 14;
    steam += d`M${x} 446C${x - 20} 410 ${x + 20} 380 ${x} 340C${x - 16} 310 ${x + 10} 290 ${x - 4} 262`;
  }
  s.add(pth(steam, 'none', { stroke: '#f4e8e4', strokeWidth: 10, opacity: 0.16, strokeLinecap: 'round' }), pth(steam, 'none', { stroke: '#ffffff', strokeWidth: 3, opacity: 0.25, strokeLinecap: 'round' }));
  // string of bulbs
  const strings = [[120, 300, 646, 300, 22], [646, 300, 1110, 330, 26], [1110, 330, 1420, 262, 18]];
  for (const [x1, y1, x2, y2, sag] of strings) {
    s.add(pth(wire(x1, y1, x2, y2, sag), 'none', { stroke: '#1a1418', strokeWidth: 1.4 }));
    const n = Math.floor((x2 - x1) / 34);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const x = lerp(x1, x2, t);
      const y = lerp(y1, y2, t) + 4 * sag * t * (1 - t) + 6;
      s.add(glow(s, x, y, 26, 26, '#ffc880', 0.55), circ(x, y, 4, '#fff0c8'));
    }
  }
  s.add(rect(1104, 330, 6, 290, '#3a2e30'));
  // warm pools of light on the ground
  s.add(glow(s, 520, 610, 520, 70, '#ffb070', 0.3), glow(s, 900, 616, 360, 50, '#ffb070', 0.22));
  // low plastic tables and red stools
  const table = (x, y, w, c) =>
    g([
      rect(x - w / 2 + 4, y - 34, 6, 34, darken(c, 0.25)),
      rect(x + w / 2 - 10, y - 34, 6, 34, darken(c, 0.25)),
      rect(x - w / 2, y - 42, w, 10, c, { rx: 2 }),
      rect(x - w / 2 + 6, y - 32, w - 12, 5, darken(c, 0.3), { opacity: 0.6 }),
    ]);
  const tables = [[750, 610, 120, '#3a6a9a'], [940, 618, 120, '#b03a40'], [1110, 604, 104, '#3a7a5a']];
  for (const [x, y, w, c] of tables) {
    s.add(stool(x - w / 2 - 18, y + 2, 30, '#b8323a'), stool(x + w / 2 + 18, y + 2, 30, '#b8323a'));
    s.add(table(x, y, w, c));
    s.add(rect(x - 24, y - 58, 9, 16, '#c0262f', { rx: 2 }), rect(x - 10, y - 54, 16, 12, '#e8e4da', { rx: 2 }), ell(x + 22, y - 44, 15, 4, '#ece6d8'));
  }
  s.add(stool(845, 646, 34, '#b8323a'), stool(1030, 650, 34, '#b8323a'));
  s.add(motorbike(1210, 600, 0.6, '#1e1822'));
  s.add(rect(0, 0, W, H, s.lin([[0, '#20183a', 0.15], [0.6, '#20183a', 0], [1, '#0d0a14', 0.4]])));
  s.add(calmBottom(s, 0.3, 640), vignette(s, 0.5));
};

// ---------------------------------------------------------------- deo-nui

BUILD['deo-nui'] = (s) => {
  const R = s.R;
  sky(s, [[0, '#9fb3bd'], [0.55, '#ccd6d4'], [1, '#e2e4da']], 0, 600);
  s.add(glow(s, 1200, 120, 600, 300, '#f6f0dc', 0.5));
  // layered peaks, far to near, with low cloud between
  const peaks = [
    ['dn-1', 300, 70, 3, '#b8c7ca'],
    ['dn-2', 350, 80, 4, '#a2b6b6'],
    ['dn-3', 400, 70, 3, '#87a39d'],
  ];
  peaks.forEach(([seed, y, a, wv, c], i) => {
    s.add(pth(ridge(seed, y, a, wv, 700, -20, W + 20, 30), c));
    s.add(cloud(rng(seed + 'c'), 300 + i * 420, y + 30, 700, 40, '#f1f2ec', 0.55), mist(s, y - 30, y + 60, '#e8ebe4', 0.45));
  });
  // right-hand peak behind the saddle
  s.add(pth(smooth([[900, 620], [1180, 380], [1320, 250], [1450, 210], [1560, 260], [1640, 330], [1640, 620]]) + 'Z', '#6f8f86'));
  // the mountain that carries the road
  s.add(pth(smooth([[-40, 640], [140, 470], [380, 330], [560, 280], [700, 310], [880, 360], [1060, 390], [1180, 386], [1320, 420], [1500, 520], [1640, 600], [1640, 900], [-40, 900]]) + 'Z', s.lin([[0, '#5b7e72'], [1, '#41625a']])));
  // forest texture
  const trees = rng('dn-trees');
  let tdd = '';
  for (let i = 0; i < 160; i++) {
    const x = trees.range(0, W);
    const y = trees.range(330, 640);
    const r = trees.range(4, 9) * (0.5 + (y - 300) / 500);
    tdd += d`M${x - r} ${y}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
  }
  s.add(pth(tdd, '#3f5f55', { opacity: 0.6 }));
  // switchback road climbing to the saddle
  const road = [[-30, 690], [380, 640], [720, 608], [758, 588], [720, 572], [420, 552], [392, 536], [420, 522], [780, 488], [806, 474], [784, 462], [560, 438], [544, 426], [566, 416], [820, 400], [1040, 384], [1180, 378], [1300, 366]];
  const segW = (y) => clamp((y - 360) / 18, 3, 18);
  for (let i = 0; i < road.length - 1; i++) {
    const [a, b] = [road[i], road[i + 1]];
    s.add(line(a[0], a[1] + segW(a[1]) * 0.6, b[0], b[1] + segW(b[1]) * 0.6, '#4d6458', segW((a[1] + b[1]) / 2) + 4, { strokeLinecap: 'round' }));
  }
  s.add(pth(smooth(road, false, 0.8), 'none', { stroke: '#cfcabb', strokeWidth: 9, strokeLinecap: 'round', strokeLinejoin: 'round' }));
  s.add(pth(smooth(road.slice(0, 4), false, 0.8), 'none', { stroke: '#cfcabb', strokeWidth: 16, strokeLinecap: 'round' }));
  s.add(pth(smooth(road.slice(12), false, 0.8), 'none', { stroke: '#d6d2c4', strokeWidth: 5, strokeLinecap: 'round' }));
  let posts = '';
  for (let i = 0; i < road.length - 1; i++) {
    const [a, b] = [road[i], road[i + 1]];
    for (let t = 0.1; t < 1; t += 0.2) posts += d`M${lerp(a[0], b[0], t)} ${lerp(a[1], b[1], t) + 4}v-4`;
  }
  s.add(pth(posts, 'none', { stroke: '#f2f0e8', strokeWidth: 2 }));
  // the small coach bus on a bend
  const p1 = road[8];
  const bx = lerp(road[7][0], p1[0], 0.62);
  const by = lerp(road[7][1], p1[1], 0.62);
  const ang = (Math.atan2(p1[1] - road[7][1], p1[0] - road[7][0]) * 180) / Math.PI;
  s.add(
    g(
      [
        rect(-26, -15, 52, 14, '#ece8dc', { rx: 3 }),
        rect(-24, -13, 48, 5, '#2a3238'),
        rect(-26, -6, 52, 3, '#c4142a'),
        circ(-15, -1, 3.2, '#1a1a1a'),
        circ(15, -1, 3.2, '#1a1a1a'),
      ],
      { transform: `translate(${num(bx)} ${num(by - 2)}) rotate(${num(ang)}) scale(1.35)` },
    ),
  );
  // low cloud drifting across the pass
  s.add(cloud(rng('dn-low'), 1080, 330, 620, 50, '#f4f5f0', 0.7), cloud(rng('dn-low2'), 160, 420, 500, 46, '#f4f5f0', 0.55));
  // near slope, calm
  s.add(pth(ridge('dn-near', 700, 30, 2, 910), s.lin([[0, '#3b5a50'], [1, '#22372f']])));
  s.add(rect(0, 0, W, H, s.lin([[0, '#ffffff', 0.08], [0.5, '#ffffff', 0], [1, '#0a1410', 0.25]])));
  s.add(calmBottom(s, 0.25, 640), vignette(s, 0.4));
};

// ---------------------------------------------------------------- ban-lang

/** Stilt house with a thatched hip roof. */
function stiltHouse(x, base, w, sc) {
  const floor = base - 60 * sc;
  const wallTop = floor - 52 * sc;
  const eave = wallTop + 8 * sc;
  const ridgeY = wallTop - 96 * sc;
  const out = [];
  let stilts = '';
  for (let i = 0; i <= 5; i++) stilts += d`M${x + (w * i) / 5 - 3 * sc} ${base}V${floor}h${6 * sc}V${base}Z`;
  out.push(pth(stilts, '#3e2c1e'), rect(x - 6 * sc, floor - 6 * sc, w + 12 * sc, 8 * sc, '#5a4030'));
  out.push(rect(x + 4 * sc, wallTop, w - 8 * sc, floor - wallTop - 6 * sc, '#b39565'));
  let weave = '';
  for (let y = wallTop + 6 * sc; y < floor - 6 * sc; y += 6 * sc) weave += d`M${x + 4 * sc} ${y}H${x + w - 4 * sc}`;
  out.push(pth(weave, 'none', { stroke: '#8f7448', strokeWidth: 1, opacity: 0.7 }), rect(x + w * 0.42, wallTop + 10 * sc, w * 0.16, floor - wallTop - 16 * sc, '#3a2a1c'));
  out.push(pth(d`M${x + w * 0.58} ${floor}L${x + w * 0.72} ${base}`, 'none', { stroke: '#5a4030', strokeWidth: 3 * sc }));
  const ov = 26 * sc;
  out.push(poly([[x - ov, eave], [x + w * 0.24, ridgeY], [x + w * 0.76, ridgeY], [x + w + ov, eave]], '#9a7a46'));
  out.push(poly([[x - ov, eave], [x + w * 0.24, ridgeY], [x + w * 0.3, ridgeY + 4], [x - ov + 10, eave]], '#b8975a'));
  let thatch = '';
  for (let i = 1; i < 8; i++) {
    const t = i / 8;
    thatch += d`M${lerp(x - ov, x + w * 0.24, t)} ${lerp(eave, ridgeY, t)}H${lerp(x + w + ov, x + w * 0.76, t)}`;
  }
  out.push(pth(thatch, 'none', { stroke: '#7d6236', strokeWidth: 1.2, opacity: 0.7 }), rect(x + w * 0.24 - 4, ridgeY - 5, w * 0.52 + 8, 6, '#6a522e'));
  out.push(pth(d`M${x + w * 0.24} ${ridgeY - 4}l-8 -12M${x + w * 0.76} ${ridgeY - 4}l8 -12`, 'none', { stroke: '#6a522e', strokeWidth: 3 }));
  return g(out);
}

BUILD['ban-lang'] = (s) => {
  const R = s.R;
  sky(s, [[0, '#93afbe'], [0.5, '#c9d2c8'], [1, '#ead9b4']], 0, 600);
  s.add(glow(s, 1320, 110, 520, 320, '#fff0c8', 0.6), glow(s, 1320, 110, 90, 90, '#fffaf0', 0.9, 0.3));
  s.add(pth(ridge('bl-far', 300, 70, 3, 620), '#a3b5b9'), mist(s, 230, 420, '#dfe2d6', 0.5));
  s.add(pth(ridge('bl-mid', 370, 80, 2.5, 620), '#7f9c90'), mist(s, 320, 480, '#e3e0cc', 0.4));
  // terraced hill on the right
  const hill = smooth([[760, 560], [880, 430], [1040, 330], [1220, 290], [1400, 300], [1560, 340], [1640, 380], [1640, 560]]) + 'Z';
  s.add(pth(hill, '#8a9a5a'));
  const clip = s.clip(pth(hill, '#000'));
  const ter = [];
  for (let i = 0; i < 14; i++) {
    const y = 300 + i * 19;
    const pts = [];
    for (let x = 740; x <= 1660; x += 40) pts.push([x, y + Math.sin(x / 120 + i * 0.6) * 10 + (x - 1200) * (x - 1200) * 0.00006]);
    const top = smooth(pts);
    ter.push(pth(top + d`L1660 ${y + 40}L740 ${y + 40}Z`, i % 2 ? '#b2b06a' : '#9aa65e'));
    ter.push(pth(top, 'none', { stroke: '#6a7442', strokeWidth: 1.6, opacity: 0.7 }));
  }
  s.add(g(ter, { clipPath: clip }));
  s.add(mist(s, 450, 560, '#e9dcb4', 0.35));
  // tree line and bamboo along the far edge of the field
  s.add(treeLine(rng('bl-trees'), -20, 1640, 548, 10, 26, '#5f7048', 22));
  s.add(bambooClump(R, 120, 548, 90, '#5a6a40', 2.4), bambooClump(R, 760, 548, 80, '#5a6a40', 2.2), bambooClump(R, 1500, 548, 70, '#5a6a40', 2));
  // the field
  s.add(rect(-5, 544, W + 10, H - 540, s.lin([[0, '#a9a06c'], [0.4, '#9a8f5e'], [1, '#6f6a46']])));
  s.add(pth(blob(R, 600, 610, 220, 22) + blob(R, 300, 700, 180, 26) + blob(R, 980, 650, 140, 16), '#b59a6a', { opacity: 0.5 }));
  // stream running out toward the right
  const stream = d`M960 548C1040 560 1100 580 1180 600C1300 630 1440 650 1610 660V720C1440 712 1300 690 1170 650C1080 620 1010 590 940 560Z`;
  s.add(pth(stream, '#86a0a4'), pth(d`M1010 566C1100 590 1220 622 1400 650`, 'none', { stroke: '#e6eef0', strokeWidth: 2, opacity: 0.7 }), pth(d`M1200 640C1320 664 1460 680 1600 690`, 'none', { stroke: '#e6eef0', strokeWidth: 1.6, opacity: 0.55 }));
  s.add(g([[1060, 584, 18, 7], [1240, 642, 24, 8], [1420, 690, 30, 9], [1120, 610, 12, 5]].map(([x, y, rx, ry]) => ell(x, y, rx, ry, '#7c7a70'))));
  // stilt houses
  s.add(stiltHouse(170, 552, 250, 1), stiltHouse(480, 548, 170, 0.75));
  s.add(pth(d`M300 336C290 300 320 280 306 250C296 228 318 206 310 186`, 'none', { stroke: '#e8e6e0', strokeWidth: 9, opacity: 0.25, strokeLinecap: 'round' }));
  // banana plants
  const leaf = (x, y, a, l) => {
    const t = (a * Math.PI) / 180;
    const ex = x + Math.cos(t) * l;
    const ey = y + Math.sin(t) * l;
    return pth(d`M${x} ${y}Q${(x + ex) / 2 - Math.sin(t) * 16} ${(y + ey) / 2 + Math.cos(t) * 16} ${ex} ${ey}Q${(x + ex) / 2 + Math.sin(t) * 6} ${(y + ey) / 2 - Math.cos(t) * 6} ${x} ${y}Z`, '#5f7a3e');
  };
  for (const bx of [110, 455, 700]) s.add(rect(bx - 4, 480, 8, 70, '#6a7a44'), leaf(bx, 482, -150, 60), leaf(bx, 480, -40, 64), leaf(bx, 476, -100, 54), leaf(bx, 486, -10, 50));
  // festival poles with long banners and bunting
  const poles = [[880, 170], [1080, 210], [1270, 240]];
  const cols = ['#b8323a', '#d4ae3a', '#3a64a0', '#e6e2d6', '#4a8a5a'];
  poles.forEach(([x, top], i) => {
    s.add(rect(x - 3, top, 6, 560 - top, '#b9a46a'), line(x - 26, top + 6, x + 26, top + 6, '#9a8650', 3));
    s.add(banner(x - 22, top + 8, 14, 150 - i * 20, cols[i % 5], 5), banner(x + 8, top + 8, 14, 170 - i * 20, cols[(i + 2) % 5], 5));
    let nodes = '';
    for (let y = top + 30; y < 560; y += 34) nodes += d`M${x - 3} ${y}h6`;
    s.add(pth(nodes, 'none', { stroke: '#8a7644', strokeWidth: 2 }));
  });
  s.add(bunting(R, 880, 200, 1080, 236, 18, cols), bunting(R, 1080, 236, 1270, 264, 16, cols));
  // bamboo goalposts, a little crooked, with long afternoon shadows
  const gx0 = 470;
  const gx1 = 700;
  const gb = 604;
  s.add(poly([[gx0, gb], [gx0 + 6, gb], [gx0 - 130, gb + 26], [gx0 - 136, gb + 26]], '#4a4028', { opacity: 0.35 }), poly([[gx1, gb], [gx1 + 6, gb], [gx1 - 130, gb + 26], [gx1 - 136, gb + 26]], '#4a4028', { opacity: 0.35 }));
  s.add(line(gx0, gb, gx0 - 3, gb - 78, '#c9b77a', 7, { strokeLinecap: 'round' }), line(gx1, gb, gx1 + 4, gb - 80, '#c9b77a', 7, { strokeLinecap: 'round' }));
  s.add(pth(d`M${gx0 - 10} ${gb - 74}Q${(gx0 + gx1) / 2} ${gb - 68} ${gx1 + 12} ${gb - 78}`, 'none', { stroke: '#c2ad6e', strokeWidth: 6, strokeLinecap: 'round' }));
  let gnodes = '';
  for (const k of [0.3, 0.62]) gnodes += d`M${gx0 - 6} ${gb - 78 * k}h8M${gx1 - 2} ${gb - 80 * k}h8`;
  s.add(pth(gnodes, 'none', { stroke: '#8a7644', strokeWidth: 2 }), pth(d`M${gx0 - 6} ${gb - 70}l8 -8M${gx1 - 2} ${gb - 72}l8 -8`, 'none', { stroke: '#6a5a34', strokeWidth: 2 }));
  // warm afternoon wash
  s.add(rect(0, 0, W, H, s.lin([[0, '#ffd49a', 0.12], [0.6, '#ffd49a', 0.04], [1, '#3a2a14', 0.25]], 1, 0, 0, 1)));
  s.add(calmBottom(s, 0.28, 640), vignette(s, 0.42));
};

// ================================================================ the Hai Dong coast
//
// bai-bien and san-hai-dong share one coastline: a low headland with a small
// lighthouse, and the container port with its gantry cranes at its foot.

/** Ship-to-shore gantry crane, feet at (x, y), ~h px tall. */
function gantryCrane(x, y, h, fill, boomUp = false) {
  const k = h / 120;
  const P = (u, v) => [x + u * k, y - v * k];
  const legs = [poly([P(-2, 0), P(2, 0), P(4, 78), P(0, 78)], fill), poly([P(34, 0), P(38, 0), P(36, 78), P(32, 78)], fill)];
  const frame = pline([P(2, 40), P(34, 40)], fill, 2.5 * k);
  const top = poly([P(-6, 78), P(44, 78), P(44, 86), P(-6, 86)], fill);
  const house = poly([P(10, 86), P(30, 86), P(30, 98), P(10, 98)], lighten(fill, 0.12));
  const apex = P(18, 120);
  const boomEnd = boomUp ? P(-50, 140) : P(-62, 84);
  const back = P(64, 84);
  return g([
    ...legs,
    frame,
    top,
    house,
    pline([P(2, 86), apex, P(36, 86)], fill, 2.4 * k),
    pline([apex, boomEnd], fill, 1.2 * k),
    pline([apex, back], fill, 1.2 * k),
    pline([P(-6, 82), boomEnd], fill, 4 * k, { strokeLinecap: 'round' }),
    pline([P(44, 82), back], fill, 4 * k),
  ]);
}

/** Stacks of containers between x0 and x1 standing on y. */
function containerStacks(R, x0, x1, y, cw, ch, cols, maxRows) {
  const byColor = new Map();
  for (let x = x0; x < x1 - cw; x += cw + R.range(2, cw * 0.6)) {
    const rows = R.int(1, maxRows);
    for (let r = 0; r < rows; r++) {
      const c = R.pick(cols);
      byColor.set(c, (byColor.get(c) || '') + d`M${x} ${y - (r + 1) * ch}h${cw - 1}v${ch - 1}h${1 - cw}Z`);
    }
  }
  return g([...byColor].map(([c, dd]) => pth(dd, c)));
}

/** Headland with the lighthouse; anchor = its left foot. */
function haiDongHeadland(x, y, sc, fill, tower, band) {
  const P = (u, v) => [x + u * sc, y - v * sc];
  const hill = smooth([P(0, 0), P(60, 24), P(150, 56), P(250, 74), P(320, 70), P(410, 50), P(510, 22), P(600, 0)]) + 'Z';
  const t0 = P(262, 74);
  return g([
    pth(hill, fill),
    rect(t0[0] - 4 * sc, t0[1] - 30 * sc, 8 * sc, 30 * sc, tower),
    rect(t0[0] - 4 * sc, t0[1] - 22 * sc, 8 * sc, 5 * sc, band),
    rect(t0[0] - 5 * sc, t0[1] - 36 * sc, 10 * sc, 6 * sc, band),
    poly([[t0[0] - 6 * sc, t0[1] - 36 * sc], [t0[0] + 6 * sc, t0[1] - 36 * sc], [t0[0], t0[1] - 42 * sc]], tower),
  ]);
}

function haiDongPort(s, x, y, sc, P) {
  const R = rng('haidong-port');
  s.add(haiDongHeadland(x, y, sc, P.land, P.tower, P.band));
  const portX = x + 420 * sc;
  s.add(containerStacks(R, portX - 40 * sc, portX + 360 * sc, y, 13 * sc, 6 * sc, P.boxes, 3));
  for (const [u, h, up] of [[0, 120, false], [95, 130, true], [190, 120, false], [290, 125, false]]) s.add(gantryCrane(portX + u * sc, y, h * sc, P.crane, up));
}

/** Small Vietnamese fishing boat, waterline at (x, y), ~120 px long at sc = 1. */
function fishingBoat(x, y, sc, hull, trim, cabin, flip = false) {
  const f = flip ? -1 : 1;
  return g(
    [
      pth('M-60 -8C-40 6 30 8 56 -4L64 -20C40 -12 -30 -12 -64 -18Z', hull),
      pth('M-62 -16C-30 -10 40 -10 63 -18L62 -14C40 -6 -30 -6 -61 -12Z', trim),
      rect(-10, -40, 34, 24, cabin),
      rect(-4, -34, 8, 8, darken(cabin, 0.45)),
      rect(10, -34, 8, 8, darken(cabin, 0.45)),
      rect(-30, -72, 3, 56, darken(hull, 0.2)),
      poly([[-27, -72], [-12, -68], [-27, -63]], '#c4142a'),
    ],
    { transform: `translate(${num(x)} ${num(y)}) scale(${num(sc * f)} ${num(sc)})` },
  );
}

// ---------------------------------------------------------------- bai-bien

/** Clear plastic water bottle standing at (x, y), h px tall. */
function waterBottle(x, y, h) {
  const w = h * 0.34;
  return g([
    pth(d`M${x - w / 2} ${y}V${y - h * 0.62}Q${x - w / 2} ${y - h * 0.78} ${x - w * 0.2} ${y - h * 0.84}V${y - h * 0.92}H${x + w * 0.2}V${y - h * 0.84}Q${x + w / 2} ${y - h * 0.78} ${x + w / 2} ${y - h * 0.62}V${y}Z`, '#d7e6ea', { opacity: 0.78 }),
    rect(x - w / 2, y - h * 0.5, w, h * 0.18, '#f0f3f2', { opacity: 0.9 }),
    rect(x - w / 2, y - h * 0.44, w, h * 0.05, '#4a7ab8', { opacity: 0.8 }),
    rect(x - w * 0.22, y - h, w * 0.44, h * 0.1, '#3a72c0'),
    line(x - w * 0.28, y - h * 0.08, x - w * 0.28, y - h * 0.6, '#ffffff', 1.4, { opacity: 0.8 }),
  ]);
}

BUILD['bai-bien'] = (s) => {
  const R = s.R;
  const hz = 330;
  sky(s, [[0, '#34406e'], [0.3, '#6a5f8e'], [0.56, '#c88aa0'], [0.78, '#f0a88a'], [0.92, '#f8c08a'], [1, '#fbd4a0']], 0, hz);
  s.add(glow(s, 1070, hz, 760, 260, '#ffc890', 0.6), glow(s, 1070, hz, 150, 70, '#fff0cf', 0.9, 0.3));
  s.add(pth(d`M1036 ${hz}A34 34 0 0 1 1104 ${hz}Z`, '#fff3d8'));
  // thin lit cloud streaks
  for (const [x, y, w, c] of [[300, 120, 420, '#9a789c'], [760, 190, 520, '#d9909a'], [1300, 150, 360, '#c68296'], [1180, 260, 300, '#f4b48e'], [520, 270, 260, '#e8a294']]) s.add(ell(x, y, w / 2, 7, c, { opacity: 0.6 }), ell(x + w * 0.1, y - 4, w * 0.3, 4, lighten(c, 0.25), { opacity: 0.5 }));
  // the far coast: headland, lighthouse, port cranes
  haiDongPort(s, -40, hz + 1, 0.62, { land: '#7a5f80', tower: '#d9cdd6', band: '#a3485a', crane: '#6e5570', boxes: ['#86607a', '#7a6a86', '#8f6a78', '#6f6080'] });
  // the sea
  s.add(rect(0, hz, W, 160, s.lin([[0, '#e9b6a2'], [0.35, '#b49aae'], [1, '#6f7ea0']])));
  let swell = '';
  const RS = rng('bb-swell');
  for (let i = 0; i < 70; i++) {
    const y = hz + 4 + Math.pow(RS.next(), 1.4) * 150;
    const x = RS.range(-40, W);
    const l = RS.range(30, 140) * (0.4 + (y - hz) / 150);
    swell += d`M${x} ${y}h${l}`;
  }
  s.add(pth(swell, 'none', { stroke: '#f4d2c4', strokeWidth: 1.2, opacity: 0.45 }));
  let glit = '';
  for (let i = 0; i < 40; i++) {
    const y = hz + 4 + RS.next() * 150;
    const spread = 12 + (y - hz) * 0.5;
    const x = 1070 + RS.range(-spread, spread);
    glit += d`M${x} ${y}h${RS.range(8, 30)}`;
  }
  s.add(pth(glit, 'none', { stroke: '#ffe6b8', strokeWidth: 2, opacity: 0.8, strokeLinecap: 'round' }));
  // boats
  s.add(fishingBoat(640, hz + 10, 0.22, '#3a3550', '#8a3a4a', '#c9bcc4'), fishingBoat(1400, hz + 14, 0.28, '#3a3550', '#8a3a4a', '#c9bcc4', true));
  s.add(fishingBoat(1260, hz + 78, 0.62, '#2c3a5c', '#a3343e', '#d8d2d6'), fishingBoat(420, hz + 54, 0.42, '#33405e', '#8a3a4a', '#cfc8cc', true));
  // shore: wet sand mirror, foam, dry sand
  const shore = hz + 160;
  s.add(rect(0, shore - 4, W, 50, s.lin([[0, '#c9a3a8'], [1, '#c4a08e']])));
  s.add(pth(d`M-10 ${shore - 2}C200 ${shore - 10} 420 ${shore + 6} 700 ${shore - 4}C980 ${shore - 12} 1260 ${shore + 4} 1610 ${shore - 6}`, 'none', { stroke: '#fbeee6', strokeWidth: 3, opacity: 0.85 }));
  s.add(pth(d`M-10 ${shore + 10}C260 ${shore + 4} 520 ${shore + 18} 820 ${shore + 8}C1100 ${shore} 1340 ${shore + 14} 1610 ${shore + 6}`, 'none', { stroke: '#fbeee6', strokeWidth: 1.5, opacity: 0.5 }));
  s.add(glow(s, 1070, shore + 20, 70, 26, '#ffe0b0', 0.5));
  s.add(rect(0, shore + 44, W, H - shore - 44, s.lin([[0, '#c7a68a'], [0.5, '#b29178'], [1, '#8e7262']])));
  // basket boats pulled up on the sand
  for (const [x, y, r] of [[250, shore + 52, 34], [330, shore + 64, 30]]) s.add(pth(d`M${x - r} ${y}Q${x - r} ${y + r * 0.7} ${x} ${y + r * 0.72}Q${x + r} ${y + r * 0.7} ${x + r} ${y}Z`, '#3a2e30'), ell(x, y, r, r * 0.22, '#5a4440'), ell(x, y, r * 0.86, r * 0.16, '#2a2224'));
  // footprints toward the drill
  let feet = '';
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const x = lerp(560, 860, t) + (i % 2 ? 10 : -10);
    const y = lerp(760, 590, t);
    feet += d`M${x - 5 + t * 2} ${y}a${6 - t * 2} ${2.6 - t} 0 1 0 ${10 - t * 4} 0a${6 - t * 2} ${2.6 - t} 0 1 0 ${-10 + t * 4} 0`;
  }
  s.add(pth(feet, '#8a6c5c', { opacity: 0.55 }));
  // twelve bottles in two rows, long shadows toward us
  const rows = [
    [[870, 590], [1240, 560]],
    [[930, 566], [1280, 541]],
  ];
  const shadows = [];
  const bottles = [];
  for (const [[x0, y0], [x1, y1]] of rows.slice().reverse()) {
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const x = lerp(x0, x1, t);
      const y = lerp(y0, y1, t);
      const h = lerp(50, 36, t) * (y0 > 580 ? 1 : 0.92);
      shadows.push(poly([[x - 4, y], [x + 4, y], [x - h * 1.4 + 4, y + h * 0.55], [x - h * 1.4 - 6, y + h * 0.5]], '#6e5448', { opacity: 0.4 }));
      bottles.push(waterBottle(x, y, h));
    }
  }
  s.add(g(shadows), g(bottles));
  // the football
  const [fx, fy] = [808, 598];
  s.add(ell(fx - 18, fy + 6, 22, 5, '#6e5448', { opacity: 0.4 }), circ(fx, fy - 12, 13, '#efebe4'), pth(d`M${fx - 4} ${fy - 17}l4 -3 4 3 -1.5 5h-5z`, '#2e2e2e'), pth(d`M${fx - 12} ${fy - 9}l3 -4M${fx + 12} ${fy - 9}l-3 -4M${fx} ${fy - 1}v-4`, 'none', { stroke: '#2e2e2e', strokeWidth: 2 }));
  s.add(rect(0, 0, W, H, s.lin([[0, '#2a2050', 0.12], [0.5, '#ffb080', 0.04], [1, '#3a2430', 0.25]])));
  s.add(calmBottom(s, 0.28, 640), vignette(s, 0.42));
};

// ---------------------------------------------------------------- san-hai-dong

/** Flag blown flat by the wind, attached at (x, y). */
function windFlag(x, y, w, h, fill, R) {
  const p = [];
  const n = 4;
  for (let i = 0; i <= n; i++) p.push([x + (w * i) / n, y + Math.sin(i * 1.7 + R.range(0, 1)) * h * 0.18]);
  const bottom = p.map(([px, py], i) => [px - i * 2, py + h - (i * h * 0.08)]).reverse();
  return pth(smooth(p) + d`L${bottom[0][0]} ${bottom[0][1]}` + smooth(bottom).replace(/^M[^C]*/, '') + 'Z', fill);
}

BUILD['san-hai-dong'] = (s) => {
  const R = s.R;
  sky(s, [[0, '#6f8297'], [0.55, '#9fadb9'], [1, '#bcc6cc']], 0, 480);
  // wind-sheared clouds
  for (const [x, y, w, h, op] of [[300, 110, 520, 26, 0.6], [900, 70, 640, 22, 0.55], [1350, 160, 420, 20, 0.6], [640, 210, 460, 16, 0.45], [1150, 260, 380, 14, 0.4]]) s.add(g(cloud(rng('shd-c' + x), x, y, w, h, '#dde3e6', op), { transform: `skewX(-25) translate(${num(y * 0.47)} 0)` }));
  // sea band and the same headland, now close, on the right
  s.add(rect(0, 420, W, 60, s.lin([[0, '#7c90a2'], [1, '#5f7488']])));
  let caps = '';
  const RC = rng('shd-caps');
  for (let i = 0; i < 40; i++) caps += d`M${RC.range(0, W)} ${RC.range(426, 474)}h${RC.range(6, 18)}`;
  s.add(pth(caps, 'none', { stroke: '#e8eef2', strokeWidth: 1.4, opacity: 0.6 }));
  s.add(haiDongHeadland(1120, 472, 1.15, '#5d6e74', '#e8e6e0', '#b03a40'));
  // the port behind the stand
  s.add(containerStacks(rng('shd-boxes'), 100, 1180, 482, 34, 15, ['#8a4a3a', '#3e6a7a', '#c08a3a', '#4a5a6e', '#7a7f84', '#6a3a40', '#3a5a4a'], 4));
  for (const [x, h, up] of [[250, 300, false], [520, 330, true], [800, 300, false], [1040, 320, false]]) s.add(gantryCrane(x, 482, h, '#8a5048', up));
  s.add(mist(s, 300, 482, '#b4bec4', 0.35));
  s.add(rect(-5, 478, W + 10, 84, s.lin([[0, '#8d9496'], [1, '#6f7678']])), rect(-5, 478, W + 10, 5, '#a9afb0'));
  let joints = '';
  for (let x = 40; x < W; x += 120) joints += d`M${x} 483V560`;
  s.add(pth(joints, 'none', { stroke: '#61686a', strokeWidth: 2, opacity: 0.6 }));
  let mesh = '';
  for (let x = -5; x < W + 10; x += 12) mesh += d`M${x} 446L${x + 30} 478M${x + 30} 446L${x} 478`;
  s.add(pth(mesh, 'none', { stroke: '#4f585c', strokeWidth: 0.8, opacity: 0.45 }), rect(-5, 444, W + 10, 3, '#4f585c'));
  // pitch, windswept
  const base = 560;
  s.add(rect(-5, base - 4, W + 10, H - base + 8, s.lin([[0, '#6a8256'], [0.4, '#587045'], [1, '#3a4e30']])));
  let streak = '';
  const RW = rng('shd-grass');
  for (let i = 0; i < 90; i++) {
    const y = RW.range(base + 6, H);
    const x = RW.range(-50, W);
    const l = 20 + (y - base) * 0.4;
    streak += d`M${x} ${y}l${l} ${-l * 0.05}`;
  }
  s.add(pth(streak, 'none', { stroke: '#93a87a', strokeWidth: 1.6, opacity: 0.35 }));
  s.add(g([rect(-5, base + 2, W + 10, 3, '#e8eae4'), poly([[1180, base + 2], [1186, base + 2], [1600, base + 150], [1600, base + 158]], '#e8eae4')], { opacity: 0.6 }));
  // low concrete stand
  const x0 = 130;
  const x1 = 1060;
  const tier = 16;
  s.add(rect(x0, base - tier * 4 - 14, x1 - x0, 14, '#7f8584'));
  for (let i = 0; i < 4; i++) {
    const y = base - tier * (i + 1);
    s.add(rect(x0, y, x1 - x0, tier, mix('#9aa09e', '#7a807e', i / 4)), rect(x0, y, x1 - x0, 3, '#b7bcb9'));
  }
  let stains = '';
  for (let i = 0; i < 26; i++) {
    const x = R.range(x0, x1);
    stains += d`M${x} ${base - tier * 4}v${R.range(10, 50)}h${R.range(3, 8)}V${base - tier * 4}Z`;
  }
  s.add(pth(stains, '#5f6664', { opacity: 0.3 }));
  for (const sx of [380, 720]) s.add(rect(sx - 14, base - tier * 4, 28, tier * 4, '#acb1ae'));
  // a scatter of spectators braving the wind
  const crowd = [];
  for (let i = 0; i < 4; i++) {
    for (let x = x0 + 30; x < x1 - 20; x += R.range(24, 70)) {
      if (R.chance(0.28)) crowd.push(figure(x, base - tier * i - 4, R.range(16, 19), R.pick(['#2a2e34', '#3a3f48', '#b3262f', '#2a2e34', '#4a4038'])));
    }
  }
  s.add(g(crowd));
  // flags whipping sideways
  const fc = ['#c4142a', '#e8e6e0', '#c4142a', '#3a5a8a', '#c4142a'];
  [200, 400, 600, 800, 1000].forEach((px, i) => {
    const top = 330 + (i % 2) * 14;
    s.add(rect(px - 2, top, 4, base - tier * 4 - 14 - top, '#5a5f62'));
    s.add(windFlag(px + 2, top + 2, 92, 34, fc[i], rng('shd-flag' + i)));
  });
  // corner flag bent by the wind, a plastic bag and gulls
  s.add(line(1300, base + 70, 1312, base + 4, '#e8e6e0', 3), windFlag(1312, base + 4, 30, 14, '#c4142a', rng('corner')));
  s.add(pth(d`M1180 230q8 -10 18 -2q8 -8 14 4q-6 10 -16 6q-10 6 -16 -8Z`, '#eef0ee', { opacity: 0.85 }));
  s.add(pth(d`M620 140q12 -10 22 0q10 -10 22 0M720 170q9 -8 16 0q8 -8 16 0M1420 110q10 -9 18 0q9 -9 18 0`, 'none', { stroke: '#f2f4f4', strokeWidth: 2.4, strokeLinecap: 'round' }));
  s.add(rect(0, 0, W, H, s.lin([[0, '#203040', 0.15], [0.6, '#203040', 0], [1, '#0a1218', 0.3]])));
  s.add(calmBottom(s, 0.28, 640), vignette(s, 0.45));
};

// ---------------------------------------------------------------- san-dong-son

BUILD['san-dong-son'] = (s) => {
  const R = s.R;
  sky(s, [[0, '#6a90b6'], [0.6, '#a9c0d2'], [1, '#c9d6dc']], 0, 520);
  // new towers and tower cranes in the haze
  s.add(skyline(rng('sds-towers'), -20, 1620, 470, 120, 260, 60, 120, '#a7b8c6', { gx: 10, gy: 12, w: 5, h: 6, p: 0.5, color: '#bccbd6', op: 0.8 }));
  s.add(mist(s, 250, 470, '#c9d6dc', 0.6));
  for (const [x, h] of [[1120, 300], [300, 260]]) s.add(rect(x - 3, 470 - h, 6, h, '#8a9aaa'), rect(x - 80, 470 - h, 220, 5, '#8a9aaa'), rect(x - 80, 470 - h + 5, 24, 14, '#8a9aaa'), line(x, 470 - h - 26, x - 70, 470 - h, '#8a9aaa', 1.4), line(x, 470 - h - 26, x + 130, 470 - h, '#8a9aaa', 1.4), rect(x - 3, 470 - h - 26, 6, 26, '#8a9aaa'));
  // the real-estate billboard across the road, seen from behind
  const bbx = 150;
  s.add(rect(bbx + 150, 220, 22, 270, '#3c4756'), rect(bbx, 110, 340, 150, '#3c4756'));
  let struts = '';
  for (let x = bbx + 20; x < bbx + 340; x += 40) struts += d`M${x} 110V260`;
  struts += d`M${bbx} 185H${bbx + 340}M${bbx + 40} 260L${bbx + 161} 330M${bbx + 300} 260L${bbx + 161} 330`;
  s.add(pth(struts, 'none', { stroke: '#2c3542', strokeWidth: 3 }), rect(bbx, 104, 340, 6, '#2c3542'));
  // main stand: fresh concrete, cantilever roof, navy and gold seats
  const sx0 = 330;
  const sx1 = 1350;
  const sBase = 548;
  const rowsN = 9;
  const rowH = 22;
  const sTop = sBase - rowsN * rowH;
  s.add(rect(sx0, sTop - 60, sx1 - sx0, 60 + rowsN * rowH, '#c9cecf'));
  s.add(rect(sx0 + 10, sTop - 50, sx1 - sx0 - 20, 46, '#8e989c'));
  for (let x = sx0 + 60; x < sx1; x += 180) s.add(rect(x, sTop - 120, 10, 120, '#aeb6b9'));
  s.add(poly([[sx0 - 40, sTop - 130], [sx1 + 40, sTop - 130], [sx1 + 40, sTop - 116], [sx0 - 40, sTop - 116]], '#eef0ef'), poly([[sx0 - 40, sTop - 116], [sx1 + 40, sTop - 116], [sx1 + 30, sTop - 104], [sx0 - 30, sTop - 104]], '#b9c0c3'));
  let truss = '';
  for (let x = sx0 - 30; x < sx1 + 30; x += 30) truss += d`M${x} ${sTop - 104}L${x + 15} ${sTop - 116}L${x + 30} ${sTop - 104}`;
  s.add(pth(truss, 'none', { stroke: '#d9dedd', strokeWidth: 1.5 }));
  s.add(rect(sx0, sTop - 104, sx1 - sx0, 50, s.lin([[0, '#5a666c', 0.5], [1, '#5a666c', 0]])));
  let navy = '';
  let gold = '';
  const aisles = [560, 800, 1080];
  for (let r = 0; r < rowsN; r++) {
    const y = sTop + r * rowH;
    s.add(rect(sx0, y + rowH - 6, sx1 - sx0, 6, '#dfe3e2'));
    for (let x = sx0 + 8; x < sx1 - 14; x += 15) {
      if (aisles.some((a) => Math.abs(x + 6 - a) < 16)) continue;
      const dd = d`M${x} ${y + 4}h12v12h-12Z`;
      const isGold = (r === 3 || r === 4) && x > 600 && x < 1020;
      if (isGold) gold += dd;
      else navy += dd;
    }
  }
  s.add(pth(navy, '#2e416e'), pth(gold, '#c9a240'));
  for (const a of aisles) s.add(rect(a - 14, sTop, 28, rowsN * rowH, '#e6e9e8'));
  s.add(rect(sx0 - 6, sBase - 4, sx1 - sx0 + 12, 4, '#9aa4a8'), rect(sx0 - 6, sBase - 26, sx1 - sx0 + 12, 2.5, '#d9e2e6', { opacity: 0.8 }));
  // electronic scoreboard (blank panels, a crest shape)
  const sbx = 1380;
  s.add(rect(sbx + 30, 300, 10, 240, '#4a5258'), rect(sbx + 160, 300, 10, 240, '#4a5258'));
  s.add(rect(sbx - 10, 150, 220, 160, '#1a1d22', { rx: 4 }), rect(sbx, 160, 200, 140, '#0c0e12'));
  let led = '';
  for (let y = 166; y < 296; y += 7) led += d`M${sbx + 4} ${y}H${sbx + 196}`;
  s.add(pth(led, 'none', { stroke: '#1e2430', strokeWidth: 1 }));
  s.add(pth(d`M${sbx + 100} 176l26 8v22c0 16 -12 26 -26 32c-14 -6 -26 -16 -26 -32v-22Z`, '#c9a240'), pth(d`M${sbx + 100} 186l16 5v14c0 10 -8 16 -16 20c-8 -4 -16 -10 -16 -20v-14Z`, '#2e416e'));
  s.add(rect(sbx + 14, 252, 72, 34, '#1d2a44'), rect(sbx + 114, 252, 72, 34, '#3a1a1e'), rect(sbx + 92, 262, 16, 14, '#c9a240', { opacity: 0.6 }));
  // modern floodlight masts
  for (const [x, top] of [[110, 60], [1300, 40]]) {
    s.add(poly([[x - 9, 560], [x - 4, top], [x + 4, top], [x + 9, 560]], '#8d989e'));
    s.add(rect(x - 60, top - 46, 120, 50, '#3a4248', { rx: 3 }));
    let cells = '';
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) cells += d`M${x - 54 + i * 18} ${top - 40 + j * 15}h14v11h-14Z`;
    s.add(pth(cells, '#e9eef0'), glow(s, x, top - 20, 160, 80, '#ffffff', 0.25));
  }
  // advertising boards and the pitch
  s.add(rect(-5, 548, W + 10, 352, s.lin([[0, '#4f8a58'], [1, '#2f5e3a']])));
  let mow = '';
  for (let i = 0; i < 12; i++) {
    const xa = -800 + i * 260;
    mow += d`M${xa} 900L${800 + (xa - 800) * 0.12} 560L${800 + (xa + 130 - 800) * 0.12} 560L${xa + 130} 900Z`;
  }
  s.add(pth(mow, '#ffffff', { opacity: 0.06 }));
  s.add(rect(0, 548, W, 18, '#22305a'), rect(0, 554, W, 5, '#c9a240', { opacity: 0.85 }));
  for (let x = 120; x < W; x += 260) s.add(rect(x, 551, 120, 12, '#eef0ef', { opacity: 0.25 }));
  s.add(g([rect(-5, 580, W + 10, 3, '#f4f6f4'), poly([[1100, 580], [1106, 580], [1440, 905], [1426, 905]], '#f4f6f4'), ell(1262, 700, 250, 50, 'none', { stroke: '#f4f6f4', strokeWidth: 3, transform: 'rotate(4 1262 700)' })], { opacity: 0.85 }));
  s.add(rect(0, 0, W, H, s.lin([[0, '#ffffff', 0.06], [0.6, '#ffffff', 0], [1, '#0a1a10', 0.25]])));
  s.add(calmBottom(s, 0.28, 640), vignette(s, 0.38));
};

// ---------------------------------------------------------------- thi-tran

BUILD['thi-tran'] = (s) => {
  const R = s.R;
  const rm = new Room([800, 460], 0.1);
  const G = 760;
  const P = { karstFarthest: '#c7c6b8', karstFar: '#b4b6a8', karstFarLit: '#c2c2b2', karstNear: '#98a092', karstNearLit: '#a9ae9e', karstShade: '#878f82', cliff: '#d6d4c6', mist: '#e2dccb' };
  sky(s, [[0, '#b9c0bf'], [0.5, '#d9d6c8'], [1, '#e8e0cc']], 0, 520);
  s.add(glow(s, 520, 140, 700, 340, '#fbf2dc', 0.55));
  daBacKarst(s, P, 'day', 0, -10);
  // the closed cement factory: silos, sheds and the tall chimney
  const fac = '#a9a79a';
  s.add(rect(880, 380, 60, 110, fac), rect(946, 360, 50, 130, fac), ell(910, 380, 30, 8, lighten(fac, 0.1)), ell(971, 360, 25, 7, lighten(fac, 0.1)));
  s.add(poly([[990, 470], [1180, 470], [1180, 420], [1085, 396], [990, 420]], '#a3a194'), line(940, 400, 1080, 330, fac, 6), rect(1060, 320, 40, 36, fac));
  s.add(poly([[1012, 500], [1022, 70], [1046, 70], [1058, 500]], '#b8b4a6'), poly([[1036, 500], [1040, 70], [1046, 70], [1058, 500]], '#a29f92'));
  s.add(poly([[1021, 104], [1047, 104], [1047.6, 128], [1020.4, 128]], '#b0645a', { opacity: 0.7 }), poly([[1020, 152], [1048, 152], [1048.6, 172], [1019.4, 172]], '#b0645a', { opacity: 0.6 }));
  s.add(rect(1018, 64, 32, 8, '#8f8b80'), pth(d`M1060 110l14 -6 4 6M1072 96l10 -4 3 4`, 'none', { stroke: '#6a675e', strokeWidth: 1.4 }));
  s.add(mist(s, 300, 520, '#e6dfcc', 0.5));
  // street and pavements
  s.add(poly([rm.P(-400, G, 1.6), rm.P(2000, G, 1.6), rm.P(2000, G, 0.1), rm.P(-400, G, 0.1)], s.lin([[0, '#b8b0a0'], [1, '#8f877a']], 0, 470, 0, 900, true)));
  for (const fx of [0, W]) {
    const curb = fx === 0 ? 230 : W - 230;
    s.add(poly([rm.P(fx, G, 1.6), rm.P(curb, G, 1.6), rm.P(curb, G, 0.1), rm.P(fx, G, 0.1)], '#a59d8e'));
    s.add(pth(d`M${rm.P(curb, G, 1.6)[0]} ${rm.P(curb, G, 1.6)[1]}L${rm.P(curb, G, 0.1)[0]} ${rm.P(curb, G, 0.1)[1]}`, 'none', { stroke: '#7a7368', strokeWidth: 3 }));
  }
  s.add(pth(blob(R, 820, 640, 180, 18) + blob(R, 640, 560, 90, 8), '#c9bea8', { opacity: 0.4 }));
  // tube houses, far to near, on both sides
  const pal = ['#d9cfae', '#bcd0c2', '#e0c0b0', '#c9c6b8', '#e2d6a8', '#b8c4cc', '#d6b9a0', '#cfd2bc'];
  const Ds = [];
  for (let D = 9.8; D < 90; D += 4.4) Ds.push(D);
  const D0 = 9.8;
  const houses = [];
  for (const side of [0, 1]) {
    const RH = rng('tt-houses' + side);
    for (let i = Ds.length - 2; i >= 0; i--) {
      const qa = D0 / Ds[i];
      const qf = D0 / Ds[i + 1];
      houses.push({ side, qa, qf, c: pal[(i * 3 + side * 5) % pal.length], RH, tall: RH.chance(0.3) });
    }
  }
  houses.sort((a, b) => a.qa - b.qa);
  for (const h of houses) {
    const fx = h.side ? W : 0;
    const sign = h.side ? -1 : 1;
    const roof = h.tall ? -560 : -220;
    const out = [];
    const zq = (t) => 1 / lerp(1 / h.qa, 1 / h.qf, t);
    out.push(poly(rm.side(fx, roof, G, h.qa, h.qf), h.c));
    out.push(poly(rm.side(fx, roof, roof + 50, h.qa, h.qf), darken(h.c, 0.12)));
    // shop front: dark interior or a pulled shutter
    out.push(poly(rm.side(fx, 330, G, zq(0.08), zq(0.92)), h.RH.chance(0.35) ? '#6a6e70' : '#3a332e'));
    // upper floor: door/window and balcony
    out.push(poly(rm.side(fx, -10, 240, zq(0.26), zq(0.74)), darken(h.c, 0.3)));
    out.push(poly(rm.side(fx, 10, 240, zq(0.32), zq(0.68)), mix(h.c, '#3a4048', 0.7)));
    if (h.tall) out.push(poly(rm.side(fx, -420, -200, zq(0.3), zq(0.7)), mix(h.c, '#3a4048', 0.6)));
    const bal = [rm.P(fx, 280, zq(0.02)), rm.P(fx, 280, zq(0.98)), rm.P(fx + sign * 120, 280, zq(0.98)), rm.P(fx + sign * 120, 280, zq(0.02))];
    out.push(poly(bal, darken(h.c, 0.25)));
    out.push(poly([rm.P(fx + sign * 120, 280, zq(0.02)), rm.P(fx + sign * 120, 280, zq(0.98)), rm.P(fx + sign * 120, 200, zq(0.98)), rm.P(fx + sign * 120, 200, zq(0.02))], lighten(h.c, 0.08)));
    out.push(poly([rm.P(fx + sign * 120, 280, zq(0.02)), rm.P(fx + sign * 120, 280, zq(0.98)), rm.P(fx + sign * 120, 268, zq(0.98)), rm.P(fx + sign * 120, 268, zq(0.02))], darken(h.c, 0.18)));
    // tin awning over the shop
    const aw = [rm.P(fx, 340, zq(0)), rm.P(fx, 340, zq(1)), rm.P(fx + sign * 300, 420, zq(1)), rm.P(fx + sign * 300, 420, zq(0))];
    const awC = h.RH.pick(['#8f9aa0', '#a8826a', '#7d8a94', '#9a9a90']);
    out.push(poly(aw, awC));
    let rib = '';
    for (let t = 0.1; t < 1; t += 0.12) {
      const a = rm.P(fx, 340, zq(t));
      const b = rm.P(fx + sign * 300, 420, zq(t));
      rib += d`M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;
    }
    out.push(pth(rib, 'none', { stroke: darken(awC, 0.25), strokeWidth: Math.max(0.6, 2 * h.qa), opacity: 0.7 }));
    // blank shop sign facing the street
    if (h.RH.chance(0.45)) {
      const sq = zq(0.5);
      const a = rm.P(fx + sign * 150, 300, sq);
      const b = rm.P(fx + sign * 230, 360, sq);
      const wall = rm.P(fx + sign * 120, 296, sq);
      out.push(line(wall[0], wall[1], (a[0] + b[0]) / 2, wall[1], '#3a3834', Math.max(1, 3 * sq)));
      out.push(rect(Math.min(a[0], b[0]), a[1], Math.abs(b[0] - a[0]), b[1] - a[1], h.RH.pick(['#9a4a4a', '#4e6a88', '#bfa060', '#d8d2c2'])));
    }
    s.add(g(out));
  }
  // electric poles and the tangle of wires
  const poleTops = [];
  for (const D of [13, 26, 44, 70]) {
    const q = D0 / D;
    const b = rm.P(260, G, q);
    const t = rm.P(260, -420, q);
    s.add(rect(b[0] - 7 * q, t[1], 14 * q, b[1] - t[1], '#8a867c'), rect(b[0] - 40 * q, t[1] + 30 * q, 80 * q, 6 * q, '#6d6a62'));
    poleTops.push(t);
  }
  let wires = '';
  for (let i = 0; i < poleTops.length - 1; i++) {
    const [a, b] = [poleTops[i], poleTops[i + 1]];
    for (let k = 0; k < 5; k++) wires += wire(a[0] - 20 + k * 8, a[1] + 34, b[0] - 4 + k * 3, b[1] + 8, 10 + k * 4);
  }
  for (const [i, tx, ty] of [[0, 1620, 120], [1, 1620, 260], [2, 1180, 300], [0, 1400, 30]]) wires += wire(poleTops[i][0], poleTops[i][1] + 34, tx, ty, 30);
  s.add(pth(wires, 'none', { stroke: '#2e2c2a', strokeWidth: 1.4, opacity: 0.8 }));
  // parked scooters
  for (const [fx, D, c, f] of [[80, 18, '#3a3a40', false], [120, 30, '#5a3a3a', false], [1500, 22, '#3a4048', true]]) {
    const q = D0 / D;
    const p = rm.P(fx, G, q);
    s.add(motorbike(p[0], p[1], 1.3 * q, c, f));
  }
  // dusty pale light
  s.add(rect(0, 0, W, H, s.lin([[0, '#f6eedc', 0.18], [0.6, '#f6eedc', 0.08], [1, '#3a3020', 0.2]])));
  s.add(calmBottom(s, 0.28, 640), vignette(s, 0.4));
};

// ---------------------------------------------------------------- main

function main() {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  const only = new Set(process.argv.slice(2));
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const missing = [];
  let total = 0;
  for (const scene of manifest.scenes) {
    if (only.size && !only.has(scene.id)) continue;
    const build = BUILD[scene.id];
    if (!build) {
      missing.push(scene.id);
      continue;
    }
    const s = new Scene(scene.id);
    build(s);
    const svg = s.toString();
    fs.writeFileSync(path.join(OUT_DIR, `${scene.id}.svg`), svg);
    total += svg.length;
    console.log(`${scene.id.padEnd(16)} ${(svg.length / 1024).toFixed(1).padStart(6)} KB`);
  }
  console.log(`total ${(total / 1024).toFixed(1)} KB`);
  if (missing.length) console.warn(`no drawing for: ${missing.join(', ')}`);
}

main();
