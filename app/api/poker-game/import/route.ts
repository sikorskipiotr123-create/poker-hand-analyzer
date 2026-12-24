import { handleGameImport } from '../../../../lib/game-import-route';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const GET=handleGameImport;
export const POST=handleGameImport;
