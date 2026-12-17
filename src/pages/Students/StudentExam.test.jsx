import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import axios from "axios";
import StudentExam from "./StudentExam.jsx";

const mockLocation = { state: null, pathname: "/student/exams" };
const mockNavigate = jest.fn();

jest.mock("react-router-dom", () => ({
  useLocation: () => mockLocation,
  useNavigate: () => mockNavigate,
}), { virtual: true });

jest.mock("../../context/AuthContext", () => ({
  useAuth: () => ({ token: "test-token" }),
}));

jest.mock("../../components/private/Students/DashboardLayout.jsx", () => {
  return function MockDashboardLayout({ children }) {
    return <div data-testid="dashboard-layout">{children}</div>;
  };
});

jest.mock("@iconify/react", () => ({
  Icon: () => null,
}));

jest.mock("../../components/private/Students/StudentsExamFlow/ExamInterface.jsx", () => {
  return function MockExamInterface() {
    return <div data-testid="exam-interface" />;
  };
});

jest.mock("../../components/private/Students/StudentsExamFlow/ExamHistory.jsx", () => {
  return function MockExamHistory() {
    return <div data-testid="exam-history" />;
  };
});

jest.mock("../../components/private/Students/StudentsExamFlow/StreakFire.jsx", () => ({
  StreakFire: () => null,
  getStreakFlameStyles: () => ({}),
  calculatePracticeStreak: () => 0,
}));

jest.mock("../../components/private/Students/StudentsExamFlow/StreakLightning.jsx", () => ({
  StreakLightning: () => null,
  getStreakLightningStyles: () => ({}),
}));

jest.mock("axios", () => ({
  get: jest.fn(),
  post: jest.fn(),
}));

const jambCourseBase = (subjects) => ({
  id: 1,
  course_id: 1,
  title: "JAMB",
  status: "active",
  course: { id: 1, title: "JAMB", subjects },
  subjects,
});

const waecCourse = {
  id: 2,
  course_id: 2,
  title: "WAEC",
  status: "active",
  course: {
    id: 2,
    title: "WAEC",
    subjects: [{ id: 201, name: "English Language" }],
  },
  subjects: [{ id: 201, name: "English Language" }],
};

function setupAxios({ courses, availableExams }) {
  axios.get.mockImplementation((url) => {
    if (url.includes("/api/students/courses")) {
      return Promise.resolve({ data: { courses } });
    }
    if (url.includes("/api/students/exams/available")) {
      return Promise.resolve({ data: { data: availableExams } });
    }
    if (url.includes("/api/students/payments")) {
      return Promise.resolve({ data: { payments: [] } });
    }
    if (url.includes("/api/students/exams/results/history")) {
      return Promise.resolve({ data: { data: [] } });
    }
    return Promise.resolve({ data: {} });
  });

  axios.post.mockImplementation(() =>
    Promise.resolve({ data: { success: true, attempt: { id: 999 } } })
  );
}

describe("StudentExam JAMB registered subject selection", () => {
  jest.setTimeout(15000);

  beforeEach(() => {
    jest.clearAllMocks();
    window.HTMLElement.prototype.scrollIntoView = jest.fn();
  });

  test("renders only registered JAMB subjects (no fake or locked Use of English) and launches selected 4", async () => {
    const subjects = [
      { id: 10, name: "Mathematics", banner: "subject_banners/math.jpg" },
      { id: 11, name: "Biology" },
      { id: 12, name: "Chemistry" },
      { id: 13, name: "Agricultural Science" },
    ];
    const availableExams = [
      { id: 1001, exam_year_id: 1001, year: 2024, subject_id: 10, subject: subjects[0], exam_body: { course_id: 1 } },
      { id: 1002, exam_year_id: 1002, year: 2024, subject_id: 11, subject: subjects[1], exam_body: { course_id: 1 } },
      { id: 1003, exam_year_id: 1003, year: 2024, subject_id: 12, subject: subjects[2], exam_body: { course_id: 1 } },
      { id: 1004, exam_year_id: 1004, year: 2024, subject_id: 13, subject: subjects[3], exam_body: { course_id: 1 } },
    ];
    setupAxios({ courses: [jambCourseBase(subjects), waecCourse], availableExams });

    render(<StudentExam />);

    const jambHeading = await screen.findByText("JAMB");
    fireEvent.click(jambHeading);

    expect(screen.getByText("0 of 4 selected")).toBeInTheDocument();
    expect(screen.queryByText(/Use of English/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Locked & Auto-Included/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Slot 1/i)).not.toBeInTheDocument();

    const mathBtn = screen.getByRole("button", { name: /Mathematics/i });
    const mathImg = within(mathBtn).getByAltText("Mathematics banner");
    expect(mathImg).toHaveAttribute(
      "src",
      expect.stringContaining("/storage/subject_banners/math.jpg")
    );

    fireEvent.click(screen.getByRole("button", { name: /Mathematics/i }));
    fireEvent.click(screen.getByRole("button", { name: /Biology/i }));
    fireEvent.click(screen.getByRole("button", { name: /Chemistry/i }));
    expect(screen.getByText("3 of 4 selected")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Start JAMB Practice/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Agricultural Science/i }));
    expect(screen.getByText("4 of 4 selected")).toBeInTheDocument();

    const startBtn = screen.getByRole("button", { name: /Start JAMB Practice/i });
    fireEvent.click(startBtn);

    const agreeBtn = screen.getByRole("button", { name: /I Agree & Start/i });
    fireEvent.click(agreeBtn);

    await waitFor(() => {
      expect(axios.post).toHaveBeenCalledWith(
        expect.stringContaining("/api/students/exams/start-jamb"),
        {
          exam_year_ids: [1001, 1002, 1003, 1004],
          timer: 120,
        },
        expect.any(Object)
      );
    });
  });

  test("supports fewer than 4 registered JAMB subjects without blocking", async () => {
    const subjects = [
      { id: 20, name: "Physics" },
      { id: 21, name: "Chemistry" },
    ];
    const availableExams = [
      { id: 2001, exam_year_id: 2001, year: 2023, subject_id: 20, subject: subjects[0], exam_body: { course_id: 1 } },
      { id: 2002, exam_year_id: 2002, year: 2023, subject_id: 21, subject: subjects[1], exam_body: { course_id: 1 } },
    ];
    setupAxios({ courses: [jambCourseBase(subjects)], availableExams });

    render(<StudentExam />);

    fireEvent.click(await screen.findByText("JAMB"));
    expect(screen.getByText("0 of 2 selected")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Physics/i }));
    fireEvent.click(screen.getByRole("button", { name: /Chemistry/i }));
    expect(screen.getByText("2 of 2 selected")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Start JAMB Practice/i }));
    fireEvent.click(screen.getByRole("button", { name: /I Agree & Start/i }));

    await waitFor(() => {
      expect(axios.post).toHaveBeenCalledWith(
        expect.stringContaining("/api/students/exams/start-jamb"),
        {
          exam_year_ids: [2001, 2002],
          timer: 120,
        },
        expect.any(Object)
      );
    });
  });

  test("resets JAMB selections cleanly when switching between courses", async () => {
    const subjects = [
      { id: 30, name: "Use of English" },
      { id: 31, name: "Mathematics" },
      { id: 32, name: "Biology" },
      { id: 33, name: "Chemistry" },
      { id: 34, name: "Physics" },
    ];
    const availableExams = [
      ...subjects.map((sub, i) => ({
        id: 3000 + i,
        exam_year_id: 3000 + i,
        year: 2024,
        subject_id: sub.id,
        subject: sub,
        exam_body: { course_id: 1 },
      })),
      {
        id: 4001,
        exam_year_id: 4001,
        year: 2024,
        subject_id: 201,
        subject: { id: 201, name: "English Language" },
        exam_body: { course_id: 2 },
      },
    ];
    setupAxios({ courses: [jambCourseBase(subjects), waecCourse], availableExams });

    render(<StudentExam />);

    fireEvent.click(await screen.findByText("JAMB"));
    expect(screen.getByText("0 of 4 selected")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Mathematics/i }));
    expect(screen.getByText("1 of 4 selected")).toBeInTheDocument();

    fireEvent.click(screen.getByText("WAEC"));
    expect(screen.queryByText(/Choose your registered JAMB subjects/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("JAMB"));
    expect(screen.getByText("0 of 4 selected")).toBeInTheDocument();
  });

  test("launches a single registered JAMB subject cleanly via /start/{examYearId}", async () => {
    const subjects = [{ id: 40, name: "Physics" }];
    const availableExams = [
      { id: 4001, exam_year_id: 4001, year: 2024, subject_id: 40, subject: subjects[0], exam_body: { course_id: 1 } },
    ];
    setupAxios({ courses: [jambCourseBase(subjects)], availableExams });

    render(<StudentExam />);

    fireEvent.click(await screen.findByText("JAMB"));
    expect(screen.getByText("0 of 1 selected")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Physics/i }));
    expect(screen.getByText("1 of 1 selected")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Start JAMB Practice/i }));
    fireEvent.click(screen.getByRole("button", { name: /I Agree & Start/i }));

    await waitFor(() => {
      expect(axios.post).toHaveBeenCalledWith(
        expect.stringContaining("/api/students/exams/start/4001"),
        { timer: 120 },
        expect.any(Object)
      );
    });
  });

  test("displays pending indicator for registered JAMB subjects that have no uploaded past questions yet", async () => {
    const subjects = [
      { id: 34, name: "Use Of English" },
      { id: 36, name: "Physics" },
      { id: 37, name: "Chemistry" },
      { id: 38, name: "Biology" },
    ];
    const availableExams = [
      { id: 5001, exam_year_id: 5001, year: 2024, subject_id: 34, subject: subjects[0], exam_body: { course_id: 1 } },
      { id: 5002, exam_year_id: 5002, year: 2024, subject_id: 36, subject: subjects[1], exam_body: { course_id: 1 } },
    ];
    setupAxios({ courses: [jambCourseBase(subjects)], availableExams });

    render(<StudentExam />);

    fireEvent.click(await screen.findByText("JAMB"));
    expect(screen.getByText("0 of 2 selected")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Use Of English/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Physics/i })).toBeInTheDocument();
    expect(screen.getByText("Chemistry")).toBeInTheDocument();
    expect(screen.getByText("Biology")).toBeInTheDocument();
    expect(screen.getAllByText(/No Past Qs Yet/i)).toHaveLength(2);
  });
});
