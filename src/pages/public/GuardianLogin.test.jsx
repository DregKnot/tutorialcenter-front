import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import axios from "axios";
import GuardianLogin from "./GuardianLogin.jsx";

jest.mock("react-router-dom", () => ({
  useNavigate: () => jest.fn(),
}), { virtual: true });

jest.mock("axios", () => ({
  post: jest.fn(),
}));

describe("GuardianLogin Forgot Password", () => {
  jest.setTimeout(15000);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("completes Forgot Password flow using guardian forget-password and change-password endpoints", async () => {
    axios.post
      .mockResolvedValueOnce({ status: 200, data: { message: "Password reset OTP sent successfully." } })
      .mockResolvedValueOnce({ status: 200, data: { message: "Password changed successfully." } });

    render(<GuardianLogin />);

    fireEvent.click(screen.getByRole("button", { name: /Forgot Password\?/i }));

    fireEvent.change(screen.getByPlaceholderText("Email or Phone Number"), {
      target: { value: "guardian@example.test" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Continue$/i }));

    await waitFor(() => {
      expect(axios.post).toHaveBeenCalledWith(
        expect.stringContaining("/api/guardians/forget-password"),
        { email: "guardian@example.test" },
        expect.any(Object)
      );
    });

    await screen.findByText(/OTP Verification/i);
    const otpInputs = screen.getAllByRole("textbox").slice(0, 6);
    ["1", "1", "2", "2", "3", "3"].forEach((digit, idx) => {
      fireEvent.change(otpInputs[idx], { target: { value: digit } });
    });
    fireEvent.click(screen.getByRole("button", { name: /^Verify$/i }));

    await screen.findByText(/Create New Password/i);

    fireEvent.change(screen.getByPlaceholderText("New Password"), {
      target: { value: "SecretPass123!" },
    });
    fireEvent.change(screen.getByPlaceholderText("Confirm New Password"), {
      target: { value: "SecretPass123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Save$/i }));

    await waitFor(() => {
      expect(axios.post).toHaveBeenCalledWith(
        expect.stringContaining("/api/guardians/change-password"),
        {
          otp: "112233",
          password: "SecretPass123!",
          confirmPassword: "SecretPass123!",
          email: "guardian@example.test",
        },
        expect.any(Object)
      );
    });

    expect(
      await screen.findByText(/Your password has been successfully changed!/i)
    ).toBeInTheDocument();
  });
});
