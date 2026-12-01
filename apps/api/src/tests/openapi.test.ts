import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createApp } from '../app';
import { openApiDocument } from '../openapi';
import { base, call, restartServer, useTestServer } from './helpers';

useTestServer();

type Layer = { route?: { path: string; methods: Record<string, boolean> }; handle?: { stack?: Layer[] } };

/** Every "method /path" Express serves, in OpenAPI spelling. */
function expressRoutes(stack: Layer[]): string[] {
  return stack.flatMap((layer) => {
    if (layer.route) {
      const path = layer.route.path.replace(/:(\w+)/g, '{$1}');
      return Object.keys(layer.route.methods).map((method) => `${method} ${path}`);
    }
    return layer.handle?.stack ? expressRoutes(layer.handle.stack) : [];
  });
}

async function withEnv(env: Record<string, string | undefined>, run: () => Promise<void>) {
  const before = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
  const apply = (values: Record<string, string | undefined>) => {
    for (const [k, v] of Object.entries(values)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  };
  apply(env);
  try {
    await restartServer();
    await run();
  } finally {
    apply(before);
  }
}

describe('API contract', () => {
  test('documents exactly the routes the app serves', () => {
    // Development-only routes are not part of the contract.
    const served = expressRoutes((createApp() as unknown as { router: { stack: Layer[] } }).router.stack).filter(
      (route) => !/ \/(dev\/outbox|openapi\.json)$/.test(route),
    );
    const documented = Object.entries(openApiDocument().paths).flatMap(([path, methods]) =>
      Object.keys(methods).map((method) => `${method} ${path}`),
    );
    assert.deepEqual(documented.sort(), served.sort());
    assert.ok(served.length > 30);
  });

  test('describes request bodies from the validation schemas, and marks public routes', () => {
    const { paths } = openApiDocument() as unknown as {
      paths: Record<string, Record<string, { security?: unknown[]; requestBody?: { content: Record<string, { schema: Record<string, any> }> } }>>;
    };
    const register = paths['/auth/register']!.post!;
    const schema = register.requestBody!.content['application/json']!.schema;
    assert.ok(schema.required.includes('dateOfBirth'));
    assert.equal(schema.additionalProperties, false);
    assert.deepEqual(register.security, []);
    assert.equal(paths['/me']!.get!.security, undefined, 'signed-in routes inherit the cookie requirement');
    assert.ok(paths['/me/avatar']!.post!.requestBody!.content['image/jpeg']);
    assert.equal(paths['/pets/{petId}/intents/{intent}']!.put!.requestBody!.content['application/json']!.schema.oneOf.length, 2);
  });

  test('is published only in development or when switched on', async () => {
    for (const [env, expected] of [
      [{ NODE_ENV: undefined, ENABLE_API_DOCS: undefined }, 404],
      [{ NODE_ENV: 'production', ENABLE_API_DOCS: undefined }, 404],
      [{ NODE_ENV: 'development', ENABLE_API_DOCS: undefined }, 200],
      [{ NODE_ENV: 'production', ENABLE_API_DOCS: 'true' }, 200],
    ] as const) {
      await withEnv(env, async () => {
        assert.equal((await call('/openapi.json')).status, expected, JSON.stringify(env));
        assert.equal((await fetch(`${base}/docs/`)).status, expected, `docs ${JSON.stringify(env)}`);
      });
    }
  });
});
