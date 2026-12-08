'use client';

import { useAttemptQuery } from '../../../lib/hooks/useAttempt';
import { useDocumentBranding } from '../../../lib/hooks/useDocumentBranding';
import { onPrimaryTextColor } from '../../../lib/candidate-theme';

export function CandidateThemeProvider({ children }: { children: React.ReactNode }) {
  const { data } = useAttemptQuery();
  const primaryColor = data?.organizationPrimaryColor ?? null;
  // A candidate never sees a login screen, so the tab is their only cue about
  // whose assessment this is. The org here comes from the invitation token, not
  // a session.
  useDocumentBranding(data?.organizationName, data?.organizationLogoUrl);
  const themeStyle = primaryColor
    ? ({
        '--color-candidate-primary': primaryColor,
        '--color-candidate-primary-light': 'color-mix(in srgb, var(--color-candidate-primary) 12%, white)',
        '--color-candidate-on-primary': onPrimaryTextColor(primaryColor),
      } as React.CSSProperties)
    : undefined;

  // W-020: the company's name and logo are in each designed screen's own header (the candidate frame, the runner),
  // so this only sets the company colour and the tab title; no second header bar.
  return (
    <div className="flex min-h-screen flex-col bg-candidate-bg" style={themeStyle}>
      {children}
    </div>
  );
}
