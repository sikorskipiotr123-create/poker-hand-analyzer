"""Source-only release packaging and validation. No network, Git mutation, or live DB access."""
from pathlib import Path,PurePosixPath
import argparse,hashlib,io,json,re,subprocess,tarfile
SKIP={'.git','node_modules','.next','.rollback','.data','.test-data','.vercel','outputs','work','dist','coverage','__pycache__','.ssh'}
ROOT_FILES={'.npmrc','.nvmrc','AGENTS.md','README.md','SECURITY.md','.gitignore','package.json','package-lock.json','tsconfig.base.json','tsconfig.json','vitest.config.ts','next-env.d.ts','next.config.ts','middleware.ts','postcss.config.mjs','tailwind.config.ts','eslint.config.mjs','poker-stage9-install'}
DIRS={'apps','packages','scripts','docs','deploy','.github','app','lib','components','public','protocol'}
EXT={'.ts','.tsx','.js','.jsx','.mjs','.mts','.cjs','.cts','.json','.css','.scss','.md','.yml','.yaml','.svg','.png','.jpg','.jpeg','.webp','.ico','.sh','.py','.service','.toml','.example','.sha256'}
DENY=re.compile(r'(?i)\.(?:sqlite(?:-.*)?|db(?:-.*)?|enc|pem|key|p12|pfx|crt|cer|log|tgz|zip|gz|tsbuildinfo)$')
SECRETS=[re.compile(rb'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----'),re.compile(rb'sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{30,}'),re.compile(rb'gh[pousr]_[A-Za-z0-9]{30,}')]
def allowed(name):
 p=PurePosixPath(name)
 return bool(name and not p.is_absolute() and str(p)==name and all(x not in SKIP and x not in {'','..','.'} and not x.startswith('._') for x in p.parts) and (p.parts[0] in DIRS or name in ROOT_FILES) and not DENY.search(p.name) and (not p.name.startswith('.env') or p.name=='.env.example') and (p.name in ROOT_FILES or p.suffix in EXT or p.name=='Caddyfile'))
def digest(data):return hashlib.sha256(data).hexdigest()
def create(root,component,revision,target):
 root=Path(root).resolve();target=Path(target).resolve()
 if component not in {'game','analyzer'} or not re.fullmatch(r'(?:local|[0-9a-f]{40})',revision):raise ValueError('Invalid component/revision')
 if revision!='local':
  head=subprocess.check_output(['git','-C',str(root),'rev-parse','HEAD'],text=True).strip()
  dirty=subprocess.check_output(['git','-C',str(root),'status','--porcelain','--untracked-files=normal'],text=True)
  if head!=revision or dirty.strip():raise ValueError('Release must be a clean, exact Git revision')
 files={}
 for p in sorted(root.rglob('*')):
  name=p.relative_to(root).as_posix()
  if not allowed(name) or not p.is_file():continue
  if p.is_symlink() or not p.resolve().is_relative_to(root):raise ValueError('Source symlink refused')
  data=p.read_bytes()
  if p.name=='.npmrc' and (re.search(rb'(?im)(?:_auth|token|password|username)\s*=',data) or re.search(rb'https?://[^/\s]+@',data)):raise ValueError('Registry credentials refused')
  if len(data)>8_000_000 or any(pattern.search(data) for pattern in SECRETS):raise ValueError('Unsafe source content refused: '+name)
  files[name]=data
 if not files or sum(map(len,files.values()))>50_000_000:raise ValueError('Source size invalid')
 manifest={'schema':1,'component':component,'revision':revision,'files':{n:{'sha256':digest(v),'size':len(v)} for n,v in files.items()}}
 with target.open('xb') as out:
  with tarfile.open(fileobj=out,mode='w:gz') as archive:
   for name,data in {'release-manifest.json':json.dumps(manifest,sort_keys=True).encode(),**files}.items():
    item=tarfile.TarInfo(name);item.size=len(data);item.mode=0o644;archive.addfile(item,io.BytesIO(data))
 target.chmod(0o600);return {'component':component,'revision':revision,'files':len(files),'sha256':digest(target.read_bytes())}
def verify(source,component=None,revision=None):
 members={};size=0
 with tarfile.open(source) as archive:
  for item in archive:
   if not item.isfile() or item.name in members or (item.name!='release-manifest.json' and not allowed(item.name)):raise ValueError('Unsafe archive entry')
   size+=item.size
   if item.size>8_000_000 or size>50_000_000:raise ValueError('Archive size invalid')
   members[item.name]=archive.extractfile(item).read()
 manifest=json.loads(members.pop('release-manifest.json'))
 if manifest.get('schema')!=1 or manifest.get('component') not in {'game','analyzer'} or not re.fullmatch(r'(?:local|[0-9a-f]{40})',manifest.get('revision','')):raise ValueError('Invalid manifest')
 if component and manifest['component']!=component or revision and manifest['revision']!=revision:raise ValueError('Release identity mismatch')
 if set(manifest['files'])!=set(members):raise ValueError('Archive manifest mismatch')
 for n,data in members.items():
  if manifest['files'][n]!={'sha256':digest(data),'size':len(data)} or any(p.search(data) for p in SECRETS):raise ValueError('Source digest/content mismatch')
 return manifest,members
def verify_pair(game,analyzer,game_revision=None,analyzer_revision=None):
 gm,gf=verify(game,'game',game_revision);am,af=verify(analyzer,'analyzer',analyzer_revision)
 canonical=gf['packages/shared/src/server-store.ts'];receiver=af['lib/server-store.ts']
 if canonical!=receiver or af['protocol/server-store.sha256'].decode().strip()!=digest(canonical):raise ValueError('Cross-repository import protocol mismatch')
 return {'pairVerified':True,'game':gm['revision'],'analyzer':am['revision'],'protocolSha256':digest(canonical)}
if __name__=='__main__':
 parser=argparse.ArgumentParser();sub=parser.add_subparsers(dest='operation',required=True)
 c=sub.add_parser('create');c.add_argument('component');c.add_argument('root');c.add_argument('target');c.add_argument('--revision',default='local')
 v=sub.add_parser('verify');v.add_argument('source');v.add_argument('--component');v.add_argument('--revision');v.add_argument('--extract')
 pair=sub.add_parser('verify-pair');pair.add_argument('game');pair.add_argument('analyzer');pair.add_argument('--game-revision');pair.add_argument('--analyzer-revision')
 args=parser.parse_args()
 try:
  if args.operation=='verify-pair':result=verify_pair(args.game,args.analyzer,args.game_revision,args.analyzer_revision)
  elif args.operation=='create':result=create(args.root,args.component,args.revision,args.target)
  else:
   m,files=verify(args.source,args.component,args.revision)
   if args.extract:
    destination=Path(args.extract)
    if destination.exists():raise ValueError('Extraction target must not exist')
    destination.mkdir(mode=0o700,parents=False)
    for name,data in files.items():
     target=destination/name;target.parent.mkdir(parents=True,exist_ok=True)
     with target.open('xb') as output:output.write(data)
     target.chmod(0o644)
   result={'component':m['component'],'revision':m['revision'],'files':len(m['files']),'verified':True}
  print(json.dumps(result))
 except Exception:raise SystemExit('Source bundle refused; check source safety, exact revision and manifest (no private values logged).')
