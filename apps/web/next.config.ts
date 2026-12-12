import type { NextConfig } from 'next';
import { API_THROUGH_DASHBOARD, API_URL } from './src/lib/config';

const nextConfig: NextConfig = {
  turbopack: {
    rules: { '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' } },
  },
  // See API_THROUGH_DASHBOARD.
  rewrites: async () =>
    API_THROUGH_DASHBOARD
      ? [{ source: '/api/:path*', destination: `${API_URL}/api/:path*` }]
      : [],
};

export default nextConfig;
