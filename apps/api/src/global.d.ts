import type { UserRow } from '@nutrilink/database';

type DatabaseInstant = NonNullable<UserRow['lastLoginAt']>;

declare global {
  namespace Temporal {
    class Instant {
      static fromEpochMilliseconds(epochMilliseconds: number): DatabaseInstant;
      static from(value: string): DatabaseInstant;
      epochMilliseconds: number;
      toString(): string;
    }
  }
}
