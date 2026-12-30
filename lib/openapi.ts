import { z } from 'zod'
import { API_VERSION, GROUP, VERSION } from './api.ts'
import { KeyRotationSpec } from './key-rotations.ts'
import { WordsSpec } from './live/asked.ts'
import { ScreenStatus } from './live/screen-shape.ts'
import type { Site } from './site.ts'

/**
 * The OpenAPI 3.1 document for this service's API on a site. The schema of what
 * is sent is the one it is checked against, so the two cannot drift. What
 * procedure, members and the id service send is `@fairgarden/policy`'s to
 * describe, and is only named here.
 */

const schemaOf = (schema: z.core.$ZodType) => {
  const { $schema: _draft, ...rest } = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' })
  return rest
}

const object = (kind: string, spec: unknown, status: Record<string, unknown>) => ({
  type: 'object',
  required: ['spec'],
  properties: {
    apiVersion: { const: API_VERSION },
    kind: { const: kind },
    metadata: { type: 'object', readOnly: true, properties: { name: { type: 'string' }, creationTimestamp: { type: 'string', format: 'date-time' } } },
    spec,
    status: { type: 'object', readOnly: true, properties: status },
  },
})

export const openApiFor = ({ url, issuer }: Pick<Site, 'url' | 'issuer'>) => {
  const status = { $ref: `${issuer}/api/openapi/v3#/components/schemas/Status` }
  const json = (schema: unknown) => ({ 'application/json': { schema } })
  const error = { description: 'An error', content: json(status) }
  const rotation = { $ref: '#/components/schemas/KeyRotation' }
  const screen = { $ref: '#/components/schemas/Screen' }
  const words = { $ref: '#/components/schemas/Words' }
  const count = { $ref: '#/components/schemas/Count' }
  const within = (name: string, description: string) => ({ name, in: 'path', required: true, description, schema: { type: 'string' } })
  const code = within('code', 'The meeting’s code, as it is in its address.')
  const policyDelivery = { $ref: '#/components/schemas/PolicyDelivery' }
  return {
    openapi: '3.1.0',
    info: { title: 'Meetings', version: VERSION, description: 'Plans an organization’s meetings, holds them, and keeps the minutes.' },
    servers: [{ url }],
    paths: {
      '/api/v1alpha1/policydeliveries': {
        post: {
          operationId: 'createPolicyDelivery',
          summary: 'Say which version of the organization’s policy is in force',
          description: 'For the procedure service alone, when something is adopted. This service fetches the policy from there, with the same token, and answers once it has kept it.',
          security: [{ procedure: [] }],
          requestBody: { required: true, content: json(policyDelivery) },
          responses: { 200: { description: 'What this service has now, in `response`', content: json(policyDelivery) }, default: error },
          'x-kubernetes-action': 'create',
          'x-kubernetes-group-version-kind': { group: 'policy.fairgarden.org', version: VERSION, kind: 'PolicyDelivery' },
        },
      },
      '/api/v1alpha1/securityevents': {
        post: {
          operationId: 'receiveSecurityEvent',
          summary: 'Say that what is known of somebody has changed',
          description: 'For the members service, which says that what somebody is to the organization has changed, and for the id service, which says that a sign-in is over, or what somebody shares with this service now. Whoever it is about signs in again, or is shown as they are from then on. Taken twice, it is the same as once.',
          // The event is what is signed, and nothing goes with it.
          security: [],
          requestBody: { required: true, content: { 'application/secevent+jwt': { schema: { type: 'string', description: 'A JWT of the type `secevent+jwt`, whose audience is this service’s URL.' } } } },
          responses: {
            202: { description: 'Taken' },
            400: { description: 'Not one to take, with why in `err`', content: json({ type: 'object', properties: { err: { type: 'string' }, description: { type: 'string' } } }) },
            default: { description: 'It could not be taken just now, and is to be sent again', content: json(status) },
          },
          'x-kubernetes-action': 'create',
          'x-kubernetes-group-version-kind': { group: 'policy.fairgarden.org', version: VERSION, kind: 'SecurityEvent' },
        },
      },
      '/api/v1alpha1/meetings/{code}/screen': {
        get: {
          operationId: 'readMeetingScreen',
          summary: 'Read what is on the screen of a meeting while it is held',
          description: 'For whoever may see the meeting, by their session: every page of it that is open asks for this. With the `ETag` of what somebody has, and where nothing was done since, the answer is 304.',
          security: [{ session: [] }],
          parameters: [
            code,
            { name: 'If-None-Match', in: 'header', schema: { type: 'string' } },
          ],
          responses: { 200: { description: 'What is on it, in `status`', content: json(screen) }, 304: { description: 'Nothing was done since' }, default: error },
          'x-kubernetes-action': 'get',
          'x-kubernetes-group-version-kind': { group: GROUP, version: VERSION, kind: 'Screen' },
        },
      },
      '/api/v1alpha1/meetings/{code}/items/{item}/{words}': {
        put: {
          operationId: 'writeItemWords',
          summary: 'Save what somebody types about something on the agenda',
          description: 'For the page of whoever keeps the meeting, by their session. What two people type at once is put together, so what is sent has what was there before.',
          security: [{ session: [] }],
          parameters: [code, within('item', 'The item’s id.'), { name: 'words', in: 'path', required: true, description: 'The notes for the minutes, or what the minutes say about it.', schema: { enum: ['notes', 'summary'] } }],
          requestBody: { required: true, content: json(words) },
          responses: { 200: { description: 'All that is there now, in `status.text`', content: json(words) }, default: error },
          'x-kubernetes-action': 'update',
          'x-kubernetes-group-version-kind': { group: GROUP, version: VERSION, kind: 'Words' },
        },
      },
      '/api/v1alpha1/meetings/{code}/motions/{motion}/counts': {
        get: {
          operationId: 'readMotionCount',
          summary: 'Read what a count of a vote comes to',
          description: 'For the page of whoever keeps the meeting, by their session, before the count is written down. Nothing is kept of it.',
          security: [{ session: [] }],
          parameters: [code, within('motion', 'The motion’s id.'), ...['for', 'against'].map((name) => ({ name, in: 'query', required: true, schema: { type: 'integer', minimum: 0, maximum: 9999 } }))],
          responses: { 200: { description: 'What comes of it, in `status`', content: json(count) }, default: error },
          'x-kubernetes-action': 'get',
          'x-kubernetes-group-version-kind': { group: GROUP, version: VERSION, kind: 'Count' },
        },
      },
      '/api/v1alpha1/keyrotations': {
        post: {
          operationId: 'createKeyRotation',
          summary: 'Replace the keys this service signs with',
          description: 'For whoever runs the deployment, who sets `FG_OPERATOR_TOKEN` to a new random value and deploys it. Each value works once.',
          security: [{ operator: [] }],
          requestBody: { required: true, content: json(rotation) },
          responses: { 201: { description: 'Replaced, in `status.replaced`', content: json(rotation) }, default: error },
          'x-kubernetes-action': 'create',
          'x-kubernetes-group-version-kind': { group: GROUP, version: VERSION, kind: 'KeyRotation' },
        },
      },
    },
    components: {
      securitySchemes: {
        procedure: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'Signed with one of the keys at procedure’s own `/auth/jwks`, for this service’s URL.' },
        session: { type: 'apiKey', in: 'cookie', name: 'fg_meetings_session', description: 'Somebody who is signed in here, in their own browser.' },
        operator: { type: 'http', scheme: 'bearer', description: '`FG_OPERATOR_TOKEN`' },
      },
      schemas: {
        PolicyDelivery: {
          type: 'object',
          properties: {
            apiVersion: { const: 'policy.fairgarden.org/v1alpha1' },
            kind: { const: 'PolicyDelivery' },
            request: { type: 'object', properties: { uid: { type: 'string' }, version: { type: 'integer' }, adoptedAt: { type: 'string', format: 'date-time' } } },
            response: { type: 'object', readOnly: true, properties: { uid: { type: 'string' }, accepted: { type: 'boolean' }, reason: { type: 'string' }, version: { type: 'integer' }, revision: { type: 'string' }, deployed: { type: 'string' } } },
          },
        },
        Screen: { type: 'object', properties: { apiVersion: { const: API_VERSION }, kind: { const: 'Screen' }, metadata: { type: 'object', properties: { name: { type: 'string', description: 'The meeting’s code' } } }, spec: { type: 'object' }, status: schemaOf(ScreenStatus) } },
        Words: object('Words', schemaOf(WordsSpec), { text: { type: 'string' } }),
        Count: {
          type: 'object',
          properties: {
            apiVersion: { const: API_VERSION },
            kind: { const: 'Count' },
            metadata: { type: 'object', properties: { name: { type: 'string', description: 'The motion’s id' } } },
            status: {
              type: 'object',
              properties: {
                tooMany: { type: 'boolean', description: 'More than there are to vote' },
                comes: {
                  type: ['object', 'null'],
                  description: 'What the documents make of it. Null where they could not be asked, or it is too many.',
                  properties: {
                    adopted: { type: 'boolean' },
                    inDocuments: { type: 'boolean', description: 'By the organization’s documents, and not by Robert’s Rules' },
                    because: { type: 'array', items: { type: 'string' } },
                    chair: { type: 'boolean', description: 'The chair has not voted, and could change that' },
                  },
                },
              },
            },
          },
        },
        KeyRotation: object('KeyRotation', schemaOf(KeyRotationSpec), {
          replaced: { type: 'array', items: { type: 'object', properties: { tenant: { type: 'string' }, name: { type: 'string' } } } },
        }),
      },
    },
  }
}
