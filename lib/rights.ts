import { isAmong, isCommitteeCalled, type Seats } from './bodies.ts'
import { isToCome, type Booker, type ItemState, type MeetingState, type Outcome } from './kinds.ts'

/**
 * Who may do what with a meeting. Whoever chairs a body or keeps its minutes
 * keeps its meetings; so does whoever runs or writes down this one. What the
 * organization's documents say of it was asked by then: nothing is asked here,
 * and a page shows what somebody may do by the same words that a change to it
 * is let through by.
 */

/** Somebody, as they are here now. */
export interface Who {
  sub: string
  seats: Seats
}

/** As much of a meeting as it takes to know. */
export interface Its {
  body: string
  state: MeetingState
  startsAt: Date
  endsAt?: Date
  chair: string | null
  secretary: string | null
  agendaClosesAt: Date | null
  /** When its notice goes, while that waits. */
  noticeGoesAt?: Date | null
  bookers?: readonly Booker[]
}
export interface ItsItem {
  askedBy: string
  mover: string | null
  state: ItemState
  /** The committee that an earlier meeting sent it to. */
  fromCommittee?: string | null
  /** What another body asks of this one. */
  asks?: unknown
  /** The year brought it, and nobody asked for it: `whom` it has write it. */
  year?: { said?: unknown; whom?: readonly string[] } | null
}

/** Whether it is on an agenda by the documents alone. Whoever scheduled the meeting asked for it no more than anybody. */
export const isByYear = ({ year }: Pick<ItsItem, 'year'>): boolean => year?.said !== undefined
/** Whether somebody asked for it, or has to do it: whoever moves it, or whoever the year has bring it. */
const isTheirsToWrite = (sub: string, item: Pick<ItsItem, 'askedBy' | 'mover' | 'year'>): boolean => item.mover === sub || (item.askedBy === sub && !isByYear(item)) || item.year?.whom?.includes(sub) === true

export type Action =
  /** Have the page of it, its agenda and what is read beforehand. */
  | 'see'
  /** Say that they come, or can't. */
  | 'answer'
  /** Have something put on the agenda. */
  | 'ask'
  /** Change something they asked for, or what is read beside it. */
  | 'change-item'
  /** Put something beside it to be read, and take away what they put there. */
  | 'add-files'
  /** Write what the committee found out that it was sent to. */
  | 'report'
  /** Fill in a blank of a motion that was left open. */
  | 'fill'
  | 'take-back'
  /** Put the agenda in order, and take on or set aside what was asked for. */
  | 'order'
  /** When and where it is, what it is called, and who runs it. */
  | 'change'
  | 'send-notice'
  | 'cancel'
  /** Ask for its place, and write down what they said; and once it is called off, that they were told. */
  | 'book'
  /** While it is held: be there, raise a hand, and write a motion. */
  | 'join'
  /** Nominate somebody in an election, or stand in it, from when it is on the agenda. Whether they have a vote is for the list to say. */
  | 'nominate'
  /** Say whether they take what they were elected to, at the meeting or later. */
  | 'take-office'
  /** Say where it is, call the roll, and write down what is moved and decided. */
  | 'keep'
  /** Go on with one that was just adjourned. */
  | 'reopen'
  /** Write its minutes, once it is over, and put right what was written down at it. */
  | 'write-minutes'
  /** Say that something in them is not what was decided, for the next meeting to put right. */
  | 'suggest'

export interface Asked {
  item?: ItsItem
  now?: Date
  /** What `mayOrder` answered: null where the documents don't say, and undefined where they could not be read. */
  mayOrder?: boolean | null
  /** The same of `mayBook`. */
  mayBook?: boolean | null
  /** They are on its list, whatever body they are on by now. */
  isExpected?: boolean
}

/** Whether they schedule the meetings of a body. */
export const keepsBody = ({ seats }: Who, body: string): boolean => isAmong(seats.chairs, body) || isAmong(seats.keepsMinutes, body)
/** Whether they schedule those of any. */
export const plansMeetings = (who: Who): boolean => who.seats.bodies.some((body) => keepsBody(who, body))
/** Whether the year ahead is for them: whoever plans the meetings of a body, and any officer. */
export const seesYear = (who: Who): boolean => who.seats.officer || plansMeetings(who)
/** Whether they run or write down this one. */
export const runs = ({ sub }: Who, { chair, secretary }: Its): boolean => sub === chair || sub === secretary
export const keeps = (who: Who, meeting: Its): boolean => runs(who, meeting) || keepsBody(who, meeting.body)

/** Whose job it is to book its place, by their accounts: whoever the documents say, or the vice president; and where there is none, whoever keeps its minutes. */
export const bookersOf = ({ bookers, secretary, chair, scheduledBy }: Pick<Its, 'secretary' | 'chair'> & { bookers: readonly Booker[]; scheduledBy: string }): string[] => (bookers.length > 0 ? bookers.map(({ account }) => account) : [secretary ?? chair ?? scheduledBy])

/** Whether it is theirs, as whoever asked for it or whose it is, or for them to look after, as whoever keeps the meeting. */
export const hasToDoWith = (who: Who, meeting: Its, item: Pick<ItsItem, 'askedBy' | 'mover' | 'year'>): boolean => isTheirsToWrite(who.sub, item) || keeps(who, meeting)

/** Whether they head the committee that something was sent to, which says what it found out. */
export const reportsOn = ({ seats }: Who, { fromCommittee }: Pick<ItsItem, 'fromCommittee'>): boolean => Boolean(fromCommittee) && seats.chairs.some((ref) => isCommitteeCalled(ref, fromCommittee!))

/** Whether the templates of motions are for them to keep: whoever chairs a body or keeps its minutes, and any officer. */
export const keepsTemplates = ({ seats }: Who): boolean => seats.officer || seats.chairs.length > 0 || seats.keepsMinutes.length > 0

/** Whether somebody who may see a meeting may read this item of it. One that was set aside, or taken back, is only for whoever has to do with it. */
export const seesItem = (who: Who, meeting: Its, item: ItsItem): boolean => item.state === 'on' || item.state === 'asked' || item.state === 'waits' || hasToDoWith(who, meeting, item)

/** Whether something that is asked for goes on the agenda by itself: until the day the documents say, or else until the notice is written, which it is once it has a time to go at. After that it is for the meeting to say. */
export const isAgendaOpen = ({ state, agendaClosesAt, noticeGoesAt = null }: Pick<Its, 'state' | 'agendaClosesAt' | 'noticeGoesAt'>, now: Date): boolean => (agendaClosesAt ? isToCome(state) && now < agendaClosesAt : state === 'planned' && noticeGoesAt === null)

const HOUR_MS = 60 * 60 * 1000
/** Whether the page of it that people vote on is open: from an hour before it begins. */
export const isOpened = ({ state, startsAt }: Pick<Its, 'state' | 'startsAt'>, now = new Date()): boolean => state === 'gathering' || state === 'inSession' || (isToCome(state) && now.getTime() >= startsAt.getTime() - HOUR_MS)

export const may = (action: Action, who: Who, meeting: Its, { item, now = new Date(), mayOrder, mayBook, isExpected = false }: Asked = {}): boolean => {
  const { seats, sub } = who
  const isKept = keeps(who, meeting)
  const isOn = isExpected || isAmong(seats.bodies, meeting.body)
  const isPlanned = isToCome(meeting.state)
  // What another body sent here is theirs, and is answered: nobody here changes what it says.
  const isSent = Boolean(item?.asks)
  const isTheirs = item !== undefined && !isSent && item.state !== 'withdrawn' && isTheirsToWrite(sub, item)
  switch (action) {
    case 'see':
      return isKept || isOn || seats.officer
    case 'answer':
      // Once its time went by and nobody opened it, there is nothing to come to.
      return isOn && isPlanned && !(meeting.endsAt && meeting.endsAt <= now)
    case 'ask':
      return (isKept || isOn) && isPlanned
    case 'change-item':
      // Everybody was told of it in these words by then.
      return isPlanned && !isSent && (isKept || (isTheirs && (isAgendaOpen(meeting, now) || item.state === 'asked' || item.state === 'waits')))
    case 'add-files':
      return may('change-item', who, meeting, { item, now }) || (isPlanned && isSent && isKept) || (isPlanned && item !== undefined && item.state !== 'withdrawn' && reportsOn(who, item))
    case 'report':
      return isPlanned && item !== undefined && !isSent && item.state !== 'withdrawn' && Boolean(item.fromCommittee) && (isKept || reportsOn(who, item))
    case 'fill':
      // Everybody was told that it is open, so it is no other motion for that.
      return isPlanned && item !== undefined && !isSent && item.state !== 'withdrawn' && (isKept || isTheirs || reportsOn(who, item))
    case 'take-back':
      return isPlanned && isTheirs && !isByYear(item!)
    case 'order':
      return isPlanned && (mayOrder === undefined ? runs(who, meeting) : (mayOrder ?? isKept))
    case 'change':
    case 'cancel':
      return isPlanned && isKept
    case 'send-notice':
      return isPlanned && isKept && meeting.startsAt > now
    case 'join':
      return (isOn || isKept) && isOpened(meeting, now)
    case 'nominate':
      return (isOn || isKept) && (isPlanned || isOpened(meeting, now))
    case 'take-office':
      return (isOn || isKept) && (meeting.state === 'adjourned' || isOpened(meeting, now))
    case 'keep':
      return isKept && isOpened(meeting, now)
    case 'reopen':
    case 'write-minutes':
      return isKept && meeting.state === 'adjourned'
    case 'suggest':
      return (isOn || isKept) && meeting.state === 'adjourned'
    case 'book':
      return (isPlanned || meeting.state === 'cancelled') && (mayBook === undefined ? runs(who, meeting) : (mayBook ?? (isKept || seats.officer || meeting.bookers?.some(({ account }) => account === sub) === true)))
  }
}
