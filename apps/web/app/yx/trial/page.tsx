'use client';

import { DeskSignUpScreen } from '@yukthix/ui/desk';
import { apiFetch } from '../../../lib/api-client';
import { botChallengeToken } from '../../../lib/bot-challenge';

// The website's "Start a trial": a company starts a 30-day YukthiX HR trial, no card. The first admin sets a password
// from the email. Bot-checked (Turnstile, when configured) and rate-limited on the API.
export default function YxTrialPage() {
  return (
    <DeskSignUpScreen
      title="Start your YukthiX trial"
      signInHref="/yx/sign-in"
      onSubmit={async (input) => {
        const challengeToken = await botChallengeToken();
        await apiFetch('/signup', { method: 'POST', body: JSON.stringify({ ...input, ...(challengeToken ? { challengeToken } : {}) }) });
      }}
    />
  );
}
