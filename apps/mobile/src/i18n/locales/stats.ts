/**
 * Names of the player attributes, attribute groups and feet: `src/lib/constants.ts`,
 * `src/lib/playerProgress.ts`, `src/lib/playerFoot.ts` and
 * `src/features/players/playerDisplay.ts`. Keys are `stats.<key>`.
 *
 * One attribute has one entry, whatever code a catalogue stores it under: the
 * card's `standingTackle` and the engine's `tackle` both read `attr.standingTackle`,
 * `pace` and `speed` both read `attr.pace`.
 */
import { defineLocale } from '../define';

export const stats = defineLocale({
  // Attributes (GLOSSARY.md, "Attributes"). The key is the card's stat key.
  'attr.finish': { vi: 'Dứt điểm', en: 'Finishing' },
  'attr.heading': { vi: 'Đánh đầu', en: 'Heading' },
  'attr.kickingPower': { vi: 'Lực sút', en: 'Shot power' },
  'attr.curve': { vi: 'Sút xoáy', en: 'Curl' },
  'attr.lowPass': { vi: 'Chuyền sệt', en: 'Low pass' },
  'attr.loftedPass': { vi: 'Chuyền bổng', en: 'Lofted pass' },
  'attr.vision': { vi: 'Tầm nhìn', en: 'Vision' },
  'attr.attackingAwareness': { vi: 'Nhận thức tấn công', en: 'Attacking awareness' },
  'attr.defensiveAwareness': { vi: 'Nhận thức phòng thủ', en: 'Defensive awareness' },
  'attr.defensiveEngagement': { vi: 'Tham gia phòng ngự', en: 'Defensive engagement' },
  'attr.aggression': { vi: 'Quyết liệt', en: 'Aggression' },
  'attr.setPieceTaking': { vi: 'Đá phạt', en: 'Set piece taking' },
  'attr.duels': { vi: 'Tranh chấp', en: 'Duels' },
  'attr.pace': { vi: 'Tốc độ', en: 'Pace' },
  'attr.acceleration': { vi: 'Tăng tốc', en: 'Acceleration' },
  'attr.stamina': { vi: 'Thể lực', en: 'Stamina' },
  'attr.balance': { vi: 'Thăng bằng', en: 'Balance' },
  'attr.jumping': { vi: 'Bật nhảy', en: 'Jumping' },
  'attr.technique': { vi: 'Kỹ thuật', en: 'Technique' },
  'attr.determination': { vi: 'Quyết đoán', en: 'Determination' },
  'attr.strength': { vi: 'Sức mạnh', en: 'Strength' },
  'attr.standingTackle': { vi: 'Tắc bóng', en: 'Tackling' },
  'attr.slidingTackle': { vi: 'Xoạc bóng', en: 'Sliding tackle' },
  'attr.dribbling': { vi: 'Rê bóng', en: 'Dribbling' },
  'attr.gkParrying': { vi: 'Cản phá', en: 'Parrying' },
  'attr.gkKeeping': { vi: 'Bắt bóng', en: 'Handling' },
  'attr.gkReflex': { vi: 'Phản xạ', en: 'Reflexes' },
  'attr.gkDiving': { vi: 'Đổ người', en: 'Diving' },
  'attr.gkReach': { vi: 'Tầm với', en: 'Reach' },

  // Headings of the attribute groups on the profile and in the add-points sheet.
  'group.shootingPassing': { vi: 'Sút và chuyền', en: 'Shooting and passing' },
  'group.attacking': { vi: 'Tấn công', en: 'Attacking' },
  'group.passing': { vi: 'Chuyền bóng', en: 'Passing' },
  'group.technique': { vi: 'Kỹ thuật', en: 'Technique' },
  'group.physical': { vi: 'Thể chất', en: 'Physical' },
  'group.mentality': { vi: 'Tư duy', en: 'Mentality' },
  'group.defending': { vi: 'Phòng ngự', en: 'Defending' },
  'group.goalkeeping': { vi: 'Thủ môn', en: 'Goalkeeping' },

  // The six corners of the radar. The key is the axis key of RADAR_AXES.
  'radar.speed': { vi: 'Tốc độ', en: 'Pace' },
  'radar.defense': { vi: 'Phòng ngự', en: 'Defending' },
  'radar.pass': { vi: 'Chuyền', en: 'Passing' },
  'radar.dribble': { vi: 'Rê bóng', en: 'Dribbling' },
  'radar.shoot': { vi: 'Sút', en: 'Shooting' },
  'radar.offense': { vi: 'Tấn công', en: 'Attacking' },

  // Feet (logic.md 25.38). The weak-foot key is the level, 1 to 5.
  'foot.left': { vi: 'Trái', en: 'Left' },
  'foot.right': { vi: 'Phải', en: 'Right' },
  /** One letter, for tight lists: "P·4" is right foot, weak-foot level 4. */
  'footShort.left': { vi: 'T', en: 'L' },
  'footShort.right': { vi: 'P', en: 'R' },
  'weakFoot.1': { vi: 'Một chân', en: 'One-footed' },
  'weakFoot.2': { vi: 'Yếu', en: 'Weak' },
  'weakFoot.3': { vi: 'Trung bình', en: 'Average' },
  'weakFoot.4': { vi: 'Khá', en: 'Good' },
  'weakFoot.5': { vi: 'Hai chân', en: 'Two-footed' },
});
