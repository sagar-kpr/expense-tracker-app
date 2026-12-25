const ERRORS: [string, string][] = [
  ["auth/invalid-email", "Enter a valid email address."],
  ["auth/invalid-credential", "Wrong email or password."],
  ["auth/email-already-in-use", "This email already has an account. Log in instead."],
  ["auth/weak-password", "Use at least 6 characters for your password."],
  ["auth/network-request-failed", "Check your internet connection and try again."],
  ["auth/too-many-requests", "Too many attempts. Wait a few minutes and try again."],
];

export const getAuthMessage = (error: unknown) => {
  const text = error instanceof Error ? `${(error as { code?: string }).code || ""} ${error.message}` : "";

  return ERRORS.find(([code]) => text.includes(code))?.[1] || "Something went wrong. Please try again.";
};

export const isEmailError = (error: unknown) => /auth\/(?:invalid-email|email-already-in-use)/.test(error instanceof Error ? `${(error as { code?: string }).code || ""} ${error.message}` : "");
