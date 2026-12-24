import { Elysia } from 'elysia';

import type { Clock } from '../providers/clock/clock.interface';
import { SystemClock } from '../providers/clock/system.provider';
import { createDefaultMailer } from '../providers/mailer/mailer.factory';
import type { Mailer } from '../providers/mailer/mailer.interface';
import { createDefaultFileStore } from '../providers/storage/storage.factory';
import type { FileStore } from '../providers/storage/storage.interface';

export interface ProvidersOptions {
  mailer?: Mailer;
  clock?: Clock;
  storage?: FileStore;
}

const defaultMailer: Mailer = createDefaultMailer();
const defaultClock: Clock = new SystemClock();
const defaultStorage: FileStore = createDefaultFileStore();

export const providersPlugin = (options?: ProvidersOptions) =>
  new Elysia({ name: 'providers', seed: options })
    .decorate('mailer', options?.mailer ?? defaultMailer)
    .decorate('clock', options?.clock ?? defaultClock)
    .decorate('storage', options?.storage ?? defaultStorage)
    .as('global');
