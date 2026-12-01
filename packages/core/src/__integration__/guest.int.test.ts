import { db, user, transferGuestTrips } from '@daydrift/db';
import { eq, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { insertTrip, getTrip, deleteTrip } from '../trips/repository.js';

const input = {
  city: 'toronto',
  interests: ['books'],
  duration: '2h' as const,
  travelMode: 'walking' as const,
};
const args = { userId: 'guest', input, inputHash: 'guest-hash', guest: true };
beforeEach(async () => {
  await db.execute(sql`truncate table trips, session, account, verification, "user" cascade`);
  await db.insert(user).values([
    { id: 'guest', name: 'Guest', email: 'guest@example.com', isAnonymous: true },
    { id: 'account', name: 'Account', email: 'account@example.com' },
  ]);
});
describe('atomic guest allowance and transfer', () => {
  it('allows exactly one concurrent create', async () => {
    const outcomes = await Promise.allSettled([insertTrip(args), insertTrip(args)]);
    expect(outcomes.filter((o) => o.status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.filter((o) => o.status === 'rejected')).toHaveLength(1);
  });
  it('does not reset the allowance after deletion', async () => {
    const trip = await insertTrip(args);
    await deleteTrip(trip.id, 'guest');
    await expect(insertTrip(args)).rejects.toThrow('Create an account');
  });
  it('transfers ownership before deleting the guest and allows full accounts more trips', async () => {
    const trip = await insertTrip(args);
    await transferGuestTrips('guest', 'account');
    expect(await getTrip(trip.id, 'guest')).toBeNull();
    expect(await getTrip(trip.id, 'account')).not.toBeNull();
    expect(await db.select().from(user).where(eq(user.id, 'guest'))).toHaveLength(0);
    await expect(insertTrip({ ...args, userId: 'account', guest: false })).resolves.toBeDefined();
  });
});
