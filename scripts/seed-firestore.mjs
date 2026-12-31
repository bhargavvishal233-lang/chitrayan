/**
 * Seeds Cloud Firestore catalogue (`books`), public sample pages (`books/{bookId}/previewPages`),
 * and server-only protected story pages (`protectedBooks/{bookId}/pages`) using Firebase Admin SDK.
 *
 * Usage:
 *   FIREBASE_PROJECT_ID=... FIREBASE_CLIENT_EMAIL=... FIREBASE_PRIVATE_KEY="..." node scripts/seed-firestore.mjs
 *   Or with Firebase Emulator Suite:
 *   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_PROJECT_ID=demo-chitrayan node scripts/seed-firestore.mjs
 */

import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import {
  BOOKS_SEED,
  SAMUDRA_PREVIEW_PAGES_SEED,
  SAMUDRA_PROTECTED_PAGES_SEED,
} from '../api/_lib/catalogueSeed.ts';

const isEmulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
const projectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || (isEmulator ? 'demo-chitrayan' : '');

if (!projectId) {
  console.error('Missing FIREBASE_PROJECT_ID.');
  process.exit(1);
}

const app = isEmulator
  ? initializeApp({ projectId })
  : initializeApp({
      credential: cert({
        projectId,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL!,
        privateKey: (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
      }),
      projectId,
    });

const db = getFirestore(app);
const nowIso = new Date().toISOString();

for (const book of BOOKS_SEED) {
  await db.collection('books').doc(book.id).set(
    {
      ...book,
      updatedAt: nowIso,
    },
    { merge: true },
  );
  console.log(`Seeded book: ${book.id}`);
}

for (const preview of SAMUDRA_PREVIEW_PAGES_SEED) {
  await db
    .collection('books')
    .doc('samudra-ke-us-paar')
    .collection('previewPages')
    .doc(preview.pageId)
    .set(
      {
        ...preview,
        updatedAt: nowIso,
      },
      { merge: true },
    );
  console.log(`Seeded preview page: ${preview.pageId}`);
}

for (const page of SAMUDRA_PROTECTED_PAGES_SEED) {
  await db
    .collection('protectedBooks')
    .doc('samudra-ke-us-paar')
    .collection('pages')
    .doc(page.pageId)
    .set(
      {
        ...page,
        updatedAt: nowIso,
      },
      { merge: true },
    );
  console.log(`Seeded protected page: ${page.pageId}`);
}

console.log('Firestore catalogue & protected pages seeded cleanly.');
