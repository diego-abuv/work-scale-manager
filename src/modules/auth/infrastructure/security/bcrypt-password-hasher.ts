import { Injectable } from '@nestjs/common';
import bcrypt from 'bcrypt';
import type { IPasswordHasher } from '../../domain/password-hasher.port.js';

const SALT_ROUNDS = 10;

@Injectable()
export class BcryptPasswordHasher implements IPasswordHasher {
  async hash(password: string): Promise<string> {
    return bcrypt.hash(password, SALT_ROUNDS);
  }

  async compare(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }
}
