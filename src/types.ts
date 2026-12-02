import type { Key } from './i18n';

export type Phase = 'lobby' | 'writing' | 'review' | 'grouping' | 'voting' | 'summary';

export const PHASES: { id: Phase; label: Key }[] = [
  { id: 'lobby', label: 'phase.lobby' },
  { id: 'writing', label: 'phase.writing' },
  { id: 'review', label: 'phase.review' },
  { id: 'grouping', label: 'phase.grouping' },
  { id: 'voting', label: 'phase.voting' },
  { id: 'summary', label: 'phase.summary' },
];

export const NOTE_COLORS = ['yellow', 'pink', 'blue', 'green', 'orange', 'purple'] as const;
export type NoteColor = (typeof NOTE_COLORS)[number];

export interface Column {
  id: string;
  title: string;
  hint: string;
  color: NoteColor;
}

export interface Card {
  id: string;
  columnId: string;
  authorId: string;
  text: string;
  /** True when the viewer is not allowed to see the text yet. */
  hidden: boolean;
  createdAt: number;
}

export type Via = 'p2p' | 'relay';

export interface Avatar {
  face: string;
  hue: number;
}

export interface Member {
  id: string;
  name: string;
  online: boolean;
  joinedAt: number;
  via?: Via;
  avatar?: Avatar;
}

export interface Group {
  id: string;
  title: string;
  columnId: string;
  cardIds: string[];
}

export interface TimerState {
  started: boolean;
  running: boolean;
  /** Host clock timestamp, valid while running. */
  endsAt: number;
  /** Valid while paused. */
  remainingMs: number;
  totalMs: number;
}

export interface Settings {
  minutes: number;
  votesPerPerson: number;
}

export interface RoomState {
  v: 1;
  code: string;
  hostId: string;
  phase: Phase;
  settings: Settings;
  columns: Column[];
  members: Record<string, Member>;
  cards: Card[];
  timer: TimerState;
  /** Default order for "next"; the host may reveal cards in any order. */
  reviewOrder: string[];
  /** Cards shown to everyone in review, in the order they were revealed. */
  revealed: string[];
  /** The card in the spotlight, '' before the first reveal. */
  reviewCurrent: string;
  groups: Group[];
  /** memberId -> groupIds (duplicates = stacked votes). Only the viewer's own entry before the summary. */
  votes: Record<string, string[]>;
  votesUsed: Record<string, number>;
  /** Host clock when the snapshot was produced. */
  now: number;
  seq: number;
}

export type Action =
  | { type: 'addCard'; columnId: string; text: string }
  | { type: 'editCard'; id: string; text: string }
  | { type: 'deleteCard'; id: string }
  | { type: 'vote'; groupId: string }
  | { type: 'unvote'; groupId: string }
  | { type: 'rename'; name: string }
  | { type: 'avatar'; avatar: Avatar }
  | { type: 'setColumns'; columns: Column[] }
  | { type: 'setSettings'; settings: Partial<Settings> }
  | { type: 'goPhase'; phase: Phase }
  | { type: 'addTime'; ms: number }
  | { type: 'pauseTimer' }
  | { type: 'resumeTimer' }
  | { type: 'reviewShow'; id: string }
  | { type: 'setGroups'; groups: Group[] }
  | { type: 'resetGroups' }
  | { type: 'resetVotes' }
  | { type: 'kick'; id: string };

/** A participant's own hidden cards and votes, sent apart from the view everyone shares. */
export interface Mine {
  cards: Card[];
  votes: string[];
}

export type Msg =
  /** `back`: the guest was removed and chose to come back. */
  | { t: 'hello'; id: string; name: string; avatar?: Avatar; back?: boolean }
  | { t: 'action'; a: Action }
  /** Keeps a P2P guest marked online; the relay has its own pings. `q`/`p`: the guest's shared and own `seq`. */
  | { t: 'ping'; q?: number; p?: number }
  /** Piece `i` of `n` of a JSON message too big for one PeerJS message. */
  | { t: 'part'; id: string; i: number; n: number; d: string }
  | { t: 'kicked' }
  /** The full view for one participant. */
  | { t: 'state'; s: RoomState }
  /** Published once to every relay guest. */
  | { t: 'shared'; s: RoomState }
  | { t: 'mine'; seq: number; mine: Mine };

export interface Ctx {
  s: RoomState;
  me: string;
  isHost: boolean;
  send: (a: Action) => void;
  /** hostClock - localClock */
  offset: number;
}
