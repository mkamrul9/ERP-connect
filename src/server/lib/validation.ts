export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const common = new Set(['password', 'password1', 'password123', '12345678', '123456789', 'qwerty123', 'admin123', 'letmein123', 'welcome123']);
export function passwordProblem(value: unknown): string | null {
  const password = String(value ?? '');
  if (password.length < 8) return 'Use a password with at least 8 characters.';
  if (password.length > 72) return 'Use a password with 72 characters or fewer.';
  if (common.has(password.toLowerCase())) return 'That password is too common. Please choose another.';
  return null;
}
