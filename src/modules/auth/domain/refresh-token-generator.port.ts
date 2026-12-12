export const REFRESH_TOKEN_GENERATOR = Symbol('REFRESH_TOKEN_GENERATOR');

export const REFRESH_TOKEN_TTL_MS = Symbol('REFRESH_TOKEN_TTL_MS');

export interface RefreshTokenPair {
  token: string;
  tokenHash: string;
}

export interface IRefreshTokenGenerator {
  generate(): RefreshTokenPair;
  hash(token: string): string;
}
