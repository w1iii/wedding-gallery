import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  logging: {
    incomingRequests: { ignore: [/^\/t(?:\/|$)/] },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
      {
        source: "/t/:path*",
        headers: [{ key: "Referrer-Policy", value: "no-referrer" }],
      },
    ];
  },
};

export default nextConfig;
