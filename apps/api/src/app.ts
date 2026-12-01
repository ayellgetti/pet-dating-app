import express from 'express';
import swaggerUi from 'swagger-ui-express';
import { openApiDocument } from './openapi';
import { createAdminRouter } from './features/admin/routes';
import { createAuthRouter } from './features/auth/routes';
import { devOutboxRouter } from './features/email/outbox';
import { createDiscoveryRouter } from './features/discovery/routes';
import { createMeetupsRouter } from './features/meetups/routes';
import { createMatchingRouter } from './features/matching/routes';
import { createLocalitiesRouter } from './features/localities/routes';
import { createMediaRouter } from './features/media/routes';
import { createOwnersRouter } from './features/owners/routes';
import { createPetsRouter } from './features/pets/routes';
import { createSafetyRouter } from './features/safety/routes';
import { errorHandler, HttpError, sameOriginWrites } from './lib/http';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.use(
    sameOriginWrites([process.env.WEB_ORIGIN ?? 'http://localhost:5173', process.env.CRM_ORIGIN ?? 'http://localhost:5174']),
  );

  const api = express.Router();
  api.get('/health', (_req, res) => {
    res.json({ data: { ok: true } });
  });
  api.use(createAuthRouter());
  api.use(createOwnersRouter());
  api.use(createPetsRouter());
  api.use(createMediaRouter());
  api.use(createLocalitiesRouter());
  api.use(createDiscoveryRouter());
  api.use(createMatchingRouter());
  api.use(createMeetupsRouter());
  api.use(createSafetyRouter());
  api.use(createAdminRouter());
  // Off unless both are set, so a server with a missing setting stays closed.
  if (process.env.ENABLE_DEV_OUTBOX === 'true' && process.env.NODE_ENV === 'development') api.use(devOutboxRouter);
  // The contract lists staff routes too, so it is only published where that has been chosen.
  if (process.env.NODE_ENV === 'development' || process.env.ENABLE_API_DOCS === 'true') {
    const document = openApiDocument();
    api.get('/openapi.json', (_req, res) => {
      res.json(document);
    });
    // Only GET can be tried from the page: writes from the API's own origin are refused by design.
    api.use('/docs', swaggerUi.serve, swaggerUi.setup(document, { swaggerOptions: { supportedSubmitMethods: ['get'] } }));
  }
  api.use((_req, _res, next) => next(new HttpError(404, 'NOT_FOUND', 'Not found.')));

  app.use('/api', api);
  app.use(errorHandler);
  return app;
}
