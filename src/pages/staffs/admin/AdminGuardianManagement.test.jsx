import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import axios from "axios";
import AdminGuardianManagement from "./AdminGuardianManagement.jsx";

jest.mock("axios", () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    put: jest.fn(),
  },
}));

jest.mock("../../../components/private/staffs/DashboardLayout.jsx", () => ({
  __esModule: true,
  default: ({ children }) => <div data-testid="staff-layout">{children}</div>,
}));

jest.mock("../../../components/private/staffs/AdminStudentViewModal.jsx", () => ({
  __esModule: true,
  default: () => null,
}));

const sampleGuardian = {
  id: 14,
  firstname: "Ngozi",
  surname: "Adeyemi",
  email: "ngozi@example.test",
  tel: "+2348012345678",
  gender: "female",
  date_of_birth: "1982-04-10T00:00:00.000000Z",
  location: "Lagos",
  address: "12 Marina Way",
  students: [],
  created_at: "2026-10-01T10:00:00.000000Z",
};

describe("AdminGuardianManagement & GuardianDetailsModal edit flow", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    localStorage.clear();
    localStorage.setItem("staff_token", "staff-test-token");
  });

  test("admin sees Edit button, updates guardian details, and reflects changes in list", async () => {
    localStorage.setItem("staff_role", "admin");
    const updatedGuardian = {
      ...sampleGuardian,
      firstname: "Chioma",
      tel: "+447911123456",
      location: "London",
    };

    axios.get
      .mockResolvedValueOnce({ data: { guardians: [sampleGuardian] } })
      .mockResolvedValueOnce({ data: { guardian: sampleGuardian } });
    axios.put.mockResolvedValueOnce({ data: { guardian: updatedGuardian } });

    render(<AdminGuardianManagement />);

    expect(await screen.findAllByText("Ngozi Adeyemi")).not.toHaveLength(0);

    const viewButtons = screen.getAllByRole("button", { name: /View Details/i });
    fireEvent.click(viewButtons[0]);

    const modalEditButton = await screen.findByRole("button", { name: /Edit Guardian/i });
    fireEvent.click(modalEditButton);

    const firstNameInput = await screen.findByLabelText(/First Name/i);
    expect(firstNameInput).toHaveValue("Ngozi");

    fireEvent.change(firstNameInput, { target: { value: "Chioma" } });
    fireEvent.change(screen.getByLabelText(/Phone Number/i), {
      target: { value: "+447911123456" },
    });
    fireEvent.change(screen.getByLabelText(/State \/ Location/i), {
      target: { value: "London" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Save Changes/i }));

    await waitFor(() => {
      expect(axios.put).toHaveBeenCalledWith(
        expect.stringContaining("/api/admin/guardians/14"),
        expect.objectContaining({
          firstname: "Chioma",
          surname: "Adeyemi",
          email: "ngozi@example.test",
          tel: "+447911123456",
          location: "London",
        }),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: "Bearer staff-test-token",
          }),
        })
      );
    });

    expect(
      await screen.findByText(/Guardian information updated successfully/i)
    ).toBeInTheDocument();
    expect(screen.getAllByText("Chioma Adeyemi").length).toBeGreaterThan(0);
  });

  test("admin can also open edit mode directly from row Edit button and save cleanly", async () => {
    localStorage.setItem("staff_role", "admin");
    const updatedGuardian = { ...sampleGuardian, firstname: "Amaka" };
    axios.get
      .mockResolvedValueOnce({ data: { guardians: [sampleGuardian] } })
      .mockResolvedValueOnce({ data: { guardian: sampleGuardian } });
    axios.put.mockResolvedValueOnce({ data: { guardian: updatedGuardian } });

    render(<AdminGuardianManagement />);
    expect(await screen.findAllByText("Ngozi Adeyemi")).not.toHaveLength(0);

    const rowEditButtons = screen.getAllByRole("button", { name: /^Edit$/i });
    fireEvent.click(rowEditButtons[0]);

    const firstNameInput = await screen.findByLabelText(/First Name/i);
    expect(firstNameInput).toHaveValue("Ngozi");
    fireEvent.change(firstNameInput, { target: { value: "Amaka" } });
    fireEvent.click(screen.getByRole("button", { name: /Save Changes/i }));

    expect(
      await screen.findByText(/Guardian information updated successfully/i)
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(/First Name/i)).not.toBeInTheDocument();
    expect(screen.getAllByText("Amaka Adeyemi").length).toBeGreaterThan(0);
  });

  test("read-only COO does not see Edit buttons", async () => {
    localStorage.setItem("staff_role", "coo");
    axios.get
      .mockResolvedValueOnce({ data: { guardians: [sampleGuardian] } })
      .mockResolvedValueOnce({ data: { guardian: sampleGuardian } });

    render(<AdminGuardianManagement />);

    expect(await screen.findAllByText("Ngozi Adeyemi")).not.toHaveLength(0);
    expect(screen.queryByRole("button", { name: /^Edit$/i })).not.toBeInTheDocument();

    const viewButtons = screen.getAllByRole("button", { name: /View Details/i });
    fireEvent.click(viewButtons[0]);

    expect(
      await screen.findByText(/Guardian Biodata/i)
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Edit Guardian/i })
    ).not.toBeInTheDocument();
  });
});
