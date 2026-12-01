import {
  breedingIntentSchema,
  createPetSchema,
  createReportSchema,
  changePasswordSchema,
  deletionRequestSchema,
  discoverySearchSchema,
  emailOnlySchema,
  loginSchema,
  mediaDecisionSchema,
  meetupFeedbackSchema,
  meetupQuerySchema,
  overviewQuerySchema,
  pageQuerySchema,
  proposeMeetupSchema,
  reactionSchema,
  registerSchema,
  reportQuerySchema,
  reportStatusSchema,
  rescheduleMeetupSchema,
  resetPasswordSchema,
  respondMeetupSchema,
  sendMessageSchema,
  socialIntentSchema,
  suspensionSchema,
  updateMeSchema,
  updatePetSchema,
  verifyEmailSchema,
} from '@pet/types';
import { z } from 'zod';
import { SESSION_COOKIE } from './features/auth/session';

/** Request shapes come from the same Zod schemas the routes validate with, so they cannot drift. */
function json(schema: z.ZodType) {
  const { $schema: _, ...rest } = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' });
  return rest;
}

type Access = 'public' | 'signed in' | 'verified owner' | 'active owner' | 'moderator' | 'administrator';
type Operation = {
  summary: string;
  access: Access;
  success?: 200 | 201 | 202 | 204;
  body?: z.ZodType | z.ZodType[];
  query?: z.ZodType;
  /** The request or response is an image rather than JSON. */
  upload?: boolean;
  image?: boolean;
};

// One entry per route. A test fails if this list and the Express routes differ.
const OPERATIONS: Record<string, Operation> = {
  'get /health': { summary: 'Check that the API is running', access: 'public' },

  'post /auth/register': { summary: 'Create an account (18 or older)', access: 'public', body: registerSchema, success: 202 },
  'post /auth/login': { summary: 'Sign in and receive the session cookie', access: 'public', body: loginSchema },
  'post /auth/logout': { summary: 'End the session', access: 'public', success: 204 },
  'post /auth/verify-email': { summary: 'Verify an email with the link token and password', access: 'public', body: verifyEmailSchema },
  'post /auth/forgot-password': { summary: 'Email a password reset link', access: 'public', body: emailOnlySchema, success: 202 },
  'post /auth/reset-password': { summary: 'Set a new password and end all sessions', access: 'public', body: resetPasswordSchema },

  'get /me': { summary: 'Your account, settings and public preview', access: 'signed in' },
  'patch /me': { summary: 'Change your profile and settings', access: 'verified owner', body: updateMeSchema },
  'post /me/avatar': { summary: 'Upload a profile photo for review', access: 'verified owner', upload: true, success: 201 },
  'get /me/blocks': { summary: 'Owners you have blocked', access: 'signed in', query: pageQuerySchema },
  'post /me/password': { summary: 'Change your password and sign other devices out', access: 'signed in', body: changePasswordSchema },
  'post /me/deletion-request': { summary: 'Ask for your account to be deleted', access: 'signed in', body: deletionRequestSchema },
  'get /owners/{id}/public': { summary: "Another owner's public profile", access: 'active owner' },
  'post /owners/{id}/block': { summary: 'Block an owner', access: 'signed in', success: 204 },
  'delete /owners/{id}/block': { summary: 'Unblock an owner', access: 'signed in', success: 204 },

  'get /localities': { summary: 'Places an owner can choose, without coordinates', access: 'signed in' },
  'post /discovery/search': { summary: 'Social discovery near your location', access: 'active owner', body: discoverySearchSchema },
  'post /pets/{petId}/like': { summary: 'Like another pet. A mutual like creates a match.', access: 'active owner', body: reactionSchema },
  'post /pets/{petId}/pass': { summary: 'Pass on another pet', access: 'active owner', body: reactionSchema },
  'post /pets/{petId}/save': { summary: 'Save another pet for later', access: 'active owner', body: reactionSchema },
  'delete /pets/{petId}/reactions/{targetPetId}': { summary: 'Take back a like, pass or save', access: 'signed in', success: 204 },
  'get /pets/{petId}/saved': { summary: 'Pets this pet has saved', access: 'active owner', query: pageQuerySchema },
  'get /matches': { summary: 'Your matches', access: 'active owner', query: pageQuerySchema },
  'get /matches/{matchId}': { summary: 'One of your matches', access: 'active owner' },
  'post /matches/{matchId}/unmatch': { summary: 'End a match for both owners', access: 'signed in', success: 204 },
  'get /matches/{matchId}/messages': { summary: 'Messages in a match, newest first', access: 'active owner', query: pageQuerySchema },
  'post /matches/{matchId}/messages': { summary: 'Send a text message to your match', access: 'active owner', body: sendMessageSchema, success: 201 },
  'get /meetups': { summary: 'Your meetups', access: 'signed in', query: meetupQuerySchema },
  'post /matches/{matchId}/meetups': { summary: 'Propose a public-place meetup', access: 'active owner', body: proposeMeetupSchema, success: 201 },
  'patch /meetups/{id}/respond': { summary: 'Accept or decline a proposal', access: 'active owner', body: respondMeetupSchema },
  'patch /meetups/{id}/reschedule': { summary: 'Propose a new time or place', access: 'active owner', body: rescheduleMeetupSchema },
  'patch /meetups/{id}/cancel': { summary: 'Cancel a meetup', access: 'signed in' },
  'post /meetups/{id}/feedback': { summary: 'Private feedback after a meetup', access: 'signed in', body: meetupFeedbackSchema, success: 204 },
  'get /notifications': { summary: 'Your match notifications', access: 'active owner', query: pageQuerySchema },
  'post /notifications/{id}/read': { summary: 'Mark a notification read', access: 'signed in', success: 204 },

  'get /pets': { summary: 'Your pets', access: 'signed in' },
  'post /pets': { summary: 'Add a pet', access: 'verified owner', body: createPetSchema, success: 201 },
  'get /pets/{petId}': { summary: 'One of your pets', access: 'signed in' },
  'patch /pets/{petId}': { summary: 'Change a pet', access: 'verified owner', body: updatePetSchema },
  'delete /pets/{petId}': { summary: 'Soft-delete a pet', access: 'verified owner', success: 204 },
  'put /pets/{petId}/intents/{intent}': {
    summary: 'Record a social or breeding intent. Breeding is never made discoverable.',
    access: 'verified owner',
    body: [socialIntentSchema, breedingIntentSchema],
  },
  'delete /pets/{petId}/intents/{intent}': { summary: 'Remove an intent', access: 'verified owner' },
  'post /pets/{petId}/media': { summary: 'Upload a pet photo for review', access: 'verified owner', upload: true, success: 201 },

  'get /media/{id}': { summary: 'Your own photo, or a public approved avatar', access: 'signed in', image: true },
  'delete /media/{id}': { summary: 'Remove your photo', access: 'verified owner', success: 204 },

  'post /reports': { summary: 'Report an owner, a pet or the platform', access: 'signed in', body: createReportSchema, success: 201 },

  'get /admin/notifications': { summary: 'What is waiting for staff', access: 'moderator' },
  'get /admin/reports': { summary: 'Report queue', access: 'moderator', query: reportQuerySchema },
  'get /admin/reports/{id}': { summary: 'Open a case (audited)', access: 'moderator' },
  'post /admin/reports/{id}/status': { summary: 'Move a case to its next status', access: 'moderator', body: reportStatusSchema },
  'post /admin/reports/{id}/suspension': { summary: 'Suspend or restore the reported owner', access: 'moderator', body: suspensionSchema },
  'get /admin/media': { summary: 'Photos waiting for review', access: 'moderator', query: pageQuerySchema },
  'get /admin/media/{id}/file': { summary: 'View a photo (audited)', access: 'moderator', image: true },
  'post /admin/media/{id}/decision': { summary: 'Approve or reject a photo', access: 'moderator', body: mediaDecisionSchema },
  'get /admin/deletion-requests': { summary: 'Accounts waiting to be deleted (audited)', access: 'administrator', query: pageQuerySchema },
  'get /admin/overview': { summary: 'Dashboard counts', access: 'administrator', query: overviewQuerySchema },
  'get /admin/audit-logs': { summary: 'Audit log', access: 'administrator', query: pageQuerySchema },
};

const imageContent = Object.fromEntries(
  ['image/jpeg', 'image/png', 'image/webp'].map((type) => [type, { schema: { type: 'string', format: 'binary' } }]),
);
const jsonContent = (schema: object) => ({ 'application/json': { schema } });
const errorResponse = { description: 'Error', content: jsonContent({ $ref: '#/components/schemas/Error' }) };

function parameters(path: string, query?: z.ZodType) {
  const inPath = [...path.matchAll(/\{(\w+)\}/g)].map(([, name]) => ({
    name,
    in: 'path',
    required: true,
    schema: name === 'intent' ? { type: 'string', enum: ['SOCIAL', 'BREEDING'] } : { type: 'string', format: 'uuid' },
  }));
  const properties = query ? ((json(query) as { properties?: Record<string, object> }).properties ?? {}) : {};
  return [...inPath, ...Object.entries(properties).map(([name, schema]) => ({ name, in: 'query', required: false, schema }))];
}

export function openApiDocument() {
  const paths: Record<string, Record<string, object>> = {};
  for (const [key, op] of Object.entries(OPERATIONS)) {
    const [method, path] = key.split(' ') as [string, string];
    const success = op.success ?? 200;
    const bodySchema = Array.isArray(op.body) ? { oneOf: op.body.map(json) } : op.body && json(op.body);
    (paths[path] ??= {})[method] = {
      summary: op.summary,
      description: `Access: ${op.access}.`,
      tags: [path.split('/')[1]],
      ...(op.access === 'public' ? { security: [] } : {}),
      parameters: parameters(path, op.query),
      ...(bodySchema ? { requestBody: { required: true, content: jsonContent(bodySchema) } } : {}),
      ...(op.upload ? { requestBody: { required: true, description: 'The image bytes, up to 5 MB.', content: imageContent } } : {}),
      responses: {
        [success]: {
          description: success === 204 ? 'Done, no content' : 'Success',
          ...(success === 204 ? {} : { content: op.image ? imageContent : jsonContent({ $ref: '#/components/schemas/Success' }) }),
        },
        default: errorResponse,
      },
    };
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'PET Dating App API',
      version: '0.1.0',
      description: 'Phase 1. Request bodies are described in full; response data shapes are not described yet.',
    },
    servers: [{ url: '/api' }],
    security: [{ session: [] }],
    components: {
      securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: SESSION_COOKIE } },
      schemas: {
        Success: { type: 'object', required: ['data'], properties: { data: {}, meta: { type: 'object' } } },
        Error: {
          type: 'object',
          required: ['error'],
          properties: {
            error: {
              type: 'object',
              required: ['code', 'message'],
              properties: {
                code: { type: 'string' },
                message: { type: 'string' },
                fields: { type: 'array', items: { type: 'object', properties: { path: { type: 'string' }, message: { type: 'string' } } } },
              },
            },
          },
        },
      },
    },
    paths,
  };
}
