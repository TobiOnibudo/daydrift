import { config } from '@daydrift/config';
import { Redis } from 'ioredis';
export type RedisRole = 'producer' | 'worker';
/** Producers must fail boundedly; blocking BullMQ consumers require unlimited per-command retries. */
export function redisConnectionOptions(role: RedisRole) {
  return {
    connectTimeout: 5_000,
    maxRetriesPerRequest: role === 'worker' ? null : 1,
    ...(role === 'producer' ? { commandTimeout: 10_000 } : {}),
    retryStrategy: (attempt: number) => (attempt > 3 ? null : Math.min(attempt * 250, 1_000)),
  };
}
/** Let BullMQ construct the Redis version it supports, while retaining our retry policy. */
export function bullmqConnectionOptions(role: RedisRole) {
  return { url: config.redis.url, ...redisConnectionOptions(role) };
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
