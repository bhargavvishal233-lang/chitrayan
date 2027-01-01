/**
 * Versioned, idempotent & reversible migration CLI for Samudra Ke Us Paar (Bhag 1 -> 27-page edition).
 *
 * Defaults safely to dry-run (`--preview`). Pass `--apply` or `--rollback` explicitly.
 * Supports Firebase Emulator (`FIRESTORE_EMULATOR_HOST=127.0.0.1:8080`).
 */

import fs from 'node:fs';
import { initializeApp, cert, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import {
  applySamudra27Migration,
  previewSamudra27Migration,
  rollbackSamudra27Migration,
} from '../api/_lib/samudra27Edition.ts';

function loadCredentialConfig() {
  const rawJson = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  const gacPath = (process.env.GOOGLE_APPLICATION_CREDENTIALS || '').trim();
  if (rawJson) {
    const parsed = JSON.parse(rawJson);
    return {
      projectId: parsed.project_id,
      clientEmail: parsed.client_email,
      privateKey: (parsed.private_key || '').replace(/\\n/g, '\n'),
    };
  }
  if (gacPath && fs.existsSync(gacPath)) {
    const parsed = JSON.parse(fs.readFileSync(gacPath, 'utf8'));
    return {
      projectId: parsed.project_id,
      clientEmail: parsed.client_email,
      privateKey: (parsed.private_key || '').replace(/\\n/g, '\n'),
    };
  }
  return {
    projectId: (process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '').trim(),
    clientEmail: (process.env.FIREBASE_CLIENT_EMAIL || '').trim(),
    privateKey: (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
  };
}

const isApply = process.argv.includes('--apply');
const isRollback = process.argv.includes('--rollback');
const isEmulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
const creds = loadCredentialConfig();
const projectId =
  (process.env.FIREBASE_PROJECT_ID || '').trim() ||
  creds.projectId ||
  (isEmulator ? 'demo-chitrayan' : '');

if (!projectId) {
  console.error('Missing FIREBASE_PROJECT_ID.');
  process.exit(1);
}

if (!isEmulator && (!creds.clientEmail || !creds.privateKey)) {
  console.error('Refusing non-emulator run without service account credentials.');
  process.exit(1);
}

const app = isEmulator
  ? initializeApp({ projectId })
  : initializeApp({
      credential: cert({
        projectId,
        clientEmail: creds.clientEmail,
        privateKey: creds.privateKey,
      }),
      projectId,
    });

const db = getFirestore(app);

try {
  if (isRollback) {
    const res = await rollbackSamudra27Migration(db, 'cli-rollback');
    console.log(JSON.stringify({ mode: 'rollback', ...res }, null, 2));
  } else if (isApply) {
    const res = await applySamudra27Migration(db, 'cli-migration');
    console.log(
      JSON.stringify(
        {
          mode: 'apply',
          ok: res.ok,
          totalPages: res.totalPages,
          samplePageCount: res.samplePageCount,
          chaptersCount: res.chaptersCount,
          migratedProgressCount: res.migratedProgressCount,
          migratedBookmarksCount: res.migratedBookmarksCount,
        },
        null,
        2,
      ),
    );
  } else {
    const plan = await previewSamudra27Migration(db);
    console.log(
      JSON.stringify(
        {
          mode: 'preview',
          bookSlug: plan.bookSlug,
          currentTotalPages: plan.currentTotalPages,
          totalPages: plan.totalPages,
          samplePageCount: plan.samplePageCount,
          chaptersCount: plan.chaptersCount,
          missingAssetsCount: plan.missingAssetsCount,
          usersWithProgressToMap: plan.usersWithProgressToMap,
          bookmarksToMap: plan.bookmarksToMap,
          planSummary: plan.planSummary,
        },
        null,
        2,
      ),
    );
  }
} finally {
  await deleteApp(app).catch(() => {});
}
