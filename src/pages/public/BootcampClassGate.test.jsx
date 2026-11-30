import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import axios from "axios";
import BootcampClassGate from "./BootcampClassGate";

jest.mock(
  "react-router-dom",
  () => ({
    useParams: () => ({ token: "cls-tok-eng-1" }),
  }),
  { virtual: true }
);

jest.mock("@iconify/react", () => ({
  Icon: (props) => <span data-testid="icon" {...props} />,
}));

jest.mock("axios", () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
  },
  get: jest.fn(),
  post: jest.fn(),
}));

describe("BootcampClassGate public gateway", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();

    axios.get.mockResolvedValue({
      data: {
        success: true,
        data: {
          bootcamp_subject_id: 1,
          subject_id: 1,
          subject_label: "JAMB Use of English",
          exam_tag: "JAMB",
          day_of_week: "monday",
          class_title: "JAMB - Use of English",
          tutor_name: "Blessing Adeyemi",
          schedule_text: "Monday • 5:00 PM - 7:00 PM",
          has_join_link: true,
          join_stats: {
            unique_students: 5,
            total_clicks: 7,
            rejoins: 2,
          },
        },
      },
    });
  });

  test("renders schedule card, joins with zero inputs using visitor_id, and recognizes subsequent rejoins", async () => {
    render(<BootcampClassGate />);

    expect(await screen.findByText("JAMB Use of English")).toBeInTheDocument();
    expect(screen.getByText("Blessing Adeyemi")).toBeInTheDocument();
    expect(screen.getByText(/5 students joined today/i)).toBeInTheDocument();
    expect(screen.getByText(/\+2 rejoins/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Full Name/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/WhatsApp Phone Number/i)).not.toBeInTheDocument();

    axios.post.mockResolvedValueOnce({
      data: {
        success: true,
        message: "Attendance recorded! Opening live class...",
        data: {
          join_url: "https://zoom.us/j/jamb-eng",
          is_rejoin: false,
          click_count: 1,
          rejoin_count: 0,
          join_stats: { unique_students: 6, total_clicks: 8, rejoins: 2 },
        },
      },
    });

    fireEvent.click(screen.getByRole("button", { name: /Join Live Class Now/i }));

    expect(await screen.findByText(/First check-in logged for today's class/i)).toBeInTheDocument();
    expect(axios.post).toHaveBeenCalledWith(
      expect.stringContaining("/api/public/bootcamp/class/cls-tok-eng-1/join"),
      expect.objectContaining({ visitor_id: expect.any(String) }),
      expect.any(Object)
    );
    expect(screen.getByRole("link", { name: /Open Zoom \/ Google Meet Room/i })).toHaveAttribute(
      "href",
      "https://zoom.us/j/jamb-eng"
    );

    axios.post.mockResolvedValueOnce({
      data: {
        success: true,
        message: "Welcome back! Rejoin #1 recorded. Opening live class...",
        data: {
          join_url: "https://zoom.us/j/jamb-eng",
          is_rejoin: true,
          click_count: 2,
          rejoin_count: 1,
          join_stats: { unique_students: 6, total_clicks: 9, rejoins: 3 },
        },
      },
    });

    fireEvent.click(screen.getByRole("button", { name: /Rejoin Live Class/i }));
    expect(await screen.findByText(/Logged as Rejoin #1/i)).toBeInTheDocument();
    expect(screen.getByText(/\+3 rejoins/i)).toBeInTheDocument();
  });
});
