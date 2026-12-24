import type { Metadata } from 'next';
import { GameImportPanel } from '../game-import-panel';
export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic='force-dynamic';
export default function Page(){return <GameImportPanel allowedGameOrigin={process.env.POKER_GAME_WEB_ORIGIN??''}/>;}
