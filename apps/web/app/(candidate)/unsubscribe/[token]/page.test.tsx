import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useParams } from 'next/navigation';
import UnsubscribePage from './page';

jest.mock('next/navigation', () => ({ useParams: jest.fn() }));

describe('UnsubscribePage', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    (useParams as jest.Mock).mockReturnValue({ token: 'tok-abc' });
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('renders the org name and current subscribed state, with an Unsubscribe button', async () => {
    global.fetch = jest.fn(async () => new Response(JSON.stringify({ optedOut: false, orgName: 'Acme Corp' }), { status: 200 })) as unknown as typeof fetch;

    render(<UnsubscribePage />);

    expect(await screen.findByText('Acme Corp')).toBeInTheDocument();
    expect(screen.getByText(/subscribed/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /unsubscribe/i })).toBeInTheDocument();
  });

  it('clicking Unsubscribe POSTs optedOut:true and reflects the new state', async () => {
    global.fetch = jest.fn(async (url, options) => {
      const urlString = String(url);
      if (options?.method === 'POST' && urlString.endsWith('/public/unsubscribe/tok-abc')) {
        const body = JSON.parse(options.body as string);
        expect(body).toEqual({ optedOut: true });
        return new Response(JSON.stringify({ optedOut: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ optedOut: false, orgName: 'Acme Corp' }), { status: 200 });
    }) as unknown as typeof fetch;

    render(<UnsubscribePage />);
    await screen.findByText('Acme Corp');

    await userEvent.click(screen.getByRole('button', { name: /unsubscribe/i }));

    expect(await screen.findByText(/unsubscribed/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /re-subscribe/i })).toBeInTheDocument();
  });

  it('clicking Re-subscribe POSTs optedOut:false and reflects the new state', async () => {
    global.fetch = jest.fn(async (url, options) => {
      const urlString = String(url);
      if (options?.method === 'POST' && urlString.endsWith('/public/unsubscribe/tok-abc')) {
        const body = JSON.parse(options.body as string);
        expect(body).toEqual({ optedOut: false });
        return new Response(JSON.stringify({ optedOut: false }), { status: 200 });
      }
      return new Response(JSON.stringify({ optedOut: true, orgName: 'Acme Corp' }), { status: 200 });
    }) as unknown as typeof fetch;

    render(<UnsubscribePage />);
    await screen.findByText('Acme Corp');

    await userEvent.click(screen.getByRole('button', { name: /re-subscribe/i }));

    expect(await screen.findByRole('button', { name: /unsubscribe/i })).toBeInTheDocument();
  });

  it('shows an invalid-link state for an unknown token', async () => {
    global.fetch = jest.fn(async () => new Response('{}', { status: 404 })) as unknown as typeof fetch;

    render(<UnsubscribePage />);

    expect(await screen.findByText(/isn't valid/i)).toBeInTheDocument();
  });

  it('answer 561: an opted-in candidate stops WhatsApp messages here (POST …/whatsapp)', async () => {
    const posts: string[] = [];
    global.fetch = jest.fn(async (url, options) => {
      if (options?.method === 'POST') return (posts.push(String(url)), new Response(JSON.stringify({ whatsappOptedIn: false }), { status: 200 }));
      return new Response(JSON.stringify({ optedOut: false, orgName: 'Acme Corp', whatsappOptedIn: true }), { status: 200 });
    }) as unknown as typeof fetch;
    render(<UnsubscribePage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Stop WhatsApp messages about jobs' }));
    expect(await screen.findByText(/no WhatsApp messages about jobs/)).toBeInTheDocument();
    expect(posts).toEqual([expect.stringMatching(/\/public\/unsubscribe\/tok-abc\/whatsapp$/)]);
  });

  it('answer 561: not opted in: no WhatsApp button', async () => {
    global.fetch = jest.fn(async () => new Response(JSON.stringify({ optedOut: false, orgName: 'Acme Corp', whatsappOptedIn: false }), { status: 200 })) as unknown as typeof fetch;
    render(<UnsubscribePage />);
    await screen.findByText('Acme Corp');
    expect(screen.queryByRole('button', { name: /WhatsApp/ })).not.toBeInTheDocument();
  });
  it('W-020 negative: saving fails: the page says so, stays as it was, and the button works again', async () => {
    global.fetch = jest.fn(async (_url, options) =>
      options?.method === 'POST' ? new Response('{}', { status: 500 }) : new Response(JSON.stringify({ optedOut: false, orgName: 'Acme Corp' }), { status: 200 }),
    ) as unknown as typeof fetch;
    render(<UnsubscribePage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Unsubscribe' }));
    expect(await screen.findByText("We couldn't save your answer. Check your connection and try again.")).toBeInTheDocument();
    expect(screen.getByText('You are subscribed to emails from this organization.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Unsubscribe' })).not.toHaveAttribute('aria-busy');
  });

  it('W-020 negative: a double click while saving sends one request, and the button shows it is busy', async () => {
    let release: (r: Response) => void = () => {};
    const posts: string[] = [];
    global.fetch = jest.fn((url, options) => {
      if (options?.method === 'POST') return (posts.push(String(url)), new Promise<Response>((r) => (release = r)));
      return Promise.resolve(new Response(JSON.stringify({ optedOut: false, orgName: 'Acme Corp' }), { status: 200 }));
    }) as unknown as typeof fetch;
    render(<UnsubscribePage />);
    const button = await screen.findByRole('button', { name: 'Unsubscribe' });
    await userEvent.click(button);
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(posts).toHaveLength(1);
    release(new Response(JSON.stringify({ optedOut: true }), { status: 200 }));
    expect(await screen.findByRole('button', { name: 'Re-subscribe' })).toBeInTheDocument();
  });
});
