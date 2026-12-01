import { existsSync } from 'node:fs';

if (existsSync('../../.env')) process.loadEnvFile('../../.env');

const { createApp } = await import('./app');
const port = Number(process.env.API_PORT ?? 4000);
// Loopback unless told otherwise: the dev outbox exposes live tokens.
createApp().listen(port, process.env.API_HOST ?? '127.0.0.1', (error) => {
  // Express passes startup errors, such as a busy port, to this callback.
  if (error) throw error;
  console.log(`API listening on http://localhost:${port}/api`);
});
