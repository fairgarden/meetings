import { z } from 'zod'

/**
 * What this service's API says, as the other services' do: Kubernetes-style
 * resources at `/api/v1alpha1`, each with its `apiVersion`, `kind`, `metadata`,
 * `spec` and `status`, and a `Status` where something was not done.
 */

export const GROUP = 'meetings.fairgarden.org'
export const VERSION = 'v1alpha1'
export const API_VERSION = `${GROUP}/${VERSION}`

export const NO_STORE = { 'Cache-Control': 'no-store' }

/** Why something was not done, in a word a program goes by, and in words. */
export const failure = (code: number, reason: string, message: string): Response =>
  Response.json({ apiVersion: 'v1', kind: 'Status', metadata: {}, status: 'Failure', code, reason, message }, { status: code, headers: NO_STORE })

/** One resource, as this service has it. */
export const resource = <Spec, Status>(kind: string, { name, createdAt, spec, status }: { name?: string; createdAt?: Date; spec: Spec; status?: Status }) => ({
  apiVersion: API_VERSION,
  kind,
  metadata: { ...(name === undefined ? {} : { name }), ...(createdAt ? { creationTimestamp: createdAt.toISOString() } : {}) },
  spec,
  ...(status === undefined ? {} : { status }),
})

export const answer = (body: unknown, status = 200): Response => Response.json(body, { status, headers: NO_STORE })

/** What a request of one kind has to be, around its own spec. */
export const requestOf = <Spec extends z.ZodType>(kind: string, spec: Spec) =>
  z.strictObject({ apiVersion: z.literal(API_VERSION).default(API_VERSION), kind: z.literal(kind).default(kind), metadata: z.unknown().optional(), spec })

/** What is wrong with something, in one line: where, and why. */
export const wrongWith = (error: z.ZodError): string => error.issues.slice(0, 5).map(({ path, message }) => [path.join('.'), message].filter(Boolean).join(': ')).join(' ')
