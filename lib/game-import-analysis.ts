import { AnalysisInputError,toCard,validateAIAnalysisContext } from './ai-analysis';
import { createAnalysisRange,type AIAnalysisContext } from './ai-context';
import { readGameImport,readSharedGameImport,decisionKnowledge } from './game-import-store';
import { chipsToBB,type HeroDecision,type PokerHandImportV1 } from './game-import-contract';
import { getRangeSummary,RANGE_HANDS } from './range';
import { importedMathInput } from './game-import-analysis-client';
export { importedMathInput,proposeImportRange } from './game-import-analysis-client';
/** Called only inside the normal analyze handler, after access/origin/body controls and before quota. */
export function resolveImportedAnalysis(body:unknown,request:Request,providedHand?:PokerHandImportV1|null):AIAnalysisContext {
 const b=body as Record<string,unknown>;if(!b||Object.keys(b).sort().join(',')!=='importedHand,language,range,sequence,villainId'||typeof b.importedHand!=='string'||!Number.isSafeInteger(b.sequence)||!Array.isArray(b.range)||b.range.length===0||b.range.length>169||typeof b.villainId!=='string'||!['en','pl'].includes(String(b.language)))throw new AnalysisInputError('Invalid imported analysis request.');
 const hand=providedHand===undefined?readGameImport(request.headers.get('cookie')):providedHand;if(!hand||hand.handId!==b.importedHand)throw new AnalysisInputError('Imported hand session expired. Import again.');
 const d=decisionKnowledge(hand,Number(b.sequence));const hero=d.players.find(p=>p.id===d.heroId)!,villain=d.players.find(p=>p.id===b.villainId&&p.id!==d.heroId&&p.status!=='folded');if(!villain)throw new AnalysisInputError('Choose a live opponent at this decision.');
 const labels=b.range;if(labels.some(k=>typeof k!=='string'||!RANGE_HANDS.some(h=>h.key===k))||new Set(labels).size!==labels.length)throw new AnalysisInputError('Invalid editable range.');
 const keys=labels as string[];const blockers=[...d.heroCards,...d.board].map(toCard),summary=getRangeSummary(keys,blockers);if(!summary.selectedCombos)throw new AnalysisInputError('Range has no unblocked combinations.');
 const bb=(n:number)=>chipsToBB(n,hand.blinds.big),input=importedMathInput(hand,d);const pot=input.potBb,call=input.callBb,eff=bb(Math.min(hero.stack,villain.stack)),final=pot+call;
 const startHero=hand.players.find(p=>p.id===hero.id)!,startVillain=hand.players.find(p=>p.id===villain.id)!;
 const streetFirst=d.priorActions.find(a=>a.street===d.street&&!a.type.startsWith('post-'));const streetPot=bb(streetFirst?.potBefore??d.pot),streetEff=bb(Math.min(hero.stack+hero.streetCommitted,villain.stack+villain.streetCommitted));
 const base=validateAIAnalysisContext({language:b.language,blinds:{smallBlindBb:bb(hand.blinds.small),bigBlindBb:1},hero:{cards:d.heroCards,position:hero.position,range:{mode:'auto'}},villain:{cards:[],position:villain.position,profile:'unknown',stats:{vpip:null,pfr:null,threeBet:null,aggressionFactor:null},range:createAnalysisRange('custom',keys,summary.selectedCombos,summary.percentage)},board:d.board,actionHistory:[],pot:{currentPotBb:pot,villainBetBb:0,callAmountBb:call,finalPotBb:final},stackState:{hero:{startingStackBb:bb(startHero.startingStack),remainingStackBb:bb(hero.stack),isAllIn:hero.stack===0},villain:{startingStackBb:bb(startVillain.startingStack),remainingStackBb:bb(villain.stack),isAllIn:villain.stack===0},startingEffectiveStackBb:bb(Math.min(startHero.startingStack,startVillain.startingStack)),currentEffectiveStackBb:eff,spr:pot>0?eff/pot:null,streetStartPotBb:streetPot,streetStartEffectiveStackBb:streetEff,streetStartSpr:streetPot>0?streetEff/streetPot:null,facingAllIn:villain.stack===0,canFullCall:d.callAmount===d.toCall},mathematicalContext:{equity:{status:'unknown',reason:'missing-cards'},requiredEquity:final>0?call/final:0,callEV:{status:'unknown',reason:'equity-unknown'}}});
 // A server-owned extension: manual clients cannot inject it through validateAIAnalysisContext.
 return {...base,importedDecision:{schemaVersion:1,participantCount:hand.participantCount,participants:hand.players,blinds:hand.blinds,decision:d,selectedVillainId:villain.id,rangeAssumption:'User-confirmed editable range; no solver or measured frequencies.'}};
}

export async function resolveImportedAnalysisRequest(body:unknown,request:Request):Promise<AIAnalysisContext>{return resolveImportedAnalysis(body,request,await readSharedGameImport(request.headers.get('cookie')));}
