import { useId } from 'react';

// The YukthiX mark from the Juice launch design, in the brand azure.
// shortcut: stands in until the commissioned logo (LOGO-DESIGN-BRIEF.md) is delivered.
export function Mark({ size = 30, light = false }: { size?: number; light?: boolean }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 60 60" fill="none" aria-hidden focusable="false">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={light ? '#ffffff' : '#3b5fe3'} stopOpacity={light ? 0.22 : 1} />
          <stop offset="100%" stopColor={light ? '#ffffff' : '#a2b4ff'} stopOpacity={light ? 0.12 : 1} />
        </linearGradient>
      </defs>
      <rect width="60" height="60" rx="18" fill={`url(#${id})`} />
      <circle cx="24" cy="21" r="5" fill="#ffffff" />
      <path d="M18 35C22 43 36 45 44 33" stroke="#ffffff" strokeWidth="5.5" strokeLinecap="round" />
    </svg>
  );
}
