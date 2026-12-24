// Canonical Poker Game v1 contract; generated from packages/shared.
/** Chips are integer units; never floating-point currency. Shared contracts contain no deck. */
export type PlayerId = string;
export type TableId = string;
export type HandId = string;
export type SeatIndex = number;
export type Rank = '2'|'3'|'4'|'5'|'6'|'7'|'8'|'9'|'T'|'J'|'Q'|'K'|'A';
export type Suit = 'c'|'d'|'h'|'s';
export type Card = `${Rank}${Suit}`;
export type Position = 'BTN'|'SB'|'BB'|'BTN/SB'|'UTG'|'UTG+1'|'UTG+2'|'LJ'|'HJ'|'CO';
export type Street = 'preflop'|'flop'|'turn'|'river';
export interface Player { id: PlayerId; nickname: string }
export interface Seat { index: SeatIndex; player: Player | null; stack: number; sittingOut: boolean }
export interface TableConfig { smallBlind: number; bigBlind: number; maxSeats: number }
export interface Table { id: TableId; config: TableConfig; seats: Seat[]; dealerSeat: SeatIndex | null; handNumber: number; activeHandId: HandId | null }
/** BET/RAISE `to` is the total street commitment (raise-to), never the delta. */
export type ActionIntent = { handId: HandId; expectedRevision: number } & (
  { type: 'fold'|'check'|'call'|'all-in' } | { type: 'bet'|'raise'; to: number }
);
/** Amount is the actual chip delta; streetTotal is total committed on this street. */
export interface Action { sequence: number; playerId: PlayerId; street: Street; type: 'post-sb'|'post-bb'|'fold'|'check'|'call'|'bet'|'raise'|'all-in'; amount: number; streetTotal: number }
export interface Pot { amount: number; eligiblePlayerIds: PlayerId[] }
export interface HandPlayer { playerId: PlayerId; nickname: string; seat: SeatIndex; position: Position; startingStack: number; stack: number; committed: number; streetCommitted: number; status: 'active'|'folded'|'all-in' }
export interface Award { playerId: PlayerId; amount: number; potIndex: number }
export type HandPhase = 'WAITING'|'PREFLOP'|'FLOP'|'TURN'|'RIVER'|'SHOWDOWN'|'COMPLETED';
export interface Refund { playerId: PlayerId; amount: number; street: Street }
export interface LegalActions {
  actions: ActionIntent['type'][]; toCall: number; callAmount: number;
  minimumBetTo: number; minimumRaiseTo: number | null; maximumTo: number; canRaise: boolean;
}
export interface HandResult { awards: Award[]; reason: 'folds'|'showdown' }
/** Internal server state extends this contract with private cards and the remaining deck. */
export interface Hand {
  id: HandId; tableId: TableId; number: number; revision: number;
  status: 'in-progress'|'complete'; street: Street; phase: HandPhase; dealerSeat: SeatIndex;
  smallBlindSeat: SeatIndex; bigBlindSeat: SeatIndex;
  blinds: { small: number; big: number }; players: HandPlayer[];
  board: Card[]; actions: Action[]; pots: Pot[];
  currentBet: number; minimumRaiseIncrement: number; actingPlayerId: PlayerId | null;
  /** Frozen exactly at flop entry, including all-in players and excluding preflop folds. */
  flopParticipantIds: PlayerId[] | null; eligibleForAnalysis: boolean; result: HandResult | null;
  /** Unpaid chips only: zero after settlement. pots/committed then remain historical. */
  potTotal: number; refunds: Refund[]; transitions: HandPhase[];
}
export interface PlayerHandView extends Hand { heroCards: Card[]; revealedCards: Record<PlayerId, Card[]> }
export interface GameState { table: Table; hand: PlayerHandView | null }
/** Recipient-specific completed-hand export. Never serialize internal state. */
export interface HandHistory {
  schemaVersion: 1; status: 'complete'; handId: HandId; tableId: TableId; heroId: PlayerId;
  heroCards: [Card, Card]; board: Card[];
  players: { id: PlayerId; position: Position; startingStackBB: number; revealedCards?: [Card, Card] }[];
  /** Pairwise effective stacks at hand start; avoids ambiguous multiway scalar. */
  effectiveStacksBB: { playerId: PlayerId; opponentId: PlayerId; amount: number }[];
  blinds: { small: number; big: number };
  actions: Record<Street, { playerId: PlayerId; type: Action['type']; amountBB: number; streetTotalBB: number; sequence: number }[]>;
  potBB: number; result: { reason: HandResult['reason']; awards: { playerId: PlayerId; amountBB: number; potIndex: number }[] };
  flopParticipantIds: PlayerId[];
  importEligibility: { eligible: boolean; reason: 'heads-up-flop'|'not-heads-up-flop'|'hero-not-on-flop' };
  /** Preserve 9-max positions; future Analyzer adapter must reject unsupported mappings explicitly. */
  analyzerCompatibility: 'unchecked';
  eligibleForAnalysis: boolean;
  participants: HandPlayer[]; stackChanges: { playerId: PlayerId; startingStack: number; finalStack: number; delta: number }[];
  rawResult?: HandResult; rawActions: Action[]; refunds: Refund[]; pots: Pot[]; transitions: HandPhase[];
}

/** v1 amounts are integer chips. No session credentials, deck, or unknown hole cards. */
export interface ImportPlayer { id:string; seat:number; position:Position; startingStack:number }
export interface ImportLedgerPlayer { id:string; seat:number; position:Position; stack:number; committed:number; streetCommitted:number; status:HandPlayer['status'] }
export type PreflopMeaning='small-blind'|'big-blind'|'fold'|'check'|'limp'|'overlimp'|'open-raise'|'call-open'|'cold-call'|'3-bet'|'call-3-bet'|'cold-call-3-bet'|'squeeze'|'4-bet'|'call-4-bet'|'5-bet'|'call-5-bet'|'raise'|'call'|'bet'|'short-raise';
export interface ImportAction extends Action {
  position:Position; toCall:number; callAmount:number; raiseTo:number|null;
  committedBefore:number; committedAfter:number; streetCommittedBefore:number;
  stackBefore:number; stackAfter:number; potBefore:number; potAfter:number;
  aggressionLevelBefore:number; aggressionLevelAfter:number; fullRaise:boolean;
  meaning:PreflopMeaning; lastAggressorBefore:string|null; lastAggressorAfter:string|null;
  sizingPotFraction:number|null;
}
/** Decision knowledge boundary. Deliberately no final result, future board/actions or revealed opponent cards. */
export interface HeroDecision {
  sequence:number; street:Street; heroId:string; heroCards:[Card,Card]; board:Card[];
  players:ImportLedgerPlayer[]; priorActions:ImportAction[]; legalActions:LegalActions;
  pot:number; contestablePotAfterCall:number; toCall:number; callAmount:number; effectiveStack:number; deadMoney:number;
  requiredEquity:number|null; potOdds:number|null; spr:number|null;
  villainId:string|null; relativePosition:'IP'|'OOP'|'multiway'; lastAggressor:string|null;
  aggressionLevel:number; mathModel:'heads-up-call-only'|'unsupported-multiway';
}
export interface PokerHandImportV1 {
  schemaVersion:1; source:'poker-game'; status:'complete'; handId:string; tableId:string;
  format:'NLHE'; amountUnit:'integer-chips'; blinds:{small:number;big:number};
  heroId:string; heroCards:[Card,Card]; players:ImportPlayer[]; participantCount:number;
  actions:ImportAction[]; decisions:HeroDecision[];
  board:Card[]; refunds:HandHistory['refunds']; pots:Pot[];
  finalContributions:{playerId:string;amount:number}[]; deadMoney:number;
  result:HandResult; stackChanges:HandHistory['stackChanges']; endedStreet:Street;
  flopParticipantIds:[string,string]; eligibility:{eligible:true;reason:'heads-up-flop'};
  /** Retrospective only. Must never be supplied to ordinary decision analysis. */
  retrospectiveRevealedCards:Record<string,[Card,Card]>;
}
/** All chip→BB conversion is centralized here; canonical data remains lossless. */
export function chipsToBB(chips:number,bigBlind:number):number {
  if(!Number.isSafeInteger(chips)||!Number.isSafeInteger(bigBlind)||bigBlind<=0)throw new Error('Invalid chip units');
  return chips/bigBlind;
}
export function importPosition(value:string):Position|'MP' {
  const allowed=['UTG','UTG+1','UTG+2','MP','LJ','HJ','CO','BTN','SB','BB','BTN/SB'];
  if(!allowed.includes(value))throw new Error('Unsupported poker position');return value as Position|'MP';
}
