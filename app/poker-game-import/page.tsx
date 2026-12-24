import { GameImportPanel } from '../game-import-panel';
export const dynamic='force-dynamic';
export default function Page(){return <GameImportPanel allowedGameOrigin={process.env.POKER_GAME_WEB_ORIGIN??''}/>;}
