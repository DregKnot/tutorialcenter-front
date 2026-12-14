import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import QuestionItem from "./QuestionItem.jsx";

jest.mock("axios", () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
}));
jest.mock("react-quill-new", () => ({ value, onChange, placeholder }) => (
  <textarea
    aria-label={placeholder || "Rich Text Editor"}
    value={value || ""}
    onChange={(e) => onChange(e.target.value, null, "user")}
  />
));

jest.mock("react-quill-new/dist/quill.snow.css", () => ({}));
jest.mock("../../../../common/SymbolPicker", () => () => null);
jest.mock("@iconify/react", () => ({
  Icon: ({ icon }) => <span>{icon}</span>,
}));

const baseQuestion = {
  questionNumber: "01",
  questionType: "multiple_choice",
  marks: 1,
  isExpanded: true,
  isSaved: false,
  questionText: "",
  explanation: "",
  files: [],
  captions: [],
  options: [
    { label: "A", option_text: "", is_correct: true },
    { label: "B", option_text: "", is_correct: false },
  ],
};

describe("QuestionItem KaTeX math preservation and live preview", () => {
  test("preserves LaTeX delimiters and renders KaTeX previews for question, option, and explanation", () => {
    const updateQuestionField = jest.fn();
    const handleOptionChange = jest.fn();

    const { rerender } = render(
      <div data-testid="question-item-host">
        <QuestionItem
          q={baseQuestion}
          qIdx={0}
          questionsLength={1}
          isEditMode={false}
          toggleExpand={jest.fn()}
          removeQuestion={jest.fn()}
          updateQuestionField={updateQuestionField}
          isDuplicateNumber={() => false}
          removeFile={jest.fn()}
          handleCaptionChange={jest.fn()}
          handleQuestionFilesChange={jest.fn()}
          addOption={jest.fn()}
          handleOptionChange={handleOptionChange}
          removeOption={jest.fn()}
          isScienceSubject={() => true}
          insertSymbol={jest.fn()}
        />
      </div>
    );

    const questionInput = screen.getByLabelText(/Type your question here/i);
    fireEvent.change(questionInput, {
      target: { value: "<p>Find $x$ if $\\frac{7}{12} = \\frac{x}{60}$</p>" },
    });

    expect(updateQuestionField).toHaveBeenCalledWith(
      0,
      "questionText",
      "<p>Find $x$ if $\\frac{7}{12} = \\frac{x}{60}$</p>"
    );

    const optionInput = screen.getByPlaceholderText(/Option A text/i);
    fireEvent.change(optionInput, {
      target: { value: "$x = 35$" },
    });

    expect(handleOptionChange).toHaveBeenCalledWith(
      0,
      0,
      "option_text",
      "$x = 35$"
    );

    rerender(
      <div data-testid="question-item-host">
        <QuestionItem
          q={{
            ...baseQuestion,
            questionText: "<p>Find $x$ if $\\frac{7}{12} = \\frac{x}{60}$</p>",
            explanation: "<p>Multiply both sides: $12x = 420$</p>",
            options: [
              { label: "A", option_text: "$x = 35$", is_correct: true },
              { label: "B", option_text: "$x = 25$", is_correct: false },
            ],
          }}
          qIdx={0}
          questionsLength={1}
          isEditMode={false}
          toggleExpand={jest.fn()}
          removeQuestion={jest.fn()}
          updateQuestionField={updateQuestionField}
          isDuplicateNumber={() => false}
          removeFile={jest.fn()}
          handleCaptionChange={jest.fn()}
          handleQuestionFilesChange={jest.fn()}
          addOption={jest.fn()}
          handleOptionChange={handleOptionChange}
          removeOption={jest.fn()}
          isScienceSubject={() => true}
          insertSymbol={jest.fn()}
        />
      </div>
    );

    expect(screen.getAllByText(/Live Math Preview:/i).length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText(/Explanation Preview:/i)).toBeInTheDocument();
    expect(screen.getByTestId("question-item-host")).toContainHTML('class="katex"');
  });
});
