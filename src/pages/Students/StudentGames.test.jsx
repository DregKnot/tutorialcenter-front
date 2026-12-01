import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import StudentGames from "./StudentGames";

jest.mock("../../components/private/Students/DashboardLayout", () => {
  return function MockDashboardLayout({ children }) {
    return <div data-testid="student-layout">{children}</div>;
  };
});

jest.mock("../../components/public/AntigravityBackground", () => {
  return function MockAntigravity() {
    return <div data-testid="antigravity-bg" />;
  };
});

describe("StudentGames quirky redesign", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test("renders quirky Arcade Lab UI, googly eyes button, and upcoming games", () => {
    render(<StudentGames />);

    expect(screen.getByText(/Arcade Lab/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Poke the googly eyes/i })).toBeInTheDocument();
    expect(screen.getByText("Brain-Boop 3000")).toBeInTheDocument();
    expect(screen.getByText("Equation Rush")).toBeInTheDocument();
    expect(screen.getByText("Past-Q Boss Fight")).toBeInTheDocument();
  });

  test("cycles studio excuses when clicking Next Excuse or googly eyes", () => {
    render(<StudentGames />);

    const initialText = screen.getByTestId("dev-excuse-text").textContent;
    fireEvent.click(screen.getByRole("button", { name: /Next Excuse/i }));
    const nextText = screen.getByTestId("dev-excuse-text").textContent;

    expect(nextText).not.toBe(initialText);
  });

  test("toggles Floaty Particles, Hype votes, and starts Brain-Boop mini-game", () => {
    render(<StudentGames />);

    const toggleBtn = screen.getByRole("button", { name: /Floaty Particles: ON/i });
    expect(screen.getByTestId("antigravity-bg")).toBeInTheDocument();
    fireEvent.click(toggleBtn);
    expect(screen.getByRole("button", { name: /Floaty Particles: OFF/i })).toBeInTheDocument();
    expect(screen.queryByTestId("antigravity-bg")).not.toBeInTheDocument();

    const hypeBtn = screen.getAllByRole("button", { name: /Hype This/i })[0];
    fireEvent.click(hypeBtn);
    expect(screen.getByRole("button", { name: /Hyped!/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Play 15s Warm-Up/i }));
    expect(screen.getByText(/15s left/i)).toBeInTheDocument();
  });
});
