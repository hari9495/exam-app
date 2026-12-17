import type { Metadata, Viewport } from 'next';
import './globals.css';
// YukthiX design system: tokens and .yx-* components (the /yx pages and the step-up prompt).
import '@yukthix/ui/styles.css';
import { AuthProvider } from '../lib/auth-context';
import { QueryProvider } from '../lib/query-provider';
import { ToastProvider } from '../components/ui';
import { SuperAdminActingBanner } from '../components/SuperAdminActingBanner';
import { ImpersonationBanner } from '../components/ImpersonationBanner';
import { StepUpProvider } from '../components/auth/StepUpProvider';
import { THEME_SCRIPT } from '../lib/theme-script';

// Without this the browser tab fell back to showing the raw hostname, and with
// no icon file it showed the generic globe. `template` lets an individual page
// set its own title and still carry the product name, e.g. "Settings | YukthiX".
//
// The favicon comes from app/icon.png, which the App Router picks up by
// filename and links automatically -- no <head> markup needed. It (and public/logo.png, the candidate header's
// fallback, and the install icon in manifest.ts) is the YukthiX icon, docs/yukthix/brand/logo/yukthix-icon-azure.svg
// exported at 512 x 512 (answer 3211).
// Answer 3347: the page may draw under a notch, the home bar and the gesture bar; the shell keeps its content inside
// them with env(safe-area-inset-*). Zoom stays allowed (large text and pinch zoom).
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export const metadata: Metadata = {
  title: { default: 'YukthiX', template: '%s | YukthiX' },
  description: 'YukthiX: people, hiring and assessments in one place.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The theme script below sets data-theme on <html> before React loads, so that one attribute is
    // expected to differ from the server HTML (the usual next-themes pattern); children are still checked.
    <html lang="en" suppressHydrationWarning>
      {/* Browser extensions (e.g. Grammarly) add attributes to <body> before React loads; only <body>'s own attributes are ignored. */}
      <body suppressHydrationWarning>
        {/* Light or dark before first paint (the OS setting unless chosen in the account menu): no flash. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <QueryProvider>
          <ToastProvider>
            <AuthProvider>
              <SuperAdminActingBanner />
              <ImpersonationBanner />
              <StepUpProvider />
              {children}
            </AuthProvider>
          </ToastProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
