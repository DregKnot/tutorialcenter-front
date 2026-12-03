import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import StudentLeaderboard from "./StudentLeaderboard";

const mockNavigate = jest.fn();
let mockAuthState = {
  token: "student-token",
  student: { id: 22, firstname: "Same", surname: "Name" },
};

jest.mock(
  "react-router-dom",
  () => ({
    useNavigate: () => mockNavigate,
  }),
  { virtual: true }
);

jest.mock("@iconify/react", () => ({
  Icon: () => <span data-testid="iconify-icon" />,
}));

jest.mock("../../components/private/Students/DashboardLayout.jsx", () => {
  return function MockDashboardLayout({ children }) {
    return <div data-testid="dashboard-layout">{children}</div>;
  };
});

jest.mock("../../context/AuthContext", () => ({
  useAuth: () => mockAuthState,
}));

jest.mock("axios", () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
  },
  get: jest.fn(),
}));

const makeRow = (id, rank, name = "Same Name", overrides = {}) => ({
  student_id: id,
  rank,
  name,
  profile_picture: null,
  total_correct_answers: 30,
  total_attempts: 1,
  answer_accuracy: 75,
  exam_performance: 50,
  ...overrides,
});

describe("StudentLeaderboard", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuthState = {
      token: "student-token",
      student: { id: 22, firstname: "Same", surname: "Name" },
    };
  });

  test("renders ranked standings, sticky viewer metrics, genuine 0%, null dashes, and search without shifting podium", async () => {
    axios.get.mockResolvedValueOnce({
      data: {
        viewer_status: "ranked",
        data: [
          makeRow(10, 1, "Top Champion"),
          makeRow(11, 2, "Other Winner"),
          makeRow(12, 3, "Bronze Scholar", {
            answer_accuracy: 0,
            exam_performance: 0,
          }),
          makeRow(22, 12, "Same Name"),
          makeRow(30, 13, "Incomplete Metrics", {
            answer_accuracy: null,
            exam_performance: null,
          }),
        ],
      },
    });

    render(<StudentLeaderboard />);

    expect(
      await screen.findByText(/30 pts · Accuracy: 75% · Exam: 50%/i)
    ).toBeInTheDocument();
    expect(screen.getByText("#12")).toBeInTheDocument();
    expect(screen.getByText("YOU")).toBeInTheDocument();
    expect(screen.getByText("Exam: 0%")).toBeInTheDocument();
    expect(screen.getByText("Accuracy: —")).toBeInTheDocument();
    expect(screen.getByText("Exam: —")).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/search the top 20/i), {
      target: { value: "Same Name" },
    });

    // Search filters list without displacing podium
    expect(screen.getByText("Other Winner")).toBeInTheDocument();
    expect(screen.queryByText("Incomplete Metrics")).not.toBeInTheDocument();
  });

  test("displays outside_top_20 and no_attempts viewer states cleanly", async () => {
    mockAuthState = {
      token: "student-token",
      student: { id: 99, firstname: "Outside", surname: "Viewer" },
    };

    axios.get.mockResolvedValueOnce({
      data: {
        viewer_status: "outside_top_20",
        data: [makeRow(10, 1, "Top Scholar")],
      },
    });

    const { rerender } = render(<StudentLeaderboard />);

    const outsideLabels = await screen.findAllByText("Not in the top 20");
    expect(outsideLabels.length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Top Scholar")).toBeInTheDocument();

    axios.get.mockResolvedValueOnce({
      data: {
        viewer_status: "no_attempts",
        data: [],
      },
    });

    mockAuthState = {
      token: "student-token-2",
      student: { id: 100, firstname: "Fresh", surname: "Student" },
    };
    rerender(<StudentLeaderboard />);

    expect(
      await screen.findByText("No completed practice attempts yet")
    ).toBeInTheDocument();
    const noAttemptLabels = screen.getAllByText("No completed attempts");
    expect(noAttemptLabels.length).toBeGreaterThanOrEqual(1);
  });

  test("handles fetch error with retry and shows sign-in prompt when unauthenticated", async () => {
    axios.get
      .mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValueOnce({
        data: {
          viewer_status: "no_attempts",
          data: [],
        },
      });

    const { rerender } = render(<StudentLeaderboard />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/Couldn’t load leaderboard/i);

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByText("No completed practice attempts yet")
    ).toBeInTheDocument();
    expect(axios.get).toHaveBeenCalledTimes(2);

    jest.clearAllMocks();
    mockAuthState = { token: null, student: null };
    rerender(<StudentLeaderboard />);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Sign in to see leaderboard standings."
      );
    });
    expect(axios.get).not.toHaveBeenCalled();
  });
});
