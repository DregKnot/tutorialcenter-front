import React from "react";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import MathRenderer, { LiveMathPreview } from "./MathRenderer";

jest.mock("@iconify/react", () => ({
  Icon: ({ icon, className }) => (
    <span data-testid={`icon-${icon}`} className={className} />
  ),
}));

describe("MathRenderer with Image Support & Rich HTML KaTeX", () => {
  it("renders plain text without crashing", () => {
    render(
      <div data-testid="math-host">
        <MathRenderer text="What is 2 + 2?" />
      </div>
    );
    expect(screen.getByTestId("math-host")).toHaveTextContent("What is 2 + 2?");
  });

  it("renders inline LaTeX equations via KaTeX", () => {
    render(
      <div data-testid="math-host">
        <MathRenderer text="Find the value of $x$ if $\frac{7}{12} = \frac{x}{60}$" />
      </div>
    );
    const host = screen.getByTestId("math-host");
    expect(host).toContainHTML('class="katex"');
    expect(host).toHaveTextContent("60");
  });

  it("renders LaTeX inside ReactQuill rich HTML while keeping formatting and safe images", () => {
    render(
      <div data-testid="math-host">
        <MathRenderer
          allowRichHtml
          text='<p><strong>Solve:</strong> $\frac{7}{12} = \frac{x}{60}$&nbsp;<img src="/storage/exams/images/triangle.png" alt="Triangle" onclick="alert(1)" /><script>alert("xss")</script></p>'
        />
      </div>
    );
    const host = screen.getByTestId("math-host");
    expect(host).toContainHTML("<strong>Solve:</strong>");
    expect(host).toContainHTML('class="katex"');
    expect(host).not.toContainHTML("<script>");

    const img = screen.getByRole("img", { name: "Triangle" });
    expect(img).not.toHaveAttribute("onclick");
    expect(img.getAttribute("src")).toContain("/storage/exams/images/triangle.png");
  });

  it("safely renders an <img> tag with exam-diagram-img class", () => {
    render(
      <MathRenderer text='Find x in this triangle: <img src="https://api.test/storage/exams/images/triangle.png" alt="Right Triangle" />' />
    );
    const img = screen.getByRole("img", { name: "Right Triangle" });
    expect(img).toHaveAttribute(
      "src",
      "https://api.test/storage/exams/images/triangle.png"
    );
    expect(img).toHaveClass("exam-diagram-img");
  });

  it("safely renders option images with exam-option-img class", () => {
    render(
      <MathRenderer
        text='Option A <img src="https://api.test/storage/exams/images/optA.png" alt="Option A" class="exam-option-img" />'
        className="exam-option-renderer"
      />
    );
    const img = screen.getByRole("img", { name: "Option A" });
    expect(img).toHaveClass("exam-option-img");
  });

  it("resolves relative /storage/ URLs using API_BASE_URL", () => {
    render(
      <MathRenderer text='Diagram: <img src="/storage/exams/images/circle.png" alt="Circle" />' />
    );
    const img = screen.getByRole("img", { name: "Circle" });
    expect(img.getAttribute("src")).toContain("/storage/exams/images/circle.png");
  });

  it("escapes dangerous HTML tags while keeping safe <img> in plain mode", () => {
    render(
      <div data-testid="math-host">
        <MathRenderer text='Danger: <script>alert("hacked")</script> and <img src="https://api.test/storage/exams/images/ok.png" alt="Safe" />' />
      </div>
    );
    const host = screen.getByTestId("math-host");
    expect(host).not.toContainHTML("<script>");
    expect(host).toHaveTextContent('<script>alert("hacked")</script>');
    expect(screen.getByRole("img", { name: "Safe" })).toBeInTheDocument();
  });

  it("LiveMathPreview ignores empty Quill markup and conditionally renders math-only option previews", () => {
    const { rerender } = render(
      <div data-testid="preview-host">
        <LiveMathPreview text="<p><br></p>" allowRichHtml />
      </div>
    );
    expect(screen.getByTestId("preview-host")).toBeEmptyDOMElement();

    rerender(
      <div data-testid="preview-host">
        <LiveMathPreview text="London" onlyWhenMath />
      </div>
    );
    expect(screen.getByTestId("preview-host")).toBeEmptyDOMElement();

    rerender(
      <div data-testid="preview-host">
        <LiveMathPreview text="$x = 35$" onlyWhenMath />
      </div>
    );
    expect(screen.getByText(/Live Math Preview:/i)).toBeInTheDocument();
    expect(screen.getByTestId("preview-host")).toContainHTML('class="katex"');
  });
});
