import { env } from './env';

export const resolveAvatarSrc = (image: string): string =>
  new URL(image, env.API_URL).toString();
