import {
  BOOTCAMP_TRACKS,
  isGroupMasterClass,
  matchClassForSubject,
  matchClassForBootcampTrack,
  getBootcampCardSummary,
  flattenGroupSchedules,
  buildMirroredScheduleCard,
  buildSingleDayWindowInputs,
  validateCbtQuestionsBeforeSave,
} from "./bootcampUtils";

describe("bootcampUtils", () => {
  test("excludes private 1-on-1 classes and cancelled classes from Bootcamp tracks", () => {
    const privateClass = {
      id: 1,
      subject_id: 1,
      title: "JAMB - Use of English (Private)",
      is_private: true,
      status: "active",
      zoom_join_url: "https://zoom.us/j/private-secret",
    };

    const cancelledClass = {
      id: 2,
      subject_id: 1,
      title: "JAMB - Use of English",
      is_private: false,
      status: "cancelled",
      zoom_join_url: "https://zoom.us/j/cancelled",
    };

    const groupClass = {
      id: 3,
      subject_id: 1,
      title: "JAMB - Use of English",
      is_private: false,
      status: "active",
      zoom_join_url: "https://zoom.us/j/group-english",
      staffs: [
        { id: 1, firstname: "Olugbenga", surname: "Raymond", role: "coo", pivot: { role: "assistant" } },
        { id: 7, firstname: "Blessing", surname: "Adeyemi", role: "tutor", pivot: { role: "lead" } },
      ],
      schedules: [{ day_of_week: "monday", start_time: "17:00", end_time: "19:00" }],
    };

    expect(isGroupMasterClass(privateClass)).toBe(false);
    expect(isGroupMasterClass(cancelledClass)).toBe(false);
    expect(isGroupMasterClass(groupClass)).toBe(true);

    const matched = matchClassForSubject(
      [privateClass, cancelledClass, groupClass],
      { subject_id: 1, day_of_week: "monday", label: "JAMB Use of English" }
    );
    expect(matched?.id).toBe(3);

    const summary = getBootcampCardSummary(matched, { day_of_week: "monday", label: "JAMB Use of English" });
    expect(summary.tutorName).toBe("Blessing Adeyemi");
    expect(summary.joinLink).toBe("https://zoom.us/j/group-english");
  });

  test("matches all four Mon-Thu legacy tracks cleanly", () => {
    const classes = [
      { id: 10, title: "JAMB - Use of English", status: "active", schedules: [{ day_of_week: "monday", start_time: "17:00", end_time: "19:00" }] },
      { id: 11, title: "O-Levels - English Language", status: "active", schedules: [{ day_of_week: "tuesday", start_time: "17:00", end_time: "19:00" }] },
      { id: 12, title: "JAMB - Mathematics", status: "active", schedules: [{ day_of_week: "wednesday", start_time: "17:00", end_time: "19:00" }] },
      { id: 13, title: "O-Levels - Mathematics", status: "active", schedules: [{ day_of_week: "thursday", start_time: "17:00", end_time: "19:00" }] },
    ];

    expect(matchClassForBootcampTrack(classes, BOOTCAMP_TRACKS[0])?.id).toBe(10);
    expect(matchClassForBootcampTrack(classes, BOOTCAMP_TRACKS[1])?.id).toBe(11);
    expect(matchClassForBootcampTrack(classes, BOOTCAMP_TRACKS[2])?.id).toBe(12);
    expect(matchClassForBootcampTrack(classes, BOOTCAMP_TRACKS[3])?.id).toBe(13);
  });

  test("builds 1-day open/close window inputs from selected exam date", () => {
    expect(buildSingleDayWindowInputs("2026-12-05")).toEqual({
      starts_at: "2026-12-05T00:00",
      expires_at: "2026-12-05T23:59",
    });
    expect(buildSingleDayWindowInputs("")).toEqual({
      starts_at: "",
      expires_at: "",
    });
  });

  test("rejects questions whose marked correct_option has no answer text", () => {
    const res = validateCbtQuestionsBeforeSave([
      {
        question_text: "Which option is valid?",
        correct_option: "A",
        options: [
          { key: "A", text: "" },
          { key: "B", text: "Choice B" },
          { key: "C", text: "Choice C" },
          { key: "D", text: "" },
        ],
      },
    ]);
    expect(res.valid).toBe(false);
    expect(res.error).toMatch(/correct option \(A\) has no answer text/i);
  });

  test("flattens group schedules cleanly and builds mirrored schedule cards", () => {
    const classes = [
      {
        id: 1,
        subject_id: 10,
        title: "JAMB Physics Live",
        is_private: false,
        status: "active",
        subject: { id: 10, name: "Physics", courses: [{ id: 1, title: "JAMB" }] },
        staffs: [{ id: 3, firstname: "Ngozi", surname: "Eze", role: "tutor", pivot: { role: "lead" } }],
        schedules: [
          {
            id: 55,
            day_of_week: "friday",
            start_time: "16:00",
            end_time: "18:00",
            sessions: [{ id: 1, class_link: "https://zoom.us/j/jamb-phys", status: "scheduled" }],
          },
        ],
      },
      {
        id: 2,
        subject_id: 10,
        title: "Private Physics",
        is_private: true,
        status: "active",
        schedules: [{ id: 99, day_of_week: "saturday", start_time: "10:00", end_time: "11:00" }],
      },
    ];

    const live = flattenGroupSchedules(classes);
    expect(live).toHaveLength(1);
    expect(live[0].class_schedule_id).toBe(55);
    expect(live[0].join_link).toBe("https://zoom.us/j/jamb-phys");

    const card = buildMirroredScheduleCard(
      { id: 7, class_schedule_id: 55, join_token: "tok-55", join_stats: { unique_students: 3, rejoins: 1 } },
      live
    );
    expect(card.tutor_name).toBe("Ngozi Eze");
    expect(card.label).toBe("JAMB — Physics");
    expect(card.join_stats.rejoins).toBe(1);
  });
});
