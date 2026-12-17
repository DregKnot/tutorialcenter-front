import {
  parseSessionTimeMinutes,
  compareSessionsChronologically,
  sortSessionsEarliestFirst,
} from "./sessionSort";

describe("sessionSort", () => {
  test("parses 24-hour, 12-hour AM/PM, and ISO timestamps into minutes since midnight", () => {
    expect(parseSessionTimeMinutes({ starts_at: "17:00" })).toBe(1020);
    expect(parseSessionTimeMinutes({ starts_at: "18:00:00" })).toBe(1080);
    expect(parseSessionTimeMinutes({ start_time: "5:00 PM" })).toBe(1020);
    expect(parseSessionTimeMinutes({ start_time: "12:30 PM" })).toBe(750);
    expect(parseSessionTimeMinutes({ scheduled_time: "12:15 AM" })).toBe(15);
    expect(parseSessionTimeMinutes({ starts_at: "2026-12-16T09:45:00Z" })).toBe(585);
    expect(parseSessionTimeMinutes({})).toBe(Number.MAX_SAFE_INTEGER);
  });

  test("sorts same-day sessions earliest to latest (5pm before 6pm) regardless of input order", () => {
    const unsorted = [
      { id: 1, session_date: "2026-12-16", starts_at: "18:00:00", title: "Chemistry" },
      { id: 2, session_date: "2026-12-16", starts_at: "17:00:00", title: "Biology" },
      { id: 3, session_date: "2026-12-16", starts_at: "09:00:00", title: "Mathematics" },
    ];

    const sorted = sortSessionsEarliestFirst(unsorted);
    expect(sorted.map((s) => s.title)).toEqual(["Mathematics", "Biology", "Chemistry"]);
    // Ensure input array was not mutated
    expect(unsorted.map((s) => s.title)).toEqual(["Chemistry", "Biology", "Mathematics"]);
  });

  test("orders earlier dates before later dates, then earliest time within each date", () => {
    const items = [
      { id: 10, session_date: "2026-12-17", starts_at: "08:00:00", title: "Tomorrow 8am" },
      { id: 11, session_date: "2026-12-16", starts_at: "18:00:00", title: "Today 6pm" },
      { id: 12, session_date: "2026-12-16", starts_at: "17:00:00", title: "Today 5pm" },
    ];

    expect([...items].sort(compareSessionsChronologically).map((s) => s.title)).toEqual([
      "Today 5pm",
      "Today 6pm",
      "Tomorrow 8am",
    ]);
  });
});
