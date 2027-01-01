import filecmp, json, os, subprocess, sys, tempfile
here=os.path.dirname(os.path.abspath(__file__)); tmp=tempfile.mkdtemp()
user='redshotog.'+os.environ['SERVER_ID'][:8]
key=os.path.expanduser('~/.ssh/panel_key')
def note(t,m,k='notice'): print(f"::{k} title={t}::"+str(m).replace('\n','%0A')[:3000])
def sftp(lines):
    p=subprocess.run(['sftp','-i',key,'-P','2022','-o','StrictHostKeyChecking=no','-o','ConnectTimeout=20','-b','-',user+'@p1.heavycore.in'],
        input='\n'.join(lines)+'\n',capture_output=True,text=True,timeout=900)
    if p.returncode: note('sftp',p.stderr[-800:],'error'); sys.exit(1)
    return p.stdout
def hook(t,e,tb):
    import traceback; note('crash',''.join(traceback.format_exception(t,e,tb))[-1500:],'error')
sys.excepthook=hook
def q(s): return '"'+s+'"'
sftp([f'get server.properties {tmp}/props'])
props=open(tmp+'/props').read()
level=next((l.split('=',1)[1].strip() for l in props.splitlines() if l.startswith('level-name=')),None)
if not level:
    found=[os.path.basename(x.strip().rstrip('/')) for x in sftp(['ls -1 worlds']).splitlines() if not x.startswith('sftp>') and x.strip()]
    if len(found)!=1: note('level',f'world clear nahi: {found}','error'); sys.exit(1)
    level=found[0]
w=f'worlds/{level}'
names=[os.path.basename(x.strip().rstrip('/')) for x in sftp([f'ls -1 {q(w)}']).splitlines() if not x.startswith('sftp>')]
packs=[]
if 'world_behavior_packs.json' in names:
    sftp([f'get {q(w+"/world_behavior_packs.json")} {tmp}/wbp'])
    packs=json.load(open(tmp+'/wbp'))
    sftp([f'put {tmp}/wbp {q(w+"/world_behavior_packs.json.bak")}'])
R='behavior_packs/SMP_Structures'
files=['manifest.json']+['structures/smp/'+n for n in sorted(os.listdir(here+'/structures/smp'))]
sftp([f'-mkdir {d}' for d in ['behavior_packs',R,R+'/structures',R+'/structures/smp']]+[f'put {here}/{f} {R}/{f}' for f in files])
for i,f in enumerate(files):
    sftp([f'get {R}/{f} {tmp}/v{i}'])
    if not filecmp.cmp(f'{here}/{f}',f'{tmp}/v{i}',shallow=False): note('verify',f+' mismatch','error'); sys.exit(1)
h=json.load(open(here+'/manifest.json'))['header']
packs=[p for p in packs if p['pack_id']!=h['uuid']]+[{'pack_id':h['uuid'],'version':h['version']}]
json.dump(packs,open(tmp+'/new','w'),indent=2)
sftp([f'put {tmp}/new {q(w+"/world_behavior_packs.json")}'])
hp=os.path.join(here,'..','hearts_pack'); H='behavior_packs/Hide_Hearts'
hf=['manifest.json','scripts/main.js']
sftp([f'-mkdir {H}',f'-mkdir {H}/scripts']+[f'put {hp}/{f} {H}/{f}' for f in hf])
for i,f in enumerate(hf):
    sftp([f'get {H}/{f} {tmp}/h{i}'])
    if not filecmp.cmp(f'{hp}/{f}',f'{tmp}/h{i}',shallow=False): note('verify',f+' mismatch','error'); sys.exit(1)
hh=json.load(open(hp+'/manifest.json'))['header']
packs=[p for p in packs if p['pack_id']!=hh['uuid']]+[{'pack_id':hh['uuid'],'version':hh['version']}]
json.dump(packs,open(tmp+'/new','w'),indent=2)
sftp([f'put {tmp}/new {q(w+"/world_behavior_packs.json")}'])
note('hearts',f'uploaded and verified, behavior packs={len(packs)}')
fp=os.path.join(here,'..','farm_pack'); F='behavior_packs/Smart_Farm'
ff=['manifest.json','scripts/main.js','items/farm_stick.json','recipes/farm_stick.json']
sftp([f'-mkdir {F}',f'-mkdir {F}/scripts',f'-mkdir {F}/items',f'-mkdir {F}/recipes']+[f'put {fp}/{f} {F}/{f}' for f in ff])
for i,f in enumerate(ff):
    sftp([f'get {F}/{f} {tmp}/f{i}'])
    if not filecmp.cmp(f'{fp}/{f}',f'{tmp}/f{i}',shallow=False): note('verify',f+' mismatch','error'); sys.exit(1)
fh=json.load(open(fp+'/manifest.json'))['header']
packs=[p for p in packs if p['pack_id']!=fh['uuid']]+[{'pack_id':fh['uuid'],'version':fh['version']}]
json.dump(packs,open(tmp+'/new','w'),indent=2)
sftp([f'put {tmp}/new {q(w+"/world_behavior_packs.json")}'])
note('smartfarm',f'uploaded and verified, behavior packs={len(packs)}')
bp=os.path.join(here,'..','bot_pack'); B='behavior_packs/Farm_Bots'; bf=['manifest.json','scripts/main.js']
sftp([f'-mkdir {B}',f'-mkdir {B}/scripts']+[f'put {bp}/{f} {B}/{f}' for f in bf])
for i,f in enumerate(bf):
    sftp([f'get {B}/{f} {tmp}/b{i}'])
    if not filecmp.cmp(f'{bp}/{f}',f'{tmp}/b{i}',shallow=False): note('verify',f+' mismatch','error'); sys.exit(1)
bh=json.load(open(bp+'/manifest.json'))['header']
packs=[p for p in packs if p['pack_id']!=bh['uuid']]+[{'pack_id':bh['uuid'],'version':bh['version']}]
json.dump(packs,open(tmp+'/new','w'),indent=2)
sftp([f'put {tmp}/new {q(w+"/world_behavior_packs.json")}'])
# performance settings (visuals / mob spawning wali tick-distance nahi chhedi)
perf={'server-performance-warning-threshold-ms':'0','view-distance':'16','compression-algorithm':'snappy','client-side-chunk-generation-enabled':'true','emit-server-telemetry':'false','texturepack-required':'true'}
new=[l for l in props.splitlines() if l.split('=')[0].strip() not in perf]+[f'{k}={v}' for k,v in perf.items()]
if set(new)!=set(props.splitlines()):
    open(tmp+'/old.props','w').write(props); sftp([f'put {tmp}/old.props server.properties.bak-before-perf'])
    props='\n'.join(new)+'\n'; open(tmp+'/props','w').write(props); sftp([f'put {tmp}/props server.properties'])
note('bots-and-perf',f'uploaded, behavior packs={len(packs)}, perf settings set')
def upload(src,dst):
    root=os.path.join(here,'..',src); fs=[]; ds={dst}
    for d,_,names_ in os.walk(root):
        for n in names_:
            r=os.path.relpath(os.path.join(d,n),root); fs.append(r)
            if os.path.dirname(r): ds.add(dst+'/'+os.path.dirname(r))
    sftp([f'-mkdir {d}' for d in [dst.split('/')[0]]+sorted(ds)]+[f'put {root}/{f} {dst}/{f}' for f in fs])
    for i,f in enumerate(fs):
        sftp([f'get {dst}/{f} {tmp}/e{i}'])
        if not filecmp.cmp(f'{root}/{f}',f'{tmp}/e{i}',shallow=False): note('verify',f+' mismatch','error'); sys.exit(1)
    h=json.load(open(root+'/manifest.json'))['header']; return {'pack_id':h['uuid'],'version':h['version']}
eb=upload('emote_pack','behavior_packs/Sit_Lay_Dance'); er=upload('emote_rp','resource_packs/Sit_Lay_Dance_RP')
packs=[p for p in packs if p['pack_id']!=eb['pack_id']]+[eb]
json.dump(packs,open(tmp+'/new','w'),indent=2); sftp([f'put {tmp}/new {q(w+"/world_behavior_packs.json")}'])
rp=[]
if 'world_resource_packs.json' in names:
    sftp([f'get {q(w+"/world_resource_packs.json")} {tmp}/wrp']); rp=json.load(open(tmp+'/wrp'))
    sftp([f'put {tmp}/wrp {q(w+"/world_resource_packs.json.bak")}'])
rp=[p for p in rp if p['pack_id']!=er['pack_id']]+[er]
json.dump(rp,open(tmp+'/rp','w'),indent=2); sftp([f'put {tmp}/rp {q(w+"/world_resource_packs.json")}'])
note('emotes',f'uploaded and verified, behavior packs={len(packs)} resource packs={len(rp)}')
cheat=[l.strip() for l in props.splitlines() if l.startswith('allow-cheats=')]
note('cheats-before',cheat)
if cheat!=['allow-cheats=true']:
    sftp([f'put {tmp}/props server.properties.bak-before-structures'])
    lines=[l for l in props.splitlines() if not l.startswith('allow-cheats=')]+['allow-cheats=true']
    open(tmp+'/props2','w').write('\n'.join(lines)+'\n')
    sftp([f'put {tmp}/props2 server.properties'])
note('installed',f'level={level} files={len(files)} verified, behavior packs={len(packs)}')
