/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  // Plain static files: host on any static host or CDN (Cloudflare Pages, Vercel, S3).
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
};
