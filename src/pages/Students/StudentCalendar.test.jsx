/* eslint-disable testing-library/no-node-access */
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import axios from "axios";
import StudentCalendar from "./StudentCalendar";

const mockNavigate = jest.fn();

jest.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
}), { virtual: true });

jest.mock("axios", () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    delete: jest.fn(),
  },
  get: jest.fn(),
  post: jest.fn(),
  put: jest.fn(),
  delete: jest.fn(),
}));

// Mock Iconify Icon
jest.mock("@iconify/react", () => ({
  Icon: ({ icon, className }) => <span data-testid={`icon-${icon}`} className={className} />,
}));

// Mock AuthContext
jest.mock("../../context/AuthContext", () => ({
  useAuth: () => ({
    token: "mock-student-jwt-token",
    student: { id: 1, name: "Test Student" },
  }),
}));

// Mock DashboardLayout to render children directly without full sidebar/header overhead
jest.mock("../../components/private/Students/DashboardLayout.jsx", () => {
  return function MockDashboardLayout({ children }) {
    return <div data-testid="student-dashboard-layout">{children}</div>;
  };
});

describe("StudentCalendar Component", () => {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, "0");
  const dd = String(today.getDate()).padStart(2, "0");
  const todayStr = `${yyyy}-${mm}-${dd}`;

  const mockSessions = [
    {
      id: 101,
      title: "Advanced Physics Seminar",
      session_date: todayStr,
      starts_at: "08:00:00",
      ends_at: "23:59:59",
      class_link: "https://zoom.us/j/1234567890",
      // Crucial test case: subject is an Eloquent object from Laravel API
      subject: {
        id: 42,
        name: "Physics",
        slug: "physics",
      },
      class: {
        id: 7,
        title: "Advanced Physics Seminar",
        subject: {
          id: 42,
          name: "Physics",
        },
      },
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    axios.get.mockImplementation((url) => {
      if (url.includes("/api/students/class/schedule") || url.includes("/api/students/calendar/schedule")) {
        return Promise.resolve({
          data: {
            sessions: mockSessions,
          },
        });
      }
      return Promise.resolve({ data: {} });
    });
    axios.post.mockResolvedValue({ data: { success: true } });
  });

  test("renders calendar and displays class titles safely with object subject", async () => {
    render(<StudentCalendar />);

    await waitFor(() => {
      expect(screen.getByText("Advanced Physics Seminar")).toBeInTheDocument();
    });
  });

  test("clicking a calendar cell opens selectedDateModal and safely renders object subject name without crashing", async () => {
    render(<StudentCalendar />);

    // Wait for the session to be visible in the month grid
    await waitFor(() => {
      expect(screen.getByText("Advanced Physics Seminar")).toBeInTheDocument();
    });

    // Find the day cell containing today's date
    const dayNumber = today.getDate().toString();
    const dayElements = screen.getAllByText(dayNumber);
    const cell = dayElements[0].closest(".group") || dayElements[0].closest('[class*="cursor-pointer"]');
    expect(cell).not.toBeNull();

    // Trigger cell click (the core user trigger)
    fireEvent.click(cell);

    // The modal should open showing the date header and the subject name "Physics"
    await waitFor(() => {
      expect(screen.getByText("Physics")).toBeInTheDocument();
    });
    expect(screen.getByText(/Class Session/i)).toBeInTheDocument();
    expect(screen.getByText("Join Class Now")).toBeInTheDocument();
  });

  test("clicking Join Class Now in modal triggers attendance recording and navigates to in-web classroom", async () => {
    mockNavigate.mockClear();

    render(<StudentCalendar />);

    await waitFor(() => {
      expect(screen.getByText("Advanced Physics Seminar")).toBeInTheDocument();
    });

    const dayNumber = today.getDate().toString();
    const dayElements = screen.getAllByText(dayNumber);
    const cell = dayElements[0].closest(".group") || dayElements[0].closest('[class*="cursor-pointer"]');
    fireEvent.click(cell);

    await waitFor(() => {
      expect(screen.getByText("Join Class Now")).toBeInTheDocument();
    });

    const joinBtn = screen.getByText("Join Class Now");
    fireEvent.click(joinBtn);

    expect(mockNavigate).toHaveBeenCalledWith("/zoom/masterclass/class/101");

    expect(axios.post).toHaveBeenCalledWith(
      expect.stringContaining("/api/students/classes/attendance/join"),
      { class_session_id: 101 },
      expect.any(Object)
    );
  });

  test("closing selectedDateModal dismisses popup cleanly", async () => {
    render(<StudentCalendar />);

    await waitFor(() => {
      expect(screen.getByText("Advanced Physics Seminar")).toBeInTheDocument();
    });

    const dayNumber = today.getDate().toString();
    const dayElements = screen.getAllByText(dayNumber);
    const cell = dayElements[0].closest(".group") || dayElements[0].closest('[class*="cursor-pointer"]');
    fireEvent.click(cell);

    await waitFor(() => {
      expect(screen.getByText("Physics")).toBeInTheDocument();
    });

    const closeBtn = screen.getByText("Close");
    fireEvent.click(closeBtn);

    await waitFor(() => {
      expect(screen.queryByText("Physics")).not.toBeInTheDocument();
    });
  });

  test("displays subscription expired banner and navigates to payments when subscription is expired", async () => {
    axios.get.mockImplementationOnce(() =>
      Promise.resolve({
        data: {
          success: true,
          subscription_expired: true,
          message: "Your course subscription has expired. Masterclasses and recorded sessions are locked.",
          sessions: [],
        },
      })
    );

    render(<StudentCalendar />);

    await waitFor(() => {
      expect(screen.getByText("Course Subscription Expired • Masterclasses Locked")).toBeInTheDocument();
    });

    const renewBtn = screen.getByText("Renew Subscription");
    fireEvent.click(renewBtn);

    expect(mockNavigate).toHaveBeenCalledWith("/student/payments");
  });

  test("orders same-day sessions in selectedDateModal earliest to latest (5pm before 6pm)", async () => {
    axios.get.mockImplementation((url) => {
      if (url.includes("/api/students/class/schedule") || url.includes("/api/students/calendar/schedule")) {
        return Promise.resolve({
          data: {
            sessions: [
              {
                id: 301,
                title: "Evening Chemistry 6PM",
                session_date: todayStr,
                starts_at: "18:00:00",
                ends_at: "19:00:00",
                subject: { id: 1, name: "Chemistry" },
              },
              {
                id: 302,
                title: "Afternoon Biology 5PM",
                session_date: todayStr,
                starts_at: "17:00:00",
                ends_at: "18:00:00",
                subject: { id: 2, name: "Biology" },
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    render(<StudentCalendar />);

    await screen.findByText("Evening Chemistry 6PM");
    const dayElements = screen.getAllByText(today.getDate().toString());
    fireEvent.click(dayElements[0]);

    await screen.findByText(/2 Class Sessions Scheduled/i);
    const bioMatches = screen.getAllByText("Afternoon Biology 5PM");
    const chemMatches = screen.getAllByText("Evening Chemistry 6PM");
    const bioInModal = bioMatches[bioMatches.length - 1];
    const chemInModal = chemMatches[chemMatches.length - 1];

    expect(
      bioInModal.compareDocumentPosition(chemInModal) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });
});
