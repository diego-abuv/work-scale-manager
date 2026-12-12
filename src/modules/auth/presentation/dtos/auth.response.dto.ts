import { ApiProperty } from '@nestjs/swagger';
import { USER_ROLES, type UserRole } from '../../domain/user.entity.js';

export class UserResponseDto {
  @ApiProperty({ example: 'd03843c5-1913-429f-9c46-574ecf64737f' })
  id: string;

  @ApiProperty({ example: 'ana@acme.com' })
  email: string;

  @ApiProperty({ enum: USER_ROLES, example: 'HR' })
  role: UserRole;

  @ApiProperty({
    example: 'd03843c5-1913-429f-9c46-574ecf64737f',
    nullable: true,
    type: String,
  })
  employeeId: string | null;

  @ApiProperty({ example: '2026-01-01T10:00:00.000Z' })
  createdAt: Date;

  @ApiProperty({ example: '2026-01-02T10:00:00.000Z' })
  updatedAt: Date;
}

export class LoginUserDto {
  @ApiProperty({ example: 'd03843c5-1913-429f-9c46-574ecf64737f' })
  id: string;

  @ApiProperty({ example: 'ana@acme.com' })
  email: string;

  @ApiProperty({ enum: USER_ROLES, example: 'HR' })
  role: UserRole;

  @ApiProperty({ example: 'c03843c5-1913-429f-9c46-574ecf64737f' })
  companyId: string;
}

export class LoginResponseDto {
  @ApiProperty({ example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' })
  accessToken: string;

  @ApiProperty({
    example: 'xJ8vK2mQ9pL4wR7tY1uI3oP5sD6fG8hJ0kL2mN4bV6cX8zA0qW2eR4tY6u',
  })
  refreshToken: string;

  @ApiProperty({ example: 'Bearer' })
  tokenType: string;

  @ApiProperty({ example: '1h' })
  expiresIn: string;

  @ApiProperty({ example: '7d' })
  refreshExpiresIn: string;

  @ApiProperty({ type: LoginUserDto })
  user: LoginUserDto;
}

export class AuthMeResponseDto {
  @ApiProperty({ example: 'd03843c5-1913-429f-9c46-574ecf64737f' })
  userId: string;

  @ApiProperty({ example: 'c03843c5-1913-429f-9c46-574ecf64737f' })
  companyId: string;

  @ApiProperty({ example: 'ana@acme.com' })
  email: string;

  @ApiProperty({ enum: USER_ROLES, example: 'HR' })
  role: UserRole;
}
