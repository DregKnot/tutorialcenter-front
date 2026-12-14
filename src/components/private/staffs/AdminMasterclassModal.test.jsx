import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import AdminMasterclassModal from "./AdminMasterclassModal";

jest.mock("axios", () => ({
  __esModule: true, default: { get: jest.fn(), put: jest.fn() },
}));
jest.mock("@iconify/react", () => ({ Icon: () => null }));

it("saves removal of the last tutor and assistant without rebuilding the session schedule", async () => {
  let finishCourses;
  const waitingCourses = new Promise((resolve) => { finishCourses = resolve; });
  axios.get.mockImplementation((url) => url.endsWith("/api/courses")
    ? waitingCourses
    : Promise.resolve({ data: { data: [] } }));
  axios.put.mockResolvedValue({ status: 200, data: { success: true } });

  const saved = {
    id: 94,
    title: "JAMB Use of English",
    subject_id: 12,
    subject: { id: 12, name: "Use of English", courses: [{ id: 1, title: "JAMB" }] },
    status: "rescheduled",
    staffs: [
      { id: "7", firstname: "Tutor", surname: "A", pivot: { role: "lead" } },
      { id: "8", firstname: "Advisor", surname: "B", pivot: { role: "assistant" } },
    ],
    schedules: [{ day_of_week: "monday", start_date: "2026-12-01", end_date: "2026-12-31", start_time: "18:00:00", end_time: "19:00:00" }],
  };
  const onSuccess = jest.fn();
  render(<AdminMasterclassModal editClass={saved} onClose={jest.fn()} onSuccess={onSuccess} />);
  fireEvent.click(await screen.findByRole("button", { name: "Remove tutor Tutor A" }));
  fireEvent.click(screen.getByRole("button", { name: "Remove assistant Advisor B" }));
  finishCourses({ data: { data: [{ id: 1, title: "JAMB" }] } });
  fireEvent.click(screen.getByRole("button", { name: /save changes/i }));

  await waitFor(() => expect(onSuccess).toHaveBeenCalled());
  const [endpoint, request] = axios.put.mock.calls[0];
  expect(endpoint).toMatch(/\/api\/admin\/classes\/update\/94$/);
  expect(request.staffs).toEqual([]);
  expect(request).not.toHaveProperty("schedules");
  expect(request).not.toHaveProperty("status");
});
