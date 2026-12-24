export function scrubQueryString(urlStr: string): string {
  try {
    const url = new URL(urlStr);
    return url.pathname;
  } catch {
    const queryIndex = urlStr.indexOf('?');
    return queryIndex === -1 ? urlStr : urlStr.slice(0, queryIndex);
  }
}
