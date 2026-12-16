/**
 * Parses a session's start clock string ("17:00", "17:00:00", "5:00 PM", or
 * ISO datetime) into minutes since midnight for reliable chronological sorting.
 */
export function parseSessionTimeMinutes(session) {
  const raw =
    session?.starts_at ?? session?.start_time ?? session?.scheduled_time ?? "";
  const str = String(raw).trim();
  if (!str) return Number.MAX_SAFE_INTEGER;

  // Extract time component if ISO datetime was provided (e.g. "2026-12-16T17:00:00Z")
  const timePart = str.includes("T") ? str.split("T")[1].replace(/Z$/i, "") : str;

  const match = timePart.match(/^(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*(AM|PM))?$/i);
  if (!match) return Number.MAX_SAFE_INTEGER;

  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const meridiem = match[3]?.toUpperCase();

  if (meridiem === "PM" && hours < 12) hours += 12;
  if (meridiem === "AM" && hours === 12) hours = 0;

  return hours * 60 + minutes;
}

/**
 * Comparator that orders sessions from earliest date & time to latest
 * (e.g. 5:00 PM before 6:00 PM).
 */
export function compareSessionsChronologically(a, b) {
  const dateA = a?.session_date ? String(a.session_date).slice(0, 10) : "";
  const dateB = b?.session_date ? String(b.session_date).slice(0, 10) : "";

  if (dateA && dateB && dateA !== dateB) {
    return dateA.localeCompare(dateB);
  }
  if (dateA !== dateB && (dateA || dateB)) {
    return dateA ? -1 : 1;
  }

  const timeDiff = parseSessionTimeMinutes(a) - parseSessionTimeMinutes(b);
  if (timeDiff !== 0) return timeDiff;

  const idDiff = (Number(a?.id) || 0) - (Number(b?.id) || 0);
  if (idDiff !== 0) return idDiff;

  const titleA = String(a?.title || a?.subject_name || "");
  const titleB = String(b?.title || b?.subject_name || "");
  return titleA.localeCompare(titleB);
}

/**
 * Returns a shallow copy of `sessions` sorted from earliest to latest.
 */
export function sortSessionsEarliestFirst(sessions) {
  if (!Array.isArray(sessions) || sessions.length <= 1) {
    return Array.isArray(sessions) ? [...sessions] : [];
  }
  return [...sessions].sort(compareSessionsChronologically);
}
