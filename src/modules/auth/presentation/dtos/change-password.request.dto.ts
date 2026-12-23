import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';
import { PASSWORD_POLICY_DESCRIPTION } from '../../domain/password-policy.js';
import { IsStrongPassword } from '../validators/strong-password.validator.js';

export class ChangePasswordRequestDto {
  @ApiProperty({ example: 'Secret123!' })
  @IsString()
  @MinLength(1)
  currentPassword: string;

  @ApiProperty({
    example: 'New-secret123!',
    description: PASSWORD_POLICY_DESCRIPTION,
  })
  @IsString()
  @IsStrongPassword()
  newPassword: string;
}
