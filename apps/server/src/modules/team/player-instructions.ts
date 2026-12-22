/**
 * logic.md 7.8: individual player instructions ("chỉ đạo cá nhân"), the fourth
 * tactics layer: team tactics (7.1) → coach play style (7.7) → player style
 * (5.10) → the coach's orders for each player of the starting XI.
 *
 * This file holds the catalogue (IG / IT), the checks done on save (PI10), the
 * merge behind POST /api/v1/tactics (IA, PI8), the filter by lineup slot (PI7)
 * and the choice of the opponent a man-marking order points at (MM1, MM2).
 * What an instruction does in a match is in
 * match/match-player-instruction.util.ts.
 *
 * Keep this file free of imports: the client gets a copy of the catalogue at
 * apps/mobile/src/lib/playerInstructions.ts (plan.md 40.7), with a test that
 * compares the two, as for the player styles. The groups `keeper` and `duties`
 * of table IG are phase 2 and not here yet.
 */

// ─── Types (IA) ──────────────────────────────────────────────────────────────

export type DefensiveSupportInstruction = "stay_forward" | "come_back";
export type MarkingInstruction = "tight" | "man";
export type PressingInstruction = "press_more" | "hold_shape";
export type TacklingInstruction = "hard" | "careful";
export type ForwardRunsInstruction = "stay_back" | "get_forward";
export type BoxRunsInstruction = "into_box" | "edge";
export type RunTypeInstruction = "in_behind" | "come_short";
export type WidthInstruction = "stay_wide" | "cut_inside";
export type MoreLessInstruction = "more" | "less";
export type PassingInstruction = "safe" | "risky";

/**
 * MM: who a man-marking order points at. Turned into one opponent at kick-off
 * (MM1). By player: `playerId` is the card id (`players.id`); the opponent's
 * `userPlayerId`, the id a client knows him by during a match, is accepted too.
 */
export type MarkTarget =
  | { by: "position"; position: string }
  | { by: "star" }
  | { by: "player"; playerId: number; position?: string };

/** One player's instructions. A missing group is the default (plays as before, PI1). */
export type PlayerInstructions = {
  defensiveSupport?: DefensiveSupportInstruction;
  marking?: MarkingInstruction;
  /** Only together with `marking: "man"`. */
  markTarget?: MarkTarget;
  pressing?: PressingInstruction;
  tackling?: TacklingInstruction;
  forwardRuns?: ForwardRunsInstruction;
  boxRuns?: BoxRunsInstruction;
  runType?: RunTypeInstruction;
  width?: WidthInstruction;
  shooting?: MoreLessInstruction;
  dribbling?: MoreLessInstruction;
  passing?: PassingInstruction;
  crossing?: MoreLessInstruction;
};

/** PI8: `teams.player_instructions`, keyed by userPlayerId (not by lineup slot). */
export type TeamPlayerInstructions = { [userPlayerId: string]: PlayerInstructions };

export const PLAYER_INSTRUCTION_GROUP_KEYS = [
  "defensiveSupport",
  "marking",
  "pressing",
  "tackling",
  "forwardRuns",
  "boxRuns",
  "runType",
  "width",
  "shooting",
  "dribbling",
  "passing",
  "crossing",
] as const;

export type PlayerInstructionGroupKey = (typeof PLAYER_INSTRUCTION_GROUP_KEYS)[number];

/** IG: the position groups of the table: the match roles (5.7) with CDM and CAM written out. */
export type InstructionPositionGroup = "GK" | "CB" | "FB" | "CDM" | "CM" | "CAM" | "W" | "ST";

/**
 * MM1: the groups a "by position" order falls back to. Unlike the instruction
 * groups they keep the side (LW ↔ LM, RW ↔ RM, LB ↔ LWB, RB ↔ RWB). The codes
 * without a side (W, WB, FB) only match each other.
 */
export type MarkTargetGroup =
  | "GK"
  | "CB"
  | "LB"
  | "RB"
  | "FB"
  | "CDM"
  | "CM"
  | "CAM"
  | "LW"
  | "RW"
  | "W"
  | "ST";

export type PlayerInstructionOptionInfo = {
  value: string;
  /** UI label (Vietnamese). */
  label: string;
  /** IT: what it does, one line. */
  effect: string;
  /** IT: what it costs, one line (PI4). */
  cost: string;
};

export type PlayerInstructionGroupInfo = {
  key: PlayerInstructionGroupKey;
  /** UI label (Vietnamese). */
  label: string;
  /** The left and the right choice; the middle one is the default (no key sent). */
  options: readonly [PlayerInstructionOptionInfo, PlayerInstructionOptionInfo];
  /** PI7: the position groups that have this group. */
  positions: readonly InstructionPositionGroup[];
};

// ─── Positions (IG header, 5.7, MM1) ─────────────────────────────────────────

/**
 * Position code → [instruction group, mark-target group]. The same codes and
 * groups as match-roles.util (5.7), so a group works exactly where the engine
 * sees that role; a test checks that the two tables agree.
 */
const POSITION_CODES: Readonly<
  Record<string, readonly [InstructionPositionGroup, MarkTargetGroup]>
> = {
  GK: ["GK", "GK"],
  CB: ["CB", "CB"],
  LCB: ["CB", "CB"],
  RCB: ["CB", "CB"],
  SW: ["CB", "CB"],
  LB: ["FB", "LB"],
  LWB: ["FB", "LB"],
  RB: ["FB", "RB"],
  RWB: ["FB", "RB"],
  WB: ["FB", "FB"],
  FB: ["FB", "FB"],
  CDM: ["CDM", "CDM"],
  LDM: ["CDM", "CDM"],
  RDM: ["CDM", "CDM"],
  CM: ["CM", "CM"],
  LCM: ["CM", "CM"],
  RCM: ["CM", "CM"],
  CAM: ["CAM", "CAM"],
  LAM: ["CAM", "CAM"],
  RAM: ["CAM", "CAM"],
  LW: ["W", "LW"],
  LM: ["W", "LW"],
  RW: ["W", "RW"],
  RM: ["W", "RW"],
  W: ["W", "W"],
  ST: ["ST", "ST"],
  LST: ["ST", "ST"],
  RST: ["ST", "ST"],
  CF: ["ST", "ST"],
  SS: ["ST", "ST"],
  FW: ["ST", "ST"],
  LF: ["ST", "ST"],
  RF: ["ST", "ST"],
};

/** Legacy codes still stored: the attacking midfielder is always written CAM, the holder CDM. */
const LEGACY_POSITION_CODES: Readonly<Record<string, string>> = { AM: "CAM", DM: "CDM" };

function hasOwn(table: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(table, key);
}

function cleanPositionCode(position: unknown): string {
  const code = String(position ?? "")
    .trim()
    .toUpperCase();
  return hasOwn(LEGACY_POSITION_CODES, code) ? LEGACY_POSITION_CODES[code] : code;
}

/** The code as it is written here (upper case, AM → CAM, DM → CDM), or null for an unknown code. */
export function normalizeInstructionPosition(position: unknown): string | null {
  const code = cleanPositionCode(position);
  return hasOwn(POSITION_CODES, code) ? code : null;
}

/** PI7: the position group of a lineup slot. Unknown codes count as CM, as in the engine (5.7). */
export function toInstructionPositionGroup(position: unknown): InstructionPositionGroup {
  const code = cleanPositionCode(position);
  return hasOwn(POSITION_CODES, code) ? POSITION_CODES[code][0] : "CM";
}

/** MM1: the mark-target group of an opponent's slot. Unknown codes count as CM (5.7). */
export function toMarkTargetGroup(position: unknown): MarkTargetGroup {
  const code = cleanPositionCode(position);
  return hasOwn(POSITION_CODES, code) ? POSITION_CODES[code][1] : "CM";
}

// ─── Catalogue (IG / IT) ─────────────────────────────────────────────────────

const OUTFIELD: readonly InstructionPositionGroup[] = ["CB", "FB", "CDM", "CM", "CAM", "W", "ST"];

/** The catalogue is shared reference data: nobody may change an entry in place. */
function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze((value as Record<string, unknown>)[key]);
  }
  return value;
}

/** The middle choice of every group: no key is stored. */
export const PLAYER_INSTRUCTION_DEFAULT_LABEL = "Mặc định";

/** PI10 / MM2. */
export const PLAYER_INSTRUCTION_LIMITS = Object.freeze({
  /** Man-marking orders in one team: the block needs enough players to hold its lines. */
  maxManOrders: 4,
  /** Markers on one opponent (double marking, MM12). */
  maxMarkersPerTarget: 2,
});

/** IU2: the opposing positions offered as a target on the Squad page, and the star choice. */
export const MARK_TARGET_POSITIONS = [
  "ST",
  "SS",
  "CAM",
  "LW",
  "RW",
  "LM",
  "RM",
  "CM",
  "CDM",
  "LB",
  "RB",
  "CB",
] as const;
export const MARK_TARGET_STAR_LABEL = "Ngôi sao của họ";

/**
 * IG and IT in the order of the tables. Effect and cost are the short lines
 * under each slider (IU1); the numbers behind them are in
 * match-player-instruction.util.ts.
 */
export const PLAYER_INSTRUCTION_CATALOG: readonly PlayerInstructionGroupInfo[] = deepFreeze([
  {
    key: "defensiveSupport",
    label: "Hỗ trợ phòng ngự",
    options: [
      {
        value: "stay_forward",
        label: "Ở lại phía trên",
        effect: "Đứng cao chờ phản công, không lùi theo bóng.",
        cost: "Phòng ngự thiếu người che tiền vệ trụ của họ.",
      },
      {
        value: "come_back",
        label: "Lùi về phòng ngự",
        effect: "Lùi sâu về hỗ trợ phòng ngự khi đội mất bóng.",
        cost: "Phản công thiếu điểm nhận phía trên; mau mệt.",
      },
    ],
    positions: ["CAM", "W", "ST"],
  },
  {
    key: "marking",
    label: "Kèm người",
    options: [
      {
        value: "tight",
        label: "Kèm sát trong khu vực",
        effect: "Bám sát hơn đối thủ đi vào khu vực của mình.",
        cost: "Dễ bị kéo khỏi vị trí, bị qua thì hở sau lưng.",
      },
      {
        value: "man",
        label: "Kèm 1 đối 1",
        effect: "Theo sát một cầu thủ đối phương khi mất bóng.",
        cost: "Bị kéo đi thì vị trí bỏ trống; mau mệt.",
      },
    ],
    positions: OUTFIELD,
  },
  {
    key: "pressing",
    label: "Áp sát",
    options: [
      {
        value: "press_more",
        label: "Áp sát quyết liệt",
        effect: "Áp sát người cầm bóng sớm hơn, từ xa hơn.",
        cost: "Rời vị trí nhiều, hở sau lưng; mau mệt.",
      },
      {
        value: "hold_shape",
        label: "Giữ vị trí",
        effect: "Giữ vị trí trong đội hình, ít lao lên áp sát.",
        cost: "Đối thủ cầm bóng gần anh ta có thêm thời gian.",
      },
    ],
    positions: OUTFIELD,
  },
  {
    key: "tackling",
    label: "Tắc bóng",
    options: [
      {
        value: "hard",
        label: "Vào bóng quyết liệt",
        effect: "Vào bóng mạnh và sớm hơn, tắc nhiều hơn.",
        cost: "Dễ phạm lỗi, nhận thẻ; tắc hụt thì bị qua người.",
      },
      {
        value: "careful",
        label: "Giữ chân",
        effect: "Chỉ tắc khi chắc ăn; ít phạm lỗi, ít thẻ.",
        cost: "Ít đoạt bóng hơn, đối thủ dẫn bóng lâu hơn.",
      },
    ],
    positions: OUTFIELD,
  },
  {
    key: "forwardRuns",
    label: "Dâng lên khi tấn công",
    options: [
      {
        value: "stay_back",
        label: "Ở lại",
        effect: "Ở lại phía sau khi đội tấn công, chống phản công.",
        cost: "Tấn công thiếu một người hỗ trợ, chồng biên.",
      },
      {
        value: "get_forward",
        label: "Dâng cao",
        effect: "Dâng cao tham gia tấn công, chạy chỗ nhiều hơn.",
        cost: "Mất bóng thì vị trí trống, về chậm; mau mệt.",
      },
    ],
    positions: ["FB", "CDM", "CM", "CAM"],
  },
  {
    key: "boxRuns",
    label: "Vào vòng cấm khi tạt",
    options: [
      {
        value: "into_box",
        label: "Xâm nhập vòng cấm",
        effect: "Lao vào vòng cấm đón bóng khi đồng đội tạt.",
        cost: "Tuyến hai thiếu người; hở khi bị phản công.",
      },
      {
        value: "edge",
        label: "Đứng rìa vòng cấm",
        effect: "Đứng rìa vòng cấm chờ bóng bật ra khi có tạt.",
        cost: "Trong vòng cấm ít người đón quả tạt.",
      },
    ],
    positions: ["FB", "CDM", "CM", "CAM", "W"],
  },
  {
    key: "runType",
    label: "Kiểu chạy chỗ",
    options: [
      {
        value: "in_behind",
        label: "Chạy sau lưng hàng thủ",
        effect: "Đứng cao hơn, chạy ra sau lưng hàng thủ.",
        cost: "Ít làm tường; dễ việt vị nếu đọc tuyến kém.",
      },
      {
        value: "come_short",
        label: "Lùi nhận bóng",
        effect: "Lùi về nhận bóng và phối hợp với tuyến giữa.",
        cost: "Ít đe doạ sau lưng hàng thủ; ít cú sút hơn.",
      },
    ],
    positions: ["W", "ST"],
  },
  {
    key: "width",
    label: "Bám biên / bó vào",
    options: [
      {
        value: "stay_wide",
        label: "Bám biên",
        effect: "Bám sát đường biên, tạt nhiều hơn.",
        cost: "Trung lộ thiếu người; chính anh ta ít sút hơn.",
      },
      {
        value: "cut_inside",
        label: "Bó vào trong",
        effect: "Bó vào trong để sút và phối hợp.",
        cost: "Biên thiếu chiều rộng, hậu vệ biên phải dâng.",
      },
    ],
    positions: ["FB", "W"],
  },
  {
    key: "shooting",
    label: "Dứt điểm",
    options: [
      {
        value: "more",
        label: "Sút nhiều hơn",
        effect: "Sút ngay khi có khoảng trống.",
        cost: "Sút cả từ những vị trí kém hơn.",
      },
      {
        value: "less",
        label: "Hạn chế sút",
        effect: "Chỉ sút khi vị trí thật tốt, ưu tiên chuyền.",
        cost: "Dễ bỏ lỡ thời điểm dứt điểm.",
      },
    ],
    positions: OUTFIELD,
  },
  {
    key: "dribbling",
    label: "Rê dắt",
    options: [
      {
        value: "more",
        label: "Rê nhiều hơn",
        effect: "Cầm bóng đi và qua người nhiều hơn.",
        cost: "Mất bóng nhiều hơn.",
      },
      {
        value: "less",
        label: "Hạn chế rê",
        effect: "Chuyền sớm, hạn chế cầm bóng đột phá.",
        cost: "Ít pha qua người tạo đột biến.",
      },
    ],
    positions: OUTFIELD,
  },
  {
    key: "passing",
    label: "Chuyền bóng",
    options: [
      {
        value: "safe",
        label: "Chuyền an toàn",
        effect: "Chọn đường chuyền chắc chắn, giữ bóng tốt hơn.",
        cost: "Ít đường chuyền xuyên tuyến, ít cơ hội.",
      },
      {
        value: "risky",
        label: "Chuyền mạo hiểm",
        effect: "Tìm đường chuyền xuyên tuyến và kiến tạo.",
        cost: "Chuyền hỏng nhiều hơn.",
      },
    ],
    positions: ["GK", ...OUTFIELD],
  },
  {
    key: "crossing",
    label: "Tạt bóng",
    options: [
      {
        value: "more",
        label: "Tạt nhiều hơn",
        effect: "Tạt bóng vào vòng cấm thường xuyên hơn.",
        cost: "Tạt cả khi vòng cấm chưa đủ người.",
      },
      {
        value: "less",
        label: "Hạn chế tạt",
        effect: "Hạn chế tạt, giữ bóng hoặc tìm phương án khác.",
        cost: "Ít bóng vào vòng cấm.",
      },
    ],
    positions: ["FB", "W"],
  },
] as PlayerInstructionGroupInfo[]);

function findGroup(key: string): PlayerInstructionGroupInfo | null {
  return PLAYER_INSTRUCTION_CATALOG.find((group) => group.key === key) ?? null;
}

/** The catalogue entry of a group, or null for an unknown key. */
export function getInstructionGroup(key: unknown): PlayerInstructionGroupInfo | null {
  return typeof key === "string" ? findGroup(key) : null;
}

function hasOption(group: PlayerInstructionGroupInfo, value: unknown): boolean {
  return typeof value === "string" && group.options.some((option) => option.value === value);
}

/** PI7: whether a group exists at a lineup slot position. */
export function isInstructionAvailable(group: unknown, position: unknown): boolean {
  const info = getInstructionGroup(group);
  return info !== null && info.positions.includes(toInstructionPositionGroup(position));
}

/** PI7 / IU1: the groups a lineup slot position offers, in catalogue order. */
export function getInstructionGroupsForPosition(position: unknown): PlayerInstructionGroupInfo[] {
  const group = toInstructionPositionGroup(position);
  return PLAYER_INSTRUCTION_CATALOG.filter((info) => info.positions.includes(group));
}

// ─── Checks on save (PI10) ───────────────────────────────────────────────────

/** The fixed refusal reasons (PI10). The ones that name a value are built where they are used. */
export const PLAYER_INSTRUCTION_MESSAGES = Object.freeze({
  notAnObject: "Chỉ đạo cá nhân không hợp lệ: cần gửi các nhóm chỉ đạo của một cầu thủ.",
  manNeedsTarget: 'Chỉ đạo "Kèm 1 đối 1" cần có mục tiêu: hãy chọn cầu thủ đối phương cần kèm.',
  targetWithoutMan:
    'Mục tiêu kèm chỉ dùng cùng chỉ đạo "Kèm 1 đối 1". Hãy bỏ mục tiêu hoặc chọn "Kèm 1 đối 1".',
  targetMalformed:
    "Mục tiêu kèm không hợp lệ: hãy chọn ngôi sao của họ, một vị trí hoặc một cầu thủ của đối phương.",
  targetGoalkeeper: "Không thể kèm thủ môn. Hãy chọn một cầu thủ khác của đối phương.",
  contradictoryRuns:
    '"Ở lại" (Dâng lên khi tấn công) và "Xâm nhập vòng cấm" (Vào vòng cấm khi tạt) trái nhau. Hãy bỏ một trong hai.',
  mapNotAnObject: "Dữ liệu chỉ đạo cá nhân không hợp lệ: cần danh sách chỉ đạo theo mã cầu thủ.",
});

type InstructionFailure = { ok: false; message: string };

function refuse(message: string): InstructionFailure {
  return { ok: false, message };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A client value inside a message: short, and never a long dump. */
function printable(value: unknown): string {
  const text = typeof value === "string" ? value : (JSON.stringify(value) ?? String(value));
  return text.length > 40 ? `${text.slice(0, 40)}…` : text;
}

function toPositiveInteger(value: unknown): number | null {
  if (typeof value === "string") {
    if (!/^\d{1,15}$/.test(value.trim())) return null;
  } else if (typeof value !== "number") {
    return null;
  }
  const numeric = Number(value);
  return Number.isSafeInteger(numeric) && numeric > 0 ? numeric : null;
}

function checkTargetPosition(value: unknown): { position: string } | { message: string } {
  if (typeof value !== "string" || !value.trim()) {
    return { message: PLAYER_INSTRUCTION_MESSAGES.targetMalformed };
  }
  const position = normalizeInstructionPosition(value);
  if (!position) return { message: `Vị trí mục tiêu "${printable(value)}" không hợp lệ.` };
  if (toMarkTargetGroup(position) === "GK") {
    return { message: PLAYER_INSTRUCTION_MESSAGES.targetGoalkeeper };
  }
  return { position };
}

/** MM: a target as it is stored. Only the fields of its `by` are read; any other field is not kept. */
function checkMarkTarget(value: unknown): { target: MarkTarget } | { message: string } {
  if (!isRecord(value)) return { message: PLAYER_INSTRUCTION_MESSAGES.targetMalformed };
  if (value.by === "star") return { target: { by: "star" } };
  if (value.by === "position") {
    const checked = checkTargetPosition(value.position);
    if ("message" in checked) return checked;
    return { target: { by: "position", position: checked.position } };
  }
  if (value.by === "player") {
    const playerId = toPositiveInteger(value.playerId);
    if (playerId === null) return { message: PLAYER_INSTRUCTION_MESSAGES.targetMalformed };
    if (value.position === undefined || value.position === null) {
      return { target: { by: "player", playerId } };
    }
    const checked = checkTargetPosition(value.position);
    if ("message" in checked) return checked;
    return { target: { by: "player", playerId, position: checked.position } };
  }
  return { message: PLAYER_INSTRUCTION_MESSAGES.targetMalformed };
}

function hasContradictoryRuns(instructions: PlayerInstructions): boolean {
  return instructions.forwardRuns === "stay_back" && instructions.boxRuns === "into_box";
}

/**
 * PI10: one player's instructions as a client sent them. Returns the cleaned
 * object (groups in catalogue order, the target position normalised), null
 * for "no instructions" (null, undefined or an empty object), or the reason it
 * is refused. Nothing is fixed silently: an unknown group or option, a `man`
 * order without a target, a target without a `man` order, a malformed target,
 * a goalkeeper as target and the pair `stay_back` + `into_box` are all refused.
 * A group sent as null means the default.
 */
export function validatePlayerInstructions(
  input: unknown,
): { ok: true; instructions: PlayerInstructions | null } | { ok: false; message: string } {
  if (input === null || input === undefined) return { ok: true, instructions: null };
  if (!isRecord(input)) return refuse(PLAYER_INSTRUCTION_MESSAGES.notAnObject);
  for (const key of Object.keys(input)) {
    if (key !== "markTarget" && !findGroup(key)) {
      return refuse(`Nhóm chỉ đạo "${printable(key)}" không tồn tại.`);
    }
  }

  const cleaned: PlayerInstructions = {};
  const rawTarget = input.markTarget;
  const hasTarget = rawTarget !== undefined && rawTarget !== null;
  for (const group of PLAYER_INSTRUCTION_CATALOG) {
    const value = input[group.key];
    if (value === undefined || value === null) continue;
    if (!hasOption(group, value)) {
      return refuse(
        `Nhóm "${group.label}" không có lựa chọn "${printable(value)}". ` +
          `Hãy chọn "${group.options[0].label}", "${group.options[1].label}" hoặc để ${PLAYER_INSTRUCTION_DEFAULT_LABEL}.`,
      );
    }
    (cleaned as Record<string, unknown>)[group.key] = value;
    if (group.key === "marking" && value === "man") {
      if (!hasTarget) return refuse(PLAYER_INSTRUCTION_MESSAGES.manNeedsTarget);
      const checked = checkMarkTarget(rawTarget);
      if ("message" in checked) return refuse(checked.message);
      cleaned.markTarget = checked.target;
    }
  }
  if (hasTarget && cleaned.marking !== "man") {
    return refuse(PLAYER_INSTRUCTION_MESSAGES.targetWithoutMan);
  }
  if (hasContradictoryRuns(cleaned)) return refuse(PLAYER_INSTRUCTION_MESSAGES.contradictoryRuns);
  return { ok: true, instructions: Object.keys(cleaned).length ? cleaned : null };
}

/**
 * The stored column as a clean map. Reading never fails: NULL, a broken JSON
 * text, a key that is not a player id and an entry that would be refused
 * today are left out, so GET /api/v1/tactics answers `{}` for a team without
 * instructions.
 */
export function normalizeStoredTeamInstructions(stored: unknown): TeamPlayerInstructions {
  let value = stored;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return {};
    }
  }
  const result: TeamPlayerInstructions = {};
  if (!isRecord(value)) return result;
  for (const key of Object.keys(value)) {
    const id = toPositiveInteger(key);
    if (id === null) continue;
    const checked = validatePlayerInstructions(value[key]);
    if (checked.ok === false || !checked.instructions) continue;
    result[String(id)] = checked.instructions;
  }
  return result;
}

/**
 * IA `POST /api/v1/tactics` and PI8: the map to store after a save.
 *
 * - `patch` undefined (field not sent) or null: every instruction is kept.
 * - Each player key in `patch` replaces that player's instructions as a whole;
 *   null or `{}` deletes them. Players the patch does not mention are kept.
 * - Keys of players the team does not own (any more) are dropped, from the
 *   stored map and from the patch (PI8).
 * - An entry that breaks a rule refuses the whole save (PI10), with the
 *   player it belongs to.
 *
 * The team-level rules are not checked here: run validateTeamInstructions on
 * the result.
 */
export function mergeTeamInstructions(
  current: unknown,
  patch: unknown,
  ownedUserPlayerIds: Iterable<number | string>,
):
  | { ok: true; instructions: TeamPlayerInstructions }
  | { ok: false; message: string; userPlayerId?: number } {
  const owned = new Set(Array.from(ownedUserPlayerIds ?? [], (id) => Number(id)));
  const stored = normalizeStoredTeamInstructions(current);
  const result: TeamPlayerInstructions = {};
  for (const key of Object.keys(stored)) {
    if (owned.has(Number(key))) result[key] = stored[key];
  }
  if (patch === undefined || patch === null) return { ok: true, instructions: result };
  if (!isRecord(patch)) return refuse(PLAYER_INSTRUCTION_MESSAGES.mapNotAnObject);

  for (const key of Object.keys(patch)) {
    const id = toPositiveInteger(key);
    if (id === null) {
      return refuse(`Mã cầu thủ "${printable(key)}" trong chỉ đạo cá nhân không hợp lệ.`);
    }
    const checked = validatePlayerInstructions(patch[key]);
    if (checked.ok === false) return { ok: false, message: checked.message, userPlayerId: id };
    if (!owned.has(id) || !checked.instructions) {
      delete result[String(id)];
      continue;
    }
    result[String(id)] = checked.instructions;
  }
  return { ok: true, instructions: result };
}

function markTargetKey(target: MarkTarget): string {
  if (target.by === "star") return "star";
  if (target.by === "position") return `position:${cleanPositionCode(target.position)}`;
  return `player:${target.playerId}`;
}

/** A target in words (Vietnamese), for the refusal reasons and the UI. */
export function describeMarkTarget(target: MarkTarget | null | undefined): string {
  if (!target) return "Không có mục tiêu";
  if (target.by === "star") return MARK_TARGET_STAR_LABEL;
  if (target.by === "position") return `Vị trí ${cleanPositionCode(target.position)} của họ`;
  return "Cầu thủ đối phương đã chọn";
}

/**
 * PI10, the rules over the whole team: at most 4 man-marking orders, at most
 * 2 orders with the same target, and no player with both `stay_back` and
 * `into_box`. Two orders have the same target when they are written the same
 * way (same position code, both the star, or the same player); orders written
 * differently that end on one opponent are settled at kick-off
 * (resolveMarkTargets).
 *
 * `startingUserPlayerIds`: the starting XI. PI10 counts the man-marking orders
 * of the starting XI only: instructions stay stored for a player on the bench
 * (PI8) but do not enter the match. Without it every stored order is counted
 * (a caller that has no lineup at hand).
 */
export function validateTeamInstructions(
  instructions: TeamPlayerInstructions | null | undefined,
  options: { startingUserPlayerIds?: Iterable<number | string> | null } = {},
): { ok: true } | { ok: false; message: string; userPlayerId?: number } {
  const map: TeamPlayerInstructions = isRecord(instructions) ? instructions : {};
  const entries = Object.keys(map)
    .map((key) => ({ id: Number(key), item: map[key] }))
    .filter((entry) => isRecord(entry.item))
    .sort((left, right) => left.id - right.id);
  for (const entry of entries) {
    if (hasContradictoryRuns(entry.item)) {
      return {
        ok: false,
        message: PLAYER_INSTRUCTION_MESSAGES.contradictoryRuns,
        userPlayerId: entry.id,
      };
    }
  }

  const starters = options?.startingUserPlayerIds
    ? new Set(Array.from(options.startingUserPlayerIds, (id) => Number(id)))
    : null;
  const orders = entries.filter(
    (entry) => entry.item.marking === "man" && (!starters || starters.has(entry.id)),
  );
  const limits = PLAYER_INSTRUCTION_LIMITS;
  if (orders.length > limits.maxManOrders) {
    return refuse(
      `Mỗi đội chỉ được tối đa ${limits.maxManOrders} lệnh kèm 1 đối 1 (đang có ${orders.length}): ` +
        "khối phòng ngự cần đủ người giữ hàng.",
    );
  }
  const perTarget = new Map<string, { count: number; target: MarkTarget }>();
  for (const entry of orders) {
    const target = entry.item.markTarget;
    if (!target) continue;
    const key = markTargetKey(target);
    const seen = perTarget.get(key);
    if (seen) seen.count += 1;
    else perTarget.set(key, { count: 1, target });
  }
  for (const seen of perTarget.values()) {
    if (seen.count > limits.maxMarkersPerTarget) {
      return refuse(
        `Tối đa ${limits.maxMarkersPerTarget} cầu thủ cùng kèm một mục tiêu. ` +
          `Đang có ${seen.count} lệnh kèm "${describeMarkTarget(seen.target)}".`,
      );
    }
  }
  return { ok: true };
}

// ─── In the lineup (PI7) ─────────────────────────────────────────────────────

/**
 * PI7: the instructions that work at a lineup slot: only the groups table IG
 * has at that position, and the target only when the `man` order survives.
 * Null when nothing is left (the player is then untouched, PI1). The stored
 * object is never changed: what does not apply here stays in the data.
 */
export function getActiveInstructions(
  instructions: PlayerInstructions | null | undefined,
  slotPosition: unknown,
): PlayerInstructions | null {
  if (!isRecord(instructions)) return null;
  const position = toInstructionPositionGroup(slotPosition);
  const active: PlayerInstructions = {};
  for (const group of PLAYER_INSTRUCTION_CATALOG) {
    const value = instructions[group.key];
    if (!group.positions.includes(position) || !hasOption(group, value)) continue;
    if (group.key === "marking" && value === "man") {
      // A man order without a usable target does nothing.
      const checked = checkMarkTarget(instructions.markTarget);
      if ("message" in checked) continue;
      active.marking = "man";
      active.markTarget = checked.target;
      continue;
    }
    (active as Record<string, unknown>)[group.key] = value;
  }
  return Object.keys(active).length ? active : null;
}

// ─── Man-marking targets (MM1, MM2) ──────────────────────────────────────────

/** A player of the own XI with a man-marking order. */
export type MarkingPlayer = {
  /** His userPlayerId. */
  id: number;
  /** His lineup slot position (a goalkeeper marks nobody). */
  position: string | null | undefined;
  /** His home anchor, match frame. */
  x: number;
  y: number;
  markTarget: MarkTarget | null | undefined;
};

/** A player of the opposing XI. */
export type MarkCandidate = {
  userPlayerId: number;
  playerId: number;
  position: string | null | undefined;
  /** His home anchor, in the same frame as the markers'. */
  x: number;
  y: number;
  ovr: number;
  /** A special card: the star before any OVR. */
  special?: boolean;
};

export type MarkAssignment = { markerId: number; targetId: number | null };

function anchorGap(marker: MarkingPlayer, candidate: MarkCandidate): number {
  const gap = Math.hypot(
    Number(candidate.x) - Number(marker.x),
    Number(candidate.y) - Number(marker.y),
  );
  return Number.isFinite(gap) ? gap : Number.MAX_VALUE;
}

function pickByPosition(
  position: unknown,
  marker: MarkingPlayer,
  candidates: readonly MarkCandidate[],
): MarkCandidate | null {
  const code = normalizeInstructionPosition(position);
  if (!code) return null;
  let pool = candidates.filter((candidate) => cleanPositionCode(candidate.position) === code);
  if (!pool.length) {
    const group = toMarkTargetGroup(code);
    pool = candidates.filter((candidate) => toMarkTargetGroup(candidate.position) === group);
  }
  return (
    pool
      .map((candidate) => ({ candidate, gap: anchorGap(marker, candidate) }))
      .sort(
        (left, right) =>
          left.gap - right.gap || left.candidate.userPlayerId - right.candidate.userPlayerId,
      )[0]?.candidate ?? null
  );
}

function pickStar(candidates: readonly MarkCandidate[]): MarkCandidate | null {
  const specials = candidates.filter((candidate) => candidate.special);
  const ovr = (candidate: MarkCandidate) =>
    Number.isFinite(Number(candidate.ovr)) ? Number(candidate.ovr) : 0;
  return (
    [...(specials.length ? specials : candidates)].sort(
      (left, right) => ovr(right) - ovr(left) || left.userPlayerId - right.userPlayerId,
    )[0] ?? null
  );
}

/**
 * MM1 / MM2: every man-marking order turned into one opponent, at kick-off and
 * whenever an in-match order is applied. The result is `markTargetId` on the
 * match lineup: the target's userPlayerId (the id the engine knows a player
 * by), or null when the order has no target and stays off for this match.
 *
 * - By position: the opponent on exactly that position code, else one of the
 *   same group (ST ↔ SS ↔ CF, LW ↔ LM, RW ↔ RM, CAM, CM, CDM, LB ↔ LWB,
 *   RB ↔ RWB, CB). Several: the one whose home anchor is nearest to the
 *   marker's own anchor, then the smaller id.
 * - Star: a special card first, then the highest OVR, then the smaller id.
 * - By player: the opponent with that `playerId` (a `userPlayerId` is accepted
 *   too: in a match the client knows opponents by it), else "by position"
 *   with the recorded position, else nobody.
 * - Never the goalkeeper, and a goalkeeper marks nobody.
 * - Markers are taken in the given order (lineup order): a third marker on an
 *   opponent who already has two gets null, and so does every order after the
 *   fourth one that found a target (the limits of PI10, which a lineup change
 *   after the save could otherwise get around).
 * - `assigned` (an in-match order, PI9): the targets the team's other markers
 *   already have, one id per marker. They keep them and count toward both
 *   limits, as far as the target is still among `opponents`.
 *
 * Coordinate frame: the markers' and the opponents' anchors must be in ONE
 * frame, the match frame (`anchors` of the match lineup, where the away XI is
 * already turned round, y → 100 − y). Formation-editor coordinates are each
 * team's own frame (both teams attack toward y = 0 there) and must not be
 * mixed in: the nearest opponent would be the wrong one.
 */
export function resolveMarkTargets(
  markers: readonly MarkingPlayer[],
  opponents: readonly MarkCandidate[],
  options: { assigned?: Iterable<number | null | undefined> | null } = {},
): MarkAssignment[] {
  const candidates = (opponents ?? []).filter(
    (candidate) => toMarkTargetGroup(candidate.position) !== "GK",
  );
  const limits = PLAYER_INSTRUCTION_LIMITS;
  const markersOn = new Map<number, number>();
  let orders = 0;
  for (const value of options?.assigned ?? []) {
    const id = Number(value);
    if (value === null || value === undefined) continue;
    if (!candidates.some((candidate) => candidate.userPlayerId === id)) continue;
    markersOn.set(id, (markersOn.get(id) ?? 0) + 1);
    orders += 1;
  }
  return (markers ?? []).map((marker) => {
    const target = marker.markTarget;
    const none: MarkAssignment = { markerId: marker.id, targetId: null };
    if (!target || toInstructionPositionGroup(marker.position) === "GK") return none;
    if (orders >= limits.maxManOrders) return none;

    let found: MarkCandidate | null = null;
    if (target.by === "star") {
      found = pickStar(candidates);
    } else if (target.by === "position") {
      found = pickByPosition(target.position, marker, candidates);
    } else if (target.by === "player") {
      const id = Number(target.playerId);
      found =
        candidates.find((candidate) => candidate.playerId === id) ??
        candidates.find((candidate) => candidate.userPlayerId === id) ??
        pickByPosition(target.position, marker, candidates);
    }
    if (!found) return none;
    const already = markersOn.get(found.userPlayerId) ?? 0;
    if (already >= limits.maxMarkersPerTarget) return none;
    markersOn.set(found.userPlayerId, already + 1);
    orders += 1;
    return { markerId: marker.id, targetId: found.userPlayerId };
  });
}
