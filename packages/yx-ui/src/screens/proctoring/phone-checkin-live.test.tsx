import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { IdentityCheckScreen, PhoneCheckInScreen, type LivePhoneCheckIn, type LivePhonePairing } from './candidate';

// Answers 3221, 3222: the phone check-in, laptop and phone.
const PAIR: LivePhonePairing = { candidateName: 'Arjun Nair', companyName: 'Kaveri', mode: 'required', qr: 'data:image/png;base64,AAAA', link: 'https://x.test/phone-check-in#t=abc', state: 'waiting', review: null, onNewCode: vi.fn() };
const PHONE: LivePhoneCheckIn = { state: 'ready', step: 'selfie', room: 0, camera: <video aria-label="Camera" />, hint: 'Look at the camera.', busy: false, complete: false, onCapture: vi.fn(), onFinish: vi.fn() };

describe('PRC-25 phone check-in (live)', () => {
  it('the laptop shows the real code, tells about Aadhaar before the photo, and offers this computer instead', () => {
    render(<IdentityCheckScreen pairing={PAIR} />);
    expect(screen.getByRole('img', { name: /Scan with your phone camera/ }).getAttribute('src')).toBe(PAIR.qr);
    expect(screen.getByText(/cover the first 8 digits/)).toBeTruthy();
    expect(screen.getByRole('link', { name: "No phone? Use this computer's camera" }).getAttribute('href')).toBe(PAIR.link);
    expect(screen.getByRole('status').textContent).toMatch('Waiting for your phone');
  });

  it('negative: an expired code says so and makes a new one; required mode waits with no way on', async () => {
    const onNewCode = vi.fn();
    const { rerender } = render(<IdentityCheckScreen pairing={{ ...PAIR, state: 'expired', onNewCode }} />);
    await userEvent.click(screen.getByRole('button', { name: 'New code' }));
    expect(onNewCode).toHaveBeenCalled();
    rerender(<IdentityCheckScreen pairing={{ ...PAIR, state: 'done', review: 'pending' }} />);
    expect(screen.getByText(/The test starts once they approve it/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
  });

  it('approved: Continue; refused: no way on', async () => {
    const onContinue = vi.fn();
    const { rerender } = render(<IdentityCheckScreen pairing={{ ...PAIR, review: 'cleared', onContinue }} />);
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onContinue).toHaveBeenCalled();
    rerender(<IdentityCheckScreen pairing={{ ...PAIR, review: 'refused' }} />);
    expect(screen.getByText('Your ID check was refused')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
  });

  it('the phone takes each photo in turn; the Aadhaar note shows on the ID steps only', async () => {
    const onCapture = vi.fn();
    const { rerender } = render(<PhoneCheckInScreen live={{ ...PHONE, onCapture }} />);
    expect(screen.queryByText(/Cover the first 8 digits/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Take selfie' }));
    expect(onCapture).toHaveBeenCalled();
    rerender(<PhoneCheckInScreen live={{ ...PHONE, step: 'id_front' }} />);
    expect(screen.getByText(/Cover the first 8 digits/)).toBeTruthy();
    rerender(<PhoneCheckInScreen live={{ ...PHONE, step: 'room', room: 2 }} />);
    expect(screen.getByLabelText('Steps').textContent).toBe('Step 4 of 4: Room, 4 photos (2 of 4)');
  });

  it('all taken: Finish; done: put the phone away; negative: a used code says so', async () => {
    const onFinish = vi.fn();
    const { rerender } = render(<PhoneCheckInScreen live={{ ...PHONE, step: 'room', room: 4, complete: true, onFinish }} />);
    await userEvent.click(screen.getByRole('button', { name: 'Finish' }));
    expect(onFinish).toHaveBeenCalled();
    rerender(<PhoneCheckInScreen live={{ ...PHONE, state: 'done' }} />);
    expect(screen.getByRole('heading', { name: 'Done. Put your phone away now.' })).toBeTruthy();
    rerender(<PhoneCheckInScreen live={{ ...PHONE, state: 'invalid', message: 'This code has expired or was already used.' }} />);
    expect(screen.getByText('This code has expired or was already used.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Take|Finish/ })).toBeNull();
  });
});
