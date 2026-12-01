import { getLeadTutorName } from "./classStaffUtils";

export const TRACK_ACCENTS = [
  "from-[#09314F] to-[#1a4a75]",
  "from-[#0F2843] to-[#235383]",
  "from-[#7c2d12] to-[#E83831]",
  "from-[#6b4f1d] to-[#C5A97A]",
  "from-[#14532d] to-[#16a34a]",
  "from-[#4c1d95] to-[#7c3aed]",
];

export const TRACK_BADGE_STYLES = [
  "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800",
  "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800",
  "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800",
  "bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-800",
];

export const DAY_OF_WEEK_OPTIONS = [
  { value: "", label: "Flexible / Any Day" },
  { value: "monday", label: "Monday" },
  { value: "tuesday", label: "Tuesday" },
  { value: "wednesday", label: "Wednesday" },
  { value: "thursday", label: "Thursday" },
  { value: "friday", label: "Friday" },
  { value: "saturday", label: "Saturday" },
  { value: "sunday", label: "Sunday" },
];

export const BOOTCAMP_TRACKS = [
  {
    key: "jamb_english",
    day: "Monday",
    dayKey: "monday",
    label: "JAMB Use of English",
    shortLabel: "JAMB English",
    examTag: "JAMB",
    subjectKeywords: ["use of english", "english"],
    courseKeywords: ["jamb", "utme"],
    accent: TRACK_ACCENTS[0],
    badgeBg: TRACK_BADGE_STYLES[0],
  },
  {
    key: "olevel_english",
    day: "Tuesday",
    dayKey: "tuesday",
    label: "O'Level English",
    shortLabel: "O'Level English",
    examTag: "O-LEVELS",
    subjectKeywords: ["english"],
    courseKeywords: ["o-level", "olevel", "waec", "neco", "gce"],
    accent: TRACK_ACCENTS[1],
    badgeBg: TRACK_BADGE_STYLES[1],
  },
  {
    key: "jamb_maths",
    day: "Wednesday",
    dayKey: "wednesday",
    label: "JAMB Mathematics",
    shortLabel: "JAMB Maths",
    examTag: "JAMB",
    subjectKeywords: ["mathematics", "maths", "math"],
    courseKeywords: ["jamb", "utme"],
    accent: TRACK_ACCENTS[2],
    badgeBg: TRACK_BADGE_STYLES[2],
  },
  {
    key: "olevel_maths",
    day: "Thursday",
    dayKey: "thursday",
    label: "O'Level Mathematics",
    shortLabel: "O'Level Maths",
    examTag: "O-LEVELS",
    subjectKeywords: ["mathematics", "maths", "math"],
    courseKeywords: ["o-level", "olevel", "waec", "neco", "gce"],
    accent: TRACK_ACCENTS[3],
    badgeBg: TRACK_BADGE_STYLES[3],
  },
];

export const formatSubjectDisplayLabel = (subject) => {
  if (!subject) return "Subject";
  const courseTitle = subject.courses?.[0]?.title;
  return courseTitle ? `${courseTitle} — ${subject.name}` : subject.name || "Subject";
};

export const formatDayLabel = (dayKey) => {
  if (!dayKey) return "Flexible Schedule";
  const s = String(dayKey).trim().toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export const isGroupMasterClass = (cls) => {
  if (!cls || typeof cls !== "object") return false;
  const isPrivate = Boolean(
    cls.is_private === true ||
    cls.is_private === 1 ||
    cls.is_private === "1" ||
    cls.is_private === "true" ||
    cls.private_student_id
  );
  if (isPrivate) return false;
  const status = String(cls.status || "active").toLowerCase().trim();
  return status !== "cancelled" && status !== "canceled" && status !== "inactive";
};

export const extractClassJoinLink = (cls) => {
  if (!cls) return "";
  if (cls.zoom_join_url) return cls.zoom_join_url;
  if (cls.class_link) return cls.class_link;
  if (Array.isArray(cls.schedules)) {
    for (const sched of cls.schedules) {
      if (Array.isArray(sched.sessions)) {
        const found = sched.sessions.find((s) => s.zoom_join_url || s.class_link);
        if (found) return found.zoom_join_url || found.class_link;
      }
    }
  }
  return "";
};

export const formatScheduleTime = (timeStr) => {
  if (!timeStr) return "";
  const [hRaw, mRaw] = String(timeStr).split(":");
  const h = parseInt(hRaw, 10);
  if (Number.isNaN(h)) return timeStr;
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${(mRaw || "00").slice(0, 2)} ${ampm}`;
};

export const getTrackScheduleSummary = (cls, preferredDayKey = "") => {
  if (!cls || !Array.isArray(cls.schedules) || cls.schedules.length === 0) {
    return "Schedule pending";
  }
  const dayNorm = String(preferredDayKey || "").toLowerCase().trim();
  const match =
    (dayNorm &&
      cls.schedules.find(
        (s) => String(s.day_of_week || "").toLowerCase().trim() === dayNorm
      )) ||
    cls.schedules[0];

  const day = match.day_of_week
    ? match.day_of_week.charAt(0).toUpperCase() + match.day_of_week.slice(1)
    : "";
  const start = formatScheduleTime(match.start_time);
  const end = match.end_time ? formatScheduleTime(match.end_time) : "";
  return `${day}${start ? ` • ${start}` : ""}${end ? ` - ${end}` : ""}`.trim();
};

/**
 * Matches the best active group Master Class for a dynamic Bootcamp subject by exact subject_id.
 */
export const matchClassForSubject = (classes, bootcampSubject) => {
  const eligible = (Array.isArray(classes) ? classes : []).filter(isGroupMasterClass);
  const targetSubId = bootcampSubject?.subject_id;
  const dayKey = String(bootcampSubject?.day_of_week || "").toLowerCase().trim();

  let best = null;
  let bestScore = 0;

  for (const cls of eligible) {
    const clsSubId = cls.subject_id ?? cls.subject?.id;
    let score = 0;

    if (targetSubId && clsSubId && String(clsSubId) === String(targetSubId)) {
      score += 20;
    } else if (Array.isArray(bootcampSubject?.subjectKeywords)) {
      const title = String(cls.title || "").toLowerCase();
      const subjectName = String(cls.subject?.name || cls.subject_name || "").toLowerCase();
      const courseTitle = String(
        cls.course?.title || cls.course?.name || cls.subject?.courses?.map((c) => c.title).join(" ") || ""
      ).toLowerCase();
      const combinedText = `${title} ${subjectName} ${courseTitle}`;
      const subOk = bootcampSubject.subjectKeywords.some((kw) => combinedText.includes(kw));
      const courseOk = (bootcampSubject.courseKeywords || []).some((kw) => combinedText.includes(kw));
      if (subOk && courseOk) score += 10;
    }

    if (score === 0) continue;

    if (String(cls.title || "").toLowerCase().includes("bootcamp")) score += 8;
    if (
      dayKey &&
      Array.isArray(cls.schedules) &&
      cls.schedules.some((s) => String(s.day_of_week || "").toLowerCase().trim() === dayKey)
    ) {
      score += 5;
    }
    if (extractClassJoinLink(cls)) score += 2;

    if (score > bestScore) {
      bestScore = score;
      best = cls;
    }
  }

  return best;
};

/**
 * Backwards-compatible wrapper for legacy track keyword tests.
 */
export const matchClassForBootcampTrack = (classes, track, overrideClassId = null) => {
  const eligible = (Array.isArray(classes) ? classes : []).filter(isGroupMasterClass);
  if (overrideClassId) {
    const manual = eligible.find((c) => String(c.id) === String(overrideClassId));
    if (manual) return manual;
  }
  return matchClassForSubject(eligible, track);
};

export const getBootcampCardSummary = (cls, subjectOrTrack) => {
  if (!cls) return null;
  const preferredDay = subjectOrTrack?.day_of_week ?? subjectOrTrack?.dayKey ?? "";
  return {
    id: cls.id,
    title: cls.title || subjectOrTrack?.label || "Master Class",
    tutorName: getLeadTutorName(cls, "Unassigned Tutor"),
    scheduleText: getTrackScheduleSummary(cls, preferredDay),
    joinLink: extractClassJoinLink(cls),
    status: cls.status || "active",
    raw: cls,
  };
};

export const extractScheduleJoinLink = (cls, sched) => {
  if (sched && Array.isArray(sched.sessions)) {
    const activeSess = sched.sessions.find(
      (s) => s.status !== "cancelled" && (s.zoom_join_url || s.class_link)
    );
    if (activeSess) return activeSess.zoom_join_url || activeSess.class_link;
  }
  return extractClassJoinLink(cls);
};

/**
 * Flattens all active non-private Master Class schedules from /api/admin/classes/all
 * into selectable mirror items for Bootcamp.
 */
export const flattenGroupSchedules = (classes) => {
  const list = Array.isArray(classes) ? classes : [];
  const flattened = [];

  for (const cls of list) {
    if (!isGroupMasterClass(cls)) continue;
    const schedules = Array.isArray(cls.schedules) ? cls.schedules : [];
    const subjectObj = cls.subject || null;
    const courseTitle = subjectObj?.courses?.[0]?.title || cls.course?.title || "";
    const subjectLabel = subjectObj
      ? formatSubjectDisplayLabel(subjectObj)
      : cls.title || "Master Class";

    for (const sched of schedules) {
      if (!sched?.id) continue;
      const dayLabel = formatDayLabel(sched.day_of_week);
      const start = formatScheduleTime(sched.start_time);
      const end = sched.end_time ? formatScheduleTime(sched.end_time) : "";
      const scheduleText = `${dayLabel}${start ? ` • ${start}` : ""}${end ? ` - ${end}` : ""}`.trim();

      flattened.push({
        class_schedule_id: Number(sched.id),
        class_id: Number(cls.id),
        subject_id: cls.subject_id ?? subjectObj?.id ?? null,
        subject_name: subjectObj?.name || "",
        exam_tag: courseTitle ? String(courseTitle).toUpperCase() : "MASTERCLASS",
        label: subjectLabel,
        class_title: cls.title || subjectLabel,
        tutor_name: getLeadTutorName(cls, "Unassigned Tutor"),
        day_of_week: sched.day_of_week || "",
        schedule_text: scheduleText,
        join_link: extractScheduleJoinLink(cls, sched),
        raw_class: cls,
        raw_schedule: sched,
      });
    }
  }

  return flattened;
};

/**
 * Merges a backend bootcamp_schedules bookmark with live /api/admin/classes/all data.
 */
export const buildMirroredScheduleCard = (bookmark, liveSchedules) => {
  const live = (Array.isArray(liveSchedules) ? liveSchedules : []).find(
    (s) => Number(s.class_schedule_id) === Number(bookmark?.class_schedule_id)
  );
  const start = bookmark?.start_time ? formatScheduleTime(bookmark.start_time) : "";
  const end = bookmark?.end_time ? formatScheduleTime(bookmark.end_time) : "";
  const fallbackSchedText = `${formatDayLabel(bookmark?.day_of_week)}${start ? ` • ${start}` : ""}${
    end ? ` - ${end}` : ""
  }`.trim();

  return {
    id: bookmark.id,
    class_schedule_id: bookmark.class_schedule_id,
    join_token: bookmark.join_token,
    join_stats: bookmark.join_stats || {
      unique_students: 0,
      total_clicks: 0,
      rejoins: 0,
      rejoining_students: 0,
    },
    subject_id: live?.subject_id ?? bookmark.subject_id ?? null,
    label: live?.label || bookmark.label || "Mirrored Schedule",
    exam_tag: live?.exam_tag || bookmark.exam_tag || "MASTERCLASS",
    class_title: live?.class_title || bookmark.class_title || bookmark.label || "Master Class",
    tutor_name: live?.tutor_name || "Assigned Tutor",
    day_of_week: live?.day_of_week || bookmark.day_of_week || "",
    schedule_text: live?.schedule_text || fallbackSchedText,
    join_link: live?.join_link || "",
  };
};

/**
 * Validates populated questions client-side so empty option slots can't leave an invalid correct_option key.
 */
export const validateCbtQuestionsBeforeSave = (questions) => {
  const populated = (Array.isArray(questions) ? questions : []).filter(
    (q) =>
      String(q.question_text || "").trim() !== "" ||
      (Array.isArray(q.options) && q.options.some((opt) => String(opt.text || "").trim() !== ""))
  );

  if (populated.length === 0) {
    return { valid: false, error: "Please fill in at least 1 question before saving.", questions: [] };
  }

  const sanitized = [];
  for (let i = 0; i < populated.length; i++) {
    const q = populated[i];
    if (!String(q.question_text || "").trim()) {
      return { valid: false, error: `Question #${i + 1} is missing question text.`, questions: [] };
    }
    const filledOpts = (q.options || []).filter((o) => String(o.text || "").trim() !== "");
    if (filledOpts.length < 2) {
      return { valid: false, error: `Question #${i + 1} needs at least 2 answer options.`, questions: [] };
    }
    const correctKey = String(q.correct_option || "").toUpperCase().trim();
    const hasMatchingCorrect = filledOpts.some(
      (o) => String(o.key || "").toUpperCase().trim() === correctKey
    );
    if (!hasMatchingCorrect) {
      return {
        valid: false,
        error: `Question #${i + 1}'s marked correct option (${correctKey || "?"}) has no answer text.`,
        questions: [],
      };
    }
    sanitized.push({
      ...q,
      correct_option: correctKey,
      options: filledOpts,
    });
  }

  return { valid: true, error: "", questions: sanitized };
};

/**
 * Returns today's YYYY-MM-DD in Africa/Lagos.
 */
export const getTodayLagosYMD = () => {
  const lagosNow = new Date(
    new Date().toLocaleString("en-US", { timeZone: "Africa/Lagos" })
  );
  const y = lagosNow.getFullYear();
  const m = String(lagosNow.getMonth() + 1).padStart(2, "0");
  const d = String(lagosNow.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

/**
 * Returns default 1-day datetime-local strings (00:00 to 23:59) for a given YYYY-MM-DD date.
 */
export const buildSingleDayWindowInputs = (dateYmd) => {
  if (!dateYmd) return { starts_at: "", expires_at: "" };
  return {
    starts_at: `${dateYmd}T00:00`,
    expires_at: `${dateYmd}T23:59`,
  };
};

/**
 * Returns the Monday YYYY-MM-DD of the current week in Africa/Lagos.
 */
export const getCurrentWeekMondayYMD = () => {
  const lagosNow = new Date(
    new Date().toLocaleString("en-US", { timeZone: "Africa/Lagos" })
  );
  const day = lagosNow.getDay();
  const diffToMonday = (day + 6) % 7;
  lagosNow.setDate(lagosNow.getDate() - diffToMonday);
  const y = lagosNow.getFullYear();
  const m = String(lagosNow.getMonth() + 1).padStart(2, "0");
  const d = String(lagosNow.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

export const formatDurationClock = (totalSeconds) => {
  const secs = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}m ${String(s).padStart(2, "0")}s`;
};
