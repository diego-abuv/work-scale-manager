export const USER_ROLES = ['ADMIN', 'HR', 'EMPLOYEE'] as const;

export type UserRole = (typeof USER_ROLES)[number];
