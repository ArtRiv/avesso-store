import type { NextConfig } from "next";

import { imagePatterns } from "./src/lib/image-hosts";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: imagePatterns(process.env.NEXT_PUBLIC_IMAGE_HOSTS),
  },
};

export default nextConfig;
