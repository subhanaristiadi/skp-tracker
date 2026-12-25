import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // ExcelJS and pdfjs-dist are Node.js-only. Keep them outside the Next.js
  // bundle; the report route writes XLSX workbooks and the SKP indicator route
  // reads text spans from the uploaded annual SKP PDF.
  serverExternalPackages: ["@ayocore/exceljs", "pdfjs-dist"],
};

export default nextConfig;
