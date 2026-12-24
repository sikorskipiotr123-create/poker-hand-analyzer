// Test-only independent process; never started by Next or public routes.
const fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);
const {handleGameImport}=require('../lib/game-import-route.ts');
const {readSharedGameImport,readGameImport}=require('../lib/game-import-store.ts');
const {resolveImportedAnalysisRequest}=require('../lib/game-import-analysis.ts');
process.on('message',async m=>{try{
 let value;
 if(m.type==='receive'){const r=await handleGameImport(new Request(`${process.env.POKER_ANALYZER_ORIGIN}/api/poker-game/import`,{method:'POST',headers:{origin:process.env.POKER_ANALYZER_ORIGIN,'content-type':'application/json'},body:JSON.stringify(m.body)}));value={status:r.status,cookie:r.headers.get('set-cookie'),hand:await r.json()};}
 if(m.type==='get'){const r=await handleGameImport(new Request(`${process.env.POKER_ANALYZER_ORIGIN}/api/poker-game/import`,{headers:{cookie:m.cookie}}));value={status:r.status,body:await r.json()};}
 if(m.type==='read')value=await readSharedGameImport(m.cookie);
 if(m.type==='resolve')value=await resolveImportedAnalysisRequest(m.body,new Request(`${process.env.POKER_ANALYZER_ORIGIN}/api/analyze`,{method:'POST',headers:{cookie:m.cookie,origin:process.env.POKER_ANALYZER_ORIGIN,'content-type':'application/json'},body:JSON.stringify(m.body)}));
 if(m.type==='legacy'){try{readGameImport(m.cookie);value=false;}catch{value=true;}}
 process.send({id:m.id,value});
 }catch{process.send({id:m.id,error:'Worker import operation failed'});}});
