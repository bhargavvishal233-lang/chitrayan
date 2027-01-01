// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const rules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
const indexesJson = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'firestore.indexes.json'), 'utf8'),
) as { indexes: Array<{ collectionGroup: string; fields: Array<{ fieldPath: string }> }> };

describe('Firestore Rules & Indexes Static Security Audit', () => {
  it('enforces deny-by-default root fallback and bans wildcard allow rules', () => {
    expect(rules).toContain("rules_version = '2';");
    expect(rules).toMatch(/match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
    expect(rules).not.toMatch(/allow\s+(read|write|create|update|delete)\s*:\s*if\s+true\s*;/);
  });

  it('locks protectedBooks, orders, paymentEvents, entitlements, auditLogs, and rateLimits against client writes', () => {
    expect(rules).toMatch(/match \/protectedBooks\/\{bookId\}\s*\{[\s\S]*allow read, write: if false;/);
    expect(rules).toMatch(/match \/rateLimits\/\{key\}\s*\{[\s\S]*allow read, write: if false;/);
    expect(rules).toMatch(/match \/entitlements\/\{bookId\}\s*\{[\s\S]*allow write: if false;/);
    expect(rules).toMatch(/match \/paymentEvents\/\{eventId\}\s*\{[\s\S]*allow read: if isAdmin\(\);[\s\S]*allow write: if false;/);
    expect(rules).toMatch(/match \/auditLogs\/\{logId\}\s*\{[\s\S]*allow read: if isAdmin\(\);[\s\S]*allow write: if false;/);
    expect(rules).toMatch(/match \/orders\/\{orderId\}\s*\{[\s\S]*allow create, update, delete: if false;/);
  });

  it('prevents client role escalation and binds readingProgress/bookmarks to entitlements or free access', () => {
    expect(rules).toContain("request.resource.data.role == 'reader'");
    expect(rules).toContain("areImmutableFieldsUnchanged(['uid', 'role', 'disabled', 'createdAt'])");
    expect(rules).toContain('hasActiveEntitlement(uid, bookId)');
    expect(rules).toContain('canReadOrTrackBook(uid, request.resource.data.bookId)');
    expect(rules).toMatch(/match \/library\/\{bookId\}\s*\{[\s\S]*allow write: if false;/);
  });

  it('declares composite indexes for published books, user orders, wishlist, paymentEvents, and previewPages', () => {
    const groups = new Set(indexesJson.indexes.map((idx) => idx.collectionGroup));
    expect(groups.has('books')).toBe(true);
    expect(groups.has('orders')).toBe(true);
    expect(groups.has('paymentEvents')).toBe(true);
    expect(groups.has('wishlist')).toBe(true);
    expect(groups.has('previewPages')).toBe(true);
  });
});
