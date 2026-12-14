export const masterClassStatuses = ["all", "active", "proposed", "rescheduled", "cancelled", "inactive"];

const normalStatus = (row) => {
  const status = String(row.status || "active").trim().toLowerCase();
  return status === "canceled" ? "cancelled" : status;
};

const searchText = (value) => String(value ?? "")
  .normalize("NFKC")
  .toLocaleLowerCase("en-NG")
  .replace(/[^\p{L}\p{N}]+/gu, " ")
  .trim();

const timestamp = (value) => {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const classRegistryCounts = (classes) => classes.reduce(
  (counts, row) => {
    counts.all++;
    const status = normalStatus(row);
    if (status !== "all") counts[status] = (counts[status] || 0) + 1;
    return counts;
  },
  { all: 0 },
);

export const filterAdminMasterClasses = (classes, { query, status, sort }) => {
  const tokens = searchText(query).split(" ").filter(Boolean);
  const filtered = classes.filter((row) => {
    if (status !== "all" && status !== normalStatus(row)) return false;
    if (!tokens.length) return true;
    const candidate = searchText([
      row.title, row.description, row.subject?.name,
      ...(row.subject?.courses || []).map((course) => course.title || course.name),
      ...(row.staffs || []).flatMap((staff) => [staff.firstname, staff.surname, staff.name]),
    ].filter(Boolean).join(" "));
    return tokens.every((token) => candidate.includes(token));
  });
  return filtered.sort((a, b) => {
    const createdA = timestamp(a.created_at);
    const createdB = timestamp(b.created_at);
    const activityA = sort === "created" ? createdA : Math.max(createdA, timestamp(a.updated_at));
    const activityB = sort === "created" ? createdB : Math.max(createdB, timestamp(b.updated_at));
    return activityB - activityA || createdB - createdA || Number(b.id) - Number(a.id);
  });
};

const dateOnly = (value) => String(value ?? "").slice(0, 10);
const clock = (value) => String(value ?? "").slice(0, 5);

const scheduleKeys = (items, editForm = false) => items.map((item) => [
  String(editForm ? item.day : item.day_of_week).toLowerCase(),
  clock(item.start_time),
  clock(item.end_time),
].join("|")).sort().join(",");

export const didMasterClassScheduleChange = (saved, form, daySchedules) => {
  if (!saved) return true;
  const rows = saved.schedules || [];
  return dateOnly(form.start_date) !== dateOnly(saved.start_date || rows[0]?.start_date)
    || dateOnly(form.end_date) !== dateOnly(saved.end_date || rows[0]?.end_date)
    || scheduleKeys(daySchedules, true) !== scheduleKeys(rows);
};

export const makeMasterClassStaffPayload = (tutors = [], assistants = []) => {
  const assignments = new Map();
  for (const [ids, role] of [[assistants, "assistant"], [tutors, "lead"]]) {
    for (const rawId of ids) {
      const id = Number(rawId);
      if (Number.isSafeInteger(id) && id > 0) assignments.set(id, { staff_id: id, role });
    }
  }
  return [...assignments.values()];
};

export const isPrivateMasterClass = (row) =>
  [true, 1, "1", "true"].includes(row?.is_private) || Boolean(row?.private_student_id);

const lagosDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit",
});
export const masterClassDate = (value) => {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const p = Object.fromEntries(lagosDate.formatToParts(date).map(({ type, value: part }) => [type, part]));
  return `${p.year}-${p.month}-${p.day}`;
};

export function masterClassPeriods(row) {
  const groups = new Map();
  for (const schedule of row.schedules || []) {
    if (schedule.deleted_at) continue;
    const start = masterClassDate(schedule.start_date);
    const end = masterClassDate(schedule.end_date);
    const key = `${start}|${end}`;
    if (!groups.has(key)) groups.set(key, { key, start, end, updated: 0, rows: [] });
    const group = groups.get(key);
    group.rows.push(schedule);
    group.updated = Math.max(group.updated, timestamp(schedule.updated_at));
  }
  // Most recently saved range wins; when dates are tied or missing, show the newest range.
  const live = [...groups.values()].sort((a, b) => b.updated - a.updated
    || b.start.localeCompare(a.start) || b.end.localeCompare(a.end));
  return { primary: live[0] || null, live };
}

export function masterClassUpdateLabel(row, now = Date.now()) {
  const created = timestamp(row.created_at);
  const updated = timestamp(row.updated_at);
  if (!created || updated <= created) return "";
  return now - updated <= 7 * 24 * 60 * 60 * 1000 ? "Recently updated" : "Updated";
}

export function setupMasterClassDraft(row) {
  if (!row || isPrivateMasterClass(row)) return row;
  const { primary: period } = masterClassPeriods(row);
  return { ...row, start_date: period?.start || "", end_date: period?.end || "", schedules: period?.rows || [] };
}

export function makeCreationRequestId(cryptoApi = window.crypto) {
  if (cryptoApi.randomUUID) return cryptoApi.randomUUID();
  const bytes = cryptoApi.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
