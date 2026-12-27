import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
export default {
  // A folder of static files: the page is portable to any static host (ADR section 4).
  output: 'export',
  images: { unoptimized: true },
  reactStrictMode: true,
  // node_modules sits at the repository's root, two levels up.
  turbopack: { root: path.join(here, '../..') },
};
