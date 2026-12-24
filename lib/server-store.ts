/** SERVER ONLY. Canonical shared-import protocol, also copied verbatim into the separate Analyzer. */
import { createCipheriv,createDecipheriv,createHash,randomBytes } from 'node:crypto';
import { createConnection } from 'node:net';
export class RecordCipher {
 private key:Buffer;
 constructor(encoded:string){this.key=Buffer.from(encoded,'base64');if(this.key.length!==32||this.key.toString('base64')!==encoded)throw new Error('Encryption key must be canonical base64 for 32 random bytes');}
 seal(value:unknown,context:string):string{const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',this.key,iv);cipher.setAAD(Buffer.from(`poker-state:v1:${context}`));const data=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);return `enc1:${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${data.toString('base64')}`;}
 open(value:string,context:string):unknown{const [version,iv,tag,data,...extra]=value.split(':');if(version!=='enc1'||!iv||!tag||!data||extra.length)throw new Error('Unsupported encrypted record');const decipher=createDecipheriv('aes-256-gcm',this.key,Buffer.from(iv,'base64'));decipher.setAAD(Buffer.from(`poker-state:v1:${context}`));decipher.setAuthTag(Buffer.from(tag,'base64'));return JSON.parse(Buffer.concat([decipher.update(Buffer.from(data,'base64')),decipher.final()]).toString('utf8')) as unknown;}
}
type Reply=string|number|null|Reply[];
function parse(buffer:Buffer,start=0):{value:Reply;end:number}|null {
 const lineEnd=buffer.indexOf('\r\n',start);if(lineEnd<0)return null;const text=buffer.toString('utf8',start+1,lineEnd),end=lineEnd+2,type=buffer[start];
 if(type===43)return {value:text,end};if(type===45)throw new Error('Redis command refused');if(type===58)return {value:Number(text),end};
 if(type===36){const length=Number(text);if(length===-1)return {value:null,end};if(!Number.isSafeInteger(length)||length<0||length>2_500_000)throw new Error('Redis response invalid');if(buffer.length<end+length+2)return null;return {value:buffer.toString('utf8',end,end+length),end:end+length+2};}
 if(type===42){const count=Number(text);if(!Number.isSafeInteger(count)||count<0||count>1000)throw new Error('Redis response invalid');const values:Reply[]=[];let offset=end;for(let i=0;i<count;i++){const item=parse(buffer,offset);if(!item)return null;values.push(item.value);offset=item.end;}return {value:values,end:offset};}
 throw new Error('Redis response invalid');
}
const resp=(args:string[])=>Buffer.concat([Buffer.from(`*${args.length}\r\n`),...args.flatMap(arg=>{const b=Buffer.from(arg);return [Buffer.from(`$${b.length}\r\n`),b,Buffer.from('\r\n')];})]);
export interface SharedRedisConfig {restUrl?:string;restToken?:string;localUrl?:string;key:string;namespace?:string}
export function sharedRedisConfig():SharedRedisConfig|null {
 const restUrl=process.env.GAME_SHARED_REDIS_REST_URL,restToken=process.env.GAME_SHARED_REDIS_REST_TOKEN,localUrl=process.env.GAME_SHARED_REDIS_URL,key=process.env.GAME_IMPORT_STORE_KEY;
 if(!restUrl&&!restToken&&!localUrl&&!key)return null;
 if(!key||((!restUrl||!restToken)&&!localUrl)||(localUrl&&(restUrl||restToken)))throw new Error('Shared import store configuration incomplete');
 return {key,...(restUrl?{restUrl}:{}),...(restToken?{restToken}:{}),...(localUrl?{localUrl}:{}),...(process.env.GAME_IMPORT_NAMESPACE?{namespace:process.env.GAME_IMPORT_NAMESPACE}:{})};
}
export class RedisCommands {
 private local:URL|null=null;
 constructor(private config:SharedRedisConfig){
  if(config.localUrl){this.local=new URL(config.localUrl);if(this.local.protocol!=='redis:'||!['localhost','127.0.0.1','[::1]'].includes(this.local.hostname)||this.local.search||this.local.hash||!['','/','/0'].includes(this.local.pathname))throw new Error('TCP Redis is allowed only on loopback; use HTTPS REST remotely');}
  else if(!config.restUrl||!config.restToken||new URL(config.restUrl).protocol!=='https:'||new URL(config.restUrl).username||new URL(config.restUrl).password)throw new Error('Redis REST requires HTTPS and a server token');
 }
 async command(args:string[]):Promise<Reply>{
  try{
   if(!this.local){const response=await fetch(this.config.restUrl!,{method:'POST',headers:{authorization:`Bearer ${this.config.restToken!}`,'content-type':'application/json'},body:JSON.stringify(args),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(2000)});if(!response.ok)throw new Error();const reader=response.body!.getReader();let size=0,parts:Uint8Array[]=[];for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>2_500_000){await reader.cancel();throw new Error();}parts.push(value);}const reply=JSON.parse(Buffer.concat(parts).toString('utf8')) as {result?:Reply;error?:string};if(reply.error||!('result' in reply))throw new Error();return reply.result!;}
   const url=this.local;
   return await new Promise<Reply>((resolve,reject)=>{
    const socket=createConnection({host:url.hostname==='[::1]'?'::1':url.hostname,port:Number(url.port||6379)});let data=Buffer.alloc(0),offset=0,remaining=url.password?2:1,settled=false;
    const finish=(error?:Error,value?:Reply)=>{if(settled)return;settled=true;socket.destroy();if(error)reject(error);else resolve(value??null);};
    socket.setTimeout(2000,()=>finish(new Error()));socket.on('error',()=>finish(new Error()));socket.on('close',()=>{if(!settled)finish(new Error());});
    socket.once('connect',()=>{if(url.password)socket.write(resp(url.username?['AUTH',decodeURIComponent(url.username),decodeURIComponent(url.password)]:['AUTH',decodeURIComponent(url.password)]));socket.write(resp(args));});
    socket.on('data',chunk=>{try{data=Buffer.concat([data,chunk]);if(data.length>2_500_000)throw new Error();for(;;){const item=parse(data,offset);if(!item)return;offset=item.end;if(--remaining===0){finish(undefined,item.value);return;}}}catch{finish(new Error());}});
   });
  }catch{throw new Error('Shared import store unavailable');}
 }
}
const PUT=`local time=redis.call('TIME');local now=time[1]*1000+math.floor(time[2]/1000)
redis.call('ZREMRANGEBYSCORE',KEYS[2],'-inf',now)
if redis.call('ZCARD',KEYS[2])>=tonumber(ARGV[3]) then return 0 end
if not redis.call('SET',KEYS[1],ARGV[1],'NX','PX',ARGV[2]) then return 0 end
redis.call('ZADD',KEYS[2],now+tonumber(ARGV[2]),KEYS[1]);if redis.call('PTTL',KEYS[2])<tonumber(ARGV[2]) then redis.call('PEXPIRE',KEYS[2],ARGV[2]) end;return 1`;
const TAKE=`local value=redis.call('GET',KEYS[1]);if not value then return false end
local envelope=cjson.decode(value)
if envelope.nonce~=ARGV[1] or envelope.audience~=ARGV[2] then return false end
redis.call('DEL',KEYS[1]);redis.call('ZREM',KEYS[2],KEYS[1]);return envelope.sealed`;
export class SharedImportStore {
 readonly redis:RedisCommands;
 private cipher:RecordCipher;private prefix:string;
 constructor(config:SharedRedisConfig){this.redis=new RedisCommands(config);this.cipher=new RecordCipher(config.key);const namespace=config.namespace??'poker-import-v1';if(!/^[a-zA-Z0-9_-]{1,60}$/.test(namespace))throw new Error('Invalid shared store namespace');this.prefix=`{${namespace}}:`;}
 private key(kind:string,token:string){return `${this.prefix}${kind}:${createHash('sha256').update(token).digest('hex')}`;}
 private async put(kind:string,token:string,value:string,ttl:number,capacity:number){if(await this.redis.command(['EVAL',PUT,'2',this.key(kind,token),`${this.prefix}${kind}-capacity`,value,String(ttl),String(capacity)])!==1)throw new Error('Shared import capacity reached');}
 async issueTransfer(payload:unknown,nonce:string,audience:string,ttl=120000):Promise<string>{const token=randomBytes(32).toString('base64url'),key=this.key('transfer',token);await this.put('transfer',token,JSON.stringify({nonce,audience,sealed:this.cipher.seal(payload,key)}),ttl,64);return token;}
 async consumeTransfer(token:string,nonce:string,audience:string):Promise<unknown|null>{const key=this.key('transfer',token),value=await this.redis.command(['EVAL',TAKE,'2',key,`${this.prefix}transfer-capacity`,nonce,audience]);return typeof value==='string'?this.cipher.open(value,key):null;}
 async saveContext(payload:unknown,ttl=1800000):Promise<string>{const token=randomBytes(32).toString('base64url'),key=this.key('context',token);await this.put('context',token,this.cipher.seal(payload,key),ttl,200);return token;}
 async readContext(token:string):Promise<unknown|null>{const key=this.key('context',token),value=await this.redis.command(['GET',key]);return typeof value==='string'?this.cipher.open(value,key):null;}
}
