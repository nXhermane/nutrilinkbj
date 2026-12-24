import { isIP } from 'node:net';

export function isValidIp(ip: string | null | undefined): boolean {
  if (!ip) return false;
  return isIP(ip.trim()) !== 0;
}
