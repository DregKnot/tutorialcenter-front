import React from "react";
import { render, screen } from "@testing-library/react";
import axios from "axios";
import StudentAchievements from "./StudentAchievements";

const mockNavigate = jest.fn();

jest.mock(
  "react-router-dom",
  () => ({
    useNavigate: () => mockNavigate,
  }),
  { virtual: true }
);

jest.mock("../../components/private/Students/DashboardLayout", () => {
  return function MockLayout({ children }) {
    return <div data-testid="student-layout">{children}</div>;
  };
});

jest.mock("../../components/common/badges/AchievementVisualRenderer", () => ({
  __esModule: true,
  default: () => <span data-testid="badge-visual" />,
  getAchievementCondition: () => "Condition",
}));

jest.mock("../../context/AchievementContext", () => ({
  useAchievement: () => ({ triggerCelebration: jest.fn() }),
}));

jest.mock("lucide-react", () => ({
  Trophy: () => <span />,
  Sparkles: () => <span />,
  Flame: () => <span />,
  Target: () => <span />,
  Clock: () => <span />,
  CheckCircle2: () => <span />,
  Lock: () => <span />,
  Unlock: () => <span />,
  Search: () => <span />,
  X: () => <span />,
}));

jest.mock("axios", () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
  },
  get: jest.fn(),
}));

describe("StudentAchievements progress counters", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.setItem("student_token", "stu-tok");
  });

  test("renders backend progress counters using real field names", async () => {
    axios.get.mockImplementation((url) => {
      if (url.includes("/api/students/achievements/progress")) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              practice: { eligible_answers: 42 },
              streak: { current_streak_days: 5, best_streak_days: 9 },
              time_investment: { active_hours: 1.5 },
            },
          },
        });
      }
      if (url.includes("/api/students/streak")) {
        return Promise.reject(new Error("fallback to progress streak"));
      }
      return Promise.resolve({ data: { success: true, data: {} } });
    });

    render(<StudentAchievements />);

    expect(await screen.findByText("42")).toBeInTheDocument();
    expect(screen.getByText("5").closest("div")).toHaveTextContent(/5\s*Days/i);
    expect(screen.getByText(/Max record:\s*9\s*days/i)).toBeInTheDocument();
    expect(screen.getByText("1.5").closest("div")).toHaveTextContent(/1\.5\s*Hours/i);
  });

  test("preserves genuine zero counters instead of rendering dashes", async () => {
    axios.get.mockImplementation((url) => {
      if (url.includes("/api/students/achievements/progress")) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              practice: { eligible_answers: 0 },
              streak: { current_streak_days: 0, best_streak_days: 0 },
              time_investment: { active_hours: 0 },
            },
          },
        });
      }
      if (url.includes("/api/students/streak")) {
        return Promise.resolve({
          data: { success: true, data: { ongoing_streak: 0, max_streak: 0 } },
        });
      }
      return Promise.resolve({ data: { success: true, data: {} } });
    });

    render(<StudentAchievements />);

    expect(await screen.findByText(/Max record:\s*0\s*days/i)).toBeInTheDocument();
    expect(screen.getByText("Days").closest("div")).toHaveTextContent(/0\s*Days/i);
    expect(screen.getByText("Hours").closest("div")).toHaveTextContent(/0\s*Hours/i);
    expect(screen.getByText("Questions Answered").previousElementSibling).toHaveTextContent("0");
    expect(screen.queryByText("—")).not.toBeInTheDocument();
  });

  test("renders em-dash when progress and streak endpoints are unavailable", async () => {
    axios.get.mockImplementation((url) => {
      if (url.includes("/api/students/achievements/progress") || url.includes("/api/students/streak")) {
        return Promise.reject(new Error("Network error"));
      }
      return Promise.resolve({ data: { success: true, data: {} } });
    });

    render(<StudentAchievements />);

    const dashes = await screen.findAllByText(/—/);
    expect(dashes.length).toBeGreaterThanOrEqual(4);
  });
});
