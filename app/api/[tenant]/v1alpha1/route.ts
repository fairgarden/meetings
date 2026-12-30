import { API_VERSION, GROUP, VERSION } from '@fairgarden/meetings/lib/api'

// Kubernetes-style discovery: every resource, and the verbs each takes.
const resource = (group: string, name: string, singularName: string, kind: string, verbs: string[]) => ({ name, singularName, namespaced: false, group, version: VERSION, kind, verbs })

export const GET = () =>
  Response.json({
    apiVersion: 'v1',
    kind: 'APIResourceList',
    groupVersion: API_VERSION,
    resources: [
      resource('policy.fairgarden.org', 'policydeliveries', 'policydelivery', 'PolicyDelivery', ['create']),
      resource('policy.fairgarden.org', 'securityevents', 'securityevent', 'SecurityEvent', ['create']),
      resource(GROUP, 'meetings/screen', '', 'Screen', ['get']),
      resource(GROUP, 'meetings/items', '', 'Words', ['update']),
      resource(GROUP, 'meetings/counts', '', 'Count', ['get']),
      resource(GROUP, 'keyrotations', 'keyrotation', 'KeyRotation', ['create']),
    ],
  })
