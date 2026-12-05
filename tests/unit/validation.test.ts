import { describe, it, expect } from "vitest";
import { requestSchema } from "../../src/lib/validation/request";
import { valid } from "../fixture";
describe("request validation", () => {
  it("accepts Unicode and positive decimals", () =>
    expect(requestSchema.safeParse(valid).success).toBe(true));
  it.each([0, -1, NaN, Infinity])("rejects quantity %s", (quantity) =>
    expect(
      requestSchema.safeParse({
        ...valid,
        products: [{ ...valid.products[0], quantity }],
      }).success,
    ).toBe(false),
  );
  it.each([
    { email: "invalid" },
    { phone: "123" },
    { consent: false },
    { website: "bot" },
    { products: [] },
    { products: Array(16).fill(valid.products[0]) },
    { locale: "de" },
  ])("rejects invalid input %o", (patch) =>
    expect(requestSchema.safeParse({ ...valid, ...patch }).success).toBe(false),
  );
});
