const DURATION_PATTERN = /^(\d+)([smhd])$/;

const MULTIPLIERS_IN_MILLISECONDS: Record<string, number> = {
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
};

export function durationToMilliseconds(duration: string): number {
  const match = DURATION_PATTERN.exec(duration);

  if (!match || match[1] === undefined || match[2] === undefined) {
    throw new Error(`Invalid duration: ${duration}`);
  }

  return Number(match[1]) * MULTIPLIERS_IN_MILLISECONDS[match[2]];
}
