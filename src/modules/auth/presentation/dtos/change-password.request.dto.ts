import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class ChangePasswordRequestDto {
  @ApiProperty({ example: 'Secret123!' })
  @IsString()
  @MinLength(1)
  currentPassword: string;

  @ApiProperty({
    example: 'New-secret123!',
    description:
      'At least 8 characters and at most 72 bytes, with lowercase, uppercase, number and special character',
  })
  @IsString()
  @MinLength(8, { message: 'password must have at least 8 characters' })
  @MaxLength(72, { message: 'password must have at most 72 bytes' })
  @Matches(/[a-z]/, { message: 'password must contain a lowercase letter' })
  @Matches(/[A-Z]/, { message: 'password must contain an uppercase letter' })
  @Matches(/[0-9]/, { message: 'password must contain a number' })
  @Matches(/[^A-Za-z0-9]/, {
    message: 'password must contain a special character',
  })
  newPassword: string;
}
