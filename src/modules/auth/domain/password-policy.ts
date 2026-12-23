export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_BYTES = 72;
export const PASSWORD_POLICY_DESCRIPTION = `At least ${PASSWORD_MIN_LENGTH} characters and at most ${PASSWORD_MAX_BYTES} bytes, with lowercase, uppercase, number and special character`;

export function passwordPolicyViolations(password: string): string[] {
  const violations: string[] = [];

  if (password.length < PASSWORD_MIN_LENGTH) {
    violations.push(
      `password must have at least ${PASSWORD_MIN_LENGTH} characters`,
    );
  }
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) {
    violations.push(`password must have at most ${PASSWORD_MAX_BYTES} bytes`);
  }
  if (!/[a-z]/.test(password)) {
    violations.push('password must contain a lowercase letter');
  }
  if (!/[A-Z]/.test(password)) {
    violations.push('password must contain an uppercase letter');
  }
  if (!/[0-9]/.test(password)) {
    violations.push('password must contain a number');
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    violations.push('password must contain a special character');
  }

  return violations;
}
