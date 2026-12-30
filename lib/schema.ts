import { sql } from 'drizzle-orm'
import { deliveredPolicyTable, revisionTable } from '@fairgarden/policy/drizzle'
import { bigint, boolean, date, doublePrecision, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid, type AnyPgColumn } from 'drizzle-orm/pg-core'
import type { Absentee, Accepts, BallotMethod, BallotState, Choice, ElectedHow, ElectionKind, ElectionState, TellingState, TurnHow } from './ballots/kinds.ts'
import type { ToldSpec } from './ballots/told.ts'
import type { BlankAsked, DocumentAsked, Filled } from './blanks.ts'
import type { CorrectedAt, Does, Ended, Further, Replaced, Settled, Tie, WaySays, WayState } from './decisions/kinds.ts'
import type { About } from './emails.ts'
import type { AfterStep, Approval, AskedOf, Attendance, Belongs, Booker, BookingState, Effect, ItemKind, ItemState, MailingKind, MeetingKind, MeetingState, NobodyOpens, NoticeSaid, Opener, Outcome, PlaceIs, PlaceUse, Recommending, Recommends, Reported, Restroom, Said, Task, Told, Wheelchair, WorkFor } from './kinds.ts'
import type { Before, Correction, InRecord, InWay, MotionState, Needs, Over, QuorumSeen, RollAnswer, SaidBy, Shown, Suggested, ToldOfVote, WhyNot } from './live/kinds.ts'
import type { Worded } from './live/rewording.ts'
import type { Approved, Changes, EditionKind, Minutes, Right, SinceSent } from './minutes/kinds.ts'
import type { HeldTo } from './matters.ts'
import type { MotionKind, Takes } from './order/motions.ts'
import type { Method } from './order/votes.ts'
import type { RevocationKind } from './revocations.ts'
import type { Sent } from './sent.ts'
import type { Day, WeekOfMonth } from './times.ts'
import type { FromYear } from './year/kinds.ts'

/**
 * The meetings database. `pnpm db:generate` writes the next migration into
 * drizzle/ from this. Tables are prefixed `meetings_` so this can share a
 * database with the other services. Free of other imports but types:
 * drizzle-kit loads it on its own.
 *
 * Every row belongs to a tenant: the hostname of the site it was made on. It
 * leads every primary key and every index that finds a tenant's rows, so one
 * tenant's lookups never touch another's.
 */

/** The tenant a row belongs to: its site's hostname, lowercase. */
const tenant = () => text('tenant').notNull()
const at = (name: string) => timestamp(name, { withTimezone: true })
const createdAt = () => at('created_at').notNull().defaultNow()

/** What the id service says of somebody that this service goes by. */
export type KnownClaim = 'name' | 'email' | 'membership'

/**
 * Someone who has signed in here, keyed by the `sub` the id service gives them,
 * which keeps who they are. Their name is kept, so that a page can say who did
 * something. Their address is not: it is in their session alone, for them to
 * see which account they are in.
 */
export const people = pgTable(
  'meetings_people',
  {
    tenant: tenant(),
    sub: text('sub').notNull(),
    /** The last they shared: it stays where they share none any more, since what they did is still somebody's. */
    name: text('name'),
    /** A member in good standing, as the members service said at their last sign-in. */
    member: boolean('member').notNull().default(false),
    /** The positions and groups the members service says they have, as of their last sign-in and in its words: "Secretary", "Tool Committee". What each means is worked out in `bodies.ts`. */
    roles: jsonb('roles').$type<string[]>().notNull().default([]),
    /** When the id service last told of each of these, by its own clock, in milliseconds: an older word on one is not taken. */
    told: jsonb('told').$type<Partial<Record<KnownClaim, number>>>().notNull().default({}),
    /** When somebody goes who never came in: they are here only for what an event said of them, for a session of theirs to go by. */
    forgetAt: at('forget_at'),
    /** Whether they are written to the day before a meeting. */
    reminders: boolean('reminders').notNull().default(true),
    createdAt: createdAt(),
    updatedAt: at('updated_at').notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.sub] }),
    index('meetings_people_forget').on(table.tenant, table.forgetAt).where(sql`${table.forgetAt} is not null`),
  ]
)

/** What a site goes by that no document of its organization's says. */
export const settings = pgTable('meetings_settings', {
  tenant: tenant().primaryKey(),
  /** The one its meetings are held in, as `America/New_York`: every time on a page and in an email is written in it. */
  timeZone: text('time_zone').notNull(),
  /** What is asked of everybody as a meeting begins, in the organization's own words; null for the ones that come with this. */
  guidelines: jsonb('guidelines').$type<string[]>(),
  updatedAt: at('updated_at').notNull().defaultNow(),
})

/**
 * Where meetings can be held. Those that are `listed` are offered for one, in
 * the order they are asked in; one that was typed for a single meeting is not.
 * A place that a meeting was at stays when it leaves the list.
 */
export const places = pgTable(
  'meetings_places',
  {
    tenant: tenant(),
    id: uuid('id').notNull().defaultRandom(),
    position: doublePrecision('position').notNull(),
    listed: boolean('listed').notNull().default(true),
    /** From here to the restroom, everybody who is invited to a meeting there is told it. */
    name: text('name').notNull(),
    address: text('address'),
    /** How to find the door. */
    door: text('door'),
    wheelchair: text('wheelchair').$type<Wheelchair>().notNull().default('unknown'),
    restroom: text('restroom').$type<Restroom>().notNull().default('unknown'),
    /** What there is to know of it: "Ask for the key at the desk". */
    restroomNote: text('restroom_note'),
    /** Nobody has to be asked: the group's own garden, or somebody's porch. */
    ours: boolean('ours').notNull().default(false),
    holds: integer('holds'),
    /** Which meetings it is for; none where that is any. */
    usedFor: jsonb('used_for').$type<PlaceUse[]>().notNull().default([]),
    /** Who can open it; none where anybody can, or somebody is there. It says who has a key: only for whoever books, chairs, or keeps the minutes. See `opening.ts`. */
    openers: jsonb('openers').$type<Opener[]>().notNull().default([]),
    /** Whom to ask there, and what to know of asking them: only for whoever books places. See `places.ts`. */
    contactName: text('contact_name'),
    contactPhone: text('contact_phone'),
    contactEmail: text('contact_email'),
    note: text('note'),
    addedBy: text('added_by').notNull(),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.id] }), index('meetings_places_position').on(table.tenant, table.position)]
)

/**
 * A meeting. The row is held by whoever changes anything of it, its agenda and
 * who is at it too, and `revision` goes up each time: see `meetings.ts`.
 */
export const meetings = pgTable(
  'meetings_meetings',
  {
    tenant: tenant(),
    /** What it goes by, in its address and on the notice: see `code.ts`. */
    code: text('code').notNull(),
    /** Who meets, as `bodies.ts` has it. */
    body: text('body').notNull(),
    /** What they were called then; null for one of the three that a page has words for. */
    bodyName: text('body_name'),
    kind: text('kind').$type<MeetingKind>().notNull(),
    /** What it is called, where that is something of its own. */
    title: text('title'),
    /** What a special meeting is for: it decides nothing else. */
    purpose: text('purpose'),
    startsAt: at('starts_at').notNull(),
    endsAt: at('ends_at').notNull(),
    /** Where it is, as everybody is told: the name of the place, and its address. */
    place: text('place'),
    placeId: uuid('place_id'),
    placeIs: text('place_is').$type<PlaceIs>(),
    /** Whose job it is to book it, as that was last looked up. None where that is for whoever keeps the minutes. */
    bookers: jsonb('bookers').$type<Booker[]>().notNull().default([]),
    /** That nobody is coming who can open the place it is booked at. The booking stays, and the notice waits: see `opening.ts`. */
    nobodyOpens: jsonb('nobody_opens').$type<NobodyOpens>(),
    /** Where the call is, for whoever is not in the room. */
    joinUrl: text('join_url'),
    state: text('state').$type<MeetingState>().notNull().default('planned'),
    /** Once for each change. */
    revision: integer('revision').notNull().default(0),
    /** Where it is, while it is held. */
    step: text('step'),
    /** Who runs this one, and who keeps its minutes, by their accounts. */
    chair: text('chair'),
    secretary: text('secretary'),
    /** Until when somebody can have something put on the agenda. Null where that is until the notice goes out. */
    agendaClosesAt: at('agenda_closes_at'),
    /** How many days before it everybody is to be told, by the documents or else by the book; and whether the documents say so. */
    noticeDays: integer('notice_days').notNull(),
    noticeInDocuments: boolean('notice_in_documents').notNull(),
    /** The same by the hour, where the documents say it so. */
    noticeHours: integer('notice_hours'),
    /** When its notice goes, for as long as that waits for its time. It is `noticed` from then on: see `waiting-notice.ts`. */
    noticeGoesAt: at('notice_goes_at'),
    noticedAt: at('noticed_at'),
    /** When and where everybody was last told that it is; or is about to be, by a notice that waits. */
    told: jsonb('told').$type<Told>(),
    startedAt: at('started_at'),
    adjournedAt: at('adjourned_at'),
    cancelledAt: at('cancelled_at'),
    /** Why, in a word, for everybody. */
    cancelledBecause: text('cancelled_because'),
    /** The one of the same body that its agenda was begun from, by its code. */
    previous: text('previous'),
    scheduledBy: text('scheduled_by').notNull(),
    /** It was scheduled on a preview: nobody is told anything of it. */
    preview: boolean('preview').notNull().default(false),
    /** When the members service last said who is on the body; null where it has not, and names are typed in. */
    rosterAt: at('roster_at'),
    /** How many of them have no account, so that nothing can be sent to them and they are not among the attendees. */
    withoutAccount: integer('without_account').notNull().default(0),
    /** How many members are suspended, who are on no list here: only how many. Null where nobody has said that. */
    suspended: integer('suspended'),
    /** How many have to be there, by what the documents said as it began, or else by the book. */
    quorum: integer('quorum'),
    /** What that was worked out from, and whether there ever were as many. */
    quorumSeen: jsonb('quorum_seen').$type<QuorumSeen>(),
    /** What is over the step it is at: what came of a vote, for as long as that is shown, or a recess. What is moved, and a vote that is taken, are in `motions`. */
    over: jsonb('over').$type<Over>(),
    /** Who is called on the roll, where that is somebody else than the next who has not been. */
    calling: uuid('calling'),
    /** Which of the pictures, and which page of a change, is on the screen. */
    shown: jsonb('shown').$type<Shown>(),
    agendaApprovedAt: at('agenda_approved_at'),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.code] }),
    index('meetings_meetings_starts').on(table.tenant, table.startsAt),
    foreignKey({ name: 'meetings_meetings_place_fk', columns: [table.tenant, table.placeId], foreignColumns: [places.tenant, places.id] }),
  ]
)

/** Of one meeting, and gone with it. */
const ofMeeting = (name: string, table: { tenant: AnyPgColumn; meeting: AnyPgColumn }) =>
  foreignKey({ name, columns: [table.tenant, table.meeting], foreignColumns: [meetings.tenant, meetings.code] }).onDelete('cascade')

/**
 * That a place was asked for a meeting, and what they said. It is about the
 * time the meeting was at then: once that is another, a yes is no yes for it
 * any more, and a no no no. See `placing.ts`.
 */
export const bookings = pgTable(
  'meetings_bookings',
  {
    tenant: tenant(),
    meeting: text('meeting').notNull(),
    place: uuid('place').notNull(),
    state: text('state').$type<BookingState>().notNull(),
    startsAt: at('starts_at').notNull(),
    endsAt: at('ends_at').notNull(),
    askedAt: at('asked_at'),
    askedBy: text('asked_by'),
    /** When it was written down what they said, and by whom here. */
    answeredAt: at('answered_at'),
    answeredBy: text('answered_by'),
    /** Who said so there, and what else to know, such as the door code: only for whoever books places. */
    saidBy: text('said_by'),
    toKnow: text('to_know'),
    /** They keep it for every regular meeting: see `keptPlaces`. */
    isKept: boolean('is_kept').notNull().default(false),
    /** When the meeting was that they had it down for before, and were not told otherwise. */
    had: at('had'),
    /** When they were told that nobody comes. */
    toldAt: at('told_at'),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.meeting, table.place] }),
    ofMeeting('meetings_bookings_meeting_fk', table),
    foreignKey({ name: 'meetings_bookings_place_fk', columns: [table.tenant, table.place], foreignColumns: [places.tenant, places.id] }),
  ]
)

/** That a place is kept for a body's regular meetings until a day: those are booked as they are scheduled. */
export const keptPlaces = pgTable(
  'meetings_kept_places',
  {
    tenant: tenant(),
    place: uuid('place').notNull(),
    body: text('body').notNull(),
    /** Which days those are, as the documents had them: "the second Tuesday", at half past six. */
    week: text('week').$type<WeekOfMonth>(),
    day: text('day').$type<Day>().notNull(),
    starts: text('starts').notNull(),
    /** For how long they have it each time, in minutes. */
    lasts: integer('lasts').notNull(),
    until: date('until', { mode: 'string' }).notNull(),
    saidBy: text('said_by'),
    by: text('by').notNull(),
    at: at('at').notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.place, table.body] }),
    foreignKey({ name: 'meetings_kept_places_place_fk', columns: [table.tenant, table.place], foreignColumns: [places.tenant, places.id] }).onDelete('cascade'),
  ]
)

/**
 * Whoever is expected at a meeting, as the members service had them then: the
 * minutes have to say who was there years later. Somebody with no account is
 * added by their name.
 */
export const attendees = pgTable(
  'meetings_attendees',
  {
    tenant: tenant(),
    meeting: text('meeting').notNull(),
    id: uuid('id').notNull().defaultRandom(),
    account: text('account'),
    /** Null for one who gave none, whom a page calls a member. */
    name: text('name'),
    /** What they are, as the organization calls it: "Treasurer". */
    positions: jsonb('positions').$type<string[]>().notNull().default([]),
    votes: boolean('votes').notNull().default(true),
    status: text('status').$type<Attendance>().notNull().default('expected'),
    said: text('said').$type<Said>(),
    /** Why they can't come, if they said. Only whoever keeps the meeting sees it. */
    reason: text('reason'),
    /** Whether the members service has them on the body that meets. Not any more, where it had and doesn't; null where it never did. */
    onBody: boolean('on_body'),
    markedAt: at('marked_at'),
    markedBy: text('marked_by'),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.id] }),
    uniqueIndex('meetings_attendees_account').on(table.tenant, table.meeting, table.account),
    ofMeeting('meetings_attendees_meeting_fk', table),
  ]
)

/**
 * The agenda is one line of sections and items, each at a `position`: what
 * comes after a section is in it, as far as the next. A position is a number
 * between two others, so that moving one thing changes one row. See
 * `agenda-order.ts`.
 */
export const sections = pgTable(
  'meetings_sections',
  {
    tenant: tenant(),
    meeting: text('meeting').notNull(),
    id: uuid('id').notNull().defaultRandom(),
    position: doublePrecision('position').notNull(),
    name: text('name').notNull(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.id] }), index('meetings_sections_meeting').on(table.tenant, table.meeting, table.position), ofMeeting('meetings_sections_meeting_fk', table)]
)

export const items = pgTable(
  'meetings_items',
  {
    tenant: tenant(),
    meeting: text('meeting').notNull(),
    id: uuid('id').notNull().defaultRandom(),
    position: doublePrecision('position').notNull(),
    kind: text('kind').$type<ItemKind>().notNull(),
    /** Null for the minutes of a meeting, and a report that is only somebody's: a page has words for those. */
    title: text('title'),
    /** What the group is asked to do, in the words of whoever proposes it; null where it is what every one of its kind asks, which a page has words for, and where it is from a template. */
    motion: text('motion'),
    /** Of one from a template: its words, and what each blank in them is filled in with. See `blanks.ts`. */
    filled: jsonb('filled').$type<Filled>(),
    /** Why, in Markdown. */
    about: text('about'),
    /** Who proposes it: by their account, and by name where that is nobody with one. */
    mover: text('mover'),
    moverName: text('mover_name'),
    askedBy: text('asked_by').notNull(),
    askedAt: at('asked_at').notNull().defaultNow(),
    state: text('state').$type<ItemState>().notNull().default('on'),
    /** What whoever asked for it is told about why it was set aside. */
    asideNote: text('aside_note'),
    /** Nobody did that: what it came from was dealt with, and it is back by itself where that is undone. */
    goneByItself: boolean('gone_by_itself').notNull().default(false),
    /** Whose report it is: a committee's or an officer's, in words. */
    reporter: text('reporter'),
    /** What it reports, in Markdown, to be read beforehand. */
    report: text('report'),
    /** The change to the documents it is about, by what procedure calls it; and which words of it those were that procedure had when it was asked last, null where it didn't say. */
    draft: text('draft'),
    version: text('version'),
    /** Whose approval that takes before it is on this agenda, as procedure last said; and whether everybody has to have had its exact words before the meeting. Null where it has not said. */
    approvals: jsonb('approvals').$type<Approval[]>(),
    wordForWord: boolean('word_for_word'),
    /** What a vote on it is held to, and from which day it counts. Null where procedure has not said. */
    heldTo: jsonb('held_to').$type<HeldTo>(),
    /** The meeting whose minutes these are, by its code. */
    minutesOf: text('minutes_of'),
    /** The item of an earlier meeting it was carried over from. */
    fromItem: uuid('from_item'),
    /** What became of that one: `postponed`, or a report on what was `referred`. */
    fromOutcome: text('from_outcome').$type<Outcome>(),
    /** The committee it was sent to, in words. */
    fromCommittee: text('from_committee'),
    /** The day of the meeting that is to have it back from there, where that is not the next one. */
    backOn: date('back_on', { mode: 'string' }),
    /** What that committee is asked, on either agenda: see `referrals`. */
    referral: uuid('referral'),
    /** On the committee's own agenda: what it is asked, and by whom. */
    asks: jsonb('asks').$type<AskedOf>(),
    /** What the committee says to do with it. */
    recommends: jsonb('recommends').$type<Recommends>(),
    /** When that, or what they report, was said at this meeting: null for what was said without one. */
    saidAt: at('said_at'),
    /** What goes to committees once it is adopted: things to do, by whom. */
    work: jsonb('work').$type<WorkFor[]>(),
    /** Of such things one by one, on the agenda of whoever is to do them, and where they report on them: how each stands. */
    tasks: jsonb('tasks').$type<Task[]>(),
    /** Where the year brought it, and nobody asked for it: see `year/`. */
    year: jsonb('year').$type<FromYear>(),
    /** How long it may take. */
    minutes: integer('minutes'),
    /** What is to come of a motion in somebody's own words: one from a template has that in `filled`. See `decisions/`. */
    changes: jsonb('changes').$type<Tie[]>(),
    /** What is changed by it besides, once it is adopted. */
    effect: jsonb('effect').$type<Effect>(),
    /** As it was written down at the meeting, what the minutes say of it, and what became of it. */
    notes: text('notes'),
    summary: text('summary'),
    outcome: text('outcome').$type<Outcome>(),
    /** What it came out of, where somebody moved it at the meeting itself: a report, say. */
    under: uuid('under'),
    /** What was not right in the minutes that it is about, each with what became of it. */
    corrections: jsonb('corrections').$type<Correction[]>().notNull().default([]),
    /** What of it went to everybody with the notice. See `sent.ts`. */
    sent: jsonb('sent').$type<Sent>(),
    /** It would change the bylaws, as whoever keeps a meeting said: that is voted on only as it was sent. */
    bylaws: boolean('bylaws').notNull().default(false),
    /** Who said that it belongs to what a special meeting was called for, where the notice didn't have it. */
    belongs: jsonb('belongs').$type<Belongs>(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.id] }), index('meetings_items_meeting').on(table.tenant, table.meeting, table.position), index('meetings_items_year').on(table.tenant, table.meeting).where(sql`${table.year} is not null`), index('meetings_items_from').on(table.tenant, table.fromItem).where(sql`${table.fromItem} is not null`), ofMeeting('meetings_items_meeting_fk', table)]
)

/**
 * What a meeting asks of a committee, or of another body: to report on
 * something that was sent to it, or to approve a draft before that is on the
 * agenda. It goes on after that meeting is over. See `referrals/`.
 */
export const referrals = pgTable(
  'meetings_referrals',
  {
    tenant: tenant(),
    id: uuid('id').notNull().defaultRandom(),
    what: text('what').$type<AskedOf['what']>().notNull(),
    /** The meeting that asks, and what on its agenda that is about. */
    meeting: text('meeting').notNull(),
    item: uuid('item').notNull(),
    /** Whom: by their name, and by what `bodies.ts` has for them. */
    name: text('name').notNull(),
    body: text('body').notNull(),
    words: text('words'),
    by: date('by', { mode: 'string' }),
    /** What there is to do, where that is asked: how each stands as they said last. */
    tasks: jsonb('tasks').$type<Task[]>(),
    /** What they said, and at which item of their own, where that was at a meeting: it is on the agenda that has this back from when there is one. */
    says: jsonb('says').$type<Reported>(),
    /** Why nobody is told of it yet: there is no such committee, or nobody heads it. Of an approval also that the agenda closed without it, and whoever added the draft was told so. */
    waits: text('waits').$type<'no-committee' | 'no-head' | 'closed'>(),
    createdAt: createdAt(),
    toldAt: at('told_at'),
    remindedAt: at('reminded_at'),
    /** There is nothing to do about it any more: it was taken back, or the meeting it was for has dealt with it. */
    endedAt: at('ended_at'),
    /** When there is something to see to next: of one that is ended, that they are told so. */
    nextAt: at('next_at'),
    /** How often that failed since it last went well. */
    attempts: integer('attempts').notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.id] }),
    uniqueIndex('meetings_referrals_item').on(table.tenant, table.item, table.body),
    index('meetings_referrals_open').on(table.tenant, table.body).where(sql`${table.endedAt} is null`),
    index('meetings_referrals_next').on(table.nextAt).where(sql`${table.nextAt} is not null`),
    ofMeeting('meetings_referrals_meeting_fk', table),
    foreignKey({ name: 'meetings_referrals_item_fk', columns: [table.tenant, table.item], foreignColumns: [items.tenant, items.id] }).onDelete('cascade'),
  ]
)

/**
 * What is still to be done after a meeting, step by step: its next agenda, what
 * committees were sent, what other services are told. Each is written down as
 * the meeting is adjourned, and is gone once it is done. See `after-meeting.ts`.
 */
export const steps = pgTable(
  'meetings_steps',
  {
    tenant: tenant(),
    meeting: text('meeting').notNull(),
    step: text('step').$type<AfterStep>().notNull(),
    /** Whose doing it is: whoever adjourned the meeting, or put its record right. */
    by: text('by').notNull(),
    attempts: integer('attempts').notNull().default(0),
    nextAt: at('next_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.meeting, table.step] }), index('meetings_steps_next').on(table.nextAt), ofMeeting('meetings_steps_meeting_fk', table)]
)

/**
 * What a motion can be made from: its words with blanks in them, what each asks
 * for, and maybe a document that goes with it. Three come with the app, in the
 * words of a page's language: one of those has a row once it was moved, or left
 * out, and only says that. A motion that was made from one keeps its words when
 * it is changed or taken away: see `filled` of `items`.
 */
export const templates = pgTable(
  'meetings_templates',
  {
    tenant: tenant(),
    /** Of those that come with the app: `buy`, `project`, or `event`. */
    id: text('id').notNull(),
    position: doublePrecision('position').notNull(),
    /** Offered to whoever adds a motion. */
    listed: boolean('listed').notNull().default(true),
    /** Its blanks were looked at since it was begun: until then nobody is offered it. */
    ready: boolean('ready').notNull().default(true),
    name: text('name'),
    /** What comes after "that": "the organization give [how much] to [whom]." */
    motion: text('motion'),
    blanks: jsonb('blanks').$type<BlankAsked[]>().notNull().default([]),
    document: jsonb('document').$type<DocumentAsked>(),
    /** What is changed once a motion made from it is adopted: a policy, or what another service has. */
    changes: jsonb('changes').$type<Tie[]>(),
    addedBy: text('added_by'),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.id] })]
)

/** What is read beside an item. What is in it is in the store, by its `key`: see `files.ts`. */
export const files = pgTable(
  'meetings_files',
  {
    tenant: tenant(),
    id: uuid('id').notNull().defaultRandom(),
    item: uuid('item').notNull(),
    kind: text('kind').$type<'document' | 'photo'>().notNull(),
    name: text('name').notNull(),
    caption: text('caption'),
    /** What is on a photo, for somebody who can't see it. */
    alt: text('alt'),
    /** In bytes. */
    size: integer('size').notNull(),
    type: text('type').notNull(),
    /** A PDF that is protected, and may ask for a password. */
    locked: boolean('locked').notNull().default(false),
    /** A photo's, in pixels, so that a page has room for it before it is there. */
    width: integer('width'),
    height: integer('height'),
    position: integer('position').notNull(),
    key: text('key').notNull(),
    addedBy: text('added_by').notNull(),
    addedAt: at('added_at').notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.id] }),
    index('meetings_files_item').on(table.tenant, table.item, table.position),
    foreignKey({ name: 'meetings_files_item_fk', columns: [table.tenant, table.item], foreignColumns: [items.tenant, items.id] }).onDelete('cascade'),
  ]
)

/**
 * What is moved at a meeting, and what became of it. Those that are `pending`
 * or `voting` are a pile, by their `nth`: the last is on top, and is dealt with
 * first. A member who writes one has it `written` until the secretary reads it.
 * See `live/doing.ts`.
 */
export const motions = pgTable(
  'meetings_motions',
  {
    tenant: tenant(),
    id: uuid('id').notNull().defaultRandom(),
    meeting: text('meeting').notNull(),
    nth: integer('nth').notNull(),
    kind: text('kind').$type<MotionKind>().notNull(),
    /** What was up when it was made; null where that was nothing on the agenda. */
    item: uuid('item'),
    /** It is what that item is for, so that what becomes of it becomes of that. */
    isItems: boolean('is_items').notNull().default(false),
    /** The motion it is about: what it amends, puts off, or has a vote taken on. */
    on: uuid('about'),
    /** What the item is called that comes of one a member wrote. */
    title: text('title'),
    /** What comes after "that"; for one that amends, how the motion it is about would read; and for any other, whatever it says besides. */
    words: text('words'),
    /** Of one from a template, in place of its words. See `blanks.ts`. */
    filled: jsonb('filled').$type<Filled>(),
    /** The template it was made from: null for one in somebody's own words. Its words can be others since. */
    template: text('template'),
    /** How it read as it was made, where it was amended. */
    wordsFirst: text('words_first'),
    /** How it read as it was adopted: what is made of it later changes nothing in this. */
    wordsAdopted: text('words_adopted'),
    /** What was voted on, once the words are put right after the meeting: the documents are asked about that. Null for as long as they are what they were. */
    wordsVotedOn: jsonb('words_voted_on').$type<Worded>(),
    /** What was said for the blanks in it. */
    suggested: jsonb('suggested').$type<Suggested[]>().notNull().default([]),
    /** The blanks whose suggestions are voted on the other way round. */
    turned: jsonb('turned').$type<string[]>().notNull().default([]),
    mover: text('mover'),
    moverName: text('mover_name'),
    /** The committee that brings it, which needs no second. */
    fromCommittee: text('from_committee'),
    state: text('state').$type<MotionState>().notNull(),
    seconded: boolean('seconded').notNull().default(false),
    /** It was voted to stop debating it. */
    isClosed: boolean('is_closed').notNull().default(false),
    /** What it takes, where the documents ask for another vote than the book, and in what words of theirs. */
    takes: text('takes').$type<Takes>(),
    asks: text('asks'),
    /** How many votes that is, of those who are there, and what the documents ask besides: from when it is put to a vote. */
    needs: jsonb('needs').$type<Needs>(),
    /** Everybody was told beforehand that it would be proposed. */
    told: boolean('told').notNull().default(false),
    /** It would change the bylaws, which takes that everybody had these very words. */
    bylaws: boolean('bylaws').notNull().default(false),
    /** Why the chair let it be voted on, though everybody had not. */
    letThrough: text('let_through'),
    method: text('method').$type<Method>(),
    /** Only where they were counted. */
    for: integer('for'),
    against: integer('against'),
    abstained: integer('abstained'),
    /** How many who may vote took part in it: whoever was there, and whoever voted from home. Null where nobody had written down who was there. */
    takingPart: integer('taking_part'),
    outcome: text('outcome').$type<Outcome>(),
    /** Enough voted for it, and it doesn't count: why, in the documents' words. */
    unmet: jsonb('unmet').$type<string[]>(),
    /** What the chair said of it, in their words: how a point of order was decided. */
    ruling: text('ruling'),
    /** Why it came to nothing here, where nobody said that in words. */
    why: text('why').$type<WhyNot>(),
    /** On a committee: what it would say of what it was sent, should this be adopted. */
    recommends: jsonb('recommends').$type<Recommending>(),
    /** The committee that something is sent to; until when it is put off, or the day the committee is to report; and for how many minutes the meeting is in recess. */
    committee: text('committee'),
    until: text('until'),
    lasts: integer('lasts'),
    madeAt: at('made_at').notNull().defaultNow(),
    decidedAt: at('decided_at'),
    /** Whether the minutes have it, where whoever writes them has it other than the book. */
    inMinutes: boolean('in_minutes'),
    /** Of a change to the documents: which words were voted on, and what procedure made of the vote. */
    version: text('version'),
    procedure: jsonb('procedure').$type<ToldOfVote>(),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.id] }),
    index('meetings_motions_meeting').on(table.tenant, table.meeting, table.nth),
    ofMeeting('meetings_motions_meeting_fk', table),
    foreignKey({ name: 'meetings_motions_item_fk', columns: [table.tenant, table.item], foreignColumns: [items.tenant, items.id] }).onDelete('cascade'),
  ]
)

/** What somebody answered as the roll was called for a vote: that goes in the minutes by name, and no other vote does. */
export const votes = pgTable(
  'meetings_votes',
  {
    tenant: tenant(),
    motion: uuid('motion').notNull(),
    /** By their row among the attendees, as somebody with no account can vote. */
    person: uuid('person').notNull(),
    answer: text('answer').$type<RollAnswer>().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.motion, table.person] }),
    foreignKey({ name: 'meetings_votes_motion_fk', columns: [table.tenant, table.motion], foreignColumns: [motions.tenant, motions.id] }).onDelete('cascade'),
    foreignKey({ name: 'meetings_votes_person_fk', columns: [table.tenant, table.person], foreignColumns: [attendees.tenant, attendees.id] }).onDelete('cascade'),
  ]
)

/** What is elected at a meeting, for each item on the agenda that is an election: it has the item's own id. See `live/electing.ts`. */
export const elections = pgTable(
  'meetings_elections',
  {
    tenant: tenant(),
    /** The item it is. */
    id: uuid('id').notNull(),
    meeting: text('meeting').notNull(),
    /** The position, as the documents had it when it was planned. */
    position: text('position').notNull(),
    title: text('title').notNull(),
    /** What it sits on, in the documents' own words for that: `officers`, `board`, or a committee. */
    sits: jsonb('sits').$type<string[]>().notNull().default([]),
    /** How many are elected to it. */
    seats: integer('seats').notNull().default(1),
    kind: text('kind').$type<ElectionKind>().notNull().default('term'),
    /** From when, and until when. Null where it is as they are elected, or where nobody has said. */
    from: date('from', { mode: 'string' }),
    until: date('until', { mode: 'string' }),
    /** A nomination takes a second, as the documents have it: by the book it does not. */
    needsSecond: boolean('needs_second').notNull().default(false),
    state: text('state').$type<ElectionState>().notNull().default('planned'),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.id] }),
    index('meetings_elections_meeting').on(table.tenant, table.meeting),
    ofMeeting('meetings_elections_meeting_fk', table),
    foreignKey({ name: 'meetings_elections_item_fk', columns: [table.tenant, table.id], foreignColumns: [items.tenant, items.id] }).onDelete('cascade'),
  ]
)

/** Whoever was nominated, in the order they were. */
export const candidates = pgTable(
  'meetings_candidates',
  {
    tenant: tenant(),
    id: uuid('id').notNull().defaultRandom(),
    meeting: text('meeting').notNull(),
    election: uuid('election').notNull(),
    nth: integer('nth').notNull(),
    /** Null for somebody who is known here only by name. */
    account: text('account'),
    name: text('name').notNull(),
    /** Who nominated them, by account, or by name where that is nobody with one; a committee, in words. */
    by: text('by'),
    byName: text('by_name'),
    fromCommittee: text('from_committee'),
    seconded: boolean('seconded').notNull().default(false),
    /** Whether they would serve, once they were asked. */
    accepts: text('accepts').$type<Accepts>(),
    withdrawn: boolean('withdrawn').notNull().default(false),
    /** What the documents say of their serving: null where they can't tell, and somebody has to. */
    mayServe: boolean('may_serve'),
    /** Why not, or what nobody could tell, for the secretary alone. */
    whyNot: text('why_not'),
    /** What they say of themselves. */
    words: text('words'),
    /** The vote before left them off the next one: only where the documents have a runoff. */
    isOff: boolean('is_off').notNull().default(false),
    /** In which round they were elected, and how. */
    round: integer('round'),
    how: text('how').$type<ElectedHow>(),
    /** Of somebody who was elected and was not there: whether they take it. */
    takes: text('takes').$type<Accepts>(),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.id] }),
    index('meetings_candidates_election').on(table.tenant, table.election, table.nth),
    ofMeeting('meetings_candidates_meeting_fk', table),
    foreignKey({ name: 'meetings_candidates_election_fk', columns: [table.tenant, table.election], foreignColumns: [elections.tenant, elections.id] }).onDelete('cascade'),
  ]
)

/**
 * A ballot on a motion, or one round of an election. While it is open nothing
 * on its row changes but that it is closed, so that nobody can read out of it
 * when somebody voted. See `live/balloting.ts` and `ballots/casting.ts`.
 */
export const ballots = pgTable(
  'meetings_ballots',
  {
    tenant: tenant(),
    id: uuid('id').notNull().defaultRandom(),
    meeting: text('meeting').notNull(),
    /** One of the two. */
    election: uuid('election'),
    motion: uuid('motion'),
    /** Which vote on the same thing it is, from 1 up. */
    round: integer('round').notNull().default(1),
    method: text('method').$type<BallotMethod>().notNull(),
    /** What is voted on, as it read when it was opened, and its digest. */
    words: text('words').notNull(),
    digest: text('digest').notNull(),
    seats: integer('seats').notNull().default(1),
    choices: jsonb('choices').$type<Choice[]>().notNull(),
    /** How many might vote as it was opened, or came since. Of whoever voted from home nothing is said. */
    voters: integer('voters').notNull(),
    /** From here on: once it is closed. How many had something on them, and how many did not. */
    cast: integer('cast'),
    blank: integer('blank'),
    notCounted: integer('not_counted'),
    whyNotCounted: text('why_not_counted'),
    needed: integer('needed'),
    state: text('state').$type<BallotState>().notNull(),
    /** Why it was dropped. */
    why: text('why'),
    /** Who counts, by name. */
    tellers: jsonb('tellers').$type<string[]>().notNull().default([]),
    absentee: jsonb('absentee').$type<Absentee>(),
    openedAt: at('opened_at').notNull(),
    openedBy: text('opened_by').notNull(),
    closedAt: at('closed_at'),
    declaredAt: at('declared_at'),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.id] }), index('meetings_ballots_meeting').on(table.tenant, table.meeting), ofMeeting('meetings_ballots_meeting_fk', table)]
)

const ofBallot = (name: string, table: { tenant: AnyPgColumn; ballot: AnyPgColumn }) => foreignKey({ name, columns: [table.tenant, table.ballot], foreignColumns: [ballots.tenant, ballots.id] }).onDelete('cascade')

/** Who has voted. It says nothing of when, or of what, and must never: it stands beside the counts. It goes once the ballot is declared. */
export const ballotTurns = pgTable(
  'meetings_ballot_turns',
  {
    tenant: tenant(),
    ballot: uuid('ballot').notNull(),
    /** By their row among the attendees. */
    person: uuid('person').notNull(),
    how: text('how').$type<TurnHow>().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.ballot, table.person] }),
    ofBallot('meetings_ballot_turns_ballot_fk', table),
    foreignKey({ name: 'meetings_ballot_turns_person_fk', columns: [table.tenant, table.person], foreignColumns: [attendees.tenant, attendees.id] }).onDelete('cascade'),
  ]
)

/** How many votes there are for what, and nothing else: what is blank or can't be read is one of those. */
export const ballotCounts = pgTable(
  'meetings_ballot_counts',
  {
    tenant: tenant(),
    ballot: uuid('ballot').notNull(),
    choice: text('choice').notNull(),
    /** Of one that was written in: as it was written. */
    name: text('name'),
    votes: integer('votes').notNull(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.ballot, table.choice] }), ofBallot('meetings_ballot_counts_ballot_fk', table)]
)

/** What somebody voted before the meeting, sealed: this says who did, and not what. It goes once the ballot is declared. */
export const sealedBallots = pgTable(
  'meetings_sealed_ballots',
  {
    tenant: tenant(),
    item: uuid('item').notNull(),
    person: uuid('person').notNull(),
    sealed: text('sealed').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.item, table.person] }),
    foreignKey({ name: 'meetings_sealed_ballots_item_fk', columns: [table.tenant, table.item], foreignColumns: [items.tenant, items.id] }).onDelete('cascade'),
    foreignKey({ name: 'meetings_sealed_ballots_person_fk', columns: [table.tenant, table.person], foreignColumns: [attendees.tenant, attendees.id] }).onDelete('cascade'),
  ]
)

/** A device that goes round the room for one ballot, and whose turn on it is. See `ballots/devices.ts`. */
export const devices = pgTable(
  'meetings_devices',
  {
    tenant: tenant(),
    id: uuid('id').notNull().defaultRandom(),
    ballot: uuid('ballot').notNull(),
    /** Of the secret in its cookie. */
    digest: text('digest').notNull(),
    /** What it shows until the secretary has typed that, and how often somebody typed something else. */
    digits: text('digits').notNull(),
    wrong: integer('wrong').notNull().default(0),
    isIn: boolean('is_in').notNull().default(false),
    /** Whose turn it is, whether they said that it is them, and whether whoever has it said that it is not. */
    person: uuid('person'),
    isThem: boolean('is_them').notNull().default(false),
    isNotThem: boolean('is_not_them').notNull().default(false),
    /** Somebody has voted on it: it is to be handed back. */
    isUsed: boolean('is_used').notNull().default(false),
    /** The secretary has taken a turn back that nobody had used: whoever has it is told so. */
    isTakenBack: boolean('is_taken_back').notNull().default(false),
    madeAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.id] }), index('meetings_devices_ballot').on(table.tenant, table.ballot), ofBallot('meetings_devices_ballot_fk', table)]
)

/** What another service is told that a meeting decided: who holds a position, or is on a committee. See `ballots/telling.ts`. */
export const tellings = pgTable(
  'meetings_tellings',
  {
    tenant: tenant(),
    /** The item it was decided at, for good: that is what it is called there. */
    id: uuid('id').notNull(),
    meeting: text('meeting').notNull(),
    /** One more each time it is put right. */
    revision: integer('revision').notNull().default(1),
    spec: jsonb('spec').$type<ToldSpec>().notNull(),
    state: text('state').$type<TellingState>().notNull().default('waiting'),
    /** Why it was not taken, by that service's own word for it. */
    problem: text('problem'),
    /** What that service says about it though it was taken, in its own sentences: that nobody is left who can let people in. */
    message: text('message'),
    attempts: integer('attempts').notNull().default(0),
    nextAt: at('next_at'),
    toldAt: at('told_at'),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.id] }),
    index('meetings_tellings_meeting').on(table.tenant, table.meeting),
    index('meetings_tellings_next').on(table.tenant, table.nextAt).where(sql`${table.nextAt} is not null`),
    ofMeeting('meetings_tellings_meeting_fk', table),
  ]
)

/**
 * What procedure was last told of a meeting's vote on a draft: one of each, as
 * one vote is one draft at one meeting there. It is told that there was none as
 * well, so this stays where the motion it was on is gone. See `live/telling.ts`.
 */
export const votesTold = pgTable(
  'meetings_votes_told',
  {
    tenant: tenant(),
    meeting: text('meeting').notNull(),
    draft: text('draft').notNull(),
    told: jsonb('told').$type<ToldOfVote>().notNull(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.meeting, table.draft] }), ofMeeting('meetings_votes_told_meeting_fk', table)]
)

/**
 * What there is of a meeting's minutes besides what they are made from: who
 * said that they are right, and that a later meeting approved them. From then
 * on nothing of the meeting changes any more. The database says so itself, of
 * every table that has a part of it: see `0012_minutes.sql`.
 */
export const minutes = pgTable(
  'meetings_minutes',
  {
    tenant: tenant(),
    meeting: text('meeting').notNull(),
    /** Each with what the minutes were as they looked: it is good for as long as they are that. */
    chair: jsonb('chair').$type<Right>(),
    secretary: jsonb('secretary').$type<Right>(),
    approvedAt: at('approved_at'),
    /** The meeting that did, by its code. */
    approvedBy: text('approved_by'),
    /** What was put right in the record since everybody was sent a draft of them, and how it was before that. See `minutes/since-sent.ts`. */
    sinceSent: jsonb('since_sent').$type<SinceSent>(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.meeting] }), ofMeeting('meetings_minutes_meeting_fk', table)]
)

/** The minutes as they were sent, each time, and as they were approved: with all that they were made from, and the PDF of them in the store. None of that changes any more. */
export const editions = pgTable(
  'meetings_minutes_editions',
  {
    tenant: tenant(),
    id: uuid('id').notNull().defaultRandom(),
    meeting: text('meeting').notNull(),
    kind: text('kind').$type<EditionKind>().notNull(),
    nth: integer('nth').notNull(),
    minutes: jsonb('minutes').$type<Minutes>().notNull(),
    /** What each change to the documents in them says. */
    changes: jsonb('changes').$type<Changes>().notNull(),
    digest: text('digest').notNull(),
    chair: jsonb('chair').$type<Right>(),
    secretary: jsonb('secretary').$type<Right>(),
    /** Of the approved ones: when, where, and with what put right. */
    approved: jsonb('approved').$type<Approved>(),
    madeAt: at('made_at').notNull().defaultNow(),
    /** Where the PDF is in the store, and its digest. Null until it is printed, which is once. */
    printed: text('printed'),
    printedDigest: text('printed_digest'),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.id] }), uniqueIndex('meetings_minutes_editions_nth').on(table.tenant, table.meeting, table.kind, table.nth), ofMeeting('meetings_minutes_editions_meeting_fk', table)]
)

/**
 * What carries out a decision, each by itself: one can change the documents and
 * have a service do something as well. Its `id` is what the service that is told
 * knows it by, for good. It stands beside the meeting's own rows and is none of
 * them: it goes on once the minutes are approved. See `decisions/`.
 */
export const ways = pgTable(
  'meetings_ways',
  {
    tenant: tenant(),
    id: uuid('id').notNull().defaultRandom(),
    meeting: text('meeting').notNull(),
    item: uuid('item').notNull(),
    /** What it came of by itself, so that it does so once: null for one that somebody chose. */
    origin: text('origin'),
    does: jsonb('does').$type<Does>().notNull(),
    /** The meeting voted on this very thing, so nobody has to say that it is what was decided. */
    isVoted: boolean('is_voted').notNull().default(false),
    /** Who said that, each with what it was as they looked. */
    chair: jsonb('chair').$type<Right>(),
    secretary: jsonb('secretary').$type<Right>(),
    by: text('by'),
    madeAt: at('made_at').notNull().defaultNow(),
    state: text('state').$type<WayState>().notNull(),
    /** What the service is told, as it was the last time, and which telling that is: one more whenever it is something else. */
    revision: integer('revision').notNull().default(0),
    told: jsonb('told'),
    /** That it answered, whatever it said: until then it is told that very thing again. */
    isAnswered: boolean('is_answered').notNull().default(true),
    /** That the minutes are approved was told too. */
    isApprovalTold: boolean('is_approval_told').notNull().default(false),
    /** Why it was turned away, by that service's own word for it. */
    problem: text('problem'),
    attempts: integer('attempts').notNull().default(0),
    nextAt: at('next_at'),
    /** When it last took what it was told. */
    toldAt: at('told_at'),
    says: jsonb('says').$type<WaySays>(),
    saidAt: at('said_at'),
    ended: jsonb('ended').$type<Ended>(),
    settled: jsonb('settled').$type<Settled>(),
    /** The meeting that said, as it approved the minutes, that this is not what was decided: and whether it said what is, so that nobody has to look at it once more. */
    corrected: jsonb('corrected').$type<CorrectedAt>(),
    further: jsonb('further').$type<Further>(),
    /** Something decided later took its place. */
    replaced: jsonb('replaced').$type<Replaced>(),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.id] }),
    uniqueIndex('meetings_ways_origin').on(table.tenant, table.item, table.origin),
    index('meetings_ways_meeting').on(table.tenant, table.meeting),
    index('meetings_ways_next').on(table.tenant, table.nextAt).where(sql`${table.nextAt} is not null`),
    ofMeeting('meetings_ways_meeting_fk', table),
    foreignKey({ name: 'meetings_ways_item_fk', columns: [table.tenant, table.item], foreignColumns: [items.tenant, items.id] }).onDelete('cascade'),
  ]
)

/**
 * What somebody says is not right in the minutes of a meeting, from when it is
 * over until the one opens that approves them: that has it from then on, with
 * its other corrections. See `minutes/suggesting.ts`.
 */
export const suggestions = pgTable(
  'meetings_suggestions',
  {
    tenant: tenant(),
    id: uuid('id').notNull().defaultRandom(),
    meeting: text('meeting').notNull(),
    /** What it is about there: a motion or an election; null where that is who was there, or anything else. */
    about: text('about'),
    right: jsonb('put_right').$type<InRecord | InWay>(),
    words: text('words').notNull(),
    besides: text('besides'),
    /** What it said at first, where whoever keeps the meeting put it into other words for it. */
    wordsFirst: text('words_first'),
    why: text('why'),
    /** Whoever suggested it: more than one where two said the same. */
    by: jsonb('by').$type<SaidBy[]>().notNull(),
    madeAt: at('made_at').notNull().defaultNow(),
    /** Whoever keeps the meeting put it right at once. */
    takenIn: jsonb('taken_in').$type<SaidBy>(),
    takenAt: at('taken_at'),
    /** The meeting that has it by now. */
    broughtTo: text('brought_to'),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.id] }), index('meetings_suggestions_meeting').on(table.tenant, table.meeting, table.madeAt), ofMeeting('meetings_suggestions_meeting_fk', table)]
)

/** A decision that somebody put among the archived ones. The others are there by what is known of them: see `decisions/standing.ts`. */
export const archivedDecisions = pgTable(
  'meetings_archived_decisions',
  {
    tenant: tenant(),
    item: uuid('item').notNull(),
    by: text('by').notNull(),
    why: text('why'),
    at: at('at').notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.item] }), foreignKey({ name: 'meetings_archived_decisions_item_fk', columns: [table.tenant, table.item], foreignColumns: [items.tenant, items.id] }).onDelete('cascade')]
)

/** Who wants to speak, or has a motion, in the order they raised their hands. One goes as it is lowered. */
export const hands = pgTable(
  'meetings_hands',
  {
    tenant: tenant(),
    meeting: text('meeting').notNull(),
    account: text('account').notNull(),
    kind: text('kind').$type<'speak' | 'motion'>().notNull(),
    raisedAt: at('raised_at').notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.meeting, table.account, table.kind] }), ofMeeting('meetings_hands_meeting_fk', table)]
)

/** How everything was before something was done at a meeting, for as long as that can be taken back: the last first. */
export const undoes = pgTable(
  'meetings_undoes',
  {
    tenant: tenant(),
    meeting: text('meeting').notNull(),
    revision: integer('revision').notNull(),
    by: text('by').notNull(),
    what: text('what').notNull(),
    before: jsonb('before').$type<Before>().notNull(),
    at: at('at').notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.meeting, table.revision] }), ofMeeting('meetings_undoes_meeting_fk', table)]
)

/** The number of each press at a meeting for a day, so that one whose answer was lost isn't done twice: see `live/pressed.ts`. */
export const presses = pgTable(
  'meetings_presses',
  {
    tenant: tenant(),
    meeting: text('meeting').notNull(),
    /** Made up where it was pressed, and says nothing of who that was. */
    press: text('press').notNull(),
    at: at('at').notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.press] }), index('meetings_presses_at').on(table.at), ofMeeting('meetings_presses_meeting_fk', table)]
)

/** Every change to a meeting: who made it, when, and what it was, for a page to say in words. See `changes.ts`. */
export const changes = pgTable(
  'meetings_changes',
  {
    tenant: tenant(),
    meeting: text('meeting').notNull(),
    /** What the meeting's `revision` was with it. */
    revision: integer('revision').notNull(),
    by: text('by').notNull(),
    what: text('what').notNull(),
    detail: jsonb('detail').$type<Record<string, unknown>>().notNull().default({}),
    at: at('at').notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.meeting, table.revision] }), ofMeeting('meetings_changes_meeting_fk', table)]
)

/**
 * What everybody a meeting is of is sent, once for each `nth` of a kind. It is
 * written down in the change that brings it about and goes after that, and
 * stays, to say when it went and to how many. See `mailings.ts`.
 */
export const mailings = pgTable(
  'meetings_mailings',
  {
    tenant: tenant(),
    id: uuid('id').notNull().defaultRandom(),
    meeting: text('meeting').notNull(),
    what: text('what').$type<MailingKind>().notNull(),
    nth: integer('nth').notNull().default(1),
    /** What a correction corrects: when and where it was said to be. */
    before: jsonb('before').$type<Told>(),
    /** What goes with it, by its key in the store: the agenda, printed. */
    printed: text('printed'),
    /** Brought about on a preview: see `emails`. */
    preview: boolean('preview').notNull().default(false),
    writtenAt: at('written_at').notNull().defaultNow(),
    attempts: integer('attempts').notNull().default(0),
    /** When it is to go; null once it did, or can't any more. */
    nextAt: at('next_at'),
    expiresAt: at('expires_at').notNull(),
    /** When the service that delivers it took it, what that calls it, and how many it is for: none, with no `sentAt`, where there was nobody to send it to. */
    sentAt: at('sent_at'),
    name: text('name'),
    sentTo: integer('sent_to'),
    /** Whom it goes to, by their accounts, from when it is handed in: they have it whatever becomes of the body. Null for one from before that was kept. */
    whom: text('whom').array(),
    /** When a notice goes that was given a time. The service that delivers it has it from when it is scheduled, so its letters can be mailed until then. */
    goesAt: at('goes_at'),
    /** What that one says: another has to go once something of it is not so any more. */
    said: jsonb('said').$type<NoticeSaid>(),
    /** What was asked of that service, by its key in the store, for as long as it has not answered. */
    asked: text('asked'),
    /** Since when it is not to go any more. That service is still to be told so for as long as there is a `nextAt`. */
    takenBackAt: at('taken_back_at'),
    /** How many of its letters somebody had mailed by then. */
    lettersMailed: integer('letters_mailed').notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.id] }),
    uniqueIndex('meetings_mailings_nth').on(table.tenant, table.meeting, table.what, table.nth),
    index('meetings_mailings_next').on(table.tenant, table.nextAt).where(sql`${table.nextAt} is not null`),
    ofMeeting('meetings_mailings_meeting_fk', table),
  ]
)

/**
 * What is over before its time. A session is a cookie, which nobody can take
 * back, so what ends one is here for as long as it could still be shown. What
 * each kind is, and who says so, is in `revocations.ts`.
 */
export const revocations = pgTable(
  'meetings_revocations',
  {
    tenant: tenant(),
    kind: text('kind').$type<RevocationKind>().notNull(),
    /** Which session, which sign-in, or whose. */
    id: text('id').notNull(),
    /** For what is somebody's: only what is from before then. */
    before: at('before'),
    /** From then on it covers nothing that could still be shown, and goes. */
    until: at('until').notNull(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.kind, table.id] }), index('meetings_revocations_until').on(table.tenant, table.until)]
)

/**
 * What somebody has yet to be sent an email about: what it is about, and none
 * of what it says, which is written as it goes. It is gone once the service
 * that delivers email has it, and after three days: see `emails.ts`.
 */
export const emails = pgTable(
  'meetings_emails',
  {
    tenant: tenant(),
    /** What the service that delivers it knows it by, so that none goes twice. */
    id: uuid('id').notNull().defaultRandom(),
    /** Whose account it is for. */
    sub: text('sub').notNull(),
    about: jsonb('about').$type<About>().notNull(),
    /** Brought about on a preview, which can share this database with the site: only a preview sends it, as what it leads to is there. */
    preview: boolean('preview').notNull().default(false),
    attempts: integer('attempts').notNull().default(0),
    nextAt: at('next_at').notNull(),
    expiresAt: at('expires_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.id] }), index('meetings_emails_next').on(table.tenant, table.nextAt)]
)

/** Requests of other services that were taken, so that the same one is not taken again while its signature is good. See `services.ts`. */
export const replays = pgTable(
  'meetings_replays',
  {
    tenant: tenant(),
    /** The token's `iss` and `jti`. */
    id: text('id').notNull(),
    expiresAt: at('expires_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.id] }), index('meetings_replays_expires_at').on(table.expiresAt)]
)

/** The keys this service signs with, sealed. See `client-keys.ts`. */
export const clientKeys = pgTable(
  'meetings_client_keys',
  {
    tenant: tenant(),
    kid: text('kid').notNull(),
    /** A compact JWE, which `FG_MEETINGS_SECRET` opens. */
    sealed: text('sealed').notNull(),
    /** Which `FG_MEETINGS_SECRET` that is, as `secretId` names them. */
    sealedWith: text('sealed_with').notNull(),
    /** The next one is to be made before its time. */
    due: boolean('due').notNull().default(false),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.tenant, table.kid] }), index('meetings_client_keys_sealed_with').on(table.sealedWith)]
)

/** What `FG_OPERATOR_TOKEN` was used for: each value works once. See `operator.ts`. */
export const operations = pgTable('meetings_operations', {
  /** SHA-256 of it. */
  token: text('token').primaryKey(),
  operation: text('operation').notNull(),
  performedAt: at('performed_at').notNull().defaultNow(),
})

/** Every decision the policy made of somebody, in the shape of OPA's own log. See `policy.ts`. */
export const policyDecisions = pgTable(
  'meetings_policy_decisions',
  {
    tenant: tenant(),
    /** The entry's `decision_id`. */
    id: text('id').notNull(),
    path: text('path').notNull(),
    /** Whose decision it was: `input.user.name`. */
    subject: text('subject'),
    input: jsonb('input'),
    result: jsonb('result'),
    error: text('error'),
    labels: jsonb('labels').$type<Record<string, string>>().notNull(),
    erased: jsonb('erased').$type<string[]>(),
    evaluationNs: bigint('evaluation_ns', { mode: 'number' }).notNull(),
    decidedAt: at('decided_at').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.tenant, table.id] }),
    index('meetings_policy_decisions_subject').on(table.tenant, table.subject, table.decidedAt.desc()),
    // For forgetting what is past its retention, whichever tenant it belongs to.
    index('meetings_policy_decisions_decided_at').on(table.decidedAt),
  ]
)

/** Every revision of the policy this service has decided by. */
export const policyRevisions = revisionTable('meetings_policy_revisions')

/** The organization's policy as procedure last delivered it. */
export const deliveredPolicies = deliveredPolicyTable('meetings_delivered_policies')
