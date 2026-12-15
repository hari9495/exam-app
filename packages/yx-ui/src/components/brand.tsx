import { cx } from '../lib/cx';
import { useKitWords } from './kit-words';

/*
 * The YukthiX logo, direction A "the YukthiX dot" (BRAND-GUIDELINES.md Q7a; founder answer 3206).
 * Source of truth: docs/yukthix/brand/logo/build-logo.cjs, which outlines IBM Plex Sans SemiBold; regenerate there, then copy the paths.
 * Letters take currentColor (so footers and dark headers can recolour them); the X and its dot take the action colour.
 * Styles live in careers.css (.yx-logo, .yx-monogram, .yx-powered-by).
 */

export type BrandSize = 'sm' | 'md' | 'lg';

export interface LogoProps {
  /** sm 16 px (footers, "Powered by"), md 22 px (headers), lg 28 px (sign-in). */
  size?: BrandSize;
  /** inverse: the all-white logo for dark backgrounds (the brand's white version: letters, X and dot all white). */
  tone?: 'default' | 'inverse';
  className?: string;
}

const LETTERS = [
  'M38.2 0L24.9 0L24.9 -27.4L1 -69.8L15.8 -69.8L31.9 -40.3L32.1 -40.3L47.8 -69.8L62.2 -69.8L38.2 -27.5Z',
  'M96.1 0L96.1 -8.7L95.6 -8.7Q94.3 -4.8 90.9 -1.8Q87.5 1.2 81 1.2Q73 1.2 68.65 -4.15Q64.3 -9.5 64.3 -19.2L64.3 -52.2L77.1 -52.2L77.1 -20.5Q77.1 -15.1 79.2 -12.25Q81.3 -9.4 85.9 -9.4Q88.4 -9.4 90.75 -10.3Q93.1 -11.2 94.6 -13.05Q96.1 -14.9 96.1 -17.7L96.1 -52.2L108.9 -52.2L108.9 0Z',
  'M121.7 0L121.7 -74L134.5 -74L134.5 -40L134.5 -29.4L135 -29.4L141.9 -38.8L153.6 -52.2L168.1 -52.2L150.1 -32L170 0L154.8 0L141.4 -23.4L134.5 -15.9L134.5 0Z',
  'M200.4 0L191.2 0Q184.6 0 181.15 -3.45Q177.7 -6.9 177.7 -13.3L177.7 -42.1L170 -42.1L170 -52.2L174 -52.2Q176.9 -52.2 177.95 -53.55Q179 -54.9 179 -57.6L179 -66.5L190.5 -66.5L190.5 -52.2L201.2 -52.2L201.2 -42.1L190.5 -42.1L190.5 -10.2L200.4 -10.2Z',
  'M210.3 0L210.3 -74L223.1 -74L223.1 -43.5L223.6 -43.5Q225.2 -47.7 228.65 -50.55Q232.1 -53.4 238.2 -53.4Q246.2 -53.4 250.55 -48.05Q254.9 -42.7 254.9 -33L254.9 0L242.1 0L242.1 -31.7Q242.1 -37.2 240.1 -40.05Q238.1 -42.9 233.5 -42.9Q230.9 -42.9 228.5 -41.95Q226.1 -41 224.6 -39.15Q223.1 -37.3 223.1 -34.5L223.1 0Z',
  'M273.5 -59.8Q269.6 -59.8 267.8 -61.65Q266 -63.5 266 -66.2L266 -68.2Q266 -71 267.8 -72.8Q269.6 -74.6 273.5 -74.6Q277.4 -74.6 279.2 -72.8Q281 -71 281 -68.2L281 -66.2Q281 -63.5 279.2 -61.65Q277.4 -59.8 273.5 -59.8ZM267.1 0L267.1 -52.2L279.9 -52.2L279.9 0Z',
];
const MARK = 'M33 14 L15 34 M15 14 L24 24';

/** YukthiX wordmark. One accessible name: "YukthiX". */
export function Logo({ size = 'md', tone = 'default', className }: LogoProps) {
  return (
    <span className={cx('yx-logo', className)} data-size={size} data-tone={tone} role="img" aria-label="YukthiX">
      <svg viewBox="0 -90.74 357.77 115.74" aria-hidden="true" focusable="false">
        {LETTERS.map((d) => (
          <path key={d.slice(0, 12)} d={d} fill="currentColor" />
        ))}
        <g className="yx-logo__x" transform="translate(260.58 -99.15) scale(2.66)">
          <path d={MARK} fill="none" strokeWidth="6.81" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="32.1" cy="33" r="4.08" />
        </g>
      </svg>
    </span>
  );
}

/** The app icon: the X and its dot on the action colour, for the top of the rail and favicons. sm 24 px, md 32 px, lg 40 px. */
export function Monogram({ size = 'md', className }: LogoProps) {
  return (
    <span className={cx('yx-monogram', className)} data-size={size} role="img" aria-label="YukthiX">
      <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
        <path d={MARK} fill="none" stroke="currentColor" strokeWidth="6.6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="32.73" cy="33.7" r="3.83" fill="currentColor" />
      </svg>
    </span>
  );
}

export interface PoweredByProps {
  /** White-label tenants (D15) hide the lockup entirely (BRAND-GUIDELINES.md Part 5.1). */
  whiteLabel?: boolean;
  href?: string;
  className?: string;
}

/** Small "Powered by YukthiX" footer lockup for employee and candidate surfaces. */
export function PoweredBy({ whiteLabel, href = 'https://yukthix.com', className }: PoweredByProps) {
  const { poweredBy } = useKitWords();
  if (whiteLabel) return null;
  return (
    <a className={cx('yx-powered-by', className)} href={href} target="_blank" rel="noopener noreferrer" aria-label={poweredBy.label}>
      {poweredBy.before && <span>{poweredBy.before}</span>}
      <Logo size="sm" />
      {poweredBy.after && <span>{poweredBy.after}</span>}
    </a>
  );
}

export interface TenantLogoProps {
  /** The company's logo (a signed image address); without one, the company name shows in text. */
  src?: string | null;
  /** The company name: the image's alt text, and the text when there is no logo. */
  name: string;
  /** Height cap: sm 24 px (portal headers), md 40 px (the careers banner). Width follows the image, capped too. */
  size?: 'sm' | 'md';
  className?: string;
}

/** Careers answer 357: a company's own logo on its candidate pages, size-capped, with the name as alt text and fallback. */
export function TenantLogo({ src, name, size = 'sm', className }: TenantLogoProps) {
  if (!src) return <span className={cx('yx-tenant-logo', 'yx-tenant-logo--text', className)} data-size={size}>{name}</span>;
  return <img className={cx('yx-tenant-logo', className)} data-size={size} src={src} alt={`${name} logo`} loading="lazy" decoding="async" referrerPolicy="no-referrer" />;
}
