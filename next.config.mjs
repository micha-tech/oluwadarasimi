/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  outputFileTracingIncludes: {
    '/*': ['./migrations/*.sql']
  },
  outputFileTracingExcludes: {
    '/*': ['./data/**', './.env*', './.git/**']
  }
};

export default nextConfig;
