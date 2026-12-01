import { createRedisConnection } from '@daydrift/queue';
import type { TripEvent } from '@daydrift/types';

export interface TripEventPublisher {
  publish(tripId: string, event: TripEvent): Promise<void>;
  close(): Promise<void>;
}

export const tripChannel = (tripId: string) => `trip:${tripId}`;

/** Publishes trip events to Redis pub/sub; the API relays them to the browser over SSE. */
export function createTripEventPublisher(): TripEventPublisher {
  const redis = createRedisConnection('producer');
  return {
    async publish(tripId, event) {
      await redis.publish(tripChannel(tripId), JSON.stringify(event));
    },
    async close() {
      if (redis.status === 'ready') await redis.quit().catch(() => undefined);
      redis.disconnect();
    },
  };
}
