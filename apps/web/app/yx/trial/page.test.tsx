import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import YxTrialPage from './page';
import { apiFetch } from '../../../lib/api-client';

jest.mock('../../../lib/api-client', () => ({ apiFetch: jest.fn() }));
jest.mock('../../../lib/bot-challenge', () => ({ botChallengeToken: jest.fn().mockResolvedValue(null) }));

const fill = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('/yx/trial', () => {
  beforeEach(() => jest.mocked(apiFetch).mockReset());

  it('starts an HR trial through POST /signup', async () => {
    jest.mocked(apiFetch).mockResolvedValue({ created: true } as never);
    render(<YxTrialPage />);
    expect(screen.getByRole('heading', { name: 'Start your YukthiX trial' })).toBeTruthy();
    fill(/Company name/, 'Kaveri Foods');
    fill(/Your name/, 'Lakshmi');
    fill(/Work email/, 'Lakshmi@Kaveri.test');
    fireEvent.click(screen.getByRole('button', { name: /trial/i }));
    await waitFor(() => expect(apiFetch).toHaveBeenCalledTimes(1));
    const [path, init] = jest.mocked(apiFetch).mock.calls[0];
    expect(path).toBe('/signup');
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({ company: 'Kaveri Foods', slug: 'kaveri-foods', name: 'Lakshmi', email: 'lakshmi@kaveri.test' });
    expect(await screen.findByRole('status')).toBeTruthy();
  });

  it('sends nothing while a required field is empty', async () => {
    render(<YxTrialPage />);
    fill(/Company name/, 'Kaveri Foods');
    fireEvent.click(screen.getByRole('button', { name: /trial/i }));
    await new Promise((r) => setTimeout(r, 50));
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('shows the API error and stays on the form', async () => {
    jest.mocked(apiFetch).mockRejectedValue(new Error('The company code "kaveri-foods" is taken. Choose another.'));
    render(<YxTrialPage />);
    fill(/Company name/, 'Kaveri Foods');
    fill(/Your name/, 'Lakshmi');
    fill(/Work email/, 'lakshmi@kaveri.test');
    fireEvent.click(screen.getByRole('button', { name: /trial/i }));
    expect(await screen.findByText(/is taken/)).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });
});
