import React from "react";
import { render, screen } from "@testing-library/react";
import axios from "axios";
import StaffStudentSchedule from "./StaffStudentSchedule";

jest.mock("../../components/private/staffs/DashboardLayout.jsx", () => {
  return function MockStaffLayout({ children }) {
    return <div data-testid="staff-layout">{children}</div>;
  };
});

jest.mock("axios", () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
  },
  get: jest.fn(),
}));

const todayAfricaYMD = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

describe("StaffStudentSchedule", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.setItem("staff_token", "staff-tok");
    localStorage.setItem("staff_role", "admin");
  });

  test("shows 0 registered students and does not fetch or fall back to inactive/unpaid students when enrolled_students is empty", async () => {
    const today = todayAfricaYMD();

    axios.get.mockResolvedValueOnce({
      data: {
        sessions: [
          {
            id: 501,
            class_id: 71,
            title: "JAMB - Biology",
            session_date: today,
            starts_at: "16:00",
            ends_at: "17:30",
            enrolled_students: [],
            enrolled_count: 0,
            attendances: [],
            class: {
              id: 71,
              title: "JAMB - Biology",
              subject_id: 12,
              subject: { id: 12, name: "Biology" },
              staffs: [{ firstname: "Ada", surname: "Tutor", role: "tutor" }],
              enrolled_students: [],
              enrolled_count: 0,
            },
          },
        ],
        classes: [],
      },
    });

    render(<StaffStudentSchedule />);

    expect(
      await screen.findByText(/Attendance Roster for Biology \(0 Registered Students\)/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/No students are registered for this subject \(Biology\) yet\./i)
    ).toBeInTheDocument();

    expect(axios.get).toHaveBeenCalledTimes(1);
    expect(axios.get).toHaveBeenCalledWith(
      expect.stringContaining("/api/admin/classes/all"),
      expect.any(Object)
    );
  });

  test("displays strictly backend-provided active enrolled students when present", async () => {
    const today = todayAfricaYMD();

    axios.get.mockResolvedValueOnce({
      data: {
        sessions: [
          {
            id: 502,
            class_id: 72,
            title: "JAMB - Chemistry",
            session_date: today,
            starts_at: "23:55",
            ends_at: "23:59",
            enrolled_students: [
              {
                id: 9,
                firstname: "Paid",
                surname: "Scholar",
                email: "paid@example.com",
              },
            ],
            enrolled_count: 1,
            attendances: [],
            class: {
              id: 72,
              title: "JAMB - Chemistry",
              subject_id: 14,
              subject: { id: 14, name: "Chemistry" },
              staffs: [{ firstname: "Bola", surname: "Tutor", role: "tutor" }],
              enrolled_students: [
                {
                  id: 9,
                  firstname: "Paid",
                  surname: "Scholar",
                  email: "paid@example.com",
                },
              ],
              enrolled_count: 1,
            },
          },
        ],
        classes: [],
      },
    });

    render(<StaffStudentSchedule />);

    expect(
      await screen.findByText(/Attendance Roster for Chemistry \(1 Registered Students\)/i)
    ).toBeInTheDocument();
    expect(screen.getByText("Paid Scholar")).toBeInTheDocument();
    expect(screen.getByText("paid@example.com")).toBeInTheDocument();
  });
});
