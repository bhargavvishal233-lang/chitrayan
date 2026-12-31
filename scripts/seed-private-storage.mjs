/**
 * Uploads protected page assets (pages 4-10) and digital PDF edition into
 * private Supabase Storage (`book-assets`).
 *
 * Usage:
 *   SUPABASE_URL=https://<ref>.supabase.co \
 *   SUPABASE_SECRET_KEY=sb_secret_... \
 *   node scripts/seed-private-storage.mjs
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !secretKey) {
  console.error('Missing SUPABASE_URL or SUPABASE_SECRET_KEY environment variables.');
  process.exit(1);
}

const supabase = createClient(url, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const ASSET_MAP = [
  { localPath: 'public/art/jamvant-0.webp', storagePath: 'samudra-ke-us-paar/pages/page-04.webp' },
  { localPath: 'public/art/jamvant-1.webp', storagePath: 'samudra-ke-us-paar/pages/page-05.webp' },
  { localPath: 'public/art/jamvant-2.webp', storagePath: 'samudra-ke-us-paar/pages/page-06.webp' },
  { localPath: 'public/art/jamvant-3.webp', storagePath: 'samudra-ke-us-paar/pages/page-07.webp' },
  { localPath: 'public/art/checkout-hanuman-lanka.webp', storagePath: 'samudra-ke-us-paar/pages/page-08.webp' },
  { localPath: 'public/art/scene-sita.webp', storagePath: 'samudra-ke-us-paar/pages/page-09.webp' },
  { localPath: 'public/art/scene-bridge.webp', storagePath: 'samudra-ke-us-paar/pages/page-10.webp' },
];

for (const item of ASSET_MAP) {
  const fullPath = path.resolve(process.cwd(), item.localPath);
  const bytes = await fs.readFile(fullPath);
  const { error } = await supabase.storage.from('book-assets').upload(item.storagePath, bytes, {
    contentType: 'image/webp',
    upsert: true,
  });
  if (error) {
    console.error(`Failed uploading ${item.storagePath}:`, error.message);
    process.exit(1);
  }
  console.log(`Uploaded ${item.storagePath}`);
}
