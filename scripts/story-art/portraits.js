#!/usr/bin/env node
'use strict';
/*
 * Story mode character portraits.
 *
 * Reads story/art/manifest.json and writes one SVG per character per emotion to
 * story/art/characters/<character id>/<emotion id>.svg (600x800, thigh-up, transparent).
 *
 *   node scripts/story-art/portraits.js            # every character in the manifest
 *   node scripts/story-art/portraits.js luc me     # only the ids given
 *
 * Special players (manifest `players`) are drawn the same way in the B4F
 * special kit: 9 emotions to story/art/players/<id>/ and one square card to
 * apps/mobile/assets/game/player/<id>.svg (the app's player image; id is the
 * player's identity key).
 *
 * Node built-ins only, no randomness: a re-run writes byte-identical files.
 *
 * Everything is drawn in "figure space" and scaled into the canvas by FIG
 * (0.66): head centre x = 300, eye line y = 330, chin about y = 470, belt
 * about y = 985, canvas edge at mid-thigh. On the canvas that puts the head
 * centre at x = 300, the eye line at y ≈ 170 and the chin at y ≈ 262; the UI
 * crops the name badge from these numbers.
 * Each emotion also picks a gesture (GESTURE): where both arms go and which
 * hand shape each ends in. CAST can swap gestures per character.
 * Colours come from each character's `look` in the manifest; the CAST table
 * below only picks shapes (face, hair cut, collar, build, accessories) per id.
 * Plain shapes, clip paths and one gradient at most: no filters, masks, text,
 * rasters or external references, so the files render the same in browsers,
 * react-native-svg and Android.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const MANIFEST = path.join(ROOT, 'story', 'art', 'manifest.json');
const OUT_DIR = path.join(ROOT, 'story', 'art', 'characters');
const PLAYER_DIR = path.join(ROOT, 'story', 'art', 'players');
const CARD_DIR = path.join(ROOT, 'apps', 'mobile', 'assets', 'game', 'player');
const GOLD = '#ffc83d';

const CX = 300;
const EYE_Y = 330;
/** Figure space -> canvas: x' = 102 + .66x, y' = -48 + .66y (keeps x = 300 fixed). */
const FIG = 'translate(102 -48) scale(.66)';
/** Figure-space y the canvas bottom edge reaches (800 + 48) / .66, plus a margin. */
const BOTTOM = 1300;
const INK = '#1b1213';
const WHITE = '#f7f2ee';
const MOUTH_IN = '#5a1a22';

// ---------------------------------------------------------------- numbers & paths

const r0 = (v) => {
  const n = Math.round(v);
  return n === 0 ? '0' : String(n);
};
const r1 = (v) => {
  const n = Math.round(v * 10) / 10;
  return n === 0 ? '0' : String(n);
};
const P0 = (p) => `${r0(p[0])} ${r0(p[1])}`;
const P1 = (p) => `${r1(p[0])} ${r1(p[1])}`;

/** Numbers joined the short way: a minus sign doubles as the separator. */
function nums(list) {
  let s = '';
  for (let i = 0; i < list.length; i++) {
    const t = String(list[i]);
    s += i === 0 || t[0] === '-' ? t : ' ' + t;
  }
  return s;
}

/**
 * Catmull-Rom spline through points; a point with a truthy 3rd value is a
 * sharp corner. Written as relative integer cubics to keep files small.
 */
function spline(pts, closed = true) {
  const n = pts.length;
  const at = (i) => (closed ? pts[((i % n) + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  const R = (v) => Math.round(v) + 0;
  let cx = R(pts[0][0]);
  let cy = R(pts[0][1]);
  let out = 'M' + nums([cx, cy]) + 'c';
  const segs = closed ? n : n - 1;
  const all = [];
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const k1 = p1[2] ? 0 : 1 / 6;
    const k2 = p2[2] ? 0 : 1 / 6;
    const c1 = [R(p1[0] + (p2[0] - p0[0]) * k1), R(p1[1] + (p2[1] - p0[1]) * k1)];
    const c2 = [R(p2[0] - (p3[0] - p1[0]) * k2), R(p2[1] - (p3[1] - p1[1]) * k2)];
    const e = [R(p2[0]), R(p2[1])];
    all.push(c1[0] - cx, c1[1] - cy, c2[0] - cx, c2[1] - cy, e[0] - cx, e[1] - cy);
    cx = e[0];
    cy = e[1];
  }
  out += nums(all.map((v) => v + 0));
  return closed ? out + 'z' : out;
}
const open = (pts) => spline(pts, false);
const mx = (p) => [2 * CX - p[0], p[1], p[2]];
/** `right` runs from the top centre down the right side to the bottom centre. */
const symLoop = (right) => [...right, ...right.slice(1, -1).reverse().map(mx)];

// ---------------------------------------------------------------- colour

function rgb(h) {
  let s = h.replace('#', '');
  if (s.length === 3) s = s.replace(/./g, (c) => c + c);
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
}
function hex(c) {
  return '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}
function mix(a, b, t) {
  const A = rgb(a);
  const B = rgb(b);
  return hex(A.map((v, i) => v + (B[i] - v) * t));
}
function lum(h) {
  const [r, g, b] = rgb(h);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}
const clothSh = (c) => (lum(c) < 0.14 ? mix(c, '#000000', 0.45) : mix(c, '#2a1430', 0.3));
const clothHi = (c) => (lum(c) < 0.14 ? mix(c, '#c8c4d0', 0.16) : mix(c, '#fff6ea', 0.28));

// ---------------------------------------------------------------- svg helpers

/** Short number: two decimals at most, no leading zero ("0.45" -> ".45"). */
function fnum(v) {
  const n = Math.round(v * 100) / 100;
  if (n === 0) return '0';
  return String(n).replace(/^(-?)0\./, '$1.');
}
function attrs(a) {
  let s = '';
  for (const k of Object.keys(a)) {
    const v = a[k];
    if (v !== undefined && v !== null && v !== false) s += ` ${k}="${typeof v === 'number' ? fnum(v) : v}"`;
  }
  return s;
}

/**
 * Merges neighbouring <path> elements that share every attribute (and have no
 * id or transform) into one element. Only neighbours merge, so paint order is
 * unchanged.
 */
function mergePaths(svg) {
  const re = /<path d="([^"]*)"((?: [a-z:-]+="[^"]*")*)\/>/g;
  let out = '';
  let last = 0;
  let pend = null;
  const flush = () => {
    if (pend) out += `<path d="${pend.d}"${pend.a}/>`;
    pend = null;
  };
  let m;
  while ((m = re.exec(svg))) {
    const between = svg.slice(last, m.index);
    const a = m[2];
    const mergeable = !/ (id|transform)=/.test(a);
    if (between.length || !pend || !mergeable || pend.a !== a) {
      flush();
      out += between;
      if (mergeable) pend = { d: m[1], a };
      else out += m[0];
    } else {
      pend.d += m[1];
    }
    last = re.lastIndex;
  }
  flush();
  return out + svg.slice(last);
}
const path_ = (d, a = {}) => `<path d="${d}"${attrs(a)}/>`;
/** Stroked path; the root group already sets fill="none" and stroke-width="4". */
const line = (d, stroke, w, a = {}) => path_(d, { stroke, 'stroke-width': w === 4 ? undefined : w, ...a });
const g = (inner, a = {}) => {
  if (!inner) return '';
  const at = attrs(a);
  return at ? `<g${at}>${inner}</g>` : inner;
};
/** Reference to a clip path's own geometry; only used for decoration (rim glow, cast shadow). */
const use = (id) => `<use href="#${id}" xlink:href="#${id}"/>`;

class Ctx {
  constructor(prefix) {
    this.prefix = prefix;
    this.n = 0;
    this.defs = [];
    this.glowBody = [];
    this.glowHead = [];
  }
  id() {
    return this.prefix + (this.n++).toString(36);
  }
  /** Hard-stop gradient (one cel shadow tone), shared by every shape with the same colours. */
  grad(base, shadow, stop = 0.72) {
    const key = base + shadow + stop;
    this.grads = this.grads || {};
    if (!this.grads[key]) {
      const id = this.id();
      this.grads[key] = id;
      this.defs.push(`<linearGradient id="${id}" x2="1" y2="1"><stop offset="${fnum(stop)}" stop-color="${base}"/><stop offset="${fnum(stop)}" stop-color="${shadow}"/></linearGradient>`);
    }
    return `url(#${this.grads[key]})`;
  }
  clip(d, rule) {
    const id = this.id();
    this.defs.push(`<clipPath id="${id}"><path id="${id}p" d="${d}"${rule ? ` clip-rule="${rule}"` : ''}/></clipPath>`);
    return id;
  }
}

/**
 * Flat cel shape: shadow tone everywhere, base colour shifted up-left on top
 * (so a crescent of shadow stays on the lower right), extras clipped inside,
 * then the ink outline.
 */
/** Single-element cel shape for small pieces with nothing clipped inside. */
function flat(ctx, d, fill, shadow, o = {}) {
  return path_(d, { fill: ctx.grad(fill, shadow, o.stop), stroke: INK, 'stroke-width': o.sw && o.sw !== 4 ? o.sw : undefined });
}

function cel(ctx, d, fill, shadow, o = {}) {
  const off = o.off || [-12, -8];
  const id = ctx.clip(d, o.rule);
  if (o.glow) o.glow.push(id + 'p');
  if (o.ids) o.ids.push(id + 'p');
  let s = `<g clip-path="url(#${id})"><rect x="-400" y="-100" width="1400" height="1500" fill="${shadow}"/>`;
  s += path_(d, { fill, transform: `translate(${off[0]} ${off[1]})`, 'fill-rule': o.rule });
  s += (o.inner || '') + '</g>';
  if (o.outline !== false) s += line(d, INK, o.sw || 4);
  return o.opacity ? g(s, { opacity: o.opacity }) : s;
}

// ---------------------------------------------------------------- emotions

const EMO = {
  'binh-thuong': {},
  vui: { brow: [-5, -4, 3, 0], eye: { open: 0.8, smile: 9 }, mouth: ['smile', 1], blush: 0.65, cheek: 1, pose: [-2, 0, -2] },
  cuoi: { brow: [-11, -8, 5, 0], eye: { closed: 1 }, mouth: ['laugh', 1], blush: 1, cheek: 1, pose: [-3, 0, -6] },
  buon: { brow: [-16, 7, -3, 2], eye: { open: 0.56, tin: -3, tout: 6, gy: 5 }, mouth: ['frown', 1.15], pose: [3, 0, 10] },
  gian: { brow: [14, -7, -4, 6], eye: { open: 0.58, tin: 10, tout: -2 }, mouth: ['clench', 1], flush: 1, furrow: 1, pose: [0, 0, 4] },
  'ngac-nhien': { brow: [-18, -15, 7, 0], eye: { open: 1.3, hb: 1.25, iris: 0.8, pupil: 0.45 }, mouth: ['o', 1], pose: [0, 0, -8] },
  'lo-lang': { brow: [-14, 4, -2, 2], eye: { open: 0.95, tin: -3, gx: -8, gy: 1 }, mouth: ['wavy', 1.2], sweat: 1, pose: [-2, 0, 0] },
  'suy-tu': { browL: [-16, -19, 5, 0], browR: [4, 2, 0, 2], eye: { open: 0.8, gx: 8, gy: -8 }, mouth: ['side', 1.2], pose: [5, 0, 0] },
  met: { brow: [-3, 7, -1, 0], eye: { open: 0.38, tout: 2, gy: 3 }, mouth: ['openSmall', 1], bags: 1, pose: [3, 0, 10], bodyDy: 8 },
};
const EYE0 = { open: 1, hb: 1, tin: 0, tout: 0, smile: 0, gx: 0, gy: 0, iris: 1, pupil: 1, closed: 0 };

/** k < 1 mutes an emotion toward neutral (the father's face rarely moves). */
function emotion(id, k) {
  const e = EMO[id] || {};
  const L = (v, base) => base + (v - base) * k;
  const eye = { ...EYE0, ...(e.eye || {}) };
  const out = {
    browL: (e.browL || e.brow || [0, 0, 0, 0]).map((v) => v * k),
    browR: (e.browR || e.brow || [0, 0, 0, 0]).map((v) => v * k),
    eye: {
      open: L(eye.open, 1),
      hb: L(eye.hb, 1),
      tin: eye.tin * k,
      tout: eye.tout * k,
      smile: eye.smile * k,
      gx: eye.gx * Math.min(1, k + 0.3),
      gy: eye.gy * Math.min(1, k + 0.3),
      iris: L(eye.iris, 1),
      pupil: L(eye.pupil, 1),
      closed: Boolean(eye.closed) && k >= 0.9,
    },
    mouth: e.mouth ? [e.mouth[0], e.mouth[1] * k] : ['line', 0],
    blush: (e.blush || 0) * k,
    flush: (e.flush || 0) * k,
    furrow: (e.furrow || 0) * k,
    sweat: e.sweat ? (k < 0.9 ? 0.75 : 1) : 0,
    bags: (e.bags || 0) * Math.max(k, 0.65),
    cheek: (e.cheek || 0) * k,
    pose: (e.pose || [0, 0, 0]).map((v) => v * k),
    bodyDy: (e.bodyDy || 0) * k,
  };
  if (eye.closed && k < 0.9) {
    out.eye.open = 0.72;
    out.eye.smile = 6;
  }
  if (k < 0.9) {
    const sub = {
      laugh: ['smile', 0.7],
      clench: ['tight', 1],
      o: ['o', 0.5],
      wavy: ['wavy', 0.55],
      openSmall: ['openSmall', 0.65],
      frown: ['frown', 0.55],
    }[out.mouth[0]];
    if (sub) out.mouth = sub;
  }
  return out;
}

// ---------------------------------------------------------------- cast: shape choices per character

const FACES = {
  oval: { R: 104, hwC: 106, hwJ: 88, jawY: 420, chinW: 26, chinY: 470 },
  heart: { R: 106, hwC: 104, hwJ: 80, jawY: 416, chinW: 18, chinY: 468 },
  square: { R: 108, hwC: 112, hwJ: 104, jawY: 428, chinW: 46, chinY: 472 },
  round: { R: 108, hwC: 112, hwJ: 98, jawY: 420, chinW: 40, chinY: 470 },
  long: { R: 100, hwC: 100, hwJ: 88, jawY: 434, chinW: 32, chinY: 480 },
  roundSquare: { R: 110, hwC: 115, hwJ: 106, jawY: 426, chinW: 48, chinY: 472 },
  angular: { R: 104, hwC: 108, hwJ: 96, jawY: 428, chinW: 30, chinY: 474 },
  narrow: { R: 100, hwC: 98, hwJ: 80, jawY: 418, chinW: 22, chinY: 466 },
};
const face = (name, over = {}) => ({ ...FACES[name], ...over });

/*
 * S = half shoulder width, N = half neck width, bodyY = shoulder shift
 * (negative = hunched up). eye/brow/nose/mouth tweak the shared feature rig.
 */
const CAST = {
  hlv: {
    face: face('oval'), S: 228, N: 40, bodyY: -8,
    eye: { iris: '#2b1f1b' }, brow: { t: 6.5, arch: 1 }, nose: { w: 11 }, mouth: { w: 20 },
    hair: 'sidePartMessy', outfit: 'officeShirt', glasses: 'rect', extras: ['pen', 'whistleRed'],
    build: 'slim', tuck: 1, legs: 'trousers', gestures: { 'binh-thuong': 'clipboard' },
  },
  'thu-ha': {
    face: face('heart', { R: 104, hwC: 102, hwJ: 78, jawY: 414, chinW: 17, chinY: 464 }), S: 176, N: 29,
    eye: { w: 24, ht: 16.5, lash: 2, iris: '#4a2c1c', irisK: 1.3, dx: 45 }, brow: { t: 5, arch: 2, sharp: 1 }, nose: { w: 8 }, mouth: { w: 16, lips: 1, gloss: 1 }, lip: '#d4606c',
    hair: 'ponytail', outfit: 'fittedTop', extras: ['pencil', 'usb', 'hoops'], blush: 0.22,
    build: 'female', tuck: 1, legs: 'jeans', belt: 930, gestures: { 'binh-thuong': 'hipTablet' },
  },
  'ong-dat': {
    face: face('square', { R: 110 }), S: 252, N: 52,
    eye: { w: 20, ht: 13, iris: '#33241e' }, brow: { t: 11, arch: 1 }, nose: { w: 14 }, mouth: { w: 22 },
    hair: 'receding', facial: 'mustacheShort', outfit: 'workShirt',
    age: { forehead: 3, deep: 1, crow: 1, naso: 1, under: 1 }, extras: ['tanNeck'],
    build: 'stocky', tuck: 1, legs: 'trousers', gestures: { 'binh-thuong': 'hips' },
  },
  'thay-cuong': {
    face: face('roundSquare'), S: 256, N: 52,
    eye: { w: 20, ht: 13, iris: '#2e1f1a' }, brow: { t: 13, arch: 2 }, nose: { w: 14 }, mouth: { w: 23 },
    hair: 'combOver', facial: 'mustacheThick', outfit: 'polo', headgear: 'sunglasses',
    age: { forehead: 2, crow: 1, naso: 1 }, extras: ['whistleSilver', 'flushed'],
    build: 'heavy', tuck: 1, legs: 'track', stripe: '#f4f4f2', gestures: { 'binh-thuong': 'crossed' },
  },
  luc: {
    face: face('square', { hwJ: 108, chinW: 50, jawY: 432 }), S: 262, N: 56,
    eye: { w: 20, ht: 12.5, iris: '#2a1d18' }, brow: { t: 12, arch: 0, dy: 5 }, nose: { w: 14 }, mouth: { w: 22 },
    hair: 'buzz', facial: 'stubble', outfit: 'jersey', extras: ['scar', 'armband', 'dust'],
    build: 'athletic', legs: 'shorts', gestures: { 'binh-thuong': 'crossed' },
  },
  khanh: {
    face: face('round'), S: 238, N: 44,
    eye: { w: 22, ht: 15, iris: '#2e211c' }, brow: { t: 8, arch: 6 }, nose: { w: 11 }, mouth: { w: 22 },
    hair: 'undercut', outfit: 'tieShirt', extras: ['badge'],
    build: 'soft', tuck: 1, legs: 'trousers', gestures: { 'binh-thuong': 'wave' },
  },
  'chi-ngan': {
    face: face('oval', { R: 102, hwC: 102, hwJ: 84 }), S: 186, N: 30,
    eye: { w: 22, ht: 14.5, lash: 2, iris: '#2e201b', irisK: 1.12 }, brow: { t: 6.5, arch: 2 }, nose: { w: 9 }, mouth: { w: 17, lips: 1 },
    hair: 'bob', outfit: 'blazer', headgear: 'readers', age: { crow: 0.5 }, extras: ['pearls'], blush: 0.1,
    build: 'woman', legs: 'skirt', belt: 935, gestures: { 'binh-thuong': 'folder' },
  },
  'thay-si': {
    face: face('long', { R: 98, hwC: 98, hwJ: 82 }), S: 222, N: 36,
    eye: { w: 19, ht: 12, deep: 1, iris: '#2e211c' }, brow: { t: 6, arch: 1, sparse: 1, dy: 3 }, nose: { w: 12, long: 1 }, mouth: { w: 19 },
    hair: 'thinShort', facial: 'stubbleWhite', outfit: 'trackJacket',
    age: { forehead: 3, deep: 1, crow: 1, naso: 1.3, under: 1, neck: 1, hollow: 1 }, extras: ['whistleCord'],
    build: 'thin', legs: 'track', gestures: { 'binh-thuong': 'behindBack', buon: 'behindBack' },
  },
  'ong-binh': {
    face: face('oval', { R: 100, hwC: 100, hwJ: 82, chinY: 474 }), S: 218, N: 37,
    eye: { w: 19, ht: 12, iris: '#33241e', gy: -3 }, brow: { t: 5.5, arch: 2, sparse: 1, dy: -3 }, nose: { w: 12, long: 1 }, mouth: { w: 18 },
    hair: 'bald', glasses: 'roundLow', outfit: 'shortSleeve',
    age: { forehead: 2, crow: 1, naso: 1, under: 1, neck: 1, hollow: 1 }, extras: ['penBlue'],
    build: 'thin', tuck: 1, legs: 'trousers', gestures: { 'binh-thuong': 'ledger' },
  },
  'chu-thin': {
    face: face('round', { R: 110, hwC: 118, hwJ: 112, jawY: 430, chinW: 54, chinY: 474 }), S: 254, N: 54,
    eye: { w: 20, ht: 13, iris: '#2e1f1a' }, brow: { t: 11, arch: 4 }, nose: { w: 14 }, mouth: { w: 24 },
    hair: 'slick', outfit: 'floralShirt', age: { crow: 0.6, naso: 0.8, chin2: 1 }, extras: ['chain'],
    build: 'heavy', legs: 'trousers', gestures: { 'binh-thuong': 'hips' },
  },
  son: {
    face: face('narrow'), S: 218, N: 36,
    eye: { w: 21, ht: 14, iris: '#24180f', gy: 2 }, brow: { t: 6, arch: 1, over: 1 }, nose: { w: 10 }, mouth: { w: 17 },
    hair: 'shaggy', outfit: 'oliveTee', extras: ['sunburn'],
    build: 'thin', legs: 'shorts', gestures: { 'binh-thuong': 'claspLow' },
  },
  tiago: {
    face: face('oval', { R: 106, hwC: 110, hwJ: 92, chinW: 30 }), S: 248, N: 48,
    eye: { w: 21, ht: 14, iris: '#24160f', crease: 1 }, brow: { t: 10, arch: 3 }, nose: { w: 15, broad: 1 }, mouth: { w: 22, full: 1 },
    hair: 'curls', facial: 'beard', outfit: 'whiteTee', age: { cheekbone: 1 }, extras: ['studL', 'smudge'],
    build: 'athletic', legs: 'jeans',
  },
  'la-tuan': {
    face: face('oval', { R: 104, hwC: 106, hwJ: 90 }), S: 246, N: 44,
    eye: { w: 21, ht: 13.5, iris: '#2a1d18' }, brow: { t: 7, arch: 3 }, nose: { w: 11 }, mouth: { w: 20 },
    hair: 'glossyPart', outfit: 'suit', age: { naso: 0.5 }, extras: ['lapelPin'],
    build: 'male', legs: 'trousers', gestures: { 'binh-thuong': 'pocket' },
  },
  me: {
    face: face('round', { R: 104, hwC: 106, hwJ: 92, chinW: 36 }), S: 188, N: 31,
    eye: { w: 21, ht: 13.5, lash: 1, iris: '#33241e' }, brow: { t: 6, arch: 3, soft: 1 }, nose: { w: 10 }, mouth: { w: 17, lips: 1 },
    hair: 'lowBun', outfit: 'floralBlouse', age: { crow: 1, naso: 0.8, under: 0.6 },
    build: 'matron', legs: 'trousers', gestures: { 'binh-thuong': 'claspLow', vui: 'claspChest' },
  },
  bo: {
    face: face('long', { R: 98, hwC: 98, hwJ: 84 }), S: 220, N: 38, mute: 0.45,
    eye: { w: 19, ht: 12, iris: '#33241e' }, brow: { t: 7, arch: 0 }, nose: { w: 11, long: 1 }, mouth: { w: 18, thin: 1 },
    hair: 'neatGrey', glasses: 'thick', outfit: 'buttonedShirt', age: { forehead: 2, crow: 0.8, naso: 1, under: 0.6 },
    build: 'thin', tuck: 1, legs: 'trousers',
    gestures: { 'binh-thuong': 'behindBack', vui: 'behindBack', cuoi: 'behindBack', gian: 'behindBack', 'ngac-nhien': 'behindBack', 'lo-lang': 'behindBack', buon: 'relaxed' },
  },
  khiem: {
    face: face('angular'), S: 246, N: 46,
    eye: { w: 21, ht: 12.5, iris: '#2a1d18', gy: 1 }, brow: { t: 8, arch: -1, dy: 4 }, nose: { w: 12 }, mouth: { w: 20 },
    hair: 'fade', facial: 'stubbleLight', outfit: 'blackTee',
    build: 'athletic', legs: 'track', stripe: '#e10a23', gestures: { 'binh-thuong': 'crossed' },
  },
  quy: {
    face: face('oval', { R: 102, hwC: 103, hwJ: 86 }), S: 230, N: 40,
    eye: { w: 22, ht: 15, iris: '#2e201a' }, brow: { t: 6, arch: 3 }, nose: { w: 10 }, mouth: { w: 21 },
    hair: 'spiky', outfit: 'mechanicShirt', extras: ['oil'],
    build: 'slim', tuck: 1, legs: 'trousers',
  },
  tung: {
    face: face('long'), S: 240, N: 44,
    eye: { w: 21, ht: 14, iris: '#2e201a' }, brow: { t: 7, arch: 2, soft: 1 }, nose: { w: 11, long: 1 }, mouth: { w: 20 },
    hair: 'shortBand', outfit: 'gkJersey',
    build: 'male', legs: 'shorts', hands: 'glove',
  },
  'chi-hoa': {
    face: face('round', { R: 104, hwC: 108, hwJ: 94, chinW: 36 }), S: 188, N: 31,
    eye: { w: 22, ht: 15.5, lash: 2, iris: '#2a1d19', irisK: 1.12 }, brow: { t: 6.5, arch: 3, soft: 1 }, nose: { w: 10 }, mouth: { w: 19, lips: 1 },
    hair: 'scarf', outfit: 'apron', blush: 0.12,
    build: 'woman', tuck: 1, legs: 'trousers', gestures: { 'binh-thuong': 'hipOne', cuoi: 'laughHip' },
  },
  'chu-pan': {
    face: face('square', { R: 104, hwC: 106, hwJ: 98, chinW: 40 }), S: 230, N: 42,
    eye: { w: 20, ht: 12.5, iris: '#2a1d18' }, brow: { t: 11, arch: 1 }, nose: { w: 13 }, mouth: { w: 20 },
    hair: 'shortBlack', outfit: 'collarless', age: { forehead: 2, crow: 1, naso: 0.8 },
    build: 'thin', legs: 'trousers', gestures: { 'binh-thuong': 'behindBack' },
  },
  dario: {
    face: face('long', { R: 106, hwC: 108, hwJ: 100, chinW: 42, jawY: 438 }), S: 266, N: 56,
    eye: { w: 19, ht: 12, deep: 1, crease: 1, iris: '#5d7c96' }, brow: { t: 9, arch: 1, ridge: 1, dy: 4 }, nose: { w: 13, long: 1 }, mouth: { w: 21 },
    hair: 'blond', facial: 'beard', outfit: 'greyHoodie',
    build: 'athletic', legs: 'jeans',
  },
  oren: {
    face: face('long', { R: 100, hwC: 102, hwJ: 88 }), S: 236, N: 44,
    eye: { w: 20, ht: 13, crease: 1, iris: '#6b7656' }, brow: { t: 8, arch: 2 }, nose: { w: 12, long: 1 }, mouth: { w: 20 },
    hair: 'manBun', facial: 'stubble', outfit: 'coachJacket',
    build: 'slim', legs: 'track', stripe: '#34c77b', gestures: { 'binh-thuong': 'crossed' },
  },
  caio: {
    face: face('oval', { R: 104, hwC: 104, hwJ: 86, chinW: 26 }), S: 236, N: 42,
    eye: { w: 22, ht: 15.5, crease: 1, iris: '#24160f' }, brow: { t: 6, arch: 3 }, nose: { w: 13, broad: 1 }, mouth: { w: 21, full: 1 },
    hair: 'twists', outfit: 'trainingTop',
    build: 'athletic', legs: 'shorts', stripe: '#e3c23a',
  },
};

/*
 * Special players. A story character in the B4F special kit keeps the face,
 * hair and build of its CAST entry (`base`); Loki has no story character.
 */
const PLAYER_CAST = {
  loki: {
    face: face('narrow', { R: 102, hwC: 100, hwJ: 80, chinW: 20, chinY: 468 }), S: 232, N: 40,
    eye: { w: 22, ht: 14.5, iris: '#a8711f', irisK: 1.1 }, brow: { t: 6.5, arch: 3, color: '#8a7454' }, nose: { w: 10 }, mouth: { w: 19 },
    hair: 'spiky', hairGrad: ['#5e4a34', '#f7edd2'], outfit: 'specialKit', extras: ['bolt'],
    build: 'slim', legs: 'shorts', stripe: GOLD,
  },
  'tiago-marlen': { base: 'tiago', outfit: 'specialKit', legs: 'shorts', stripe: GOLD, extras: ['studL'], gestures: {} },
  'dario-brask': { base: 'dario', outfit: 'specialKit', legs: 'shorts', stripe: GOLD, gestures: { 'binh-thuong': 'crossed' } },
  'oren-kastell': { base: 'oren', outfit: 'specialGk', legs: 'shorts', stripe: '#10c4ee', hands: 'glove', gestures: { 'binh-thuong': 'crossed' } },
  'caio-venturim': { base: 'caio', outfit: 'specialKit', legs: 'shorts', stripe: GOLD, gestures: {} },
  // Ordinary cards of the daily login (logic.md 1.6): a plain club shirt, no gold.
  'hao-steven': {
    face: face('oval', { R: 102, hwC: 102, hwJ: 84, chinW: 24 }), S: 230, N: 41,
    eye: { w: 22, ht: 15, iris: '#5b86a8', irisK: 1.1 }, brow: { t: 7, arch: 3 }, nose: { w: 11 }, mouth: { w: 20 },
    hair: 'sidePartMessy', outfit: 'jersey',
    build: 'athletic', legs: 'shorts', stripe: '#f6f6f2', gestures: {},
  },
  'tien-ryan': {
    face: face('long', { R: 104, hwC: 104, hwJ: 90, chinW: 32 }), S: 236, N: 43,
    eye: { w: 21, ht: 14, crease: 1, iris: '#5f7a4a' }, brow: { t: 8, arch: 2 }, nose: { w: 12, long: 1 }, mouth: { w: 21 },
    hair: 'undercut', facial: 'stubbleLight', outfit: 'jersey',
    build: 'athletic', legs: 'shorts', stripe: '#0a2533', gestures: {},
  },
};
function playerCast(id) {
  const p = PLAYER_CAST[id];
  if (!p) throw new Error('no PLAYER_CAST entry for ' + id);
  if (!p.base) return p;
  const { base, ...over } = p;
  const c = { ...CAST[base], ...over };
  delete c.belt;
  delete c.tuck;
  return c;
}

// ---------------------------------------------------------------- head geometry

function faceLoop(F) {
  const ell = (a) => {
    const t = (a * Math.PI) / 180;
    return [CX + F.R * Math.cos(t), 300 + 118 * Math.sin(t)];
  };
  return symLoop([
    [CX, 182],
    ell(292),
    ell(315),
    ell(337),
    [CX + F.hwC, 334],
    [CX + (F.hwC + F.hwJ) / 2 + 3, 386],
    [CX + F.hwJ, F.jawY],
    [CX + F.chinW + (F.hwJ - F.chinW) * 0.45, F.chinY - 15],
    [CX + F.chinW, F.chinY - 3],
    [CX, F.chinY],
  ]);
}

/** Points on the skull ellipse grown by v; fn(i, angle) adds radius or [radius, corner]. */
function arc(F, v, a0, a1, n, fn) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + ((a1 - a0) * i) / (n - 1);
    const t = (a * Math.PI) / 180;
    const e = fn ? fn(i, a) : 0;
    const extra = Array.isArray(e) ? e[0] : e;
    out.push([CX + (F.R + v + extra) * Math.cos(t), 300 + (118 + v + extra) * Math.sin(t), Array.isArray(e) ? e[1] : 0]);
  }
  return out;
}

// ---------------------------------------------------------------- hair styles

/*
 * Hair points are authored for a skull of radius 106; X() rescales the x
 * offsets for wider or narrower heads. Each style returns:
 *   back:  shapes behind the head (and neck)
 *   over:  shapes in front of the shoulders but behind the neck (ponytail)
 *   front: shapes over the face; lines/hi/tex are clipped inside a shape
 */
function hairStyle(name, F, C) {
  const sx = F.R / 106;
  const X = (pts) => pts.map((p) => [CX + (p[0] - CX) * sx, p[1], p[2]]);
  const hiArc = (v, a0, a1, w = 10, op = 0.55) =>
    line(open(arc(F, v, a0, a1, 5)), C.hairHi, w, { opacity: op, 'stroke-linecap': 'round' });
  const strands = (list, w = 2.5, color = C.hairSh, op = 0.9) =>
    list.map((pts) => line(open(X(pts)), color, w, { opacity: op })).join('');
  const cap = (outer, inner) => spline([...outer, ...X(inner)]);

  switch (name) {
    case 'sidePartMessy': {
      const tuft = [0, 0, 0, 0, 0, 2, 4, [15, 1], 6, [18, 1], 8, 6, 4, 2, 0, 0, 0];
      const outer = arc(F, 13, 166, 374, 17, (i) => tuft[i]);
      const inner = [[404, 326, 1], [404, 298], [398, 272], [386, 288, 1], [366, 252], [354, 276, 1], [330, 246], [318, 268, 1], [294, 238], [262, 214, 1], [238, 222], [216, 242], [206, 272], [200, 326, 1]];
      return {
        front: [{
          d: cap(outer, inner),
          inner: hiArc(4, 200, 250) + strands([[[262, 214], [312, 204], [360, 214], [398, 244]], [[270, 228], [322, 226], [366, 244]], [[250, 216], [226, 206], [208, 226]]]),
        }],
      };
    }
    case 'glossyPart': {
      const vol = [0, 0, 0, 1, 3, 5, 7, 8, 9, 8, 6, 3, 1, 0, 0];
      const outer = arc(F, 15, 166, 374, 15, (i) => vol[i]);
      const inner = [[404, 322, 1], [404, 292], [399, 264], [388, 246], [368, 236], [342, 232], [318, 234], [298, 236], [282, 230], [268, 220], [256, 208, 1], [236, 218], [216, 238], [206, 266], [200, 322, 1]];
      return {
        front: [{
          d: cap(outer, inner),
          inner: hiArc(8, 205, 262, 12, 0.7) + hiArc(4, 290, 330, 7, 0.45) +
            strands([[[256, 208], [300, 196], [352, 206], [392, 236]], [[262, 222], [310, 216], [360, 226]]]),
        }],
      };
    }
    case 'neatGrey': {
      const vol = [0, 0, 0, 1, 2, 3, 4, 4, 4, 3, 2, 1, 0, 0, 0];
      const outer = arc(F, 10, 166, 374, 15, (i) => vol[i]);
      const inner = [[403, 322, 1], [403, 292], [396, 264], [380, 244], [356, 236], [330, 234], [304, 238], [282, 234], [262, 224], [250, 214, 1], [232, 222], [214, 240], [205, 268], [199, 322, 1]];
      return {
        front: [{
          d: cap(outer, inner),
          inner: hiArc(4, 205, 255, 8, 0.5) + strands([[[250, 214], [300, 202], [352, 210], [392, 238]], [[258, 226], [306, 222], [352, 232]], [[246, 218], [224, 216], [210, 238]]], 2.5, C.hairSh, 0.8),
        }],
        forehead: 238,
      };
    }
    case 'shortBlack': {
      const outer = arc(F, 9, 166, 374, 15, (i) => (i > 3 && i < 11 ? 2 : 0));
      const inner = [[403, 320, 1], [402, 290], [394, 262], [378, 244], [358, 238], [344, 248, 1], [330, 238], [304, 240], [280, 236], [264, 246, 1], [250, 238], [226, 244], [210, 262], [201, 290], [198, 320, 1]];
      return { front: [{ d: cap(outer, inner), inner: hiArc(3, 205, 255, 8, 0.5) + strands([[[264, 236], [292, 210], [330, 200]], [[344, 240], [360, 216], [384, 210]]]) }], forehead: 244 };
    }
    case 'receding': {
      const outer = arc(F, 6, 168, 372, 11);
      const inner = [[402, 306, 1], [401, 276], [394, 248], [380, 218], [364, 204, 1], [344, 214], [322, 214], [300, 218], [278, 214], [256, 214], [236, 204, 1], [220, 218], [206, 248], [199, 276], [198, 306, 1]];
      return {
        front: [{
          d: cap(outer, inner),
          inner: hiArc(2, 210, 260, 7, 0.5) + strands([[[272, 214], [266, 196], [262, 182]], [[300, 218], [300, 198], [300, 182]], [[328, 214], [334, 196], [338, 182]], [[244, 210], [232, 196], [222, 190]], [[356, 210], [368, 196], [378, 192]]], 2.5, C.hairSh, 0.9),
        }],
        forehead: 212,
      };
    }
    case 'combOver': {
      const vol = [0, 0, 0, 0, 2, 5, 8, 10, 10, 8, 6, 3, 1, 0, 0];
      const outer = arc(F, 11, 166, 374, 15, (i) => vol[i]);
      const inner = [[404, 320, 1], [403, 290], [396, 264], [380, 246], [354, 238], [326, 236], [300, 238], [272, 238], [246, 238], [222, 242, 1], [212, 258], [205, 284], [199, 320, 1]];
      const grey = mix(C.hair, '#b5b0aa', 0.7);
      const sideL = [[170, 340, 1], [176, 290], [190, 256], [210, 238], [216, 254], [208, 286], [204, 336, 1]];
      return {
        front: [{
          d: cap(outer, inner),
          inner: path_(spline(X(sideL)), { fill: grey }) + path_(spline(X(sideL).map(mx)), { fill: grey }) +
            hiArc(6, 215, 268, 11, 0.6) + hiArc(4, 280, 320, 6, 0.45) +
            strands([[[222, 240], [266, 214], [326, 204], [392, 228]], [[226, 230], [276, 200], [340, 190], [398, 214]], [[232, 220], [290, 188], [350, 184], [402, 204]]]),
        }],
        forehead: 236,
      };
    }
    case 'buzz': {
      const outer = arc(F, 5, 168, 372, 11);
      const inner = [[401, 300, 1], [400, 270], [392, 246], [372, 228], [340, 220], [300, 218], [260, 220], [228, 228], [208, 246], [200, 270], [199, 300, 1]];
      const dots = [];
      for (let y = 196, row = 0; y < 300; y += 13, row++) dots.push(`M${r0(CX - 96 * sx + (row % 2) * 6)} ${y}H${r0(CX + 96 * sx)}`);
      const dust = ['M262 206h3', 'M318 196h3', 'M352 214h3', 'M236 232h3', 'M296 228h3', 'M384 246h3', 'M226 262h2'].join('');
      return {
        front: [{
          d: cap(outer, inner),
          fill: mix(C.hair, C.skin, 0.28),
          inner: line(dots.join(''), C.hair, 3, { opacity: 0.55, 'stroke-dasharray': '2 12' }) + line(dust, '#b9b3ad', 4, { 'stroke-linecap': 'round' }) + hiArc(0, 212, 258, 8, 0.35),
        }],
        forehead: 222,
      };
    }
    case 'undercut': {
      const outer = arc(F, 4, 168, 372, 11);
      const inner = [[401, 304, 1], [400, 272], [394, 252], [214, 252], [204, 272], [199, 304, 1]];
      const top = [[214, 254, 1], [204, 218], [198, 182, 1], [226, 190], [232, 146, 1], [262, 170], [280, 124, 1], [302, 160], [330, 118, 1], [344, 160], [374, 134, 1], [380, 176], [408, 166, 1], [398, 208], [392, 248, 1], [372, 238], [350, 234], [326, 240, 1], [306, 230], [284, 238, 1], [264, 230], [240, 242]];
      return {
        front: [
          { d: cap(outer, inner), fill: mix(C.hair, C.skin, 0.42) },
          {
            d: spline(X(top)),
            inner: strands([[[236, 236], [234, 200], [240, 160]], [[280, 230], [284, 180], [284, 140]], [[326, 236], [330, 180], [332, 136]], [[372, 236], [374, 196], [376, 150]]], 2.5, C.hairSh) +
              line(open(X([[228, 220], [246, 178], [268, 150]])), C.hairHi, 7, { opacity: 0.6 }),
          },
        ],
      };
    }
    case 'bob': {
      const back = [[300, 174], [372, 184], [416, 226], [430, 300], [432, 400], [430, 480], [424, 524], [404, 540, 1], [300, 548], [196, 540, 1], [176, 524], [170, 480], [168, 400], [170, 300], [184, 226], [228, 184]];
      const front = [[232, 512, 1], [212, 500], [194, 460], [184, 380], [182, 300], [190, 242], [214, 200], [252, 178], [300, 170], [350, 176], [392, 198], [416, 236], [422, 282], [414, 318, 1], [400, 296], [390, 262], [370, 236], [340, 222], [304, 216], [278, 210], [262, 202, 1], [248, 222], [228, 252], [216, 296], [214, 360], [218, 420], [226, 470]];
      return {
        back: [{ d: spline(X(back)) }],
        front: [{
          d: spline(X(front)),
          inner: hiArc(-2, 200, 250, 12, 0.6) + strands([[[262, 204], [236, 240], [222, 300], [222, 380], [230, 460]], [[262, 202], [320, 196], [380, 214], [410, 250]], [[244, 196], [210, 240], [200, 330], [204, 440]]]),
        }],
      };
    }
    case 'ponytail': {
      const back = [[300, 172], [376, 182], [420, 226], [428, 290], [420, 340], [404, 362], [300, 372], [196, 362], [180, 340], [172, 290], [180, 226], [224, 182]];
      const tail = [[368, 446, 1], [394, 462], [416, 500], [430, 556], [432, 612], [424, 660], [410, 700, 1], [398, 660], [394, 604], [386, 548], [370, 500], [352, 470]];
      const front = [[414, 440, 1], [421, 380], [420, 320], [416, 268], [404, 224], [376, 192], [340, 178], [300, 172], [258, 178], [222, 196], [198, 226], [186, 262], [184, 300], [192, 326, 1], [204, 318], [210, 298], [224, 284], [242, 292, 1], [256, 274], [276, 262], [298, 250], [318, 236], [336, 220], [348, 206, 1], [364, 226], [382, 252], [392, 292], [397, 350], [402, 404]];
      return {
        back: [{ d: spline(X(back)) }],
        over: [{
          d: spline(X(tail)),
          inner: strands([[[372, 470], [400, 540], [410, 620], [408, 680]], [[388, 470], [414, 540], [420, 610]]]) +
            path_(spline(X([[360, 462], [398, 452], [404, 474], [366, 486]])), { fill: C.accent, stroke: INK, 'stroke-width': 3 }),
        }],
        front: [
          {
            d: spline(X(front)),
            inner: hiArc(-2, 205, 255, 12, 0.6) + strands([[[348, 206], [312, 230], [270, 256], [240, 290]], [[348, 206], [330, 194], [300, 186]], [[350, 210], [384, 250], [398, 330], [404, 420]]]),
          },
          { d: spline(X([[206, 276, 1], [196, 330], [194, 392], [202, 444], [214, 474, 1], [208, 430], [207, 372], [212, 312]])), inner: strands([[[202, 300], [200, 380], [208, 450]]], 2, C.hairHi, 0.5) },
        ],
      };
    }
    case 'thinShort': {
      const outer = arc(F, 3, 170, 370, 11);
      const inner = [[400, 296, 1], [399, 264], [390, 236], [370, 214], [340, 204], [300, 202], [260, 204], [230, 214], [210, 236], [201, 264], [200, 296, 1]];
      return {
        front: [{ d: cap(outer, inner), opacity: 0.92, inner: strands([[[262, 206], [258, 192]], [[300, 204], [300, 188]], [[338, 206], [342, 192]], [[228, 220], [220, 206]], [[372, 220], [380, 206]]], 2, C.hairSh, 0.6) }],
        forehead: 206,
      };
    }
    case 'bald': {
      const sideL = [[188, 352, 1], [180, 318], [181, 284], [189, 258], [200, 246, 1], [205, 272], [204, 306], [206, 348, 1]];
      return {
        front: [
          { d: spline(X(sideL)), inner: strands([[[188, 280], [194, 320], [196, 342]]], 2, C.hairSh) },
          { d: spline(X(sideL).map(mx)), inner: strands([[[412, 280], [406, 320], [404, 342]]], 2, C.hairSh) },
        ],
        shine: 1,
        forehead: 200,
      };
    }
    case 'slick': {
      const outer = arc(F, 9, 166, 374, 15, (i) => (i > 4 && i < 10 ? 2 : 0));
      const inner = [[404, 316, 1], [402, 284], [394, 256], [376, 234], [348, 224], [320, 224], [300, 230, 1], [280, 224], [252, 224], [224, 234], [206, 256], [198, 284], [196, 316, 1]];
      return {
        front: [{
          d: cap(outer, inner),
          inner: hiArc(3, 205, 262, 12, 0.7) + hiArc(3, 285, 325, 8, 0.5) +
            strands([[[254, 226], [246, 200], [246, 178]], [[280, 224], [278, 196], [282, 172]], [[320, 224], [324, 196], [322, 172]], [[348, 226], [356, 202], [360, 182]], [[226, 236], [214, 214], [216, 196]], [[376, 236], [388, 216], [388, 200]]], 2.5, C.hairSh, 0.9),
        }],
        forehead: 228,
      };
    }
    case 'shaggy': {
      const outer = arc(F, 20, 160, 380, 23, (i) => (i % 2 ? [8, 1] : 0));
      const inner = [[422, 374, 1], [408, 340], [404, 306], [396, 306, 1], [384, 282], [372, 308, 1], [358, 280], [344, 312, 1], [330, 282], [314, 306, 1], [300, 278], [284, 310, 1], [268, 280], [252, 304, 1], [238, 280], [224, 300, 1], [214, 286], [204, 316], [194, 346], [178, 374, 1]];
      const back = [[180, 330], [176, 400], [196, 458, 1], [216, 446], [236, 476, 1], [262, 462], [300, 486, 1], [338, 462], [364, 476, 1], [384, 446], [404, 458, 1], [424, 400], [420, 330], [300, 300]];
      return {
        back: [{ d: spline(X(back)) }],
        front: [{
          d: cap(outer, inner),
          inner: hiArc(4, 205, 255, 12, 0.5) + strands([[[300, 196], [286, 240], [284, 300]], [[330, 200], [334, 250], [344, 304]], [[262, 206], [250, 250], [252, 298]], [[364, 210], [376, 250], [372, 300]], [[228, 230], [220, 270], [224, 296]]]),
        }],
        browsOver: 1,
      };
    }
    case 'curls': {
      const outer = arc(F, 12, 166, 374, 21, (i) => (i % 2 ? 7 : 0));
      const inner = [[404, 316, 1], [404, 288], [398, 262], [384, 244], [366, 246], [346, 236], [324, 240], [300, 234], [276, 240], [254, 236], [234, 242], [216, 252], [204, 280], [198, 316, 1]];
      // rows of small scallops read as tight curls
      let curls = '';
      for (let y = 188, row = 0; y < 250; y += 14, row++) curls += `M${r0(CX - 112 * sx + (row % 2) * 5)} ${y}q5-8 10 0` + 't10 0'.repeat(22);
      return { front: [{ d: cap(outer, inner), inner: line(curls, C.hairHi, 2.5, { opacity: 0.5 }) }] };
    }
    case 'twists': {
      const outer = arc(F, 18, 166, 374, 27, (i) => (i % 2 ? 9 : 0));
      const inner = [[404, 316, 1], [404, 286], [398, 260], [388, 244], [374, 238], [360, 244], [346, 236], [332, 242], [318, 234], [304, 240], [290, 234], [276, 240], [262, 234], [248, 242], [234, 238], [222, 246], [212, 258], [204, 282], [198, 316, 1]];
      let tw = '';
      for (let x = 206; x < 400; x += 16) {
        const top = 300 - Math.sqrt(Math.max(0, 1 - ((x - CX) / 124) ** 2)) * 140;
        tw += `M${r0(CX + (x - CX) * sx)} ${r0(top + 12)}l5 34`;
      }
      return { front: [{ d: cap(outer, inner), inner: line(tw, C.hairHi, 2.5, { opacity: 0.6, 'stroke-dasharray': '7 4' }) }] };
    }
    case 'fade': {
      const sides = arc(F, 4, 168, 372, 11);
      const sidesIn = [[401, 304, 1], [400, 272], [394, 256], [214, 256], [204, 272], [199, 304, 1]];
      const top = [[212, 268, 1], [205, 236], [210, 204], [226, 182], [246, 168, 1], [262, 164], [280, 150, 1], [300, 152], [322, 144, 1], [342, 152], [364, 154, 1], [380, 168], [396, 186], [405, 214], [402, 264, 1], [388, 246], [376, 258, 1], [362, 238], [346, 254, 1], [330, 236], [312, 252, 1], [296, 236], [278, 250, 1], [262, 236], [246, 250, 1], [230, 240]];
      return {
        front: [
          { d: cap(sides, sidesIn), fill: C.hairSide || mix(C.hair, C.skin, 0.26) },
          { d: spline(X(top)), inner: (C.hairSide ? line(open(X([[214, 250], [250, 236], [300, 238], [350, 236], [392, 252]])), C.hairSide, 9, { opacity: 0.55 }) : '') + hiArc(-2, 212, 262, 9, 0.5) + strands([[[262, 238], [270, 200], [286, 168]], [[296, 240], [306, 196], [320, 160]], [[330, 240], [340, 200], [350, 168]], [[362, 242], [372, 210], [384, 190]], [[232, 244], [234, 214], [248, 186]]]) },
        ],
      };
    }
    case 'spiky': {
      const sp = [0, 0, 0, 4, [14, 1], 4, [17, 1], 4, [18, 1], 4, [15, 1], 4, 0, 0, 0];
      const outer = arc(F, 12, 166, 374, 15, (i) => sp[i]);
      const inner = [[403, 318, 1], [402, 286], [394, 258], [384, 252, 1], [372, 236], [360, 250, 1], [346, 234], [332, 248, 1], [316, 234], [300, 248, 1], [284, 234], [268, 246, 1], [252, 234], [232, 242], [214, 254], [204, 282], [198, 318, 1]];
      return { front: [{ d: cap(outer, inner), fill: 'grad', inner: hiArc(2, 210, 250, 8, 0.4) + strands([[[268, 240], [262, 200], [252, 176]], [[300, 244], [300, 200], [300, 170]], [[332, 244], [340, 200], [348, 176]]]) }] };
    }
    case 'shortBand': {
      const outer = arc(F, 10, 166, 374, 15, (i) => (i > 3 && i < 11 ? 2 : 0));
      const inner = [[403, 318, 1], [402, 286], [394, 260], [378, 244], [356, 240], [340, 248, 1], [324, 238], [300, 242], [278, 238], [262, 248, 1], [246, 240], [222, 246], [208, 262], [200, 288], [198, 318, 1]];
      const band = X([[194, 258, 1], [240, 240], [300, 233], [360, 240], [406, 258, 1], [405, 272, 1], [360, 254], [300, 247], [240, 254], [195, 272, 1]]);
      return {
        front: [
          { d: cap(outer, inner), inner: hiArc(4, 210, 250, 8, 0.45) },
          { d: spline(band), fill: '#26262a', sh: '#0e0e10', off: [0, -3], inner: line(open(X([[200, 262], [300, 239], [400, 262]])), '#8a8a94', 2.5, { opacity: 0.9 }) },
        ],
      };
    }
    case 'scarf': {
      const hair = arc(F, 6, 168, 372, 7);
      const hairIn = [[402, 316, 1], [398, 284], [384, 256], [352, 242], [300, 240], [248, 242], [216, 256], [202, 284], [198, 316, 1]];
      const scarf = [...arc(F, 16, 172, 368, 11), ...X([[410, 318, 1], [402, 288], [388, 260], [366, 242], [336, 232], [300, 230], [264, 232], [234, 242], [212, 260], [198, 288], [190, 318, 1]])];
      const dots = [];
      for (let y = 176, row = 0; y < 330; y += 22, row++) dots.push(`M${r0(CX - 106 * sx + (row % 2) * 11)} ${y}H${r0(CX + 112 * sx)}`);
      const knot = X([[338, 176, 1], [350, 140], [372, 120], [390, 128], [384, 156], [366, 180, 1]]);
      const knot2 = X([[360, 180, 1], [392, 160], [418, 160], [420, 178], [398, 190], [368, 192, 1]]);
      const knotC = X([[344, 176], [362, 164], [378, 172], [376, 192], [356, 198], [342, 190]]);
      const sc = C.scarf;
      const pat = line(dots.join(''), C.scarfDot, 7, { 'stroke-dasharray': '0.1 21.9', opacity: 0.85 });
      return {
        front: [
          { d: cap(hair, hairIn), inner: strands([[[230, 246], [226, 262]], [[372, 248], [378, 264]]]) },
          { d: spline(scarf), fill: sc, inner: pat + line(open(X([[206, 270], [250, 246], [300, 240], [350, 246], [394, 270]])), mix(sc, '#2a1430', 0.3), 3) },
          { d: spline(knot) + spline(knot2), fill: sc, inner: line('M352 150l14-14M392 168l14-4', C.scarfDot, 6, { opacity: 0.85 }) },
          { d: spline(knotC), fill: sc },
        ],
        noCast: 1,
      };
    }
    case 'blond': {
      const outer = arc(F, 10, 166, 374, 17, (i) => (i > 3 && i < 13 ? (i % 2 ? 4 : 1) : 0));
      const inner = [[403, 312, 1], [401, 280], [394, 252], [378, 236], [358, 230], [346, 242, 1], [330, 226], [314, 238, 1], [296, 224], [280, 236, 1], [262, 226], [238, 232], [216, 246], [204, 272], [199, 312, 1]];
      return { front: [{ d: cap(outer, inner), inner: hiArc(3, 205, 262, 12, 0.6) + strands([[[280, 232], [284, 200], [296, 176]], [[314, 234], [322, 200], [336, 180]], [[346, 238], [358, 210], [372, 196]]]) }] };
    }
    case 'manBun': {
      const bun = X([[288, 176], [288, 146], [310, 124], [338, 128], [350, 152], [342, 178], [314, 188]]);
      const outer = arc(F, 8, 166, 374, 11);
      const inner = [[403, 314, 1], [401, 284], [392, 256], [374, 234], [348, 222], [320, 218], [300, 220], [280, 218], [252, 222], [226, 234], [208, 256], [199, 284], [197, 314, 1]];
      const lock = X([[386, 240, 1], [400, 270], [408, 312], [404, 350, 1], [398, 316], [392, 280]]);
      return {
        back: [{ d: spline(bun), inner: strands([[[300, 150], [316, 134], [338, 144]], [[296, 168], [320, 160], [344, 168]]]) }],
        front: [
          { d: cap(outer, inner), inner: hiArc(3, 205, 262, 10, 0.55) + strands([[[252, 224], [262, 196], [292, 178]], [[300, 222], [306, 196], [318, 176]], [[348, 224], [344, 196], [334, 178]], [[226, 236], [232, 206], [258, 186]]]) },
          { d: spline(lock) },
        ],
      };
    }
    case 'lowBun': {
      // a low bun is hidden from the front: show the pulled-back mass behind the ears instead
      const backH = [[300, 176], [384, 190], [418, 240], [426, 310], [422, 380], [404, 432], [364, 466], [300, 476], [236, 466], [196, 432], [178, 380], [174, 310], [182, 240], [216, 190]];
      const outer = arc(F, 12, 160, 380, 13);
      const inner = [[414, 350, 1], [404, 318], [398, 286], [390, 258], [372, 234], [346, 220], [320, 214], [300, 218, 1], [280, 214], [254, 220], [228, 234], [210, 258], [202, 286], [196, 318], [186, 350, 1]];
      const grey = mix(C.hair, '#cfc9c2', 0.7);
      return {
        back: [{ d: spline(X(backH)), inner: strands([[[196, 360], [204, 420], [236, 456]], [[404, 360], [396, 420], [364, 456]]]) }],
        front: [{
          d: cap(outer, inner),
          inner: hiArc(5, 205, 255, 11, 0.5) +
            strands([[[300, 218], [270, 196], [230, 214], [208, 250]], [[300, 218], [330, 196], [370, 214], [392, 250]], [[300, 218], [300, 188]]]) +
            strands([[[206, 300], [204, 262], [218, 232]], [[214, 300], [214, 266], [230, 240]], [[394, 300], [396, 262], [382, 232]], [[386, 300], [386, 266], [370, 240]]], 3, grey, 0.95),
        }],
      };
    }
    default:
      throw new Error('unknown hair style ' + name);
  }
}

// ---------------------------------------------------------------- facial features

function eyeSvg(ctx, o) {
  const { cx, cy, dir, w } = o;
  if (o.closed) {
    let s = line(`M${P1([cx - w * 0.95, cy + 5])}Q${P1([cx, cy - 16])} ${P1([cx + w * 0.95, cy + 5])}`, INK, o.lidW + 3);
    if (o.lash) s += line(`M${P1([cx + dir * w * 0.92, cy + 3])}l${r1(dir * 8)} -3`, INK, 3.5);
    return s;
  }
  const ht = o.ht * o.open;
  const hb = o.hb * o.hbK;
  const ix = cx - dir * w;
  const ox = cx + dir * w;
  const iy = cy + 3 + o.tin * 0.35;
  const oy = cy - 1 + o.tout * 0.6;
  const u1 = [ix + dir * w * 0.42, cy - ht * 1.33 + o.tin];
  const u2 = [ox - dir * w * 0.38, cy - ht * 1.33 + o.tout];
  const l1 = [ox - dir * w * 0.32, cy + hb * 1.33 - o.smile];
  const l2 = [ix + dir * w * 0.38, cy + hb * 1.33 - o.smile * 0.8];
  const upper = `M${P1([ix, iy])}C${P1(u1)} ${P1(u2)} ${P1([ox, oy])}`;
  const lower = `M${P1([ox, oy])}C${P1(l1)} ${P1(l2)} ${P1([ix, iy])}`;
  const shape = upper + lower.replace(/^M[^C]*/, '') + 'Z';
  const id = ctx.clip(shape);
  const icx = cx + o.gx;
  const icy = cy + o.gy + 1;
  const ir = o.irisR;
  const pr = 5 * o.pupil;
  let s = `<g clip-path="url(#${id})"><rect x="${r0(cx - w - 2)}" y="${r0(cy - 30)}" width="${r0(2 * w + 4)}" height="60" fill="${WHITE}"/>`;
  s += `<circle cx="${r1(icx)}" cy="${r1(icy)}" r="${r1(ir)}" fill="${o.iris}"/>`;
  s += `<ellipse cx="${r1(icx)}" cy="${r1(icy + ir * 0.48)}" rx="${r1(ir * 0.72)}" ry="${r1(ir * 0.36)}" fill="${o.irisHi}"/>`;
  s += `<circle cx="${r1(icx)}" cy="${r1(icy)}" r="${r1(pr)}" fill="${INK}"/>`;
  s += line(upper, o.lidSh, 8, { opacity: 0.55 });
  s += `<circle cx="${r1(icx - ir * 0.35)}" cy="${r1(icy - ir * 0.4)}" r="${r1(ir * 0.3)}" fill="#fff"/>`;
  s += `<circle cx="${r1(icx + ir * 0.4)}" cy="${r1(icy + ir * 0.32)}" r="${r1(ir * 0.14)}" fill="#fff" opacity=".8"/>`;
  s += '</g>';
  s += line(lower, o.lowLid, 2.5, { opacity: 0.85 });
  // upper lid: a tapered filled band, thickest toward the outer corner
  const t = o.lidW;
  const wing = o.lash ? [dir * 9, -6] : [dir * 2, -1];
  const O2 = [ox + wing[0], oy - t * 0.7 + wing[1]];
  const u2b = [u2[0], u2[1] - t * 1.1];
  const u1b = [u1[0], u1[1] - t * 0.5];
  s += path_(`${upper}L${P1(O2)}C${P1(u2b)} ${P1(u1b)} ${P1([ix, iy - 1.5])}Z`, { fill: INK, stroke: INK, 'stroke-width': 2.5 });
  if (o.lash) s += line(`M${P1([ox - dir * 5, oy - ht * 0.75 - t * 0.6])}l${r1(dir * 7)} -6`, INK, 3);
  if (o.lash > 1) {
    s += line(`M${P1([ox + dir * 3, oy - t * 0.5])}l${r1(dir * 9)} -2M${P1([ox - dir * 13, oy - ht * 1.02 - t * 0.6])}l${r1(dir * 4)} -7`, INK, 3);
    s += line(`M${P1([ox - dir * 3, oy + 3])}l${r1(dir * 6)} 3`, INK, 2.5, { opacity: 0.8 });
  }
  if (o.crease) {
    const cy2 = cy - ht * 1.05 - 8 + (o.tin + o.tout) * 0.4;
    s += line(`M${P1([ix + dir * w * 0.25, cy2 + 6 + o.tin * 0.4])}Q${P1([cx, cy2 - 4])} ${P1([ox - dir * 1, oy - 7])}`, o.crease, 2.2, { opacity: 0.8 });
  }
  return s;
}

function browSvg(o) {
  const { cx, dir, by, t } = o;
  const [inDy, outDy, arch, inShift] = o.e;
  const x0 = cx - dir * (25 - inShift);
  const x1 = cx + dir * 30;
  const y0 = by + inDy;
  const y1 = by + outDy + 4;
  const mxp = (x0 + x1) / 2;
  const myp = (y0 + y1) / 2 - (o.arch + arch) - 3;
  const t1 = t * 0.42;
  const d =
    `M${P1([x0, y0 - t / 2])}Q${P1([mxp, myp - t * 0.62])} ${P1([x1, y1 - t1 / 2])}` +
    `L${P1([x1 + dir * 2, y1 + t1 / 2])}Q${P1([mxp, myp + t * 0.42])} ${P1([x0, y0 + t / 2])}Z`;
  return path_(d, { fill: o.color, stroke: o.color, 'stroke-width': 2, opacity: o.opacity });
}

function noseSvg(n, C, ny) {
  const w = n.w;
  const top = n.long ? 334 : 342;
  let s = line(`M${P1([CX + 4, top])}Q${P1([CX + w * 0.75, ny - 26])} ${P1([CX + w * 0.85, ny - 10])}`, C.skinSh, 4, { opacity: 0.9 });
  s += line(`M${P1([CX + w * 0.8, ny - 10])}Q${P1([CX + w + 5, ny])} ${P1([CX + w * 0.35, ny + 3])}`, C.skinLn, 3.2);
  s += line(`M${P1([CX - w * 0.35, ny + 3])}Q${P1([CX - w - 3, ny + 1])} ${P1([CX - w * 0.85, ny - 8])}`, C.skinLn, 2.6, { opacity: 0.85 });
  s += `<ellipse cx="${CX + 2}" cy="${r1(ny + 7)}" rx="${r1(w * 0.9)}" ry="3.5" fill="${C.skinSh}" opacity=".7"/>`;
  s += line(`M${P1([CX - 4, top + 10])}L${P1([CX - 4, ny - 16])}`, C.skinHi, 3.5, { opacity: 0.55 });
  if (n.broad) s += line(`M${P1([CX - w * 0.2, ny + 4])}Q${CX} ${r1(ny + 6)} ${P1([CX + w * 0.2, ny + 4])}`, C.skinLn, 2.4, { opacity: 0.6 });
  return s;
}

function mouthSvg(M, m, C, my) {
  const [type, s] = M;
  const w = m.w + 2;
  const lip = C.lipLine;
  const lw = m.thin ? 4.4 : 5.4;
  const lowerLip = (y, ww = w * 0.45) => line(`M${P1([CX - ww, y])}Q${CX} ${r1(y + 4)} ${P1([CX + ww, y])}`, C.skinSh, 3, { opacity: 0.85 });
  const lipsTint = (y) =>
    m.lips
      ? `<ellipse cx="${CX}" cy="${r1(y)}" rx="${r1(w * 0.62)}" ry="4.5" fill="${C.lip}" opacity=".75"/>` +
        (m.gloss ? `<ellipse cx="${CX + 4}" cy="${r1(y + 1)}" rx="4" ry="1.6" fill="#fff" opacity=".6"/>` : '')
      : '';
  const interior = (d, teeth, tongue) => {
    let out = path_(d, { fill: MOUTH_IN });
    if (teeth) out += path_(teeth, { fill: '#fbf7f2' });
    if (tongue) out += tongue;
    return out + line(d, INK, 4);
  };
  switch (type) {
    case 'smile': {
      const c = s;
      const y0 = my - 6 * c;
      return (
        lipsTint(my + 8) +
        line(`M${P1([CX - w * 1.05, y0])}Q${CX} ${r1(my + 14 * c)} ${P1([CX + w * 1.05, y0])}`, lip, lw) +
        line(`M${P1([CX - w * 1.12, y0 + 3])}l-3 -5M${P1([CX + w * 1.12, y0 + 3])}l3 -5`, lip, 2.5, { opacity: c > 0.5 ? 0.8 : 0.4 }) +
        lowerLip(my + 12 + 4 * c)
      );
    }
    case 'laugh': {
      const ww = w * 1.25;
      const d = `M${P1([CX - ww, my - 6])}Q${CX} ${r1(my + 2)} ${P1([CX + ww, my - 6])}Q${CX} ${r1(my + 44)} ${P1([CX - ww, my - 6])}Z`;
      const teeth = `M${P1([CX - ww + 4, my - 5])}Q${CX} ${r1(my + 3)} ${P1([CX + ww - 4, my - 5])}L${P1([CX + ww - 9, my + 4])}Q${CX} ${r1(my + 12)} ${P1([CX - ww + 9, my + 4])}Z`;
      const tongue = `<ellipse cx="${CX}" cy="${r1(my + 22)}" rx="${r1(ww * 0.55)}" ry="7" fill="#c9545e"/>`;
      return interior(d, teeth, tongue);
    }
    case 'frown': {
      const c = s;
      const ww = w * 0.85;
      return (
        lipsTint(my + 7) +
        line(`M${P1([CX - ww, my + 6 * c])}Q${CX} ${r1(my - 9 * c)} ${P1([CX + ww, my + 6 * c])}`, lip, lw) +
        lowerLip(my + 11, w * 0.35)
      );
    }
    case 'clench': {
      const ww = w * 1.05;
      const d = `M${P1([CX - ww, my - 2])}Q${CX} ${r1(my - 9)} ${P1([CX + ww, my - 2])}L${P1([CX + ww - 3, my + 8])}Q${CX} ${r1(my + 10)} ${P1([CX - ww + 3, my + 8])}Z`;
      return (
        path_(d, { fill: '#fbf7f2' }) +
        line(`M${P1([CX - ww + 3, my + 3])}Q${CX} ${r1(my + 1)} ${P1([CX + ww - 3, my + 3])}M${CX - 8} ${r1(my - 4)}v12M${CX + 8} ${r1(my - 4)}v12`, '#b9aeb0', 2) +
        line(d, INK, 4)
      );
    }
    case 'tight': {
      return (
        line(`M${P1([CX - w * 0.9, my + 2])}Q${CX} ${r1(my - 1)} ${P1([CX + w * 0.9, my + 2])}`, lip, lw + 0.5) +
        line(`M${P1([CX - w * 0.95, my - 1])}l-2 5M${P1([CX + w * 0.95, my - 1])}l2 5`, lip, 2.4) +
        lowerLip(my + 10, w * 0.35)
      );
    }
    case 'o': {
      const rx = 7 + 5 * s;
      const ry = 6 + 9 * s;
      const cy = my + 2 + 3 * s;
      const d = `M${P1([CX - rx, cy])}A${r1(rx)} ${r1(ry)} 0 1 0 ${P1([CX + rx, cy])}A${r1(rx)} ${r1(ry)} 0 1 0 ${P1([CX - rx, cy])}Z`;
      const tongue = s > 0.7 ? `<ellipse cx="${CX}" cy="${r1(cy + ry * 0.55)}" rx="${r1(rx * 0.6)}" ry="${r1(ry * 0.3)}" fill="#c9545e"/>` : '';
      return interior(d, null, tongue);
    }
    case 'wavy': {
      const a = 6 * s;
      return (
        lipsTint(my + 8) +
        line(`M${P1([CX - w, my + 2])}C${P1([CX - w * 0.6, my - a])} ${P1([CX - w * 0.25, my - a])} ${P1([CX, my + 1])}S${P1([CX + w * 0.6, my + 2 + a * 1.2])} ${P1([CX + w, my - 1])}`, lip, lw) +
        lowerLip(my + 12, w * 0.35)
      );
    }
    case 'side': {
      const c = s;
      return (
        lipsTint(my + 8) +
        line(`M${P1([CX - w * 0.75, my + 2 * c])}Q${P1([CX + w * 0.3, my + 5 * c])} ${P1([CX + w * 1.1, my - 5 * c])}`, lip, lw) +
        line(`M${P1([CX + w * 1.12, my - 9 * c])}q4 4 1 ${r1(10 * c)}`, lip, 2.5, { opacity: 0.8 }) +
        lowerLip(my + 11, w * 0.32)
      );
    }
    case 'openSmall': {
      const ww = w * (0.45 + 0.2 * s);
      const hh = 4 + 8 * s;
      const d = `M${P1([CX - ww, my + 1])}Q${CX} ${r1(my - 3)} ${P1([CX + ww, my + 1])}Q${CX} ${r1(my + hh + 3)} ${P1([CX - ww, my + 1])}Z`;
      return interior(d) + lowerLip(my + hh + 8, w * 0.32);
    }
    default: {
      return (
        lipsTint(my + 8) +
        line(`M${P1([CX - w, my])}Q${CX} ${r1(my + 3)} ${P1([CX + w, my])}`, lip, lw) +
        lowerLip(my + 11)
      );
    }
  }
}

function ageSvg(A, F, C, ny, my, eyes) {
  if (!A) return '';
  let s = '';
  const ln = C.skinLn;
  const top = A.forehead ? A.top : 0;
  if (A.forehead && top) {
    for (let i = 0; i < A.forehead; i++) {
      const y = 274 - i * 11;
      if (y < top + 8) break;
      const ww = 34 + i * 8;
      s += line(`M${CX - ww} ${y + 2}Q${CX} ${y - 5} ${CX + ww} ${y + 2}`, ln, A.deep ? 2.6 : 2, { opacity: A.deep ? 0.75 : 0.5 });
    }
  }
  if (A.crow) {
    for (const e of eyes) {
      const ox = e.cx + e.dir * (e.w + 5);
      s += line(`M${r1(ox)} ${EYE_Y - 3}l${r1(e.dir * 9)} -5M${r1(ox)} ${EYE_Y + 3}l${r1(e.dir * 10)} 2`, ln, 2, { opacity: 0.55 * A.crow });
    }
  }
  if (A.under) {
    for (const e of eyes) {
      s += line(`M${r1(e.cx - e.w * 0.7)} ${EYE_Y + 16}Q${r1(e.cx)} ${EYE_Y + 22} ${r1(e.cx + e.w * 0.7)} ${EYE_Y + 16}`, ln, 2, { opacity: 0.4 * A.under });
    }
  }
  if (A.naso) {
    const o = 0.45 * A.naso;
    s += line(`M${CX - 24} ${ny - 4}Q${CX - 40} ${ny + 20} ${CX - 32} ${my + 8}`, ln, 2.4, { opacity: o });
    s += line(`M${CX + 24} ${ny - 4}Q${CX + 40} ${ny + 20} ${CX + 32} ${my + 8}`, ln, 2.4, { opacity: o });
  }
  if (A.hollow) {
    s += line(`M${CX - F.hwC + 18} ${ny - 6}Q${CX - F.hwC + 30} ${ny + 26} ${CX - F.hwC + 34} ${ny + 46}`, C.skinSh, 4, { opacity: 0.6 });
    s += line(`M${CX + F.hwC - 18} ${ny - 6}Q${CX + F.hwC - 30} ${ny + 26} ${CX + F.hwC - 34} ${ny + 46}`, C.skinSh, 4, { opacity: 0.8 });
  }
  if (A.cheekbone) {
    s += line(`M${CX - F.hwC + 20} ${ny - 14}Q${CX - F.hwC + 40} ${ny + 4} ${CX - F.hwC + 44} ${ny + 12}`, C.skinSh, 3.5, { opacity: 0.55 });
    s += line(`M${CX + F.hwC - 20} ${ny - 14}Q${CX + F.hwC - 40} ${ny + 4} ${CX + F.hwC - 44} ${ny + 12}`, C.skinSh, 3.5, { opacity: 0.75 });
  }
  return s;
}

/** Jaw region for stubble and beards; the mouth is cut out with evenodd. */
function beardD(F, grow, my, mw) {
  const g2 = grow;
  // mustache across the top, cheek line down to the mouth corners, then the jaw
  const right = [
    [CX, my - 16],
    [CX + 20, my - 16],
    [CX + 36, my - 10],
    [CX + 48, my],
    [CX + F.hwJ - 20, my - 12],
    [CX + F.hwC - 12, 374],
    [CX + F.hwC - 1, 338, 1],
    [CX + F.hwC + g2 * 0.3, 382],
    [CX + F.hwJ + g2, F.jawY + g2 * 0.6],
    [CX + F.chinW + (F.hwJ - F.chinW) * 0.45 + g2 * 0.6, F.chinY - 15 + g2],
    [CX + F.chinW, F.chinY - 3 + g2 * 1.4],
    [CX, F.chinY + g2 * 1.5],
  ];
  const loop = spline(symLoop(right));
  const rx = mw + 4;
  const hole = `M${CX - rx} ${r0(my + 2)}a${rx} 8 0 1 0 ${rx * 2} 0a${rx} 8 0 1 0 ${-rx * 2} 0z`;
  return loop + hole;
}

// ---------------------------------------------------------------- body & outfits

function torsoRight(G) {
  const { S, N } = G;
  const p = [
    [CX + N + 6, 526, 1],
    [CX + N + 34, 546],
    [CX + S * 0.62, G.fem ? 574 : 567],
    [CX + S - 24, G.fem ? 600 : 590],
    [CX + S - 8, G.fem ? 632 : 624],
    [CX + S - 22, 680],
    [CX + G.chest + 2, 736],
  ];
  if (G.bust) p.push([CX + G.chest + 10 * G.bust, 796], [CX + G.chest - 10, 858]);
  else p.push([CX + G.chest, 806]);
  if (G.belly) p.push([CX + G.waist + 8, 905], [CX + G.waist + 6, 975]);
  else p.push([CX + G.waist, 940]);
  if (G.tuck) p.push(G.belly ? [CX + G.waist - 20, G.belt + 12, 1] : [CX + G.waist + 2, G.belt + 40, 1]);
  else p.push([CX + (G.waist + G.hemW) / 2 + 3, (940 + G.hem) / 2 + 14], [CX + G.hemW, G.hem, 1]);
  return p;
}
function torsoD(G, neckline) {
  const R = torsoRight(G);
  const end = R[R.length - 1];
  return spline([...R, [CX, end[1] + (G.tuck ? 0 : 7)], ...R.slice().reverse().map(mx), ...neckline]);
}
const crewPts = (G, dip) => [[CX - G.N * 0.55, 526 + dip * 0.8], [CX, 526 + dip], [CX + G.N * 0.55, 526 + dip * 0.8]];
const veePts = (y) => [[CX, y, 1]];
const crewCurve = (G, dip, dy = 0) => `M${CX - G.N - 6} ${526 + dy}Q${CX} ${r0(526 + dip * 2 + dy)} ${CX + G.N + 6} ${526 + dy}`;

function leaf(ctx, pts, fill, sh, glow) {
  if (!glow) return flat(ctx, spline(pts) + spline(pts.map(mx)), fill, sh, { sw: 3.5, stop: 0.78 });
  return cel(ctx, spline(pts), fill, sh, { off: [-6, -4], sw: 3.5, glow }) + cel(ctx, spline(pts.map(mx)), fill, sh, { off: [-6, -4], sw: 3.5, glow });
}
const LEAF = {
  open: (N) => [[CX + N - 6, 494, 1], [CX + N + 22, 504], [CX + N + 44, 538], [CX + N + 56, 568, 1], [CX + 20, 622, 1], [CX + N * 0.4, 566], [CX + N, 524]],
  wide: (N) => [[CX + N - 6, 494, 1], [CX + N + 26, 504], [CX + N + 56, 540], [CX + N + 76, 572, 1], [CX + 28, 640, 1], [CX + N * 0.5, 580], [CX + N, 526]],
  small: (N) => [[CX + N - 6, 494, 1], [CX + N + 20, 502], [CX + N + 36, 534], [CX + N + 42, 560, 1], [CX + 12, 600, 1], [CX + N * 0.3, 556], [CX + N, 522]],
  closed: (N) => [[CX + N - 4, 494, 1], [CX + N + 18, 502], [CX + N + 28, 532], [CX + N + 30, 552, 1], [CX + 5, 578, 1], [CX + 2, 550], [CX + N * 0.5, 528]],
  polo: (N) => [[CX + N - 10, 466, 1], [CX + N + 26, 470, 1], [CX + N + 42, 534], [CX + N + 48, 556, 1], [CX + 16, 592, 1], [CX + N * 0.4, 560], [CX + N - 2, 516]],
};
const collarBack = (ctx, G, fill, top = 488) =>
  flat(ctx, spline([[CX - G.N - 8, 534, 1], [CX - G.N - 4, top + 6], [CX, top], [CX + G.N + 4, top + 6], [CX + G.N + 8, 534, 1]]), fill, mix(fill, '#000', 0.25), { sw: 3.5 });
const innerBack = (G, fill) =>
  path_(spline([[CX - G.N - 10, 540, 1], [CX - G.N - 6, 508], [CX + G.N + 6, 508], [CX + G.N + 10, 540, 1]]), { fill, stroke: INK, 'stroke-width': 3.5 });

function pocket(x, y, sh, flap, btn) {
  let s = line(`M${x - 30} ${y}h60v58q0 8-8 8h-44q-8 0-8-8z`, sh, 3);
  if (flap) s += path_(`M${x - 32} ${y - 2}h64v14l-32 8-32-8z`, { fill: flap, stroke: sh, 'stroke-width': 3 }) + (btn ? `<circle cx="${x}" cy="${y + 14}" r="3.5" fill="${btn}"/>` : '');
  return s;
}
function buttons(x, ys, fill) {
  const d = ys.map((y) => `M${r0(x)} ${y}h0`).join('');
  return line(d, INK, 13) + line(d, fill, 9);
}
function whistle(x, y, body, cord, G) {
  const L = CX - G.N - 2;
  const R = CX + G.N + 2;
  let s = line(`M${L} 520Q${CX - 30} 640 ${x - 6} ${y - 8}M${R} 520Q${CX + 30} 630 ${x - 2} ${y - 10}`, cord, 4);
  s += path_(`M${x - 18} ${y - 16}l16 -6 8 12 -16 6z`, { fill: body, stroke: INK, 'stroke-width': 3 });
  s += `<circle cx="${x + 6}" cy="${y + 6}" r="13" fill="${body}" stroke="${INK}" stroke-width="3.5"/>`;
  s += `<circle cx="${x + 3}" cy="${y + 2}" r="4" fill="#fff" opacity=".55"/>`;
  return s;
}

/** Returns { back, torso: {d, fill, inner}, front, acc } */
function outfit(ctx, G, C, kind, extras) {
  const { S, N } = G;
  const main = C.main;
  const sh = C.mainSh;
  const hi = C.mainHi;
  const acc = C.accent;
  const out = { back: '', under: '', front: '', acc: '', inner: '' };
  const fold = (d) => line(d, sh, 3, { opacity: 0.8 });
  // arms are drawn as limbs (armSvg), so the torso carries no sleeve folds
  const armFolds = '';
  const HEM = G.tuck ? G.belt + 40 : G.hem;
  const castSh = `<ellipse cx="${CX + 8}" cy="548" rx="${N + 36}" ry="26" fill="${sh}" opacity=".8"/>`;
  let neckline;

  const shirt = (style, opts = {}) => {
    out.back += collarBack(ctx, G, opts.collar || mix(main, '#2a1430', 0.12), style === 'polo' ? 466 : 488);
    const depth = { open: 606, wide: 624, small: 582, closed: 556, polo: 584 }[style];
    neckline = style === 'closed' ? crewPts(G, 30) : veePts(depth);
    out.inner += castSh + armFolds + line(`M${CX + 4} ${depth}L${CX + 6} ${HEM}`, sh, 3);
    out.front += leaf(ctx, LEAF[style](N), opts.collar || main, sh, style === 'polo' ? ctx.glowBody : null);
    if (opts.buttons !== false) out.front += buttons(CX + 10, style === 'closed' ? [566, 640, 720, 800, 880, 960].filter((y) => y < HEM - 24) : [depth + 30, depth + 100, depth + 170, depth + 240, depth + 310, depth + 380].filter((y) => y < HEM - 24), opts.btn || hi);
  };

  switch (kind) {
    case 'officeShirt':
      shirt('open');
      out.inner += pocket(CX + S * 0.42, 650, sh);
      break;
    case 'workShirt':
      shirt('open', { btn: C.accent });
      out.inner += pocket(CX + S * 0.42, 652, sh, main, acc) + pocket(CX - S * 0.42, 652, sh, main, acc);
      break;
    case 'mechanicShirt':
      shirt('small', { btn: acc });
      out.inner += pocket(CX + S * 0.42, 656, sh, main, acc) + pocket(CX - S * 0.42, 656, sh, main, acc) +
        path_(`M${CX - S * 0.42 - 26} 620h52v20h-52z`, { fill: acc, stroke: INK, 'stroke-width': 2.5 }) +
        line(`M${CX - S * 0.42 - 18} 630h30`, mix(acc, INK, 0.4), 3);
      break;
    case 'shortSleeve':
      shirt('small', { btn: mix(main, '#c8c4bc', 0.5) });
      out.inner += pocket(CX + S * 0.42, 648, sh);
      break;
    case 'buttonedShirt':
      shirt('closed', { btn: mix(main, '#ffffff', 0.4) });
      out.inner += pocket(CX + S * 0.42, 650, sh);
      break;
    case 'tieShirt': {
      shirt('open', { buttons: false });
      const tie = mix(acc, '#2a1430', 0.1);
      out.front =
        flat(ctx, `M${CX - 10} 614L${CX + 10} 614L${CX + 34} ${G.belt - 74}L${CX + 2} ${G.belt - 30}L${CX - 30} ${G.belt - 74}Z`, tie, mix(tie, '#000', 0.3), { sw: 3.5 }) +
        line(`M${CX - 4} 640L${CX + 18} ${G.belt - 80}`, mix(tie, '#fff', 0.25), 3, { opacity: 0.6 }) +
        flat(ctx, `M${CX - 16} 590L${CX + 16} 590L${CX + 11} 616L${CX - 11} 616Z`, tie, mix(tie, '#000', 0.3), { sw: 3.5 }) +
        out.front;
      break;
    }
    case 'polo':
      shirt('polo', { buttons: false });
      out.inner += line(`M${CX - 12} 584v70h24v-70`, sh, 3) + buttons(CX, [608, 640], acc);
      break;
    case 'floralShirt': {
      shirt('wide', { btn: acc });
      const fl = [[110, 646], [204, 716], [140, 800], [398, 700], [476, 626], [494, 770], [356, 808], [212, 604], [424, 586], [118, 930], [236, 870], [176, 1010], [262, 1060], [384, 880], [470, 960], [350, 1000], [440, 1060], [86, 1060]];
      let petals = '';
      let centres = '';
      for (const [x, y] of fl) {
        for (let i = 0; i < 5; i++) {
          const a = (i * 72 + (x % 40)) * (Math.PI / 180);
          petals += `M${r0(x + Math.cos(a) * 14)} ${r0(y + Math.sin(a) * 14)}h0`;
        }
        centres += `M${x} ${y}h0`;
      }
      out.inner += line(petals, acc, 21, { opacity: 0.85 }) + line(centres, mix(main, '#000', 0.2), 11);
      break;
    }
    case 'jersey': {
      neckline = veePts(588);
      out.back += innerBack(G, mix(main, '#000', 0.35));
      out.inner += castSh + armFolds + line(`M${CX - N - 6} 526L${CX} 588L${CX + N + 6} 526`, acc, 9);
      break;
    }
    case 'gkJersey': {
      neckline = crewPts(G, 26);
      out.back += innerBack(G, mix(acc, '#000', 0.2));
      const yoke = `M${CX + N + 20} 536L${CX + S + 20} 600L${CX + S + 20} 660L${CX + N + 40} 580Z`;
      out.inner += castSh + path_(yoke, { fill: acc, opacity: 0.85 }) +
        path_(`M${CX - N - 20} 536L${CX - S - 20} 600L${CX - S - 20} 660L${CX - N - 40} 580Z`, { fill: acc, opacity: 0.85 }) + armFolds +
        line(crewCurve(G, 26, 4), acc, 10);
      break;
    }
    case 'trainingTop': {
      neckline = crewPts(G, 24);
      out.back += innerBack(G, mix(acc, '#000', 0.2));
      const rag = (s) => `M${CX + s * (N + 10)} 528L${CX + s * (S + 30)} 590L${CX + s * (S + 30)} 760L${CX + s * (S - 60)} 680Z`;
      out.inner += castSh + path_(rag(1) + rag(-1), { fill: acc }) + line(`M${CX + N + 10} 528L${CX + S - 60} 680M${CX - N - 10} 528L${CX - S + 60} 680`, INK, 3) +
        line(crewCurve(G, 24, 4), acc, 10);
      break;
    }
    case 'blackTee':
    case 'whiteTee':
    case 'oliveTee': {
      const dip = kind === 'oliveTee' ? 38 : 26;
      neckline = crewPts(G, dip);
      out.back += innerBack(G, mix(main, '#000', 0.35));
      const band = kind === 'blackTee' ? acc : mix(main, '#2a1430', 0.12);
      out.inner += castSh + armFolds + line(crewCurve(G, dip, 4), band, kind === 'blackTee' ? 6 : 9);
      if (kind === 'blackTee') out.inner += fold(`M${CX - 70} 660Q${CX - 30} 676 ${CX - 4} 664M${CX + 70} 660Q${CX + 30} 676 ${CX + 4} 664`);
      if (kind === 'oliveTee') out.inner += fold(`M${CX - 40} 700Q${CX - 10} 740 ${CX - 30} 800M${CX + 70} 900Q${CX + 40} 960 ${CX + 60} 1030M${CX - 110} 960Q${CX - 90} 1010 ${CX - 100} 1060`);
      if (extras.includes('smudge')) out.inner += `<ellipse cx="${CX - 70}" cy="690" rx="26" ry="12" fill="${mix(acc, main, 0.35)}" opacity=".45" transform="rotate(-20 ${CX - 70} 690)"/><ellipse cx="${CX - 52}" cy="706" rx="12" ry="6" fill="${acc}" opacity=".3"/>`;
      break;
    }
    case 'hoodie':
    case 'greyHoodie': {
      neckline = crewPts(G, 30);
      const hood = spline([[CX - N - 74, 600, 1], [CX - N - 58, 520], [CX - N - 30, 480], [CX, 470], [CX + N + 30, 480], [CX + N + 58, 520], [CX + N + 74, 600, 1]]);
      out.back += cel(ctx, hood, mix(main, '#2a1430', 0.12), mix(main, '#000', 0.35), { glow: ctx.glowBody });
      out.back += innerBack(G, mix(main, '#000', 0.4));
      const str = kind === 'hoodie' ? mix(main, '#ffffff', 0.62) : acc;
      out.inner += castSh + armFolds + line(crewCurve(G, 30, 4), sh, 10);
      out.front += line(`M${CX - 18} 560Q${CX - 24} 610 ${CX - 20} 668M${CX + 18} 560Q${CX + 26} 620 ${CX + 24} 680`, str, 5) +
        line(`M${CX - 20} 668v14M${CX + 24} 680v14`, mix(str, INK, 0.5), 7);
      const pw = G.waist - 26;
      out.inner += path_(`M${CX - pw + 20} 930L${CX + pw - 20} 930L${CX + pw} 1040L${CX - pw} 1040Z`, { fill: mix(main, '#000', 0.08), stroke: sh, 'stroke-width': 3.5 }) +
        line(`M${CX - pw + 20} 930Q${CX - pw + 4} 990 ${CX - pw + 24} 1040M${CX + pw - 20} 930Q${CX + pw - 4} 990 ${CX + pw - 24} 1040`, INK, 3.5) +
        path_(`M${CX - G.hemW - 10} ${HEM - 30}Q${CX} ${HEM - 22} ${CX + G.hemW + 10} ${HEM - 30}L${CX + G.hemW + 10} ${HEM + 10}L${CX - G.hemW - 10} ${HEM + 10}Z`, { fill: mix(main, '#000', 0.16) }) +
        line(`M${CX - G.hemW - 10} ${HEM - 30}Q${CX} ${HEM - 22} ${CX + G.hemW + 10} ${HEM - 30}`, INK, 3);
      out.ownHem = 1;
      break;
    }
    case 'trackJacket':
    case 'coachJacket': {
      neckline = veePts(566);
      out.back += collarBack(ctx, G, mix(main, '#000', 0.15), 480);
      const st = acc;
      const band = spline([[CX + N + 6, 484, 1], [CX + N + 10, 530, 1], [CX + 6, 568, 1], [CX + 4, 540, 1]]);
      out.inner += castSh + armFolds + line(`M${CX + 3} 566L${CX + 3} ${HEM}`, kind === 'coachJacket' ? acc : mix(main, '#c8c4bc', 0.5), 3.5, { 'stroke-dasharray': '3 3' });
      if (kind === 'trackJacket') {
        out.inner += line(`M${CX + N + 18} 540Q${CX + S * 0.7} 556 ${CX + S - 2} 640M${CX + N + 30} 556Q${CX + S * 0.66} 572 ${CX + S - 14} 650`, st, 7) +
          line(`M${CX - N - 18} 540Q${CX - S * 0.7} 556 ${CX - S + 2} 640M${CX - N - 30} 556Q${CX - S * 0.66} 572 ${CX - S + 14} 650`, st, 7);
      } else {
        out.inner += `<circle cx="${CX + S * 0.45}" cy="626" r="9" fill="${acc}"/>`;
      }
      out.front += flat(ctx, band + spline([[CX - N - 6, 484, 1], [CX - 4, 540, 1], [CX - 6, 568, 1], [CX - N - 10, 530, 1]]), main, sh, { sw: 3.5 });
      if (kind === 'coachJacket') out.front += line(`M${CX + N + 6} 486L${CX + 4} 540M${CX - N - 6} 486L${CX - 4} 540`, acc, 3);
      out.front += path_(`M${CX - 4} 572h10v18h-10z`, { fill: kind === 'coachJacket' ? acc : '#c9ced4', stroke: INK, 'stroke-width': 2.5 });
      break;
    }
    case 'blazer':
    case 'suit': {
      const vy = kind === 'blazer' ? 700 : 724;
      neckline = veePts(vy);
      const shirtC = acc;
      const shirtSh = mix(acc, '#2a1430', 0.22);
      if (kind === 'blazer') {
        out.under = cel(ctx, spline([[CX - N - 8, 526, 1], [CX - N * 0.4, 546], [CX, 552], [CX + N * 0.4, 546], [CX + N + 8, 526, 1], [CX + 84, 760, 1], [CX - 84, 760, 1]]), shirtC, shirtSh, { off: [-8, -6] }) +
          line(crewCurve(G, 13, 3), mix(acc, '#2a1430', 0.12), 5);
      } else {
        out.under = cel(ctx, spline([[CX - N - 6, 526, 1], [CX, 600, 1], [CX + N + 6, 526, 1], [CX + 90, 780, 1], [CX - 90, 780, 1]]), shirtC, shirtSh, { off: [-8, -6] }) +
          line(`M${CX + 4} 600L${CX + 6} 760`, shirtSh, 3);
        out.back += collarBack(ctx, G, shirtC, 488);
      }
      const lap = (s) => [[CX + s * (N + 6), 528, 1], [CX + s * (N + 30), 546], [CX + s * (N + 58), 606, 1], [CX + s * (N + 40), 616, 1], [CX + s * (N + 26), 652], [CX + s * 4, vy, 1], [CX + s * (N * 0.5), 620]];
      const gap = `M${CX - 4} ${vy}L${CX + 4} ${vy}L${CX + 50} ${HEM + 12}L${CX - 56} ${HEM + 12}Z`;
      const gapId = ctx.clip(gap);
      const below = C.bottom;
      out.inner += castSh + armFolds + `<g clip-path="url(#${gapId})"><rect x="${CX - 70}" y="${vy - 10}" width="140" height="${HEM - vy + 30}" fill="${shirtC}"/>` +
        `<rect x="${CX - 70}" y="${G.belt}" width="140" height="${HEM - G.belt + 30}" fill="${below}"/>` +
        (kind === 'suit' ? `<rect x="${CX - 70}" y="${G.belt}" width="140" height="24" fill="#1c1616"/>` + path_(`M${CX - 14} ${G.belt + 2}h28v20h-28z`, { fill: '#c9ced4', stroke: INK, 'stroke-width': 2.5 }) + buttons(CX + 3, [780, 850, 920].filter((y) => y < G.belt - 10), mix(shirtC, '#000', 0.2)) : line(`M${CX - 60} ${G.belt + 2}h120`, mix(below, '#000', 0.4), 4)) +
        '</g>' + line(`M${CX + 4} ${vy}Q${CX + 14} ${(vy + HEM) / 2} ${CX + 50} ${HEM + 4}M${CX - 4} ${vy}Q${CX - 16} ${(vy + HEM) / 2} ${CX - 56} ${HEM + 4}`, INK, 4) +
        `<circle cx="${CX + 34}" cy="${G.belt - 4}" r="7" fill="${mix(main, '#000', 0.35)}" stroke="${INK}" stroke-width="2.5"/>` +
        line(`M${CX + G.chest - 60} ${G.belt + 50}h50M${CX - G.chest + 10} ${G.belt + 50}h50`, sh, 4);
      out.front += flat(ctx, spline(lap(1)) + spline(lap(-1)), hi, main, { sw: 3.5, stop: 0.8 });
      if (kind === 'suit') out.front += leaf(ctx, LEAF.open(N).map((p) => [p[0], p[1] - 6, p[2]]), shirtC, shirtSh, null);
      break;
    }
    case 'collarless': {
      neckline = [[CX - N * 0.55, 548], [CX - 4, 556, 1], [CX, 580, 1], [CX + 4, 556, 1], [CX + N * 0.55, 548]];
      out.back += innerBack(G, mix(main, '#000', 0.35));
      out.inner += castSh + armFolds + line(`M${CX - N - 6} 528Q${CX - N * 0.4} 552 ${CX - 4} 556M${CX + N + 6} 528Q${CX + N * 0.4} 552 ${CX + 4} 556`, mix(main, '#000', 0.2), 8) +
        line(`M${CX + 2} 580L${CX + 4} ${HEM}`, sh, 3);
      out.front += [610, 670, 730, 790, 850, 910, 970, 1030].filter((y) => y < HEM - 20).map((y) => line(`M${CX - 12} ${y}h24`, acc, 4) + `<circle cx="${CX + 2}" cy="${y}" r="5.5" fill="${acc}" stroke="${INK}" stroke-width="2.5"/>`).join('');
      break;
    }
    case 'floralBlouse': {
      neckline = crewPts(G, 38);
      out.back += innerBack(G, mix(main, '#000', 0.3));
      let dots = '';
      for (let y = 560, row = 0; y < HEM; y += 34, row++) dots += `M${60 + (row % 2) * 17} ${y}H560`;
      const dash = { 'stroke-dasharray': '0.1 33.9' };
      out.inner += castSh + armFolds + line(dots, acc, 9, { opacity: 0.75, ...dash }) + line(dots, mix(main, '#ffffff', 0.5), 3, dash) +
        line(crewCurve(G, 38, 4), mix(acc, main, 0.3), 6);
      break;
    }
    case 'apron': {
      neckline = crewPts(G, 26);
      out.back += innerBack(G, mix(acc, '#000', 0.25));
      out.inner += castSh + armFolds + line(crewCurve(G, 26, 4), mix(acc, '#2a1430', 0.14), 8);
      const bibR = [[CX + 80, 640, 1], [CX + 90, 800], [CX + G.waist - 4, G.belt - 8, 1], [CX + G.hip + 6, G.belt + 120], [CX + G.hip + 16, BOTTOM, 1]];
      const bib = spline([...bibR, ...bibR.slice().reverse().map(mx)]);
      out.front += line(`M${CX - 78} 644L${CX - N - 6} 528M${CX + 78} 644L${CX + N + 6} 528`, INK, 16) + line(`M${CX - 78} 644L${CX - N - 6} 528M${CX + 78} 644L${CX + N + 6} 528`, main, 9);
      out.front += cel(ctx, bib, main, C.mainSh, { off: [-14, -4], inner: line(`M${CX - 84} 654h168`, mix(main, '#fff', 0.3), 2.5, { 'stroke-dasharray': '6 5' }) + path_(`M${CX - 40} 740h80v50h-80z`, { fill: 'none', stroke: C.mainSh, 'stroke-width': 3 }) +
        path_(`M${CX - 70} ${G.belt + 70}h140v80q0 10-10 10h-120q-10 0-10-10z`, { fill: 'none', stroke: C.mainSh, 'stroke-width': 3 }) + line(`M${CX} ${G.belt + 70}v90`, C.mainSh, 3) +
        line(`M${CX - 60} ${G.belt + 200}Q${CX - 50} ${G.belt + 260} ${CX - 66} ${BOTTOM}M${CX + 70} ${G.belt + 190}Q${CX + 84} ${G.belt + 260} ${CX + 76} ${BOTTOM}`, C.mainSh, 3, { opacity: 0.8 }) });
      out.front += line(`M${CX - G.waist - 6} ${G.belt - 14}Q${CX} ${G.belt - 4} ${CX + G.waist + 6} ${G.belt - 14}`, INK, 17) + line(`M${CX - G.waist - 6} ${G.belt - 14}Q${CX} ${G.belt - 4} ${CX + G.waist + 6} ${G.belt - 14}`, main, 10);
      out.torsoFill = acc;
      out.torsoSh = mix(acc, '#2a1430', 0.25);
      break;
    }
    case 'specialKit':
    case 'specialGk': {
      // B4F special kit: one ink or cyan plane, gold trim for "special"
      const gk = kind === 'specialGk';
      const trim = gk ? '#10c4ee' : GOLD;
      neckline = gk ? crewPts(G, 26) : veePts(592);
      out.back += innerBack(G, mix(acc, '#000', 0.25));
      out.inner += castSh;
      if (gk) {
        const yoke = (k) => `M${CX + k * (N + 16)} 532L${CX + k * (S + 30)} 600L${CX + k * (S + 30)} 690L${CX + k * (N + 70)} 610Z`;
        out.inner += path_(yoke(1) + yoke(-1), { fill: acc }) + line(`M${CX + N + 70} 610L${CX + S + 30} 690M${CX - N - 70} 610L${CX - S - 30} 690`, trim, 5) + line(crewCurve(G, 26, 4), trim, 9);
      } else {
        const panel = (k) => `M${CX + k * (G.chest - 26)} 726L${CX + k * (G.waist - 18)} 950L${CX + k * (G.hemW - 22)} ${HEM + 12}L${CX + k * (S + 60)} ${HEM + 12}L${CX + k * (S + 60)} 700Z`;
        out.inner += path_(panel(1) + panel(-1), { fill: acc }) +
          line(`M${CX + G.chest - 26} 726L${CX + G.waist - 18} 950L${CX + G.hemW - 22} ${HEM + 12}M${CX - G.chest + 26} 726L${CX - G.waist + 18} 950L${CX - G.hemW + 22} ${HEM + 12}`, trim, 4) +
          line(`M${CX - N - 8} 526L${CX} 594L${CX + N + 8} 526`, acc, 13) + line(`M${CX - N + 4} 534L${CX} 580L${CX + N - 4} 534`, trim, 3.5);
      }
      // crest (a shield in the kit's colours) with the special star above it
      const cx = CX + 74;
      out.inner += path_(`M${cx - 17} 650h34v20q0 18-17 26q-17-8-17-26z`, { fill: gk ? main : acc, stroke: trim, 'stroke-width': 3.5 }) +
        path_(`M${cx - 9} 658h18v12q0 10-9 15q-9-5-9-15z`, { fill: gk ? acc : main }) +
        path_(`M${cx} 612l5 10 11 1.5-8 7.5 2 11-10-5.5-10 5.5 2-11-8-7.5 11-1.5z`, { fill: GOLD, stroke: INK, 'stroke-width': 2.5 });
      break;
    }
    case 'fittedTop': {
      neckline = crewPts(G, 34);
      out.back += innerBack(G, mix(main, '#000', 0.3));
      let rib = '';
      for (let x = CX - S + 30; x < CX + S - 20; x += 15) rib += `M${x} 560V${HEM}`;
      out.inner += castSh + line(rib, sh, 2.5, { opacity: 0.3 }) + line(crewCurve(G, 34, 5), mix(main, '#2a1430', 0.18), 9) +
        line(`M${CX - G.waist - 4} 900Q${CX - G.waist + 18} 940 ${CX - G.waist - 2} 990M${CX + G.waist + 4} 900Q${CX + G.waist - 18} 940 ${CX + G.waist + 2} 990`, sh, 3, { opacity: 0.7 });
      break;
    }
    default:
      throw new Error('unknown outfit ' + kind);
  }
  if (!G.tuck && !out.ownHem) out.inner += line(`M${CX - G.hemW - 10} ${HEM - 16}Q${CX} ${HEM - 8} ${CX + G.hemW + 10} ${HEM - 16}`, sh, 3.5, { opacity: 0.85 });
  out.neckline = neckline;
  return out;
}

// ---------------------------------------------------------------- builds

/*
 * Torso half widths as offsets from S: chest (y 806), waist (y 940), hip
 * (y 1095) and thigh (canvas edge). arm scales limb thickness, hand the hands.
 * bust gives a woman's chest line and the shading under it; belly pushes the
 * waist out and lets it hang over the belt.
 */
const BUILDS = {
  male: { chest: -58, waist: -84, hip: -78, thigh: -86, arm: 1, hand: 1.12 },
  slim: { chest: -64, waist: -90, hip: -86, thigh: -92, arm: 0.92, hand: 1.08 },
  soft: { chest: -56, waist: -70, hip: -70, thigh: -80, arm: 1, hand: 1.1 },
  stocky: { chest: -50, waist: -62, hip: -66, thigh: -74, arm: 1.1, hand: 1.18 },
  athletic: { chest: -44, waist: -100, hip: -94, thigh: -98, arm: 1.16, hand: 1.18 },
  heavy: { chest: -48, waist: -26, hip: -56, thigh: -66, arm: 1.12, hand: 1.16, belly: 1 },
  thin: { chest: -68, waist: -92, hip: -90, thigh: -96, arm: 0.86, hand: 1.06 },
  female: { chest: -32, waist: -74, hip: -16, thigh: -40, arm: 0.74, hand: 0.88, bust: 1 },
  woman: { chest: -36, waist: -68, hip: -18, thigh: -40, arm: 0.78, hand: 0.9, bust: 0.85 },
  matron: { chest: -36, waist: -50, hip: -14, thigh: -36, arm: 0.82, hand: 0.92, bust: 0.7 },
};

/** How each outfit's sleeves end. */
const SLEEVE = {
  specialKit: 'short', specialGk: 'long', officeShirt: 'rolled', workShirt: 'rolled', mechanicShirt: 'short', shortSleeve: 'short', buttonedShirt: 'long',
  tieShirt: 'long', polo: 'short', floralShirt: 'short', jersey: 'short', gkJersey: 'long', trainingTop: 'long',
  blackTee: 'short', whiteTee: 'short', oliveTee: 'short', hoodie: 'long', greyHoodie: 'long', trackJacket: 'long',
  coachJacket: 'long', blazer: 'long', suit: 'long', collarless: 'long', floralBlouse: 'elbow', apron: 'short',
  fittedTop: 'pushed',
};
/** Extra half width of an untucked hem over the hip line. */
const LOOSE = {
  specialKit: 8, specialGk: 10, blackTee: 4, whiteTee: 10, oliveTee: 16, jersey: 10, gkJersey: 12, trainingTop: 8, hoodie: 16, greyHoodie: 16,
  trackJacket: 8, coachJacket: 10, blazer: 4, suit: 6, collarless: 8, floralBlouse: 6, floralShirt: 10, apron: 4,
};
const HEM_Y = { blazer: 1092, suit: 1096, trackJacket: 1088, coachJacket: 1090, hoodie: 1090, greyHoodie: 1090 };

function bodyGeometry(cast) {
  const b = BUILDS[cast.build || 'male'];
  if (!b) throw new Error('unknown build ' + cast.build);
  const S = cast.S;
  const G = {
    S,
    N: cast.N,
    chest: S + b.chest,
    waist: S + b.waist,
    hip: S + b.hip,
    thigh: S + b.thigh,
    bust: b.bust || 0,
    belly: b.belly || 0,
    arm: b.arm,
    hand: b.hand,
    fem: Boolean(b.bust),
    tuck: Boolean(cast.tuck),
  };
  G.belt = cast.belt || (G.fem ? 955 : 985);
  G.hem = HEM_Y[cast.outfit] || 1076;
  G.hemW = Math.max(G.waist, G.hip) + (LOOSE[cast.outfit] ?? 6);
  G.sleeve = SLEEVE[cast.outfit] || 'long';
  return G;
}

// ---------------------------------------------------------------- vectors

const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1]],
  mul: (a, k) => [a[0] * k, a[1] * k],
  len: (a) => Math.hypot(a[0], a[1]),
  norm: (a) => {
    const l = Math.hypot(a[0], a[1]) || 1;
    return [a[0] / l, a[1] / l];
  },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
  perp: (a) => [-a[1], a[0]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1],
};

/**
 * Outline of a limb through 2 or 3 joints with a width at each joint: round
 * cap at the first joint, square end at the last, a rounded outer elbow and a
 * creased inner elbow.
 */
function tube(P, W) {
  const n = P.length;
  const u = [];
  for (let i = 0; i < n - 1; i++) u.push(V.norm(V.sub(P[i + 1], P[i])));
  const nr = u.map(V.perp);
  const off = (p, d, w) => V.add(p, V.mul(d, w / 2));
  const A = [off(P[0], nr[0], W[0])];
  const B = [off(P[0], nr[0], -W[0])];
  for (let i = 1; i < n; i++) {
    const m = V.lerp(P[i - 1], P[i], 0.5);
    const wm = (W[i - 1] + W[i]) / 2;
    A.push(off(m, nr[i - 1], wm));
    B.push(off(m, nr[i - 1], -wm));
    if (i === n - 1) break;
    const w = W[i];
    const bis = V.norm(V.add(nr[i - 1], nr[i]));
    const ang = Math.acos(Math.max(-1, Math.min(1, V.dot(u[i - 1], u[i]))));
    if (ang < 0.5) {
      A.push(off(P[i], bis, w));
      B.push(off(P[i], bis, -w));
      continue;
    }
    // bending toward the A side makes A the inside of the elbow
    const out = V.dot(u[i], nr[i - 1]) > 0 ? -1 : 1;
    const outer = [off(P[i], nr[i - 1], out * w), off(P[i], bis, out * w * 1.06), off(P[i], nr[i], out * w)];
    const k = Math.min(1 / Math.max(Math.cos(ang / 2), 0.3), 1.45);
    const inner = [...off(P[i], bis, -out * w * k * 0.9), 1];
    if (out > 0) {
      A.push(...outer);
      B.push(inner);
    } else {
      B.push(...outer);
      A.push(inner);
    }
  }
  A.push([...off(P[n - 1], nr[n - 2], W[n - 1]), 1]);
  B.push([...off(P[n - 1], nr[n - 2], -W[n - 1]), 1]);
  const cap = V.sub(P[0], V.mul(u[0], W[0] * 0.42));
  return [cap, ...A, ...B.reverse()];
}

/** Point at distance t (0..1 of the total length) along a polyline, with the segment direction. */
function along(P, t) {
  const segs = [];
  let total = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const l = V.len(V.sub(P[i + 1], P[i]));
    segs.push(l);
    total += l;
  }
  let d = t * total;
  for (let i = 0; i < segs.length; i++) {
    if (d <= segs[i] || i === segs.length - 1) {
      const k = segs[i] ? Math.min(1, d / segs[i]) : 0;
      return { p: V.lerp(P[i], P[i + 1], k), u: V.norm(V.sub(P[i + 1], P[i])), seg: i };
    }
    d -= segs[i];
  }
  return null;
}

// ---------------------------------------------------------------- hands

/*
 * Hands are authored in a local frame: wrist at (0, 0), fingers toward -y,
 * thumb on the +x side, sized for a man's hand. Every part is a capsule (a
 * round-capped stroke) or the palm polygon; an ink pass under a fill pass
 * merges them into one outlined shape. `front` parts get their own outline
 * so they read in front (a thumb folded over the fingers).
 */
const HANDS = {
  open: {
    palm: [[-22, 4], [22, 4], [30, -30], [31, -60], [14, -72], [-8, -74], [-28, -66], [-31, -34]],
    fingers: [
      [[19, -60], [24, -94], [27, -118], 15],
      [[6, -66], [7, -104], [8, -130], 15.5],
      [[-8, -64], [-11, -98], [-13, -122], 15],
      [[-21, -58], [-27, -84], [-31, -102], 13],
      [[22, -18], [40, -36], [52, -56], 17],
    ],
    lines: [[[-16, -40], [2, -48], [18, -44]], [[10, -12], [18, -32]]],
  },
  relax: {
    palm: [[-20, 4], [20, 4], [26, -26], [25, -58], [-21, -62], [-26, -30]],
    fingers: [
      [[15, -54], [19, -80], [15, -100], 14],
      [[4, -58], [6, -90], [1, -110], 14.5],
      [[-7, -58], [-8, -86], [-12, -102], 14],
      [[-17, -53], [-19, -74], [-22, -86], 12],
      [[22, -16], [33, -40], [31, -60], 16],
    ],
    seps: [[[10, -66], [12, -90]], [[-1, -66], [-2, -96]], [[-12, -64], [-15, -88]]],
  },
  flat: {
    palm: [[-20, 4], [20, 4], [26, -28], [25, -60], [-22, -62], [-26, -28]],
    fingers: [
      [[16, -56], [17, -108], 13.5],
      [[4, -58], [4, -118], 13.5],
      [[-8, -58], [-8, -112], 13.5],
      [[-18, -54], [-19, -96], 12],
      [[21, -12], [31, -40], 15],
    ],
    seps: [[[10, -64], [10.5, -104]], [[-2, -64], [-2, -110]], [[-13, -62], [-13.5, -98]]],
    lines: [[[-14, -50], [0, -54], [14, -52]]],
  },
  fist: {
    palm: [[-22, 4], [18, 4], [28, -20], [28, -66], [-22, -74], [-30, -42]],
    fingers: [
      [[-22, -64], [18, -66], 17],
      [[-26, -47], [20, -48], 17],
      [[-26, -30], [20, -31], 16.5],
      [[-20, -14], [16, -15], 14],
    ],
    front: [[[25, -20], [23, -46], [-4, -58], 15.5]],
    seps: [[[-30, -56], [8, -57]], [[-32, -39], [8, -40]], [[-28, -22], [6, -23]]],
  },
  thumb: {
    palm: [[-22, 4], [18, 4], [28, -20], [28, -66], [-22, -74], [-30, -42]],
    fingers: [
      [[-22, -64], [18, -66], 17],
      [[-26, -47], [20, -48], 17],
      [[-26, -30], [20, -31], 16.5],
      [[-20, -14], [16, -15], 14],
      [[16, -66], [20, -96], [18, -118], 18],
    ],
    seps: [[[-30, -56], [8, -57]], [[-32, -39], [8, -40]], [[-28, -22], [6, -23]]],
    lines: [[[8, -88], [16, -90]]],
  },
  /** Two hands folded together, centred on the origin; the wrists sit at (+-44, 0). */
  clasp: {
    palm: [[-48, -16], [-26, -32], [6, -34], [34, -26], [50, -6], [44, 18], [10, 30], [-26, 28], [-48, 12]],
    fingers: [
      [[-6, -22], [28, -16], [44, -4], 13],
      [[-8, -8], [28, -2], [42, 12], 13],
      [[-8, 6], [24, 12], [34, 24], 13],
      [[-6, 19], [16, 25], 11],
    ],
    front: [[[-32, -24], [-6, -32], 14]],
    seps: [[[6, -15], [36, -8]], [[6, -1], [34, 6]], [[6, 12], [26, 19]]],
    lines: [[[-30, 4], [-22, 22]]],
  },
};

/** Maps a hand's local frame onto the figure: wrist at `at`, fingers along `dir`. */
function handFrame(at, dir, scale, flip) {
  const d = V.norm(dir);
  const ang = Math.atan2(d[0], -d[1]);
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return (p) => {
    const x = (flip ? -p[0] : p[0]) * scale;
    const y = p[1] * scale;
    return [at[0] + x * c - y * s, at[1] + x * s + y * c];
  };
}

/** Whether the thumb (local +x) has to be mirrored to point toward `want`: -1 left, 1 right or 'up'. */
function thumbFlip(dir, want) {
  const d = V.norm(dir);
  const ang = Math.atan2(d[0], -d[1]);
  if (want === 'up') return Math.sin(ang) > 0;
  return Math.cos(ang) * want < 0;
}

function handSvg(spec, xf, scale, col) {
  const cap = (f) => {
    const pts = f.slice(0, -1).map(xf);
    return { d: open(pts), w: f[f.length - 1] * scale };
  };
  const fingers = (spec.fingers || []).map(cap);
  const fronts = (spec.front || []).map(cap);
  const palm = spec.palm ? spline(spec.palm.map(xf)) : '';
  let s = '';
  if (palm) s += path_(palm, { fill: INK, stroke: INK, 'stroke-width': 8 });
  for (const f of fingers) s += line(f.d, INK, r1(f.w + 8));
  if (palm) s += path_(palm, { fill: col.sh });
  for (const f of fingers) s += line(f.d, col.sh, r1(f.w));
  // light tone, nudged up-left so a sliver of shadow stays on the lower right
  let light = '';
  if (spec.palm) {
    const c = spec.palm.reduce((a, p) => [a[0] + p[0] / spec.palm.length, a[1] + p[1] / spec.palm.length], [0, 0]);
    light += path_(spline(spec.palm.map((p) => V.lerp(c, p, 0.86)).map(xf)), { fill: col.base });
  }
  for (const f of fingers) light += line(f.d, col.base, r1(Math.max(3, f.w - 5)));
  s += g(light, { transform: 'translate(-2 -2)' });
  for (const pts of spec.seps || []) s += line(open(pts.map(xf)), col.line, 2.6);
  for (const pts of spec.lines || []) s += line(open(pts.map(xf)), col.line, 2.2, { opacity: 0.6 });
  for (const f of fronts) s += line(f.d, INK, r1(f.w + 8)) + line(f.d, col.sh, r1(f.w)) + g(line(f.d, col.base, r1(Math.max(3, f.w - 5))), { transform: 'translate(-2 -2)' });
  return s;
}

// ---------------------------------------------------------------- arms

/** Shoulder joint of side s (-1 = viewer's left, the character's right arm). */
const shoulder = (G, s) => [CX + s * (G.S - 44), 640];

function armSvg(ctx, a, G, C, opt) {
  const k = G.arm;
  const w = [80 * k, 62 * k, 46 * k];
  const P = [a.J, a.E, a.W];
  const sl = a.sleeve || G.sleeve;
  let s = '';
  // where the sleeve stops, as a fraction of the whole arm
  const L1 = V.len(V.sub(a.E, a.J));
  const L2 = V.len(V.sub(a.W, a.E));
  const frac = { short: 0.5 * L1, long: L1 + 0.95 * L2, rolled: L1 + 0.32 * L2, pushed: L1 + 0.44 * L2, elbow: L1 + 0.5 * L2 }[sl] / (L1 + L2);
  const end = along(P, frac);
  const widthAt = (t) => {
    const d = t * (L1 + L2);
    return d <= L1 ? w[0] + (w[1] - w[0]) * (d / L1) : w[1] + (w[2] - w[1]) * ((d - L1) / L2);
  };
  if (sl !== 'long') {
    const castLine = V.add(end.p, V.mul(end.u, 10));
    const n = V.perp(end.u);
    const sh = line(`M${P0(V.add(castLine, V.mul(n, 60)))}L${P0(V.sub(castLine, V.mul(n, 60)))}`, C.skinSh, 16, { opacity: 0.7 });
    let crease = '';
    if (Math.acos(Math.max(-1, Math.min(1, V.dot(V.norm(V.sub(a.E, a.J)), V.norm(V.sub(a.W, a.E)))))) > 0.6) {
      const u1 = V.norm(V.sub(a.E, a.J));
      const u2 = V.norm(V.sub(a.W, a.E));
      const side = V.dot(u2, V.perp(u1)) > 0 ? 1 : -1;
      const ip = V.add(a.E, V.mul(V.norm(V.add(V.perp(u1), V.perp(u2))), (side * w[1]) / 2 - side * 8));
      crease = line(`M${P0(V.sub(ip, V.mul(u1, 14)))}Q${P0(ip)} ${P0(V.add(ip, V.mul(u2, 14)))}`, C.skinLn, 2.6, { opacity: 0.55 });
    }
    s += cel(ctx, spline(tube(P, w)), C.skin, C.skinSh, { off: [-9, -6], glow: ctx.glowBody, inner: sh + crease });
  }
  // sleeve
  const add = { short: 18, long: 12, rolled: 12, pushed: 8, elbow: 14 }[sl];
  const sp = end.seg === 0 ? [a.J, end.p] : [a.J, a.E, end.p];
  const sw = end.seg === 0 ? [w[0] + add, widthAt(frac) + add] : [w[0] + add, w[1] + add, widthAt(frac) + add];
  let inner = '';
  if (opt.stripes) {
    // two stripes down the outer side of the sleeve
    const outward = (p, d) => [p[0] + a.s * d, p[1]];
    const pts = sp.map((p) => outward(p, w[0] * 0.18));
    const pts2 = sp.map((p) => outward(p, w[0] * 0.34));
    inner += line(open(pts), opt.stripes, 6) + line(open(pts2), opt.stripes, 6);
  }
  if (end.seg === 1 && sl !== 'short') {
    // folds where the sleeve bunches at the elbow
    const u1 = V.norm(V.sub(a.E, a.J));
    const n = V.perp(u1);
    const e = a.E;
    inner += line(`M${P0(V.add(e, V.mul(n, w[1] * 0.4)))}q${r0(-u1[0] * 14)} ${r0(-u1[1] * 14)} ${r0(-n[0] * 20)} ${r0(-n[1] * 20)}M${P0(V.add(V.sub(e, V.mul(u1, 30)), V.mul(n, -w[1] * 0.35)))}q${r0(n[0] * 10)} ${r0(n[1] * 10)} ${r0(n[0] * 22 - u1[0] * 6)} ${r0(n[1] * 22 - u1[1] * 6)}`, opt.sh, 3, { opacity: 0.8 });
  }
  s += cel(ctx, spline(tube(sp, sw)), opt.fill, opt.sh, { off: [-10, -7], glow: ctx.glowBody, inner });
  // the sleeve's end: rolled cuff, ribbed cuff or a plain hem
  const n = V.perp(end.u);
  const half = (widthAt(frac) + add) / 2 + 2;
  const bw = { short: 12, long: 20, rolled: 26, pushed: 24, elbow: 14 }[sl];
  const b0 = V.sub(end.p, V.mul(end.u, bw));
  const band = [V.add(b0, V.mul(n, half)), V.add(end.p, V.mul(n, half + 1)), V.sub(end.p, V.mul(n, half + 1)), V.sub(b0, V.mul(n, half))];
  if (sl === 'rolled' || sl === 'pushed') {
    const mid = V.sub(end.p, V.mul(end.u, bw / 2));
    const bulge = [band[0], V.add(mid, V.mul(n, half + 5)), band[1], V.add(end.p, V.mul(end.u, 3)), band[2], V.sub(mid, V.mul(n, half + 5)), band[3], V.sub(b0, V.mul(end.u, 3))];
    s += flat(ctx, spline(bulge), opt.cuff || mix(opt.fill, '#ffffff', 0.18), opt.sh, { sw: 3.5 });
    s += line(`M${P0(V.add(mid, V.mul(n, half)))}L${P0(V.sub(mid, V.mul(n, half)))}`, opt.sh, 3, { opacity: 0.8 });
  } else if (sl === 'long') {
    s += flat(ctx, `M${P0(band[0])}L${P0(band[1])}L${P0(band[2])}L${P0(band[3])}Z`, opt.cuff || mix(opt.fill, '#000', 0.16), mix(opt.cuff || opt.fill, '#000', 0.34), { sw: 3.5 });
  } else {
    if (opt.cuff) s += flat(ctx, `M${P0(band[0])}L${P0(band[1])}L${P0(band[2])}L${P0(band[3])}Z`, opt.cuff, mix(opt.cuff, '#000', 0.3), { sw: 3.5 });
    else s += line(`M${P0(V.add(b0, V.mul(n, half - 3)))}L${P0(V.sub(b0, V.mul(n, half - 3)))}`, opt.sh, 3, { opacity: 0.9 });
  }
  if (opt.band) {
    // the captain's armband on the upper arm
    const m = along(P, 0.27);
    const bn = V.perp(m.u);
    const hw = (w[0] + add) / 2 + 3;
    const a0 = V.sub(m.p, V.mul(m.u, 22));
    const a1 = V.add(m.p, V.mul(m.u, 22));
    s += path_(`M${P0(V.add(a0, V.mul(bn, hw)))}L${P0(V.add(a1, V.mul(bn, hw)))}L${P0(V.sub(a1, V.mul(bn, hw)))}L${P0(V.sub(a0, V.mul(bn, hw)))}Z`, { fill: opt.band, stroke: INK, 'stroke-width': 3.5 });
    // Dark "C": a red crescent on white would read as the Red Crescent emblem.
    const c = V.add(m.p, V.mul(bn, a.s * hw * 0.25));
    s += line(`M${P0(V.add(c, [6, -9]))}a10 10 0 1 0 1 18`, INK, 5);
  }
  return s;
}

// ---------------------------------------------------------------- props

function propSvg(kind, at, rot, C) {
  let s = '';
  const T = `translate(${r0(at[0])} ${r0(at[1])}) rotate(${r0(rot)})`;
  if (kind === 'clipboard' || kind === 'ledger' || kind === 'folder') {
    if (kind === 'clipboard') {
      s += path_('M-75-100h150v200h-150z', { fill: '#a8763e', stroke: INK, 'stroke-width': 4 });
      s += path_('M57-92h10v184h-10z', { fill: '#7f5428' });
      s += path_('M-62-80h120v168h-120z', { fill: '#f6f3ea', stroke: INK, 'stroke-width': 2.5 });
      s += path_('M-30-112h60v28h-60z', { fill: '#c9ced4', stroke: INK, 'stroke-width': 3 });
      s += line('M-50-56h70M-50-40h50', '#a3999a', 3);
      s += line('M-40 60m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M10 40l14 14M24 40l-14 14M-24 10Q0-20 26 0', '#2b3a55', 3.5);
      s += line('M20-6l8 8-11 2', '#e10a23', 3.5);
    } else if (kind === 'ledger') {
      s += path_('M-110-72h220v144h-220z', { fill: '#efe6d6', stroke: INK, 'stroke-width': 4 });
      s += path_('M-116-78h218v144h-218z', { fill: '#5e2a2c', stroke: INK, 'stroke-width': 4 });
      s += path_('M-116-78h26v144h-26z', { fill: '#41191b' });
      s += line('M-90-78v144', INK, 3);
      s += path_('M-60-40h120v48h-120z', { fill: '#efe6d6', stroke: INK, 'stroke-width': 3 });
      s += line('M-48-24h96M-48-8h70', '#a3999a', 3);
    } else {
      s += path_('M-76-92h152v196h-152z', { fill: '#f6f3ea', stroke: INK, 'stroke-width': 3 });
      s += path_('M-82-100h60l10 12h94v196h-164z', { fill: '#d9b56a', stroke: INK, 'stroke-width': 4 });
      s += path_('M50-88h32v196h-32z', { fill: '#b8923f' });
      s += line('M-60-60h70', '#9b7a33', 3);
    }
  } else if (kind === 'tablet') {
    s += path_('M-62-100h124q14 0 14 14v172q0 14-14 14h-124q-14 0-14-14v-172q0-14 14-14z', { fill: '#25282e', stroke: INK, 'stroke-width': 4 });
    s += path_('M-62-88h124v168h-124z', { fill: '#2f8a57' });
    s += line('M-52-78h104v148h-104zM-52-4h104M-22-78v22h44v-22M-22 70v-22h44v22', '#e8f5ea', 2.5, { opacity: 0.9 });
    s += line('M-4-4m-16 0a16 16 0 1 0 32 0a16 16 0 1 0-32 0', '#e8f5ea', 2.5, { opacity: 0.9 });
    s += line('M-30 30h0M10 26h0M30 46h0M-12 50h0', '#e10a23', 11) + line('M-26-40h0M18-30h0M0-60h0', '#f4f4f2', 11);
    s += line('M-30 30L-12 50M10 26l20 20', '#e8b04b', 3, { 'stroke-dasharray': '6 5' });
    s += path_('M-58-88l40 0-60 120z', { fill: '#ffffff', opacity: 0.08 });
  }
  return g(s, { transform: T });
}

// ---------------------------------------------------------------- gestures

/*
 * A gesture places both arms: elbow E and wrist W per side, the hand shape at
 * the wrist and the layer it is drawn in ('back' behind the torso, 'body' in
 * front of it, 'top' over the face). `at` points come from the head so a hand
 * meets the chin or the mouth whatever the head pose.
 */
const DEFAULT_GESTURE = {
  'binh-thuong': 'relaxed',
  vui: 'thumbUp',
  cuoi: 'laugh',
  buon: 'claspLow',
  gian: 'fists',
  'ngac-nhien': 'handsUp',
  'lo-lang': 'claspChest',
  'suy-tu': 'chinThink',
  met: 'neckRub',
};

function gesturePlan(name, G, H) {
  const { S } = G;
  const hs = G.hand;
  const J = (s) => shoulder(G, s);
  const arm = (s, E, W, hand, more = {}) => ({ s, J: J(s), E, W, hand, ...more });
  const relaxed = (s) => arm(s, [CX + s * (S - 24), 900], [CX + s * (G.hip + 14), 1140], { kind: 'relax', dir: [s * -0.1, 1], thumb: -s });
  const hip = (s) => arm(s, [CX + s * (S + 58), 858], [CX + s * (G.waist + 12), G.fem ? 952 : 992], { kind: 'flat', dir: [-s * 0.8, 1], thumb: 'up' });
  const clasp = (y) => [
    arm(-1, [CX - (S - 30), y < 900 ? 935 : 905], [CX - 44 * hs, y], null),
    arm(1, [CX + (S - 30), y < 900 ? 935 : 905], [CX + 44 * hs, y], null, { clasp: { at: [CX, y + 2], scale: hs } }),
  ];
  const fistSide = (s) => arm(s, [CX + s * (S - 18), 900], [CX + s * (G.hip + 8), 1112], { kind: 'fist', dir: [0, 1], thumb: -s });
  const holdSide = (s, prop) =>
    arm(s, [CX + s * (S - 14), 892], [CX + s * (G.hip + 30), 1076], { kind: 'relax', dir: [s * 0.12, 1], thumb: -s, under: { kind: prop, at: [CX + s * (G.hip + 44), 1150], rot: s * 6 } });
  const cover = () => {
    const dir = [0.86, -0.5];
    const W = V.sub(H.mouth, V.mul(V.norm(dir), 86 * hs));
    return arm(-1, [CX - (S + 30), 770], W, { kind: 'flat', dir, thumb: 1 }, { layer: 'top' });
  };
  const belly = (s) => arm(s, [CX + s * (S + 26), 880], [CX + s * 72, 968], { kind: 'flat', dir: [-s, 0.22], thumb: 'up' });
  switch (name) {
    case 'relaxed':
      return [relaxed(-1), relaxed(1)];
    case 'hips':
      return [hip(-1), hip(1)];
    case 'hipOne':
      return [relaxed(-1), hip(1)];
    case 'hipTablet':
      return [holdSide(-1, 'tablet'), hip(1)];
    case 'folder':
      return [holdSide(-1, 'folder'), relaxed(1)];
    case 'clipboard':
      return [
        arm(-1, [CX - (S - 22), 900], [CX - 108, 1000], { kind: 'relax', dir: [0.42, 1], thumb: 1, under: { kind: 'clipboard', at: [CX - 18, 1034], rot: 10 } }),
        relaxed(1),
      ];
    case 'ledger':
      return [
        arm(-1, [CX - (S - 30), 905], [CX - 100, 990], { kind: 'relax', dir: [0.3, 1], thumb: 1, under: { kind: 'ledger', at: [CX + 4, 1040], rot: -3 } }),
        arm(1, [CX + (S - 30), 905], [CX + 100, 990], { kind: 'relax', dir: [-0.3, 1], thumb: -1 }),
      ];
    case 'crossed':
      return [
        arm(-1, [CX - (S - 26), 900], [CX + 118, 852], null),
        arm(1, [CX + (S - 26), 884], [CX - 96, 862], { kind: 'flat', dir: [-1, -0.1], thumb: 'up' }),
      ];
    case 'behindBack':
      return [arm(-1, [CX - (S - 14), 905], [CX - 60, 1000], null, { layer: 'back' }), arm(1, [CX + (S - 14), 905], [CX + 60, 1000], null, { layer: 'back' })];
    case 'pocket':
      return [arm(-1, [CX - (S - 16), 905], [CX - (G.hip - 30), 1104], { kind: 'pocket' }), relaxed(1)];
    case 'wave':
      return [arm(-1, [CX - (S + 34), 820], [CX - (S + 22), 612], { kind: 'open', dir: [-0.22, -1], thumb: 1 }), relaxed(1)];
    case 'thumbUp':
      return [arm(-1, [CX - (S - 10), 925], [CX - 84, 846], { kind: 'thumb', dir: [-0.08, -1], thumb: -1 }), relaxed(1)];
    case 'laugh':
      if (G.fem) return [cover(), belly(1)];
      return [arm(-1, [CX - (S + 70), 400], [CX - 70, 250], null), belly(1)];
    case 'laughHip':
      return [cover(), hip(1)];
    case 'claspLow':
      return clasp(1090);
    case 'claspChest':
      return clasp(G.fem ? 860 : 816);
    case 'fists':
      return [arm(-1, [CX - (S - 4), 905], [CX - 118, 772], { kind: 'fist', dir: [0.2, -1], thumb: 1 }), fistSide(1)];
    case 'handsUp':
      return [-1, 1].map((s) => arm(s, [CX + s * (S + 34), 860], [CX + s * (S + 8), 668], { kind: 'open', dir: [s * 0.25, -1], thumb: -s }));
    case 'chinThink': {
      const W = V.add(H.chin, [-14, 6 + 76 * hs]);
      return [
        arm(1, [CX + (S - 14), 900], [CX - 40, 862], { kind: 'flat', dir: [-1, -0.12], thumb: 'up' }),
        arm(-1, [CX - 96, 840], W, { kind: 'fist', dir: [0.16, -1], thumb: 1 }, { layer: 'top' }),
      ];
    }
    case 'neckRub':
      return [arm(-1, [CX - (S + 64), 562], [CX - 44, 488], null, { layer: 'behind' }), relaxed(1)];
    default:
      throw new Error('unknown gesture ' + name);
  }
}

// ---------------------------------------------------------------- legs

function legsSvg(ctx, G, C, cast) {
  const kind = cast.legs || 'trousers';
  const col = C.bottom;
  const sh = clothSh(col);
  const hi = clothHi(col);
  const top = G.belt;
  const wTop = G.belly ? G.waist - 18 : G.waist + 6;
  const hipY = Math.max(top + 100, 1095);
  const R =
    kind === 'skirt'
      ? [[CX + wTop, top, 1], [CX + G.hip - 6, top + 80], [CX + G.hip + 2, hipY], [CX + G.hip - 12, BOTTOM, 1]]
      : [[CX + wTop, top, 1], [CX + G.hip - 12, top + 70], [CX + G.hip, hipY], [CX + G.thigh + 6, 1210], [CX + G.thigh, BOTTOM, 1]];
  const gap = kind === 'skirt' ? [] : [[CX + (G.fem ? 16 : 10), BOTTOM, 1], [CX, G.fem ? 1226 : 1246, 1], [CX - (G.fem ? 16 : 10), BOTTOM, 1]];
  const d = spline([...R, ...gap, ...R.slice().reverse().map(mx)]);
  let inner = '';
  const crotch = 1196;
  if (kind !== 'skirt') {
    inner += path_(`M${CX} ${crotch - 10}L${CX + 16} ${BOTTOM}L${CX - 16} ${BOTTOM}Z`, { fill: sh });
    inner += line(`M${CX} ${crotch - 14}L${CX} ${BOTTOM}`, INK, 3.5);
    inner += line(`M${CX - 60} ${crotch + 10}Q${CX - 30} ${crotch - 6} ${CX - 8} ${crotch - 4}M${CX + 60} ${crotch + 14}Q${CX + 30} ${crotch} ${CX + 8} ${crotch - 2}`, sh, 3, { opacity: 0.8 });
  }
  if (kind === 'trousers' || kind === 'jeans') {
    inner += line(`M${CX + 6} ${top + 26}V${crotch - 70}Q${CX + 6} ${crotch - 34} ${CX - 16} ${crotch - 30}`, sh, 3.5);
    inner += line(`M${CX - wTop + 30} ${top + 24}Q${CX - G.hip + 30} ${top + 60} ${CX - G.hip + 8} ${top + 124}M${CX + wTop - 30} ${top + 24}Q${CX + G.hip - 30} ${top + 60} ${CX + G.hip - 8} ${top + 124}`, INK, 3);
    if (kind === 'trousers') inner += line(`M${CX - G.thigh * 0.52} ${hipY + 40}L${CX - G.thigh * 0.5} ${BOTTOM}M${CX + G.thigh * 0.52} ${hipY + 40}L${CX + G.thigh * 0.5} ${BOTTOM}`, hi, 3, { opacity: 0.5 });
    if (kind === 'jeans') {
      const st = { 'stroke-dasharray': '5 4' };
      inner += line(`M${CX + 16} ${top + 30}V${crotch - 72}Q${CX + 16} ${crotch - 22} ${CX - 14} ${crotch - 18}`, '#d9a441', 2.2, st);
      inner += line(`M${CX - wTop + 40} ${top + 30}Q${CX - G.hip + 40} ${top + 64} ${CX - G.hip + 14} ${top + 120}M${CX + wTop - 40} ${top + 30}Q${CX + G.hip - 40} ${top + 64} ${CX + G.hip - 14} ${top + 120}`, '#d9a441', 2.2, st);
      inner += line(`M${CX - G.thigh * 0.5} ${hipY + 30}Q${CX - G.thigh * 0.4} ${hipY + 70} ${CX - G.thigh * 0.5} ${BOTTOM}`, hi, 9, { opacity: 0.35 });
      inner += `<circle cx="${CX - wTop + 34}" cy="${top + 34}" r="3.5" fill="#d9a441"/><circle cx="${CX + wTop - 34}" cy="${top + 34}" r="3.5" fill="#d9a441"/>`;
    }
  }
  if (kind === 'skirt') {
    inner += line(`M${CX - G.hip * 0.42} ${hipY}Q${CX - G.hip * 0.36} ${hipY + 100} ${CX - G.hip * 0.44} ${BOTTOM}M${CX + G.hip * 0.3} ${hipY + 20}Q${CX + G.hip * 0.26} ${hipY + 110} ${CX + G.hip * 0.34} ${BOTTOM}`, sh, 3, { opacity: 0.8 });
    inner += line(`M${CX + 30} ${top + 40}Q${CX + 50} ${top + 70} ${CX + 70} ${top + 80}`, sh, 3, { opacity: 0.7 });
  }
  if (kind === 'track' || kind === 'shorts') {
    if (cast.stripe) {
      inner += line(`M${CX - wTop + 4} ${top + 20}Q${CX - G.hip - 4} ${hipY} ${CX - G.thigh + 4} ${BOTTOM}M${CX + wTop - 4} ${top + 20}Q${CX + G.hip + 4} ${hipY} ${CX + G.thigh - 4} ${BOTTOM}`, cast.stripe, 12);
    }
    inner += line(`M${CX - G.hip + 30} ${top + 110}Q${CX - G.hip + 20} ${top + 60} ${CX - wTop + 36} ${top + 30}M${CX + G.hip - 30} ${top + 110}Q${CX + G.hip - 20} ${top + 60} ${CX + wTop - 36} ${top + 30}`, sh, 3, { opacity: 0.8 });
  }
  // waistband
  const band = `M${CX - wTop - 4} ${top - 2}Q${CX} ${top + 6} ${CX + wTop + 4} ${top - 2}L${CX + wTop + 6} ${top + 24}Q${CX} ${top + 32} ${CX - wTop - 6} ${top + 24}Z`;
  if (kind === 'trousers' || kind === 'jeans') {
    const belt = kind === 'jeans' ? '#8a5a34' : '#1c1616';
    inner += path_(band, { fill: belt });
    inner += line(`M${CX - wTop - 4} ${top + 24}Q${CX} ${top + 32} ${CX + wTop + 4} ${top + 24}`, INK, 3);
    inner += path_(`M${CX - 16} ${top}h32v26h-32z`, { fill: kind === 'jeans' ? '#e8c46a' : '#c9ced4', stroke: INK, 'stroke-width': 3 }) + path_(`M${CX - 8} ${top + 7}h16v12h-16z`, { fill: belt });
    inner += line(`M${CX - wTop * 0.6} ${top - 4}v32M${CX + wTop * 0.6} ${top - 4}v32`, mix(col, '#000', 0.25), 6);
  } else {
    inner += path_(band, { fill: mix(col, '#000', kind === 'skirt' ? 0.1 : 0.22) }) + line(`M${CX - wTop - 4} ${top + 24}Q${CX} ${top + 32} ${CX + wTop + 4} ${top + 24}`, sh, 3);
    if (kind !== 'skirt') inner += line(`M${CX - 8} ${top + 26}l-4 34M${CX + 8} ${top + 26}l4 30`, '#f4f4f2', 4);
  }
  return cel(ctx, d, col, sh, { off: [-24, -8], glow: ctx.glowBody, inner });
}

/** Shading that gives a fitted top a woman's chest line. */
function bustSvg(G, C) {
  if (!G.bust) return '';
  const b = G.bust;
  const x = G.chest - 20;
  const y = 836;
  let s = '';
  for (const k of [-1, 1]) {
    const o = r0(CX + k * (x + 10));
    const lo = `M${o} ${y - 44}Q${r0(CX + k * x * 0.7)} ${y + 30} ${r0(CX + k * 10)} ${y - 6}`;
    s += path_(lo + `Q${r0(CX + k * x * 0.62)} ${y + 4} ${o} ${y - 44}Z`, { fill: C.mainSh, opacity: fnum(0.4 * b) });
    s += line(lo, mix(C.mainSh, INK, 0.25), 3.5, { opacity: fnum(0.8 * b) });
    s += line(`M${r0(CX + k * (x - 8))} ${y - 74}Q${r0(CX + k * x * 0.5)} ${y - 92} ${r0(CX + k * 30)} ${y - 70}`, C.mainHi, 8, { opacity: fnum(0.45 * b) });
    // the waist: shading that curves in under the chest and back out to the hip
    s += line(`M${r0(CX + k * (G.chest - 6))} ${y + 14}Q${r0(CX + k * (G.waist + 6))} ${y + 80} ${r0(CX + k * (G.waist + 2))} ${G.belt}`, C.mainSh, 5, { opacity: fnum(0.5 * b) });
  }
  s += line(`M${CX} ${y - 34}L${CX} ${y - 10}`, C.mainSh, 3, { opacity: fnum(0.35 * b) });
  if (G.tuck) for (const x0 of [-70, -24, 26, 66]) s += line(`M${CX + x0} ${G.belt - 4}q6-12 14-2`, C.mainSh, 3, { opacity: 0.6 });
  return s;
}

/** Draws one layer of arms: each limb, then the prop it holds (if any), then its hand over the prop. */
function armsLayer(ctx, arms, G, C, cast, sleeveOpt) {
  let s = '';
  const glove = cast.hands === 'glove';
  const col = glove ? { base: '#eef3e6', sh: '#b6c4ad', line: '#6f7c66' } : { base: C.skin, sh: C.skinSh, line: C.skinLn };
  const scale = G.hand * (glove ? 1.24 : 1);
  for (const a of arms) {
    s += armSvg(ctx, a, G, C, { ...sleeveOpt, band: a.s > 0 && sleeveOpt.armband ? sleeveOpt.armband : null });
    const h = a.hand;
    if (h && h.kind === 'pocket') {
      // the hand is inside the trouser pocket: the pocket's lip covers the wrist
      const W = a.W;
      s += path_(`M${r0(W[0] - 40)} ${r0(W[1] - 8)}L${r0(W[0] + 36)} ${r0(W[1] - 18)}L${r0(W[0] + 44)} ${r0(W[1] + 50)}L${r0(W[0] - 36)} ${r0(W[1] + 60)}Z`, { fill: C.bottom });
      s += line(`M${r0(W[0] - 40)} ${r0(W[1] - 8)}Q${r0(W[0])} ${r0(W[1] - 6)} ${r0(W[0] + 36)} ${r0(W[1] - 18)}`, INK, 4);
    } else if (h) {
      const flip = thumbFlip(h.dir, h.thumb);
      const xf = handFrame(a.W, h.dir, scale, flip);
      if (h.under) s += propSvg(h.under.kind, h.under.at, h.under.rot, C);
      s += handSvg(HANDS[h.kind], xf, scale, col);
      if (glove) {
        const d = V.norm(h.dir);
        const n = V.perp(d);
        const c0 = V.add(a.W, V.mul(d, -4));
        s += line(`M${P0(V.add(c0, V.mul(n, 30 * scale)))}L${P0(V.sub(c0, V.mul(n, 30 * scale)))}`, INK, 22) + line(`M${P0(V.add(c0, V.mul(n, 28 * scale)))}L${P0(V.sub(c0, V.mul(n, 28 * scale)))}`, C.accent, 15);
      }
    }
    if (a.clasp) {
      const xf = handFrame(a.clasp.at, [0, -1], a.clasp.scale * (glove ? 1.2 : 1), false);
      s += handSvg(HANDS.clasp, xf, a.clasp.scale, col);
    }
  }
  return s;
}

// ---------------------------------------------------------------- portrait

function palette(L, cast) {
  const skin = L.skin;
  const hair = L.hair.color;
  const dark = lum(hair) < 0.16;
  const main = L.outfit.main;
  const C = {
    skin,
    skinSh: mix(skin, '#7a2e34', 0.27),
    skinLn: mix(skin, '#2a0c0e', 0.62),
    skinHi: mix(skin, '#fff6ea', 0.4),
    hair,
    hairSh: dark ? mix(hair, '#000000', 0.5) : mix(hair, '#2a1430', 0.3),
    hairHi: dark ? mix(hair, '#8a90ac', 0.38) : mix(hair, '#ffffff', 0.4),
    main,
    mainSh: clothSh(main),
    mainHi: clothHi(main),
    accent: L.outfit.accent,
    bottom: L.bottom ? L.bottom.color : '#2b2f3a',
    lipLine: mix(skin, '#3a0e14', 0.72),
    lip: cast.lip ? mix(skin, cast.lip, 0.7) : mix(skin, '#c4505a', 0.4),
  };
  C.hairBase = dark ? mix(hair, '#3a3440', 0.12) : hair;
  C.brow = cast.brow.color || (lum(hair) > 0.45 ? mix(hair, '#4a3a38', 0.35) : mix(hair, INK, 0.1));
  C.hairSide = cast.hairSide;
  C.scarf = mix(L.outfit.main, '#e8b04b', 0.55);
  C.scarfDot = mix(L.outfit.accent, '#ffffff', 0.2);
  return C;
}

function portrait(ch, emo, ci, ei, cast = CAST[ch.id], gestureOverride) {
  if (!cast) throw new Error('no CAST entry for ' + ch.id);
  const L = ch.look;
  const k = cast.mute || 1;
  const E = emotion(emo.id, k);
  const F = cast.face;
  const C = palette(L, cast);
  const ctx = new Ctx(ci.toString(36) + ei.toString(36));
  const extras = cast.extras || [];
  const G = bodyGeometry(cast);

  const [rot, pdx, pdy] = E.pose;
  const headT = rot || pdx || pdy ? `rotate(${r1(rot)} 300 480) translate(${r1(pdx)} ${r1(pdy)})`.replace(' translate(0 0)', '') : undefined;
  const bodyDy = (cast.bodyY || 0) + E.bodyDy;
  const bodyT = bodyDy ? `translate(0 ${r1(bodyDy)})` : undefined;

  const ny = 385 + Math.max(0, F.chinY - 470) * 0.5;
  const my = 427 + Math.max(0, F.chinY - 470) * 0.6;

  const hair = hairStyle(cast.hair, F, C);
  const hairPart = (p) => {
    let fill = p.fill || C.hairBase;
    if (fill === 'grad') {
      const id = ctx.id();
      const [g0, g1] = cast.hairGrad || [C.hairBase, mix(C.hair, '#c27a44', 0.75)];
      ctx.defs.push(`<linearGradient id="${id}" x1="0" y1="250" x2="0" y2="140" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${g0}"/>${cast.hairGrad ? `<stop offset=".42" stop-color="${g1}"/>` : ''}<stop offset="1" stop-color="${g1}"/></linearGradient>`);
      fill = `url(#${id})`;
    }
    const sh = p.sh || (p.fill && p.fill !== 'grad' ? mix(p.fill, '#000', 0.3) : C.hairSh);
    return cel(ctx, p.d, fill, sh, { off: p.off || [-10, -9], inner: p.inner, glow: ctx.glowHead, opacity: p.opacity, ids: p.ids });
  };
  const front = hair.front || [];
  const frontIds = [];
  const hairFront = front.map((p) => hairPart({ ...p, ids: frontIds })).join('');

  // ---- body
  const fit = outfit(ctx, G, C, cast.outfit, extras);
  const neckPts = [[CX - G.N, 392], [CX - G.N + 1, 470], [CX - G.N - 4, 520], [CX - G.N - 26, 566], [CX - G.N - 44, 680, 1], [CX + G.N + 44, 680, 1], [CX + G.N + 26, 566], [CX + G.N + 4, 520], [CX + G.N - 1, 470], [CX + G.N, 392]];
  const neckD = spline(neckPts);
  const neckSkin = extras.includes('tanNeck') ? mix(C.skin, '#6a3416', 0.18) : C.skin;
  const faceD = spline(faceLoop(F));
  const chinT = `${bodyDy ? `translate(0 ${r1(-bodyDy)}) ` : ''}${headT || ''}`.trim();
  const chinShadow = g(`<ellipse cx="${CX + 6}" cy="${F.chinY - 4}" rx="${r0(F.hwJ * 0.86)}" ry="34" fill="${C.skinSh}"/>`, { transform: chinT || undefined });
  let neckInner = chinShadow;
  if (cast.age && cast.age.neck) neckInner += line(`M${CX - 16} 480Q${CX - 22} 520 ${CX - 34} 556M${CX + 16} 480Q${CX + 22} 520 ${CX + 34} 556`, C.skinSh, 3.5);
  if (cast.age && cast.age.chin2) neckInner += line(`M${CX - 50} 478Q${CX} 506 ${CX + 50} 478`, C.skinSh, 6, { opacity: 0.9 });
  const neck = cel(ctx, neckD, neckSkin, mix(neckSkin, '#7a2e34', 0.3), { off: [-12, 0], inner: neckInner, glow: ctx.glowBody });

  const tD = torsoD(G, fit.neckline);
  const shaped = ['blazer', 'apron'].includes(cast.outfit) ? '' : bustSvg(G, C);
  const torso = cel(ctx, tD, fit.torsoFill || C.main, fit.torsoSh || C.mainSh, {
    off: [-34, -10],
    glow: ctx.glowBody,
    inner: fit.inner + shaped + (lum(C.main) < 0.14 ? line(`M${CX - G.S + 2} 640Q${CX - G.S + 14} 596 ${CX - G.N - 50} 556`, C.mainHi, 5, { opacity: 0.9 }) : ''),
  });
  const legs = legsSvg(ctx, G, C, cast);
  // a belly hanging over a tucked-in belt
  const overhang = G.belly && G.tuck ? line(`M${CX - G.waist + 6} ${G.belt - 6}Q${CX} ${G.belt + 22} ${CX + G.waist - 6} ${G.belt - 6}`, C.mainSh, 5) : '';

  // body accessories
  let acc = '';
  if (extras.includes('whistleRed')) acc += whistle(CX + 22, 664, '#e10a23', '#1e1214', G);
  if (extras.includes('whistleSilver')) acc += whistle(CX - 30, 676, '#c9ced4', L.outfit.accent, G);
  if (extras.includes('whistleCord')) acc += whistle(CX + 34, 650, '#c9ced4', '#d8d2c8', G);
  if (extras.includes('pen') || extras.includes('penBlue')) {
    const px = CX + G.S * 0.42 + 10;
    const pc = L.outfit.accent;
    acc += path_(`M${px} 618h8v40h-8z`, { fill: pc, stroke: INK, 'stroke-width': 2.5 }) + line(`M${px + 11} 622v22`, '#c9ced4', 3);
  }
  if (extras.includes('usb')) {
    acc += line(`M${CX - G.N - 4} 524Q${CX - 30} 620 ${CX + 30} 676M${CX + G.N + 4} 524Q${CX + 50} 610 ${CX + 34} 676`, L.outfit.accent, 6) +
      path_(`M${CX + 22} 672h22v34h-22z`, { fill: '#2b2f36', stroke: INK, 'stroke-width': 3 }) + path_(`M${CX + 26} 706h14v10h-14z`, { fill: '#c9ced4', stroke: INK, 'stroke-width': 2.5 });
  }
  if (extras.includes('badge')) {
    const lc = mix(L.outfit.accent, '#e10a23', 0.5);
    acc += line(`M${CX - G.N - 4} 522Q${CX - 64} 610 ${CX - 66} 686M${CX + G.N + 4} 522Q${CX - 10} 630 ${CX - 54} 686`, lc, 5) +
      path_(`M${CX - 88} 686h52v64h-52z`, { fill: '#f6f6f2', stroke: INK, 'stroke-width': 3 }) +
      path_(`M${CX - 80} 696h20v22h-20z`, { fill: L.outfit.accent }) + line(`M${CX - 80} 730h34M${CX - 80} 740h24`, '#a3999a', 3);
  }
  if (extras.includes('chain')) {
    const ch = `M${CX - G.N - 2} 526Q${CX} 650 ${CX + G.N + 2} 526`;
    acc += line(ch, '#6a4210', 7, { opacity: 0.7 }) + line(ch, '#f2c45e', 4.5, { 'stroke-dasharray': '5 3' });
  }
  if (extras.includes('lapelPin')) acc += `<circle cx="${CX + G.N + 40}" cy="640" r="7" fill="#e8b04b" stroke="${INK}" stroke-width="2.5"/><circle cx="${CX + G.N + 38}" cy="638" r="2" fill="#fff"/>`;

  // ---- head
  let head = '';
  // ears
  const ex = F.hwC;
  const earPts = [[CX + ex - 10, 304], [CX + ex + 6, 296], [CX + ex + 19, 306], [CX + ex + 21, 330], [CX + ex + 14, 356], [CX + ex + 4, 374], [CX + ex - 10, 378]];
  const earIn = `M${CX + ex + 4} 312Q${CX + ex + 15} 316 ${CX + ex + 13} 338Q${CX + ex + 11} 352 ${CX + ex + 3} 356`;
  let ears = cel(ctx, spline(earPts), C.skin, C.skinSh, { off: [-7, -4], glow: ctx.glowHead, inner: line(earIn, C.skinSh, 4) });
  ears += cel(ctx, spline(earPts.map(mx)), C.skin, C.skinSh, { off: [-3, -4], glow: ctx.glowHead, inner: line(`M${CX - ex - 4} 312Q${CX - ex - 15} 316 ${CX - ex - 13} 338Q${CX - ex - 11} 352 ${CX - ex - 3} 356`, C.skinSh, 4) });
  if (extras.includes('pearls')) ears += `<circle cx="${CX + ex + 7}" cy="376" r="5" fill="#f6f2ea" stroke="${INK}" stroke-width="2"/>`;
  if (extras.includes('hoops')) {
    for (const k of [-1, 1]) ears += line(`M${CX + k * (ex + 8)} 372m-9 0a9 11 0 1 0 18 0a9 11 0 1 0-18 0`, '#e8b04b', 3.5);
  }
  if (extras.includes('studL')) ears += `<circle cx="${CX + ex + 8}" cy="372" r="4" fill="#e8b04b" stroke="${INK}" stroke-width="2"/>`;

  // face base + clipped details (hair cast shadow, cheeks, stubble)
  let faceIn = '';
  if (frontIds.length && !hair.noCast) faceIn += g(frontIds.map(use).join(''), { fill: C.skinSh, transform: 'translate(8 10)' });
  if (hair.noCast) faceIn += path_(`M180 230Q300 214 420 230L420 262Q300 244 180 262Z`, { fill: C.skinSh, opacity: 0.8 });
  if (hair.shine) faceIn += `<ellipse cx="262" cy="214" rx="36" ry="14" fill="${C.skinHi}" opacity=".75" transform="rotate(-24 262 214)"/>`;
  faceIn += `<ellipse cx="${CX - 60}" cy="362" rx="22" ry="12" fill="${C.skinHi}" opacity=".22"/>`;
  if (cast.eye.deep) {
    faceIn += `<ellipse cx="${CX - 45}" cy="${EYE_Y - 8}" rx="34" ry="18" fill="${C.skinSh}" opacity=".55"/><ellipse cx="${CX + 45}" cy="${EYE_Y - 8}" rx="34" ry="18" fill="${C.skinSh}" opacity=".7"/>`;
  }
  if (cast.brow.ridge) faceIn += line(`M${CX - 80} 312Q${CX - 45} 300 ${CX - 12} 314M${CX + 12} 314Q${CX + 45} 300 ${CX + 80} 312`, C.skinSh, 6, { opacity: 0.6 });
  const fh = cast.facial;
  if (fh === 'stubble' || fh === 'stubbleLight' || fh === 'stubbleWhite') {
    const col = fh === 'stubbleWhite' ? '#e8e4de' : C.hair;
    const op = { stubble: 0.17, stubbleLight: 0.11, stubbleWhite: 0.2 }[fh];
    faceIn += path_(beardD(F, 0, my, cast.mouth.w), { fill: col, opacity: op, 'fill-rule': 'evenodd' });
  }
  if (extras.includes('sunburn')) faceIn += `<ellipse cx="${CX}" cy="372" rx="78" ry="13" fill="#e2563f" opacity=".22"/>`;
  if (extras.includes('flushed')) faceIn += `<ellipse cx="${CX - 66}" cy="384" rx="26" ry="13" fill="#e2453f" opacity=".3"/><ellipse cx="${CX + 66}" cy="384" rx="26" ry="13" fill="#e2453f" opacity=".3"/>`;
  const bl = Math.max(E.blush, cast.blush || 0);
  if (bl > 0.05) {
    faceIn += `<ellipse cx="${CX - 64}" cy="382" rx="24" ry="11" fill="#ff5a6a" opacity="${r1(0.3 * bl + 0.05)}"/><ellipse cx="${CX + 64}" cy="382" rx="24" ry="11" fill="#ff5a6a" opacity="${r1(0.3 * bl + 0.05)}"/>`;
    if (bl > 0.8) faceIn += line(`M${CX - 74} 384l6-8M${CX - 62} 386l6-8M${CX + 58} 384l6-8M${CX + 70} 386l6-8`, '#e04a5a', 2.2, { opacity: 0.7 });
  }
  if (E.flush > 0.05) {
    faceIn += `<ellipse cx="${CX - 62}" cy="378" rx="30" ry="14" fill="#e8323f" opacity="${r1(0.32 * E.flush)}"/><ellipse cx="${CX + 62}" cy="378" rx="30" ry="14" fill="#e8323f" opacity="${r1(0.32 * E.flush)}"/><ellipse cx="${CX}" cy="366" rx="56" ry="10" fill="#e8323f" opacity="${r1(0.12 * E.flush)}"/>`;
  }
  if (extras.includes('oil')) faceIn += line(`M${CX - 86} 392q14-10 34-6`, '#2a2420', 8, { opacity: 0.55 }) + line(`M${CX - 80} 402q10-4 22-2`, '#2a2420', 4, { opacity: 0.4 });

  head += ears;
  head += cel(ctx, faceD, C.skin, C.skinSh, { off: [-16, -10], glow: ctx.glowHead, inner: faceIn });

  // eyes
  const eyeBase = cast.eye;
  const eyes = [-1, 1].map((dir) => ({
    cx: CX + dir * (eyeBase.dx || 46),
    cy: EYE_Y,
    dir,
    w: (eyeBase.w || 22) + 2,
  }));
  const ageCfg = cast.age ? { ...cast.age, top: hair.forehead || 0 } : null;
  head += ageSvg(ageCfg, F, C, ny, my, eyes);
  const lidSh = mix(C.skin, '#7a5a60', 0.5);
  for (const e of eyes) {
    const ee = E.eye;
    head += eyeSvg(ctx, {
      ...e,
      ht: (eyeBase.ht || 15) * 1.1,
      hb: 9,
      open: ee.open,
      hbK: ee.hb,
      tin: ee.tin,
      tout: ee.tout,
      smile: ee.smile,
      gx: ee.gx + (eyeBase.gx || 0),
      gy: ee.gy + (eyeBase.gy || 0),
      irisR: 11.5 * ee.iris * (eyeBase.irisK || 1),
      pupil: ee.pupil,
      iris: eyeBase.iris,
      irisHi: mix(eyeBase.iris, '#c89a70', 0.45),
      lidSh,
      lowLid: mix(C.skin, INK, 0.45),
      lidW: eyeBase.lash > 1 ? 6 : eyeBase.lash ? 5 : 4,
      lash: eyeBase.lash,
      closed: ee.closed,
      crease: eyeBase.crease || eyeBase.lash || ageCfg ? mix(C.skin, '#2a0c0e', 0.45) : null,
    });
    if (E.cheek > 0.3) head += line(`M${r1(e.cx - 12)} ${EYE_Y + 24}Q${r1(e.cx)} ${EYE_Y + 19} ${r1(e.cx + 12)} ${EYE_Y + 24}`, C.skinSh, 2.5, { opacity: 0.9 });
    if (E.bags > 0.05) {
      head += path_(`M${r1(e.cx - e.w * 0.9)} ${EYE_Y + 8}Q${r1(e.cx)} ${EYE_Y + 30} ${r1(e.cx + e.w * 0.9)} ${EYE_Y + 8}Q${r1(e.cx)} ${EYE_Y + 18} ${r1(e.cx - e.w * 0.9)} ${EYE_Y + 8}Z`, { fill: '#6a3a6e', opacity: r1(0.3 * E.bags) }) +
        line(`M${r1(e.cx - e.w * 0.75)} ${EYE_Y + 17}Q${r1(e.cx)} ${EYE_Y + 27} ${r1(e.cx + e.w * 0.75)} ${EYE_Y + 17}`, C.skinLn, 2.2, { opacity: r1(0.6 * E.bags) });
    }
  }
  // brows
  const browBy = 292 + (cast.brow.dy || 0);
  const brows = eyes
    .map((e) =>
      browSvg({
        cx: e.cx,
        dir: e.dir,
        by: browBy,
        t: cast.brow.t * 1.25,
        arch: cast.brow.arch,
        e: e.dir < 0 ? E.browL : E.browR,
        color: C.brow,
        opacity: cast.brow.sparse ? 0.75 : undefined,
      }),
    )
    .join('');
  let scar = '';
  if (extras.includes('scar')) {
    const sxp = CX + 45 + 6;
    scar = line(`M${sxp - 4} ${browBy - 14}L${sxp + 6} ${browBy + 14}`, C.skin, 5) + line(`M${sxp - 6} ${browBy - 18}L${sxp + 8} ${browBy + 18}`, mix(C.skin, '#f6dccb', 0.5), 2.5);
  }
  if (E.furrow > 0.05) head += line(`M${CX - 7} ${browBy + 2}q-3 8 0 16M${CX + 7} ${browBy + 2}q3 8 0 16`, C.skinLn, 2.4, { opacity: r1(0.7 * E.furrow) });
  if (!hair.browsOver) head += brows + scar;

  head += noseSvg(cast.nose, C, ny);

  // facial hair below the mouth line
  let mustache = '';
  if (fh === 'beard') {
    head += cel(ctx, beardD(F, 6, my, cast.mouth.w + 2), C.hairBase, C.hairSh, {
      off: [-8, -6],
      sw: 3.5,
      rule: 'evenodd',
      inner: line(`M${CX - 70} 410q4 20 14 34M${CX + 70} 410q-4 20-14 34M${CX - 20} 466q20 8 40 0`, C.hairHi, 2.5, { opacity: 0.5 }),
    });
  }
  head += mouthSvg(E.mouth, cast.mouth, C, my);
  if (fh === 'mustacheShort') {
    mustache = spline([[CX - 32, my - 2, 1], [CX - 24, my - 15], [CX, my - 18], [CX + 24, my - 15], [CX + 32, my - 2, 1], [CX + 14, my - 8], [CX, my - 9], [CX - 14, my - 8]]);
  } else if (fh === 'mustacheThick') {
    mustache = spline([[CX - 40, my + 2, 1], [CX - 30, my - 16], [CX, my - 21], [CX + 30, my - 16], [CX + 40, my + 2, 1], [CX + 20, my - 5], [CX, my - 7], [CX - 20, my - 5]]);
  }
  if (mustache) head += flat(ctx, mustache, C.hairBase, C.hairSh, { sw: 3, stop: 0.75 });

  // hair over the face
  head += hairFront;
  if (hair.browsOver) head += g(brows, { opacity: 0.9 }) + scar;

  if (extras.includes('bolt')) {
    const bx = CX + F.hwC - 6;
    head += line(`M${bx - 4} 250L${bx + 6} 266L${bx - 2} 270L${bx + 8} 290`, mix(C.skin, C.hair, 0.25), 4.5);
  }

  // pencil behind the (character's) right ear
  if (extras.includes('pencil')) {
    head += g(
      path_('M-6 -40h12v70l-6 12-6-12z', { fill: '#e8b04b', stroke: INK, 'stroke-width': 3 }) +
        path_('M-6 -40h12v-10h-12z', { fill: '#ff8f8f', stroke: INK, 'stroke-width': 3 }) +
        path_('M-6 30l6 12 6-12z', { fill: '#f1d2a6', stroke: INK, 'stroke-width': 2.5 }) +
        line('M0 -36v60', mix('#e8b04b', '#7a4a10', 0.4), 2.5),
      { transform: `translate(${CX - F.hwC - 8} 300) rotate(-38)` },
    );
  }

  // headgear on top of the hair
  if (cast.headgear === 'sunglasses' || cast.headgear === 'readers') {
    const sun = cast.headgear === 'sunglasses';
    const lens = sun ? '#16181c' : '#dfe8f0';
    const y = sun ? 206 : 208;
    const rx = sun ? 30 : 24;
    const ry = sun ? 13 : 9;
    head += line(`M${CX - 34 - rx} ${y}Q${CX - 90} ${y + 4} ${CX - 104} ${y + 18}M${CX + 34 + rx} ${y}Q${CX + 90} ${y + 4} ${CX + 104} ${y + 18}`, sun ? INK : '#5a4a42', 4);
    for (const s of [-1, 1]) {
      head += `<ellipse cx="${CX + s * 34}" cy="${y}" rx="${rx}" ry="${ry}" fill="${lens}" opacity="${sun ? 1 : 0.7}" stroke="${sun ? INK : '#5a4a42'}" stroke-width="${sun ? 4 : 3.5}"/>`;
      head += line(`M${CX + s * 34 - rx * 0.5} ${y - 2}l${r1(rx * 0.5)} -5`, '#ffffff', 3, { opacity: sun ? 0.6 : 0.8 });
    }
    head += line(`M${CX - 10} ${y - 2}Q${CX} ${y - 7} ${CX + 10} ${y - 2}`, sun ? INK : '#5a4a42', 4);
  }

  // glasses on the face
  if (cast.glasses) {
    const kind = cast.glasses;
    let gl = '';
    if (kind === 'rect' || kind === 'thick') {
      const fr = kind === 'thick' ? mix('#5a3a24', C.skin, 0.1) : INK;
      const w = kind === 'thick' ? 7 : 3.5;
      const y0 = kind === 'thick' ? 308 : 310;
      const y1 = kind === 'thick' ? 354 : 352;
      for (const s of [-1, 1]) {
        const xi = CX + s * 13;
        const xo = CX + s * 75;
        const xa = Math.min(xi, xo);
        const lensD = `M${xa + 8} ${y0}h${Math.abs(xo - xi) - 16}q8 0 8 8v${y1 - y0 - 16}q0 8-8 8h-${Math.abs(xo - xi) - 16}q-8 0-8-8v-${y1 - y0 - 16}q0-8 8-8z`;
        gl += line(`M${xa + 12} ${y1 - 8}l16-30M${xa + 26} ${y1 - 6}l10-18`, '#ffffff', 3, { opacity: 0.35 });
        gl += path_(lensD, { fill: '#d8e8ff', 'fill-opacity': 0.05, stroke: INK, 'stroke-width': kind === 'thick' ? w + 3.5 : w });
        if (kind === 'thick') gl += line(lensD, fr, w);
        gl += line(`M${xo} ${y0 + 10}L${CX + s * (F.hwC + 4)} ${y0 + 8}`, kind === 'thick' ? INK : INK, kind === 'thick' ? 6 : 3.5);
      }
      gl += line(`M${CX - 13} ${y0 + 12}Q${CX} ${y0 + 4} ${CX + 13} ${y0 + 12}`, kind === 'thick' ? INK : INK, kind === 'thick' ? 6 : 3.5);
    } else if (kind === 'roundLow') {
      for (const s of [-1, 1]) {
        gl += `<circle cx="${CX + s * 31}" cy="368" r="20" fill="#d8e8ff" fill-opacity=".12" stroke="${mix('#8a7a5a', INK, 0.3)}" stroke-width="3.5"/>`;
        gl += line(`M${CX + s * 31 - 10} 372l10-14`, '#fff', 2.5, { opacity: 0.45 });
        gl += line(`M${CX + s * 51} 364L${CX + s * (F.hwC + 4)} 344`, mix('#8a7a5a', INK, 0.3), 3);
      }
      gl += line(`M${CX - 11} 366Q${CX} 360 ${CX + 11} 366`, mix('#8a7a5a', INK, 0.3), 3.5);
    }
    head += gl;
  }

  // overlays
  if (E.sweat > 0.05) {
    const sxp = CX + F.hwC - 18;
    const syp = 270;
    const sc = E.sweat;
    head += g(
      path_('M0 0C7 11 11 18 11 24A11 11 0 0 1-11 24C-11 18-7 11 0 0Z', { fill: '#cfe9ff', stroke: INK, 'stroke-width': 3 }) +
        `<ellipse cx="-4" cy="22" rx="3" ry="5" fill="#fff"/>`,
      { transform: `translate(${sxp} ${syp}) scale(${r1(sc)})` },
    );
  }

  // ---- arms (before the glow, which outlines every limb drawn so far)
  // head-space point -> body space, so a hand meets the face whatever the head pose
  const headPt = (p) => {
    const a = (rot * Math.PI) / 180;
    const x = p[0] + pdx - 300;
    const y = p[1] + pdy - 480;
    return [300 + x * Math.cos(a) - y * Math.sin(a), 480 + x * Math.sin(a) + y * Math.cos(a) - bodyDy];
  };
  const H = { chin: headPt([CX, F.chinY]), mouth: headPt([CX + 2, my + 2]) };
  const gestureName = gestureOverride || (cast.gestures && cast.gestures[emo.id]) || DEFAULT_GESTURE[emo.id] || 'relaxed';
  const arms = gesturePlan(gestureName, G, H);
  const sleeveFill = { trainingTop: C.accent, apron: C.accent }[cast.outfit] || C.main;
  const sleeveOpt = {
    fill: sleeveFill,
    sh: clothSh(sleeveFill),
    cuff: { blazer: C.accent, suit: C.accent, tieShirt: mix(C.main, '#2a1430', 0.08), specialKit: C.accent, specialGk: '#10c4ee' }[cast.outfit],
    stripes: cast.outfit === 'trackJacket' ? C.accent : null,
    armband: extras.includes('armband') ? L.outfit.accent : null,
  };
  const layer = (name) => armsLayer(ctx, arms.filter((a) => (a.layer || 'body') === name), G, C, cast, sleeveOpt);
  const armsBehind = layer('behind');
  const armsBack = layer('back');
  const armsBody = layer('body');
  const armsTop = layer('top');

  // ---- assemble
  const tone = ch.tone || '#f4f4f2';
  const glowC = lum(tone) < 0.3 ? mix(tone, '#f4f4f2', 0.4) : tone;
  const glowPaths = (list) => list.map(use).join('');
  const glow = `<g stroke="${glowC}" stroke-width="10" opacity=".42">${g(glowPaths(ctx.glowBody), { transform: bodyT })}${g(glowPaths(ctx.glowHead), { transform: headT })}</g>`;

  const hairBack = (hair.back || []).map(hairPart).join('');
  const hairOver = (hair.over || []).map(hairPart).join('');

  // tucked-in tops go under the waistband; loose ones hang over it
  const body1 = g(armsBehind, { transform: bodyT }) ;
  const body2 = g(fit.back + armsBack + (G.tuck ? '' : legs), { transform: bodyT });
  const body3 = g(neck + (fit.under || '') + torso + (G.tuck ? legs + overhang : '') + fit.front + acc + armsBody, { transform: bodyT });

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 600 800" width="600" height="800">`;
  svg += `<defs>${ctx.defs.join('')}</defs>`;
  svg += `<g transform="${FIG}" fill="none" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">`;
  svg += glow;
  svg += body1;
  svg += g(hairBack, { transform: headT });
  svg += body2;
  svg += body3;
  svg += g(hairOver, { transform: headT });
  svg += g(head, { transform: headT });
  svg += g(armsTop, { transform: bodyT });
  svg += '</g></svg>\n';
  return mergePaths(svg);
}

// ---------------------------------------------------------------- main

function main() {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  const only = process.argv.slice(2);
  let files = 0;
  let bytes = 0;
  manifest.characters.forEach((ch, ci) => {
    if (only.length && !only.includes(ch.id)) return;
    const dir = path.join(OUT_DIR, ch.id);
    fs.mkdirSync(dir, { recursive: true });
    manifest.emotions.forEach((emo, ei) => {
      const svg = portrait(ch, emo, ci, ei);
      fs.writeFileSync(path.join(dir, emo.id + '.svg'), svg);
      files++;
      bytes += Buffer.byteLength(svg);
    });
  });
  (manifest.players || []).forEach((pl, pi) => {
    if (only.length && !only.includes(pl.id)) return;
    const cast = playerCast(pl.id);
    const dir = path.join(PLAYER_DIR, pl.id);
    fs.mkdirSync(dir, { recursive: true });
    manifest.emotions.forEach((emo, ei) => {
      const svg = portrait(pl, emo, 40 + pi, ei, cast);
      fs.writeFileSync(path.join(dir, emo.id + '.svg'), svg);
      files++;
      bytes += Buffer.byteLength(svg);
    });
    const emo = manifest.emotions.find((e) => e.id === (pl.card && pl.card.emotion)) || manifest.emotions[0];
    const card = playerCard(portrait(pl, emo, 40 + pi, 9, cast, pl.card && pl.card.gesture), pl.card && pl.card.ground);
    fs.mkdirSync(CARD_DIR, { recursive: true });
    fs.writeFileSync(path.join(CARD_DIR, pl.id + '.svg'), card);
    files++;
    bytes += Buffer.byteLength(card);
  });
  console.log(`portraits: ${files} files, ${(bytes / 1024).toFixed(1)} KB`);
}

/**
 * The app's player image: a square crop of a portrait (head to waist) on the
 * special card ground, an ink square with one gold slab at the lean of the mark.
 * An ordinary card (`card.ground: "normal"`) has a cyan slab and no gold.
 */
function playerCard(svg, kind) {
  const slab = kind === 'normal' ? '#10c4ee' : GOLD;
  const edge = kind === 'normal' ? '#f6f6f2' : '#10c4ee';
  const head = /^<svg[^>]*>/.exec(svg)[0];
  const ground =
    '<rect x="40" y="40" width="520" height="520" fill="#0a2533"/>' +
    `<path d="M318 40h150L330 560H180z" fill="${slab}"/>` +
    `<path d="M486 40h18L366 560h-18z" fill="${edge}"/>`;
  return svg
    .replace(head, '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="40 40 520 520" width="512" height="512">')
    .replace('</defs>', '</defs>' + ground);
}

if (require.main === module) main();

// prompts.js reads the same choices, so the image prompts match the generated art
module.exports = { CAST, PLAYER_CAST, playerCast, DEFAULT_GESTURE, BUILDS };
