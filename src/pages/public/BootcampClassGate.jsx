import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import axios from "axios";
import { Icon } from "@iconify/react";
import logo from "../../assets/images/tutorial_logo.webp";
import { formatDayLabel } from "../../utils/bootcampUtils.js";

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

  const handleJoinClass = async () => {
    setJoining(true);
    setErrorMsg("");
    try {
      const res = await axios.post(
        `${API_BASE_URL}/api/public/bootcamp/class/${token}/join`,
        {
          visitor_id: visitorId,
        },
        { headers: { Accept: "application/json" } }
      );

      const data = res.data?.data;
      setJoinResult({
        message: res.data?.message || "Connecting you to live class...",
        join_url: data?.join_url || "",
        is_rejoin: Boolean(data?.is_rejoin),
        click_count: data?.click_count || 1,
        rejoin_count: data?.rejoin_count || 0,
      });
      if (data?.join_stats) {
        setClassMeta((prev) => (prev ? { ...prev, join_stats: data.join_stats } : prev));
      }

      if (data?.join_url && typeof window !== "undefined" && !/jsdom/i.test(navigator.userAgent || "")) {
        window.open(data.join_url, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      setErrorMsg(
        err.response?.data?.message || "Could not open the live class right now. Please try again."
      );
    } finally {
      setJoining(false);
    }
  };

  const uniqueJoined = classMeta?.join_stats?.unique_students ?? 0;
  const rejoinsCount = classMeta?.join_stats?.rejoins ?? 0;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-darkMode text-gray-900 dark:text-gray-100 flex flex-col font-sans transition-colors">
      {/* Sticky Brand Header matching Tutorial Center Portal & Bootcamp CBT */}
      <header className="w-full bg-white/95 dark:bg-[#09314F]/95 backdrop-blur-md border-b border-gray-200/80 dark:border-white/10 px-4 sm:px-8 py-3.5 flex items-center justify-between sticky top-0 z-30 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={logo}
            alt="Tutorial Center"
            className="h-9 w-auto object-contain shrink-0 rounded-xl bg-white p-0.5"
          />
          <div className="border-l border-gray-200 dark:border-white/20 pl-3 min-w-0">
            <span className="text-[10px] font-black uppercase tracking-widest text-[#09314F] dark:text-[#BB9E7F] block">
              Bootcamp Live Classroom
            </span>
            <h1 className="text-xs sm:text-sm font-black text-gray-900 dark:text-white truncate">
              Student Class Gate
            </h1>
          </div>
        </div>

        {classMeta?.exam_tag && (
          <span className="px-3 py-1 rounded-full bg-[#09314F]/8 dark:bg-[#BB9E7F]/20 border border-[#09314F]/15 dark:border-[#BB9E7F]/30 text-[#09314F] dark:text-[#BB9E7F] text-[10px] font-black uppercase tracking-wider shrink-0">
            {classMeta.exam_tag}
          </span>
        )}
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-lg bg-white dark:bg-[#09314F] rounded-[28px] shadow-xl border border-gray-200/80 dark:border-white/10 overflow-hidden">
          <div className="p-6 sm:p-7 space-y-5">
            {loading ? (
              <div className="py-12 text-center space-y-3">
                <Icon icon="lucide:loader-2" className="w-8 h-8 text-[#09314F] dark:text-[#BB9E7F] animate-spin mx-auto" />
                <p className="text-xs font-bold text-gray-500 dark:text-gray-300">Loading class schedule...</p>
              </div>
            ) : !classMeta ? (
              <div className="py-8 text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-500/20 text-rose-500 flex items-center justify-center mx-auto">
                  <Icon icon="lucide:link-2-off" className="w-7 h-7" />
                </div>
                <h2 className="text-base font-black text-[#09314F] dark:text-white">Class Link Unavailable</h2>
                <p className="text-xs text-gray-500 dark:text-gray-300">{errorMsg}</p>
              </div>
            ) : (
              <>
                {/* Student Schedule Style Class Summary Card */}
                <div className="bg-slate-50 dark:bg-white/5 rounded-2xl border border-gray-200/80 dark:border-white/10 p-4 sm:p-5 space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block">
                        {formatDayLabel(classMeta.day_of_week)}
                      </span>
                      <h2 className="text-lg sm:text-xl font-black text-[#09314F] dark:text-white leading-snug mt-0.5">
                        {classMeta.subject_label}
                      </h2>
                      <p className="text-xs font-semibold text-gray-500 dark:text-gray-300 mt-0.5">
                        {classMeta.class_title}
                      </p>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase shrink-0 ${
                        classMeta.has_join_link
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                          : "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"
                      }`}
                    >
                      {classMeta.has_join_link ? "Live Link Ready" : "Pending Link"}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-xs">
                    <div className="flex items-center gap-2.5 bg-white dark:bg-[#0B1622]/60 px-3.5 py-2.5 rounded-xl border border-gray-200/70 dark:border-white/10">
                      <Icon icon="lucide:user-check" className="w-4 h-4 text-[#09314F] dark:text-[#BB9E7F] shrink-0" />
                      <div className="min-w-0">
                        <span className="text-[10px] text-gray-400 block leading-none">Tutor</span>
                        <span className="font-extrabold text-gray-800 dark:text-gray-100 truncate block mt-0.5">
                          {classMeta.tutor_name}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 bg-white dark:bg-[#0B1622]/60 px-3.5 py-2.5 rounded-xl border border-gray-200/70 dark:border-white/10">
                      <Icon icon="lucide:clock" className="w-4 h-4 text-emerald-500 shrink-0" />
                      <div className="min-w-0">
                        <span className="text-[10px] text-gray-400 block leading-none">Schedule</span>
                        <span className="font-extrabold text-gray-800 dark:text-gray-100 truncate block mt-0.5">
                          {classMeta.schedule_text}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Live Today Attendance Counter */}
                  <div className="flex items-center justify-between pt-2.5 border-t border-gray-200/80 dark:border-white/10 text-[11px] font-bold text-gray-600 dark:text-gray-300">
                    <span className="flex items-center gap-1.5">
                      <Icon icon="lucide:users" className="w-3.5 h-3.5 text-[#09314F] dark:text-[#BB9E7F]" />
                      {uniqueJoined} {uniqueJoined === 1 ? "student" : "students"} joined today
                    </span>
                    {rejoinsCount > 0 && (
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 text-[10px] font-black">
                        +{rejoinsCount} {rejoinsCount === 1 ? "rejoin" : "rejoins"}
                      </span>
                    )}
                  </div>
                </div>

                {errorMsg && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-500/20 border border-rose-200 dark:border-rose-400/40 text-rose-700 dark:text-rose-200 text-xs font-bold flex items-center gap-2">
                    <Icon icon="lucide:alert-circle" className="w-4 h-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {joinResult && (
                  <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-400/40 space-y-3">
                    <div className="flex items-start gap-2.5 text-emerald-800 dark:text-emerald-200 text-xs font-bold">
                      <Icon icon="lucide:check-circle-2" className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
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
                        className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition"
                      >
                        <Icon icon="lucide:video" className="w-4 h-4" />
                        Open Zoom / Google Meet Room
                      </a>
                    )}
                  </div>
                )}

                {/* Zero-Input Join Action */}
                <button
                  type="button"
                  onClick={handleJoinClass}
                  disabled={joining || !classMeta.has_join_link}
                  className="w-full py-3.5 px-5 rounded-2xl bg-[#09314F] hover:bg-[#124b78] text-white dark:bg-gradient-to-r dark:from-[#BB9E7F] dark:to-[#e0c09e] dark:text-[#09314F] text-sm font-black uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg disabled:opacity-50 transition"
                >
                  <Icon icon={joining ? "lucide:loader-2" : "lucide:video"} className={`w-4 h-4 ${joining ? "animate-spin" : ""}`} />
                  {joining ? "Connecting..." : joinResult ? "Rejoin Live Class" : "Join Live Class Now"}
                </button>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
