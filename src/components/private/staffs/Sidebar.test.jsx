import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import StaffSidebar from "./Sidebar.jsx";

jest.mock(
  "react-router-dom",
  () => ({
    NavLink: ({ to, children, className }) => {
      const resolvedClass =
        typeof className === "function" ? className({ isActive: false }) : className;
      return (
        <a href={to} className={resolvedClass}>
          {children}
        </a>
      );
    },
    useLocation: () => ({ pathname: "/staffs/dashboard" }),
  }),
  { virtual: true }
);

jest.mock("../../../context/ThemeContext", () => ({
  useTheme: () => ({ theme: "light", setTheme: jest.fn() }),
}));

jest.mock("../../../context/StaffAuthContext", () => ({
  useStaffAuth: () => ({ logout: jest.fn() }),
}));

describe("StaffSidebar Help item", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test.each(["admin", "coo", "csa", "moderator"])(
    "renders Help as non-clickable with Soon badge for %s role",
    (role) => {
      localStorage.setItem("staff_role", role);
      localStorage.setItem(
        "staff_info",
        JSON.stringify({ firstname: "Ada", surname: "Okafor", role })
      );

      render(
        <StaffSidebar
          collapsed={false}
          setCollapsed={jest.fn()}
          isOpen={true}
          onClose={jest.fn()}
        />
      );

      expect(screen.queryByRole("link", { name: /Help/i })).not.toBeInTheDocument();
      expect(screen.getByTitle("Help (Soon)")).toBeInTheDocument();
      expect(screen.getByText("Help")).toBeInTheDocument();
      expect(screen.getByText("Soon")).toBeInTheDocument();
    }
  );
});
