const ACRONYMS = new Set(["OSU", "COTA", "CMAX", "SMARTRIDE"]);
const DIRECTION_MAX_LENGTH = 2;

function formatToken(token: string): string {
  if (/[a-z]/.test(token) || ACRONYMS.has(token)) return token;
  if (token.length <= DIRECTION_MAX_LENGTH) return token;
  const ordinal = token.match(/^(\d+)([A-Z]+)$/);
  if (ordinal) return `${ordinal[1]}${ordinal[2].toLowerCase()}`;
  return token.charAt(0).toUpperCase() + token.slice(1).toLowerCase();
}

/**
 * Formats an uppercase GTFS route long name for display, keeping known
 * acronyms (OSU, CMAX) and short direction/road abbreviations intact.
 * Already mixed-case names such as "COTA AirConnect" are returned unchanged.
 */
export function formatRouteLongName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed || /[a-z]/.test(trimmed)) return trimmed;
  return trimmed.replace(/[A-Za-z0-9]+/g, formatToken);
}
