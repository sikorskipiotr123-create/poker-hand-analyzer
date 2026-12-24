import { IMPORT_COOKIE,readSharedGameImport,saveSharedGameImport,validateGameImport } from './game-import-store';
import { readAnalysisBody } from './analyze-request-body';
import { API_SECURITY_HEADERS } from './security-headers';
const json=(data:unknown,status=200,headers:Record<string,string>={})=>new Response(JSON.stringify(data),{status,headers:{...API_SECURITY_HEADERS,'content-type':'application/json','cache-control':'private, no-store',...headers}});
/** Public channels must use TLS; configuration never comes from the request. */
export function safeImportOrigin(value:string):boolean{
 try{const url=new URL(value);return url.origin===value&&(['https:'].includes(url.protocol)||(url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)));}catch{return false;}
}
export async function handleGameImport(request:Request):Promise<Response>{
 const receiver=process.env.POKER_ANALYZER_ORIGIN,web=process.env.POKER_GAME_WEB_ORIGIN,backend=process.env.POKER_GAME_SERVER_URL,secret=process.env.ANALYZER_TRANSFER_SECRET;
 if(!receiver||!web||!backend||!secret||secret.length<32)return json({error:'Import integration is not configured'},503);
 if(![receiver,web,backend].every(safeImportOrigin)||new URL(receiver).hostname===new URL(web).hostname)return json({error:'Import requires canonical HTTPS origins and separate cookie hosts'},503);
 if(request.method==='GET'){try{const hand=await readSharedGameImport(request.headers.get('cookie'));return hand?json(hand):json({error:'No active imported hand'},404);}catch{return json({error:'Import store unavailable'},503);}}
 if(request.method!=='POST')return json({error:'Method not allowed'},405);
 if(request.headers.get('origin')!==receiver)return json({error:'Origin forbidden'},403);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return json({error:'JSON required'},415);
 try{
  if(new URL(receiver).hostname===new URL(web).hostname)throw new Error('Use separate hosts to isolate session cookies');
  const raw=await readAnalysisBody(request,request.signal,5000);if(raw.length>2048)return json({error:'Request too large'},413);
  const b=JSON.parse(raw);if(!b||Object.keys(b).sort().join(',')!=='nonce,token'||typeof b.nonce!=='string'||! /^[a-f0-9]{32}$/.test(b.nonce)||typeof b.token!=='string'||! /^[A-Za-z0-9_-]{43}$/.test(b.token))return json({error:'Invalid transfer'},400);
  const response=await fetch(new URL('/analysis/consume',backend),{method:'POST',headers:{authorization:`Bearer ${secret}`,'content-type':'application/json'},body:JSON.stringify({...b,audience:receiver}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)});
  if(!response.ok)return json({error:response.status===503?'Transfer store unavailable; retry import':'Transfer expired, used or refused'},response.status===410?410:response.status===503?503:502);
  const body=await response.text();if(body.length>2_000_000)throw new Error('Import too large');const hand=validateGameImport(JSON.parse(body));const token=await saveSharedGameImport(hand);
  return json(hand,201,{'Set-Cookie':`${IMPORT_COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=1800${receiver.startsWith('https:')?'; Secure':''}`});
 }catch(error){return json({error:'Import failed validation or receiver is unavailable'},error instanceof Error&&/Shared import/.test(error.message)?503:400);}
}
