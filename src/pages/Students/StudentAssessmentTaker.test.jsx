import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import StudentAssessmentTaker from "./StudentAssessmentTaker";

jest.mock("react-router-dom", () => ({
  useParams: () => ({ id: "8" }),
  useNavigate: () => jest.fn(),
}), { virtual: true });
jest.mock("../../components/private/Students/DashboardLayout.jsx", () => ({ children }) => children);
jest.mock("../../components/common/MathRenderer.jsx", () => ({ text }) => text);
jest.mock("axios", () => ({ get: jest.fn(), post: jest.fn() }));

const assessment = { id: 8, title: "Theory practice", total_marks: 5 };
const question = { id: 41, type: "essay", question: "Explain the difference.", marks: 5 };
const detail = { assessment, questions: [question], submission: null, answers: [] };
const answerText = "First line.\nSecond line.";
const answers = [{ question_id: 41, answer: answerText }];
const submission = { status: "submitted", answers };

function mount(detailOverride = detail) {
  localStorage.setItem("token", "test-only");
  axios.get.mockResolvedValueOnce({ data: detailOverride });
  render(<StudentAssessmentTaker />);
}

async function enterAndSubmit(text = answerText) {
  fireEvent.change(await screen.findByRole("textbox", { name: /type your response/i }), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: /review & submit/i }));
  fireEvent.click(screen.getByRole("button", { name: /finalize submission/i }));
}

beforeEach(() => jest.resetAllMocks());

test("typed essay is sent by question ID and saved confirmation survives a failed review fetch", async () => {
  mount();
  axios.post.mockResolvedValueOnce({ data: { submission } });
  axios.get.mockRejectedValueOnce(new Error("Review unavailable"));
  await enterAndSubmit();
  expect(await screen.findByText(/submitted • awaiting tutor grading/i)).toBeTruthy();
  expect(screen.getByText(/First line/, { selector: "div" }).textContent).toBe(answerText);
  expect(axios.post).toHaveBeenCalledTimes(1);
  expect(axios.post.mock.calls[0][1]).toEqual({ answers: { 41: { answer: answerText } } });
});

test("a lost response is reconciled against stored submission status without a second post", async () => {
  mount();
  axios.post.mockRejectedValueOnce(new Error("Connection dropped"));
  axios.get.mockResolvedValueOnce({ data: { ...detail, submission, answers } });
  await enterAndSubmit();
  expect(await screen.findByText(/submitted • awaiting tutor grading/i)).toBeTruthy();
  expect(axios.post).toHaveBeenCalledTimes(1);
});

test("a real deadline rejection displays the reason and leaves typed work in the field", async () => {
  mount();
  axios.post.mockRejectedValueOnce({ response: { status: 422, data: { errors: { assessment: ["This assessment is past its due date."] } } } });
  axios.get.mockResolvedValueOnce({ data: detail });
  await enterAndSubmit();
  expect((await screen.findByRole("alert")).textContent).toContain("past its due date");
  expect(screen.getByRole("textbox").value).toBe(answerText);
});

test("legacy theory still displays a typed response field and whitespace-only work is not posted", async () => {
  mount({ ...detail, questions: [{ ...question, type: "theory" }] });
  await enterAndSubmit("  ");
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Enter at least one"));
  expect(axios.post).not.toHaveBeenCalled();
});

test("a mixed assessment submits the selected option alongside the written response", async () => {
  const mcq = { id: 9, type: "mcq", question: "Select a term.", marks: 1, options: [{ id: 73, option_text: "Data" }] };
  mount({ ...detail, questions: [mcq, question] });
  axios.post.mockResolvedValueOnce({ data: { submission } });
  axios.get.mockResolvedValueOnce({ data: { ...detail, submission, answers } });
  fireEvent.click(await screen.findByRole("button", { name: /data/i }));
  fireEvent.click(screen.getByRole("button", { name: /next question/i }));
  await enterAndSubmit();
  expect(await screen.findByText(/submitted • awaiting tutor grading/i)).toBeTruthy();
  expect(axios.post.mock.calls[0][1]).toEqual({ answers: { 9: { question_option_id: 73 }, 41: { answer: answerText } } });
});

test("timer expiry submits even when no answers have been entered", async () => {
  jest.useFakeTimers();
  try {
    localStorage.setItem("token", "test-only");
    axios.get
      .mockResolvedValueOnce({
        data: { ...detail, assessment: { ...assessment, timer_minutes: 1 } },
      })
      .mockResolvedValueOnce({ data: { ...detail, submission: { status: "submitted", answers: [] }, answers: [] } });
    axios.post.mockResolvedValueOnce({ data: { submission: { status: "submitted", answers: [] } } });

    render(<StudentAssessmentTaker />);
    await screen.findByRole("textbox", { name: /type your response/i });

    await act(async () => {
      jest.advanceTimersByTime(60 * 1000);
    });

    await waitFor(() => expect(axios.post).toHaveBeenCalledTimes(1));
    expect(axios.post.mock.calls[0][1]).toEqual({ answers: {} });
  } finally {
    jest.useRealTimers();
  }
});
