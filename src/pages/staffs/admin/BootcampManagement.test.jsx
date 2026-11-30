import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import axios from "axios";
import BootcampManagement from "./BootcampManagement";

jest.mock("@iconify/react", () => ({
  Icon: (props) => <span data-testid="icon" {...props} />,
}));

jest.mock("../../../components/private/staffs/DashboardLayout.jsx", () => {
  return function MockLayout({ children }) {
    return <div data-testid="staff-layout">{children}</div>;
  };
});

jest.mock("../../../components/private/staffs/AdminMasterclassModal.jsx", () => {
  return function MockClassModal() {
    return null;
  };
});

jest.mock("axios", () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
  },
  get: jest.fn(),
  post: jest.fn(),
  delete: jest.fn(),
}));

describe("BootcampManagement", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    localStorage.setItem("staff_token", "staff-token");
    localStorage.setItem("staff_role", "admin");

    axios.get.mockImplementation((url) => {
      if (url.includes("/api/admin/bootcamp/schedules/") && url.includes("/joins")) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              summary: {
                date: "2026-11-30",
                unique_students: 12,
                total_clicks: 16,
                rejoins: 4,
                rejoining_students: 3,
              },
              joins: [
                {
                  id: 1,
                  full_name: "Chinedu Okeke",
                  phone: "08031234567",
                  click_count: 3,
                  rejoin_count: 2,
                  is_rejoin: true,
                  last_joined_at: "2026-11-30T17:15:00Z",
                },
              ],
            },
          },
        });
      }
      if (url.includes("/api/admin/bootcamp/schedules")) {
        return Promise.resolve({
          data: {
            success: true,
            data: [
              {
                id: 1,
                class_schedule_id: 101,
                subject_id: 1,
                day_of_week: "monday",
                label: "JAMB — Use of English",
                exam_tag: "JAMB",
                join_token: "cls-tok-eng-1",
                join_stats: {
                  date: "2026-11-30",
                  unique_students: 12,
                  total_clicks: 16,
                  rejoins: 4,
                  rejoining_students: 3,
                },
              },
            ],
          },
        });
      }
      if (url.includes("/api/subjects")) {
        return Promise.resolve({
          data: {
            subjects: [
              { id: 1, name: "Use of English", courses: [{ id: 1, title: "JAMB" }] },
              { id: 9, name: "Chemistry", courses: [{ id: 2, title: "WAEC" }] },
            ],
          },
        });
      }
      if (url.includes("/api/admin/classes/all")) {
        return Promise.resolve({
          data: {
            classes: [
              {
                id: 1,
                subject_id: 1,
                title: "JAMB - Use of English",
                is_private: false,
                status: "active",
                subject: { id: 1, name: "Use of English", courses: [{ id: 1, title: "JAMB" }] },
                staffs: [
                  { id: 1, firstname: "Olugbenga", surname: "Raymond", role: "coo", pivot: { role: "assistant" } },
                  { id: 5, firstname: "Blessing", surname: "Adeyemi", role: "tutor", pivot: { role: "lead" } },
                ],
                schedules: [
                  {
                    id: 101,
                    day_of_week: "monday",
                    start_time: "17:00",
                    end_time: "19:00",
                    sessions: [{ id: 1, class_link: "https://zoom.us/j/jamb-eng", status: "scheduled" }],
                  },
                ],
              },
              {
                id: 2,
                subject_id: 9,
                title: "WAEC - Chemistry",
                is_private: false,
                status: "active",
                subject: { id: 9, name: "Chemistry", courses: [{ id: 2, title: "WAEC" }] },
                staffs: [
                  { id: 6, firstname: "Tunde", surname: "Bakare", role: "tutor", pivot: { role: "lead" } },
                ],
                schedules: [
                  {
                    id: 202,
                    day_of_week: "friday",
                    start_time: "16:00",
                    end_time: "18:00",
                    sessions: [{ id: 2, class_link: "https://zoom.us/j/waec-chem", status: "scheduled" }],
                  },
                ],
              },
              {
                id: 99,
                subject_id: 1,
                title: "JAMB - Use of English (1-on-1)",
                is_private: true,
                status: "active",
                schedules: [{ id: 999, day_of_week: "sunday", start_time: "12:00", end_time: "13:00" }],
              },
            ],
          },
        });
      }
      if (url.includes("/api/admin/bootcamp/cbts")) {
        return Promise.resolve({
          data: {
            data: [
              {
                id: 10,
                subject_id: 1,
                title: "CBT 1 - JAMB Use of English",
                subject_label: "JAMB Use of English",
                exam_date: "2026-11-30",
                access_token: "abc123token",
                duration_minutes: 20,
                is_active: true,
                is_open: true,
                questions_count: 20,
                submitted_attempts_count: 4,
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: { data: [] } });
    });
  });

  test("renders dynamic Bootcamp subjects with resolved lead tutor and CBT card", async () => {
    render(<BootcampManagement />);

    expect(await screen.findByText("Bootcamp Command Center")).toBeInTheDocument();
    expect(await screen.findByText("Blessing Adeyemi")).toBeInTheDocument();
    expect(screen.queryByText("Olugbenga Raymond")).not.toBeInTheDocument();
    expect(screen.getByText("CBT 1 - JAMB Use of English")).toBeInTheDocument();
    expect(screen.getByText(/Exam Date: 2026-11-30/i)).toBeInTheDocument();
    expect(screen.getByText("Create Bootcamp CBT")).toBeInTheDocument();
  });

  test("hides mutating action buttons for read-only COO role while keeping copy links", async () => {
    localStorage.setItem("staff_role", "coo");

    render(<BootcampManagement />);

    expect(await screen.findByText("Blessing Adeyemi")).toBeInTheDocument();
    expect(screen.queryByText("Create Bootcamp CBT")).not.toBeInTheDocument();
    expect(screen.queryByText("Add Schedule")).not.toBeInTheDocument();
    expect(screen.queryByText("Mirror Schedule")).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Remove JAMB/i)).not.toBeInTheDocument();
    expect(screen.queryByText("Edit Questions")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Copy Class Link/i })).toBeInTheDocument();
  });

  test("admin mirrors an already-created Master Class schedule via Add Schedule modal", async () => {
    axios.post.mockResolvedValueOnce({ data: { success: true, data: { id: 2 } } });

    render(<BootcampManagement />);

    expect(await screen.findByText("Blessing Adeyemi")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Add Schedule/i }));

    expect(await screen.findByText(/Add Schedule to Bootcamp/i)).toBeInTheDocument();
    const selectEl = screen.getByLabelText(/Master Class Schedule/i);
    expect(selectEl).toHaveTextContent(/WAEC — Chemistry/i);
    expect(selectEl).not.toHaveTextContent(/1-on-1/i);

    fireEvent.click(screen.getByRole("button", { name: /Mirror in Bootcamp/i }));

    await screen.findByText(/Class schedule added to Bootcamp/i);
    expect(axios.post).toHaveBeenCalledWith(
      expect.stringContaining("/api/admin/bootcamp/schedules"),
      { class_schedule_id: 202 },
      expect.any(Object)
    );
  });

  test("opens Create Bootcamp CBT modal, auto-sets 1-day window, and posts exam_date + subject_id", async () => {
    render(<BootcampManagement />);

    expect(await screen.findByText("Blessing Adeyemi")).toBeInTheDocument();
    const createBtn = screen.getByRole("button", { name: /Create Bootcamp CBT/i });
    fireEvent.click(createBtn);

    expect(await screen.findByText(/20 Slots/i)).toBeInTheDocument();
    expect(screen.getByText(/Exam Date \(1-Day Test\)/i)).toBeInTheDocument();

    const dateInput = screen.getByLabelText(/Exam Date \(1-Day Test\)/i);
    fireEvent.change(dateInput, { target: { value: "2026-12-05" } });

    const opensAtInput = screen.getByLabelText(/Opens At \(1-Day Window\)/i);
    const closesAtInput = screen.getByLabelText(/Closes At \(Auto-Expiry\)/i);
    expect(opensAtInput.value).toBe("2026-12-05T00:00");
    expect(closesAtInput.value).toBe("2026-12-05T23:59");

    fireEvent.change(opensAtInput, { target: { value: "2026-12-05T14:31" } });
    fireEvent.change(closesAtInput, { target: { value: "2026-12-05T15:00" } });
    fireEvent.change(screen.getByPlaceholderText(/Enter question\.\.\./i), {
      target: { value: "Sample time check Q?" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Option A\.\.\./i), {
      target: { value: "Yes" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Option B\.\.\./i), {
      target: { value: "No" },
    });

    axios.post.mockResolvedValueOnce({ data: { success: true, data: { id: 99 } } });
    fireEvent.click(screen.getByRole("button", { name: /Publish CBT/i }));

    await screen.findByText(/Bootcamp CBT created/i);
    const postedPayload = axios.post.mock.calls.find(([url]) =>
      url.includes("/api/admin/bootcamp/cbts")
    )?.[1];
    expect(postedPayload.subject_id).toBe(1);
    expect(postedPayload.exam_date).toBe("2026-12-05");
    expect(postedPayload.starts_at).toBe("2026-12-05T14:31:00+01:00");
    expect(postedPayload.expires_at).toBe("2026-12-05T15:00:00+01:00");
  });

  test("shows tracked Joined vs Rejoins counts, opens View Log modal, and copies tracked class URL", async () => {
    Object.assign(navigator, {
      clipboard: { writeText: jest.fn() },
    });

    render(<BootcampManagement />);

    expect(await screen.findByText("12 Joined")).toBeInTheDocument();
    expect(screen.getByText("4 Rejoins")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Copy Class Link/i }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      expect.stringContaining("/bootcamp/class/cls-tok-eng-1")
    );

    fireEvent.click(screen.getByRole("button", { name: /View Log/i }));
    expect(await screen.findByText("Chinedu Okeke")).toBeInTheDocument();
    expect(screen.getByText(/1st join \+ 2 rejoins/i)).toBeInTheDocument();
  });
});
