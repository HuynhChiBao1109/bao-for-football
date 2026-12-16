/**
 * The one role mapping for every match module (plan.md 1.4).
 *
 * Before, each module had its own normalizeRole and they disagreed: the
 * defensive AI read LCM/RCM as strikers, movement and the engine read LWB/RWB
 * as strikers, the attacking AI and structure read LM/RM as central
 * midfielders. Modules that do not distinguish every role use the narrower
 * views below, derived from the same table.
 */

export type MatchRole = "GK" | "CB" | "FB" | "DM" | "CM" | "AM" | "W" | "ST";
/** Without AM (attacking midfielders behave as CM). */
export type CoreMatchRole = Exclude<MatchRole, "AM">;
/** Without DM / AM (the attacking utility AI's view). */
export type AttackingAiRole = Exclude<MatchRole, "AM" | "DM">;

const ROLE_TABLE: Record<string, MatchRole> = {
  GK: "GK",
  CB: "CB",
  LCB: "CB",
  RCB: "CB",
  SW: "CB",
  LB: "FB",
  RB: "FB",
  LWB: "FB",
  RWB: "FB",
  WB: "FB",
  FB: "FB",
  CDM: "DM",
  DM: "DM",
  LDM: "DM",
  RDM: "DM",
  CM: "CM",
  LCM: "CM",
  RCM: "CM",
  CAM: "AM",
  AM: "AM",
  LAM: "AM",
  RAM: "AM",
  LW: "W",
  RW: "W",
  LM: "W",
  RM: "W",
  W: "W",
  ST: "ST",
  LST: "ST",
  RST: "ST",
  CF: "ST",
  SS: "ST",
  FW: "ST",
  LF: "ST",
  RF: "ST",
};

export function toMatchRole(role: string | null | undefined): MatchRole {
  return (
    ROLE_TABLE[
      String(role ?? "")
        .trim()
        .toUpperCase()
    ] ?? "CM"
  );
}

export function toCoreMatchRole(role: string | null | undefined): CoreMatchRole {
  const value = toMatchRole(role);
  return value === "AM" ? "CM" : value;
}

export function toAttackingAiRole(role: string | null | undefined): AttackingAiRole {
  const value = toMatchRole(role);
  return value === "AM" || value === "DM" ? "CM" : value;
}
