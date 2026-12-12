export interface ChangePasswordCommand {
  companyId: string;
  userId: string;
  currentPassword: string;
  newPassword: string;
}
