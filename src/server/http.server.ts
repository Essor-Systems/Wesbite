import { TRUSTED_ORIGINS } from '../shared/site';

/** Reads a request body as text, failing once it exceeds `maxBytes`. */
export async function readLimitedText(request: Request, maxBytes: number): Promise<string> {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Missing body');
  const decoder = new TextDecoder();
  let size = 0;
  let body = '';
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > maxBytes) throw new Error('Body too large');
      body += decoder.decode(chunk.value, { stream: true });
    }
    return body + decoder.decode();
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }
}

/** Rejects cross-site POST requests using Fetch Metadata, Origin, or Referer. */
export function isAllowedOrigin(request: Request): boolean {
  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return false;
  }

  const requestOrigin = new URL(request.url).origin;
  const origin = request.headers.get('origin');
  if (origin) {
    return origin === requestOrigin || TRUSTED_ORIGINS.includes(origin);
  }

  const referer = request.headers.get('referer');
  if (referer) {
    try {
      const refererOrigin = new URL(referer).origin;
      return refererOrigin === requestOrigin || TRUSTED_ORIGINS.includes(refererOrigin);
    } catch {
      return false;
    }
  }

  // Non-browser clients without Origin/Referer/Sec-Fetch-Site are rejected unless same-origin.
  return fetchSite === 'same-origin' || fetchSite === 'none';
}
