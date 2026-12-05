import { describe, it, expect } from "vitest";
import {
  submissionErrorCode,
  submissionErrorCodes,
} from "../../src/lib/validation/submission-errors";
describe("customer-safe submission feedback", () => {
  it.each(submissionErrorCodes)("retains the supported code %s", (code) =>
    expect(submissionErrorCode(code)).toBe(code),
  );
  it.each([
    undefined,
    null,
    {},
    "private backend exception",
    "AUTH_FAILED",
    "constructor",
  ])("uses a safe fallback for an untrusted code", (code) =>
    expect(submissionErrorCode(code)).toBe("SUBMISSION_UNCONFIRMED"),
  );
});
