import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import axios from "axios";
import { Icon } from "@iconify/react";
import logo from "../../assets/images/tutorial_logo.webp";
import { formatDayLabel } from "../../utils/bootcampUtils.js";

const CBT_CREDENTIALS_KEY = "bootcamp_cbt_credentials";
const CLASS_GUEST_KEY = "bootcamp_class_guest_v1";
const VISITOR_ID_KEY = "bootcamp_class_visitor_id";

function getOrCreateVisitorId() {
  try {
    const existing = localStorage.getItem(VISITOR_ID_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `bc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(VISITOR_ID_KEY, generated);
    return generated;
  } catch {
    return `bc-${Date.now()}`;
  }
}

export default function BootcampClassGate() {
  const { token } = useParams();
  const API_BASE_URL =
    process.env.REACT_APP_API_URL || "http://tutorialcenter-back.test" || "http://localhost:8000";

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [classMeta, setClassMeta] = useState(null);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [editingIdentity, setEditingIdentity] = useState(true);
  const [joining, setJoining] = useState(false);
  const [joinResult, setJoinResult] = useState(null);
  const [visitorId] = useState(() => getOrCreateVisitorId());

  // Mark page noindex so unlisted class link stays private
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    return () => {
      document.head.removeChild(meta);
    };
  }, []);

  // Pre-fill saved identity from previous class check-ins or CBT registration
  useEffect(() => {
    try {
      const savedGuest = JSON.parse(localStorage.getItem(CLASS_GUEST_KEY) || "null");
      const savedCbt = JSON.parse(localStorage.getItem(CBT_CREDENTIALS_KEY) || "null");
      const nameVal = savedGuest?.full_name || savedCbt?.full_name || "";
      const phoneVal = savedGuest?.phone || savedCbt?.phone || "";
      if (phoneVal) {
        setFullName(nameVal);
        setPhone(phoneVal);
        setEditingIdentity(false);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const fetchClassMeta = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await axios.get(`${API_BASE_URL}/api/public/bootcamp/class/${token}`, {
        headers: { Accept: "application/json" },
      });
      setClassMeta(res.data?.data || null);
    } catch (err) {
      setErrorMsg(
        err.response?.data?.message || "This Bootcamp class link is invalid or unavailable."
      );
      setClassMeta(null);
    } finally {
      setLoading(false);
    }
  }, [API_BASE_URL, token]);

  useEffect(() => {
    fetchClassMeta();
  }, [fetchClassMeta]);

  const handleJoinClass = async (e) => {
    e.preventDefault();
    const cleanedPhone = phone.trim();
    const cleanedName = fullName.trim();

    if (!cleanedName || cleanedPhone.length < 7) {
      setErrorMsg("Please enter your full name and WhatsApp phone number so we can log your attendance accurately.");
      setEditingIdentity(true);
      return;
    }

    setJoining(true);
    setErrorMsg("");
    try {
      const res = await axios.post(
        `${API_BASE_URL}/api/public/bootcamp/class/${token}/join`,
        {
          full_name: cleanedName,
          phone: cleanedPhone,
          visitor_id: visitorId,
        },
        { headers: { Accept: "application/json" } }
      );

      try {
        localStorage.setItem(
          CLASS_GUEST_KEY,
          JSON.stringify({ full_name: cleanedName, phone: cleanedPhone })
        );
      } catch {
        // Ignore storage errors
      }

      const data = res.data?.data;
      setJoinResult({
        message: res.data?.message || "Attendance recorded! Opening live class...",
        join_url: data?.join_url || "",
        is_rejoin: Boolean(data?.is_rejoin),
        click_count: data?.click_count || 1,
        rejoin_count: data?.rejoin_count || 0,
      });
      if (data?.join_stats) {
        setClassMeta((prev) => (prev ? { ...prev, join_stats: data.join_stats } : prev));
      }
      setEditingIdentity(false);

      if (data?.join_url && typeof window !== "undefined" && !/jsdom/i.test(navigator.userAgent || "")) {
        window.open(data.join_url, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      setErrorMsg(
        err.response?.data?.message || "Could not record class entry right now. Please try again."
      );
    } finally {
      setJoining(false);
    }
  };

  const uniqueJoined = classMeta?.join_stats?.unique_students ?? 0;
  const rejoinsCount = classMeta?.join_stats?.rejoins ?? 0;

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#09314F] via-[#0F2843] to-[#081523] text-gray-900 flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-lg bg-white dark:bg-gray-900 rounded-3xl shadow-2xl border border-white/20 dark:border-gray-800 overflow-hidden">
        {/* Top Brand Bar */}
        <div className="bg-[#09314F] px-6 py-5 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img src={logo} alt="Tutorial Center" className="w-9 h-9 rounded-xl object-contain bg-white p-1 shrink-0" />
            <div className="min-w-0">
              <span className="text-[10px] font-black uppercase tracking-widest text-[#BB9E7F] block">
                Bootcamp Live Classroom
              </span>
              <h1 className="text-base font-black truncate">Student Class Gate</h1>
            </div>
          </div>

          {classMeta?.exam_tag && (
            <span className="px-2.5 py-1 rounded-full bg-white/15 text-[10px] font-black uppercase tracking-wider shrink-0">
              {classMeta.exam_tag}
            </span>
          )}
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {loading ? (
            <div className="py-12 text-center space-y-3">
              <Icon icon="lucide:loader-2" className="w-8 h-8 text-[#09314F] dark:text-[#BB9E7F] animate-spin mx-auto" />
              <p className="text-xs font-bold text-gray-500 dark:text-gray-400">Loading class schedule...</p>
            </div>
          ) : !classMeta ? (
            <div className="py-8 text-center space-y-3">
              <Icon icon="lucide:link-2-off" className="w-10 h-10 text-rose-500 mx-auto" />
              <h2 className="text-base font-black text-gray-900 dark:text-white">Class Link Unavailable</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">{errorMsg}</p>
            </div>
          ) : (
            <>
              {/* Student Schedule Style Class Summary Card */}
              <div className="bg-slate-50 dark:bg-gray-800/70 rounded-2xl border border-gray-200 dark:border-gray-700 p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block">
                      {formatDayLabel(classMeta.day_of_week)}
                    </span>
                    <h2 className="text-lg font-black text-[#09314F] dark:text-white leading-snug">
                      {classMeta.subject_label}
                    </h2>
                    <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 mt-0.5">
                      {classMeta.class_title}
                    </p>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase shrink-0 ${
                      classMeta.has_join_link
                        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                    }`}
                  >
                    {classMeta.has_join_link ? "Live Link Ready" : "Pending Link"}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-xs">
                  <div className="flex items-center gap-2 bg-white dark:bg-gray-900 px-3 py-2 rounded-xl border border-gray-100 dark:border-gray-700">
                    <Icon icon="lucide:user-check" className="w-4 h-4 text-[#09314F] dark:text-[#BB9E7F] shrink-0" />
                    <div className="min-w-0">
                      <span className="text-[10px] text-gray-400 block leading-none">Tutor</span>
                      <span className="font-extrabold text-gray-800 dark:text-gray-100 truncate block">
                        {classMeta.tutor_name}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 bg-white dark:bg-gray-900 px-3 py-2 rounded-xl border border-gray-100 dark:border-gray-700">
                    <Icon icon="lucide:clock" className="w-4 h-4 text-emerald-500 shrink-0" />
                    <div className="min-w-0">
                      <span className="text-[10px] text-gray-400 block leading-none">Schedule</span>
                      <span className="font-extrabold text-gray-800 dark:text-gray-100 truncate block">
                        {classMeta.schedule_text}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Live Today Attendance Counter */}
                <div className="flex items-center justify-between pt-2 border-t border-gray-200 dark:border-gray-700 text-[11px] font-bold text-gray-600 dark:text-gray-300">
                  <span className="flex items-center gap-1.5">
                    <Icon icon="lucide:users" className="w-3.5 h-3.5 text-[#09314F] dark:text-[#BB9E7F]" />
                    {uniqueJoined} {uniqueJoined === 1 ? "student" : "students"} joined today
                  </span>
                  {rejoinsCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[10px] font-black">
                      +{rejoinsCount} {rejoinsCount === 1 ? "rejoin" : "rejoins"}
                    </span>
                  )}
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
                  <Icon icon="lucide:alert-circle" className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {joinResult && (
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-3">
                  <div className="flex items-start gap-2.5 text-emerald-800 dark:text-emerald-200 text-xs font-bold">
                    <Icon icon="lucide:check-circle-2" className="w-5 h-5 text-emerald-600 shrink-0" />
                    <div>
                      <p>{joinResult.message}</p>
                      <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 mt-0.5">
                        {joinResult.is_rejoin
                          ? `Logged as Rejoin #${joinResult.rejoin_count} (same student today).`
                          : "First check-in logged for today's class."}
                      </p>
                    </div>
                  </div>
                  {joinResult.join_url && (
                    <a
                      href={joinResult.join_url}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm"
                    >
                      <Icon icon="lucide:video" className="w-4 h-4" />
                      Open Zoom / Google Meet Room
                    </a>
                  )}
                </div>
              )}

              {/* Check-in Form */}
              <form onSubmit={handleJoinClass} className="space-y-4">
                {!editingIdentity && phone ? (
                  <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900">
                    <div className="min-w-0">
                      <span className="text-[10px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-400 block">
                        Joining As
                      </span>
                      <p className="text-sm font-black text-[#09314F] dark:text-white truncate">
                        {fullName || "Bootcamp Student"} ({phone})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingIdentity(true)}
                      className="text-xs font-black text-[#09314F] dark:text-[#BB9E7F] underline shrink-0"
                    >
                      Change
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <label
                        htmlFor="bootcamp-class-name"
                        className="block text-[10px] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1"
                      >
                        Full Name
                      </label>
                      <input
                        id="bootcamp-class-name"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Chidinma Okafor"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm font-bold text-gray-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="bootcamp-class-phone"
                        className="block text-[10px] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1"
                      >
                        WhatsApp Phone Number
                      </label>
                      <input
                        id="bootcamp-class-phone"
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="e.g. 08031234567"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm font-bold text-gray-900 dark:text-white"
                      />
                      <p className="text-[11px] text-gray-400 mt-1">
                        Used to recognize you cleanly if your network drops and you rejoin class.
                      </p>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={joining || !classMeta.has_join_link}
                  className="w-full py-3.5 px-5 rounded-2xl bg-[#09314F] hover:bg-[#124b78] dark:bg-[#195382] dark:hover:bg-[#21669e] text-white text-sm font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg disabled:opacity-50"
                >
                  <Icon icon={joining ? "lucide:loader-2" : "lucide:video"} className={`w-4 h-4 ${joining ? "animate-spin" : ""}`} />
                  {joining ? "Connecting..." : joinResult ? "Rejoin Live Class" : "Join Live Class Now"}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
