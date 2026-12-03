/** The share of the slides seen, as a whole percent. A course with no slides is not started. */
export function slidePercent(seen: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.round((seen / total) * 100));
}

/** A courtesy check before sending, so a typo is caught at once. The API checks the address again. */
export function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

/** Whether every question has an answer. */
export function allAnswered(questionIds: string[], answers: Record<string, number>): boolean {
  return questionIds.length > 0 && questionIds.every((id) => answers[id] !== undefined);
}

const EMAIL_KEY = 'learn:email';

/** The email last used on this device, so a person coming back does not type it again. Missing storage is fine. */
export function readSavedEmail(): string {
  try {
    return window.localStorage.getItem(EMAIL_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveEmail(email: string): void {
  try {
    window.localStorage.setItem(EMAIL_KEY, email);
  } catch {
    // The email is a convenience; without storage it is simply asked for again.
  }
}
