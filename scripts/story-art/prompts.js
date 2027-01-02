#!/usr/bin/env node
'use strict';
/*
 * Image-generator prompts for hand-drawn (anime 2D) versions of the Story art.
 *
 * Reads story/art/manifest.json (each character's `look`) and the choices of
 * portraits.js (build, gesture per emotion), and writes one Markdown file per
 * character to story/art/prompts/<id>.md, plus story/art/prompts/README.md.
 *
 *   node scripts/story-art/prompts.js            every character and special player
 *   node scripts/story-art/prompts.js thu-ha luc only the ids given
 *
 * Each file has a fixed character block (repeat it word for word in every
 * prompt so the face and clothes stay the same), a turnaround sheet prompt
 * and one portrait prompt per emotion. Pictures made from them go next to the
 * SVG as .png or .webp and the server uses them first (story/art/README.md).
 */

const fs = require('fs');
const path = require('path');
const { CAST, playerCast, DEFAULT_GESTURE } = require('./portraits');

const ROOT = path.resolve(__dirname, '..', '..');
const MANIFEST = path.join(ROOT, 'story', 'art', 'manifest.json');
const OUT = path.join(ROOT, 'story', 'art', 'prompts');

const STYLE =
  'High-quality Japanese anime character illustration, 2D, clean line art, soft cel shading, ' +
  'gentle warm lighting, consistent proportions, no 3D, no text, no watermark, no logo, no signature';
const NEGATIVE =
  '3D render, photo, realistic skin texture, extra fingers, missing fingers, fused hands, extra limbs, ' +
  'cropped head, text, letters, numbers, watermark, logo, signature, frame, busy background, ' +
  'revealing clothing, sexualised pose';

/** English expression for each emotion id (the manifest describes them in Vietnamese). */
const FACE = {
  'binh-thuong': 'calm neutral expression, relaxed eyebrows, mouth closed',
  vui: 'warm closed-mouth smile, eyes slightly curved, cheeks lifted',
  cuoi: 'laughing out loud, mouth wide open showing the upper teeth, eyes closed into happy arcs, light blush',
  buon: 'sad expression, inner eyebrows raised, eyes half lowered, small downturned mouth',
  gian: 'angry expression, eyebrows drawn down into a V, narrowed eyes, clenched teeth, flushed cheeks',
  'ngac-nhien': 'surprised expression, eyebrows raised high, eyes wide open, small round open mouth',
  'lo-lang': 'worried expression, inner eyebrows raised, eyes glancing to the side, wavy mouth, a drop of sweat at the temple',
  'suy-tu': 'thoughtful expression, one eyebrow raised, eyes looking up and to the side, mouth pressed to one side',
  met: 'exhausted expression, heavy half-closed eyelids, dark circles under the eyes, mouth slightly open, slumped shoulders',
};

/** The gestures of portraits.js (gesturePlan), in words. "Right" is the character's right. */
function gestureText(name, fem) {
  return {
    relaxed: 'both arms relaxed at the sides',
    hips: 'both hands on the hips, elbows out',
    hipOne: 'left hand on the hip, right arm relaxed at the side',
    hipTablet: 'left hand on the hip, right hand holding a tablet down at her side',
    folder: 'right hand holding a manila document folder down at her side, left arm relaxed',
    clipboard: 'right hand holding a tactics clipboard at the waist, left arm relaxed',
    ledger: 'holding an old dark red ledger book in front of the waist with both hands',
    crossed: 'arms crossed over the chest',
    behindBack: 'hands clasped behind the back, standing straight',
    pocket: 'right hand in the trouser pocket, left arm relaxed',
    wave: 'right hand raised in a friendly wave, palm open, left arm relaxed',
    thumbUp: 'thumbs up with the right hand in front of the chest, left arm relaxed',
    laugh: fem
      ? 'covering the mouth with the back of the right hand while laughing, left hand on the stomach'
      : 'scratching the back of the head with the right hand, left hand on the stomach',
    laughHip: 'covering the mouth with the right hand while laughing, left hand on the hip',
    claspLow: 'hands clasped together low in front of the body',
    claspChest: 'hands clasped nervously in front of the chest',
    fists: 'right fist raised in front of the chest, left hand clenched into a fist at the side',
    handsUp: 'both hands raised to shoulder height, palms open toward the viewer',
    chinThink: 'right fist resting under the chin, left arm across the body supporting the right elbow',
    neckRub: 'rubbing the back of the neck with the right hand, left arm relaxed',
  }[name];
}

/** A plain colour word for a hex value (image models follow words better than hex). */
const NAMED = [
  ['black', '#16161a'], ['ink navy', '#0a2533'], ['navy', '#24324a'], ['dark navy', '#1d2233'], ['charcoal', '#3a3a40'],
  ['dark grey', '#4b4e53'], ['grey', '#8a8d91'], ['light grey', '#c4c4c4'], ['off-white', '#f1efe9'], ['cream', '#efe5d4'],
  ['white', '#ffffff'], ['beige', '#c8b48a'], ['khaki', '#a8956b'], ['olive', '#6b7a4a'], ['dark olive', '#4a4038'],
  ['forest green', '#24452f'], ['dark green', '#1c3324'], ['green', '#2f9e5b'], ['emerald', '#1f7a43'], ['mint green', '#c7d6c4'],
  ['cyan', '#10c4ee'], ['light blue', '#9db8d6'], ['denim blue', '#3d5f8f'], ['dark denim', '#2b3550'], ['red', '#e10a23'],
  ['crimson', '#b3202a'], ['burgundy', '#7a0012'], ['brick red', '#9b3b3b'], ['purple', '#3f2a5a'], ['mustard yellow', '#e8b04b'],
  ['golden yellow', '#e3c23a'], ['gold', '#ffc83d'], ['brown', '#5b4c33'], ['tan', '#8a5a34'], ['dark brown', '#3a302b'],
  ['mauve', '#8a6b74'], ['indigo', '#2b3454'], ['steel grey', '#6a6d73'], ['dusty plum', '#3a3036'],
];
function rgb(h) {
  const s = h.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
}
function colourName(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return '';
  const c = rgb(hex);
  let best = NAMED[0];
  let bd = Infinity;
  for (const n of NAMED) {
    const d = rgb(n[1]).reduce((a, v, i) => a + (v - c[i]) ** 2, 0);
    if (d < bd) {
      bd = d;
      best = n;
    }
  }
  return best[0];
}

const BUILD_TEXT = {
  female: 'slim and slender with a defined waist, graceful posture',
  woman: 'average slim build with a feminine figure',
  matron: 'small, soft middle-aged figure',
  athletic: 'athletic footballer build, broad shoulders',
  heavy: 'heavy build with a round belly',
  stocky: 'stocky, solid build',
  thin: 'thin, wiry build',
  slim: 'slim build',
  soft: 'average, slightly soft build',
  male: 'average build',
};

function skinText(hex) {
  const [r, g, b] = rgb(hex);
  const l = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (l > 0.78) return 'fair skin';
  if (l > 0.68) return 'light skin';
  if (l > 0.58) return 'light tan skin';
  if (l > 0.45) return 'tan skin';
  return 'brown skin';
}

/** Everyone else in the story is Vietnamese. */
const NATION = {
  tiago: 'Portuguese', 'tiago-marlen': 'Portuguese', dario: 'Croatian', 'dario-brask': 'Croatian',
  oren: 'German', 'oren-kastell': 'German', caio: 'Brazilian', 'caio-venturim': 'Brazilian', loki: 'French',
};

/** The fixed description of one character, repeated in every prompt. */
function characterBlock(id, look, cast) {
  const parts = [];
  const young = look.age && look.age < 18;
  const who = look.gender === 'female' ? (young ? 'girl' : 'woman') : young ? 'boy' : 'man';
  parts.push(`${look.age ? look.age + '-year-old ' : ''}${NATION[id] || 'Vietnamese'} ${who}`);
  parts.push(BUILD_TEXT[cast.build || 'male'] || look.build || '');
  if (look.face) parts.push(`${look.face} face`);
  parts.push(skinText(look.skin));
  if (look.hair) parts.push(`hair: ${look.hair.style} (${colourName(look.hair.color)})`);
  if (cast.eye && cast.eye.iris) parts.push(`${colourName(cast.eye.iris) === 'black' ? 'dark brown' : colourName(cast.eye.iris)} eyes`);
  if (look.brows) parts.push(`${look.brows} eyebrows`);
  if (look.facialHair) parts.push(look.facialHair);
  if (look.glasses) parts.push(look.glasses);
  if (look.headwear) parts.push(look.headwear);
  if (look.outfit) {
    const main = colourName(look.outfit.main);
    const acc = colourName(look.outfit.accent);
    parts.push(`wearing ${look.outfit.type} (main colour ${main}, accent ${acc})`);
  }
  if (look.bottom) parts.push(`${look.bottom.type} (${colourName(look.bottom.color)})`);
  for (const e of look.extras || []) parts.push(e);
  return parts.filter(Boolean).join(', ');
}

function fileFor(entry, kind, manifest, cast) {
  const look = entry.look;
  const block = characterBlock(entry.id, look, cast);
  const fem = look.gender === 'female';
  const folder = kind === 'player' ? `players/${entry.id}` : `characters/${entry.id}`;
  const lines = [];
  lines.push(`# ${entry.names[0].replace('{hlv}', 'HLV (người chơi)')} (\`${entry.id}\`)`);
  lines.push('');
  if (look.note) lines.push(`> ${look.note}`, '');
  lines.push('File sinh tự động bằng `node scripts/story-art/prompts.js` từ `story/art/manifest.json`; sửa ngoại hình ở manifest rồi chạy lại.');
  lines.push('');
  lines.push('## Khối nhân vật');
  lines.push('');
  lines.push('Giữ nguyên câu này trong mọi prompt để khuôn mặt và trang phục không đổi giữa các ảnh:');
  lines.push('');
  lines.push('```text', block, '```', '');
  lines.push('## Bảng nhân vật (trước, nghiêng, sau)');
  lines.push('');
  lines.push('Sinh ảnh này trước, rồi dùng nó làm ảnh tham chiếu (image reference / character reference) cho các chân dung bên dưới.');
  lines.push('');
  lines.push('```text');
  lines.push(
    `Create a professional 2D anime character reference sheet of the same character: ${block}. ` +
      'Show the character in three full-body views side by side: front view, side view, back view. ' +
      'Clean character turnaround layout, consistent proportions in every view, neutral standing poses, arms relaxed, ' +
      `plain light cream background. ${STYLE}.`,
  );
  lines.push('```', '');
  lines.push('## Chân dung theo cảm xúc');
  lines.push('');
  lines.push(`Khung 3:4 (xuất 600 × 800 hoặc 1200 × 1600), nửa người từ đỉnh đầu tới giữa đùi, nhìn thẳng, đầu ở giữa chiều ngang, mắt ở khoảng 1/5 chiều cao ảnh. Lưu thành \`story/art/${folder}/<cảm xúc>.png\` (nền trong suốt).`);
  lines.push('');
  for (const emo of manifest.emotions) {
    const gname = (cast.gestures && cast.gestures[emo.id]) || DEFAULT_GESTURE[emo.id] || 'relaxed';
    const gesture = gestureText(gname, fem);
    lines.push(`### \`${emo.id}\` (${emo.label})`);
    lines.push('');
    lines.push('```text');
    lines.push(
      `${STYLE}. Thigh-up portrait of the same character: ${block}. Facing the viewer, standing, centred, ` +
        `head near the top with the eyes at about one fifth of the image height, body cut at mid-thigh. ` +
        `${FACE[emo.id]}. Pose: ${gesture}. Transparent background (or a flat plain light cream background to cut out). Aspect ratio 3:4.`,
    );
    lines.push('```', '');
  }
  if (kind === 'player') {
    lines.push('## Ảnh thẻ cầu thủ');
    lines.push('');
    lines.push(`Ảnh vuông 512 × 512 cho app: lưu thành \`apps/mobile/assets/game/player/${entry.id}.png\` (xoá file \`.svg\` cùng tên), rồi chạy \`npm run sync-assets\` trong \`apps/mobile\`.`);
    lines.push('');
    const g = gestureText((entry.card && entry.card.gesture) || 'relaxed', fem);
    lines.push('```text');
    lines.push(
      `${STYLE}. Square football trading card portrait of the same character: ${block}. Head to waist, facing the viewer, ` +
        `${FACE[(entry.card && entry.card.emotion) || 'vui']}. Pose: ${g}. Background: flat dark ink navy with one bold diagonal gold stripe and a thin cyan stripe behind the character. Aspect ratio 1:1.`,
    );
    lines.push('```', '');
  }
  lines.push('## Negative prompt');
  lines.push('');
  lines.push('```text', NEGATIVE, '```', '');
  return lines.join('\n');
}

function main() {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  const only = process.argv.slice(2);
  fs.mkdirSync(OUT, { recursive: true });
  const index = [];
  let n = 0;
  for (const ch of manifest.characters) {
    if (only.length && !only.includes(ch.id)) continue;
    fs.writeFileSync(path.join(OUT, ch.id + '.md'), fileFor(ch, 'character', manifest, CAST[ch.id]));
    index.push(`| [${ch.names[0]}](${ch.id}.md) | Nhân vật | \`story/art/characters/${ch.id}/\` |`);
    n++;
  }
  for (const pl of manifest.players || []) {
    if (only.length && !only.includes(pl.id)) continue;
    fs.writeFileSync(path.join(OUT, pl.id + '.md'), fileFor(pl, 'player', manifest, playerCast(pl.id)));
    index.push(`| [${pl.names[0]}](${pl.id}.md) | Cầu thủ đặc biệt | \`story/art/players/${pl.id}/\` |`);
    n++;
  }
  if (!only.length) {
    const readme = [
      '# Prompt vẽ lại nhân vật theo phong cách anime 2D',
      '',
      'File sinh tự động bằng `node scripts/story-art/prompts.js` từ `story/art/manifest.json` và các lựa chọn của `scripts/story-art/portraits.js` (dáng người, cử chỉ theo cảm xúc). Sửa ngoại hình ở manifest rồi chạy lại, đừng sửa tay các file này.',
      '',
      '## Cách dùng',
      '',
      '1. Mở file của nhân vật, sinh **bảng nhân vật** (trước, nghiêng, sau) trước.',
      '2. Dùng bảng đó làm ảnh tham chiếu nhân vật trong công cụ vẽ ảnh, rồi sinh 9 **chân dung theo cảm xúc**. Mỗi prompt đều chứa nguyên **khối nhân vật**, để mặt và quần áo giữ giống nhau.',
      '3. Xuất nền trong suốt, khung 3:4, nửa người từ đỉnh đầu tới giữa đùi, mắt ở khoảng 1/5 chiều cao ảnh. Huy hiệu tên trong app cắt mặt theo vị trí này.',
      '4. Đặt file cạnh ảnh SVG cùng tên: `story/art/characters/<id>/<cảm xúc>.png` (hoặc `.webp`). Server tự dùng PNG/WebP trước SVG, không cần sửa code. Script sinh SVG không bao giờ ghi đè PNG/WebP.',
      '5. Thiếu cảm xúc nào thì app dùng ảnh `binh-thuong` của nhân vật đó. Nên làm đủ 9 cảm xúc của một nhân vật cùng lúc để nét vẽ đồng đều.',
      '',
      'Thứ tự nên làm: Thu Hà, HLV, thầy Cường, Lực, ông Đạt (xuất hiện nhiều nhất ở Chương 1), rồi tới những người còn lại.',
      '',
      'Isagi Yoichi không có prompt vì đó là nhân vật của một bộ truyện khác.',
      '',
      'Ảnh của giao diện app (sảnh, thẻ chế độ, gacha, đăng nhập) có prompt riêng ở [ui.md](ui.md), file đó viết tay.',
      '',
      '| Nhân vật | Loại | Thư mục ảnh |',
      '|---|---|---|',
      ...index,
      '',
    ].join('\n');
    fs.writeFileSync(path.join(OUT, 'README.md'), readme);
  }
  console.log(`prompts: ${n} files in story/art/prompts`);
}

main();
