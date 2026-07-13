import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow all typical local network IP patterns to fix mobile testing
  // Specifically the IP 10.240.87.197 that was seen in the logs
  allowedDevOrigins: ['10.240.87.197', '192.168.1.1', '192.168.0.1', 'localhost'],
};

export default nextConfig;
