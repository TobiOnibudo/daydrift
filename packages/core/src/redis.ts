import { createRedisConnection } from '@daydrift/queue';
let client: ReturnType<typeof createRedisConnection> | undefined;
/** Lazy bounded client for caches; importing core never opens a socket. */
export function getRedis(): ReturnType<typeof createRedisConnection> {
  if (!client || client.status === 'end') client = createRedisConnection('producer');
  return client;
}
export async function closeRedis(): Promise<void> {
  const current = client;
  client = undefined;
  if (!current) return;
  if (current.status === 'ready') await current.quit().catch(() => undefined);
  current.disconnect();
}
