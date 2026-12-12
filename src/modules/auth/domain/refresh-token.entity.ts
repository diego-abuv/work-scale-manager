import {
  RefreshTokenInvalidExpiresAtError,
  RefreshTokenInvalidTokenHashError,
  RefreshTokenInvalidUserIdError,
} from './errors/auth.errors.js';

export interface CreateRefreshTokenProps {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

export interface ReconstituteRefreshTokenProps extends CreateRefreshTokenProps {
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

function normalizeTokenHash(value: unknown): string {
  const tokenHash = typeof value === 'string' ? value.trim() : '';

  if (tokenHash.length === 0) {
    throw new RefreshTokenInvalidTokenHashError();
  }

  return tokenHash;
}

function normalizeUserId(value: unknown): string {
  const userId = typeof value === 'string' ? value.trim() : '';

  if (userId.length === 0) {
    throw new RefreshTokenInvalidUserIdError();
  }

  return userId;
}

function normalizeExpiresAt(value: unknown, allowPast: boolean): Date {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new RefreshTokenInvalidExpiresAtError();
  }

  if (!allowPast && value.getTime() <= Date.now()) {
    throw new RefreshTokenInvalidExpiresAtError();
  }

  return value;
}

export class RefreshToken {
  readonly id: string;
  readonly userId: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  private _tokenHash: string;
  private _expiresAt: Date;
  private _revokedAt: Date | null;

  private constructor(props: ReconstituteRefreshTokenProps) {
    this.id = props.id;
    this.userId = props.userId;
    this._tokenHash = props.tokenHash;
    this._expiresAt = props.expiresAt;
    this._revokedAt = props.revokedAt;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  static create(props: CreateRefreshTokenProps): RefreshToken {
    const now = new Date();

    return new RefreshToken({
      id: props.id,
      userId: normalizeUserId(props.userId),
      tokenHash: normalizeTokenHash(props.tokenHash),
      expiresAt: normalizeExpiresAt(props.expiresAt, false),
      revokedAt: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  static reconstitute(props: ReconstituteRefreshTokenProps): RefreshToken {
    return new RefreshToken({
      id: props.id,
      userId: normalizeUserId(props.userId),
      tokenHash: normalizeTokenHash(props.tokenHash),
      expiresAt: normalizeExpiresAt(props.expiresAt, true),
      revokedAt: props.revokedAt,
      createdAt: props.createdAt,
      updatedAt: props.updatedAt,
    });
  }

  get tokenHash(): string {
    return this._tokenHash;
  }

  get expiresAt(): Date {
    return this._expiresAt;
  }

  get revokedAt(): Date | null {
    return this._revokedAt;
  }

  isExpired(now: Date = new Date()): boolean {
    return now.getTime() >= this._expiresAt.getTime();
  }

  isRevoked(): boolean {
    return this._revokedAt !== null;
  }

  revoke(now: Date = new Date()): void {
    if (this._revokedAt !== null) return;

    this._revokedAt = now;
  }
}
