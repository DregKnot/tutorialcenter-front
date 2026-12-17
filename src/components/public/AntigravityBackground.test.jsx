import React from "react";
import { render, screen } from "@testing-library/react";
import Antigravity from "./AntigravityBackground";

jest.mock("@react-three/fiber", () => ({
  Canvas: ({ children }) => <div data-testid="r3f-canvas">{children}</div>,
  useFrame: jest.fn(),
  useThree: () => ({ viewport: { width: 100, height: 100 } }),
}));

jest.mock("@react-three/postprocessing", () => ({
  EffectComposer: ({ children }) => <div>{children}</div>,
  Bloom: () => null,
}));

describe("AntigravityBackground", () => {
  test("falls back cleanly without throwing when WebGL context creation fails", () => {
    const getContextSpy = jest
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockImplementation(() => null);

    render(<Antigravity count={10} />);

    expect(screen.getByTestId("antigravity-fallback")).toBeInTheDocument();
    expect(screen.queryByTestId("r3f-canvas")).not.toBeInTheDocument();

    getContextSpy.mockRestore();
  });
});
