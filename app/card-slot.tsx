import { rankLabel, suitLabel, type Card } from '../lib/poker';
import { useLanguage } from './providers';

export function PlayingCard({card,back=false,compact=false}:{card?:Card|null;back?:boolean;compact?:boolean}) {
 const {t}=useLanguage();
 return <div className={`playing-card ${card&&['h','d'].includes(card.suit)?'red':''} ${back||!card?'back':''} ${compact?'card-compact':''}`} aria-label={card?`${rankLabel(card.rank)} ${suitLabel(card.suit)}`:t('faceDownCard')}>
  {card?<><span className="card-rank">{rankLabel(card.rank)}</span><span className="card-suit">{suitLabel(card.suit)}</span></>:<span className="card-backmark">✳</span>}
 </div>;
}

export function CardSlot({card,label,onClick,compact=false}:{card:Card|null;label:string;onClick:()=>void;compact?:boolean}){const {t}=useLanguage();return <button type="button" onClick={onClick} aria-label={`${label}: ${card?`${rankLabel(card.rank)} ${suitLabel(card.suit)}`:t('selectCard')}`} className="card-slot"><PlayingCard card={card} compact={compact}/><span>{label}</span></button>}
