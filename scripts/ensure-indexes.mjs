/**
 * Build every index declared in the Mongoose schemas.
 *
 * Production runs with `autoIndex` off, so schema-declared indexes are NOT
 * created automatically — `slotlocks` proved it: the model declares
 * `key: unique`, yet a fresh collection got only `_id`, and a lock that relied
 * on that index silently stopped preventing a race.
 *
 * Run this once per deploy (or after adding an index):
 *   node scripts/ensure-indexes.mjs
 *
 * Idempotent: `syncIndexes()` drops indexes no longer in the schema and builds
 * the missing ones.
 */
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(here, '..', '.env.local'), quiet: true });

const { default: dbConnect } = await import('../lib/mongodb.js');

const MODELS = [
  'User', 'Venue', 'Booking', 'Turf', 'BlockedSlot', 'SlotLock', 'PayoutLock',
  'Withdrawal', 'PayoutBatch', 'PlatformSettings', 'SupportTicket',
  'VendorSettings', 'VendorOffer', 'RateLimit', 'AuditLog',
  // (`Staff` and `StaffMember` were removed — no staff model exists.)
];

await dbConnect();
let built = 0;

// The rate limiter uses a raw collection, so its TTL is declared here rather
// than in a schema. Dropping the counters after a week keeps it bounded.
try {
  await mongoose.connection.db.collection('ratelimits').createIndex(
    { updatedAt: 1 },
    { expireAfterSeconds: 7 * 24 * 60 * 60, name: 'ratelimits_ttl' }
  );
  console.log('✓ ratelimits: ratelimits_ttl');
} catch (err) {
  console.error(`✗ ratelimits TTL: ${err.message}`);
}

for (const name of MODELS) {
  let model;
  try {
    ({ default: model } = await import(`../models/${name}.js`));
  } catch {
    continue; // model file not present — nothing to sync
  }
  try {
    await model.syncIndexes();
    const indexes = await model.collection.indexes();
    console.log(`✓ ${name}: ${indexes.map(i => i.name).join(', ')}`);
    built += 1;
  } catch (err) {
    console.error(`✗ ${name}: ${err.message}`);
  }
}

console.log(`\nSynced indexes for ${built} models.`);
await mongoose.disconnect();
