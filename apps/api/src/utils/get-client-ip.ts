import { isValidIp } from './is-valid-ip';

export function getClientIp(request: Request): string {
  //Cloudflare / Render
  const cfConnectingIp = request.headers.get('cf-connecting-ip');
  if (isValidIp(cfConnectingIp)) {
    return cfConnectingIp!.trim();
  }

  // Google Cloud Load Balancer
  const gcpClientIp = request.headers.get('x-client-ip');
  if (isValidIp(gcpClientIp)) {
    return gcpClientIp!.trim();
  }

  const realIp = request.headers.get('x-real-ip');
  if (isValidIp(realIp)) {
    return realIp!.trim();
  }

  // X-Forwarded-For
  const xForwardedFor = request.headers.get('x-forwarded-for');
  if (xForwardedFor) {
    const firstIp = xForwardedFor.split(',')[0]?.trim();
    if (isValidIp(firstIp)) {
      return firstIp!;
    }
  }

  //Fallback local / dev / tests
  return '127.0.0.1';
}
