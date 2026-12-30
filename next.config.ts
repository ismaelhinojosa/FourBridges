import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin();

const nextConfig = {
    async headers() {
        const headers = [
            { key: 'Cache-Control', value: 'private, no-store' },
            { key: 'Referrer-Policy', value: 'no-referrer' },
            { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
            { key: 'X-Content-Type-Options', value: 'nosniff' },
            { key: 'X-Frame-Options', value: 'DENY' },
        ];
        return [
            { source: '/admin/:path*', headers },
            { source: '/:locale(en|es|pt)/admin/:path*', headers },
        ];
    },
    images: {
        remotePatterns: [
            {
                protocol: 'https',
                hostname: 'cdn.sanity.io',
            } as const,
        ],
    },
} satisfies NextConfig;

export default withNextIntl(nextConfig);