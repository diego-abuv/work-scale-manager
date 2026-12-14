export const PASSWORD_HASHER = Symbol('PASSWORD_HASHER');

export interface IPasswordHasher {
  hash(password: string): Promise<string>;
  compare(password: string, hash: string): Promise<boolean>;
}

export const DUMMY_PASSWORD_HASH =
  '$2b$10$ogUZjOYD9gSj/b3isZqGcO5J7ctHrt4GO05Oa8aicLPyMAv9gxZby';
