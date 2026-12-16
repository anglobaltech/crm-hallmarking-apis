import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { AsyncLocalStorage } from 'async_hooks';

export const tenantStorage = new AsyncLocalStorage();

if (!process.env.FIREBASE_PROJECT_ID || !process.env.FIREBASE_CLIENT_EMAIL || !process.env.FIREBASE_PRIVATE_KEY) {
  console.error('FATAL ERROR: Firebase Firestore environment variables are missing in backend/.env.');
  process.exit(1);
}

if (getApps().length === 0) {
  initializeApp({
    credential: cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    }),
  });
}

export const firestore = getFirestore();

/**
 * Returns the active tenantId from AsyncLocalStorage, throwing if absent
 * to guarantee strict per-centre isolation.
 */
export function getTenantId(explicitTenantId) {
  const tid = explicitTenantId ?? tenantStorage.getStore();
  if (tid === undefined || tid === null || String(tid).trim() === '') {
    throw new Error('Tenant context missing: refusing cross-tenant database access');
  }
  return String(tid);
}

/**
 * Returns a tenant-isolated Firestore CollectionReference:
 * tenants/{tenantId}/{collectionName}
 */
export function tenantCol(collectionName, explicitTenantId) {
  const tid = getTenantId(explicitTenantId);
  return firestore.collection('tenants').doc(tid).collection(collectionName);
}

/**
 * Atomically generates the next sequential integer ID for a collection.
 */
export async function nextId(counterName) {
  const ref = firestore.collection('counters').doc(counterName);
  return await firestore.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current = snap.exists ? Number(snap.data().seq || 0) : 0;
    const next = current + 1;
    tx.set(ref, { seq: next, updated_at: FieldValue.serverTimestamp() }, { merge: true });
    return next;
  });
}

/**
 * Atomically generates a zero-padded formatted ID like "UID001", "UID002", etc.
 */
export async function nextFormattedId(counterName, prefix = 'UID', padLength = 3) {
  const num = await nextId(counterName);
  return `${prefix}${String(num).padStart(padLength, '0')}`;
}

/**
 * Converts Firestore snapshot documents into plain objects with numeric/string id.
 */
export function docsToRows(snapshot) {
  return snapshot.docs.map((doc) => ({ id: doc.data().id ?? doc.id, ...doc.data() }));
}

export async function checkDatabase() {
  await firestore.collection('tenants').limit(1).get();
  console.log('Connected to Google Cloud Firestore (project: ' + process.env.FIREBASE_PROJECT_ID + ')');
  return new Date().toISOString();
}
