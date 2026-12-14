import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import StaffMasterClassList from "./StaffMasterClassList";
import { didMasterClassScheduleChange, makeMasterClassStaffPayload } from "../../../utils/adminMasterClassRegistry";

jest.mock("axios", () => ({ __esModule: true, default: { get: jest.fn() } }));
jest.mock("@iconify/react", () => ({ Icon: () => null }));
jest.mock("../../../components/private/staffs/DashboardLayout.jsx", () => ({ children }) => <div>{children}</div>);
jest.mock("../../../components/private/staffs/AdminMasterclassModal.jsx", () => () => null);
jest.mock("../../../components/private/staffs/MasterClassDetailModal.jsx", () => () => null);

const rows = [
  { id: 1, title: "JAMB – Use of English", status: "inactive", created_at: "2026-11-12T08:00:00Z", updated_at: "2026-12-08T08:00:00Z", subject: { name: "Use of English", status: "inactive" }, staffs: [], schedules: [] },
  { id: 2, title: "JAMB Mathematics", status: "active", created_at: "2026-12-07T08:00:00Z", updated_at: "2026-12-07T08:00:00Z", staffs: [], schedules: [] },
];

beforeEach(() => {
  localStorage.setItem("staff_info", JSON.stringify({ role: "admin" }));
  localStorage.setItem("staff_token", "test");
  axios.get.mockReset();
});

it("uses the management registry, orders an edit and a creation correctly, and finds an inactive JAMB class", async () => {
  axios.get.mockResolvedValue({ data: { classes: rows } });
  render(<StaffMasterClassList />);
  expect((await screen.findAllByRole("heading", { level: 3 })).map((node) => node.textContent)).toEqual(rows.map((row) => row.title));
  expect(axios.get.mock.calls[0][1].params).toEqual({ view: "registry" });

  fireEvent.change(screen.getByRole("combobox", { name: /sort/i }), { target: { value: "created" } });
  expect(screen.getAllByRole("heading", { level: 3 }).map((node) => node.textContent)).toEqual([...rows].reverse().map((row) => row.title));

  fireEvent.change(screen.getByPlaceholderText(/search by class title/i), { target: { value: "JAMB use of English" } });
  expect(screen.getByRole("heading", { name: "JAMB – Use of English" })).toBeInTheDocument();
  expect(screen.getByText("Showing 1 of 2 master classes")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /inactive \(1\)/i })).toBeInTheDocument();
});

it("does not describe a registry fetch error as having no classes", async () => {
  axios.get.mockRejectedValue(new Error("Network unavailable"));
  render(<StaffMasterClassList />);
  expect(await screen.findByRole("button", { name: /try again/i })).toBeInTheDocument();
  expect(screen.queryByText(/no master classes found/i)).not.toBeInTheDocument();
});

it("keeps a deliberately empty staff selection and does not consider equivalent schedule values changed", () => {
  expect(makeMasterClassStaffPayload([], [])).toEqual([]);
  expect(makeMasterClassStaffPayload(["12"], ["12", "13"])).toEqual([
    { staff_id: 12, role: "lead" }, { staff_id: 13, role: "assistant" },
  ]);
  const saved = { schedules: [{ day_of_week: "monday", start_date: "2026-12-01", end_date: "2026-12-31", start_time: "18:00:00", end_time: "19:00:00" }] };
  const form = { start_date: "2026-12-01", end_date: "2026-12-31" };
  expect(didMasterClassScheduleChange(saved, form, [{ day: "monday", start_time: "18:00", end_time: "19:00" }])).toBe(false);
  expect(didMasterClassScheduleChange(saved, form, [{ day: "monday", start_time: "18:00", end_time: "19:30" }])).toBe(true);
});

it("shows only the latest period and an update badge, keeping same-title cards separate", async () => {
  const now = new Date();
  const year = now.getFullYear();
  const title = "JAMB – Use of English";
  const latest = { id: 39, day_of_week: "monday", start_date: `${year}-12-01`, end_date: `${year}-12-31`, start_time: "17:00", end_time: "18:00", updated_at: now.toISOString(), sessions: [] };
  const older = { ...latest, id: 23, day_of_week: "tuesday", start_date: `${year}-10-01`, end_date: `${year}-10-31`, updated_at: new Date(now.getTime() - 86400000).toISOString() };
  const next = { ...latest, id: 45, start_date: `${year + 1}-01-01`, end_date: `${year + 1}-01-31` };
  const created = new Date(now.getTime() - 86400000).toISOString();
  axios.get.mockResolvedValue({ data: { classes: [
    { id: 9, title, status: "active", created_at: created, updated_at: now.toISOString(), schedules: [older, latest], staffs: [] },
    { id: 28, title, status: "active", created_at: created, updated_at: created, schedules: [next], staffs: [] },
  ] } });
  render(<StaffMasterClassList />);
  expect(await screen.findAllByRole("heading", { name: title })).toHaveLength(2);
  expect(screen.getAllByText("Latest schedule")).toHaveLength(2);
  expect(screen.getAllByText("Recently updated")).toHaveLength(1);
  expect(screen.queryByText(/previous schedules|Tuesdays/i)).not.toBeInTheDocument();
  expect(screen.getByText(`1–31 Dec ${year}`)).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole("button", { name: "View sessions" })[0]);
  expect(screen.getAllByRole("button", { name: "View sessions" })[0]).toHaveAttribute("aria-expanded", "true");
});
