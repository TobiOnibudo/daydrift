import { and, eq } from 'drizzle-orm';

import { db } from './client.js';
import { trips, user } from './schema.js';
/** Called only after Better Auth verifies both identities. Ownership and guest cleanup are atomic. */
export async function transferGuestTrips(
  anonymousUserId: string,
  accountUserId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const [guest] = await tx
      .select({ id: user.id })
      .from(user)
      .where(and(eq(user.id, anonymousUserId), eq(user.isAnonymous, true)))
      .for('update');
    if (!guest || anonymousUserId === accountUserId) return;
    await tx.update(trips).set({ userId: accountUserId }).where(eq(trips.userId, anonymousUserId));
    // Cascades revoke all old anonymous sessions, without removing the transferred trip.
    await tx.delete(user).where(eq(user.id, anonymousUserId));
  });
}
