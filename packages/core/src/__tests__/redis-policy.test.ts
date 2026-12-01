import { redisConnectionOptions } from '@daydrift/queue';
import { describe, expect, it } from 'vitest';
describe('bounded infrastructure connections', () => {
  it('bounds request retries and stops reconnecting after three attempts', () => {
    const options = redisConnectionOptions('producer');
    expect(options.maxRetriesPerRequest).toBe(1);
    expect(options.commandTimeout).toBe(10000);
    const retry = options.retryStrategy!;
    expect(retry(1)).toBeGreaterThan(0);
    expect(retry(4)).toBeNull();
  });
  it('preserves BullMQ blocking requirements without infinite reconnect attempts', () => {
    const options = redisConnectionOptions('worker');
    expect(options.maxRetriesPerRequest).toBeNull();
    expect(options.commandTimeout).toBeUndefined();
    expect(options.retryStrategy!(4)).toBeNull();
  });
});
