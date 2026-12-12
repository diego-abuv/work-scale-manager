import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class LogoutRequestDto {
  @ApiProperty({
    example: 'xJ8vK2mQ9pL4wR7tY1uI3oP5sD6fG8hJ0kL2mN4bV6cX8zA0qW2eR4tY6u',
  })
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}
