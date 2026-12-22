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

/** The whole Da Bac stadium for one mode. Returns anchor points for extras. */
function daBacStadium(s, mode) {
  const P = STADIUM[mode];
  stadiumBackdrop(s, P, mode);
  return { P };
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
