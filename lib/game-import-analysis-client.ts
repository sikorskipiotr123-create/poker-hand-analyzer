import { toCard } from './ai-analysis';
import { chipsToBB,type HeroDecision,type PokerHandImportV1 } from './game-import-contract';
import { RANGE_HANDS } from './range';
export function proposeImportRange(d:HeroDecision,villainId:string){
 const line=d.priorActions.filter(a=>a.playerId===villainId&&a.street==='preflop');const high=line.some(a=>a.meaning==='4-bet'||a.meaning==='5-bet'||a.meaning==='call-4-bet'||a.meaning==='call-5-bet');
 const reraised=line.some(a=>['3-bet','squeeze','call-3-bet','cold-call-3-bet'].includes(a.meaning));
 const labels=high?['JJ','QQ','KK','AA','AKs','AKo']:reraised?['99','TT','JJ','QQ','KK','AA','AQs','AKs','AKo','KQs','A5s']:['22','33','44','55','66','77','88','99','TT','JJ','QQ','KK','AA','ATs','AJs','AQs','AKs','KQs','AQo','AKo'];
 return {keys:RANGE_HANDS.filter(h=>labels.includes(h.label)).map(h=>h.key),reason:high?'4-bet / call 4-bet / 5-bet observed':reraised?'3-bet / squeeze / call 3-bet observed':'No 3-bet continuation observed',disclaimer:'Editable heuristic assumption, not GTO or a measured opponent range. Confirm or replace it before analysis.'};
}
export function importedMathInput(hand:PokerHandImportV1,d:HeroDecision){const bb=(n:number)=>chipsToBB(n,hand.blinds.big);return {hero:d.heroCards.map(toCard),board:d.board.map(toCard),potBb:bb(Math.max(0,d.contestablePotAfterCall-d.callAmount)),callBb:bb(d.callAmount),supported:d.mathModel==='heads-up-call-only',warning:'Equity and call EV are conditional on the selected range. No future betting tree, fold equity or GTO solution.'};}

/** A multiway decision has no single scalar effective stack; show only an identified pair. */
export function selectedImportPair(d:HeroDecision,villainId:string){
 const hero=d.players.find(p=>p.id===d.heroId),villain=d.players.find(p=>p.id===villainId&&p.id!==d.heroId&&p.status!=='folded');
 if(!hero||!villain)return null;
 const effectiveStack=Math.min(hero.stack,villain.stack);return {effectiveStack,spr:d.pot>0?effectiveStack/d.pot:null,position:villain.position};
}
