// On GitHub Pages the site lives under /<repo-name>/. The deploy workflow sets NEXT_PUBLIC_BASE_PATH
// to that path; locally it is empty and the site is served from the root.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: "export",
  basePath,
  images: { unoptimized: true },
  trailingSlash: true,
};

export default nextConfig;
