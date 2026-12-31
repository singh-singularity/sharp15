import type { NextConfig } from 'next';

// GitHub Pages serves a project site from /<repo>, so the build takes a base path.
// Local dev leaves NEXT_PUBLIC_BASE_PATH empty.
const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');

const nextConfig: NextConfig = {
  // Static export: the site is plain files that GitHub Pages can serve.
  output: 'export',
  basePath: basePath || undefined,
  images: { unoptimized: true },
  transpilePackages: ['@sharp15/core', '@sharp15/motion', '@sharp15/ui', '@sharp15/voice'],
  eslint: { ignoreDuringBuilds: true },
  poweredByHeader: false,
};

export default nextConfig;
