import { SharedImportStore,sharedRedisConfig } from './server-store';
import { randomBytes,createHash } from 'node:crypto';
import type { PokerHandImportV1,HeroDecision } from './game-import-contract';
const data=globalThis as typeof globalThis & {pokerGameImports?:Map<string,{expires:number;hand:PokerHandImportV1}>};
const store=()=>data.pokerGameImports??(data.pokerGameImports=new Map());
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
export const IMPORT_COOKIE='poker_analyzer_import';
/** Refuse missing, malformed, or ambiguous bearer cookies before reaching the store. */
export function importSessionToken(cookie: string | null): string | null {
 if (!cookie || cookie.length > 8192) return null;
 const matches = cookie.split(';').map(part => part.trim()).filter(part => part.startsWith(`${IMPORT_COOKIE}=`));
 if (matches.length !== 1) return null;
 const token = matches[0].slice(IMPORT_COOKIE.length + 1);
 return /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
}
const number=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const card=(v:unknown)=>typeof v==='string'&&/^[2-9TJQKA][cdhs]$/.test(v);
function requireValid(v:unknown):asserts v {if(!v)throw new Error('Invalid Poker Game payload');}
const record = (value: unknown): value is Record<string, unknown> =>
 typeof value === 'object' && value !== null && !Array.isArray(value);
const shape = (value: unknown, fields: string): boolean => {
 const keys = fields.split(' ');
 return record(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
};
const identifier = (value: unknown): value is string =>
 typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value);
const uuid = (value: unknown): value is string =>
 typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const ratio = (value: unknown, max = 1): boolean =>
 value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max);
const actionFields = 'sequence playerId street type amount streetTotal position toCall callAmount raiseTo committedBefore committedAfter streetCommittedBefore stackBefore stackAfter potBefore potAfter aggressionLevelBefore aggressionLevelAfter fullRaise meaning lastAggressorBefore lastAggressorAfter sizingPotFraction';
const meanings = new Set('small-blind big-blind fold check limp overlimp open-raise call-open cold-call 3-bet call-3-bet cold-call-3-bet squeeze 4-bet call-4-bet 5-bet call-5-bet raise call bet short-raise'.split(' '));
/** Validates the trusted server's versioned payload before storing or acknowledging it. */
export function validateGameImport(value:unknown):PokerHandImportV1 {
 requireValid(value&&typeof value==='object');const h=value as PokerHandImportV1;
 requireValid(Object.keys(h).every(k=>['schemaVersion','source','status','handId','tableId','format','amountUnit','blinds','heroId','heroCards','players','participantCount','actions','decisions','board','refunds','pots','finalContributions','deadMoney','result','stackChanges','endedStreet','flopParticipantIds','eligibility','retrospectiveRevealedCards'].includes(k)));
 requireValid(h.schemaVersion===1&&h.source==='poker-game'&&h.status==='complete'&&h.format==='NLHE'&&h.amountUnit==='integer-chips');
 requireValid(uuid(h.handId)&&identifier(h.tableId)&&identifier(h.heroId));
 requireValid(shape(h.blinds,'small big')&&number(h.blinds.small)&&number(h.blinds.big)&&h.blinds.big>0&&h.blinds.small<=h.blinds.big);
 requireValid(Array.isArray(h.players)&&h.players.length>=2&&h.players.length<=9&&h.participantCount===h.players.length);
 requireValid(h.players.every(p=>shape(p,'id seat position startingStack')));
 const ids=new Set(h.players.map(p=>p.id));requireValid(ids.size===h.players.length&&ids.has(h.heroId));
 const positions=['UTG','UTG+1','UTG+2','MP','LJ','HJ','CO','BTN','SB','BB','BTN/SB'];
 for(const p of h.players)requireValid(identifier(p.id)&&number(p.startingStack)&&p.startingStack>0&&number(p.seat)&&p.seat<9&&positions.includes(p.position));
 requireValid(new Set(h.players.map(p=>p.seat)).size===h.players.length);
 requireValid(Array.isArray(h.heroCards)&&h.heroCards.length===2&&h.heroCards.every(card)&&Array.isArray(h.board)&&[3,4,5].includes(h.board.length)&&h.board.every(card)&&new Set([...h.heroCards,...h.board]).size===h.heroCards.length+h.board.length);
 requireValid(shape(h.eligibility,'eligible reason')&&h.eligibility.eligible===true&&h.eligibility.reason==='heads-up-flop'&&Array.isArray(h.flopParticipantIds)&&h.flopParticipantIds.length===2&&new Set(h.flopParticipantIds).size===2&&h.flopParticipantIds.includes(h.heroId)&&h.flopParticipantIds.every(id=>ids.has(id)));
 requireValid(Array.isArray(h.actions)&&h.actions.length>=2&&h.actions.length<=300&&Array.isArray(h.decisions)&&h.decisions.length<=150);
 const streets=['preflop','flop','turn','river'];const kinds=['post-sb','post-bb','fold','check','call','bet','raise','all-in'];
 for(let i=0;i<h.actions.length;i++){const a=h.actions[i]!;requireValid(shape(a,actionFields)&&positions.includes(a.position)&&typeof a.fullRaise==='boolean'&&meanings.has(a.meaning)&&(a.raiseTo===null||number(a.raiseTo))&&[a.lastAggressorBefore,a.lastAggressorAfter].every(id=>id===null||ids.has(id))&&ratio(a.sizingPotFraction,Number.MAX_SAFE_INTEGER));requireValid(a.sequence===i&&ids.has(a.playerId)&&streets.includes(a.street)&&kinds.includes(a.type));for(const n of [a.amount,a.streetTotal,a.stackBefore,a.stackAfter,a.potBefore,a.potAfter,a.committedBefore,a.committedAfter,a.streetCommittedBefore,a.toCall,a.callAmount,a.aggressionLevelBefore,a.aggressionLevelAfter])requireValid(number(n));requireValid(a.stackBefore-a.amount===a.stackAfter&&a.potBefore+a.amount===a.potAfter&&a.committedBefore+a.amount===a.committedAfter&&a.streetCommittedBefore+a.amount===a.streetTotal);if(i>0)requireValid(streets.indexOf(a.street)>=streets.indexOf(h.actions[i-1]!.street));}
 const actual=h.actions.filter(a=>a.playerId===h.heroId&&!a.type.startsWith('post-'));requireValid(actual.length===h.decisions.length);
 for(let i=0;i<h.decisions.length;i++){const d=h.decisions[i]!,a=actual[i]!;requireValid(shape(d,'sequence street heroId heroCards board players priorActions legalActions pot contestablePotAfterCall toCall callAmount effectiveStack deadMoney requiredEquity potOdds spr villainId relativePosition lastAggressor aggressionLevel mathModel'));requireValid(ratio(d.requiredEquity)&&ratio(d.potOdds,Number.MAX_SAFE_INTEGER)&&ratio(d.spr,Number.MAX_SAFE_INTEGER)&&number(d.aggressionLevel)&&[d.villainId,d.lastAggressor].every(id=>id===null||ids.has(id))&&['IP','OOP','multiway'].includes(d.relativePosition)&&['heads-up-call-only','unsupported-multiway'].includes(d.mathModel));requireValid(d.sequence===a.sequence&&d.heroId===h.heroId&&d.street===a.street&&JSON.stringify(d.heroCards)===JSON.stringify(h.heroCards));requireValid(Array.isArray(d.board)&&JSON.stringify(d.board)===JSON.stringify(h.board.slice(0,d.street==='preflop'?0:d.street==='flop'?3:d.street==='turn'?4:5)));requireValid(Array.isArray(d.priorActions)&&d.priorActions.length===d.sequence&&JSON.stringify(d.priorActions)===JSON.stringify(h.actions.slice(0,d.sequence)));requireValid(Array.isArray(d.players)&&d.players.length===h.players.length&&new Set(d.players.map(p=>p?.id)).size===h.players.length&&d.players.every(p=>shape(p,'id seat position stack committed streetCommitted status')&&h.players.some(initial=>initial.id===p.id&&initial.seat===p.seat&&initial.position===p.position)&&number(p.stack)&&number(p.committed)&&number(p.streetCommitted)&&['active','all-in','folded'].includes(p.status)));requireValid(d.players.reduce((s,p)=>s+p.committed,0)===d.pot&&d.pot===a.potBefore&&d.callAmount===a.callAmount&&d.toCall===a.toCall&&number(d.contestablePotAfterCall)&&number(d.deadMoney)&&number(d.effectiveStack));requireValid(shape(d.legalActions,'actions toCall callAmount minimumBetTo minimumRaiseTo maximumTo canRaise')&&Array.isArray(d.legalActions.actions)&&d.legalActions.actions.includes(a.type as 'fold')&&d.legalActions.callAmount===d.callAmount);requireValid(d.requiredEquity===(d.callAmount>0?d.callAmount/d.contestablePotAfterCall:null));}
 requireValid(streets.includes(h.endedStreet));
 requireValid(Array.isArray(h.pots)&&h.pots.length<=h.players.length&&h.pots.every(p=>shape(p,'amount eligiblePlayerIds')&&number(p.amount)&&Array.isArray(p.eligiblePlayerIds)&&p.eligiblePlayerIds.length<=h.players.length&&new Set(p.eligiblePlayerIds).size===p.eligiblePlayerIds.length&&p.eligiblePlayerIds.every(id=>ids.has(id)))&&Array.isArray(h.refunds)&&h.refunds.length<=h.actions.length&&Array.isArray(h.finalContributions)&&h.finalContributions.length===h.players.length&&new Set(h.finalContributions.map(p=>p?.playerId)).size===h.players.length&&h.finalContributions.every(p=>shape(p,'playerId amount')&&ids.has(p.playerId)&&number(p.amount)));
 requireValid(h.pots.reduce((s,p)=>s+p.amount,0)===h.finalContributions.reduce((s,p)=>s+p.amount,0)&&shape(h.result,'reason awards')&&['showdown','folds'].includes(h.result.reason)&&Array.isArray(h.result.awards)&&h.result.awards.length<=h.players.length*h.pots.length&&h.result.awards.every(a=>shape(a,'playerId amount potIndex')&&ids.has(a.playerId)&&number(a.amount)&&number(a.potIndex)&&a.potIndex<h.pots.length));
 requireValid(h.result.awards.reduce((s,a)=>s+a.amount,0)===h.pots.reduce((s,p)=>s+p.amount,0));

 const folded=new Set(h.actions.filter(a=>a.type==='fold').map(a=>a.playerId));
 requireValid(number(h.deadMoney)&&h.deadMoney===h.finalContributions.filter(p=>folded.has(p.playerId)).reduce((s,p)=>s+p.amount,0));
 for(const d of h.decisions){const legal=d.legalActions;requireValid(legal.actions.length===new Set(legal.actions).size&&legal.actions.every(a=>['fold','check','call','bet','raise','all-in'].includes(a))&&legal.toCall===d.toCall&&number(legal.maximumTo)&&number(legal.minimumBetTo)&&(legal.minimumRaiseTo===null||number(legal.minimumRaiseTo))&&typeof legal.canRaise==='boolean');const a=h.actions[d.sequence]!,hero=d.players.find(p=>p.id===h.heroId);requireValid(hero&&hero.stack===a.stackBefore&&hero.committed===a.committedBefore&&hero.streetCommitted===a.streetCommittedBefore);for(const p of d.players)requireValid(Object.keys(p).every(k=>['id','seat','position','stack','committed','streetCommitted','status'].includes(k)));}
 for(const r of h.refunds)requireValid(shape(r,'playerId amount street')&&ids.has(r.playerId)&&number(r.amount)&&r.amount>0&&streets.includes(r.street));
 for(let i=0;i<h.pots.length;i++){const pot=h.pots[i]!;requireValid(h.result.awards.filter(a=>a.potIndex===i).reduce((s,a)=>s+a.amount,0)===pot.amount&&h.result.awards.filter(a=>a.potIndex===i).every(a=>pot.eligiblePlayerIds.includes(a.playerId)));}
 requireValid(Array.isArray(h.stackChanges)&&h.stackChanges.length===h.players.length&&new Set(h.stackChanges.map(p=>p?.playerId)).size===h.players.length);
 for(const p of h.stackChanges){requireValid(shape(p,'playerId startingStack finalStack delta'));const initial=h.players.find(x=>x.id===p.playerId),contribution=h.finalContributions.find(x=>x.playerId===p.playerId),award=h.result.awards.filter(a=>a.playerId===p.playerId).reduce((s,a)=>s+a.amount,0);requireValid(initial&&contribution&&number(p.finalStack)&&p.startingStack===initial.startingStack&&p.finalStack===initial.startingStack-contribution.amount+award&&Number.isSafeInteger(p.delta)&&p.delta===p.finalStack-p.startingStack);}
 requireValid(h.retrospectiveRevealedCards&&typeof h.retrospectiveRevealedCards==='object'&&!Array.isArray(h.retrospectiveRevealedCards));
 const seen=new Set([...h.heroCards,...h.board]);
 for(const [id,cards] of Object.entries(h.retrospectiveRevealedCards)){requireValid(h.result.reason==='showdown'&&ids.has(id)&&!folded.has(id)&&Array.isArray(cards)&&cards.length===2&&cards.every(card));if(id===h.heroId){requireValid(JSON.stringify(cards)===JSON.stringify(h.heroCards));continue;}for(const c of cards){requireValid(!seen.has(c));seen.add(c);}}
 return structuredClone(h);
}
export function saveGameImport(hand:PokerHandImportV1,now=Date.now()):string {if(process.env.NODE_ENV==='production')throw new Error('Shared import Redis is required');for(const[k,v]of store())if(v.expires<=now)store().delete(k);if(store().size>=200)throw new Error('Import capacity reached');const token=randomBytes(32).toString('base64url');store().set(hash(token),{expires:now+30*60000,hand:validateGameImport(hand)});return token;}
export function readGameImport(cookie:string|null,now=Date.now()):PokerHandImportV1|null {if(process.env.NODE_ENV==='production')throw new Error('Shared import Redis is required');const token=importSessionToken(cookie);if(!token)return null;const value=store().get(hash(token));if(!value||value.expires<=now)return null;return structuredClone(value.hand);}
export function decisionKnowledge(hand:PokerHandImportV1,sequence:number):HeroDecision {const d=hand.decisions.find(d=>d.sequence===sequence);if(!d)throw new Error('No such Hero decision');return structuredClone(d);}

/** Production handlers use the shared store; synchronous helpers remain local test/dev compatibility. */
function sharedStore(){const config=sharedRedisConfig();if(config)return new SharedImportStore(config);if(process.env.NODE_ENV==='production')throw new Error('Shared import Redis is required');return null;}
export async function saveSharedGameImport(hand:PokerHandImportV1):Promise<string>{const shared=sharedStore();return shared?shared.saveContext(validateGameImport(hand)):saveGameImport(hand);}
export async function readSharedGameImport(cookie:string|null):Promise<PokerHandImportV1|null>{
 const shared=sharedStore();if(!shared)return readGameImport(cookie);
 const token=cookie?.split(';').map(s=>s.trim()).find(s=>s.startsWith(`${IMPORT_COOKIE}=`))?.slice(IMPORT_COOKIE.length+1);
 if(!token||! /^[A-Za-z0-9_-]{43}$/.test(token))return null;
 const value=await shared.readContext(token);return value?validateGameImport(value):null;
}
