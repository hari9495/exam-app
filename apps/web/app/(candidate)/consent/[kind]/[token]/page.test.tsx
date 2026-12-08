import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useParams } from 'next/navigation';
import ConsentPage from './page';

jest.mock('next/navigation', () => ({ useParams: jest.fn() }));

// W-020 (answer 3213): the consent link renders the kit's EmailConsentScreen with the live page.
const SOURCED = { orgName: 'Acme Corp', name: 'Ravi', notice: 'Acme keeps your details for 12 months.\nWithdraw any time.' };
const GUARDIAN = { orgName: 'Acme Corp', candidateName: 'Arjun Nair', guardianName: 'Lakshmi Nair' };

function api(page: object, post: (body: { agree: boolean }) => Response | Promise<Response>) {
  const posts: { url: string; body: { agree: boolean } }[] = [];
  global.fetch = jest.fn(async (url, options) => {
    if (options?.method === 'POST') {
      const body = JSON.parse(options.body as string);
      posts.push({ url: String(url), body });
      return post(body);
    }
    return new Response(JSON.stringify(page), { status: 200 });
  }) as unknown as typeof fetch;
  return posts;
}

describe('ConsentPage', () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('sourced: shows the company and its real talent-pool notice; Keep my details records consent', async () => {
    (useParams as jest.Mock).mockReturnValue({ kind: 'sourced', token: 'tok-s' });
    const posts = api(SOURCED, () => new Response('{}', { status: 200 }));
    render(<ConsentPage />);
    expect(await screen.findByText('Keep your details?')).toBeInTheDocument();
    expect(screen.getByText(/Acme keeps your details for 12 months/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Keep my details' }));
    expect(await screen.findByText(/Your details are kept for suitable jobs/)).toBeInTheDocument();
    expect(posts).toEqual([{ url: expect.stringMatching(/\/public\/consent\/sourced\/tok-s$/), body: { agree: true } }]);
  });

  it('sourced: Delete my details says the details are deleted', async () => {
    (useParams as jest.Mock).mockReturnValue({ kind: 'sourced', token: 'tok-s' });
    api(SOURCED, () => new Response('{}', { status: 200 }));
    render(<ConsentPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete my details' }));
    expect(await screen.findByText(/Your details have been deleted/)).toBeInTheDocument();
  });

  it('guardian: names the applicant; I consent and I do not consent each record the answer', async () => {
    (useParams as jest.Mock).mockReturnValue({ kind: 'guardian', token: 'tok-g' });
    const posts = api(GUARDIAN, () => new Response('{}', { status: 200 }));
    const { unmount } = render(<ConsentPage />);
    expect(await screen.findByText(/Arjun Nair has applied for a job at Acme Corp/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'I consent' }));
    expect(await screen.findByText(/the application can go ahead/)).toBeInTheDocument();
    unmount();
    render(<ConsentPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'I do not consent' }));
    expect(await screen.findByText(/will not go further without your consent/)).toBeInTheDocument();
    expect(posts.map((p) => p.body.agree)).toEqual([true, false]);
  });

  it('negative: an unknown kind never calls the API and says the link is not valid', async () => {
    (useParams as jest.Mock).mockReturnValue({ kind: 'other', token: 'tok' });
    global.fetch = jest.fn() as unknown as typeof fetch;
    render(<ConsentPage />);
    expect(await screen.findByText('This link is not valid')).toBeInTheDocument();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('negative: a used or expired link says it is not valid', async () => {
    (useParams as jest.Mock).mockReturnValue({ kind: 'sourced', token: 'gone' });
    global.fetch = jest.fn(async () => new Response('{}', { status: 404 })) as unknown as typeof fetch;
    render(<ConsentPage />);
    expect(await screen.findByText('This link is not valid')).toBeInTheDocument();
  });

  it('negative: saving fails: the question stays with a message, and trying again works', async () => {
    (useParams as jest.Mock).mockReturnValue({ kind: 'guardian', token: 'tok-g' });
    let fail = true;
    api(GUARDIAN, () => new Response('{}', { status: fail ? 500 : 200 }));
    render(<ConsentPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'I consent' }));
    expect(await screen.findByText("We couldn't save your answer. Check your connection and try again.")).toBeInTheDocument();
    expect(screen.getByText(/Arjun Nair has applied/)).toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'I consent' }));
    expect(await screen.findByText(/the application can go ahead/)).toBeInTheDocument();
  });

  it('negative: a double click, or the other answer while saving, sends one answer', async () => {
    (useParams as jest.Mock).mockReturnValue({ kind: 'sourced', token: 'tok-s' });
    let release: (r: Response) => void = () => {};
    const posts = api(SOURCED, () => new Promise<Response>((r) => (release = r)));
    render(<ConsentPage />);
    const keep = await screen.findByRole('button', { name: 'Keep my details' });
    await userEvent.click(keep);
    await userEvent.click(keep);
    await userEvent.click(screen.getByRole('button', { name: 'Delete my details' }));
    expect(keep).toHaveAttribute('aria-busy', 'true');
    expect(posts).toHaveLength(1);
    release(new Response('{}', { status: 200 }));
    expect(await screen.findByText(/Your details are kept/)).toBeInTheDocument();
  });
});
