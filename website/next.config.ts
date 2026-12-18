import type { NextConfig } from "next";

// The site lives at https://parsa-mansouri.github.io/tetris-ai-course-project/
const BASE_PATH = "/tetris-ai-course-project";

const nextConfig: NextConfig = {
  output: "export", // static HTML for GitHub Pages
  basePath: BASE_PATH,
  assetPrefix: BASE_PATH,
  trailingSlash: true,
  images: { unoptimized: true },
  // Client code needs the prefix to fetch the replay JSON files.
  env: { NEXT_PUBLIC_BASE_PATH: BASE_PATH },
};

export default nextConfig;
