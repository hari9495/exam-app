import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SpokenAnswerRecorder } from './SpokenAnswerRecorder';

// W-020: the spoken-answer recorder uses the kit Button; recording, removing and the no-microphone fallback still work.
const base = { existing: undefined, disabled: false, uploading: false, onUpload: jest.fn(), onRemove: jest.fn() };

describe('SpokenAnswerRecorder (kit buttons)', () => {
  it('shows Record as a kit button, and Re-record plus Remove once there is a recording', async () => {
    const onRemove = jest.fn();
    const { rerender } = render(<SpokenAnswerRecorder {...base} />);
    expect(screen.getByRole('button', { name: 'Record' })).toHaveClass('yx-button');
    rerender(<SpokenAnswerRecorder {...base} onRemove={onRemove} existing={{ id: 'f1', fileName: 'a.webm', url: null } as never} />);
    expect(screen.getByRole('button', { name: 'Re-record' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onRemove).toHaveBeenCalledWith('f1');
  });

  it('negative: a browser that cannot record says so and points to the upload instead', async () => {
    render(<SpokenAnswerRecorder {...base} />);
    await userEvent.click(screen.getByRole('button', { name: 'Record' }));
    expect(screen.getByRole('alert')).toHaveTextContent("This browser can't record audio. Please upload an audio file instead.");
  });

  it('negative: while the answer is locked, Record and the upload cannot be used', () => {
    render(<SpokenAnswerRecorder {...base} disabled />);
    expect(screen.getByRole('button', { name: 'Record' })).toBeDisabled();
    expect(screen.getByLabelText('Upload an audio file')).toBeDisabled();
  });
});
