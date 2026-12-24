/** Server startup policy; build does not need runtime secrets. No request selects the environment. */
function checkStagingEnvironment(env:NodeJS.ProcessEnv=process.env):void {
 const mode=env.DEPLOYMENT_ENV;if(!['development','staging','production'].includes(mode??''))throw new Error('Explicit DEPLOYMENT_ENV required at startup');
 if(mode==='development'){const value=env.POKER_ANALYZER_ORIGIN;if(!value||!['localhost','127.0.0.1','[::1]'].includes(new URL(value).hostname))throw new Error('Development receiver must be loopback');return;}
 for(const key of ['POKER_GAME_WEB_ORIGIN','POKER_GAME_SERVER_URL','POKER_ANALYZER_ORIGIN']){const value=env[key];if(!value)throw new Error(`Missing configuration: ${key}`);const u=new URL(value);if(u.origin!==value||u.protocol!=='https:'||u.username||u.password)throw new Error(`Canonical HTTPS required: ${key}`);}
 if(new URL(env.POKER_GAME_WEB_ORIGIN!).hostname===new URL(env.POKER_ANALYZER_ORIGIN!).hostname)throw new Error('Cookie hosts must differ');
 if(!env.ANALYZER_TRANSFER_SECRET||env.ANALYZER_TRANSFER_SECRET.length<32)throw new Error('Transfer secret required');
 const key=Buffer.from(env.GAME_IMPORT_STORE_KEY??'','base64');if(key.length!==32||key.toString('base64')!==env.GAME_IMPORT_STORE_KEY)throw new Error('Import encryption key required');
 if(!/^[a-zA-Z0-9_-]{1,60}$/.test(env.GAME_IMPORT_NAMESPACE??''))throw new Error('Explicit import namespace required');
 const local=env.GAME_SHARED_REDIS_URL,rest=env.GAME_SHARED_REDIS_REST_URL;
 if(local){const u=new URL(local);if(rest||env.GAME_SHARED_REDIS_REST_TOKEN||u.protocol!=='redis:'||!['localhost','127.0.0.1','[::1]'].includes(u.hostname))throw new Error('Invalid local Redis');}
 else if(!rest||new URL(rest).protocol!=='https:'||!env.GAME_SHARED_REDIS_REST_TOKEN)throw new Error('Explicit shared Redis required');
 if(!['private','public'].includes(env.APPLICATION_ACCESS_MODE??''))throw new Error('Explicit access mode required');
 if(env.APPLICATION_ACCESS_MODE==='private'&&(!env.DEPLOYMENT_ACCESS_SECRET||env.DEPLOYMENT_ACCESS_SECRET.length<32))throw new Error('Private access secret required');
 if(mode==='staging'&&(env.APPLICATION_ACCESS_MODE!=='private'||!env.DEPLOYMENT_ACCESS_SECRET||env.DEPLOYMENT_ACCESS_SECRET.length<32||env.AI_ANALYSIS_DISABLED!=='true'))throw new Error('Staging requires private access and disabled AI');
 if(mode==='production'&&env.AI_ANALYSIS_DISABLED!=='true'&&(!env.OPENAI_API_KEY||!env.UPSTASH_REDIS_REST_URL||!env.UPSTASH_REDIS_REST_TOKEN||env.AI_CLIENT_IP_POLICY!=='vercel'||env.VERCEL!=='1'||!['production','preview'].includes(env.VERCEL_ENV??'')))throw new Error('AI requires existing trusted ingress and quota configuration');
}

export function validateStagingEnvironment(env:NodeJS.ProcessEnv=process.env):void{try{checkStagingEnvironment(env);}catch{throw new Error('Analyzer deployment configuration invalid; check the documented server-only variables');}}
