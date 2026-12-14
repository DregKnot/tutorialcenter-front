import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { useNavigate, useParams, Link } from "react-router-dom";
import StaffDashboardLayout from "../DashboardLayout.jsx";
import { 
  BookOpenIcon,
  ChevronRightIcon,
  PencilSquareIcon,
  TrophyIcon
} from "@heroicons/react/24/outline";
import QuestionEditModal from "./QuestionEditModal";
import { getExamApiBase, getExamBasePath, canManageExams } from "../../../../utils/examAccess";
import MathRenderer from "../../../common/MathRenderer";
import { extractExplanationTextAndImage } from "../../../../utils/examImageUploader";

export default function ExamQuestionList() {
  const { bodyId, subjectId, yearId } = useParams();
  const navigate = useNavigate();
  const API_BASE_URL = process.env.REACT_APP_API_URL || "http://tutorialcenter-back.test" || "http://localhost:8000";
  const token = localStorage.getItem("staff_token");
  const examApiBase = getExamApiBase();
  const examBasePath = getExamBasePath();
  const canManage = canManageExams();

  const [questions, setQuestions] = useState([]);
  const [examBody, setExamBody] = useState(null);
  const [subject, setSubject] = useState(null);
  const [year, setYear] = useState(null);
  const [loading, setLoading] = useState(true);
  
  // Pagination State
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [perPage, setPerPage] = useState(50);
  
  // Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedQuestion, setSelectedQuestion] = useState(null);
  const [selectedPaperTypeFilter, setSelectedPaperTypeFilter] = useState("all");

  const renderPagination = (className = "") => {
    if (!(totalPages > 1 || page > 1 || questions.length > 0)) return null;
    return (
      <div className={`flex items-center justify-center gap-4 ${className}`}>
        <button
          onClick={() => setPage(p => Math.max(1, p - 1))}
          disabled={page === 1 || loading}
          className="px-6 py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl text-[#0F2843] dark:text-white font-black text-[10px] uppercase tracking-widest shadow-sm transition-all"
        >
          Previous
        </button>
        <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
          Page {page} of {totalPages}
        </span>
        <button
          onClick={() => setPage(p => Math.min(totalPages, p + 1))}
          disabled={page === totalPages || loading}
          className="px-6 py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl text-[#0F2843] dark:text-white font-black text-[10px] uppercase tracking-widest shadow-sm transition-all"
        >
          Next
        </button>
      </div>
    );
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const config = { headers: { Authorization: `Bearer ${token}` } };
      
      // Fetch Context Details via drilldown API
      console.log("[ExamQuestionList] Fetching Meta Data (Bodies, Subjects, Years)");
      const [bodiesRes, subjectsRes, yearsRes] = await Promise.all([
        axios.get(`${API_BASE_URL}${examApiBase}/exam-data/bodies`, config),
        axios.get(`${API_BASE_URL}${examApiBase}/exam-data/subjects?exam_body_id=${bodyId}`, config),
        axios.get(`${API_BASE_URL}${examApiBase}/exam-data/years?exam_body_id=${bodyId}&subject_id=${subjectId}`, config)
      ]);

      const bodies = Array.isArray(bodiesRes.data) ? bodiesRes.data : (bodiesRes.data?.exam_bodies || bodiesRes.data?.data || []);
      const currentBody = bodies.find(b => String(b.id) === String(bodyId));
      
      const subjects = Array.isArray(subjectsRes.data) ? subjectsRes.data : (subjectsRes.data?.subjects || subjectsRes.data?.data || []);
      const currentSubject = subjects.find(s => String(s.id) === String(subjectId));
      setSubject(currentSubject);

      const years = Array.isArray(yearsRes.data) ? yearsRes.data : (yearsRes.data?.data || yearsRes.data?.exam_years || []);
      const currentYear = years.find(y => String(y.id) === String(yearId));
      setYear(currentYear);
      
      let subjectImage = currentSubject?.image || currentSubject?.banner;
      if (subjectImage && !subjectImage.startsWith('http')) {
        subjectImage = `${API_BASE_URL}/storage/${subjectImage}`;
      }

      setExamBody({
        ...currentBody,
        image: subjectImage || currentBody?.image
      });

      // Fetch Questions via drilldown API with optional paper_type filter
      let questionsUrl = `${API_BASE_URL}${examApiBase}/exam-data/questions?exam_year_id=${yearId}&page=${page}`;
      if (selectedPaperTypeFilter && selectedPaperTypeFilter !== "all") {
        questionsUrl += `&paper_type=${encodeURIComponent(selectedPaperTypeFilter)}`;
      }

      console.log("[ExamQuestionList] Fetching Past Questions:", questionsUrl);
      const questionsRes = await axios.get(questionsUrl, config);
      console.log("[ExamQuestionList] Past Questions Response:", questionsRes.data);
      
      const allQuestions = questionsRes.data?.data || questionsRes.data?.questions?.data || [];
      const lastPage = questionsRes.data?.last_page || questionsRes.data?.meta?.last_page || 1;
      const limit = questionsRes.data?.per_page || questionsRes.data?.meta?.per_page || 50;
      
      setTotalPages(lastPage);
      setPerPage(limit);
      setQuestions(allQuestions);
      
    } catch (err) {
      console.error("Failed to fetch questions:", err);
    } finally {
      setLoading(false);
    }
  }, [bodyId, subjectId, yearId, page, selectedPaperTypeFilter, API_BASE_URL, token, examApiBase]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return (
    <StaffDashboardLayout pagetitle="Questions List">
      <div className="p-4 md:p-8 max-w-5xl mx-auto w-full">
        
        {/* Breadcrumb & Global Edit */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-2 text-gray-400 font-black text-[10px] uppercase tracking-[0.2em]">
            <Link to={examBasePath} className="hover:text-[#0F2843] transition-colors">BACK</Link>
            <ChevronRightIcon className="w-3 h-3" />
            <Link to={`${examBasePath}/${bodyId}/subjects`} className="hover:text-[#0F2843] transition-colors">{examBody?.name || "BODY"}</Link>
            <ChevronRightIcon className="w-3 h-3" />
            <Link to={`${examBasePath}/${bodyId}/subjects/${subjectId}/years`} className="hover:text-[#0F2843] transition-colors uppercase">{subject?.title || subject?.name || "SUBJECT"}</Link>
            <ChevronRightIcon className="w-3 h-3" />
            <span className="text-[#0F2843] dark:text-white uppercase font-black">{year?.year || "YEAR"}</span>
          </div>
          {canManage && (
            <button className="flex items-center gap-2 px-6 py-3 bg-[#0F2843] text-white rounded-xl font-black text-[10px] uppercase tracking-widest shadow-lg shadow-[#0F2843]/20 hover:scale-105 transition-all">
              <PencilSquareIcon className="w-4 h-4" />
              Edit
            </button>
          )}
        </div>

        {/* Header Banner Card */}
        <div className="bg-white dark:bg-gray-800 rounded-[32px] overflow-hidden border border-gray-100 dark:border-gray-700 shadow-sm mb-10">
          <div className="relative h-32 md:h-40">
            <img 
              src={examBody?.image || "https://images.unsplash.com/photo-1579546678183-a9c101ad2f22?q=80&w=2070&auto=format&fit=crop"} 
              className="w-full h-full object-cover"
              alt="Banner"
            />
            <div className="absolute inset-0 bg-black/20 backdrop-blur-[2px]"></div>
            <div className="absolute inset-0 p-8 flex items-center justify-between">
              <div className="flex items-center gap-6">
                <div className="w-14 h-14 bg-white/20 backdrop-blur-md rounded-2xl flex items-center justify-center border border-white/30 shadow-lg">
                  <TrophyIcon className="w-7 h-7 text-[#BB9E7F]" />
                </div>
                <div>
                  <h1 className="text-white font-black text-xl uppercase tracking-tight">Existing Questions</h1>
                  <p className="text-white/60 text-[9px] font-bold uppercase tracking-widest mt-1">Foundational Programs Questions And Answers</p>
                </div>
              </div>
              <div className="bg-[#0F2843] text-white px-5 py-3 rounded-xl font-black text-xs shadow-xl">
                {questions.length}
              </div>
            </div>
          </div>
          <div className="px-8 py-4 bg-gray-50/50 dark:bg-gray-900/50 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="px-2 py-1 bg-[#BB9E7F]/10 text-[#BB9E7F] text-[8px] font-black uppercase rounded-md tracking-tighter">YEAR</span>
              <span className="text-[#0F2843] dark:text-white font-black text-xs">{year?.year}</span>
            </div>
            {year?.has_paper_types && year?.paper_types?.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-[9px] font-black text-[#BB9E7F] uppercase tracking-wider">Variants:</span>
                <span className="text-xs font-bold text-gray-500 dark:text-gray-400">
                  {year.paper_types.join(", ")}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Questions List */}
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-4">
            <div className="w-12 h-12 border-4 border-[#BB9E7F] border-t-transparent rounded-full animate-spin"></div>
            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Loading Questions...</p>
          </div>
        ) : (
          <div className="space-y-10">
            {year?.has_paper_types && year?.paper_types?.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-2 p-1">
                <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest mr-2 shrink-0">Filter Variant:</span>
                <button
                  type="button"
                  onClick={() => { setSelectedPaperTypeFilter("all"); setPage(1); }}
                  className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                    selectedPaperTypeFilter === "all"
                      ? "bg-[#0F2843] text-white shadow-md shadow-[#0F2843]/20"
                      : "bg-white dark:bg-gray-800 text-gray-500 hover:text-gray-900 dark:hover:text-white border border-gray-200 dark:border-gray-700"
                  }`}
                >
                  All Variants
                </button>
                {year.paper_types.map((pt, pIdx) => (
                  <button
                    key={pIdx}
                    type="button"
                    onClick={() => { setSelectedPaperTypeFilter(pt); setPage(1); }}
                    className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                      selectedPaperTypeFilter === pt
                        ? "bg-[#0F2843] text-white shadow-md shadow-[#0F2843]/20"
                        : "bg-white dark:bg-gray-800 text-gray-500 hover:text-gray-900 dark:hover:text-white border border-gray-200 dark:border-gray-700"
                    }`}
                  >
                    {pt}
                  </button>
                ))}
              </div>
            )}

            {renderPagination("pb-4 border-b border-gray-200 dark:border-gray-800")}
            
            {questions.map((q, idx) => (
              <div key={q.id} className="bg-[#EDF0F3] dark:bg-gray-800/40 rounded-[32px] p-6 border border-transparent shadow-sm overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-500" style={{ animationDelay: `${idx * 100}ms` }}>
                {/* Question Card Header */}
                <div className="flex items-center justify-between mb-6 pb-6 border-b border-gray-300 dark:border-gray-700">
                  <div className="flex items-center gap-3">
                    <h3 className="text-xs font-black text-[#0F2843] dark:text-white uppercase tracking-[0.2em]">
                      Question {q.question_number || (page - 1) * perPage + idx + 1}
                    </h3>
                    {q.paper_type && (
                      <span className="px-2.5 py-0.5 rounded-lg bg-[#BB9E7F]/20 text-[#BB9E7F] font-black text-[9px] uppercase tracking-wider border border-[#BB9E7F]/30">
                        {q.paper_type}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-6">
                    <span className="text-[10px] font-black text-[#0F2843] dark:text-white uppercase tracking-widest opacity-80">
                      Answer: <span className="font-black text-[#0F2843] dark:text-white">{q.options?.find(o => o.is_correct)?.label || "N/A"}</span>
                    </span>
                    {canManage && (
                      <button 
                        onClick={() => { setSelectedQuestion(q); setIsEditModalOpen(true); }}
                        className="flex items-center gap-2 px-6 py-3 bg-[#0F2843] text-white rounded-xl font-black text-[9px] uppercase tracking-widest hover:scale-105 active:scale-95 transition-all shadow-lg shadow-[#0F2843]/20"
                      >
                        <PencilSquareIcon className="w-4 h-4" />
                        Edit
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-6">
                  {/* Group Content (If any) */}
                  {q.group && q.group.type !== 'none' && (
                    <div className="mb-8 p-6 bg-white dark:bg-gray-900/40 rounded-[24px] border border-gray-200/50 dark:border-gray-700/30 space-y-4 shadow-sm">
                      <div className="flex items-center gap-2 pb-2 border-b border-gray-100 dark:border-gray-800">
                        <span className="px-2.5 py-1 bg-[#BB9E7F]/10 text-[#BB9E7F] text-[9px] font-black uppercase rounded-md tracking-wider">
                          Group: {q.group.type.replace('_', ' ')}
                        </span>
                        {q.group.title && (
                          <span className="text-[10px] font-black text-gray-400 dark:text-gray-500 uppercase tracking-widest">
                            — {q.group.title}
                          </span>
                        )}
                      </div>
                      {q.group.image && (
                        <div className="w-full max-w-md bg-white dark:bg-gray-800 rounded-2xl p-3 shadow-sm border border-gray-100 dark:border-gray-700">
                          <img 
                            src={q.group.image.startsWith('http') ? q.group.image : `${API_BASE_URL}/storage/${q.group.image}`} 
                            alt="Group Diagram" 
                            className="w-full h-auto rounded-xl"
                          />
                        </div>
                      )}
                      <MathRenderer
                        text={q.group.content}
                        allowRichHtml
                        className="text-[13px] text-[#0F2843] dark:text-gray-300 leading-relaxed tracking-tight quill-content break-words whitespace-normal w-full overflow-hidden"
                      />
                    </div>
                  )}

                  {/* Question Main Content */}
                  <div className="space-y-6">
                     {/* Question Attachments (Images) */}
                     {q.files && q.files.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                           {q.files.map((file, fIdx) => (
                              <div key={fIdx} className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm border border-gray-100 dark:border-gray-700">
                                 <img 
                                    src={file.file_path.startsWith('http') ? file.file_path : `${API_BASE_URL}/storage/${file.file_path}`} 
                                    alt={`Attachment ${fIdx}`} 
                                    className="w-full h-auto rounded-xl"
                                 />
                                 {file.caption && (
                                    <p className="mt-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest text-center">{file.caption}</p>
                                 )}
                              </div>
                           ))}
                        </div>
                     )}

                    <MathRenderer
                      text={q.question}
                      allowRichHtml
                      className="text-[13px] text-[#0F2843] dark:text-gray-300 leading-relaxed quill-content break-words whitespace-normal w-full overflow-hidden"
                    />
                  </div>

                  {/* Options Grid - Matches Design */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-4">
                    {q.options?.map((opt) => (
                      <div 
                        key={opt.id}
                        className={`flex items-center gap-4 px-6 py-4 rounded-2xl border-2 transition-all ${
                          opt.is_correct 
                            ? "bg-[#76D287] border-[#76D287] text-white shadow-xl shadow-[#76D287]/20" 
                            : "bg-white dark:bg-gray-900 border-transparent text-[#0F2843] dark:text-gray-200"
                        }`}
                      >
                        <span className="font-black text-[12px] min-w-[20px]">{opt.label}.</span>
                        <span className="text-[12px] font-black tracking-tight">
                          <MathRenderer text={opt.option_text} className="exam-option-renderer" />
                        </span>
                      </div>
                    ))}
                  </div>

                  {q.explanation && (() => {
                    const { text: expText, imageUrl: expImageUrl } = extractExplanationTextAndImage(q.explanation);
                    if (!expText && !expImageUrl) return null;

                    const resolvedImgUrl = expImageUrl
                      ? (expImageUrl.startsWith("http://") || expImageUrl.startsWith("https://") || expImageUrl.startsWith("//")
                          ? expImageUrl
                          : `${API_BASE_URL}${expImageUrl.startsWith("/") ? "" : "/"}${expImageUrl}`)
                      : null;

                    return (
                      <div className="mt-6 p-5 bg-[#BB9E7F]/5 dark:bg-[#BB9E7F]/10 rounded-[20px] border border-[#BB9E7F]/20 space-y-3">
                        <p className="text-[10px] font-black text-[#BB9E7F] uppercase tracking-widest">Explanation</p>
                        {expText && (
                          <MathRenderer
                            text={expText}
                            allowRichHtml
                            className="text-xs text-[#0F2843] dark:text-gray-300 leading-relaxed quill-content break-words whitespace-normal w-full"
                          />
                        )}
                        {resolvedImgUrl && (
                          <div className="pt-2 flex flex-col items-start gap-1.5">
                            <span className="text-[9px] font-bold text-[#BB9E7F] uppercase tracking-wider">
                              Explanation Diagram
                            </span>
                            <img 
                              src={resolvedImgUrl} 
                              alt="Explanation diagram" 
                              className="max-h-80 max-w-full rounded-2xl border border-[#BB9E7F]/30 bg-white dark:bg-gray-800 p-2 shadow-sm object-contain"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>
            ))}

            {questions.length === 0 && (
              <div className="py-20 text-center">
                <div className="w-20 h-20 bg-gray-50 dark:bg-gray-800 rounded-[32px] flex items-center justify-center mx-auto mb-6">
                  <BookOpenIcon className="w-10 h-10 text-gray-200" />
                </div>
                <h3 className="text-xl font-black text-[#0F2843] dark:text-white uppercase">No Questions Found</h3>
                <p className="text-gray-400 text-xs font-bold mt-2 uppercase tracking-widest">
                  {canManage ? "Start by adding a question to this year" : "No past questions are currently uploaded for this year"}
                </p>
                {canManage && (
                  <button 
                    onClick={() => navigate(`${examBasePath}/question`)}
                    className="mt-8 px-8 py-4 bg-[#0F2843] text-white rounded-2xl font-black text-[11px] uppercase tracking-widest shadow-xl"
                  >
                    Create New Question
                  </button>
                )}
              </div>
            )}

            {renderPagination("mt-12")}
          </div>
        )}
      </div>

      {canManage && isEditModalOpen && selectedQuestion && (
        <QuestionEditModal 
          isOpen={isEditModalOpen}
          onClose={() => {
            setIsEditModalOpen(false);
            setSelectedQuestion(null);
          }}
          question={selectedQuestion ? { ...selectedQuestion, exam_year: year } : null}
          onSuccess={fetchData}
          existingQuestions={questions}
        />
      )}
    </StaffDashboardLayout>
  );
}
