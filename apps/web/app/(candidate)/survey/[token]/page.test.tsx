import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useParams } from 'next/navigation';
import SurveyResponsePage from './page';

jest.mock('next/navigation', () => ({ useParams: jest.fn() }));

// W-020 (answer 3213): the survey link renders the kit's SurveyLinkScreen with the company's own questions.
const SURVEY = {
  orgName: 'Acme Corp',
  surveyName: 'Assessment feedback',
  status: 'pending',
  questions: [
    { type: 'rating', prompt: 'How was the test overall?' },
    { type: 'text', prompt: 'Anything we could do better?' },
  ],
};

function api(page: object, post: () => Response | Promise<Response>) {
  const posts: unknown[] = [];
  global.fetch = jest.fn(async (_url, options) => {
    if (options?.method === 'POST') return (posts.push(JSON.parse(options.body as string)), post());
    return new Response(JSON.stringify(page), { status: 200 });
  }) as unknown as typeof fetch;
  return posts;
}

describe('SurveyResponsePage', () => {
  const originalFetch = global.fetch;
  beforeEach(() => (useParams as jest.Mock).mockReturnValue({ token: 'tok-1' }));
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('shows the questions; a rating (pick one) and a comment are sent, then thank you', async () => {
    const posts = api(SURVEY, () => new Response('{}', { status: 201 }));
    render(<SurveyResponsePage />);
    expect(await screen.findByRole('heading', { name: 'Assessment feedback' })).toBeInTheDocument();
    expect(screen.getByText(/Acme Corp would value your feedback/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: '4' }));
    await userEvent.type(screen.getByRole('textbox'), 'Clear instructions');
    await userEvent.click(screen.getByRole('button', { name: 'Submit feedback' }));
    expect(await screen.findByText('Thank you')).toBeInTheDocument();
    expect(posts).toEqual([{ answers: [4, 'Clear instructions'] }]);
  });

  it('every question is optional: sending with nothing answered sends empty answers', async () => {
    const posts = api(SURVEY, () => new Response('{}', { status: 201 }));
    render(<SurveyResponsePage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Submit feedback' }));
    expect(await screen.findByText('Thank you')).toBeInTheDocument();
    expect(posts).toEqual([{ answers: [null, null] }]);
  });

  it('an already answered survey opens on thank you', async () => {
    api({ ...SURVEY, status: 'submitted' }, () => new Response('{}', { status: 201 }));
    render(<SurveyResponsePage />);
    expect(await screen.findByText('Thank you')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit feedback' })).not.toBeInTheDocument();
  });

  it('negative: an unknown link says it is not valid', async () => {
    global.fetch = jest.fn(async () => new Response('{}', { status: 404 })) as unknown as typeof fetch;
    render(<SurveyResponsePage />);
    expect(await screen.findByText("This survey link isn't valid.")).toBeInTheDocument();
  });

  it('negative: sending fails: the answers stay with a message, and sending again works', async () => {
    let fail = true;
    const posts = api(SURVEY, () => new Response('{}', { status: fail ? 500 : 201 }));
    render(<SurveyResponsePage />);
    await userEvent.click(await screen.findByRole('radio', { name: '2' }));
    await userEvent.click(screen.getByRole('button', { name: 'Submit feedback' }));
    expect(await screen.findByText("We couldn't save your answer. Check your connection and try again.")).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '2' })).toHaveAttribute('aria-checked', 'true');
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Submit feedback' }));
    expect(await screen.findByText('Thank you')).toBeInTheDocument();
    expect(posts).toEqual([{ answers: [2, null] }, { answers: [2, null] }]);
  });

  it('negative: a double click while sending sends once; sent already in another tab shows thank you', async () => {
    let release: (r: Response) => void = () => {};
    const posts = api(SURVEY, () => new Promise<Response>((r) => (release = r)));
    render(<SurveyResponsePage />);
    const send = await screen.findByRole('button', { name: 'Submit feedback' });
    await userEvent.click(send);
    await userEvent.click(send);
    expect(send).toHaveAttribute('aria-busy', 'true');
    expect(posts).toHaveLength(1);
    release(new Response('{}', { status: 409 }));
    expect(await screen.findByText('Thank you')).toBeInTheDocument();
  });
});
