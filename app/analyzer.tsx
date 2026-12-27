'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { boardTexture, Card, cardKey, compare, deck, evaluate, parseCard, rankLabel, suitLabel, Suit } from '../lib/poker';
import { calculateCallAnalysis, EV_BREAK_EVEN_TOLERANCE } from '../lib/calculations';
import { calculateMatchupEquity, getLegacyRangePreset, getRangePreset, type EquitySide } from '../lib/range';
import { RangeMatrixPanel } from './range-matrix';
import { CardSlot, PlayingCard } from './card-slot';
import { AIModePanel } from './ai-mode';
import { useLanguage } from './providers';

const riverExample = {
 cards: {h1:'14s',h2:'13d',v1:'12c',v2:'12h',b0:'13s',b1:'7d',b2:'2c',b3:'9h',b4:'3s'},
 pot: '120', bet: '60', call: '60',
};
const turnExample = {
 cards: {h1:'14s',h2:'14d',v1:'13c',v2:'13h',b0:'12c',b1:'8d',b2:'5s',b3:'2h'},
};

type Example = {cards: Record<string, string>; pot?: string; bet?: string; call?: string};

function PanelHeading({eyebrow,title,aside}:{eyebrow:string;title:string;aside?:React.ReactNode}){return <div className="panel-heading"><div><div className="eyebrow">{eyebrow}</div><h2>{title}</h2></div>{aside}</div>}
function NumberInput({label,value,onChange}:{label:string;value:string;onChange:(v:string)=>void}){return <label className="number-field"><span>{label}</span><div className="number-control"><span className="unit">bb</span><input aria-label={label} type="number" min="0" value={value} onChange={e=>onChange(e.target.value)}/></div></label>}
function Metric({label,value,detail,featured=false,positive}:{label:string;value:string;detail?:string;featured?:boolean;positive?:boolean}){return <div className={`metric ${featured?'metric-featured':''}`}><span className="metric-label">{label}</span><strong className={positive===undefined?'':positive?'positive':'negative'}>{value}</strong>{detail&&<span className="metric-detail">{detail}</span>}</div>}


export default function Home(){
 const {language,setLanguage,t,number}=useLanguage();
 const resultPanel = useRef<HTMLElement>(null);
 const [cards,setCards]=useState<Record<string,string>>({});const [active,setActive]=useState<string|null>(null);const [pot,setPot]=useState('');const [bet,setBet]=useState('');const [call,setCall]=useState('');const [selectedRange,setSelectedRange]=useState<string[]>(()=>getRangePreset('standard'));const [heroRange,setHeroRange]=useState<string[]>(()=>getRangePreset('standard'));const [heroMode,setHeroMode]=useState<'hand'|'range'>('hand');const [villainMode,setVillainMode]=useState<'hand'|'range'>('hand');const [busy,setBusy]=useState(false);const [equity,setEquity]=useState<{equity:number;heroWinPercent:number;villainWinPercent:number;tiePercent:number;wins:number;ties:number;losses:number;samples:number;method?:'exact'|'monte-carlo';durationMs:number}|null>(null);const [simulationCount,setSimulationCount]=useState(8000);const [equityLoading,setEquityLoading]=useState(false);const [equityProgress,setEquityProgress]=useState(0);const [equityError,setEquityError]=useState<string|null>(null);const [analysisMode,setAnalysisMode]=useState<'math'|'ai'>('math');
 const get=(id:string)=>cards[id]?parseCard(cards[id]):null;const hero=[get('h1'),get('h2')].filter(Boolean) as Card[],villain=[get('v1'),get('v2')].filter(Boolean) as Card[],board=Array.from({length:5},(_,i)=>get(`b${i}`)).filter(Boolean) as Card[];const activeMathKeys=[...(heroMode==='hand'?['h1','h2']:[]),...(villainMode==='hand'?['v1','v2']:[]),'b0','b1','b2','b3','b4'];const selected=analysisMode==='math'?activeMathKeys.map(key=>cards[key]).filter(Boolean):Object.values(cards);
 const duplicate=selected.length!==new Set(selected).size;const flopCount=[get('b0'),get('b1'),get('b2')].filter(Boolean).length;const boardGap=(flopCount>0&&flopCount<3)||Boolean((get('b3')&&flopCount<3)||(get('b4')&&!get('b3')));const heroReady=heroMode==='hand'?hero.length===2:heroRange.length>0;const villainReady=villainMode==='hand'?villain.length===2:selectedRange.length>0;const ready=heroReady&&villainReady&&!duplicate&&!boardGap;
 const exact= villainMode==='hand'&&villain.length===2;const rangeBlockers=[...(heroMode==='hand'?hero:[]),...board];const heroRangeBlockers=[...(villainMode==='hand'?villain:[]),...board];useEffect(()=>{let cancelled=false;if(!ready){setEquity(null);setEquityLoading(false);setEquityProgress(0);setEquityError(null);return}const heroInput=[cards.h1,cards.h2].filter(Boolean).map(parseCard);const boardInput=Array.from({length:5},(_,i)=>cards[`b${i}`]).filter(Boolean).map(parseCard);const villainInput=[cards.v1,cards.v2].filter(Boolean).map(parseCard);const heroSide:EquitySide=heroMode==='hand'?{mode:'hand',cards:heroInput}:{mode:'range',range:heroRange};const villainSide:EquitySide=villainMode==='hand'?{mode:'hand',cards:villainInput}:{mode:'range',range:selectedRange};setEquity(null);setEquityLoading(true);setEquityProgress(0);setEquityError(null);const timer=window.setTimeout(()=>{calculateMatchupEquity(heroSide,boardInput,villainSide,{samples:simulationCount,onProgress:value=>{if(!cancelled)setEquityProgress(value)},shouldCancel:()=>cancelled}).then(result=>{if(!cancelled)setEquity(result)}).catch(error=>{if(!cancelled){setEquity(null);setEquityError(error instanceof Error?error.message:'Nie udało się obliczyć equity.')}}).finally(()=>{if(!cancelled)setEquityLoading(false)})},20);return()=>{cancelled=true;window.clearTimeout(timer)}},[ready,cards,heroMode,villainMode,heroRange,selectedRange,simulationCount]);
 const heroHand=heroMode==='hand'?evaluate([...hero,...board]):null,villainHand=exact?evaluate([...villain,...board]):null;const showdown=board.length===5&&exact&&heroMode==='hand'&&!duplicate?(compare(heroHand!,villainHand!)===0?t('splitPot'):compare(heroHand!,villainHand!)>0?t('heroWins'):t('villainWins')):null;const analysis=calculateCallAnalysis(Number(pot)||0,Number(bet)||0,Number(call)||0,equity?.equity??null);const {pot:p,villainBet:b,callAmount:c,finalPot,requiredEquity:required,callEv:ev}=analysis;
 const flopSlots = ['b0', 'b1', 'b2'];
 const visibleBoardCards = cards.b3 || cards.b4 ? 5 : flopCount === 3 ? 4 : 3;
 const stakesReady = [pot, bet, call].every(value => value.trim() !== '' && Number.isFinite(Number(value)) && Number(value) >= 0);
 const loadExample = ({cards, pot = '', bet = '', call = ''}: Example) => {
  setCards(cards);
  setHeroMode('hand');
  setVillainMode('hand');
  setPot(pot);
  setBet(bet);
  setCall(call);
 };
 const loadDemo = () => loadExample(riverExample);
 const showExample = (example: Example) => {
  loadExample(example);
  resultPanel.current?.focus();
 };
 const clear=()=>{setCards({});setPot('');setBet('');setCall('')};
 const clearCards = (slots: string[]) => {
  setCards(previous => {
   const next = {...previous};
   for (const slot of slots) delete next[slot];
   return next;
  });
 };
 const choose=(key:string)=>{
  if(!active)return;
  setCards(prev=>({...prev,[active]:key}));
  const pairedSlot = active === 'h1' ? 'h2' : active === 'v1' ? 'v2' : null;
  const nextFlopSlot = flopSlots.includes(active)
   ? flopSlots.find(slot => slot !== active && !cards[slot])
   : undefined;
  setActive(nextFlopSlot ?? (pairedSlot && !cards[pairedSlot] ? pairedSlot : null));
 };
 const clearSlot=()=>{if(!active)return;setCards(prev=>{const next={...prev};delete next[active];return next});setActive(null)};
 const recommendation=analysis.recommendation==='SPRAWDŹ · +EV'?t('call'):analysis.recommendation==='PASUJ · −EV'?t('fold'):analysis.recommendation==='≈ BREAK-EVEN'?t('breakEven'):'—';const aiReady=hero.length===2&&!duplicate&&!boardGap;
 const boardStage=board.length===0?t('preflop'):board.length===3?t('flop'):board.length===4?t('turn'):board.length===5?t('river'):t('completeCards');
 const localizedBoardTexture=(value:string)=>{const words=value.split(' · ');const textureKey=words[0]==='Monotonne'?'textureMonotone':words[0]==='Dwukolorowa'?'textureTwoTone':'textureRainbow';const stateKey=words[1]?.startsWith('Połączony')?'textureConnected':'textureUnpaired';return `${t(textureKey)} · ${t(stateKey)} board`;};
 const equityLabel=equity?.method==='exact'?t('exactEnumeration'):equity?.method==='monte-carlo'?t('monteCarloEstimate'):t('equity');const matchupLabel=`${heroMode==='hand'?t('specificHand'):t('range')} VS ${villainMode==='hand'?t('specificHand'):t('range')}`;

 return <main className="app-shell">
  <header className="topbar"><div className="topbar-inner"><a href="#top" className="brand"><span className="brand-mark">♠</span><span><b>{t('appName')}</b></span></a><div className="game-pill"><i/> {t('game')} <span>·</span> {t('noLimit')}</div><div className="top-actions"><nav className="language-switch" aria-label={t('language')}><Link href="/" hrefLang="pl" lang="pl" aria-label={t('polish')} aria-current={language==='pl'?'page':undefined} className={language==='pl'?'active':''} onClick={()=>setLanguage('pl')}>PL</Link><Link href="/en" hrefLang="en" lang="en" aria-label={t('english')} aria-current={language==='en'?'page':undefined} className={language==='en'?'active':''} onClick={()=>setLanguage('en')}>EN</Link></nav><div className="hand-actions"><button type="button" onClick={loadDemo} className="button button-primary">{t('demo')}</button><button type="button" onClick={clear} className="button button-secondary">{t('clearHand')}</button></div></div></div></header>
  <div id="top" className="page-wrap"><div className="intro-row"><div><h1>{t('analyzerHeadline')}</h1><p>{t('analyzerIntro')}</p></div></div>
   <section className="analysis-mode-switch" aria-label={t('modeLabel')}><div className="analysis-mode-buttons" role="tablist"><button role="tab" aria-selected={analysisMode==='math'} className={analysisMode==='math'?'active':''} onClick={()=>setAnalysisMode('math')}>{t('mathMode')}</button><button role="tab" aria-selected={analysisMode==='ai'} className={analysisMode==='ai'?'active':''} onClick={()=>setAnalysisMode('ai')}>{t('fullHandMode')}</button></div></section>
   <div hidden={analysisMode !== 'math'}><div className="workspace-grid guided-workspace">
    {(boardGap||duplicate)&&<div className="validation-stack">{boardGap&&<div className="validation warning">{t('boardGapError')}</div>}{duplicate&&<div className="validation error">{t('duplicateError')}</div>}</div>}
    <section className="surface input-panel"><h2 className="guided-heading">{t('enterCards')}</h2>
    <div className="input-groups">
     <div className="guided-hands">
      <div className="player-input"><h3>{t('you')} <small>{t('hero')}</small></h3>
       <div className="input-card-row">
        {['h1','h2'].map((slot,index)=><CardSlot key={slot} card={heroMode==='hand'?get(slot):null} compact label={t('cardNumber',{number:index+1})} onClick={()=>{setHeroMode('hand');setActive(slot)}}/>)}
       </div>
       {(cards.h1||cards.h2)&&<button type="button" className="text-button" onClick={()=>clearCards(['h1','h2'])}>{t('removeCards')}</button>}
       {heroMode==='range'&&<p className="input-note">{t('heroRangeNote')}</p>}
      </div>
      <div className="player-input"><h3>{t('opponent')} <small>{t('villain')}</small></h3>
       <div className="input-card-row">
        {['v1','v2'].map((slot,index)=><CardSlot key={slot} card={villainMode==='hand'?get(slot):null} compact label={t('cardNumber',{number:index+1})} onClick={()=>{setVillainMode('hand');setActive(slot)}}/>)}
       </div>
       {(cards.v1||cards.v2)&&<button type="button" className="text-button" onClick={()=>clearCards(['v1','v2'])}>{t('removeCards')}</button>}
       {villainMode==='range'&&<p className="input-note">{t('opponentRange')}</p>}
      </div>
     </div>
     <div className="player-input board-input"><div className="player-input-head"><div><span className="player-kicker">{t('communityCards')}</span><h3>{t('board')} <span className="board-count">{board.length} / 5</span></h3></div><span className="street-chip">{boardStage}</span></div><div className="board-input-row">{Array.from({length:visibleBoardCards},(_,i)=><CardSlot compact key={i} card={get(`b${i}`)} label={i<3?`${t('flop')} ${i+1}`:i===3?t('turn'):t('river')} onClick={()=>setActive(`b${i}`)}/>)}</div>
      {board.length>0&&<button type="button" className="text-button" onClick={()=>clearCards(['b0','b1','b2','b3','b4'])}>{t('clearBoard')}</button>}
     </div>
     <details className="details-card guided-stakes"><summary>{t('potAndAction')}</summary><div className="details-content"><div className="money-grid"><NumberInput label={t('pot')} value={pot} onChange={setPot}/><NumberInput label={t('villainBet')} value={bet} onChange={setBet}/><NumberInput label={t('callAmount')} value={call} onChange={setCall}/></div><p className="input-note">{t('valuesInBb')}</p><button onClick={()=>setCall(bet)} className="match-button">{t('setCallToBet')} <span>↗</span></button></div></details>
    </div></section>

    <section className="surface table-panel"><div className="table-panel-head"><PanelHeading eyebrow={t('tableEyebrow')} title={t('yourHand')}/><button disabled={busy} onClick={()=>{setBusy(true);setTimeout(()=>{setCards(prev=>({...prev}));setBusy(false)},280)}} className="button button-secondary recalc-button">{busy?t('recalculating'):t('recalculate')}</button></div>
     <div className="table-felt"><div className="table-ring"/><div className="seat seat-villain"><div className="seat-name"><span className="seat-avatar villain-avatar">R</span><span>{t('seatVillain')}</span></div><div className="seat-cards">{exact?villain.map((card,i)=><PlayingCard key={i} card={card} compact/>):<><PlayingCard back compact/><PlayingCard back compact/></>}</div></div>
      <div className="board-center"><div className="board-stage-label">{t('cardsOnTable')} <span>{boardStage}</span></div><div className="community-cards">{Array.from({length:5},(_,i)=><div className="community-slot" key={i}><PlayingCard card={get(`b${i}`)}/><span>{i<3?`${t('flop')} ${i+1}`:i===3?t('turn'):t('river')}</span></div>)}</div>{stakesReady&&<div className="pot-token"><span>{t('currentPot')}</span><strong>{number(p,0)} <small>bb</small></strong></div>}</div>
      <div className="seat seat-hero"><div className="seat-name"><span className="seat-avatar hero-avatar">T</span><span>{t('seatHero')}</span></div><div className="seat-cards">{heroMode==='hand'&&hero.length?hero.map((card,i)=><PlayingCard key={i} card={card} compact/>):<><PlayingCard back compact/><PlayingCard back compact/></>}</div></div>
     </div>
     <div className="hand-readouts"><div className="hand-readout"><span>{t('yourHolding')}</span><strong>{heroMode==='range'?t('heroRangeLabel'):ready?heroHand?.label:t('completeYourCards')}</strong></div><div className="hand-readout"><span>{t('villainHolding')}</span><strong>{exact?villainHand?.label:t('opponentRange')}</strong></div></div>
     {showdown&&<div className="showdown-banner"><span>{t('showdownResult')}</span><strong>{showdown}</strong></div>}
    </section>
    <aside ref={resultPanel} tabIndex={-1} aria-labelledby="math-result" className="surface result-panel"><div className="result-top"><div><span className="player-kicker">{t('resultEyebrow')}</span><h2 id="math-result">{t('handAnalysis')}</h2><span className="matchup-chip">{matchupLabel}</span></div><span className="math-badge">{t('mathOnly')}</span></div>
     <div className="equity-primary" role="status"><Metric label={equityLabel} value={equity?`${number(equity.equity*100,1)}%`:equityLoading?'…':'—'} detail={equity?`${t('heroWinsPercent',{value:number(equity.heroWinPercent,1)})} · ${t('villainWinsPercent',{value:number(equity.villainWinPercent,1)})} · ${t('tiesPercent',{value:number(equity.tiePercent,1)})}`:equityError?t('equityCalculationError'):(equityLoading?t('calculatingEquity'):ready?t('equityUnavailable'):t('completeDeal'))} featured/></div>
     {stakesReady&&<>
     <div className={`recommendation-card ${!ready||analysis.callEv===null?'recommendation-pending':Math.abs(analysis.callEv??Infinity)<=EV_BREAK_EVEN_TOLERANCE?'recommendation-pending':(analysis.callEv??0)>0?'recommendation-call':'recommendation-fold'}`}><span className="recommendation-label">{t('recommendation')}</span><strong>{!ready?(heroMode==='range'&&!heroRange.length||villainMode==='range'&&!selectedRange.length?t('chooseRange'):t('completeDeal')):finalPot>0?recommendation:t('completeStakes')}</strong><span>{t('compareEquity')}</span></div>
     <div className="result-metrics"><Metric label={t('requiredEquity')} value={`${number(required*100,1)}%`}/><Metric label={heroMode==='range'?t('rangeCallEv'):t('callEv')} value={ev!==null?`${Math.abs(ev)<=EV_BREAK_EVEN_TOLERANCE?'≈ ':ev>=0?'+':''}${number(ev,1)} bb`:'—'} positive={ev===null||Math.abs(ev)<=EV_BREAK_EVEN_TOLERANCE?undefined:ev>0}/></div>
     <details className="details-card"><summary>{t('potOddsDetails')} <span>{t('expand')}</span></summary><div className="details-content"><div className="pot-odds-formula"><span>{t('requiredEquityFormula')}</span><strong>{number(c,1)} ÷ {number(finalPot,1)} = {number(required*100,2)}%</strong><p>{t('callDividedByPot')}</p></div><div className="pot-breakdown"><span><b>{t('potNow')}</b><strong>{number(p,1)} bb</strong></span><span><b>{t('villainBet')}</b><strong>{number(b,1)} bb</strong></span><span><b>{t('potAfterCall')}</b><strong>{number(finalPot,1)} bb</strong></span><span><b>{heroMode==='range'?t('rangeCallEv'):t('callEv')}</b><strong>{ev!==null?`${Math.abs(ev)<=EV_BREAK_EVEN_TOLERANCE?'≈ ':ev>=0?'+':''}${number(ev,1)} bb`:'—'}</strong></span></div>{heroMode==='range'&&<p className="range-ev-note">{t('rangeEvNote')}</p>}</div></details>
     </>}
     <details className="details-card"><summary>{t('boardTextureAssumptions')} <span>{t('expand')}</span></summary><div className="details-content texture-content"><strong>{localizedBoardTexture(boardTexture(board))}</strong><p>{board.length<3?t('textureChanges'):t('boardStats',{suits:new Set(board.map(card=>card.suit)).size,ranks:new Set(board.map(card=>card.rank)).size})}</p><p>{t('supportedModes')}</p><p>{t('exactThreshold')}</p><p>{t('mathLimitations')}</p></div></details>
    </aside>

   </div>
   <details className="surface guided-advanced">
    <summary>{t('advancedOptions')}</summary>
    <div className="guided-advanced-controls">
     <div className="player-input"><h3>{t('you')}</h3>
      <button type="button" className={`button ${heroMode==='range'?'button-primary':'button-secondary'}`} aria-pressed={heroMode==='range'} onClick={()=>setHeroMode(heroMode==='range'?'hand':'range')}>{t('range')}</button>
     </div>
     <div className="player-input"><h3>{t('opponent')}</h3>
      <button type="button" className={`button ${villainMode==='range'?'button-primary':'button-secondary'}`} aria-pressed={villainMode==='range'} onClick={()=>setVillainMode(villainMode==='range'?'hand':'range')}>{t('range')}</button>
      {villainMode==='range'&&<div className="range-picker"><span>{t('quickRange')}</span><div className="segmented">{(['random','broadway','pairs'] as const).map(value=><button key={value} onClick={()=>setSelectedRange(getLegacyRangePreset(value))}>{value==='random'?t('randomTwo'):value==='broadway'?t('broadway'):t('pairs')}</button>)}</div></div>}
     </div>
     {equity?.method==='monte-carlo'&&<label className="simulation-control"><span>{t('simulationCount')}</span><select aria-label={t('simulationCount')} value={simulationCount} onChange={event=>setSimulationCount(Number(event.target.value))}>{[1000,5000,8000,20000,50000].map(count=><option key={count} value={count}>{number(count,0)}</option>)}</select><small>{t('simulationEstimate')}</small></label>}
    </div>
   {heroMode==='range'&&<RangeMatrixPanel title={t('matrixHeroTitle')} eyebrow={t('matrixHeroEyebrow')} description={t('matrixHeroDescription')} selectedRange={heroRange} onRangeChange={setHeroRange} blockers={heroRangeBlockers} equity={equity?.equity??null} calculating={equityLoading&&ready} progress={equityProgress}/>}
   {villainMode==='range'&&<RangeMatrixPanel title={t('matrixTitle')} eyebrow={t('matrixEyebrow')} description={t('matrixDescription')} selectedRange={selectedRange} onRangeChange={setSelectedRange} blockers={rangeBlockers} equity={equity?.equity??null} calculating={equityLoading&&ready} progress={equityProgress}/>}
   </details>
   <footer className="page-footer"><span>{t('appName')}</span><span>{equity?.method==='exact'?t('exactEnumeration'):equity?.method==='monte-carlo'?t('monteCarloEstimate'):t('equity')} · {equity?number(equity.samples,0):0} {equity?.method==='monte-carlo'?t('simulations'):exact&&heroMode==='hand'?t('runouts'):t('rangeCases')} · {equity?`${number(equity.durationMs,1)} ms`:'—'}</span></footer>
   <section className="surface seo-explainer" aria-labelledby="analyzer-guide">
    <h2 id="analyzer-guide">{t('analyzerGuideHeading')}</h2>
    <ol>
     <li>{t('analyzerGuideHands')}</li>
     <li>{t('analyzerGuideBoard')}</li>
     <li>{t('analyzerGuideResult')}</li>
    </ol>
    <p>{t('analyzerGuideOdds')}</p>
    <p>{t('analyzerGuideExample')}</p>
    <button type="button" className="button button-secondary" onClick={() => showExample(riverExample)}>{t('analyzerGuideTry')}</button>
    <h3>{t('analyzerTurnHeading')}</h3>
    <p>{t('analyzerTurnExample')}</p>
    <button type="button" className="button button-secondary" onClick={() => showExample(turnExample)}>{t('analyzerTurnTry')}</button>
    <h3>{t('analyzerRangeHeading')}</h3>
    <ol>
     <li>{t('analyzerRangeSetup')}</li>
     <li>{t('analyzerRangeSelect')}</li>
     <li>{t('analyzerRangeCompare')}</li>
    </ol>
    <p>{t('analyzerGuideAI')}</p>
   </section>
   </div><div hidden={analysisMode !== 'ai'}><AIModePanel clearCards={clearCards} visibleBoardCards={visibleBoardCards} cards={cards} getCard={get} setActive={setActive} hero={hero} villain={villain} board={board} ready={aiReady} duplicate={duplicate} boardGap={boardGap}/></div>
  </div>
  {active&&<div className="modal-backdrop" onClick={()=>setActive(null)}><div role="dialog" aria-modal="true" aria-label={t('cardPickerTitle')} className="card-modal" onClick={event=>event.stopPropagation()}><div className="modal-head"><div><span className="player-kicker">{t('cardPickerEyebrow')}</span><h2>{active.startsWith('b')
   ? active==='b3'?t('turn'):active==='b4'?t('river'):`${t('flop')} · ${t('cardNumber',{number:Number(active.slice(1))+1})}`
   : t('cardPickerTitle')}</h2><p>{t('usedCardsUnavailable')}</p></div><button aria-label={t('close')} className="close-button" onClick={()=>setActive(null)}>×</button></div>{(['s','h','d','c'] as Suit[]).map(suit=><div className="suit-row" key={suit}><div className={`suit-title ${suit==='h'||suit==='d'?'red':''}`}>{suitLabel(suit)} {t(({s:'suitSpades',h:'suitHearts',d:'suitDiamonds',c:'suitClubs'} as const)[suit])}</div><div className="rank-grid">{deck.filter(card=>card.suit===suit).map(card=>{const key=cardKey(card),disabled=selected.includes(key)&&cards[active]!==key;return <button key={key} disabled={disabled} onClick={()=>choose(key)} className={`rank-option ${suit==='h'||suit==='d'?'red':''}`}>{rankLabel(card.rank)}</button>})}</div></div>)}<button onClick={clearSlot} className="clear-slot">{t('clearSelectedField')}</button></div></div>}
 </main>;
}
