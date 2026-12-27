import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

// Both end up in the page, where anyone can read them. So a missing one stops the build, and so does any key but the public kind.
if (!/^https:\/\/\S+$/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '')) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL. See apps/story/.env.example.');
if (!process.env.NEXT_PUBLIC_SUPABASE_KEY?.startsWith('sb_publishable_')) throw new Error('Set NEXT_PUBLIC_SUPABASE_KEY to the publishable key, never the secret one. See apps/story/.env.example.');

/** @type {import('next').NextConfig} */
export default {
  // A folder of static files: the page is portable to any static host (ADR section 4).
  output: 'export',
  images: { unoptimized: true },
  reactStrictMode: true,
  // node_modules sits at the repository's root, two levels up.
  turbopack: { root: path.join(here, '../..') },
};
