import { config } from '@daydrift/config';
import { Redis, type RedisOptions } from 'ioredis';
export type RedisRole = 'producer' | 'worker';
/** Producers must fail boundedly; blocking BullMQ consumers require unlimited per-command retries. */
export function redisConnectionOptions(role: RedisRole): RedisOptions {
  return {
    connectTimeout: 5_000,
    maxRetriesPerRequest: role === 'worker' ? null : 1,
    ...(role === 'producer' ? { commandTimeout: 10_000 } : {}),
    retryStrategy: (attempt) => (attempt > 3 ? null : Math.min(attempt * 250, 1_000)),
  };
}
export function createRedisConnection(role: RedisRole = 'worker'): Redis {
  const redis = new Redis(config.redis.url, redisConnectionOptions(role));
  // A listener also makes failed standalone cache clients observable without an unhandled emitter.
  redis.on('error', () => {
    console.error(
      '[redis] Connection failed; verify REDIS_URL, credentials, TLS and service availability. Retries are bounded.',
    );
  });
  return redis;
}
