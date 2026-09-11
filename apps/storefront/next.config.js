/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@neostore/ui', '@neostore/theme', '@neostore/i18n'],
};
module.exports = nextConfig;
