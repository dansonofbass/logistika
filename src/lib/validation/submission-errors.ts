export const submissionErrorCodes = [
  "INVALID_REQUEST",
  "INVALID_IMAGE",
  "REQUEST_TOO_LARGE",
  "SERVICE_UNAVAILABLE",
  "SERVICE_BUSY",
  "SUBMISSION_TIMEOUT",
  "SUBMISSION_UNCONFIRMED",
] as const;
export type SubmissionErrorCode = (typeof submissionErrorCodes)[number];
export function submissionErrorCode(value: unknown): SubmissionErrorCode {
  return typeof value === "string" &&
    (submissionErrorCodes as readonly string[]).includes(value)
    ? (value as SubmissionErrorCode)
    : "SUBMISSION_UNCONFIRMED";
}
