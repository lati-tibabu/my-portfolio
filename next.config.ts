import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
      {
        protocol: "https",
        hostname: "**.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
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
