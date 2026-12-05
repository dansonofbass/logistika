"use client";
export function SubmissionSpinner() {
  return (
    <svg
      className="submission-spinner"
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeWidth="2"
        opacity=".25"
      />
      <path
        d="M12 3a9 9 0 0 1 9 9"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
export default function FormFeedback({ message }: { message: string }) {
  return (
    <p className="error form-feedback" role="alert">
      {message}
    </p>
  );
}
