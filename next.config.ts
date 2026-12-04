import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: process.cwd(),
  outputFileTracingIncludes: {
    "/api/v1/citaciones/generaciones/*/pdf": [
      "./node_modules/pdfmake/fonts/Roboto/*.ttf",
    ],
  },
  poweredByHeader: false,
  serverExternalPackages: ["argon2", "pdfmake"],
};

export default nextConfig;
