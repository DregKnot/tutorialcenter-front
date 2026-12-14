import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import axios from "axios";
import { useStaffAuth } from "../../../context/StaffAuthContext";
import StaffDashboardLayout from "../../../components/private/staffs/DashboardLayout.jsx";
import {
  CurrencyDollarIcon,
  CreditCardIcon,
  ArrowPathIcon,
  ArrowDownTrayIcon,
  MagnifyingGlassIcon,
  CheckCircleIcon,
  ClockIcon,
  XCircleIcon,
  ShieldCheckIcon,
  ExclamationTriangleIcon,
  DocumentDuplicateIcon,
  EyeIcon,
  // FunnelIcon,
  // SparklesIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  XMarkIcon,
  EllipsisHorizontalIcon,
  CheckIcon,
  // BuildingLibraryIcon,
  // CalendarDaysIcon,
  // AcademicCapIcon,
  // UserCircleIcon,
  ArrowTrendingUpIcon,
} from "@heroicons/react/24/outline";

const BANK_REVIEW_STATES = [
  ["awaiting_confirmation", "Awaiting confirmation"], ["initiated", "Initiated"],
  ["approved", "Approved"], ["rejected", "Rejected"], ["cancelled", "Cancelled / refunded"],
];

function bankReviewState(payment) {
  if (payment.status === "successful") return "Approved";
  if (payment.status === "failed") return "Rejected";
  if (payment.status === "cancelled") return "Cancelled";
  if (payment.status === "refunded") return "Refunded";
  return payment.meta?.bank_transfer?.claimed_paid_at ? "Awaiting confirmation" : "Initiated";
}

function canReviewBankPayment(payment) {
  return payment?.payment_method === "bank_transfer" && payment.gateway === "bank" &&
    ["pending", "failed"].includes(payment.status);
}

// Only approved manual bank transfers can have their student receipt re-queued.
function canResendReceipt(payment) {
  return payment?.payment_method === "bank_transfer" && payment.gateway === "bank" &&
    payment.status === "successful";
}

// Check if a payment record is a free grant, fee waiver, complimentary access, or scholarship
export function isFreeGrant(payment) {
  if (!payment) return false;
  if (payment.payment_method === "free_grant" || payment.gateway === "free_grant" || payment.gateway === "admin_grant") return true;
  // STRICT FINANCIAL TRUTH: Any transaction with a positive monetary amount (> 0)
  // is an official paid transaction (revenue) regardless of gateway tag or recovery notes!
  if (Number(payment.amount) > 0) return false;
  if (Number(payment.amount) <= 0) return true;
  if (payment.gateway === "complimentary") return true;
  if (payment.meta?.type === "complimentary") return true;
  if (payment.meta?.is_waived === true || payment.meta?.bank_transfer?.is_waived === true) return true;
  if (payment.meta?.bank_transfer?.review?.is_waived === true) return true;
  if (Boolean(payment.meta?.waiver_type || payment.meta?.bank_transfer?.review?.waiver_type)) return true;
  if (typeof payment.gateway_reference === "string" && payment.gateway_reference.startsWith("FREE-")) return true;
  return false;
}

export function getFreeGrantLabel(payment) {
  if (Number(payment?.amount) > 0) return "PAID";
  const ref = typeof payment?.gateway_reference === "string" ? payment.gateway_reference : "";
  if (ref.startsWith("FREE-GRANT-")) return "SCHOLARSHIP";
  if (ref.startsWith("FREE-")) return "FREE GRANT";
  const waiverType =
    payment?.meta?.waiver_type ||
    payment?.meta?.bank_transfer?.review?.waiver_type ||
    payment?.meta?.type;
  if (waiverType === "scholarship") return "SCHOLARSHIP";
  if (waiverType === "test_account") return "TEST ACCOUNT";
  if (waiverType === "admin_waiver") return "FEE WAIVER";
  if (waiverType === "complimentary") return "FREE GRANT";
  return "FREE GRANT";
}

function billingCycleMonths(cycle) {
  if (cycle === "quarterly") return 3;
  if (cycle === "semi_annual") return 6;
  if (cycle === "annual") return 12;
  return 1;
}

function addMonthsCalendar(dateInput, months) {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return null;
  d.setMonth(d.getMonth() + months);
  return d;
}

export function classifyPaymentType(payment, allPayments = []) {
  if (!payment || !payment.enrollment || !payment.student) return "New Payment";

  const studentId = payment.student.id;
  const courseId = payment.enrollment.course_id;
  const status = String(payment.status || "").toLowerCase();

  const relatedPayments = (Array.isArray(allPayments) ? allPayments : [])
    .filter(
      (p) =>
        p.student?.id === studentId &&
        p.enrollment?.course_id === courseId &&
        String(p.status || "").toLowerCase() === "successful"
    )
    .sort((a, b) => {
      const diff =
        new Date(a.paid_at || a.created_at).getTime() -
        new Date(b.paid_at || b.created_at).getTime();
      return diff !== 0 ? diff : Number(a.id || 0) - Number(b.id || 0);
    });

  if (status !== "successful") {
    if (!relatedPayments.length) return "New Payment";
    const priorEndDateRaw =
      payment.meta?.previous_end_date ||
      payment.meta?.bank_transfer?.previous_end_date ||
      payment.enrollment?.end_date;
    const attemptAt = new Date(payment.paid_at || payment.created_at);
    return priorEndDateRaw && attemptAt <= new Date(priorEndDateRaw)
      ? "Renewal - Upfront"
      : "Renewal - Due";
  }

  const currentIndex = relatedPayments.findIndex((p) => p.id === payment.id);
  if (currentIndex <= 0) return "New Payment";

  const currentPaidAt = new Date(payment.paid_at || payment.created_at);
  const snapshotPrevEndDate =
    payment.meta?.previous_end_date || payment.meta?.bank_transfer?.previous_end_date;

  if (snapshotPrevEndDate) {
    return currentPaidAt <= new Date(snapshotPrevEndDate)
      ? "Renewal - Upfront"
      : "Renewal - Due";
  }

  let coveredUntil = null;
  for (let i = 0; i < currentIndex; i += 1) {
    const prev = relatedPayments[i];
    const paidDate = new Date(prev.paid_at || prev.created_at);
    const baseDate = coveredUntil && paidDate <= coveredUntil ? coveredUntil : paidDate;
    coveredUntil = addMonthsCalendar(baseDate, billingCycleMonths(prev.billing_cycle));
  }

  if (coveredUntil && currentPaidAt <= coveredUntil) {
    return "Renewal - Upfront";
  }
  return "Renewal - Due";
}

// Return the view from a hook so the responsive layout's two copies share one
// queue and one submission lock, rather than mounting two independent reviewers.
function useBankTransferReview({ enabled, token, canReview, onReviewed }) {
  const apiBase = process.env.REACT_APP_API_URL || "http://tutorialcenter-back.test";
  const [query, setQuery] = useState({ search: "", state: "awaiting_confirmation", page: 1 });
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ current: 1, last: 1, total: 0 });
  const [queueLoading, setQueueLoading] = useState(true);
  const [queueError, setQueueError] = useState("");
  const [notice, setNotice] = useState(null);
  const [revision, setRevision] = useState(0);
  const [reviewPayment, setReviewPayment] = useState(null);
  const [action, setAction] = useState("approve");
  const [form, setForm] = useState({ confirmed_amount: "", bank_reference: "", reason: "", paid_at: "" });
  const [saving, setSaving] = useState(false);
  const [resending, setResending] = useState(false);
  const submitLock = useRef(false);
  const resendLock = useRef(false);
  useEffect(() => {
    if (reviewPayment && !queueLoading) {
      const visiblePanel = Array.from(document.querySelectorAll("[data-bank-review-panel]"))
        .find(panel => panel.getClientRects().length > 0);
      visiblePanel?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [reviewPayment, queueLoading]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    if (!enabled) return;
    setQueueLoading(true);
    setQueueError("");
    const load = async () => {
      try {
        if (!token) throw new Error("Please sign in with your staff account.");
        const response = await axios.get(`${apiBase}/api/admin/payments/bank-transfers`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
          params: { page: query.page, ...(query.state ? { state: query.state } : {}), ...(query.search ? { search: query.search } : {}) },
          signal: controller.signal, timeout: 20000,
        });
        const page = response.data?.payments;
        if (response.status !== 200 || !Array.isArray(page?.data)) {
          throw new Error("The server did not return a valid bank-transfer queue.");
        }
        if (!active) return;
        const last = Math.max(1, Number(page.last_page) || Math.ceil(Number(page.total || 0) / Number(page.per_page || 20)));
        if (query.page > last) {
          setQuery(current => ({ ...current, page: last }));
          return;
        }
        setRows(page.data);
        setPagination({ current: Number(page.current_page) || query.page, last, total: Number(page.total) || 0 });
        setReviewPayment(current => current ? page.data.find(row => row.id === current.id) || null : null);
      } catch (err) {
        if (!active) return;
        setRows([]);
        setReviewPayment(null);
        setQueueError(err.response?.data?.message || err.message || "Unable to load bank transfers.");
      } finally {
        if (active) setQueueLoading(false);
      }
    };
    load();
    return () => { active = false; controller.abort(); };
  }, [enabled, apiBase, token, query, revision]);

  const openReview = (payment) => {
    if (saving) return;
    setReviewPayment(payment);
    setAction("approve");
    setForm({
      confirmed_amount: "",
      bank_reference: "",
      reason: "",
      paid_at: "",
      is_waived: false,
      waiver_type: "test_account",
      waiver_reason: "",
      purge_unverified_account: false,
    });
    setNotice(null);
  };

  const submitReview = async (event) => {
    event.preventDefault();
    if (submitLock.current || queueLoading) return;
    if (!canReview || !token) {
      setNotice({ type: "error", text: "Only an admin can approve or reject bank transfers." });
      return;
    }
    if (!canReviewBankPayment(reviewPayment)) {
      setNotice({ type: "error", text: "This transfer is already settled or cannot be reviewed. Refresh the queue." });
      return;
    }
    const payload = {};
    if (action === "approve") {
      if (form.is_waived) {
        payload.confirmed_amount = 0;
        payload.is_waived = true;
        payload.waiver_type = form.waiver_type || "test_account";
        payload.waiver_reason = (form.waiver_reason || form.reason || "Fee waiver granted").trim();
        if (form.reason?.trim()) payload.reason = form.reason.trim();
      } else {
        const amount = Number(form.confirmed_amount);
        const expected = Number(reviewPayment.amount);
        if (!/^\d+(\.\d{1,2})?$/.test(form.confirmed_amount.trim()) ||
            !Number.isFinite(amount) || amount <= 0 || !Number.isFinite(expected) ||
            !Number.isSafeInteger(Math.round(amount * 100)) ||
            Math.abs(Math.round(amount * 100) - Math.round(expected * 100)) > 1) {
          setNotice({ type: "error", text: "Enter the amount confirmed in the bank account. It must match the payment amount (within ₦0.01), or check 'Grant Fee Waiver (Free / Test Account)'." });
          return;
        }
        payload.confirmed_amount = amount;
      }
      if (form.bank_reference?.trim()) payload.bank_reference = form.bank_reference.trim();
      if (form.reason?.trim()) payload.reason = form.reason.trim();
      if (form.paid_at) {
        const paidAt = new Date(form.paid_at);
        if (Number.isNaN(paidAt.getTime())) {
          setNotice({ type: "error", text: "Enter a valid payment date." });
          return;
        }
        payload.paid_at = paidAt.toISOString();
      }
    } else {
      if (form.reason.trim().length < 5) {
        setNotice({ type: "error", text: "Enter a rejection reason of at least 5 characters. The student will see it." });
        return;
      }
      payload.reason = form.reason.trim();
      if (form.purge_unverified_account) {
        payload.purge_unverified_account = true;
      }
    }
    submitLock.current = true;
    setSaving(true);
    setNotice(null);
    try {
      const response = await axios.post(`${apiBase}/api/admin/payments/${reviewPayment.id}/bank-transfer/${action}`, payload, {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
        timeout: 30000,
      });
      if (response.status !== 200 || Number(response.data?.payment?.id) !== Number(reviewPayment.id) ||
          response.data.payment.status !== (action === "approve" ? "successful" : "failed")) {
        throw new Error("The server did not confirm the review outcome. Refresh and check this reference before retrying.");
      }
      setNotice({ type: "success", text: action === "approve"
        ? "Payment approved and enrollment activated."
        : "Payment rejected. The student can read the reason and submit a new claim." });
      setReviewPayment(null);
      setRevision(value => value + 1);
      onReviewed?.();
    } catch (err) {
      const validation = Object.values(err.response?.data?.errors || {}).flat().join(" ");
      setNotice({ type: "error", text: validation || err.response?.data?.message || err.message || "Unable to save the review." });
      // Reconcile a stale row or a request whose response was lost; do not auto-resubmit.
      setRevision(value => value + 1);
    } finally {
      submitLock.current = false;
      setSaving(false);
    }
  };

  const resendReceipt = async (payment) => {
    if (resendLock.current) return;
    if (!canReview || !token) {
      setNotice({ type: "error", text: "Only an admin can resend receipts." });
      return;
    }
    if (!canResendReceipt(payment)) {
      setNotice({ type: "error", text: "Only approved bank transfers have a receipt to resend." });
      return;
    }
    resendLock.current = true;
    setResending(true);
    setNotice(null);
    try {
      const response = await axios.post(`${apiBase}/api/admin/payments/${payment.id}/bank-transfer/resend-receipt`, {}, {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json" },
        timeout: 30000,
      });
      if (response.status !== 200) {
        throw new Error("The server did not confirm the receipt was queued.");
      }
      setNotice({ type: "success", text: response.data?.message || "Receipt email queued." });
    } catch (err) {
      const validation = Object.values(err.response?.data?.errors || {}).flat().join(" ");
      setNotice({ type: "error", text: validation || err.response?.data?.message || err.message || "Unable to queue the receipt email." });
    } finally {
      resendLock.current = false;
      setResending(false);
    }
  };

  const claim = reviewPayment?.meta?.bank_transfer || {};
  return (
    <section aria-label="Bank transfer reviews" className="rounded-3xl border border-gray-200 bg-white p-5 sm:p-7 shadow-sm dark:border-gray-700 dark:bg-gray-800 dark:text-white">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-[#09314F] dark:text-white">Bank Transfer Reviews</h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-300">Find a student's transfer using the reference shared on WhatsApp.</p>
          {!canReview && <p className="mt-2 text-sm text-gray-500 dark:text-gray-300">Read-only access. An admin must approve or reject payments.</p>}
        </div>
        <button type="button" disabled={saving || queueLoading} onClick={() => setRevision(value => value + 1)}
          className="rounded-xl border px-4 py-2 text-sm font-bold disabled:opacity-50">Refresh transfers</button>
      </div>

      <form onSubmit={event => {
        event.preventDefault();
        if (saving) return;
        setReviewPayment(null);
        setQuery(current => ({ ...current, search: search.trim(), state: search.trim() ? "" : current.state, page: 1 }));
      }} className="mt-5 flex flex-wrap items-end gap-3">
        <label className="min-w-[200px] flex-1 text-sm font-semibold">Reference, name, email or phone
          <input value={search} onChange={event => setSearch(event.target.value)} placeholder="TC-7K2M9Q"
            disabled={saving} className="mt-1 w-full rounded-xl border border-gray-300 bg-transparent px-3 py-2 dark:border-gray-600" />
        </label>
        <button type="submit" disabled={saving} className="rounded-xl bg-[#09314F] px-4 py-2 font-bold text-white disabled:opacity-50">Search transfers</button>
        <label className="text-sm font-semibold">Transfer state
          <select value={query.state} disabled={saving} onChange={event => {
            setReviewPayment(null);
            setQuery(current => ({ ...current, state: event.target.value, page: 1 }));
          }} className="mt-1 block rounded-xl border bg-white px-3 py-2 dark:border-gray-600 dark:bg-gray-800">
            <option value="">All states</option>
            {BANK_REVIEW_STATES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </form>
      {notice && <p role={notice.type === "error" ? "alert" : "status"} className={`mt-4 rounded-xl p-3 text-sm ${notice.type === "error" ? "bg-red-50 text-red-800" : "bg-green-50 text-green-800"}`}>{notice.text}</p>}
      {queueError && <p role="alert" className="mt-4 text-sm text-red-600">{queueError}</p>}
      {queueLoading ? <p role="status" className="py-6 text-sm">Loading bank transfers...</p> : !queueError && (
        <>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Bank transfers for manual payment review</caption>
              <thead><tr className="border-b text-gray-500 dark:text-gray-300">
                {["Reference", "Student / Course", "Amount", "State", "Details"].map(title => <th key={title} scope="col" className="px-3 py-3">{title}</th>)}
              </tr></thead>
              <tbody>{rows.map(payment => {
                const isGuardianSponsored = Boolean(
                  payment.meta?.bank_transfer?.is_guardian_sponsored ||
                  payment.meta?.bank_transfer?.payer_type === "guardian" ||
                  payment.meta?.paystack?.metadata?.guardian_id ||
                  (payment.gateway_reference && payment.gateway_reference.startsWith("TCG-"))
                );

                const studentName = [payment.student?.firstname, payment.student?.surname].filter(Boolean).join(" ") || "Unknown student";
                const studentContact = payment.student?.email || payment.student?.tel || "No contact provided";

                const guardian = isGuardianSponsored
                  ? (payment.guardian || payment.student?.guardian || null)
                  : (payment.student?.guardian || null);

                const guardianName = payment.meta?.bank_transfer?.guardian_name || (guardian ? (guardian.name || [guardian.firstname, guardian.surname].filter(Boolean).join(" ")) : null);
                const guardianTel = payment.meta?.bank_transfer?.guardian_tel || guardian?.tel;
                const guardianEmail = payment.meta?.bank_transfer?.guardian_email || guardian?.email;
                const guardianContact = guardianTel || guardianEmail;
                const guardianRel = payment.meta?.bank_transfer?.guardian_relationship || guardian?.relationship;

                return (
                  <tr key={payment.id} className="border-b border-gray-100 dark:border-gray-700">
                    <td className="px-3 py-3 font-mono font-bold text-xs">{payment.gateway_reference}</td>
                    <td className="px-3 py-3">
                      {isGuardianSponsored ? (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 text-amber-900 dark:text-amber-200 text-[11px] font-black shadow-sm mb-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                          <span>Guardian Sponsor: {guardianName} {guardianContact ? `(${guardianContact})` : ""}</span>
                          {guardianRel && <span className="opacity-70 capitalize">• {guardianRel}</span>}
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 text-[11px] font-black shadow-sm mb-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                          <span>Direct Student Payment</span>
                        </div>
                      )}
                      <p className="font-semibold text-gray-900 dark:text-white">
                        <span className="text-[10px] uppercase font-bold text-gray-400 mr-1">
                          {isGuardianSponsored ? "Ward:" : "Student:"}
                        </span>
                        {studentName}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">{studentContact}</p>
                      <p className="text-xs font-semibold text-[#09314F] dark:text-[#C5A97A] mt-0.5">
                        Training Course: {payment.enrollment?.course?.title || "Course unavailable"} {payment.billing_cycle ? `(${payment.billing_cycle})` : ""}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3">₦{Number(payment.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                    <td className="px-3 py-3">{bankReviewState(payment)}</td>
                    <td className="px-3 py-3"><button type="button" disabled={saving} onClick={() => openReview(payment)}
                      aria-label={`View transfer ${payment.gateway_reference}`} className="font-bold text-blue-700 dark:text-blue-300 disabled:opacity-50">
                      {canReview && canReviewBankPayment(payment) ? "Review" : "View details"}
                    </button></td>
                  </tr>
                );
              })}</tbody>
            </table>
            {!rows.length && <p className="py-6 text-center text-gray-500">No bank transfers match these filters.</p>}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
            <p>{pagination.total} transfers · Page {pagination.current} of {pagination.last}</p>
            <div className="flex gap-2">
              <button type="button" disabled={saving || query.page <= 1} onClick={() => { setReviewPayment(null); setQuery(current => ({ ...current, page: current.page - 1 })); }}
                className="rounded-lg border px-3 py-2 disabled:opacity-40">Previous transfers</button>
              <button type="button" disabled={saving || query.page >= pagination.last} onClick={() => { setReviewPayment(null); setQuery(current => ({ ...current, page: current.page + 1 })); }}
                className="rounded-lg border px-3 py-2 disabled:opacity-40">Next transfers</button>
            </div>
          </div>
        </>
      )}

      {reviewPayment && !queueLoading && (
        <div data-bank-review-panel className="mt-6 scroll-mt-20 rounded-2xl border border-blue-200 bg-blue-50/30 p-5 dark:border-blue-900">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-bold">Transfer {reviewPayment.gateway_reference}</h3>
            <button type="button" disabled={saving} onClick={() => setReviewPayment(null)} className="text-sm underline">Close review</button>
          </div>

          {(() => {
            const isGuardianSponsored = Boolean(
              reviewPayment.meta?.bank_transfer?.is_guardian_sponsored ||
              reviewPayment.meta?.bank_transfer?.payer_type === "guardian" ||
              reviewPayment.meta?.paystack?.metadata?.guardian_id ||
              (reviewPayment.gateway_reference && reviewPayment.gateway_reference.startsWith("TCG-"))
            );

            const studentName = [reviewPayment.student?.firstname, reviewPayment.student?.surname].filter(Boolean).join(" ") || "Student";
            const studentContact = reviewPayment.student?.email || reviewPayment.student?.tel || "No contact provided";

            const guardian = reviewPayment.guardian || reviewPayment.student?.guardian || null;
            const gName = (isGuardianSponsored ? claim.guardian_name : null) || (guardian ? (guardian.name || [guardian.firstname, guardian.surname].filter(Boolean).join(" ")) : null);
            const gContact = (isGuardianSponsored ? (claim.guardian_tel || claim.guardian_email) : null) || guardian?.tel || guardian?.email;
            const gRel = (isGuardianSponsored ? claim.guardian_relationship : null) || guardian?.relationship;

            return (
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                {isGuardianSponsored ? (
                  <div className="sm:col-span-2 p-3.5 rounded-2xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/60 shadow-sm space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-amber-200 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200">
                        Guardian Sponsor Highlight
                      </span>
                      <strong className="text-amber-950 dark:text-amber-100 text-xs font-black">{gName}</strong>
                    </div>
                    <p className="text-xs text-amber-900 dark:text-amber-200">
                      Contact: <strong>{gContact || "—"}</strong> {gRel ? `• Relationship: ${gRel}` : ""}
                    </p>
                    <p className="text-[11px] text-amber-800/80 dark:text-amber-300">
                      Paying for Ward: <strong>{studentName}</strong> ({studentContact})
                    </p>
                  </div>
                ) : (
                  <div className="sm:col-span-2 p-3.5 rounded-2xl bg-blue-50/90 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 shadow-sm space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-blue-200 dark:bg-blue-900/60 text-blue-900 dark:text-blue-200">
                        Direct Student Payment
                      </span>
                      <strong className="text-blue-950 dark:text-blue-100 text-xs font-black">{studentName}</strong>
                    </div>
                    <p className="text-xs text-blue-900 dark:text-blue-200">
                      Student Contact: <strong>{studentContact}</strong>
                    </p>
                    {guardian && (
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1 pt-1 border-t border-blue-100 dark:border-blue-900/40">
                        Registered Guardian (Emergency Contact): <strong>{[guardian.firstname, guardian.surname].filter(Boolean).join(" ") || guardian.name}</strong> {guardian.tel ? `• Contact: ${guardian.tel}` : ""} {guardian.relationship ? `(${guardian.relationship})` : ""}
                      </p>
                    )}
                  </div>
                )}
                <div><dt className="text-gray-500 dark:text-gray-300">Expected amount</dt><dd>₦{Number(reviewPayment.amount).toLocaleString()}</dd></div>
                <div><dt className="text-gray-500 dark:text-gray-300">Claimed amount</dt><dd>{claim.amount_paid != null ? `₦${Number(claim.amount_paid).toLocaleString()}` : "Not provided"}</dd></div>
                <div><dt className="text-gray-500 dark:text-gray-300">Sender's account name</dt><dd>{claim.paid_from_account_name || "Not provided"}</dd></div>
                <div><dt className="text-gray-500 dark:text-gray-300">Claim time</dt><dd>{claim.claimed_paid_at ? new Date(claim.claimed_paid_at).toLocaleString() : "Not claimed yet"}</dd></div>
                <div>
                  <dt className="text-gray-500 dark:text-gray-300">Exam Track / Program</dt>
                  <dd className="font-bold text-[#09314F] dark:text-blue-200">
                    {claim.exam_track ? `${claim.exam_track} (${reviewPayment.enrollment?.course?.title || "O-Levels"})` : (reviewPayment.enrollment?.course?.title || "Standard Course")}
                  </dd>
                </div>
                {claim.subjects && claim.subjects.length > 0 && (
                  <div>
                    <dt className="text-gray-500 dark:text-gray-300">Selected Subject IDs</dt>
                    <dd className="font-mono text-xs text-gray-700 dark:text-gray-200">{claim.subjects.join(", ")}</dd>
                  </div>
                )}
                <div className="sm:col-span-2"><dt className="text-gray-500 dark:text-gray-300">Student's note</dt><dd className="whitespace-pre-wrap break-words">{claim.note || "No note"}</dd></div>
                {claim.review && <div className="sm:col-span-2"><dt className="text-gray-500 dark:text-gray-300">Previous review</dt>
                  <dd>{claim.review.action} · Staff #{claim.review.by_staff_id || "—"} · {claim.review.reason || "No reason recorded"}{claim.review.is_waived ? ` · (Waived: ${claim.review.waiver_type || "Free"})` : ""}</dd>
                </div>}
              </dl>
            );
          })()}
          {canReview && canReviewBankPayment(reviewPayment) ? (
            <form onSubmit={submitReview} className="mt-6 space-y-5 rounded-3xl border border-gray-100 bg-white p-5 shadow-[0_16px_40px_-24px_rgba(9,49,79,0.45)] dark:border-gray-700 dark:bg-gray-800 sm:p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#09314F] text-white shadow-md shadow-[#09314F]/25">
                  <ShieldCheckIcon className="h-5 w-5" />
                </span>
                <div>
                  <h4 className="text-sm font-black uppercase tracking-wider text-[#09314F] dark:text-white">Review action</h4>
                  <p className="text-xs text-gray-500 dark:text-gray-300">Decide whether this transfer clears the payment.</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button type="button" disabled={saving} aria-pressed={action === "approve"}
                  onClick={() => { setAction("approve"); setForm(current => ({ ...current, reason: "" })); setNotice(null); }}
                  className={`flex items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-xs font-black uppercase tracking-wide transition-all duration-200 disabled:opacity-50 sm:text-sm ${
                    action === "approve"
                      ? "bg-emerald-600 text-white shadow-lg shadow-emerald-600/30 ring-1 ring-emerald-500/40"
                      : "border border-gray-200 bg-white text-gray-500 hover:border-emerald-300 hover:text-emerald-700 hover:shadow-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-300 dark:hover:border-emerald-700 dark:hover:text-emerald-300"
                  }`}>
                  <CheckCircleIcon className="h-5 w-5" />Approve
                </button>
                <button type="button" disabled={saving} aria-pressed={action === "reject"}
                  onClick={() => { setAction("reject"); setForm(current => ({ ...current, reason: "" })); setNotice(null); }}
                  className={`flex items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-xs font-black uppercase tracking-wide transition-all duration-200 disabled:opacity-50 sm:text-sm ${
                    action === "reject"
                      ? "bg-red-600 text-white shadow-lg shadow-red-600/30 ring-1 ring-red-500/40"
                      : "border border-gray-200 bg-white text-gray-500 hover:border-rose-300 hover:text-rose-700 hover:shadow-sm dark:border-gray-600 dark:bg-gray-800 dark:text-gray-300 dark:hover:border-rose-700 dark:hover:text-rose-300"
                  }`}>
                  <XCircleIcon className="h-5 w-5" />Reject
                </button>
              </div>

              <div className="h-px w-full bg-gray-200 dark:bg-gray-700" />

              {action === "approve" ? (
                <div className="space-y-4">
                  {/* FEE WAIVER TOGGLE (FREE / SCHOLARSHIP / TEST ACCOUNT) */}
                  <div className="rounded-2xl border border-purple-200 bg-purple-50/70 p-4 dark:border-purple-900/50 dark:bg-purple-950/20">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.is_waived || false}
                        disabled={saving}
                        onChange={e => setForm(c => ({ ...c, is_waived: e.target.checked }))}
                        className="h-5 w-5 rounded border-gray-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
                      />
                      <div>
                        <span className="text-xs font-black uppercase tracking-wider text-purple-900 dark:text-purple-200 block">
                          Grant Fee Waiver (Mark as Free / Scholarship / Test Account)
                        </span>
                        <span className="text-[11px] text-purple-700 dark:text-purple-300">
                          Activate enrollment without bank credit for test accounts, full scholarships, or administrative waivers.
                        </span>
                      </div>
                    </label>

                    {form.is_waived && (
                      <div className="mt-3.5 pt-3.5 border-t border-purple-200/80 dark:border-purple-800/40 grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-[11px] font-bold uppercase tracking-wide text-purple-900 dark:text-purple-200">
                            Waiver Classification
                          </label>
                          <select
                            value={form.waiver_type || "test_account"}
                            disabled={saving}
                            onChange={e => setForm(c => ({ ...c, waiver_type: e.target.value }))}
                            className="mt-1 w-full rounded-xl border border-purple-300 bg-white p-2.5 text-xs font-semibold text-gray-800 dark:bg-gray-800 dark:text-white"
                          >
                            <option value="test_account">Test Account (Dev / Demo)</option>
                            <option value="scholarship">Full Scholarship / Sponsored</option>
                            <option value="admin_waiver">Administrative Fee Waiver</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold uppercase tracking-wide text-purple-900 dark:text-purple-200">
                            Waiver Justification
                          </label>
                          <input
                            type="text"
                            value={form.waiver_reason || ""}
                            placeholder="e.g. Test student QA verification"
                            disabled={saving}
                            onChange={e => setForm(c => ({ ...c, waiver_reason: e.target.value }))}
                            className="mt-1 w-full rounded-xl border border-purple-300 bg-white p-2.5 text-xs text-gray-800 dark:bg-gray-800 dark:text-white"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {!form.is_waived && (
                    <p className="flex items-start gap-2.5 rounded-2xl border border-amber-100 bg-amber-50/80 p-3.5 text-sm text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-200">
                      <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>Check the actual credit in the bank account before approving. The student's claim alone is not confirmation.</span>
                    </p>
                  )}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-300">
                      Confirmed amount (NGN) {form.is_waived && <span className="text-purple-600 font-bold">(Waived - ₦0.00)</span>}
                      <input
                        type="number"
                        required={!form.is_waived}
                        min="0"
                        step="0.01"
                        value={form.is_waived ? "0.00" : form.confirmed_amount}
                        disabled={saving || form.is_waived}
                        onChange={event => setForm(current => ({ ...current, confirmed_amount: event.target.value }))}
                        className="mt-1.5 w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-800 shadow-sm outline-none transition focus:border-[#09314F] focus:ring-4 focus:ring-[#09314F]/10 disabled:opacity-60 dark:border-gray-600 dark:bg-gray-900/40 dark:text-white"
                      />
                    </label>
                    <label className="block text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-300">Bank transaction reference (optional)
                      <input maxLength={255} value={form.bank_reference} disabled={saving}
                        onChange={event => setForm(current => ({ ...current, bank_reference: event.target.value }))}
                        className="mt-1.5 w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-800 shadow-sm outline-none transition focus:border-[#09314F] focus:ring-4 focus:ring-[#09314F]/10 disabled:opacity-60 dark:border-gray-600 dark:bg-gray-900/40 dark:text-white" />
                    </label>
                    <label className="block text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-300 sm:col-span-2">Payment date (optional; defaults to claim time)
                      <input type="datetime-local" value={form.paid_at} disabled={saving}
                        onChange={event => setForm(current => ({ ...current, paid_at: event.target.value }))}
                        className="mt-1.5 w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-800 shadow-sm outline-none transition focus:border-[#09314F] focus:ring-4 focus:ring-[#09314F]/10 disabled:opacity-60 dark:border-gray-600 dark:bg-gray-900/40 dark:text-white" />
                    </label>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400">Approving activates the enrollment and queues the student's receipt.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="flex items-start gap-2.5 rounded-2xl border border-rose-100 bg-rose-50/80 p-3.5 text-sm text-rose-800 dark:border-rose-900/40 dark:bg-rose-950/20 dark:text-rose-200">
                    <XCircleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>Only reject when you cannot find the credit. The student sees your reason and can submit a new claim.</span>
                  </p>
                  <label className="flex items-center gap-2.5 text-xs text-gray-600 dark:text-gray-300 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={form.purge_unverified_account || false}
                      disabled={saving}
                      onChange={e => setForm(c => ({ ...c, purge_unverified_account: e.target.checked }))}
                      className="h-4 w-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                    />
                    <span className="font-semibold text-rose-700 dark:text-rose-400">
                      Purge unverified student record (cleans up test/temporary account if no other active courses exist)
                    </span>
                  </label>
                </div>
              )}

              <label className="block text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-gray-300">{action === "reject" ? "Rejection reason (shown to the student)" : "Internal note (optional)"}
                <textarea required={action === "reject"} minLength={action === "reject" ? 5 : undefined} maxLength={1000}
                  value={form.reason} disabled={saving} onChange={event => setForm(current => ({ ...current, reason: event.target.value }))}
                  className="mt-1.5 w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-800 shadow-sm outline-none transition focus:border-[#09314F] focus:ring-4 focus:ring-[#09314F]/10 disabled:opacity-60 dark:border-gray-600 dark:bg-gray-900/40 dark:text-white" />
              </label>

              <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
                <button type="submit" disabled={saving} className={`w-full rounded-2xl px-6 py-3.5 text-sm font-black uppercase tracking-wide text-white shadow-lg transition-all duration-200 disabled:opacity-50 sm:w-auto ${
                  action === "approve"
                    ? "bg-emerald-600 shadow-emerald-600/30 hover:shadow-emerald-600/50"
                    : "bg-red-600 shadow-red-600/30 hover:shadow-red-600/50"
                }`}>
                  {saving ? "Saving review..." : action === "approve" ? "Approve payment" : "Reject payment"}
                </button>
              </div>
            </form>
          ) : (
            <div className="mt-4 space-y-3">
              <p className="text-sm text-gray-500 dark:text-gray-300">
                {canReview ? "This payment is settled; no review actions are available." : "Only admins can change payment decisions."}
              </p>
              {canReview && canResendReceipt(reviewPayment) && (
                <div>
                  <button type="button" disabled={resending || saving} onClick={() => resendReceipt(reviewPayment)}
                    className="rounded-xl border border-[#09314F] px-5 py-3 text-sm font-bold text-[#09314F] disabled:opacity-50 dark:border-gray-500 dark:text-white">
                    {resending ? "Queuing receipt..." : "Resend receipt"}
                  </button>
                  <p className="mt-2 text-xs text-gray-500 dark:text-gray-300">
                    Queues the payment receipt email to the student again. Payment and enrollment status stay unchanged.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export default function AdminPaymentHistory() {
  const { role, token } = useStaffAuth();
  const staffRole = typeof role === "string" ? role.trim().toLowerCase() : "";
  const canViewBankReviews = ["admin", "moderator", "coo"].includes(staffRole);
  const [payments, setPayments] = useState([]);
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [timeframe, setTimeframe] = useState("all"); // all, month, week, today
  const [currentPage, setCurrentPage] = useState(1);
  const [copiedId, setCopiedId] = useState(null);
  const [showOptionsDropdown, setShowOptionsDropdown] = useState(false);

  const [itemsPerPage, setItemsPerPage] = useState(15);
  const [backendSummary, setBackendSummary] = useState(null);
  const API_BASE_URL =
    process.env.REACT_APP_API_URL || "http://tutorialcenter-back.test";

  // ─── Fetch Payments ────────────────────────────────────────────────────────
  const fetchPayments = useCallback(async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem("staff_token");

      let response;
      try {
        response = await axios.get(`${API_BASE_URL}/api/admin/payments/all`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
          params: { all: true, per_page: 500 }
        });
      } catch (err) {
        response = await axios.get(`${API_BASE_URL}/api/admin/payments`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
          params: { all: true, per_page: 500 }
        });
      }

      if (response?.data?.summary) {
        setBackendSummary(response.data.summary);
      }

      let paymentData = [];
      if (Array.isArray(response.data)) {
        paymentData = response.data;
      } else if (Array.isArray(response.data?.data)) {
        paymentData = response.data.data;
      } else if (Array.isArray(response.data?.payments)) {
        paymentData = response.data.payments;
      } else if (Array.isArray(response.data?.payments?.data)) {
        paymentData = response.data.payments.data;
      } else if (response.data && typeof response.data === "object") {
        const possibleArray = Object.values(response.data).find((val) =>
          Array.isArray(val)
        );
        if (possibleArray) paymentData = possibleArray;
      }

      // ─── Diagnostic Logging for Free Grants & Multi-Payment Students ────────
      console.log("[AdminPaymentHistory] Raw payments API response:", response.data);
      console.log("[AdminPaymentHistory] Loaded payment records count:", paymentData.length);

      const yamDelightPayments = paymentData.filter(
        p => p.student_id === 26 || p.student?.id === 26 || p.student?.email === "Delight@gmail.com"
      );
      console.log("[AdminPaymentHistory] Diagnosis for Student 26 (Yam Delight):", {
        studentId: 26,
        paymentsCount: yamDelightPayments.length,
        payments: yamDelightPayments.map(p => ({
          id: p.id,
          amount: p.amount,
          status: p.status,
          gateway: p.gateway,
          gateway_reference: p.gateway_reference,
          payment_method: p.payment_method,
          is_free_grant: isFreeGrant(p),
          free_grant_label: getFreeGrantLabel(p),
          created_at: p.created_at,
          paid_at: p.paid_at,
          meta: p.meta
        }))
      });

      const allFreeGrants = paymentData.filter(isFreeGrant);
      console.log("[AdminPaymentHistory] All Free Grants detected across database (" + allFreeGrants.length + "):", allFreeGrants.map(p => ({
        id: p.id,
        student_id: p.student_id || p.student?.id,
        student_name: p.student ? `${p.student.firstname} ${p.student.surname || ""}` : "Unknown",
        student_email: p.student?.email,
        amount: p.amount,
        status: p.status,
        gateway_reference: p.gateway_reference,
        label: getFreeGrantLabel(p),
        is_free_grant: isFreeGrant(p)
      })));

      const studentPaymentsMap = {};
      paymentData.forEach(p => {
        const sId = p.student_id || p.student?.id;
        if (!sId) return;
        if (!studentPaymentsMap[sId]) studentPaymentsMap[sId] = [];
        studentPaymentsMap[sId].push(p);
      });
      const multiPaymentStudents = Object.entries(studentPaymentsMap)
        .filter(([sId, plist]) => plist.length > 1)
        .map(([sId, plist]) => {
          const hasFree = plist.some(isFreeGrant);
          const hasPaid = plist.some(p => !isFreeGrant(p) && (p.status === "successful" || p.status === "paid") && Number(p.amount) > 0);
          return {
            studentId: sId,
            studentName: plist[0]?.student ? `${plist[0].student.firstname} ${plist[0].student.surname || ""}` : "Unknown",
            studentEmail: plist[0]?.student?.email,
            hasFree,
            hasPaid,
            payments: plist.map(p => ({ id: p.id, amount: p.amount, status: p.status, ref: p.gateway_reference, isFree: isFreeGrant(p) }))
          };
        })
        .filter(item => item.hasFree && item.hasPaid);
      console.log("[AdminPaymentHistory] Students with BOTH Free Grant AND Paid Payments:", multiPaymentStudents);

      setPayments(paymentData);
      setError("");
    } catch (err) {
      console.warn("Error fetching payments:", err);
      setError("Unable to load live payments. Displaying offline records.");
      setPayments([]);
    } finally {
      setLoading(false);
    }
  }, [API_BASE_URL]);

  const bankReviewPanel = useBankTransferReview({
    enabled: canViewBankReviews, token, canReview: staffRole === "admin", onReviewed: fetchPayments,
  });

  useEffect(() => {
    fetchPayments();
  }, [fetchPayments]);

  // ─── Copy to Clipboard Helper ──────────────────────────────────────────────
  const handleCopy = (text, id) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // ─── Payment Type Classifier ───────────────────────────────────────────────
  const getPaymentType = useCallback(
    (payment, allPayments) => classifyPaymentType(payment, allPayments),
    []
  );

  // ─── Timeframe Filtering & Effective Date Ordering ─────────────────────────
  const timeframePayments = useMemo(() => {
    const now = new Date();
    const list =
      timeframe === "all"
        ? [...payments]
        : payments.filter((p) => {
            const pDate = new Date(p.paid_at || p.created_at);
            if (timeframe === "today") {
              return pDate.toDateString() === now.toDateString();
            }
            if (timeframe === "week") {
              const weekAgo = new Date();
              weekAgo.setDate(now.getDate() - 7);
              return pDate >= weekAgo;
            }
            if (timeframe === "month") {
              const monthAgo = new Date();
              monthAgo.setMonth(now.getMonth() - 1);
              return pDate >= monthAgo;
            }
            return true;
          });

    return list.sort((a, b) => {
      const diff =
        new Date(b.paid_at || b.created_at).getTime() -
        new Date(a.paid_at || a.created_at).getTime();
      return diff !== 0 ? diff : Number(b.id || 0) - Number(a.id || 0);
    });
  }, [payments, timeframe]);

  // ─── Funnel & Pipeline Calculations ────────────────────────────────────────
  const funnelStats = useMemo(() => {
    const total = timeframePayments.length;
    const successful = timeframePayments.filter(
      (p) => p.status?.toLowerCase() === "successful"
    );
    const pending = timeframePayments.filter(
      (p) => p.status?.toLowerCase() === "pending"
    );
    const failed = timeframePayments.filter(
      (p) =>
        p.status?.toLowerCase() === "failed" ||
        p.status?.toLowerCase() === "cancelled" ||
        p.status?.toLowerCase() === "refunded"
    );

    // Free Grants: strictly identified across all forms (amount=0, complimentary, waivers, scholarships)
    const freeGrants = timeframePayments.filter(isFreeGrant);
    const payingSuccessful = successful.filter((p) => !isFreeGrant(p));

    const renewals = payingSuccessful.filter((p) => {
      const type = getPaymentType(p, payments);
      return type.includes("Renewal");
    });

    // Monetary Revenue: strictly excludes any free grants, fee waivers, or scholarships
    const revenue =
      timeframe === "all" && backendSummary?.total_revenue != null
        ? Number(backendSummary.total_revenue)
        : payingSuccessful.reduce(
            (acc, curr) => acc + Number(curr.amount || 0),
            0
          );

    const conversionRate = total > 0 ? Math.round((successful.length / total) * 100) : 0;
    const dropoffRate = 100 - conversionRate;
    const aov = payingSuccessful.length > 0 ? Math.round(revenue / payingSuccessful.length) : 0;

    // Funnel stage calculation
    const initiatedVal = total;
    const pendingVal = pending.length;
    const successfulVal = payingSuccessful.length;
    const renewalsVal = renewals.length;
    const freeGrantsVal = freeGrants.length;

    return {
      total,
      successfulCount: successful.length,
      payingCount: payingSuccessful.length,
      pendingCount: pending.length,
      failedCount: failed.length,
      renewalsCount: renewals.length,
      freeGrantsCount: freeGrants.length,
      totalRevenue: revenue,
      conversionRate,
      dropoffRate,
      aov,
      stages: [
        {
          id: "initiated",
          label: "Initiated Payments",
          value: initiatedVal,
          displayVal: total >= 1000 ? `${(total / 1000).toFixed(1)}k` : total.toString(),
          heightPct: 88,
          isFocus: false,
          color: "from-blue-500 to-indigo-600"
        },
        {
          id: "pending",
          label: "Pending Review",
          value: pendingVal,
          displayVal:
            pendingVal >= 1000
              ? `${(pendingVal / 1000).toFixed(1)}k`
              : pendingVal.toString(),
          heightPct: total > 0 ? Math.max(18, Math.min(80, Math.round((pendingVal / total) * 100))) : 18,
          isFocus: false,
          color: "from-amber-500 to-amber-600"
        },
        {
          id: "successful",
          label: "Successful (Paid)",
          value: successfulVal,
          displayVal:
            successfulVal >= 1000
              ? `${(successfulVal / 1000).toFixed(1)}k`
              : successfulVal.toString(),
          heightPct: 56,
          isFocus: true,
          color: "from-blue-600 via-indigo-600 to-blue-700"
        },
        {
          id: "renewals",
          label: "Active Renewals",
          value: renewalsVal,
          displayVal:
            renewalsVal >= 1000
              ? `${(renewalsVal / 1000).toFixed(1)}k`
              : renewalsVal.toString(),
          heightPct: 38,
          isFocus: false,
          color: "from-blue-500 to-indigo-600"
        },
        {
          id: "completed",
          label: "Free Grants",
          value: freeGrantsVal,
          displayVal: freeGrantsVal.toString(),
          heightPct: total > 0 ? Math.max(16, Math.min(85, Math.round((freeGrantsVal / total) * 100))) : 16,
          isFocus: false,
          color: "from-purple-500 to-indigo-600"
        }
      ]
    };
  }, [timeframePayments, getPaymentType, payments, timeframe, backendSummary]);

  // ─── Filtered Payments List ────────────────────────────────────────────────
  const filteredPayments = useMemo(() => {
    return timeframePayments.filter((payment) => {
      const studentName = (
        payment.student?.firstname
          ? `${payment.student.firstname} ${payment.student.surname || ""}`
          : payment.student?.fullname || ""
      ).toLowerCase();

      const email = (payment.student?.email || "").toLowerCase();
      const phone = (payment.student?.tel || "").toLowerCase();
      const ref = (payment.gateway_reference || "").toLowerCase();
      const course = (payment.enrollment?.course?.title || "").toLowerCase();

      const query = searchTerm.toLowerCase();
      const matchesSearch =
        studentName.includes(query) ||
        email.includes(query) ||
        phone.includes(query) ||
        ref.includes(query) ||
        course.includes(query);

      // Status / Funnel Filter
      let matchesStatus = true;
      if (statusFilter === "successful") {
        matchesStatus = payment.status?.toLowerCase() === "successful" && !isFreeGrant(payment);
      } else if (statusFilter === "pending") {
        matchesStatus = payment.status?.toLowerCase() === "pending";
      } else if (statusFilter === "failed") {
        matchesStatus =
          payment.status?.toLowerCase() === "failed" ||
          payment.status?.toLowerCase() === "cancelled" ||
          payment.status?.toLowerCase() === "refunded";
      } else if (statusFilter === "renewals") {
        const type = getPaymentType(payment, payments);
        matchesStatus = type.includes("Renewal");
      } else if (statusFilter === "free") {
        matchesStatus = isFreeGrant(payment);
      }

      return matchesSearch && matchesStatus;
    });
  }, [timeframePayments, searchTerm, statusFilter, getPaymentType, payments]);

  const totalPages = Math.max(1, Math.ceil(filteredPayments.length / itemsPerPage));
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedPayments = filteredPayments.slice(startIndex, startIndex + itemsPerPage);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, timeframe]);

  // ─── Export CSV ────────────────────────────────────────────────────────────
  const exportToCSV = () => {
    if (filteredPayments.length === 0) return;
    const headers = [
      "ID",
      "Student Name",
      "Email",
      "Phone",
      "Course",
      "Amount (NGN)",
      "Method",
      "Type",
      "Status",
      "Reference",
      "Date"
    ];

    const rows = filteredPayments.map((p) => [
      p.id,
      `"${p.student?.firstname ? `${p.student.firstname} ${p.student.surname || ""}` : p.student?.fullname || "Unknown"}"`,
      `"${p.student?.email || "N/A"}"`,
      `"${p.student?.tel || "N/A"}"`,
      `"${p.enrollment?.course?.title || "General"}"`,
      p.amount || 0,
      p.payment_method || "Card",
      `"${getPaymentType(p, payments)}"`,
      p.status || "pending",
      `"${p.gateway_reference || "N/A"}"`,
      `"${new Date(p.created_at).toLocaleString()}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `tutorialcenter_payments_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <StaffDashboardLayout pagetitle="Payment Pipeline & Financial Audits">
      <div className="p-4 md:p-8 max-w-7xl mx-auto w-full space-y-8 animate-in fade-in duration-300">
        
        {canViewBankReviews && bankReviewPanel}
        {/* ==================================================================== */}
        {/* TOP SECTION: MODERN FINANCIAL PIPELINE & FUNNEL BAR CHART CARD       */}
        {/* ==================================================================== */}
        <div className="backdrop-blur-xl bg-white/95 dark:bg-gray-800/90 rounded-[32px] p-6 sm:p-8 border border-gray-200/80 dark:border-gray-700/60 shadow-xl relative overflow-hidden group">
          {/* Subtle Ambient Glow */}
          <div className="absolute top-0 right-1/4 w-96 h-96 bg-blue-500/10 dark:bg-blue-400/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -left-10 -bottom-10 w-72 h-72 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

          {/* Card Header & Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-gray-100 dark:border-gray-700/60 relative z-10">
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-xl sm:text-2xl font-black text-[#0F2843] dark:text-white tracking-tight">
                  Payments
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800/40">
                  Live Funnel
                </span>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 font-medium mt-0.5">
                Real-time conversion breakdown from checkout initialization to settled access
              </p>
            </div>

            {/* Timeframe Filter Pills & Options Menu */}
            <div className="flex items-center gap-2.5 self-start sm:self-auto">
              <div className="flex items-center p-1 bg-gray-100 dark:bg-gray-700/60 rounded-xl border border-gray-200/60 dark:border-gray-700/60 text-xs font-bold">
                {[
                  { id: "all", label: "All Time" },
                  { id: "month", label: "30D" },
                  { id: "week", label: "7D" },
                  { id: "today", label: "Today" }
                ].map((tf) => (
                  <button
                    key={tf.id}
                    onClick={() => setTimeframe(tf.id)}
                    className={`px-3 py-1.5 rounded-lg transition-all ${
                      timeframe === tf.id
                        ? "bg-white dark:bg-gray-800 text-[#0F2843] dark:text-white shadow-sm font-black"
                        : "text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white"
                    }`}
                  >
                    {tf.label}
                  </button>
                ))}
              </div>

              {/* Options Dropdown Trigger */}
              <div className="relative">
                <button
                  onClick={() => setShowOptionsDropdown((prev) => !prev)}
                  className="p-2.5 rounded-xl bg-gray-100 dark:bg-gray-700/60 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-600 dark:text-gray-300 transition-all active:scale-95"
                  title="Payment options"
                >
                  <EllipsisHorizontalIcon className="w-5 h-5" />
                </button>

                {showOptionsDropdown && (
                  <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-gray-800 rounded-2xl shadow-2xl border border-gray-100 dark:border-gray-700 py-2 z-50 animate-in fade-in slide-in-from-top-2">
                    <button
                      onClick={() => {
                        exportToCSV();
                        setShowOptionsDropdown(false);
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-bold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700/50 flex items-center gap-2"
                    >
                      <ArrowDownTrayIcon className="w-4 h-4 text-gray-400" /> Export CSV
                    </button>
                    <button
                      onClick={() => {
                        fetchPayments();
                        setShowOptionsDropdown(false);
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-bold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700/50 flex items-center gap-2"
                    >
                      <ArrowPathIcon className="w-4 h-4 text-gray-400" /> Refresh Data
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ── Visual Funnel Chart Component ───────────────────────────────── */}
          <div className="pt-6 relative">
            
            {/* Desktop / Tablet Funnel Grid */}
            <div className="relative">
              {/* Y-Axis Scale Ticks (Left) */}
              <div className="hidden sm:flex flex-col justify-between absolute left-0 top-16 bottom-0 text-[11px] font-bold text-gray-400 dark:text-gray-500 pointer-events-none pr-3 select-none h-44 z-0">
                <span>70k</span>
                <span>60k</span>
                <span>50k</span>
                <span>40k</span>
                <span>30k</span>
              </div>

              {/* 5 Funnel Columns */}
              <div className="sm:pl-10 grid grid-cols-2 sm:grid-cols-5 gap-3 sm:gap-0 relative z-10">
                {funnelStats.stages.map((stage, idx) => {
                  const isStageSelected =
                    (statusFilter === "all" && stage.id === "initiated") ||
                    (statusFilter === "successful" && stage.id === "successful") ||
                    (statusFilter === "pending" && stage.id === "pending") ||
                    (statusFilter === "renewals" && stage.id === "renewals") ||
                    (statusFilter === "free" && stage.id === "completed");

                  return (
                    <div
                      key={stage.id}
                      onClick={() => {
                        if (stage.id === "initiated") setStatusFilter("all");
                        else if (stage.id === "pending") setStatusFilter("pending");
                        else if (stage.id === "successful") setStatusFilter("successful");
                        else if (stage.id === "renewals") setStatusFilter("renewals");
                        else if (stage.id === "completed") setStatusFilter("free");
                      }}
                      className={`relative flex flex-col justify-between p-3.5 sm:p-4 rounded-2xl sm:rounded-none transition-all cursor-pointer group ${
                        stage.isFocus
                          ? "bg-blue-50/70 dark:bg-blue-950/20 sm:border-x border-blue-200/80 dark:border-blue-800/40 shadow-sm"
                          : "hover:bg-gray-50/70 dark:hover:bg-white/5 sm:border-r border-gray-100 dark:border-gray-700/40"
                      } ${idx === 0 ? "sm:border-l" : ""}`}
                    >
                      {/* Column Header: Label + Big Number */}
                      <div className="space-y-1 mb-3">
                        <p className={`text-xs font-bold truncate ${
                          stage.isFocus ? "text-gray-900 dark:text-blue-300 font-black" : "text-gray-400 dark:text-gray-400 font-medium"
                        }`}>
                          {stage.label}
                        </p>
                        <p className={`text-2xl sm:text-3xl font-black tracking-tight ${
                          stage.isFocus ? "text-gray-900 dark:text-white" : "text-gray-400 dark:text-gray-300"
                        }`}>
                          {stage.displayVal}
                        </p>
                        {/* Top selection indicator pill */}
                        <div className="pt-1">
                          <div className={`w-8 h-1 rounded-full transition-all ${
                            isStageSelected ? "bg-blue-600 dark:bg-blue-400 w-12" : "bg-transparent group-hover:bg-blue-300"
                          }`} />
                        </div>
                      </div>

                      {/* Sloped Diagonal Funnel Bar Visual */}
                      <div className="h-44 flex flex-col justify-end items-center relative overflow-hidden rounded-xl">
                        {/* Top Floating Pill Cap (Matching Mockup) */}
                        <div 
                          className="w-6 h-1.5 rounded-full bg-blue-500/90 dark:bg-blue-400 shadow-sm mb-1.5 transition-all duration-300 group-hover:scale-110 z-20 shrink-0"
                        />

                        {/* Background diagonal stripe pattern */}
                        <div
                          className={`w-full rounded-t-xl transition-all duration-500 relative overflow-hidden ${
                            stage.isFocus
                              ? "bg-gradient-to-br from-blue-600 to-indigo-700 dark:from-blue-600 dark:to-indigo-700 ring-2 ring-blue-500/40 shadow-lg"
                              : "bg-blue-500/5 dark:bg-gradient-to-br dark:from-blue-400 dark:to-blue-600 opacity-90 group-hover:opacity-100 shadow-md border-t border-x border-blue-400/30 dark:border-transparent"
                          }`}
                          style={{
                            height: `${stage.heightPct}%`,
                            backgroundImage: stage.isFocus
                              ? undefined
                              : "repeating-linear-gradient(45deg, #2563eb 0, #2563eb 3px, transparent 3px, transparent 9px)"
                          }}
                        >
                          {/* Inner glowing edge for focus bar */}
                          {stage.isFocus && (
                            <div className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-white/30" />
                          )}
                        </div>

                        {/* Sloped Perspective Transition Connectors (Desktop Only) */}
                        {idx < funnelStats.stages.length - 1 && (
                          <div className="hidden sm:block absolute right-0 top-0 bottom-0 w-8 pointer-events-none opacity-40 group-hover:opacity-70 transition-opacity z-10">
                            <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 24 100">
                              <polygon points="0,0 24,15 24,100 0,100" fill="url(#funnelSlopeGrad)" />
                              <defs>
                                <linearGradient id="funnelSlopeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                                  <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.45" />
                                  <stop offset="100%" stopColor="#6366f1" stopOpacity="0.1" />
                                </linearGradient>
                              </defs>
                            </svg>
                          </div>
                        )}
                      </div>

                      {/* Tooltip on Successful Payments Stage (Matching Mockup) */}
                      {stage.isFocus && (
                        <div className="mt-3 sm:absolute sm:bottom-6 sm:left-1/2 sm:-translate-x-1/2 sm:translate-y-2 z-30 pointer-events-none">
                          <div className="bg-white/95 dark:bg-gray-900/95 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-gray-200 dark:border-gray-700 shadow-xl text-[11px] font-bold text-gray-800 dark:text-gray-200 whitespace-nowrap flex items-center gap-2">
                            <span><strong>{stage.displayVal}</strong> transactions</span>
                            <span className="text-gray-300 dark:text-gray-600">|</span>
                            <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">Conversion: {funnelStats.conversionRate}%</span>
                            <span className="text-gray-300 dark:text-gray-600">|</span>
                            <span className="text-rose-500 font-extrabold">Drop-off: -{funnelStats.dropoffRate}%</span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {error && (
          <div className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800/40 rounded-2xl p-4 text-xs text-red-600 dark:text-red-400 font-bold flex items-center justify-between">
            <span>{error}</span>
            <button onClick={() => setError("")} className="p-1 hover:bg-red-100 dark:hover:bg-red-900/30 rounded-lg">
              <XMarkIcon className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ==================================================================== */}
        {/* KPI SUMMARY CARDS (4 METRICS)                                        */}
        {/* ==================================================================== */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          
          {/* 1. Gross Revenue */}
          <div className="bg-white dark:bg-gray-800/80 rounded-2xl p-5 border border-gray-100 dark:border-gray-700/60 shadow-sm relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-gray-400 dark:text-gray-400">Total Collected</span>
              <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
                <CurrencyDollarIcon className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-2">
              <h3 className="text-2xl font-black text-[#0F2843] dark:text-white">
                ₦{funnelStats.totalRevenue.toLocaleString()}
              </h3>
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold mt-0.5 flex items-center gap-1">
                <ArrowTrendingUpIcon className="w-3.5 h-3.5" /> 100% verified paid tuition (₦0 from grants)
              </p>
            </div>
          </div>

          {/* 2. Successful Transactions */}
          <div className="bg-white dark:bg-gray-800/80 rounded-2xl p-5 border border-gray-100 dark:border-gray-700/60 shadow-sm relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-gray-400 dark:text-gray-400">Paid Tuition Orders</span>
              <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400">
                <CheckCircleIcon className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-2">
              <h3 className="text-2xl font-black text-[#0F2843] dark:text-white">
                {funnelStats.payingCount}
              </h3>
              <p className="text-[11px] text-blue-600 dark:text-blue-400 font-bold mt-0.5">
                {funnelStats.payingCount} Paid Tuition • {funnelStats.freeGrantsCount} Free Grants (₦0.00)
              </p>
            </div>
          </div>

          {/* 3. Pending Verification */}
          <div className="bg-white dark:bg-gray-800/80 rounded-2xl p-5 border border-gray-100 dark:border-gray-700/60 shadow-sm relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-gray-400 dark:text-gray-400">Pending Review</span>
              <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400">
                <ClockIcon className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-2">
              <h3 className="text-2xl font-black text-[#0F2843] dark:text-white">
                {funnelStats.pendingCount}
              </h3>
              <p className="text-[11px] text-amber-600 dark:text-amber-400 font-bold mt-0.5">
                {funnelStats.pendingCount} awaiting approval • {funnelStats.failedCount} failed/cancelled
              </p>
            </div>
          </div>

          {/* 4. Average Order Value */}
          <div className="bg-white dark:bg-gray-800/80 rounded-2xl p-5 border border-gray-100 dark:border-gray-700/60 shadow-sm relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-gray-400 dark:text-gray-400">Avg Paid Order (AOV)</span>
              <div className="p-2 rounded-xl bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400">
                <CreditCardIcon className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-2">
              <h3 className="text-2xl font-black text-[#0F2843] dark:text-white">
                ₦{funnelStats.aov.toLocaleString()}
              </h3>
              <p className="text-[11px] text-purple-600 dark:text-purple-400 font-bold mt-0.5">
                Calculated on paying orders only
              </p>
            </div>
          </div>
        </div>

        {/* ==================================================================== */}
        {/* SEARCH, FILTER TABS & AUDIT TOOLBAR                                  */}
        {/* ==================================================================== */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          {/* Search Box */}
          <div className="relative flex-1 max-w-md">
            <MagnifyingGlassIcon className="w-5 h-5 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search by student, email, phone, reference..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-11 pr-4 py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl text-sm font-bold text-gray-800 dark:text-white outline-none focus:border-blue-500 transition-all shadow-sm"
            />
          </div>

          {/* Quick Segment Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
            {[
              { id: "all", label: "All Initiated", count: timeframePayments.length },
              { id: "successful", label: "Successful (Paid)", count: funnelStats.payingCount },
              { id: "pending", label: "Pending", count: funnelStats.pendingCount },
              { id: "renewals", label: "Renewals", count: funnelStats.renewalsCount },
              { id: "free", label: "Free Grants", count: funnelStats.freeGrantsCount },
              { id: "failed", label: "Failed / Cancelled", count: funnelStats.failedCount }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-black whitespace-nowrap transition-all flex items-center gap-1.5 ${
                  statusFilter === tab.id
                    ? "bg-[#0F2843] dark:bg-white text-white dark:text-[#0F2843] shadow-md"
                    : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-100 dark:border-gray-700/60 hover:bg-gray-50"
                }`}
              >
                <span>{tab.label}</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                  statusFilter === tab.id
                    ? "bg-white/20 dark:bg-black/20 text-white dark:text-[#0F2843]"
                    : "bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400"
                }`}>
                  {tab.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* ==================================================================== */}
        {/* TRANSACTIONS TABLE SECTION (DESKTOP + MOBILE CARDS)                  */}
        {/* ==================================================================== */}
        <div className="space-y-4">
          
          {/* Desktop Table Header */}
          <div className="hidden md:grid md:grid-cols-6 items-center bg-[#09314F] px-6 py-4 rounded-2xl text-white font-black text-xs uppercase tracking-wider shadow-md">
            <div className="col-span-2">Student & Academic Course</div>
            <div className="text-center">Amount & Gateway</div>
            <div className="text-center">Transaction Type</div>
            <div className="text-center">Status & Date</div>
            <div className="text-right pr-4">Reference & Audit</div>
          </div>

          {/* Rows List */}
          <div className="flex flex-col gap-3 min-h-[350px]">
            {loading ? (
              <div className="flex-1 flex flex-col items-center justify-center py-20">
                <div className="w-10 h-10 border-4 border-blue-500/20 border-t-blue-600 rounded-full animate-spin mb-3"></div>
                <p className="text-xs font-black text-gray-400 uppercase tracking-widest">Loading Payment Audits...</p>
              </div>
            ) : paginatedPayments.length > 0 ? (
              paginatedPayments.map((payment, idx) => {
                const studentName = payment.student?.firstname
                  ? `${payment.student.firstname} ${payment.student.surname || ""}`
                  : payment.student?.fullname || "Unknown Student";

                const paymentType = getPaymentType(payment, payments);
                const isSuccessful = payment.status?.toLowerCase() === "successful";
                const isPending = payment.status?.toLowerCase() === "pending";
                const isFree = isFreeGrant(payment);
                const freeLabel = getFreeGrantLabel(payment);

                return (
                  <div key={payment.id || idx}>
                    
                    {/* DESKTOP ROW */}
                    <div
                      onClick={() => setSelectedPayment(payment)}
                      className="hidden md:grid md:grid-cols-6 items-center bg-white dark:bg-gray-800/80 px-6 py-4 rounded-2xl border border-gray-100 dark:border-gray-700/60 shadow-sm hover:shadow-md transition-all cursor-pointer group"
                    >
                      {/* Student & Course (2 cols) */}
                      <div className="col-span-2 flex items-center gap-3.5 min-w-0">
                        <div className="w-11 h-11 rounded-2xl overflow-hidden bg-gray-100 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 flex-shrink-0 flex items-center justify-center text-gray-700 dark:text-white font-black text-sm">
                          {payment.student?.profile_picture && payment.student.profile_picture !== "default-avatar.png" ? (
                            <img
                              src={`${API_BASE_URL}/storage/${payment.student.profile_picture}`}
                              className="w-full h-full object-cover"
                              alt={studentName}
                            />
                          ) : (
                            studentName.charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-[#0F2843] dark:text-white text-sm truncate" title={studentName}>
                            {studentName}
                          </p>
                          <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                            {payment.enrollment?.course?.title || "General Tuition Prep"} • <span className="capitalize">{payment.student?.department || "Student"}</span>
                          </p>
                        </div>
                      </div>

                      {/* Amount & Gateway */}
                      <div className="text-center">
                        {isFree ? (
                          <div className="flex flex-col items-center">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-black bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                              {freeLabel}
                            </span>
                            <p className="text-[10px] font-black text-gray-400 uppercase mt-0.5">
                              ₦0.00 • Granted
                            </p>
                          </div>
                        ) : (
                          <>
                            <p className="font-black text-sm text-[#0F2843] dark:text-white">
                              ₦{Number(payment.amount).toLocaleString()}
                            </p>
                            <p className="text-[10px] font-bold text-gray-400 uppercase mt-0.5">
                              {payment.payment_method || "Card"} • {payment.gateway || "Paystack"}
                            </p>
                          </>
                        )}
                      </div>

                      {/* Transaction Type */}
                      <div className="text-center">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                          paymentType.includes("Upfront")
                            ? "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 border border-blue-200"
                            : paymentType.includes("Due")
                            ? "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300 border border-amber-200"
                            : "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 border border-emerald-200"
                        }`}>
                          {paymentType}
                        </span>
                      </div>

                      {/* Status & Date */}
                      <div className="text-center">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold capitalize ${
                          isSuccessful
                            ? "bg-emerald-100/70 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : isPending
                            ? "bg-amber-100/70 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                            : "bg-rose-100/70 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                        }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${
                            isSuccessful ? "bg-emerald-500" : isPending ? "bg-amber-500 animate-pulse" : "bg-rose-500"
                          }`} />
                          {payment.status || "Pending"}
                        </span>
                        <p className="text-[10px] text-gray-400 font-medium mt-0.5">
                          {new Date(payment.paid_at || payment.created_at).toLocaleDateString()}
                        </p>
                      </div>

                      {/* Reference & Audit Action */}
                      <div className="text-right pr-2 flex items-center justify-end gap-2">
                        {payment.gateway_reference && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCopy(payment.gateway_reference, payment.id);
                            }}
                            className="p-1.5 rounded-lg bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600 text-gray-500 transition-all text-xs flex items-center gap-1"
                            title="Copy Gateway Reference"
                          >
                            {copiedId === payment.id ? (
                              <CheckIcon className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <DocumentDuplicateIcon className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPayment(payment);
                          }}
                          className="p-2 bg-gray-50 dark:bg-gray-700 text-gray-400 hover:text-[#0F2843] dark:hover:text-white rounded-xl transition-all"
                          title="View receipt"
                        >
                          <EyeIcon className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* MOBILE CARD VIEW */}
                    <div
                      onClick={() => setSelectedPayment(payment)}
                      className="block md:hidden bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-100 dark:border-gray-700/60 shadow-sm hover:shadow-md transition-all active:scale-[0.99] cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-3 mb-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl overflow-hidden bg-gray-100 dark:bg-gray-700 flex-shrink-0 flex items-center justify-center font-black text-xs text-gray-700 dark:text-white">
                            {payment.student?.profile_picture && payment.student.profile_picture !== "default-avatar.png" ? (
                              <img
                                src={`${API_BASE_URL}/storage/${payment.student.profile_picture}`}
                                className="w-full h-full object-cover"
                                alt={studentName}
                              />
                            ) : (
                              studentName.charAt(0).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-[#0F2843] dark:text-white text-sm truncate">{studentName}</p>
                            <p className="text-[11px] text-gray-400 truncate">{payment.enrollment?.course?.title || "Tuition Prep"}</p>
                          </div>
                        </div>

                        {/* Amount Badge */}
                        <div className="text-right">
                          {isFree ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-black bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 border border-purple-200">
                              {freeLabel} • ₦0
                            </span>
                          ) : (
                            <span className="text-sm font-black text-[#0F2843] dark:text-white">
                              ₦{Number(payment.amount).toLocaleString()}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Details Grid */}
                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-100 dark:border-gray-700/50 text-xs">
                        <div>
                          <span className="text-[10px] text-gray-400 uppercase font-bold block">Status</span>
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold capitalize mt-0.5 ${
                            isSuccessful
                              ? "bg-emerald-50 text-emerald-700"
                              : isPending
                              ? "bg-amber-50 text-amber-700"
                              : "bg-rose-50 text-rose-700"
                          }`}>
                            {payment.status || "Pending"}
                          </span>
                        </div>

                        <div className="text-right">
                          <span className="text-[10px] text-gray-400 uppercase font-bold block">Type</span>
                          <span className="text-[11px] font-bold text-gray-700 dark:text-gray-300">{paymentType}</span>
                        </div>
                      </div>
                    </div>

                  </div>
                );
              })
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center py-16 bg-white/40 dark:bg-gray-800/40 rounded-3xl border-2 border-dashed border-gray-200 dark:border-gray-700">
                <CurrencyDollarIcon className="w-12 h-12 text-gray-300 mb-2" />
                <p className="font-bold text-gray-400 text-sm">No payment records found matching your filters.</p>
              </div>
            )}
          </div>

          {/* Pagination Controls */}
          {filteredPayments.length > 0 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-gray-100 dark:border-gray-700/60">
              <div className="flex items-center gap-3">
                <p className="text-xs text-gray-400 font-bold">
                  Showing {startIndex + 1}–{Math.min(startIndex + itemsPerPage, filteredPayments.length)} of {filteredPayments.length} transactions
                </p>
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="font-semibold text-gray-400">Per page:</span>
                  <select
                    value={itemsPerPage}
                    onChange={(e) => {
                      setItemsPerPage(Number(e.target.value));
                      setCurrentPage(1);
                    }}
                    className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 px-2 py-1 text-xs font-bold text-gray-700 dark:text-gray-300 outline-none cursor-pointer"
                  >
                    <option value={10}>10</option>
                    <option value={15}>15</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={500}>All ({filteredPayments.length})</option>
                  </select>
                </div>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="p-2 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 disabled:opacity-30 transition-all hover:bg-gray-50 dark:hover:bg-gray-700"
                    title="Previous page"
                  >
                    <ChevronLeftIcon className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-black text-gray-700 dark:text-gray-300 px-2">
                    {currentPage} / {totalPages}
                  </span>
                  <button
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="p-2 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 disabled:opacity-30 transition-all hover:bg-gray-50 dark:hover:bg-gray-700"
                    title="Next page"
                  >
                    <ChevronRightIcon className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          )}

        </div>

        {/* ==================================================================== */}
        {/* PAYMENT DETAILS & RECEIPT INSPECTION MODAL                           */}
        {/* ==================================================================== */}
        {selectedPayment && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200"
            onClick={() => setSelectedPayment(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-gray-800 w-full max-w-xl rounded-3xl shadow-2xl border border-gray-100 dark:border-gray-700 overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95"
            >
              {/* Modal Header */}
              <div className="px-6 py-5 bg-[#09314F] text-white flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <DocumentDuplicateIcon className="w-5 h-5 text-amber-400" />
                  <h3 className="text-base font-black uppercase tracking-wider">Transaction Audit Receipt</h3>
                </div>
                <button
                  onClick={() => setSelectedPayment(null)}
                  className="p-1 rounded-lg hover:bg-white/10 text-white/80 hover:text-white transition-all"
                >
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 overflow-y-auto space-y-6 text-xs">
                
                {/* Amount Hero */}
                <div className={`p-5 rounded-2xl border flex items-center justify-between ${
                  isFreeGrant(selectedPayment)
                    ? "bg-gradient-to-br from-purple-50 to-indigo-50 dark:from-purple-950/40 dark:to-indigo-950/20 border-purple-200 dark:border-purple-800"
                    : "bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-gray-700/50 dark:to-gray-700/20 border-blue-100 dark:border-gray-600"
                }`}>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-gray-400">Total Settlement</span>
                    {isFreeGrant(selectedPayment) ? (
                      <div className="mt-0.5">
                        <h2 className="text-2xl font-black text-purple-700 dark:text-purple-300">
                          {getFreeGrantLabel(selectedPayment)} (₦0.00)
                        </h2>
                        <p className="text-[11px] font-bold text-purple-600 dark:text-purple-400 mt-0.5">
                          100% Tuition Fee Waiver Granted
                        </p>
                      </div>
                    ) : (
                      <div>
                        <h2 className="text-3xl font-black text-[#0F2843] dark:text-white mt-0.5">
                          ₦{Number(selectedPayment.amount).toLocaleString()}
                        </h2>
                        {selectedPayment.gateway === "complimentary" && (
                          <p className="text-[11px] font-bold text-blue-600 dark:text-blue-400 mt-0.5">
                            Administrative Manual Settlement / Recovery (Paid)
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                  <span className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ${
                    selectedPayment.status?.toLowerCase() === "successful"
                      ? isFreeGrant(selectedPayment)
                        ? "bg-purple-100 text-purple-800 border border-purple-200"
                        : "bg-emerald-100 text-emerald-800"
                      : ["failed", "cancelled", "refunded"].includes(selectedPayment.status?.toLowerCase())
                      ? "bg-rose-100 text-rose-800"
                      : "bg-amber-100 text-amber-800"
                  }`}>
                    {isFreeGrant(selectedPayment) ? "Grant Approved" : (selectedPayment.status || "Pending")}
                  </span>
                </div>

                {/* Rejection / Cancellation Reason Banner */}
                {["failed", "cancelled"].includes(selectedPayment.status?.toLowerCase()) && (
                  <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 flex items-start gap-3">
                    <ExclamationTriangleIcon className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-black text-rose-900 dark:text-rose-200 uppercase tracking-wider text-[10px] block">
                        {selectedPayment.status?.toLowerCase() === "failed" ? "Rejection Reason / Audit Note" : "Cancellation Reason"}
                      </span>
                      <p className="text-xs text-rose-700 dark:text-rose-300 font-semibold mt-0.5">
                        {selectedPayment.meta?.bank_transfer?.review?.reason ||
                         selectedPayment.meta?.review?.reason ||
                         selectedPayment.termination_reason ||
                         "Transaction was cancelled or rejected by administrator."}
                      </p>
                    </div>
                  </div>
                )}

                {/* Student Profile Block */}
                <div className="space-y-2">
                  <h4 className="text-[11px] font-black uppercase tracking-widest text-gray-400">Student Information</h4>
                  <div className="grid grid-cols-2 gap-3 p-4 rounded-2xl bg-gray-50 dark:bg-gray-700/30 border border-gray-100 dark:border-gray-700">
                    <div>
                      <span className="text-[10px] text-gray-400 font-bold block">Name</span>
                      <span className="font-bold text-gray-800 dark:text-white text-sm">
                        {selectedPayment.student?.firstname
                          ? `${selectedPayment.student.firstname} ${selectedPayment.student.surname || ""}`
                          : selectedPayment.student?.fullname || "Unknown"}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 font-bold block">Email</span>
                      <span className="font-medium text-gray-800 dark:text-white truncate block">{selectedPayment.student?.email || "—"}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 font-bold block">Phone</span>
                      <span className="font-bold text-gray-800 dark:text-white">{selectedPayment.student?.tel || "—"}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 font-bold block">Department</span>
                      <span className="font-bold text-blue-600 dark:text-blue-400 capitalize">{selectedPayment.student?.department || "General"}</span>
                    </div>
                  </div>
                </div>

                {/* Academic Enrollment Info */}
                <div className="space-y-2">
                  <h4 className="text-[11px] font-black uppercase tracking-widest text-gray-400">Enrollment & Course</h4>
                  <div className="grid grid-cols-2 gap-3 p-4 rounded-2xl bg-gray-50 dark:bg-gray-700/30 border border-gray-100 dark:border-gray-700">
                    <div className="col-span-2">
                      <span className="text-[10px] text-gray-400 font-bold block">Course Title</span>
                      <span className="font-bold text-gray-800 dark:text-white text-sm">
                        {selectedPayment.enrollment?.course?.title || "Comprehensive UTME/SSCE Prep"}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 font-bold block">Billing Cycle</span>
                      <span className="font-bold text-gray-800 dark:text-white capitalize">{selectedPayment.billing_cycle || "Monthly"}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 font-bold block">Payment Type</span>
                      <span className="font-bold text-emerald-600">{getPaymentType(selectedPayment, payments)}</span>
                    </div>
                  </div>
                </div>

                {/* Gateway Metadata */}
                <div className="space-y-2">
                  <h4 className="text-[11px] font-black uppercase tracking-widest text-gray-400">Gateway Metadata</h4>
                  <div className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-700/30 border border-gray-100 dark:border-gray-700 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-gray-400 font-bold">Gateway Reference</span>
                      <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-blue-600 dark:text-blue-400">
                        <span>{selectedPayment.gateway_reference || "N/A"}</span>
                        {selectedPayment.gateway_reference && (
                          <button
                            onClick={() => handleCopy(selectedPayment.gateway_reference, "modal-ref")}
                            className="p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded"
                          >
                            {copiedId === "modal-ref" ? (
                              <CheckIcon className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <DocumentDuplicateIcon className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-gray-400 font-bold">Payment Method</span>
                      <span className="font-bold text-gray-800 dark:text-white capitalize">{selectedPayment.payment_method || "Card"}</span>
                    </div>
                    {selectedPayment.gateway && (
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-gray-400 font-bold">Gateway / Channel</span>
                        <span className="font-bold text-gray-800 dark:text-white capitalize">
                          {selectedPayment.gateway === "complimentary" && Number(selectedPayment.amount) > 0
                            ? "Manual Staff Entry / Recovery"
                            : selectedPayment.gateway}
                        </span>
                      </div>
                    )}
                    {selectedPayment.meta?.reason && (
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] text-gray-400 font-bold">Admin Audit Note</span>
                        <span className="font-semibold text-gray-700 dark:text-gray-300 text-right max-w-[65%]">
                          {selectedPayment.meta.reason}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-gray-400 font-bold">Transaction Date</span>
                      <span className="font-bold text-gray-800 dark:text-white">
                        {new Date(selectedPayment.paid_at || selectedPayment.created_at).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>

              </div>

              {/* Modal Footer */}
              <div className="p-4 bg-gray-50 dark:bg-gray-700/40 border-t border-gray-100 dark:border-gray-700 flex items-center justify-end gap-3">
                <button
                  onClick={() => setSelectedPayment(null)}
                  className="px-5 py-2.5 rounded-xl bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 font-bold text-xs"
                >
                  Close
                </button>
              </div>

            </div>
          </div>
        )}

      </div>
    </StaffDashboardLayout>
  );
}
