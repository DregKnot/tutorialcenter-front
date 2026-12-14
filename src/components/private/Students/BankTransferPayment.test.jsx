import React from "react";
import { render, waitFor } from "@testing-library/react";
import axios from "axios";
import BankTransferPayment from "./BankTransferPayment.jsx";

jest.mock("axios", () => ({
  get: jest.fn(() => Promise.resolve({ status: 200, data: {} })),
  post: jest.fn(() =>
    Promise.resolve({
      status: 201,
      data: {
        reference: "TC-TEST123",
        access_token: "tok-123",
        amount: 5000,
        currency: "NGN",
        state: "initiated",
      },
    })
  ),
}));

jest.mock("@iconify/react", () => ({
  Icon: () => null,
}));

describe("BankTransferPayment", () => {
  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
  });

  test("extracts canonical string billing_cycle even when passed a duration object", async () => {
    render(
      <BankTransferPayment
        studentId={42}
        enrollments={[
          {
            enrollmentId: 101,
            courseName: "JAMB",
            amount: 5000,
            billingCycle: { duration: "monthly", months: 1, price: 5000 },
            subjects: [{ id: 3 }],
          },
        ]}
      />
    );

    await waitFor(() => {
      expect(axios.post).toHaveBeenCalledTimes(1);
    });

    const [, payload] = axios.post.mock.calls[0];
    expect(payload.billing_cycle).toBe("monthly");
    expect(typeof payload.billing_cycle).toBe("string");
  });

  test("omits invalid billing_cycle instead of sending an invalid value to backend", async () => {
    render(
      <BankTransferPayment
        studentId={42}
        enrollments={[
          {
            enrollmentId: 102,
            courseName: "WAEC",
            amount: 8000,
            billingCycle: "custom_invalid_plan",
          },
        ]}
      />
    );

    await waitFor(() => {
      expect(axios.post).toHaveBeenCalledTimes(1);
    });

    const [, payload] = axios.post.mock.calls[0];
    expect(payload.billing_cycle).toBeUndefined();
  });
});
