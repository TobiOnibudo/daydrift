import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('generic OpenAI-compatible revisions', () => {
  it('uses chat/completions for schema-validated output through the real SDK', async () => {
    vi.stubEnv('LLM_PROVIDER', 'compatible');
    vi.stubEnv('LLM_MODEL', 'fixture-model');
    vi.stubEnv('LLM_BASE_URL', 'https://provider.example/v1');
    vi.stubEnv('LLM_API_KEY', 'fixture-key');
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 'chatcmpl-review',
          object: 'chat.completion',
          created: 1,
          model: 'fixture-model',
          choices: [
            {
              index: 0,
              message: { role: 'assistant', content: JSON.stringify({ title: 'Indoors' }) },
              finish_reason: 'stop',
            },
          ],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        }),
        { headers: { 'content-type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { z } = await import('zod');
    const { generateObject } = await import('../index.js');
    const result = await generateObject({
      schema: z.object({ title: z.string() }),
      prompt: 'Return an indoor itinerary title.',
      maxOutputTokens: 512,
    });
    expect(result.object).toEqual({ title: 'Indoors' });
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      'https://provider.example/v1/chat/completions',
    );
    const body = JSON.parse(fetchMock.mock.calls[0]?.[1].body);
    expect(body.response_format.type).toBe('json_schema');
    expect(body.max_tokens).toBe(512);
    expect(
      body.messages.some((m: { content: string }) => m.content.includes('indoor itinerary')),
    ).toBe(true);
  });
});

async function embeddingModel(env: Record<string, string>) {
  vi.resetModules();
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  const { getEmbeddingDimensions, getEmbeddingModel } = await import('../provider.js');
  return {
    dimensions: getEmbeddingDimensions(),
    model: getEmbeddingModel() as unknown as { modelId: string; specificationVersion: string },
  };
}

describe('OpenAI embedding provider', () => {
  const base = { EMBEDDING_PROVIDER: 'openai', OPENAI_API_KEY: 'sk-test' };

  it('requests exactly the configured dimension from text-embedding-3 models', async () => {
    const { dimensions, model } = await embeddingModel({
      ...base,
      EMBEDDING_MODEL: 'text-embedding-3-small',
      EMBEDDING_DIM: '768',
    });
    expect(model.modelId).toBe('text-embedding-3-small');
    expect(model.specificationVersion).toBe('v4');
    expect(dimensions).toBe(768);
  });

  it('does not send a dimensions setting to other models', async () => {
    const { dimensions } = await embeddingModel({
      ...base,
      EMBEDDING_MODEL: 'my-model',
      EMBEDDING_DIM: '384',
    });
    expect(dimensions).toBeUndefined();
  });
});
