import { normalizeBillingCycle } from "./billingCycle";

describe("normalizeBillingCycle", () => {
  test("preserves canonical billing cycle strings", () => {
    expect(normalizeBillingCycle("monthly")).toBe("monthly");
    expect(normalizeBillingCycle("quarterly")).toBe("quarterly");
    expect(normalizeBillingCycle("semi_annual")).toBe("semi_annual");
    expect(normalizeBillingCycle("annual")).toBe("annual");
  });

  test("extracts duration string from TrainingDurationModal option objects", () => {
    expect(
      normalizeBillingCycle({ duration: "monthly", months: 1, price: 5000 })
    ).toBe("monthly");
    expect(normalizeBillingCycle({ billing_cycle: "quarterly" })).toBe(
      "quarterly"
    );
    expect(normalizeBillingCycle({ billingCycle: "semi-annual" })).toBe(
      "semi_annual"
    );
    expect(normalizeBillingCycle({ key: "Annual" })).toBe("annual");
  });

  test("maps common UI variants like termwise and semi-annual", () => {
    expect(normalizeBillingCycle("TERMWISE")).toBe("quarterly");
    expect(normalizeBillingCycle("term")).toBe("quarterly");
    expect(normalizeBillingCycle("semi-annual")).toBe("semi_annual");
    expect(normalizeBillingCycle("annually")).toBe("annual");
  });

  test("returns undefined for non-string or invalid values", () => {
    expect(normalizeBillingCycle("")).toBeUndefined();
    expect(normalizeBillingCycle(null)).toBeUndefined();
    expect(normalizeBillingCycle(undefined)).toBeUndefined();
    expect(normalizeBillingCycle(["monthly"])).toBeUndefined();
    expect(normalizeBillingCycle(123)).toBeUndefined();
    expect(normalizeBillingCycle({ price: 5000 })).toBeUndefined();
    expect(normalizeBillingCycle("weekly")).toBeUndefined();
  });
});
