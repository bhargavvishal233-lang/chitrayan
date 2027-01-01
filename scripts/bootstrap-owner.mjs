#!/usr/bin/env node
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { initializeApp, cert, deleteApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const crypto = require('node:crypto');

function readArg(flag) {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1].trim() : '';
}

const uid = readArg('--uid') || (process.env.CHITRYAN_OWNER_UID || '').trim();
const allowTransfer = process.argv.includes('--transfer');

if (!uid || !/^[a-zA-Z0-9_-]{3,128}$/.test(uid)) {
  console.error(
    'Usage: node scripts/bootstrap-owner.mjs --uid <VERIFIED_FIREBASE_UID>\nRefusing to run without an explicit valid Firebase UID.',
  );
  process.exit(1);
}

const credPath = (process.env.GOOGLE_APPLICATION_CREDENTIALS || '').trim();
const sa = credPath ? JSON.parse(fs.readFileSync(credPath, 'utf8')) : null;
const projectId =
  sa?.project_id || process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || 'chitryan';

const app = sa
  ? initializeApp({
      credential: cert({
        projectId: sa.project_id,
        clientEmail: sa.client_email,
        privateKey: sa.private_key,
      }),
      projectId,
    })
  : initializeApp({ projectId });

const auth = getAuth(app);
const db = getFirestore(app);

try {
  const existingOwners = await db.collection('users').where('role', '==', 'owner').limit(1).get();
  if (!existingOwners.empty && !allowTransfer) {
    console.error(
      `One-time owner setup is already locked to UID ${existingOwners.docs[0].id}. Pass --transfer explicitly to add/transfer ownership.`,
    );
    process.exit(1);
  }

  const userRecord = await auth.getUser(uid);
  if (!userRecord.emailVerified) {
    console.error(
      `User ${uid} does not have a verified email in Firebase Auth. Verify their email before granting owner privileges.`,
    );
    process.exit(1);
  }

  const nowIso = new Date().toISOString();
  await db.collection('users').doc(uid).set(
    {
      uid,
      email: userRecord.email || '',
      displayName: userRecord.displayName || (userRecord.email ? userRecord.email.split('@')[0] : 'Owner'),
      photoURL: userRecord.photoURL || null,
      emailVerified: true,
      role: 'owner',
      disabled: Boolean(userRecord.disabled),
      updatedAt: nowIso,
      lastLoginAt: nowIso,
    },
    { merge: true },
  );

  await db.collection('auditLogs').doc(crypto.randomUUID()).set({
    action: 'admin.owner.bootstrap',
    actorUid: uid,
    targetCollection: 'users',
    targetId: uid,
    details: { email: userRecord.email || '', transfer: allowTransfer },
    createdAt: nowIso,
  });

  console.log(`Owner privileges granted cleanly to verified UID ${uid} in project ${projectId}.`);
} finally {
  await deleteApp(app).catch(() => {});
}
