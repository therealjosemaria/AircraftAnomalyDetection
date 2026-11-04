import type { NextConfig } from 'next';
const config: NextConfig = {
  async rewrites() {
    return {
      fallback: [
        {
          source: '/api/:path*',
          destination: `${process.env.AIRCRAFT_API_URL || 'http://127.0.0.1:5070'}/api/:path*`,
        },
      ],
    };
  },
};
export default config;
