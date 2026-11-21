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

/** Accepts same-origin requests and requests from the configured public origin. */
export function isAllowedOrigin(request: Request, publicOrigin?: string | undefined): boolean {
  const origin = request.headers.get('origin');
  return origin !== null && (origin === new URL(request.url).origin || origin === publicOrigin);
}
