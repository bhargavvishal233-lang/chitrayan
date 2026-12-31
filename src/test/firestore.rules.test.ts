// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';

const EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST;
const describeWithEmulator = EMULATOR_HOST ? describe : describe.skip;

describeWithEmulator('Firestore Security Rules (Firebase Emulator Suite)', () => {
  let testEnv: RulesTestEnvironment;

  const UID_A = 'user-alice-111';
  const UID_B = 'user-bob-222';
  const UID_ADMIN = 'admin-curator-999';

  beforeAll(async () => {
    const [host, portStr] = EMULATOR_HOST!.split(':');
    testEnv = await initializeTestEnvironment({
      projectId: 'demo-chitrayan',
      firestore: {
        host,
        port: Number(portStr),
        rules: fs.readFileSync(path.join(process.cwd(), 'firestore.rules'), 'utf8'),
      },
    });
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      const now = new Date().toISOString();

      await setDoc(doc(db, 'users', UID_A), {
        uid: UID_A,
        email: 'alice@example.com',
        displayName: 'Alice',
        photoURL: null,
        emailVerified: true,
        role: 'reader',
        disabled: false,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: now,
      });

      await setDoc(doc(db, 'users', UID_B), {
        uid: UID_B,
        email: 'bob@example.com',
        displayName: 'Bob',
        photoURL: null,
        emailVerified: true,
        role: 'reader',
        disabled: false,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: now,
      });

      await setDoc(doc(db, 'users', UID_ADMIN), {
        uid: UID_ADMIN,
        email: 'admin@chitrayan.example',
        displayName: 'Admin',
        photoURL: null,
        emailVerified: true,
        role: 'admin',
        disabled: false,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: now,
      });

      await setDoc(doc(db, 'books', 'samudra-ke-us-paar'), {
        id: 'samudra-ke-us-paar',
        slug: 'samudra-ke-us-paar',
        title: 'Samudra Ke Us Paar',
        pricePaise: 4900,
        totalPages: 10,
        samplePageCount: 3,
        availability: 'available',
        published: true,
      });

      await setDoc(doc(db, 'books', 'samudra-ke-us-paar', 'previewPages', 'page-01'), {
        pageNumber: 1,
        hindiTitle: 'सागर तट पर मौन',
        hindiText: 'दक्षिण के विशाल सागर तट पर...',
      });

      await setDoc(doc(db, 'books', 'samudra-ke-us-paar', 'previewPages', 'page-04'), {
        pageNumber: 4,
        hindiTitle: 'Hidden overflow page',
        hindiText: 'Must never be readable even if accidentally placed in previewPages',
      });

      await setDoc(doc(db, 'protectedBooks', 'samudra-ke-us-paar', 'pages', 'page-07'), {
        pageNumber: 7,
        hindiTitle: 'अब बारी मेरी है',
        hindiText: 'Protected page 7 prose',
      });

      // Only User A owns Samudra Ke Us Paar
      await setDoc(doc(db, 'users', UID_A, 'entitlements', 'samudra-ke-us-paar'), {
        bookId: 'samudra-ke-us-paar',
        bookSlug: 'samudra-ke-us-paar',
        orderId: 'order-a-1',
        status: 'active',
        grantedAt: now,
        revokedAt: null,
      });

      await setDoc(doc(db, 'orders', 'order-a-1'), {
        id: 'order-a-1',
        uid: UID_A,
        bookId: 'samudra-ke-us-paar',
        amountPaise: 4900,
        status: 'paid',
        createdAt: now,
      });
    });
  });

  it('prevents users from elevating role, forging entitlements/orders, or reading protectedBooks', async () => {
    const dbB = testEnv.authenticatedContext(UID_B, { email_verified: true }).firestore();

    await assertFails(updateDoc(doc(dbB, 'users', UID_B), { role: 'admin' }));
    await assertFails(
      setDoc(doc(dbB, 'users', UID_B, 'entitlements', 'samudra-ke-us-paar'), {
        bookId: 'samudra-ke-us-paar',
        status: 'active',
      }),
    );
    await assertFails(
      setDoc(doc(dbB, 'orders', 'forged-order'), {
        id: 'forged-order',
        uid: UID_B,
        bookId: 'samudra-ke-us-paar',
        amountPaise: 100,
        status: 'paid',
      }),
    );
    await assertFails(getDoc(doc(dbB, 'protectedBooks', 'samudra-ke-us-paar', 'pages', 'page-07')));
    await assertSucceeds(getDoc(doc(dbB, 'books', 'samudra-ke-us-paar'))); // Published catalogue readable
  });

  it('isolates orders, wishlist, readingProgress, and bookmarks strictly by active entitlement and UID', async () => {
    const dbA = testEnv.authenticatedContext(UID_A, { email_verified: true }).firestore();
    const dbB = testEnv.authenticatedContext(UID_B, { email_verified: true }).firestore();
    const anonDb = testEnv.unauthenticatedContext().firestore();

    // Anon can view published catalogue + preview page 1, NEVER preview page 4 or orders
    await assertSucceeds(getDoc(doc(anonDb, 'books', 'samudra-ke-us-paar')));
    await assertSucceeds(
      getDoc(doc(anonDb, 'books', 'samudra-ke-us-paar', 'previewPages', 'page-01')),
    );
    await assertFails(
      getDoc(doc(anonDb, 'books', 'samudra-ke-us-paar', 'previewPages', 'page-04')),
    );
    await assertFails(getDoc(doc(anonDb, 'orders', 'order-a-1')));

    // User A (entitled) can save readingProgress to page 7 & bookmark page 6; User B cannot
    await assertSucceeds(
      setDoc(doc(dbA, 'users', UID_A, 'readingProgress', 'samudra-ke-us-paar'), {
        bookId: 'samudra-ke-us-paar',
        bookSlug: 'samudra-ke-us-paar',
        lastPage: 7,
        totalPages: 10,
        updatedAt: new Date().toISOString(),
      }),
    );
    await assertSucceeds(
      setDoc(doc(dbA, 'users', UID_A, 'bookmarks', 'samudra-ke-us-paar_6'), {
        bookId: 'samudra-ke-us-paar',
        bookSlug: 'samudra-ke-us-paar',
        pageNumber: 6,
        createdAt: new Date().toISOString(),
      }),
    );

    // User B (unpurchased) cannot write readingProgress or read User A's data
    await assertFails(
      setDoc(doc(dbB, 'users', UID_B, 'readingProgress', 'samudra-ke-us-paar'), {
        bookId: 'samudra-ke-us-paar',
        bookSlug: 'samudra-ke-us-paar',
        lastPage: 7,
        totalPages: 10,
        updatedAt: new Date().toISOString(),
      }),
    );
    await assertFails(getDoc(doc(dbB, 'orders', 'order-a-1')));
    await assertFails(getDoc(doc(dbB, 'users', UID_A, 'readingProgress', 'samudra-ke-us-paar')));
    await assertFails(deleteDoc(doc(dbB, 'users', UID_A, 'bookmarks', 'samudra-ke-us-paar_6')));

    // User A queries own orders cleanly while User B cannot list User A's orders
    await assertSucceeds(
      getDocs(query(collection(dbA, 'orders'), where('uid', '==', UID_A), orderBy('createdAt', 'desc'))),
    );
    await assertSucceeds(
      getDocs(
        query(
          collection(dbB, 'books', 'samudra-ke-us-paar', 'previewPages'),
          where('pageNumber', '<=', 3),
          orderBy('pageNumber', 'asc'),
          limit(3),
        ),
      ),
    );
    await assertFails(
      getDocs(query(collection(dbB, 'books', 'samudra-ke-us-paar', 'previewPages'), orderBy('pageNumber', 'asc'))),
    );
    await assertFails(
      getDocs(query(collection(dbB, 'orders'), where('uid', '==', UID_A), orderBy('createdAt', 'desc'))),
    );
  });

  it('enforces safe user profile creation/updates, wishlist isolation, revocation blocks, and admin RBAC', async () => {
    const uidNew = 'user-charlie-333';
    const dbNew = testEnv.authenticatedContext(uidNew, { email_verified: true }).firestore();
    const dbA = testEnv.authenticatedContext(UID_A, { email_verified: true }).firestore();
    const dbB = testEnv.authenticatedContext(UID_B, { email_verified: true }).firestore();
    const dbAdmin = testEnv.authenticatedContext(UID_ADMIN, { email_verified: true }).firestore();
    const now = new Date().toISOString();

    // New user CANNOT create self as admin, CAN create self as reader, CAN update safe displayName
    await assertFails(
      setDoc(doc(dbNew, 'users', uidNew), {
        uid: uidNew,
        email: 'charlie@example.com',
        displayName: 'Charlie',
        photoURL: null,
        emailVerified: true,
        role: 'admin',
        disabled: false,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: now,
      }),
    );
    await assertSucceeds(
      setDoc(doc(dbNew, 'users', uidNew), {
        uid: uidNew,
        email: 'charlie@example.com',
        displayName: 'Charlie',
        photoURL: null,
        emailVerified: true,
        role: 'reader',
        disabled: false,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: now,
      }),
    );
    await assertSucceeds(
      updateDoc(doc(dbNew, 'users', uidNew), {
        displayName: 'Charlie Updated',
        updatedAt: new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
      }),
    );
    await assertFails(updateDoc(doc(dbNew, 'users', uidNew), { disabled: true }));
    await assertFails(deleteDoc(doc(dbNew, 'users', uidNew)));

    // Wishlist isolation per user
    await assertSucceeds(
      setDoc(doc(dbB, 'users', UID_B, 'wishlist', 'samudra-ke-us-paar'), {
        bookId: 'samudra-ke-us-paar',
        bookSlug: 'samudra-ke-us-paar',
        addedAt: now,
      }),
    );
    await assertFails(getDoc(doc(dbA, 'users', UID_B, 'wishlist', 'samudra-ke-us-paar')));

    // After server revokes entitlement (e.g. refund), User A can no longer update readingProgress or bookmarks
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users', UID_A, 'entitlements', 'samudra-ke-us-paar'), {
        bookId: 'samudra-ke-us-paar',
        bookSlug: 'samudra-ke-us-paar',
        orderId: 'order-a-1',
        status: 'revoked',
        grantedAt: now,
        revokedAt: now,
      });
    });

    await assertFails(
      setDoc(doc(dbA, 'users', UID_A, 'readingProgress', 'samudra-ke-us-paar'), {
        bookId: 'samudra-ke-us-paar',
        bookSlug: 'samudra-ke-us-paar',
        lastPage: 8,
        totalPages: 10,
        updatedAt: new Date().toISOString(),
      }),
    );
    await assertFails(
      setDoc(doc(dbA, 'users', UID_A, 'bookmarks', 'samudra-ke-us-paar_8'), {
        bookId: 'samudra-ke-us-paar',
        bookSlug: 'samudra-ke-us-paar',
        pageNumber: 8,
        createdAt: new Date().toISOString(),
      }),
    );

    // Admin can inspect orders/previewPages, while regular readers cannot read auditLogs or paymentEvents
    await assertSucceeds(getDoc(doc(dbAdmin, 'orders', 'order-a-1')));
    await assertFails(getDocs(collection(dbB, 'auditLogs')));
    await assertFails(getDocs(collection(dbB, 'paymentEvents')));
    // Even Admin client SDK cannot read protectedBooks directly (must go through verified server endpoint)
    await assertFails(getDoc(doc(dbAdmin, 'protectedBooks', 'samudra-ke-us-paar', 'pages', 'page-07')));
  });
});
