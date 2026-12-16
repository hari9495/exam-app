import { loadPublicForm, sendPublicForm } from './yx-web-forms';

jest.mock('./auth-context', () => ({ useAuth: () => ({ accessToken: null }) }));

// Answer 3332 (2): the public web form talks to the API without a session; it maps the answers to plain states.
describe('public web form calls', () => {
  const reply = (status: number, body: unknown) => Promise.resolve({ ok: status < 300, status, json: async () => body } as Response);
  let calls: [string, RequestInit | undefined][] = [];
  const mock = (status: number, body: unknown = {}) => {
    calls = [];
    global.fetch = jest.fn((url: string, init?: RequestInit) => (calls.push([url, init]), reply(status, body))) as unknown as typeof fetch;
  };
  const send = { answers: { company: 'Kaveri' }, consent: true, files: {}, website: '' };

  it('loads a form without cookies; 410 is closed, 404 or 400 is not found, anything else an error', async () => {
    mock(200, { name: 'F', renderToken: 't' });
    expect(await loadPublicForm('org', 'tok')).toEqual({ state: 'ready', form: { name: 'F', renderToken: 't' } });
    expect(calls[0][1]).toMatchObject({ credentials: 'omit' });
    for (const [s, state] of [[410, 'closed'], [404, 'not-found'], [400, 'not-found'], [500, 'error']] as const) {
      mock(s);
      expect((await loadPublicForm('org', 'tok')).state).toBe(state);
    }
  });

  it('sends answers, consent and the render token (no honeypot when empty); "received" gives no errors', async () => {
    mock(200, { received: true });
    expect(await sendPublicForm('org', 'tok', 'rt', send)).toEqual({});
    expect(JSON.parse(String(calls[0][1]?.body))).toEqual({ answers: { company: 'Kaveri' }, consent: true, renderToken: 'rt', files: [] });
    expect(calls[0][1]).toMatchObject({ method: 'POST', credentials: 'omit' });
  });

  it('field errors come back for the form; closed, busy and server errors are plain messages (negative)', async () => {
    mock(400, { message: 'Some answers need a fix.', errors: { company: 'Answer this question.' } });
    expect(await sendPublicForm('org', 'tok', 'rt', send)).toEqual({ errors: { company: 'Answer this question.' } });
    mock(410, { message: 'This form is no longer taking responses.' });
    await expect(sendPublicForm('org', 'tok', 'rt', send)).rejects.toThrow('This form is no longer taking responses.');
    mock(429, {});
    await expect(sendPublicForm('org', 'tok', 'rt', send)).rejects.toThrow(/Too many tries/);
    mock(500, { message: 'stack trace here' });
    await expect(sendPublicForm('org', 'tok', 'rt', send)).rejects.toThrow('Something went wrong on our side. Try again in a minute.');
  });
});
