import { createHash } from 'node:crypto'
import { readWhole, type Draft, type Kept, type Rule } from './neighbors.ts'

/**
 * What procedure and members make of what a meeting decided, as far as this
 * service has to do with it: which settings there are, what a motion would
 * change, what became of one that was adopted, and what members does for a
 * meeting. They answer as was agreed with the real ones.
 */

type Said = [status: number, body: unknown]
type Given = string | number | boolean

export interface Setting {
  name: string
  title: string
  label: string
  type: 'number' | 'money' | 'choice' | 'yes-no' | 'time'
  value: Given
  unit?: string
  choices?: { id: string; label: string }[]
  bylaws?: boolean
  least?: number
  most?: number
  whole?: boolean
  /** How it reads in the documents, with `…` where the value is. */
  reads: string
}

export const SETTINGS: readonly Setting[] = [
  { name: 'who-may-vote/wait', title: 'Who may vote', label: 'How long is someone a member before they may vote?', type: 'number', value: 1, unit: 'months', least: 0, most: 24, whole: true, bylaws: true, reads: 'Somebody may vote once they have been a member for … months.' },
  { name: 'dues/amount', title: 'Dues', label: 'How much are the dues for a year?', type: 'money', value: 25, reads: 'The dues are $… a year.' },
  { name: 'quiet-hours/from', title: 'Quiet hours', label: 'From when is it quiet in the evening?', type: 'time', value: '20:00', reads: 'It is quiet in the garden from … on.' },
  { name: 'guests/alone', title: 'Guests', label: 'May a guest be here without a member?', type: 'yes-no', value: false, reads: 'A guest may be here without a member: ….' },
  { name: 'work-days/how-many', title: 'Work days', label: 'How many work days does a member come to in a year?', type: 'number', value: 3, reads: 'Every member comes to … work days a year.' },
]

const PROCEDURE = 'procedure.fairgarden.org/v1alpha1'
const MEMBERS = 'members.fairgarden.org/v1alpha1'
const versionOf = (words: string) => createHash('sha256').update(words).digest('base64url').slice(0, 12)

/** Which meeting it was: matched by its id alone, and put in order by when it started. */
export const isMeeting = (meeting: any): boolean => /^[A-Za-z0-9][\w.:-]{0,99}$/.test(meeting?.id) && /^\d{4}-\d\d-\d\dT[\d:.]+(Z|[+-]\d\d:\d\d)$/.test(meeting.startedAt)
export const startOf = (meeting: any): number => Date.parse(meeting?.startedAt)

interface Decided {
  revision: number
  spec: Record<string, any>
  state: 'to-write' | 'waiting' | 'ready' | 'in-force' | 'something-else' | 'given-up'
  missing: string[]
  since?: string
  /** Something later took its place. */
  replaced?: { since: string; title: string; partly?: true }
  draft?: string
  approved?: Record<string, any>
  /** What it says in place of what was decided. */
  differs?: { title: string; decided: string | null; says: string | null }[]
  corrections: { revision: number; spec: Record<string, any>; state: 'waiting' | 'ready' | 'in-force' }[]
  /** What the setting was before it. */
  before?: Given
}

const KEPT_HERE = ['purchase', 'project', 'event', 'words']

export const procedureDecides = ({ drafts, urlOf }: { drafts: () => Map<string, Draft>; urlOf: () => string }) => {
  const its = {
    settings: SETTINGS.map((one) => ({ ...one })),
    decided: new Map<string, Decided>(),
    /** What something that is decided once goes against. */
    against: [] as { title: string; says: string }[],
    /** How many have to be there for one that nobody objected to: half of them, where it says nothing. */
    quorum: undefined as number | undefined,
    /** What day it is there. */
    today: () => new Date().toISOString().slice(0, 10),
    again: () => {
      its.settings = SETTINGS.map((one) => ({ ...one }))
      its.decided = new Map()
      its.against = []
      its.quorum = undefined
      its.today = () => new Date().toISOString().slice(0, 10)
    },
    /** An officer puts one into force, or what the minutes put right about it. */
    putIntoForce: (uid: string, since = '2027-01-14T15:00:00.000Z') => {
      const one = its.decided.get(uid)!
      const right = one.corrections.at(-1)
      const spec = right?.spec ?? one.spec
      if (right) right.state = 'in-force'
      Object.assign(one, { state: 'in-force', missing: [], since })
      const setting = its.settings.find(({ name }) => name === spec.applies.setting)
      if (setting) setting.value = spec.applies.value
      const draft = one.draft && drafts().get(one.draft)
      if (draft) draft.state = 'adopted'
    },
    /** Whoever may change it by themselves puts something else into force. */
    putSomethingElse: (uid: string, value: Given) => {
      const one = its.decided.get(uid)!
      const setting = its.settings.find(({ name }) => name === one.spec.applies.setting)!
      Object.assign(one, { state: 'something-else', since: '2027-01-14T15:00:00.000Z', missing: ['Something else was adopted than what was decided, by whoever can change that by themselves.'], differs: [{ title: setting.title, decided: readAs(setting, one.spec.applies.value), says: readAs(setting, value) }] })
      setting.value = value
    },
    /** Something adopted later has the documents say another value: it was in force until then. */
    putInItsPlace: (uid: string, value: Given, { since, title }: { since: string; title: string }) => {
      const one = its.decided.get(uid)!
      its.settings.find(({ name }) => name === one.spec.applies.setting)!.value = value
      one.replaced = { since, title }
    },
    /** Something adopted later has a part of it say something else, and the rest is as it was. */
    putInPlaceOfPart: (uid: string, { since, title }: { since: string; title: string }) => void (its.decided.get(uid)!.replaced = { since, title, partly: true }),
    /** A later meeting decided something about the same thing: that stops nothing, and is for the chair to look at. */
    sayDecidedSince: (uid: string, title: string, on = 'January 10, 2027') => void its.decided.get(uid)!.missing.push(`Decided since about the same thing, on ${on}: “${title}”. The chair can say whether that took its place.`),
    /** Somebody has written in the draft that a decision began. */
    writeIn: (uid: string, texts: Draft['texts']) => {
      const one = its.decided.get(uid)!
      drafts().set(one.draft!, { ...drafts().get(one.draft!)!, texts, version: versionOf(JSON.stringify(texts)) })
      Object.assign(one, { state: 'waiting', missing: ['Somebody still has to approve it.'] })
    },
    answer: (path: string, spec: Record<string, any>, { method }: Pick<Kept, 'method'>): Said => {
      if (path === 'settings') return [200, { apiVersion: PROCEDURE, kind: 'SettingList', metadata: {}, items: its.settings.map(({ name, reads: _, bylaws = false, ...status }) => ({ apiVersion: PROCEDURE, kind: 'Setting', metadata: { name }, status: { policy: name.split('/')[0], ...status, bylaws, wordForWord: bylaws, url: `${urlOf()}/policies/${name.split('/')[0]}` } })) }]
      const [, uid, part] = path.split('/').map(decodeURIComponent)
      if (uid === undefined) return spec.vote ? take(spec) : [200, { apiVersion: PROCEDURE, kind: 'Decision', metadata: {}, status: preview(spec) }]
      const one = its.decided.get(uid)
      if (!one) return [404, 'NotFound']
      if (part === 'approval') {
        if (method !== 'POST' || !Number.isSafeInteger(spec.revision) || !spec.heldOn || !isMeeting(spec.meeting) || startOf(spec.meeting) <= startOf(one.spec.meeting)) return [422, 'Invalid']
        if (spec.revision > (one.approved?.revision ?? 0)) one.approved = spec
        return [200, answered(uid)]
      }
      if (part === 'change') return [200, { apiVersion: PROCEDURE, kind: 'DecisionChange', metadata: { name: uid }, status: { state: one.state, texts: readWhole(textsOf(one.spec.applies, one.before)), rules: rulesOf(one.spec.applies, one.before), ...dayOf(one.spec), corrections: one.corrections.map(({ spec: right, state, revision }) => ({ revision, state, ...right.corrected, texts: readWhole(textsOf(right.applies, one.spec.applies.value)), rules: rulesOf(right.applies, one.spec.applies.value) })) } }]
      return [200, answered(uid)]
    },
  }

  const inWords = ({ type }: Setting, value: Given): string => {
    if (type === 'yes-no') return value ? 'yes' : 'no'
    return type === 'time' ? new Date(`2026-01-01T${value}Z`).toLocaleTimeString('en-US', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' }) : String(value)
  }
  const readAs = (setting: Setting, value: Given) => setting.reads.replace('…', inWords(setting, value))
  const textsOf = ({ kind, setting, value, name }: Record<string, any>, before?: Given): Draft['texts'] => {
    if (kind === 'draft') return drafts().get(name)?.texts ?? []
    const its_ = its.settings.find((one) => one.name === setting)
    return its_ ? [{ title: its_.title, before: readAs(its_, before ?? its_.value), after: readAs(its_, value) }] : []
  }
  /** What the apps go by of it: the value is what a rule answers with. */
  const rulesOf = ({ kind, setting, value, name }: Record<string, any>, before?: Given): Rule[] => {
    if (kind === 'draft') return drafts().get(name)?.rules ?? []
    const its_ = its.settings.find((one) => one.name === setting)
    if (!its_) return []
    const side = (is: Given) => ({ words: readAs(its_, is), rego: `package handbook.policies["${setting.split('/')[0]}"]\n\n${setting.split('/')[1].replaceAll('-', '_')} := ${JSON.stringify(is)}` })
    const was = before ?? its_.value
    return [{ policy: setting.split('/')[0], title: its_.title, change: 'changed', inWords: true, before: side(was), after: side(value), examples: [{ situation: its_.label, from: 'documents', before: readAs(its_, was), after: readAs(its_, value) }] }]
  }
  /** A value says when it takes effect, and so does what somebody still has to write; a draft has its own day. */
  const dayOf = ({ applies, effectiveOn }: Record<string, any>) => {
    const day = applies.kind === 'draft' && applies.name !== undefined ? drafts().get(applies.name)?.effectiveOn : effectiveOn
    return day ? { effectiveOn: day } : {}
  }
  const isLater = (spec: Record<string, any>) => (dayOf(spec).effectiveOn ?? '') > its.today()
  const preview = ({ applies, effectiveOn }: Record<string, any>) => {
    const setting = its.settings.find(({ name }) => name === applies.setting)
    return { ...dayOf({ applies, effectiveOn }), ...(KEPT_HERE.includes(applies.kind) ? {} : { version: versionOf(JSON.stringify(applies)) }), texts: textsOf(applies), bylaws: setting?.bylaws ?? applies.name === 'plot-sizes', wordForWord: false, against: KEPT_HERE.includes(applies.kind) && applies.kind !== 'words' ? its.against : [] }
  }
  const draftOf = (name: string | undefined) => {
    const draft = name === undefined ? undefined : drafts().get(name)
    return draft && { name: name!, title: draft.title, state: draft.state, version: draft.version, editUrl: `${urlOf()}/drafts/${name}` }
  }
  const answered = (uid: string) => {
    const { revision, spec, state, missing, since, replaced, draft, approved, corrections, differs } = its.decided.get(uid)!
    const setting = its.settings.find(({ name }) => name === spec.applies.setting)
    const waits = (state === 'ready' || state === 'waiting') && isLater(spec)
    const day = waits ? [`It takes effect on ${new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(dayOf(spec).effectiveOn))}.`] : []
    return {
      apiVersion: PROCEDURE,
      kind: 'Decision',
      metadata: { name: uid },
      spec: { uid, revision, ...spec },
      status: { state: waits ? 'waiting' : state, missing: [...missing, ...day], ...dayOf(spec), ...(differs ? { differs } : {}), ...(since ? { since } : {}), ...(replaced ? { replaced } : {}), ...(draftOf(draft) ? { draft: draftOf(draft) } : {}), ...(approved ? { approved } : {}), ...(setting ? { url: `${urlOf()}/policies/${setting.name.split('/')[0]}` } : {}), corrections: corrections.map(({ spec: right, ...one }) => ({ ...one, ...right.corrected })) },
    }
  }

  const take = ({ uid, revision, ...spec }: Record<string, any>): Said => {
    const { applies, vote, corrected } = spec
    if (!/^[\w.:-]{1,100}$/.test(uid) || !Number.isSafeInteger(revision) || revision < 1 || !spec.body || !spec.motion?.text || !spec.minutes || !/^\d{4}-\d\d-\d\d$/.test(spec.heldOn) || !isMeeting(spec.meeting) || (corrected && !isMeeting(corrected.meeting)) || !Number.isSafeInteger(vote.present) || !Number.isSafeInteger(vote.entitled) || vote.present > vote.entitled) return [422, 'Invalid']
    if (['counted', 'roll-call', 'ballot'].includes(vote.method) && (vote.inFavor === undefined || vote.against === undefined)) return [422, 'Invalid']
    if (KEPT_HERE.includes(applies.kind)) return [422, 'KeptInMeetings']
    // A draft that is there says itself from when it holds, as that is a part of what was voted on.
    if (spec.effectiveOn !== undefined && (!/^\d{4}-\d\d-\d\d$/.test(spec.effectiveOn) || dayOf(spec).effectiveOn !== spec.effectiveOn)) return [422, 'Invalid']
    const was = its.decided.get(uid)
    if (was && was.revision >= revision) return [200, answered(uid)]
    const setting = its.settings.find(({ name }) => name === applies.setting)
    if (applies.kind === 'setting' && !setting) return [422, 'UnknownSetting']
    if (applies.kind === 'draft' && applies.name !== undefined && !drafts().has(applies.name)) return [404, 'NotFound']
    const changes = (one: Record<string, any>) => JSON.stringify([one.applies, one.effectiveOn ?? null])
    const isOther = was !== undefined && changes(was.corrections.at(-1)?.spec ?? was.spec) !== changes(spec)
    if (was?.state === 'in-force' && (isOther || !vote.adopted)) {
      if (!corrected) return [422, 'Finished']
      if (startOf(corrected.meeting) <= startOf(spec.meeting)) return [422, 'Invalid']
      if (setting?.bylaws) return [422, 'WordForWord']
      // A day alone changes nothing that the documents say.
      was.corrections.push({ revision, spec, state: JSON.stringify(was.spec.applies) === JSON.stringify(applies) ? 'in-force' : 'ready' })
      was.revision = revision
      return [201, answered(uid)]
    }
    if (was?.state === 'something-else' && isOther) return [422, 'Finished']
    if (was?.state === 'something-else') return [200, answered(uid)]
    if (was?.approved && isOther && !corrected) return [422, 'MinutesApproved']
    if (!vote.adopted) {
      if (!was) return [422, 'Invalid']
      Object.assign(was, { revision, spec, state: 'given-up', missing: ['It was not adopted after all.'] })
      return [201, answered(uid)]
    }
    const draft = applies.kind === 'draft' ? (applies.name ?? was?.draft ?? `draft-${its.decided.size + 1}`) : undefined
    if (draft && !drafts().has(draft)) drafts().set(draft, { title: spec.motion.title ?? 'A new policy', state: 'open', version: 'sha256-empty', texts: [] })
    if (applies.version !== undefined && drafts().get(draft!)!.version !== applies.version) return [409, 'Conflict']
    const isEmpty = draft !== undefined && drafts().get(draft)!.texts.length === 0
    // Nobody objected: whoever was there is for it, and that has to be enough of them.
    const isTooFew = vote.method === 'consent' && vote.present < (its.quorum ?? vote.entitled / 2)
    const state = was?.state === 'in-force' ? 'in-force' : isEmpty ? 'to-write' : setting?.bylaws || isTooFew ? 'waiting' : 'ready'
    const missing = isTooFew ? [`Nobody objected, and ${vote.present} of ${vote.entitled} was there.`] : ['It was voted on before everybody was sent it, so it is voted on again.']
    its.decided.set(uid, { revision, spec, state, missing: state === 'waiting' ? missing : [], ...(was?.since ? { since: was.since } : {}), ...(draft ? { draft } : {}), ...(was?.approved ? { approved: was.approved } : {}), corrections: was?.corrections ?? [], before: was?.before ?? setting?.value })
    return [201, answered(uid)]
  }
  return its
}

export interface Action {
  id: string
  title: string
  undo: boolean
  for?: string
  asks: { name: string; kind: string; title: string; help?: string; unit?: string; options?: { value: string; title: string }[]; optional?: boolean }[]
}
const WHO = { name: 'member', kind: 'person', title: 'Who' }
const WHY = { name: 'because', kind: 'words', title: 'Why' }
/** What the members' own meeting can have members do. */
export const ACTIONS: readonly Action[] = [
  {
    id: 'accept-applicant',
    title: 'Accept somebody as a member',
    undo: true,
    asks: [
      { name: 'applicant', kind: 'one-of', title: 'Who', options: [{ value: 'hugo', title: 'Hugo B.' }, { value: 'c04e', title: 'No name given' }] },
      { name: 'fact.came-to-a-meeting', kind: 'one-of', title: 'They came to a meeting', options: [{ value: 'yes', title: 'Yes' }, { value: 'no', title: 'No' }], optional: true },
      { name: 'fact.applicant-hours', kind: 'amount', title: 'Hours they helped', unit: 'hours', optional: true },
    ],
  },
  { id: 'put-on-hold', title: 'Suspend a membership', undo: true, asks: [WHO, WHY, { name: 'until', kind: 'date', title: 'Until', optional: true }] },
  { id: 'end-membership', title: 'End a membership', undo: false, asks: [WHO, WHY] },
]

interface Result {
  revision: number
  spec: Record<string, any>
  status: { state: 'Done' | 'Waiting' | 'Refused'; reason?: string; message?: string }
}
const NOBODY_LEFT = { reason: 'NobodyLeft', message: 'Nobody can let new members in now. End the suspension at a meeting, or give somebody a position in the id service.' }

export const membersDoes = () => {
  const its = {
    /** What each body can have done: the members, everything there is. */
    actions: { membership: ACTIONS } as Record<string, readonly Action[]>,
    results: new Map<string, Result>(),
    /** Why it says no to one, where it does. */
    refuses: (() => undefined) as (spec: Record<string, any>) => { reason: string; message: string } | undefined,
    /** It is done, and nobody is left who can let people in. */
    leavesNobody: false,
    again: () => {
      its.actions = { membership: ACTIONS }
      its.results = new Map()
      its.refuses = () => undefined
      its.leavesNobody = false
    },
    list: (body: string): Said => [200, { apiVersion: MEMBERS, kind: 'MeetingActionList', metadata: {}, items: its.actions[body] ?? [] }],
    take: (spec: Record<string, any>): Said => {
      const { uid, revision, meeting, action, values = {}, vote, approved = false, ...others } = spec
      if (!/^[\w.:-]{1,100}$/.test(uid) || !Number.isSafeInteger(revision) || revision < 1 || !meeting?.body || !meeting.name || !/^\d{4}-\d\d-\d\d$/.test(meeting.heldOn) || !action || Object.keys(others).length > 0 || (vote && (Object.keys(vote).sort().join() !== 'against,entitled,for,present' || vote.for + vote.against > vote.present || vote.present > vote.entitled))) return [422, 'Invalid']
      const was = its.results.get(uid)
      const answer = (one: Result): Said => [200, { apiVersion: MEMBERS, kind: 'MeetingResult', spec: one.spec, status: { revision: one.revision, ...one.status } }]
      if (was && was.revision >= revision) return answer(was)
      const its_ = (its.actions[meeting.body] ?? []).find(({ id }) => id === action)
      const status = (): Result['status'] => {
        if (was?.spec.approved && was.status.state === 'Done') return { state: 'Refused', reason: 'CannotBeUndone', message: 'The minutes are approved, so what was done stays.' }
        if (!its_) return { state: 'Refused', reason: 'NotTheirsToDecide', message: 'By your organization’s documents, this isn’t for this meeting to decide.' }
        if (Object.keys(values).length === 0) return { state: 'Done' }
        const no = its.refuses(spec)
        if (no) return { state: 'Refused', ...no }
        const missing = its_.asks.filter(({ name, optional }) => !optional && !values[name])
        if (missing.length > 0) return { state: 'Refused', reason: 'NotAllSaid', message: `Still needed: ${missing.map(({ title }) => title).join(', ')}` }
        return !its_.undo && !approved ? { state: 'Waiting', reason: 'MinutesNotApproved', message: 'This can’t be undone, so it’s done once the minutes are approved.' } : { state: 'Done', ...(its.leavesNobody ? NOBODY_LEFT : {}) }
      }
      const one: Result = { revision, spec, status: status() }
      its.results.set(uid, one)
      return answer(one)
    },
  }
  return its
}
