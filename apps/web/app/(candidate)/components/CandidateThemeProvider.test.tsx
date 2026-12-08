import { render, screen } from '@testing-library/react';
import { useAttemptQuery } from '../../../lib/hooks/useAttempt';
import { CandidateThemeProvider } from './CandidateThemeProvider';

jest.mock('../../../lib/hooks/useAttempt', () => ({ useAttemptQuery: jest.fn() }));

// W-020: the designed screens carry the company in their own header; this sets only the colour and the tab title.
describe('CandidateThemeProvider', () => {
  it('sets the company colour and the tab title, and adds no header bar of its own', () => {
    (useAttemptQuery as jest.Mock).mockReturnValue({ data: { organizationName: 'Acme Corp', organizationLogoUrl: 'https://cdn.example.com/logo.png', organizationPrimaryColor: '#0a7f3f' } });
    const { container } = render(<CandidateThemeProvider>content</CandidateThemeProvider>);
    expect(screen.getByText('content')).toBeInTheDocument();
    expect(screen.queryByText('Acme Corp')).not.toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect((container.firstChild as HTMLElement).style.getPropertyValue('--color-candidate-primary')).toBe('#0a7f3f');
    expect(document.title).toBe('Acme Corp');
  });

  it('negative: with no company branding, no colour is set and the tab says YukthiX (answer 3211)', () => {
    (useAttemptQuery as jest.Mock).mockReturnValue({ data: undefined });
    const { container } = render(<CandidateThemeProvider>content</CandidateThemeProvider>);
    expect((container.firstChild as HTMLElement).getAttribute('style')).toBeNull();
    expect(document.title).toBe('YukthiX');
  });
});
