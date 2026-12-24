const {test,before,after}=require('node:test'),assert=require('node:assert/strict');const {spawn,fork}=require('node:child_process');const net=require('node:net'),http=require('node:http'),crypto=require('node:crypto'),path=require('node:path'),fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);
const {SharedImportStore}=require('./server-store.ts');const {proposeImportRange}=require('./game-import-analysis-client.ts');
const hand=require('./test-support/game-import-reference-p3.json');let redis,game,shared,config,env;const workers=[];const secret=crypto.randomBytes(32).toString('hex');const receiver='http://127.0.0.1:3001';
async function port(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}
function worker(extraEnv={}){const child=fork(path.resolve(__dirname,'../scripts/shared-import-test-worker.cjs'),[],{env:{...env,...extraEnv},stdio:['ignore','ignore','inherit','ipc']});workers.push(child);let id=0;const pending=new Map();child.on('message',m=>{const p=pending.get(m.id);if(p){clearTimeout(p.timer);pending.delete(m.id);m.error?p.reject(new Error(m.error)):p.resolve(m.value);}});return {child,request:(type,extra={})=>new Promise((resolve,reject)=>{const serial=++id,timer=setTimeout(()=>reject(new Error('Worker deadline')),5000);pending.set(serial,{resolve,reject,timer});child.send({id:serial,type,...extra});})};}
before(async()=>{
 const p=await port(),password=crypto.randomBytes(24).toString('hex');config={localUrl:`redis://:${password}@127.0.0.1:${p}`,key:crypto.randomBytes(32).toString('base64'),namespace:`analyzer-${crypto.randomUUID()}`};
 redis=spawn(process.env.TEST_REDIS_SERVER??'redis-server',['-'],{stdio:['pipe','ignore','ignore']});redis.stdin.end(`bind 127.0.0.1\nport ${p}\nprotected-mode yes\nrequirepass ${password}\nsave ""\nappendonly no\n`);shared=new SharedImportStore(config);
 for(let i=0;;i++){try{await shared.redis.command(['PING']);break;}catch{if(i>100)throw new Error('Redis did not start');await new Promise(r=>setTimeout(r,20));}}
 game=http.createServer(async(req,res)=>{try{assert.equal(req.headers.authorization,`Bearer ${secret}`);let text='';for await(const part of req)text+=part;const b=JSON.parse(text),value=await shared.consumeTransfer(b.token,b.nonce,b.audience);res.writeHead(value?200:410,{'content-type':'application/json'});res.end(JSON.stringify(value??{error:'used'}));}catch{res.writeHead(503);res.end('{}');}});await new Promise(r=>game.listen(0,'127.0.0.1',r));
 env={...process.env,NODE_ENV:'production',APPLICATION_ACCESS_MODE:'public',AI_ANALYSIS_DISABLED:'true',GAME_SHARED_REDIS_URL:config.localUrl,GAME_IMPORT_STORE_KEY:config.key,GAME_IMPORT_NAMESPACE:config.namespace,POKER_GAME_WEB_ORIGIN:'http://localhost:3000',POKER_ANALYZER_ORIGIN:receiver,POKER_GAME_SERVER_URL:`http://localhost:${game.address().port}`,ANALYZER_TRANSFER_SECRET:secret};delete env.GAME_SHARED_REDIS_REST_URL;delete env.GAME_SHARED_REDIS_REST_TOKEN;
});
after(async()=>{for(const child of workers)if(child.connected){const exit=new Promise(r=>child.once('exit',r));child.kill('SIGTERM');await exit;}if(game)await new Promise(r=>game.close(r));if(redis&&!redis.killed){const exit=new Promise(r=>redis.once('exit',r));redis.kill('SIGTERM');await exit;}});
test('real receiver A imports, independent B reads and resolves the exact Hero decision after A exits',async()=>{
 const a=worker(),b=worker(),nonce=crypto.randomBytes(16).toString('hex');const token=await shared.issueTransfer(hand,nonce,receiver);
 const imported=await a.request('receive',{body:{token,nonce}});assert.equal(imported.status,201);assert.deepEqual(imported.hand.heroCards,hand.heroCards);assert.match(imported.cookie,/HttpOnly; SameSite=Strict/);
 const cookie=imported.cookie.split(';')[0];const exited=new Promise(r=>a.child.once('exit',r));a.child.kill('SIGKILL');await exited;
 const fromB=await b.request('read',{cookie});assert.deepEqual(fromB,hand);
 const d=hand.decisions.find(d=>d.street==='flop'&&d.callAmount===100);const context=await b.request('resolve',{cookie,body:{importedHand:hand.handId,sequence:d.sequence,villainId:'p8',range:proposeImportRange(d,'p8').keys,language:'en'}});
 assert.equal(context.pot.currentPotBb,76.5);assert.equal(context.pot.callAmountBb,10);assert.deepEqual(context.importedDecision.decision.priorActions,d.priorActions);assert.equal(context.importedDecision.participantCount,9);assert.equal(context.villain.cards.length,0);assert.equal(context.board.length,3);
 assert.equal(await b.request('read',{cookie:'poker_analyzer_import=invalid'}),null);assert.equal(await b.request('legacy',{cookie}),true);
 const replay=await b.request('receive',{body:{token,nonce}});assert.equal(replay.status,410);
});
test('two independent receiver processes race for one ticket: exactly one import succeeds',async()=>{
 const a=worker(),b=worker(),nonce=crypto.randomBytes(16).toString('hex');const token=await shared.issueTransfer(hand,nonce,receiver);
 const replies=await Promise.all([a.request('receive',{body:{token,nonce}}),b.request('receive',{body:{token,nonce}})]);assert.deepEqual(replies.map(r=>r.status).sort(),[201,410]);
});
test('expired shared context cannot be read by a new process',async()=>{
 const token=await shared.saveContext(hand,50);await new Promise(r=>setTimeout(r,80));const b=worker();assert.equal(await b.request('read',{cookie:`poker_analyzer_import=${token}`}),null);
});
test('server-store protocol remains byte-identical to the canonical Game implementation',()=>{
 const local=fs.readFileSync(path.join(__dirname,'server-store.ts'));const expected=fs.readFileSync(path.join(__dirname,'../protocol/server-store.sha256'),'utf8').trim();assert.equal(require('node:crypto').createHash('sha256').update(local).digest('hex'),expected);if(process.env.POKER_GAME_SOURCE_PATH){const canonical=path.join(process.env.POKER_GAME_SOURCE_PATH,'packages/shared/src/server-store.ts');assert.deepEqual(local,fs.readFileSync(canonical));}
});


test('a receiver fails closed without Redis or when Redis is unreachable',async()=>{
 const cookie='poker_analyzer_import='+('a'.repeat(43));
 const unavailable=worker({GAME_SHARED_REDIS_URL:'redis://127.0.0.1:1'});assert.equal((await unavailable.request('get',{cookie})).status,503);
 const missing=worker({GAME_SHARED_REDIS_URL:'',GAME_IMPORT_STORE_KEY:''});assert.equal((await missing.request('get',{cookie})).status,503);
});
