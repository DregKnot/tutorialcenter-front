import {
  WORLD_COUNTRY_CODES,
  AFRICAN_COUNTRY_CODES,
  formatPhoneWithCountryCode,
  parsePhoneAndCountryCode,
  isValidPhoneNumber,
  isValidInternationalPhone,
} from "./countryCodes";

describe("countryCodes worldwide support", () => {
  test("includes countries around the world and keeps AFRICAN_COUNTRY_CODES alias", () => {
    expect(AFRICAN_COUNTRY_CODES).toBe(WORLD_COUNTRY_CODES);
    expect(WORLD_COUNTRY_CODES.length).toBeGreaterThan(180);

    const codes = new Set(WORLD_COUNTRY_CODES.map((c) => c.code));
    expect(codes.has("+234")).toBe(true); // Nigeria
    expect(codes.has("+44")).toBe(true); // UK
    expect(codes.has("+1")).toBe(true); // US/Canada
    expect(codes.has("+91")).toBe(true); // India
    expect(codes.has("+33")).toBe(true); // France
    expect(codes.has("+49")).toBe(true); // Germany
    expect(codes.has("+81")).toBe(true); // Japan
    expect(codes.has("+61")).toBe(true); // Australia
    expect(codes.has("+971")).toBe(true); // UAE
    expect(codes.has("+55")).toBe(true); // Brazil
  });

  test("formats and validates international numbers cleanly", () => {
    expect(formatPhoneWithCountryCode("+44", "07911 123456")).toBe("+447911123456");
    expect(formatPhoneWithCountryCode("+91", "98765-43210")).toBe("+919876543210");
    expect(formatPhoneWithCountryCode("+1", "(555) 123-4567")).toBe("+15551234567");
    expect(formatPhoneWithCountryCode("+234", "08012345678")).toBe("+2348012345678");
    expect(formatPhoneWithCountryCode("+683", "4000")).toBe("+6834000");

    expect(isValidPhoneNumber("+91", "9876543210")).toBe(true);
    expect(isValidPhoneNumber("+683", "4000")).toBe(true);
    expect(isValidPhoneNumber("+44", "12")).toBe(false);

    expect(isValidInternationalPhone("+33 6 12 34 56 78")).toBe(true);
    expect(isValidInternationalPhone("+1 (555) 123-4567")).toBe(true);
    expect(isValidInternationalPhone("00447911123456")).toBe(true);
    expect(isValidInternationalPhone("+01234567")).toBe(false);
    expect(isValidInternationalPhone("123")).toBe(false);
  });

  test("parses country code longest-prefix-first", () => {
    expect(parsePhoneAndCountryCode("+18765551234")).toEqual({
      countryCode: "+1876",
      localNumber: "5551234",
    });
    expect(parsePhoneAndCountryCode("+971501234567")).toEqual({
      countryCode: "+971",
      localNumber: "501234567",
    });
  });
});
