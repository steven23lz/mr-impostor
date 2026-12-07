/* ==========================================================================
   Shared Constants & Pure Utilities
   ========================================================================== */

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 20;
export const CUSTOM_CATEGORY = "Custom";

export function normalizeText(str) {
  return String(str || "").trim().replace(/\s+/g, " ").toLowerCase();
}

export function cleanLabel(str) {
  return String(str || "").trim().replace(/\s+/g, " ");
}

export function pairKey(pair) {
  const a = normalizeText(pair.civilian);
  const b = normalizeText(pair.impostor);
  return a < b ? `${a}||${b}` : `${b}||${a}`;
}

export function shuffle(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function formatTime(totalSeconds) {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

export function roleLabel(role) {
  if (role === "impostor") return "Impostor";
  if (role === "mrwhite") return "Mr. White";
  return "Civilian";
}

export function roleClass(role) {
  if (role === "impostor") return "role-imp";
  if (role === "mrwhite") return "role-mw";
  return "role-civ";
}
