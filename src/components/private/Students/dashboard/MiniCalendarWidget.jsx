import { useState, useEffect, useMemo, useCallback } from "react";
import { Icon } from "@iconify/react";
import axios from "axios";
import { useAuth } from "../../../../context/AuthContext";
import { useNavigate } from "react-router-dom";
import { sortSessionsEarliestFirst } from "../../../../utils/sessionSort.js";
import ClassSessionStatusBadge, {
  isSessionCancelled,
  isSessionProposed,
} from "../../../common/ClassSessionStatusBadge";

const MONTHS = [
  "January","February","March","April","May","June",
  "July","August","September","October","November","December",
];
const SHORT_DAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

// ── Mock avatar colors for participant avatars ────────────────────────────────
const AVATAR_COLORS = ["#E83831","#3B82F6","#10B981","#F59E0B","#8B5CF6","#EC4899"];

function isSameDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatTimeRange(start, end) {
  if (!start) return "";
  const format = (t) => {
    const [h, m] = t.split(":");
    const hour = parseInt(h, 10);
    const suffix = hour >= 12 ? "pm" : "am";
    const hr = hour % 12 === 0 ? 12 : hour % 12;
    return `${hr}:${m}${suffix}`;
  };
  return `${format(start)}${end ? `-${format(end)}` : ""}`;
}

function isPastSession(session) {
  if (!session || !session.session_date) return false;
  const now = new Date();
  const sDate = new Date(session.session_date);
  const sessionDay = new Date(sDate.getFullYear(), sDate.getMonth(), sDate.getDate());
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (sessionDay < today) return true;
  if (sessionDay > today) return false;

  const timeStr = session.ends_at || session.starts_at;
  if (timeStr) {
    const parts = timeStr.split(":");
    const sessionEndTime = new Date(sDate.getFullYear(), sDate.getMonth(), sDate.getDate(), parseInt(parts[0], 10), parseInt(parts[1], 10));
    if (sessionEndTime < now) return true;
  }
  return false;
}

const getSubjectName = (session) => {
  if (!session) return "";
  if (typeof session.subject === "object" && session.subject?.name) return session.subject.name;
  if (typeof session.subject === "string") return session.subject;
  if (session.subject_name) return session.subject_name;
  if (session.class?.subject?.name) return session.class.subject.name;
  return "";
};

const formatSafeDate = (dateVal, options = {}) => {
  if (!dateVal) return "";
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", options);
};

// ── Session detail popup ──────────────────────────────────────────────────────
function SessionModal({ session, onClose, token, API_BASE_URL }) {
  const navigate = useNavigate();
  if (!session) return null;
  const isPast = isPastSession(session);
  const recUrl = session.recording_link || session.recording_url;
  const subjectName = getSubjectName(session);

  const handleJoin = (e) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (session?.id) {
      if (token) {
        axios.post(
          `${API_BASE_URL}/api/students/classes/attendance/join`,
          { class_session_id: session.id },
          { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } }
        ).catch(() => {});
      }
      navigate(`/zoom/masterclass/class/${session.id}`);
      onClose();
      return;
    }
    const link = session?.class_link || session?.recording_link;
    if (link && typeof link === "string" && (link.startsWith("http://") || link.startsWith("https://"))) {
      window.open(link, "_blank", "noopener,noreferrer");
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-100 dark:border-gray-700 w-full max-w-sm p-6 animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-4">
          <ClassSessionStatusBadge session={session} size="xs" showScheduled={true} />
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-white/10 transition-colors">
            <Icon icon="lucide:x" className="w-4 h-4 text-gray-400" />
          </button>
        </div>
        <h3 className={`text-lg font-black text-[#09314F] dark:text-white mb-2 leading-tight ${isSessionCancelled(session) ? "line-through text-rose-700 dark:text-rose-400" : ""}`}>
          {session.class?.title || session.title || "Class"}
        </h3>
        {isSessionCancelled(session) && (
          <div className="mb-4 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-300">
            <Icon icon="lucide:ban" className="w-4 h-4 text-rose-500 shrink-0" />
            <span>This class session was cancelled. Live classroom entry is closed.</span>
          </div>
        )}
        {isSessionProposed(session) && !isSessionCancelled(session) && (
          <div className="mb-4 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
            <Icon icon="lucide:clock" className="w-4 h-4 text-amber-600 shrink-0" />
            <span>This session is proposed and liable to change. You can still join below.</span>
          </div>
        )}
        <div className="space-y-2.5 mb-5">
          <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
            <Icon icon="lucide:calendar" className="w-4 h-4 text-gray-400 flex-shrink-0" />
            <span className="font-semibold">
              {formatSafeDate(session.session_date, {
                weekday: "long", day: "numeric", month: "long",
              })}
            </span>
          </div>
          <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
            <Icon icon="lucide:clock" className="w-4 h-4 text-gray-400 flex-shrink-0" />
            <span className="font-semibold">
              {formatTimeRange(session.starts_at, session.ends_at)}
            </span>
          </div>
          {subjectName && (
            <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
              <Icon icon="lucide:book-open" className="w-4 h-4 text-gray-400 flex-shrink-0" />
              <span className="font-semibold">{subjectName}</span>
            </div>
          )}
        </div>

        {isSessionCancelled(session) ? (
          <div className="flex items-center justify-center gap-2 w-full py-3 bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/50 rounded-xl font-black text-xs uppercase tracking-wider">
            <Icon icon="lucide:ban" className="w-4 h-4 text-rose-500" />
            <span>Session Cancelled</span>
          </div>
        ) : isPast ? (
          recUrl ? (
            <a
              href={recUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-2 w-full py-3 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white rounded-xl font-black text-sm transition-colors shadow-lg"
            >
              <Icon icon="lucide:play-circle" className="w-5 h-5" />
              Watch Recorded Class
            </a>
          ) : (
            <a
              href="/student/recorded-classes"
              className="flex items-center justify-center gap-2 w-full py-3 bg-purple-700 hover:bg-purple-800 text-white rounded-xl font-black text-sm transition-colors shadow-lg"
            >
              <Icon icon="lucide:film" className="w-5 h-5" />
              Recorded Classes
            </a>
          )
        ) : (
          (session.class_link || session.id) && (
            <button
              onClick={handleJoin}
              className={`flex items-center justify-center gap-2 w-full py-3 text-white rounded-xl font-black text-sm transition-colors shadow-lg active:scale-95 ${
                isSessionProposed(session)
                  ? "bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800"
                  : "bg-[#09314F] hover:bg-[#0a426b]"
              }`}
            >
              <Icon icon="logos:zoom" className="w-4 h-4" />
              <span>Join Live Classroom {isSessionProposed(session) ? "(Proposed)" : ""}</span>
            </button>
          )
        )}
      </div>
    </div>
  );
}

// ── Session card (matching image 2 style) ─────────────────────────────────────
function SessionCard({ session, onClick, token, API_BASE_URL }) {
  const navigate = useNavigate();
  const startDate = session.session_date ? new Date(session.session_date) : new Date();
  const isToday = isSameDay(startDate, new Date());
  const isPast = isPastSession(session);
  const cancelled = isSessionCancelled(session);
  const isProposed = isSessionProposed(session);
  const recUrl = session.recording_link || session.recording_url;
  const participantCount = session.class?.staffs?.length || session.participants?.length || session.participant_count || 6;
  const visibleAvatars = Math.min(4, participantCount);
  const extra = participantCount > 4 ? participantCount - 4 : 0;

  const handlePillClick = (e) => {
    e.stopPropagation();
    e.preventDefault();
    if (session?.id) {
      if (token) {
        axios.post(
          `${API_BASE_URL}/api/students/classes/attendance/join`,
          { class_session_id: session.id },
          { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } }
        ).catch(() => {});
      }
      navigate(`/zoom/masterclass/class/${session.id}`);
      return;
    }
    const link = session?.class_link || session?.recording_link;
    if (link && typeof link === "string" && (link.startsWith("http://") || link.startsWith("https://"))) {
      window.open(link, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onClick(e); }}
      className={`w-full text-left bg-gray-50 dark:bg-gray-700/40 hover:bg-gray-100 dark:bg-gray-700/60 rounded-2xl p-4 transition-all duration-150 group cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#09314F] ${
        cancelled ? "opacity-80 border border-rose-200/60 dark:border-rose-900/40" : isProposed ? "border border-amber-300 dark:border-amber-800/60 bg-amber-50/30 dark:bg-amber-950/20" : ""
      }`}
    >
      {/* Title + status badge */}
      <div className="flex items-start justify-between gap-2 mb-1">
        <p className={`text-[14px] font-black text-gray-900 dark:text-white leading-snug truncate ${cancelled ? "line-through text-rose-700 dark:text-rose-400" : ""}`}>
          {session.class?.title || session.title || "Class Session"}
        </p>
        <div className="shrink-0 flex items-center gap-1">
          <ClassSessionStatusBadge session={session} size="xs" showScheduled={false} />
        </div>
      </div>

      {/* Date + time */}
      <p className="text-[12px] text-gray-400 font-semibold mb-3">
        {isToday ? "Today" : formatSafeDate(startDate, { weekday: "long" })}
        {" • "}
        {formatTimeRange(session.starts_at, session.ends_at)}
      </p>

      {/* Bottom row: Zoom / Recorded Class + Avatars */}
      <div className="flex items-center justify-between">
        {/* Zoom / Recorded Class pill */}
        {cancelled ? (
          <span className="flex items-center gap-1.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-full px-3 py-1.5 text-[11px] font-black text-rose-700 dark:text-rose-300 shadow-sm">
            <Icon icon="lucide:ban" className="w-3.5 h-3.5 text-rose-500" />
            Cancelled
          </span>
        ) : isPast ? (
          <a
            href={recUrl || "/student/recorded-classes"}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1.5 bg-purple-100 dark:bg-purple-950/60 border border-purple-300 dark:border-purple-800 rounded-full px-3 py-1.5 text-[11px] font-black text-purple-700 dark:text-purple-300 hover:bg-purple-200 transition-colors shadow-sm"
          >
            <Icon icon="lucide:play-circle" className="w-3.5 h-3.5" />
            Recorded Class
          </a>
        ) : (session.class_link || session.id) ? (
          <button
            onClick={handlePillClick}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-bold transition-colors shadow-sm active:scale-95 ${
              isProposed
                ? "bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 hover:bg-amber-200"
                : "bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 hover:border-blue-400 text-gray-700 dark:text-gray-200"
            }`}
          >
            <Icon icon="logos:zoom" className="w-10 h-3.5" />
            <span className={isProposed ? "text-amber-800 dark:text-amber-300 font-extrabold text-[11px]" : "text-[#09314F] dark:text-blue-300 font-extrabold text-[11px]"}>
              Join Class
            </span>
          </button>
        ) : (
          <span className="flex items-center gap-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-full px-3 py-1.5 text-[12px] font-bold text-gray-700 dark:text-gray-200 shadow-sm">
            <Icon icon="lucide:video" className="w-3.5 h-3.5 text-gray-400" />
            Online Class
          </span>
        )}

        {/* Participant avatars */}
        <div className="flex items-center -space-x-2">
          {Array.from({ length: visibleAvatars }).map((_, i) => (
            <div
              key={i}
              className="w-7 h-7 rounded-full border-2 border-white dark:border-gray-700 flex items-center justify-center text-white text-[10px] font-black shadow-sm"
              style={{ backgroundColor: AVATAR_COLORS[i % AVATAR_COLORS.length], zIndex: visibleAvatars - i }}
            >
              {String.fromCharCode(65 + i)}
            </div>
          ))}
          {extra > 0 && (
            <div
              className="w-7 h-7 rounded-full border-2 border-white dark:border-gray-700 bg-blue-600 flex items-center justify-center text-white text-[9px] font-black shadow-sm"
              style={{ zIndex: 0 }}
            >
              +{extra}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Main Widget ───────────────────────────────────────────────────────────────
export default function MiniCalendarWidget({ initialSessions = null }) {
  const { token } = useAuth();
  const API_BASE_URL = process.env.REACT_APP_API_URL || "http://tutorialcenter-back.test";

  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  // Selected day in the 5-day strip (default: today)
  const [selectedDay, setSelectedDay] = useState(today);
  const [sessions, setSessions] = useState(() => (Array.isArray(initialSessions) ? initialSessions : []));
  const [selectedSession, setSelectedSession] = useState(null);

  // Sync if initialSessions changes
  useEffect(() => {
    if (Array.isArray(initialSessions) && initialSessions.length > 0) {
      setSessions(initialSessions);
    }
  }, [initialSessions]);

  // Fetch schedule only if initialSessions was not provided
  const fetchSessions = useCallback(async () => {
    if (!token || (Array.isArray(initialSessions) && initialSessions.length > 0)) return;
    try {
      const res = await axios.get(`${API_BASE_URL}/api/students/calendar/schedule`, {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      });
      const raw = res.data.sessions || res.data.schedule || res.data.data || res.data || [];
      setSessions(Array.isArray(raw) ? raw : []);
    } catch {
      setSessions([]);
    }
  }, [token, API_BASE_URL, initialSessions]);

  useEffect(() => { fetchSessions(); }, [fetchSessions]);

  // Build the 5-day strip centred on selectedDay
  const weekStrip = useMemo(() => {
    // We show today's week: start on the day 2 days before selectedDay
    const days = [];
    for (let i = -2; i <= 2; i++) {
      const d = new Date(selectedDay);
      d.setDate(d.getDate() + i);
      days.push(d);
    }
    return days;
  }, [selectedDay]);

  // Month label from the middle of the strip (index 2)
  const monthLabel = MONTHS[weekStrip[2]?.getMonth()] || "";

  // Sessions for selected day (earliest to latest)
  const daysSessions = useMemo(() =>
    sortSessionsEarliestFirst(sessions.filter((s) => isSameDay(new Date(s.session_date), selectedDay))),
  [sessions, selectedDay]);

  // Shift strip by 1 week
  const shiftWeek = (dir) => {
    setSelectedDay((prev) => {
      const d = new Date(prev);
      d.setDate(d.getDate() + dir * 7);
      return d;
    });
  };

  return (
    <>
      {selectedSession && (
        <SessionModal
          session={selectedSession}
          onClose={() => setSelectedSession(null)}
          token={token}
          API_BASE_URL={API_BASE_URL}
        />
      )}

      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-5 shadow-sm flex flex-col gap-5">

        {/* ── Header ──────────────────────────────────────────────────────── */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Icon icon="lucide:calendar-days" className="w-5 h-5 text-[#09314F] dark:text-blue-300" />
            <h3 className="text-base font-black text-gray-900 dark:text-white">Calendar</h3>
          </div>
          <button className="flex items-center gap-1 text-sm font-black text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition-colors">
            {monthLabel}
            <Icon icon="lucide:chevron-down" className="w-4 h-4" />
          </button>
        </div>

        {/* ── 5-day strip ──────────────────────────────────────────────────── */}
        <div className="flex items-center gap-1">
          {/* Prev week arrow */}
          <button
            onClick={() => shiftWeek(-1)}
            className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-white/10 transition-colors flex-shrink-0"
          >
            <Icon icon="lucide:chevron-left" className="w-4 h-4 text-gray-400" />
          </button>

          {/* Day tiles */}
          <div className="flex-1 grid grid-cols-5 gap-1">
            {weekStrip.map((d, i) => {
              const isSelected = isSameDay(d, selectedDay);
              const isToday = isSameDay(d, today);
              const daySessions = sessions.filter((s) => isSameDay(new Date(s.session_date), d));
              const hasSessions = daySessions.length > 0;
              const hasCancelled = daySessions.some(isSessionCancelled);
              const hasProposed = daySessions.some(isSessionProposed);
              return (
                <button
                  key={i}
                  onClick={() => setSelectedDay(d)}
                  className={`relative flex flex-col items-center justify-center py-3 rounded-2xl transition-all duration-200 font-bold
                    ${isSelected
                      ? "bg-[#09314F] text-white shadow-lg scale-105"
                      : "text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10"
                    }
                  `}
                >
                  <span className={`text-[11px] font-semibold mb-1 ${isSelected ? "text-white/70" : "text-gray-400"}`}>
                    {SHORT_DAYS[d.getDay()]}
                  </span>
                  <span className={`text-base font-black ${isToday && !isSelected ? "text-[#E83831]" : ""}`}>
                    {d.getDate()}
                  </span>
                  {hasSessions && (
                    <div className="absolute bottom-1 flex items-center justify-center gap-1">
                      {hasCancelled ? (
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shadow-xs ring-1 ring-white/60" title="Cancelled Session" />
                      ) : null}
                      {hasProposed ? (
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shadow-xs ring-1 ring-white/60" title="Proposed Session" />
                      ) : null}
                      {!hasCancelled && !hasProposed && (
                        <Icon icon="logos:zoom" className="w-6 h-2.5 drop-shadow-sm transition-transform hover:scale-110" />
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Next week arrow */}
          <button
            onClick={() => shiftWeek(1)}
            className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-white/10 transition-colors flex-shrink-0"
          >
            <Icon icon="lucide:chevron-right" className="w-4 h-4 text-gray-400" />
          </button>
        </div>

        {/* ── Sessions for selected day ─────────────────────────────────────── */}
        <div className="flex flex-col gap-3">
          {daysSessions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <div className="w-12 h-12 rounded-2xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center mb-3">
                <Icon icon="lucide:calendar-check" className="w-6 h-6 text-gray-300 dark:text-gray-500" />
              </div>
              <p className="text-sm font-bold text-gray-400 dark:text-gray-500">
                No classes{" "}
                {isSameDay(selectedDay, today) ? "today" : `on ${SHORT_DAYS[selectedDay.getDay()]} ${selectedDay.getDate()}`}
              </p>
            </div>
          ) : (
            daysSessions.map((s, i) => (
              <SessionCard
                key={i}
                session={s}
                onClick={() => setSelectedSession(s)}
                token={token}
                API_BASE_URL={API_BASE_URL}
              />
            ))
          )}
        </div>

      </div>
    </>
  );
}
