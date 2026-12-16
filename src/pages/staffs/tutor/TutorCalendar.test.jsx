import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import axios from "axios";
import TutorCalendar from "./TutorCalendar";

const mockNavigate = jest.fn();

jest.mock("axios", () => ({
  get: jest.fn(),
  post: jest.fn(),
}));

jest.mock(
  "react-router-dom",
  () => ({
    useNavigate: () => mockNavigate,
    useLocation: () => ({ pathname: "/tutor/calendar", search: "", state: null }),
  }),
  { virtual: true }
);

jest.mock("../../../components/private/staffs/DashboardLayout.jsx", () => {
  return function MockStaffDashboardLayout({ children }) {
    return <div data-testid="staff-layout">{children}</div>;
  };
});

jest.mock("../../../components/private/Tutor/TutorPostClassReportModal", () => {
  return function MockTutorPostClassReportModal() {
    return null;
  };
});

jest.mock("@iconify/react", () => ({
  Icon: ({ icon, className }) => <span data-testid={`icon-${icon}`} className={className} />,
}));

describe("TutorCalendar Component", () => {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, "0");
  const dd = String(today.getDate()).padStart(2, "0");
  const todayStr = `${yyyy}-${mm}-${dd}`;

  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.setItem("staff_token", "fake-token");
    localStorage.setItem("staff_role", "tutor");
  });

  test("orders same-day sessions in tutor day modal earliest to latest (5pm before 6pm)", async () => {
    axios.get.mockResolvedValue({
      data: {
        sessions: [
          {
            id: 501,
            title: "Chemistry 6PM Class",
            session_date: todayStr,
            starts_at: "18:00:00",
            ends_at: "19:00:00",
            subject: { id: 1, name: "Chemistry" },
            class: { id: 1, title: "Chemistry 6PM Class" },
          },
          {
            id: 502,
            title: "Biology 5PM Class",
            session_date: todayStr,
            starts_at: "17:00:00",
            ends_at: "18:00:00",
            subject: { id: 2, name: "Biology" },
            class: { id: 2, title: "Biology 5PM Class" },
          },
        ],
      },
    });

    render(<TutorCalendar />);

    await screen.findByText("Chemistry 6PM Class");
    const dateNumber = screen.getAllByText(String(today.getDate()))[0];
    fireEvent.click(dateNumber);

    await screen.findByText(/2 Class Sessions Scheduled/i);
    const bioMatches = screen.getAllByText("Biology 5PM Class");
    const chemMatches = screen.getAllByText("Chemistry 6PM Class");
    const bioInModal = bioMatches[bioMatches.length - 1];
    const chemInModal = chemMatches[chemMatches.length - 1];

    expect(
      bioInModal.compareDocumentPosition(chemInModal) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });
});
