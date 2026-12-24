export function maskEmail(email: string) {
  const [name, domain] = email.split('@');
  if (!domain || name.length <= 2) return `${name}*@${domain ?? ''}`;
  return `${name[0]}${'*'.repeat(name.length - 2)}${name[name.length - 1]}@${domain}`;
}
