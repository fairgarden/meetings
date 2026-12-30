import { atMost } from '@fairgarden/policy/delivery'
import { z } from 'zod'
import { answer, failure, requestOf, resource, wrongWith } from './api.ts'
import { replaceKeys } from './client-keys.ts'
import { logError } from './log.ts'
import { operate, Refused } from './operator.ts'
import { resolveSite } from './site.ts'

/**
 * `POST /api/v1alpha1/keyrotations`: whoever runs the deployment having the
 * keys this service signs in to the id service with replaced before their time, as
 * after a leak. The id service has the same for its own, with more kinds of
 * key; see `operator.ts` for how they are known, and `client-keys.ts` for what
 * becomes of the keys.
 */

/** It is done once, so a field misspelt has to be said. */
export const KeyRotationSpec = z.strictObject({
  retire: z.boolean().default(false).meta({ description: 'Do away with them there and then, as after a leak. Without it the next one is published for a day first, and nobody notices.' }),
  allTenants: z.boolean().default(false).meta({ description: 'Of every site this deployment serves, and not of this one alone.' }),
})
const KeyRotation = requestOf('KeyRotation', KeyRotationSpec)

export const rotateKeys = async (request: Request, tenant: unknown): Promise<Response> => {
  const site = resolveSite(tenant, request.headers)
  if (!site) return failure(404, 'NotFound', 'There is no such site.')
  const asked = KeyRotation.safeParse(await atMost(request, 64 * 1024).json().catch(() => undefined))
  if (!asked.success) return failure(422, 'Invalid', wrongWith(asked.error))

  const { spec } = asked.data
  const { retire, allTenants } = spec
  const whose = allTenants ? 'every site' : site.tenant
  try {
    const replaced = await operate(request, `${retire ? 'retire' : 'rotate'} the keys of ${whose}`, async (tx) => {
      const keys = await replaceKeys(tx, { tenant: allTenants ? undefined : site.tenant, retire })
      // Not done, so the token is not used up.
      if (keys.length === 0) throw new Refused(404, 'NotFound', `There are no keys of ${whose} yet.`)
      return keys
    })
    return answer(resource('KeyRotation', { createdAt: new Date(), spec, status: { replaced: replaced.map(({ tenant: of, kid }) => ({ tenant: of, name: kid })) } }), 201)
  } catch (error) {
    if (error instanceof Refused) return failure(error.code, error.reason, error.message)
    logError('[meetings] replacing keys failed', error)
    return failure(500, 'InternalError', 'Something went wrong.')
  }
}
