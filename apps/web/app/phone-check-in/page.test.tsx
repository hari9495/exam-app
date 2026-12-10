import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { candidateApiFetch } from '../../lib/candidate-api-client';
import PhoneCheckInPage from './page';

jest.mock('../../lib/candidate-api-client', () => ({ candidateApiFetch: jest.fn() }));

// Answer 3221: the phone's page. The camera, the video frame and the canvas are stubbed; the blur check is the real one.
const fetchMock = candidateApiFetch as jest.Mock;
const TOKEN = 't'.repeat(43);
const image = (sharp: boolean) => {
  const a = new Uint8ClampedArray(40 * 40 * 4);
  for (let y = 0; y < 40; y++)
    for (let x = 0; x < 40; x++) {
      const v = sharp ? (((x >> 2) + (y >> 2)) % 2 ? 255 : 0) : 100 + x;
      a.set([v, v, v, 255], (y * 40 + x) * 4);
    }
  return { data: a, width: 40, height: 40 };
};
let frame = image(true);
const photoKinds = () => fetchMock.mock.calls.filter(([p]) => String(p).endsWith('/photo')).map(([, o]) => JSON.parse(o.body).kind);

beforeAll(() => {
  Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { configurable: true, get: () => 640 });
  Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { configurable: true, get: () => 480 });
  HTMLCanvasElement.prototype.getContext = jest.fn(() => ({ drawImage: jest.fn(), getImageData: () => frame })) as never;
  HTMLCanvasElement.prototype.toDataURL = () => 'data:image/jpeg;base64,AAAA';
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: jest.fn().mockResolvedValue({ getTracks: () => [{ stop: jest.fn() }] }) } });
});

beforeEach(() => {
  fetchMock.mockReset();
  sessionStorage.clear();
  frame = image(true);
  window.history.replaceState(null, '', `/phone-check-in#t=${TOKEN}`);
});

describe('Phone check-in page (answer 3221)', () => {
  it('a valid code opens the steps, takes the token out of the address bar, and sends each photo in turn', async () => {
    fetchMock.mockImplementation(async (path: string) => (path === '/phone-checkin/open' ? { checkinId: 'pc-1', key: 'k', candidateName: 'Asha', companyName: 'Kaveri' } : { room: 0 }));
    render(<PhoneCheckInPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Take selfie' }));
    expect(fetchMock).toHaveBeenCalledWith('/phone-checkin/open', { method: 'POST', body: JSON.stringify({ token: TOKEN }) });
    expect(window.location.hash).toBe('');
    await userEvent.click(await screen.findByRole('button', { name: 'Take photo of ID front' }));
    expect(await screen.findByRole('button', { name: 'Take photo of ID back' })).toBeInTheDocument();
    expect(photoKinds()).toEqual(['selfie', 'id_front']);
  });

  it('negative: a used or expired code shows the message and no camera step', async () => {
    fetchMock.mockRejectedValue(Object.assign(new Error('This code has expired or was already used. Make a new one on your laptop.'), { status: 410 }));
    render(<PhoneCheckInPage />);
    expect(await screen.findByText('This code has expired or was already used. Make a new one on your laptop.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Take selfie' })).toBeNull();
  });

  it('negative: no code in the link says so without calling the server', async () => {
    window.history.replaceState(null, '', '/phone-check-in');
    render(<PhoneCheckInPage />);
    expect(await screen.findByText('This link has no code. Scan the code on your laptop again.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('negative: a blurry ID photo is not sent; the hint asks for another', async () => {
    fetchMock.mockImplementation(async (path: string) => (path === '/phone-checkin/open' ? { checkinId: 'pc-1', key: 'k', candidateName: 'Asha', companyName: 'Kaveri' } : { room: 0 }));
    render(<PhoneCheckInPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Take selfie' }));
    frame = image(false);
    await userEvent.click(await screen.findByRole('button', { name: 'Take photo of ID front' }));
    expect(await screen.findByText(/The photo is blurry/)).toBeInTheDocument();
    await waitFor(() => expect(photoKinds()).toEqual(['selfie']));
    expect(screen.getByRole('button', { name: 'Take photo of ID front' })).toBeInTheDocument();
  });
});
