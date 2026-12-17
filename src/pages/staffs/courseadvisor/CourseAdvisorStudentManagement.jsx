import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useLocation } from "react-router-dom";
import StaffDashboardLayout from "../../../components/private/staffs/DashboardLayout.jsx";
import AdminStudentViewModal from "../../../components/private/staffs/AdminStudentViewModal.jsx";
import axios from "axios";
import { 
  MagnifyingGlassIcon, 
  ChevronLeftIcon, 
  ChevronRightIcon,
  UserGroupIcon as UserGroupOutline,
  CheckCircleIcon,
  NoSymbolIcon,
  EyeIcon,
  AdjustmentsHorizontalIcon,
  ChevronDownIcon,
  UserPlusIcon,
  XMarkIcon
} from "@heroicons/react/24/outline";

export default function CourseAdvisorStudentManagement() {
  const location = useLocation();

  const queryParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const initialAssignedFilter = queryParams.get("filter") === "assigned";

  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("All");
  const [isAssignedOnly, setIsAssignedOnly] = useState(initialAssignedFilter);

  // Extract logged-in staff information
  const storedStaff = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("staff_info")) || {};
    } catch {
      return {};
    }
  }, []);

  const currentStaffId = storedStaff.id;
  const currentStaffDisplayId = storedStaff.staff_id; // e.g. "TC26070009"
  const advisorName = (storedStaff.firstname && storedStaff.surname)
    ? `${storedStaff.firstname} ${storedStaff.surname}`.trim()
    : storedStaff.name || "Advisor";

  const [stats, setStats] = useState([
    { 
      label: "Total Students", 
      value: 0, 
      subLabel: "+0 new", 
      icon: UserGroupOutline, 
      color: "text-[#0F2843]", 
      bg: "bg-blue-50/50",
      counterColor: "bg-white border-gray-100 text-gray-400"
    },
    { 
      label: "Active Students", 
      value: 0, 
      subLabel: "Paid", 
      icon: CheckCircleIcon, 
      color: "text-[#22C55E]", 
      bg: "bg-green-50/50",
      counterColor: "bg-white border-green-100 text-[#22C55E]"
    },
    { 
      label: "Inactive Students", 
      value: 0, 
      subLabel: "Unpaid", 
      icon: UserGroupOutline, 
      color: "text-[#EF4444]", 
      bg: "bg-red-50/50",
      counterColor: "bg-white border-red-100 text-[#EF4444]"
    },
    { 
      label: "Suspended", 
      value: 0, 
      subLabel: "", 
      icon: NoSymbolIcon, 
      color: "text-[#F59E0B]", 
      bg: "bg-orange-50/50",
      counterColor: "bg-white border-orange-100 text-[#F59E0B]"
    },
  ]);

  const API_BASE_URL = process.env.REACT_APP_API_URL || "http://tutorialcenter-back.test" || "http://localhost:8000";
  const token = localStorage.getItem("staff_token");

  // Check if a student is assigned to the currently logged in advisor
  const isStudentAssignedToMe = useCallback((student) => {
    if (!student || !student.advisors || !Array.isArray(student.advisors)) return false;
    return student.advisors.some(adv => {
      if (currentStaffId && Number(adv.id) === Number(currentStaffId)) return true;
      if (currentStaffDisplayId && adv.staff_id === currentStaffDisplayId) return true;
      if (storedStaff.email && adv.email && adv.email.toLowerCase() === storedStaff.email.toLowerCase()) return true;
      return false;
    });
  }, [currentStaffId, currentStaffDisplayId, storedStaff.email]);

  const getLatestCourse = useCallback((student) => {
    const payments = student.payments || [];
    if (payments.length > 0) {
       // Filter for successful payments that have an enrollment end_date, sort by created_at descending
       const sortedPayments = [...payments]
         .filter(p => p.status === 'successful' && p.enrollment && p.enrollment.end_date)
         .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
       
       if (sortedPayments.length > 0) {
          const latestPayment = sortedPayments[0];
          return {
             status: latestPayment.enrollment.status || 'active',
             end_date: latestPayment.enrollment.end_date,
             start_date: latestPayment.enrollment.start_date
          };
       }
    }

    const studentInfo = Array.isArray(student?.information) ? student.information[0] : (student?.information || {});
    const courses = student?.courses || student?.course_enrollments || studentInfo?.courses || studentInfo?.course_enrollments || [];
    
    if (!courses || courses.length === 0) return null;
    
    return [...courses].sort((a, b) => {
       const dateA = new Date(a.end_date || 0);
       const dateB = new Date(b.end_date || 0);
       return dateB - dateA;
    })[0];
  }, []);

  const isStudentActive = useCallback((student) => {
    // If backend computed is_active is boolean, prioritize it
    if (typeof student?.is_active === "boolean") {
      return student.is_active;
    }

    const payments = student?.payments || [];
    const courses = student?.courses || student?.course_enrollments || [];
    const now = new Date();

    // Active student means student who has paid and their payment has not expired (payment is still on)
    const hasUnexpiredPayment = payments.some((p) => {
      const status = (p.status || "").toLowerCase();
      if (status !== "successful" && status !== "paid") return false;

      const paidAtStr = p.paid_at || p.created_at;
      if (!paidAtStr) return false;

      const cycle = (p.billing_cycle || "monthly").toLowerCase();
      const days =
        cycle === "weekly"
          ? 7
          : cycle === "quarterly"
          ? 90
          : cycle === "semi_annual"
          ? 180
          : cycle === "annual"
          ? 365
          : 30;

      const expiry = new Date(new Date(paidAtStr).getTime() + days * 24 * 60 * 60 * 1000);
      const ce = courses.find((c) => Number(c.id) === Number(p.course_enrollment_id));
      const ceEnd = ce?.end_date ? new Date(ce.end_date) : null;

      return (ceEnd && ceEnd >= now) || expiry >= now;
    });

    if (hasUnexpiredPayment) return true;

    const hasActiveCourse = courses.some(
      (c) =>
        (c.status === "active" || c.enrollment_status === "active") &&
        c.end_date &&
        new Date(c.end_date) >= now
    );
    const hasSuccessfulPayment = payments.some(
      (p) => p.status === "successful" || p.status === "paid"
    );

    return hasActiveCourse && hasSuccessfulPayment;
  }, []);

  const isStudentSuspended = useCallback((student) => {
    return student.banned === 1 || 
      student.account_status === "suspended" || 
      student.deleted_at != null || 
      student.information?.deleted_at != null || 
      (Array.isArray(student.information) && student.information[0]?.deleted_at != null);
  }, []);

  const getStudentStatusInfo = useCallback((student) => {
    if (isStudentSuspended(student)) {
      return { label: "Suspended", badgeClass: "text-[#EF4444]" };
    }
    if (isStudentActive(student)) {
      return { label: "Active", badgeClass: "text-[#22C55E]" };
    }
    const courses = student?.courses || student?.course_enrollments || [];
    const payments = student?.payments || [];
    const isTerminated = courses.some(c => c.status === 'terminated' || c.status === 'expired') || student?.enrollment_status === 'terminated';
    if (isTerminated) {
      return { label: "Terminated", badgeClass: "text-[#EF4444]" };
    }
    const hasPending = courses.some(c => c.status === 'pending' || c.enrollment_status === 'pending') || 
      payments.some(p => p.status === 'pending') || 
      student?.enrollment_status === 'pending_approval';
    if (hasPending) {
      return { label: "Pending Payment", badgeClass: "text-[#F59E0B]" };
    }
    return { label: "Inactive", badgeClass: "text-gray-500" };
  }, [isStudentSuspended, isStudentActive]);

  // Count assigned students
  const assignedCount = useMemo(() => {
    return students.filter(s => isStudentAssignedToMe(s)).length;
  }, [students, isStudentAssignedToMe]);

  const calculateStats = useCallback((allStudents, assignedOnly = false) => {
    const targetPool = assignedOnly 
      ? allStudents.filter(s => isStudentAssignedToMe(s)) 
      : allStudents;

    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    const newStudentsThisMonth = targetPool.filter(s => {
      if (!s.created_at) return false;
      const date = new Date(s.created_at);
      return date.getMonth() === currentMonth && date.getFullYear() === currentYear;
    });

    const suspendedCount = targetPool.filter(s => isStudentSuspended(s)).length;
    const activeCount = targetPool.filter(s => isStudentActive(s) && !isStudentSuspended(s)).length;
    const inactiveCount = targetPool.filter(s => !isStudentActive(s) && !isStudentSuspended(s)).length;

    const myAssignedCount = allStudents.filter(s => isStudentAssignedToMe(s)).length;

    setStats([
      { 
        label: assignedOnly ? "Assigned Students" : "Total Students", 
        value: targetPool.length, 
        subLabel: assignedOnly 
          ? `${targetPool.length} to you` 
          : `+${newStudentsThisMonth.length} new • ${myAssignedCount} assigned`,
        icon: UserGroupOutline, 
        color: "text-[#0F2843]", 
        bg: "bg-blue-50/50",
        counterColor: "bg-white border-gray-100 text-gray-400"
      },
      { 
        label: "Active Students", 
        value: activeCount, 
        subLabel: "Active",
        icon: CheckCircleIcon, 
        color: "text-[#22C55E]", 
        bg: "bg-green-50/50",
        counterColor: "bg-white border-green-100 text-[#22C55E]"
      },
      { 
        label: "Inactive Students", 
        value: inactiveCount, 
        subLabel: "Inactive",
        icon: UserGroupOutline, 
        color: "text-[#EF4444]", 
        bg: "bg-red-50/50",
        counterColor: "bg-white border-red-100 text-[#EF4444]"
      },
      { 
        label: "Suspended", 
        value: suspendedCount, 
        subLabel: "Suspended",
        icon: NoSymbolIcon, 
        color: "text-[#F59E0B]", 
        bg: "bg-orange-50/50",
        counterColor: "bg-white border-orange-100 text-[#F59E0B]"
      },
    ]);
  }, [isStudentActive, isStudentSuspended, isStudentAssignedToMe]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const config = {
        headers: { 
          "Authorization": `Bearer ${token}`,
          "Accept": "application/json"
        }
      };

      // High-speed pruned endpoint call
      const studentsRes = await axios.get(`${API_BASE_URL}/api/advisor/students/all`, config);
      const fetchedStudents = studentsRes.data?.students || studentsRes.data?.data || [];
      const studentsArray = Array.isArray(fetchedStudents) ? fetchedStudents : [];

      // Sort newest to oldest by registration date (created_at desc), falling back to id desc
      studentsArray.sort((a, b) => {
        const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
        if (timeB !== timeA) return timeB - timeA;
        return (Number(b.id) || 0) - (Number(a.id) || 0);
      });
      
      setStudents(studentsArray);
      calculateStats(studentsArray, isAssignedOnly);
    } catch (error) {
      console.error("Failed to fetch students:", error);
      setStudents([]);
    } finally {
      setLoading(false);
    }
  }, [API_BASE_URL, token, calculateStats, isAssignedOnly]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Recalculate stats when toggle changes
  useEffect(() => {
    if (students.length > 0) {
      calculateStats(students, isAssignedOnly);
    }
  }, [isAssignedOnly, students, calculateStats]);

  const handleOpenModal = (studentId) => {
    setSelectedStudentId(studentId);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedStudentId(null);
  };

  // Filter students based on Assigned toggle, active status tab, and search query
  const filteredStudents = students.filter(student => {
    if (isAssignedOnly && !isStudentAssignedToMe(student)) {
      return false;
    }

    const suspended = isStudentSuspended(student);
    const active = isStudentActive(student);

    let include = true;
    if (activeTab === "Active Students") {
       include = active && !suspended;
    } else if (activeTab === "Inactive Students") {
       include = !active && !suspended;
    } else if (activeTab === "Suspended") {
       include = suspended;
    }

    if (!include) return false;

    const fullName = `${student.firstname || ''} ${student.surname || ''}`.toLowerCase();
    const query = searchQuery.toLowerCase();
    const enrollmentCode = (student.enrollment_code || '').toLowerCase();
    return fullName.includes(query) || 
      (student.email && student.email.toLowerCase().includes(query)) ||
      enrollmentCode.includes(query);
  });

  // Pagination
  const itemsPerPage = 10;
  const totalPages = Math.ceil(filteredStudents.length / itemsPerPage) || 1;
  const currentStudents = filteredStudents.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <StaffDashboardLayout pagetitle="STUDENT MANAGEMENT">
      <div className="flex flex-col gap-8">
        
        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mt-4">
          {stats.map((stat, idx) => {
            const isActiveTab = activeTab === stat.label;
            
            let ringClass = "";
            if (isActiveTab) {
              if (stat.label === "Active Students") ringClass = "ring-2 ring-green-400 shadow-[0_0_15px_rgba(34,197,94,0.3)]";
              else if (stat.label === "Inactive Students") ringClass = "ring-2 ring-red-400 shadow-[0_0_15px_rgba(239,68,68,0.3)]";
              else if (stat.label === "Suspended") ringClass = "ring-2 ring-orange-400 shadow-[0_0_15px_rgba(245,158,11,0.3)]";
              else ringClass = "ring-2 ring-[#0F2843] shadow-[0_0_15px_rgba(15,40,67,0.3)]";
            }

            return (
            <div 
              key={idx} 
              onClick={() => setActiveTab(isActiveTab ? "All" : stat.label)}
              className={`bg-white dark:bg-gray-800/80 p-6 rounded-3xl border border-gray-50 dark:border-gray-700/50 flex flex-col justify-between h-44 transition-all cursor-pointer hover:translate-y-[-2px] ${ringClass} ${!isActiveTab && "shadow-[0_4px_20px_rgba(0,0,0,0.03)]"}`}
            >
               <div className="flex justify-between items-start">
                  <div className={`p-3.5 rounded-2xl ${stat.bg} ${stat.color}`}>
                     <stat.icon className="w-6 h-6" />
                  </div>
                  {stat.subLabel && (
                    <span className={`text-[10px] font-bold px-3 py-1.5 rounded-xl border ${stat.counterColor} shadow-sm uppercase tracking-wider`}>
                      {stat.subLabel}
                    </span>
                  )}
               </div>
               <div>
                  <p className="text-[13px] font-bold text-gray-400 mb-1">{stat.label}</p>
                  <h3 className="text-4xl font-black text-[#0F2843] dark:text-white">{stat.value}</h3>
               </div>
            </div>
          )})}
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
           {/* Search and Filters */}
           <div className="flex items-center gap-4 w-full md:w-auto flex-1">
              <button 
                onClick={() => {
                  // Toggle assigned filter on icon click
                  setIsAssignedOnly(prev => !prev);
                  setCurrentPage(1);
                }}
                title={isAssignedOnly ? "Show All Students" : "Show Assigned Students"}
                className={`p-3.5 rounded-2xl shadow-sm border transition-all ${
                  isAssignedOnly
                    ? "bg-[#09314F] text-[#BB9E7F] border-[#BB9E7F]/40"
                    : "bg-white dark:bg-gray-800 border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300"
                }`}
              >
                 <AdjustmentsHorizontalIcon className="w-6 h-6" />
              </button>
              <div className="relative flex-1 max-w-lg">
                 <MagnifyingGlassIcon className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                 <input 
                   type="text" 
                   value={searchQuery}
                   onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                   placeholder={isAssignedOnly ? "Search your assigned advisees..." : "Search by name, email, code..."}
                   className="w-full pl-14 pr-6 py-4 bg-white dark:bg-gray-800 rounded-2xl border-none shadow-[0_4px_15px_rgba(0,0,0,0.02)] focus:ring-2 focus:ring-[#BB9E7F] text-sm font-medium text-gray-900 dark:text-white placeholder-gray-300 dark:placeholder-gray-500" 
                 />
              </div>
           </div>

           {/* ASSIGNED STUDENTS ACTION BUTTON (Mirrors the Admin "Create Student" button position) */}
           <button
             type="button"
             onClick={() => {
               setIsAssignedOnly(prev => !prev);
               setCurrentPage(1);
             }}
             className={`flex items-center gap-2.5 px-5 py-3.5 rounded-2xl font-black text-xs uppercase tracking-widest transition-all shadow-lg flex-shrink-0 active:scale-[0.98] ${
               isAssignedOnly
                 ? "bg-gradient-to-r from-[#09314F] to-[#BB9E7F] text-white ring-2 ring-[#BB9E7F] shadow-[0_4px_20px_rgba(187,158,127,0.35)]"
                 : "bg-gradient-to-r from-[#09314F] to-[#BB9E7F] text-white hover:opacity-95"
             }`}
           >
             <UserGroupOutline className={`w-5 h-5 ${isAssignedOnly ? "text-[#BB9E7F]" : "text-white"}`} />
             <span>Assigned Students</span>
             <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black tracking-normal transition-all ${
               isAssignedOnly
                 ? "bg-[#BB9E7F] text-white shadow-inner"
                 : "bg-white/20 text-white"
             }`}>
               {assignedCount}
             </span>
             {isAssignedOnly && (
               <span className="text-[10px] lowercase tracking-normal text-[#BB9E7F] bg-white/10 px-1.5 py-0.5 rounded-md font-semibold hidden lg:inline">
                 active
               </span>
             )}
           </button>

           {/* Simple pagination arrows */}
           <div className="flex items-center gap-3">
              <button 
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
                className="w-10 h-10 flex items-center justify-center bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-50 dark:border-gray-700 disabled:opacity-30 transition-all hover:bg-gray-50 dark:hover:bg-gray-700"
              >
                 <ChevronLeftIcon className="w-5 h-5 text-gray-400" />
              </button>
              <button 
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                disabled={currentPage === totalPages}
                className="w-10 h-10 flex items-center justify-center bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-50 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-30 transition-all"
              >
                 <ChevronRightIcon className="w-5 h-5 text-[#0F2843] dark:text-gray-400" />
              </button>
           </div>
        </div>

        {/* ACTIVE FILTER NOTICE BANNER */}
        {isAssignedOnly && (
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 bg-[#BB9E7F]/10 dark:bg-[#BB9E7F]/15 border border-[#BB9E7F]/30 rounded-2xl animate-in fade-in slide-in-from-top-1">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#09314F] text-[#BB9E7F] flex items-center justify-center font-black shadow-sm shrink-0">
                <UserGroupOutline className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-black text-[#0F2843] dark:text-white uppercase tracking-wider">
                  Viewing Advisees Assigned to You ({advisorName})
                </p>
                <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400">
                  Showing {filteredStudents.length} of {assignedCount} assigned student{assignedCount === 1 ? '' : 's'} matching current filters
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsAssignedOnly(false);
                setCurrentPage(1);
              }}
              className="text-xs font-bold text-[#09314F] dark:text-[#BB9E7F] hover:underline px-3 py-1.5 rounded-xl bg-white dark:bg-gray-800 shadow-sm border border-gray-100 dark:border-gray-700 transition-all flex items-center gap-1.5 self-end sm:self-auto"
            >
              <XMarkIcon className="w-3.5 h-3.5" />
              <span>Show All Students</span>
            </button>
          </div>
        )}

        {/* Students Table Section */}
        <div className="space-y-4">
           {/* Custom Table Header */}
           <div className="grid grid-cols-6 items-center bg-[#BB9E7F] px-8 py-5 rounded-2xl text-white font-black text-[13px] uppercase tracking-widest shadow-lg">
              <div>Name</div>
              <div className="text-center">Status</div>
              <div className="text-center">Email</div>
              { (activeTab === "Active Students" || activeTab === "Inactive Students") ? (
                <div className="text-center">Expiry Date</div>
              ) : (
                <div className="text-center">Phone Number</div>
              )}
              <div className="text-center">Actions</div>
              <div className="text-center"></div>
           </div>

           {/* Students Rows List */}
           <div className="flex flex-col gap-4 min-h-[400px]">
              {loading ? (
                <div className="flex-1 flex items-center justify-center">
                  <div className="w-10 h-10 border-4 border-[#0F2843]/20 border-t-[#0F2843] rounded-full animate-spin"></div>
                </div>
              ) : currentStudents.length > 0 ? (
                currentStudents.map((student, idx) => {
                  const isSuspended = student.banned === 1 || 
                                      student.account_status === "suspended" || 
                                      student.deleted_at != null || 
                                      student.information?.deleted_at != null || 
                                      (Array.isArray(student.information) && student.information[0]?.deleted_at != null);

                  const displayName = (student.firstname && student.surname)
                    ? `${student.firstname} ${student.surname}`.trim() 
                    : student.username || "Unknown Student";

                  const isAssignedToMe = isStudentAssignedToMe(student);

                  return (
                  <div 
                    key={student.id || idx} 
                    className={`grid grid-cols-6 items-center bg-white dark:bg-gray-800 px-8 py-5 rounded-2xl shadow-[0_4px_12px_rgba(0,0,0,0.02)] border border-gray-50 dark:border-gray-700 hover:shadow-xl transition-all group animate-in fade-in slide-in-from-bottom-2 ${isSuspended ? "opacity-60 grayscale-[0.5]" : ""}`}
                  >
                     {/* Name Column with Avatar & Assigned Badge */}
                     <div className="flex items-center gap-4 col-span-1">
                        <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-[#BB9E7F]/30 group-hover:border-[#BB9E7F] transition-all bg-gray-100 dark:bg-gray-700 flex-shrink-0 flex items-center justify-center">
                           {student.profile_picture ? (
                             <img 
                               src={`${API_BASE_URL}/storage/${student.profile_picture}`} 
                               className="w-full h-full object-cover" 
                               alt={displayName} 
                             />
                           ) : (
                             <span className="font-black text-[#0F2843] dark:text-white text-sm">
                               {displayName?.[0]?.toUpperCase() || "S"}
                             </span>
                           )}
                        </div>
                        <div className="flex flex-col min-w-0">
                           <span className="font-black text-[#0F2843] dark:text-white text-sm truncate">{displayName}</span>
                           {isAssignedToMe && (
                             <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-purple-700 dark:text-purple-300 mt-0.5">
                               <span className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-pulse"></span>
                               Assigned to You
                             </span>
                           )}
                        </div>
                     </div>
                     
                     {/* Data Columns */}
                     <div className="text-center font-black text-[13px] tracking-tight uppercase">
                       {(() => {
                         const status = getStudentStatusInfo(student);
                         return <span className={status.badgeClass}>{status.label}</span>;
                       })()}
                     </div>
                     <div className="text-center text-gray-500 font-bold text-[13px] truncate">{student.email || "—"}</div>
                     
                     { (activeTab === "Active Students" || activeTab === "Inactive Students") ? (
                       <div className="text-center text-gray-700 dark:text-gray-300 font-bold text-[13px]">
                         {(() => {
                            const latest = getLatestCourse(student);
                            if (!latest || !latest.end_date) return "N/A";
                            return new Date(latest.end_date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
                         })()}
                       </div>
                     ) : (
                       <div className="text-center text-[#BB9E7F] font-black text-sm">{student.tel || student.guardian?.tel || "—"}</div>
                     )}

                     {/* Actions Column */}
                     <div className="text-center">
                        <button 
                          type="button"
                          onClick={() => handleOpenModal(student.id)}
                          title="View Profile Details"
                          aria-label="View Profile Details"
                          className="p-2.5 bg-gray-50 dark:bg-gray-700 text-gray-400 hover:text-[#0F2843] dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-600 rounded-xl transition-all active:scale-95 cursor-pointer"
                        >
                           <EyeIcon className="w-5 h-5" />
                        </button>
                     </div>
                     <div className="text-center"></div>
                  </div>
                )})
              ) : (
                /* Empty Placeholder */
                <div className="flex-1 flex flex-col items-center justify-center bg-white/40 dark:bg-gray-800/40 rounded-[32px] border-2 border-dashed border-gray-200 dark:border-gray-700 p-12">
                   <div className="w-20 h-20 bg-gray-100 dark:bg-gray-700 rounded-full flex items-center justify-center mb-6">
                      <UserPlusIcon className="w-10 h-10 text-gray-300" />
                   </div>
                   <h3 className="text-2xl font-black text-gray-500 dark:text-gray-300 mb-2">
                     {isAssignedOnly ? "No Assigned Students Found" : "No Students Found"}
                   </h3>
                   <p className="text-gray-400 text-sm font-medium text-center max-w-sm leading-relaxed mb-4">
                      {searchQuery 
                        ? `No student matches "${searchQuery}". Try a different search.` 
                        : isAssignedOnly
                          ? "You currently have no students assigned to you by administrators."
                          : "No students are currently registered in the system."}
                   </p>
                   {isAssignedOnly && (
                     <button
                       type="button"
                       onClick={() => {
                         setIsAssignedOnly(false);
                         setSearchQuery("");
                       }}
                       className="px-5 py-2.5 bg-[#09314F] text-white rounded-xl text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-all"
                     >
                       Show All Students
                     </button>
                   )}
                </div>
              )}
           </div>
        </div>

        {/* Detailed Pagination Footer */}
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-6 py-6 border-t border-gray-100">
           {/* Page Numbers */}
           <div className="flex items-center gap-2">
              <button 
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
                className="w-12 h-12 flex items-center justify-center rounded-xl bg-white dark:bg-gray-800 shadow-sm hover:translate-y-[-2px] disabled:opacity-30 transition-all border border-gray-50 dark:border-gray-700"
              >
                 <ChevronLeftIcon className="w-5 h-5 text-gray-400" />
              </button>
              
              {/* Dynamic Page Buttons */}
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => {
                 if (totalPages > 5) {
                   if (page !== 1 && page !== totalPages && Math.abs(page - currentPage) > 1) {
                     if (page === 2 || page === totalPages - 1) return <span key={page} className="px-2 text-gray-400 font-bold">...</span>;
                     return null;
                   }
                 }
                 return (
                <button 
                  key={page}
                  onClick={() => setCurrentPage(page)}
                  className={`w-12 h-12 rounded-xl font-black text-sm transition-all hover:translate-y-[-2px] ${
                    page === currentPage 
                      ? "bg-[#BB9E7F] text-white shadow-lg scale-105" 
                      : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 shadow-sm border border-gray-50 dark:border-gray-700 hover:border-[#BB9E7F]/30"
                  }`}
                >
                  {page}
                </button>
              )})}

              <button 
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                disabled={currentPage === totalPages}
                className="w-12 h-12 flex items-center justify-center rounded-xl bg-white dark:bg-gray-800 shadow-sm hover:translate-y-[-2px] disabled:opacity-30 transition-all border border-gray-50 dark:border-gray-700"
              >
                 <ChevronRightIcon className="w-5 h-5 text-[#0F2843] dark:text-gray-400" />
              </button>
           </div>

           {/* Rows per page selector */}
           <div className="flex items-center gap-4 opacity-70">
              <div className="bg-white dark:bg-gray-800 px-5 py-3.5 rounded-2xl shadow-sm border border-gray-50 dark:border-gray-700 flex items-center gap-3 transition-all group">
                 <span className="font-black text-[#0F2843] dark:text-white text-sm">10</span>
                 <ChevronDownIcon className="w-5 h-5 text-gray-300" />
              </div>
              <span className="text-sm font-black text-gray-400 uppercase tracking-widest">/ page</span>
           </div>
        </div>
      </div>
      
      {isModalOpen && selectedStudentId && (
        <AdminStudentViewModal 
          studentId={selectedStudentId}
          onClose={handleCloseModal}
          onUpdate={fetchData}
        />
      )}
    </StaffDashboardLayout>
  );
}
