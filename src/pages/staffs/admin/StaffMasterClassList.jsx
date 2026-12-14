// pages/Admin/MasterClass/MasterClassList.jsx

import React, { useState, useEffect, useCallback, useMemo } from "react";
import axios from "axios";
import StaffDashboardLayout from "../../../components/private/staffs/DashboardLayout.jsx";
import CreateMasterClassModal from "../../../components/private/staffs/AdminMasterclassModal.jsx";
import MasterClassDetailModal from "../../../components/private/staffs/MasterClassDetailModal.jsx";
import { 
  PlusIcon, 
  MagnifyingGlassIcon,
  CalendarDaysIcon,
  UserCircleIcon,
  VideoCameraIcon
} from "@heroicons/react/24/outline";
import { Icon } from "@iconify/react";
import { getLeadTutorName } from "../../../utils/classStaffUtils.js";
import { classRegistryCounts, filterAdminMasterClasses, masterClassDate, masterClassPeriods, masterClassStatuses, masterClassUpdateLabel } from "../../../utils/adminMasterClassRegistry.js";

// --- HELPERS ---
const formatDate = (dateStr) => {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Africa/Lagos" });
};

const formatTime = (timeStr) => {
  if (!timeStr) return "";
  const [h, m] = timeStr.split(":");
  const hour = parseInt(h);
  if (isNaN(hour)) return timeStr;
  const ampm = hour >= 12 ? "pm" : "am";
  const h12 = hour % 12 || 12;
  return `${h12}:${m}${ampm}`;
};

const calculateEndTime = (timeStr, durationMinutes = 90) => {
  if (!timeStr) return "";
  const [h, m] = timeStr.split(":").map(Number);
  if (isNaN(h)) return "";
  const totalMins = h * 60 + (m || 0) + Number(durationMinutes || 90);
  const endH = Math.floor(totalMins / 60) % 24;
  const endM = totalMins % 60;
  return formatTime(`${String(endH).padStart(2, "0")}:${String(endM).padStart(2, "0")}`);
};

const getStaffName = (cls) => getLeadTutorName(cls, "Unassigned");

const periodRange = ({ start, end }) => {
  if (!start && !end) return "Dates not set";
  if (!start || !end || start === end) return formatDate(start || end);
  return start.slice(0, 7) === end.slice(0, 7)
    ? `${Number(start.slice(8))}–${formatDate(end)}`
    : `${formatDate(start)} to ${formatDate(end)}`;
};

const weeklySlot = (row) => {
  const day = String(row.day_of_week || "");
  const end = row.end_time ? formatTime(row.end_time) : calculateEndTime(row.start_time, row.duration_minutes);
  return `${day.charAt(0).toUpperCase()}${day.slice(1)}s · ${formatTime(row.start_time)}–${end} WAT`;
};

function ScheduleSessions({ rows, range }) {
  const sessions = rows.flatMap((row) => row.sessions || [])
    .filter((session) => {
      const date = masterClassDate(session.session_date);
      return date && (!range.start || date >= range.start) && (!range.end || date <= range.end);
    })
    .sort((a, b) => String(a.session_date).localeCompare(String(b.session_date)) || String(a.starts_at).localeCompare(String(b.starts_at)));
  return sessions.length ? (
    <ul className="divide-y divide-slate-200 text-xs text-slate-700 dark:divide-slate-700 dark:text-slate-200">
      {sessions.map((session) => (
        <li key={session.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2">
          <span>{formatDate(masterClassDate(session.session_date))} · {formatTime(session.starts_at)} WAT</span>
          <span className="capitalize">{session.status || "Status unavailable"}</span>
        </li>
      ))}
    </ul>
  ) : <p className="py-2 text-xs text-slate-500 dark:text-slate-300">No sessions recorded for this schedule.</p>;
}

// --- STANDALONE CLASS ROW COMPONENT ---
function ClassRow({ cls, copiedLink, onCopyLink, onSelectDetail, onEdit, canEdit = true }) {
  const isLinkCopied = copiedLink === cls.id;
  const retiredSubject = Boolean(cls.subject?.deleted_at || ["inactive", "archived"].includes(cls.subject?.status));
  const [showSessions, setShowSessions] = useState(false);
  const { primary } = masterClassPeriods(cls);
  const updatedLabel = masterClassUpdateLabel(cls);
  const rows = primary?.rows || [];
  const range = primary || { start: masterClassDate(cls.start_date), end: masterClassDate(cls.end_date) };
  
  const statusStr = String(cls.status || "active").toLowerCase().trim();
  const isCancelled = statusStr === "cancelled" || statusStr === "canceled";
  const isProposed = statusStr === "proposed" || statusStr === "rescheduled";
  const isActive = statusStr === "active";
  
  const isPrivate = Boolean(
    cls.is_private === true || 
    cls.is_private === 1 || 
    cls.is_private === "1" || 
    cls.is_private === "true" || 
    cls.private_student_id
  );
  const privateStudent = cls.private_student || cls.privateStudent || null;
  const privEnrollment = cls.private_enrollment || cls.privateEnrollment || null;
  const isFreeGrant = privEnrollment?.payment_method === "free_grant" || privEnrollment?.amount_paid === 0;

  // Only fall back within the displayed period, never to an older period's meeting.
  const sessionLink = rows.flatMap((row) => row.sessions || []).find((session) => {
    const date = masterClassDate(session.session_date);
    return session.class_link && date && (!range.start || date >= range.start) && (!range.end || date <= range.end);
  })?.class_link;
  const link = sessionLink || cls.zoom_join_url || cls.class_link;

  return (
    <article aria-label={`${cls.title || "Master Class"}, class ${cls.id}`}
      className={`min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800 ${isPrivate ? "border-l-4 border-l-amber-500" : ""}`}>
      <div className="flex min-w-0 flex-col gap-4 p-4 xl:flex-row xl:items-center sm:p-5">
      {/* Left Side: Avatar + Title + Instructor + Badges */}
      <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
        <div className="relative flex-shrink-0">
          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-sm shadow-sm transition-transform group-hover:scale-105 ${
            isCancelled
              ? "bg-gradient-to-tr from-rose-600 to-rose-700 text-white"
              : isProposed
              ? "bg-gradient-to-tr from-amber-500 to-amber-600 text-white"
              : isPrivate
              ? "bg-gradient-to-tr from-amber-600 to-[#0F2843] text-white ring-2 ring-amber-400/40"
              : isActive 
              ? "bg-gradient-to-tr from-blue-600 to-indigo-500 text-white" 
              : "bg-gray-200 dark:bg-gray-700 text-gray-500 dark:text-gray-400"
          }`}>
            {isPrivate ? (
              <Icon icon="mdi:account-school" className="w-6 h-6 text-amber-200" />
            ) : cls.title ? (
              cls.title.substring(0, 2).toUpperCase()
            ) : (
              "MC"
            )}
          </div>
          <span className={`absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full border-2 border-white dark:border-gray-800 ${
            isCancelled ? "bg-rose-500" : isProposed ? "bg-amber-500" : isActive ? "bg-emerald-500" : "bg-gray-400"
          }`} />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <h3 className={`text-base font-bold text-gray-900 dark:text-white break-words ${
              isCancelled ? "line-through text-rose-700 dark:text-rose-400" : ""
            }`} title={cls.title}>
              {cls.title}
            </h3>

            {isPrivate && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider bg-gradient-to-r from-amber-500 to-amber-600 text-white shadow-xs">
                <Icon icon="mdi:account-lock" className="w-3 h-3" />
                <span>Private 1-on-1</span>
              </span>
            )}

            {privateStudent && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 shadow-2xs">
                <Icon icon="mdi:account-outline" className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                <span>Student: {privateStudent.firstname} {privateStudent.surname}</span>
              </span>
            )}

            {isFreeGrant && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60">
                <Icon icon="mdi:gift-outline" className="w-3 h-3" />
                <span>Free Grant</span>
              </span>
            )}

            {cls.subject?.name && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400">
                {cls.subject.name}
              </span>
            )}

            {retiredSubject && <span className="text-[11px] font-bold text-amber-700">Inactive subject</span>}

            {isCancelled && (
              <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-900/50">
                Cancelled
              </span>
            )}

            {isProposed && (
              <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-900/50">
                {statusStr === "rescheduled" ? "Rescheduled" : "Proposed"}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
            <UserCircleIcon className="w-4 h-4 text-gray-400 flex-shrink-0" />
            <span className="break-words font-medium">Class #{cls.id} · {getStaffName(cls)}</span>
          </div>
        </div>
      </div>

      <div className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900/50">
        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-blue-700 dark:text-blue-300">
          <CalendarDaysIcon className="h-3.5 w-3.5 shrink-0" /> Latest schedule
          {updatedLabel && <span className="rounded-full bg-blue-100 px-2 py-0.5 normal-case tracking-normal dark:bg-blue-950" title={cls.updated_at}>{updatedLabel}</span>}
        </div>
        <p className="mt-1 text-lg font-black text-slate-950 dark:text-white sm:text-xl">{periodRange(range)}</p>
        <div className="mt-1 space-y-1 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
          {rows.map((row, i) => <p key={row.id ?? i}>{weeklySlot(row)}</p>)}
        </div>
      </div>

      {/* Right Side: Links & Actions */}
      <div className="flex min-w-0 flex-wrap items-center gap-2 xl:justify-end">
        {/* Join Link */}
        {link && !isCancelled ? (
          <div className="order-3 flex min-h-[44px] items-center gap-1.5 bg-blue-50/80 dark:bg-blue-900/30 px-3 py-2 rounded-xl border border-blue-200 dark:border-blue-800/50 shadow-2xs">
            <VideoCameraIcon className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0" />
            <a
              href={link}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="text-xs text-blue-600 dark:text-blue-400 font-bold hover:underline"
              title="Open meeting link in new tab"
            >
              Zoom
            </a>
            <button 
              onClick={(e) => {
                e.stopPropagation();
                onCopyLink(link, cls.id);
              }}
              className="p-1 hover:bg-blue-100 dark:hover:bg-blue-800/60 rounded-md transition-colors"
              title="Copy class link"
            >
              <Icon 
                icon={isLinkCopied ? "mdi:check" : "mdi:content-copy"} 
                className={`w-3.5 h-3.5 ${isLinkCopied ? "text-emerald-600" : "text-blue-500"}`} 
              />
            </button>
          </div>
        ) : isCancelled ? (
          <span className="text-[11px] font-bold text-rose-500 dark:text-rose-400 px-2 py-1.5 flex items-center gap-1 bg-rose-50 dark:bg-rose-950/40 rounded-xl border border-rose-200 dark:border-rose-900/50">
            <Icon icon="mdi:video-off-outline" className="w-3.5 h-3.5" />
            <span>Closed</span>
          </span>
        ) : (
          <span className="text-xs text-gray-400 italic px-2">No meeting link</span>
        )}

        {/* View Details Button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            setShowSessions((open) => !open);
          }}
          type="button"
          aria-expanded={showSessions}
          className="order-1 flex min-h-[44px] items-center gap-1.5 px-3 py-2 bg-blue-50/80 hover:bg-[#0F2843] hover:text-white dark:bg-blue-950/30 dark:hover:bg-blue-600 text-[#0F2843] dark:text-blue-300 rounded-xl transition-all font-bold text-xs shadow-xs"
          title="View sessions in the displayed schedule period"
        >
          <Icon icon="mdi:eye-outline" className="w-4 h-4" />
          <span>View sessions</span>
        </button>

        {/* Edit Button - Restricted to Admins & COOs */}
        {canEdit && onEdit && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onEdit(cls);
            }}
            className="order-2 flex min-h-[44px] items-center gap-1.5 px-3 py-2 bg-gray-100 hover:bg-[#0F2843] hover:text-white dark:bg-gray-700 dark:hover:bg-blue-600 rounded-xl transition-all text-gray-700 dark:text-gray-200 font-bold text-xs shadow-xs"
            title="Edit Master Class"
          >
            <Icon icon="mdi:pencil-outline" className="w-4 h-4" />
            <span>Edit class</span>
          </button>
        )}
      </div>
      </div>
      {showSessions && (
        <div className="border-t border-slate-200 px-4 py-2 dark:border-slate-700 sm:px-5">
          <button type="button" onClick={() => onSelectDetail({ ...cls, start_date: range.start, end_date: range.end, schedules: rows })} className="min-h-[44px] text-xs font-bold text-blue-700 dark:text-blue-300">Class details</button>
          <ScheduleSessions rows={rows} range={range} />
        </div>
      )}
    </article>
  );
}

// --- MAIN MASTERCLASS LIST COMPONENT ---
export default function MasterClassList() {
  // --- STATE ---
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [sort, setSort] = useState("activity");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all"); // 'all', 'active', 'inactive'
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingClass, setEditingClass] = useState(null);
  const [toast, setToast] = useState(null);
  const [copiedLink, setCopiedLink] = useState(null);
  const [selectedClassDetail, setSelectedClassDetail] = useState(null);

  const API_BASE_URL = process.env.REACT_APP_API_URL || "http://tutorialcenter-back.test" || "http://localhost:8000";
  const token = localStorage.getItem("staff_token");

  const storedStaff = JSON.parse(localStorage.getItem("staff_user") || localStorage.getItem("staff_info") || "{}");
  const staffRole = (storedStaff.role || "").toLowerCase();
  const canEditClasses = staffRole === "admin" || staffRole === "superadmin" || staffRole === "coo";

  // --- FETCHING LOGIC ---
  const fetchClasses = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const response = await axios.get(`${API_BASE_URL}/api/admin/classes/all`, {
        params: canEditClasses ? { view: "registry" } : undefined,
        headers: { 
          "Authorization": `Bearer ${token}`,
          "Accept": "application/json"
        }
      });
      
      const fetchedClasses = response?.data?.classes;
      
      if (Array.isArray(fetchedClasses)) {
        setClasses(fetchedClasses);
      } else {
        setLoadError(true);
      }

    } catch {
      setLoadError(true);
      setToast({
        type: "error",
        message: "Failed to load classes."
      });
    } finally {
      setLoading(false);
    }
  }, [API_BASE_URL, token, canEditClasses]);

  // Fetch classes on component mount
  useEffect(() => {
    fetchClasses();
  }, [fetchClasses]);

  const handleCopyLink = (link, classId) => {
    navigator.clipboard.writeText(link);
    setCopiedLink(classId);
    setTimeout(() => setCopiedLink(null), 2000);
  };

  const handleEditClass = (cls) => {
    setSelectedClassDetail(null);
    setEditingClass(cls);
    setShowCreateModal(true);
  };

  const counts = useMemo(() => classRegistryCounts(classes), [classes]);
  const filteredClasses = useMemo(() => filterAdminMasterClasses(classes, {
    query: searchQuery, status: statusFilter, sort,
  }), [classes, searchQuery, statusFilter, sort]);

  // --- RENDER ---
  return (
    <StaffDashboardLayout pagetitle="MASTER CLASS">
      {/* Toast */}
      {toast && (
        <div 
          className={`fixed top-5 right-5 z-50 px-6 py-4 rounded-2xl shadow-2xl text-white transition-all duration-500 ${
            toast.type === "success" ? "bg-[#76D287]" : "bg-[#E83831]"
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="p-1 bg-white/20 rounded-full">
              <Icon icon={toast.type === "success" ? "mdi:check-circle" : "mdi:close-circle"} className="w-4 h-4" />
            </div>
            <p className="font-bold text-sm">{toast.message}</p>
          </div>
        </div>
      )}

      {/* Create / Edit Class Modal */}
      {showCreateModal && (
        <CreateMasterClassModal
          editClass={editingClass}
          onClose={() => {
            setShowCreateModal(false);
            setEditingClass(null);
          }}
          onSuccess={() => {
            setShowCreateModal(false);
            setEditingClass(null);
            fetchClasses();
            setToast({
              type: "success",
              message: editingClass ? "Master class updated successfully!" : "Master class created successfully!"
            });
          }}
        />
      )}

      <div className="min-w-0 px-3 py-4 sm:p-6 max-w-[1600px] xl:px-10 mx-auto w-full">

        {/* ========= Header & Controls Bar ========= */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-black text-gray-900 dark:text-white tracking-tight">
              Created Master Classes
            </h1>
            <p className="text-sm font-medium text-gray-500 dark:text-gray-400 mt-1">
              Manage masterclasses, weekly schedules, start & end dates, and assigned tutors
            </p>
          </div>

          {canEditClasses && (
            <button
              onClick={() => {
                setEditingClass(null);
                setShowCreateModal(true);
              }}
              className="flex items-center justify-center gap-2.5 px-6 py-3.5 bg-[#0F2843] dark:bg-blue-600 hover:bg-[#1a3d60] dark:hover:bg-blue-500 text-white font-bold rounded-2xl text-sm shadow-md hover:shadow-lg transition-all active:scale-95 whitespace-nowrap"
            >
              <PlusIcon className="w-5 h-5" />
              <span>Schedule Master Class</span>
            </button>
          )}
        </div>

        {/* ========= Filter & Search Controls ========= */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-4 mb-6 bg-white dark:bg-gray-800 p-3 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm">
          {/* Search */}
          <div className="relative w-full min-w-0 md:flex-1">
            <MagnifyingGlassIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search by class title, subject or tutor"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="min-h-[44px] w-full pl-11 pr-3 py-2.5 border border-gray-200 dark:border-gray-700 rounded-xl text-sm font-semibold text-gray-800 dark:text-white focus:ring-2 focus:ring-[#0F2843] dark:focus:ring-blue-500 focus:border-transparent bg-gray-50/50 dark:bg-gray-900/50 placeholder:text-gray-400"
            />
          </div>

          <label className="order-3 flex items-center gap-2 text-xs font-bold md:order-none">
            <span className="sr-only">Sort</span>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value)}
              className="min-h-[44px] rounded-lg border border-gray-200 bg-white p-2 text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-slate-100"
            >
              <option value="activity">Recent activity</option>
              <option value="created">Newest created</option>
            </select>
          </label>

          <label className="flex items-center gap-2 text-xs font-bold md:hidden">
            <span className="sr-only">Class status</span>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}
              className="min-h-[44px] max-w-full rounded-lg border border-slate-200 bg-white p-2 text-sm capitalize dark:border-slate-700 dark:bg-slate-900">
              {masterClassStatuses.map((status) => <option key={status} value={status}>{status === "all" ? "All statuses" : status}</option>)}
            </select>
          </label>
          {/* Status Pills */}
          <div className="hidden md:flex items-center gap-1.5 bg-gray-100 dark:bg-gray-700/50 p-1 rounded-xl flex-wrap">
            {masterClassStatuses.map((status) => (
              <button
                key={status}
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all ${
                  statusFilter === status
                    ? "bg-white dark:bg-gray-800 text-[#0F2843] dark:text-white shadow-sm"
                    : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
                }`}
              >
                {status}{!loadError && !loading ? " (" + (counts[status] || 0) + ")" : ""}
              </button>
            ))}
          </div>
        </div>

        {/* ========= Classes List ========= */}
        {!loading && !loadError && (
          <p className="mb-3 text-xs font-medium text-gray-500" role="status">
            Showing {filteredClasses.length} of {counts.all} master classes
          </p>
        )}
        {loading ? (
          <div className="text-center py-20 bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700">
            <div className="animate-spin rounded-full h-12 w-12 border-b-4 border-[#0F2843] dark:border-blue-500 mx-auto" />
            <p className="mt-4 text-sm font-bold text-gray-500">Loading master classes...</p>
          </div>
        ) : loadError ? (
          <div role="alert" className="rounded-3xl border border-gray-100 p-10 text-center dark:border-gray-700">
            <p>Couldn’t load the master class list.</p>
            <button type="button" onClick={fetchClasses} className="mt-3 font-bold underline">Try again</button>
          </div>
        ) : filteredClasses.length === 0 ? (
          <div className="text-center py-20 bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700">
            <div className="w-16 h-16 bg-blue-50 dark:bg-blue-900/20 text-blue-500 rounded-full flex items-center justify-center mx-auto mb-4">
              <CalendarDaysIcon className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-gray-800 dark:text-white">No master classes found</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-sm mx-auto">
              {searchQuery ? "No classes match your search query." : "Get started by scheduling your first masterclass."}
            </p>
            {canEditClasses && (
              <button
                onClick={() => {
                  setEditingClass(null);
                  setShowCreateModal(true);
                }}
                className="mt-5 px-6 py-3 bg-[#0F2843] dark:bg-blue-600 text-white font-bold text-sm rounded-xl shadow hover:bg-opacity-90"
              >
                Schedule Master Class
              </button>
            )}
          </div>
        ) : (
          <div>
            <div className="space-y-3">
              {filteredClasses.map(cls => (
                <ClassRow 
                  key={cls.id} 
                  cls={cls} 
                  copiedLink={copiedLink}
                  onCopyLink={handleCopyLink}
                  onSelectDetail={setSelectedClassDetail}
                  onEdit={canEditClasses ? handleEditClass : null}
                  canEdit={canEditClasses}
                />
              ))}
            </div>
          </div>
        )}
      </div>
      
      {/* Detail Modal with Class Conditions (Reschedule, Cancelled, Active) */}
      {selectedClassDetail && (
        <MasterClassDetailModal
          cls={selectedClassDetail}
          onClose={() => setSelectedClassDetail(null)}
          onEdit={canEditClasses ? (target) => handleEditClass(target) : null}
          onConditionUpdated={canEditClasses ? (updatedClass) => {
            setClasses((prev) => prev.map((c) => (c.id === updatedClass.id ? { ...c, ...updatedClass } : c)));
            setSelectedClassDetail(updatedClass);
            fetchClasses();
          } : null}
          canManageCondition={canEditClasses}
        />
      )}
    </StaffDashboardLayout>
  );
}
