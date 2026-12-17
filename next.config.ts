import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep Next.js 15's default HTML-only crawlers and include Telegram previews.
  htmlLimitedBots: /[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight|TelegramBot/i,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
  async redirects() {
    return [{ source: "/LatiTibabu_CV.pdf", destination: "/cv", permanent: false }];
  },
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/.well-known/oauth-authorization-server/api/mcp",
          destination: "/api/mcp/oauth/metadata/authorization-server",
        },
        {
          source: "/api/mcp/.well-known/oauth-authorization-server",
          destination: "/api/mcp/oauth/metadata/authorization-server",
        },
        {
          source: "/.well-known/oauth-protected-resource",
          destination: "/api/mcp/oauth/metadata/resource",
        },
        {
          source: "/.well-known/oauth-protected-resource/api/mcp",
          destination: "/api/mcp/oauth/metadata/resource?path=api/mcp",
        },
      ],
    };
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "s6.imgcdn.dev",
      },
      {
        protocol: "https",
        hostname: "apps.odoocdn.com",
      },
      ...(process.env.NEXT_PUBLIC_SUPABASE_URL
        ? [new URL("/storage/v1/object/public/portfolio-media/**", process.env.NEXT_PUBLIC_SUPABASE_URL)]
        : []),
      {
        protocol: "https",
        hostname: "placehold.co",
      },
      {
        protocol: "https",
        hostname: "*.gstatic.com",
      },
    ],
  },
};

export default nextConfig;
