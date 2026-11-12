import { afterAll, afterEach, describe, expect, spyOn, test } from 'bun:test';
import { emptyContactFields, submitContact } from '../src/lib/contact';

const config = { apiKey: 'test-api-key', from: 'Essor Systems <website@essorsystems.com>' };
const valid = {
  ...emptyContactFields(),
  name: 'Camille Dupont',
  company: 'Transports Exemple',
  email: 'camille@example.com',
  phone: '+33 6 12 34 56 78',
  message: 'Nous souhaitons simplifier notre planning.',
};
function request(fields: Record<string, string> = valid, origin = 'https://essorsystems.com') {
  return new Request('https://essorsystems.com/', {
    method: 'POST',
    headers: { origin, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields),
  });
}
const fetchSpy = spyOn(globalThis, 'fetch');
afterEach(() => {
  fetchSpy.mockReset();
});
afterAll(() => {
  fetchSpy.mockRestore();
});

describe('contact submissions', () => {
  test('sends to the fixed recipient, uses reply-to, and preserves the idempotency key', async () => {
    fetchSpy.mockResolvedValue(Response.json({ id: 'accepted-message' }));
    const result = await submitContact({ request: request(), config });
    expect(result.state).toEqual({ kind: 'success' });
    const call = fetchSpy.mock.calls[0];
    expect(call?.[0]).toBe('https://api.resend.com/emails');
    const options = call?.[1];
    expect(options?.headers).toMatchObject({
      'Idempotency-Key': expect.stringContaining(`contact/${valid.submissionId}/`),
    });
    expect(JSON.parse(String(options?.body))).toMatchObject({
      to: ['contact@essorsystems.com'],
      reply_to: valid.email,
      text: expect.stringContaining(valid.message),
    });
    expect(JSON.parse(String(options?.body))).not.toHaveProperty('html');
    expect(JSON.parse(String(options?.body)).text).toContain('Téléphone : +33612345678');
  });
  test('accepts the configured public HTTPS origin behind a proxy', async () => {
    fetchSpy.mockResolvedValue(Response.json({ id: 'accepted-message' }));
    const proxiedRequest = new Request('http://essorsystems.com/', {
      method: 'POST',
      headers: {
        origin: 'https://essorsystems.com',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams(valid),
    });
    const result = await submitContact({
      request: proxiedRequest,
      config,
      publicOrigin: 'https://essorsystems.com',
    });
    expect(result.state).toEqual({ kind: 'success' });
  });
  test('deduplicates identical retries and gives edited messages a new key', async () => {
    fetchSpy.mockResolvedValueOnce(Response.json({ id: 'accepted-message' }));
    fetchSpy.mockResolvedValueOnce(Response.json({ id: 'accepted-message' }));
    fetchSpy.mockResolvedValueOnce(Response.json({ id: 'accepted-message' }));
    await submitContact({ request: request(), config });
    await submitContact({ request: request(), config });
    await submitContact({
      request: request({ ...valid, message: 'Une nouvelle version de notre demande.' }),
      config,
    });
    const keys = fetchSpy.mock.calls.map((call) =>
      new Headers(call[1]?.headers).get('Idempotency-Key'),
    );
    expect(keys[0]).toBe(keys[1]);
    expect(keys[2]).not.toBe(keys[0]);
  });
  test('rejects invalid email addresses and preserves the message', async () => {
    const result = await submitContact({
      request: request({ ...valid, email: 'invalid' }),
      config,
    });
    expect(result.state).toMatchObject({ kind: 'error', status: 400 });
    expect(result.fields.message).toBe(valid.message);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  test('accepts local phone numbers and includes the callback number in the email', async () => {
    fetchSpy.mockResolvedValue(Response.json({ id: 'accepted-message' }));
    const result = await submitContact({
      request: request({ ...valid, phone: '  06 12 34 56 78  ' }),
      config,
    });
    expect(result.state).toEqual({ kind: 'success' });
    expect(result.fields.phone).toBe('06 12 34 56 78');
    const options = fetchSpy.mock.calls[0]?.[1];
    expect(JSON.parse(String(options?.body)).text).toContain('Téléphone : +33612345678');
  });
  test('defaults the phone country to France', () => {
    expect(emptyContactFields().phoneCountry).toBe('FR');
  });
  test('normalizes national numbers using the selected country', async () => {
    fetchSpy.mockResolvedValue(Response.json({ id: 'accepted-message' }));
    const result = await submitContact({
      request: request({ ...valid, phoneCountry: 'GB', phone: '020 7946 0018' }),
      config,
    });
    expect(result.state).toEqual({ kind: 'success' });
    expect(result.fields.phoneCountry).toBe('GB');
    expect(result.fields.phone).toBe('020 7946 0018');
    const options = fetchSpy.mock.calls[0]?.[1];
    expect(JSON.parse(String(options?.body)).text).toContain('Téléphone : +442079460018');
  });
  test('accepts an international number even when its prefix differs from the selected country', async () => {
    fetchSpy.mockResolvedValue(Response.json({ id: 'accepted-message' }));
    const result = await submitContact({
      request: request({ ...valid, phoneCountry: 'FR', phone: '+44 20 7946 0018' }),
      config,
    });
    expect(result.state).toEqual({ kind: 'success' });
    const options = fetchSpy.mock.calls[0]?.[1];
    expect(JSON.parse(String(options?.body)).text).toContain('Téléphone : +442079460018');
  });
  test('rejects missing or unsupported phone countries without sending', async () => {
    for (const phoneCountry of ['', 'ZZ', 'France', '+33']) {
      const result = await submitContact({ request: request({ ...valid, phoneCountry }), config });
      expect(result.state).toMatchObject({ kind: 'error', status: 400 });
      expect(fetchSpy).not.toHaveBeenCalled();
    }
  });
  test('preserves the selected country and entered number when delivery fails', async () => {
    fetchSpy.mockRejectedValue(new Error('network failed'));
    const result = await submitContact({
      request: request({ ...valid, phoneCountry: 'GB', phone: '020 7946 0018' }),
      config,
    });
    expect(result.state).toMatchObject({ kind: 'error', status: 502 });
    expect(result.fields.phoneCountry).toBe('GB');
    expect(result.fields.phone).toBe('020 7946 0018');
  });
  test('rejects missing and invalid callback numbers without sending', async () => {
    for (const phone of ['', '123', 'appelez-moi', '1234567890123456', '06\r\n12 34 56 78']) {
      const result = await submitContact({ request: request({ ...valid, phone }), config });
      expect(result.state).toMatchObject({ kind: 'error', status: 400 });
      expect(result.fields.phone).toBe(phone.trim());
      expect(fetchSpy).not.toHaveBeenCalled();
    }
  });
  test('rejects cross-origin submissions', async () => {
    const result = await submitContact({
      request: request(valid, 'https://other.example'),
      config,
      publicOrigin: 'https://essorsystems.com',
    });
    expect(result.state).toMatchObject({ kind: 'error', status: 400 });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  test('rejects the honeypot without sending', async () => {
    const result = await submitContact({ request: request({ ...valid, website: 'spam' }), config });
    expect(result.state).toMatchObject({ kind: 'error', status: 400 });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  test('rejects oversized request bodies', async () => {
    const result = await submitContact({
      request: request({ ...valid, message: 'a'.repeat(25_000) }),
      config,
    });
    expect(result.state).toMatchObject({ kind: 'error', status: 400 });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  test('rejects invalid submission identifiers', async () => {
    const result = await submitContact({
      request: request({ ...valid, submissionId: 'bad\r\nheader' }),
      config,
    });
    expect(result.state).toMatchObject({ kind: 'error', status: 400 });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  test('does not claim success when email is unconfigured', async () => {
    const result = await submitContact({
      request: request(),
      config: { apiKey: undefined, from: undefined },
    });
    expect(result.state).toMatchObject({ kind: 'error', status: 503 });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  test('preserves fields when the provider rejects delivery', async () => {
    fetchSpy.mockResolvedValue(
      Response.json({ message: 'private provider diagnostic' }, { status: 429 }),
    );
    const result = await submitContact({ request: request(), config });
    expect(result.state).toMatchObject({ kind: 'error', status: 502 });
    expect(result.fields).toEqual(valid);
    expect(JSON.stringify(result.state)).not.toContain('private provider diagnostic');
  });
  test('does not claim success on a malformed provider receipt', async () => {
    fetchSpy.mockResolvedValue(Response.json({ error: 'unexpected' }));
    const result = await submitContact({ request: request(), config });
    expect(result.state).toMatchObject({ kind: 'error', status: 502 });
  });
  test('handles transport failures without discarding the message', async () => {
    fetchSpy.mockRejectedValue(new Error('network failed'));
    const result = await submitContact({ request: request(), config });
    expect(result.state).toMatchObject({ kind: 'error', status: 502 });
    expect(result.fields.message).toBe(valid.message);
  });
});
