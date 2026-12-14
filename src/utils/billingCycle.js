export const VALID_BILLING_CYCLES = Object.freeze([
  "monthly",
  "quarterly",
  "semi_annual",
  "annual",
]);

const BILLING_CYCLE_ALIASES = Object.freeze({
  monthly: "monthly",
  quarterly: "quarterly",
  term: "quarterly",
  termwise: "quarterly",
  semi_annual: "semi_annual",
  semiannual: "semi_annual",
  annual: "annual",
  annually: "annual",
});

/**
 * Extracts and normalizes a canonical billing_cycle slug ("monthly" |
 * "quarterly" | "semi_annual" | "annual") from either a string or a duration
 * option object (such as TrainingDurationModal's `{ duration, months, price }`).
 * Returns `undefined` when the input cannot be mapped to a valid cycle.
 */
export function normalizeBillingCycle(value) {
  let raw = value;

  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    raw =
      raw.duration ??
      raw.billing_cycle ??
      raw.billingCycle ??
      raw.key ??
      raw.value ??
      raw.cycle ??
      raw.slug;
  }

  if (typeof raw !== "string") {
    return undefined;
  }

  const normalizedKey = raw
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  const canonical = BILLING_CYCLE_ALIASES[normalizedKey];
  return VALID_BILLING_CYCLES.includes(canonical) ? canonical : undefined;
}
