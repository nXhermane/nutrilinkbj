export function generateRandomCharsFromSalt(
  count: number,
  salt: string,
): string {
  const bytes = crypto.getRandomValues(new Uint8Array(count));
  let out = '';
  for (const byte of bytes) {
    out += salt[byte % salt.length];
  }
  return out;
}
