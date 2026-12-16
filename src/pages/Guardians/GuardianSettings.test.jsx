import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import axios from "axios";
import GuardianSettings from "./GuardianSettings.jsx";

jest.mock("react-router-dom", () => ({
  NavLink: ({ children }) => <span>{typeof children === "function" ? children({ isActive: false }) : children}</span>,
  Link: ({ children }) => <span>{children}</span>,
  useNavigate: () => jest.fn(),
}), { virtual: true });

jest.mock("../../components/private/Guardians/GuardianDashboardLayout.jsx", () => {
  return function MockGuardianDashboardLayout({ children }) {
    return <div data-testid="guardian-layout">{children}</div>;
  };
});

jest.mock("axios", () => ({
  get: jest.fn(),
  post: jest.fn(),
}));

describe("GuardianSettings", () => {
  jest.setTimeout(15000);

  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    localStorage.setItem("guardian_token", "g-token");
    localStorage.setItem(
      "guardian_info",
      JSON.stringify({
        id: 7,
        firstname: "Amaka",
        surname: "Bello",
        email: "amaka@example.test",
        tel: "+2348011112222",
      })
    );
    window.URL.createObjectURL = jest.fn(() => "blob:preview-url");
  });

  test("opens Edit Profile and submits FormData with profile_picture to /api/guardians/profile/update", async () => {
    axios.get.mockResolvedValueOnce({
      data: {
        guardian: {
          id: 7,
          firstname: "Amaka",
          surname: "Bello",
          email: "amaka@example.test",
          tel: "+2348011112222",
          location: "Lagos",
        },
      },
    });
    axios.post.mockResolvedValueOnce({
      status: 200,
      data: {
        message: "Profile updated successfully.",
        guardian: {
          id: 7,
          firstname: "Amaka-Updated",
          surname: "Bello",
          email: "amaka@example.test",
          tel: "+2348011112222",
          location: "Abuja",
          profile_picture: "guardian_profile_pictures/avatar.png",
        },
      },
    });

    render(<GuardianSettings />);

    fireEvent.click(screen.getByRole("button", { name: /Edit Profile/i }));

    fireEvent.change(screen.getByLabelText(/First Name/i), {
      target: { name: "firstname", value: "Amaka-Updated" },
    });
    fireEvent.change(screen.getByLabelText(/Location/i), {
      target: { name: "location", value: "Abuja" },
    });

    const fileInput = screen.getByLabelText(/Upload Profile Picture/i);
    const file = new File(["avatar-bytes"], "avatar.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    fireEvent.submit(screen.getByRole("form", { name: /Edit guardian profile/i }));

    await waitFor(() => {
      expect(axios.post).toHaveBeenCalledWith(
        expect.stringContaining("/api/guardians/profile/update"),
        expect.any(FormData),
        expect.any(Object)
      );
    });

    const sentFormData = axios.post.mock.calls[0][1];
    expect(sentFormData.get("firstname")).toBe("Amaka-Updated");
    expect(sentFormData.get("location")).toBe("Abuja");
    expect(sentFormData.get("profile_picture")).toBe(file);

    expect(await screen.findByText("Profile updated successfully.")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("guardian_info")).profile_picture).toBe(
      "guardian_profile_pictures/avatar.png"
    );
  });
});
