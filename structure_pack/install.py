import json, os, sys, time, urllib.request, urllib.parse, urllib.error
base=os.environ['PANEL_URL'].rstrip('/'); key=os.environ['PANEL_KEY']
api=f"{base}/api/client/servers/{os.environ['SERVER_ID']}"
def req(path, data=None, query=None, method=None, ctype='application/octet-stream'):
    url=api+path+('?'+urllib.parse.urlencode(query) if query else '')
    h={'Authorization':f'Bearer {key}','Accept':'application/json','User-Agent':'curl/8','Content-Type':ctype}
    for attempt in range(8):
        try:
            r=urllib.request.urlopen(urllib.request.Request(url,data=data,headers=h,method=method),timeout=60); return r.status,r.read()
        except urllib.error.HTTPError as e:
            code,body=e.code,e.read()
            if attempt<7 and (code>=500 or b'Just a moment' in body): time.sleep(20); continue
            return code,body
        except Exception as e:
            if attempt<7: time.sleep(20); continue
            return 0,str(e).encode()
def die(m): print('::error title=install::'+str(m).replace('\n',' ')[:600]); sys.exit(1)
def read(p): return req('/files/contents',query={'file':p})
def write(p,b):
    c,body=req('/files/write',data=b,query={'file':p},method='POST')
    print(p,c)
    if c not in (200,204): die(f"write failed {p} {c}: {body[:200]}")
c,props=read('/server.properties')
if c!=200: die(f'cannot read server.properties: {c} {props[:200]}')
level=next(l.split('=',1)[1].strip() for l in props.decode().splitlines() if l.startswith('level-name='))
here=os.path.dirname(os.path.abspath(__file__))
for f in ['manifest.json']+['structures/smp/'+n for n in sorted(os.listdir(here+'/structures/smp'))]:
    write('/behavior_packs/SMP_Structures/'+f, open(here+'/'+f,'rb').read())
h=json.load(open(here+'/manifest.json'))['header']
wp=f'/worlds/{level}/world_behavior_packs.json'
c,old=read(wp)
if c==200:
    packs=json.loads(old); write(wp+'.bak',old)
elif c==404: packs=[]
else: die(f'cannot read {wp} ({c}), not overwriting')
packs=[p for p in packs if p['pack_id']!=h['uuid']]+[{'pack_id':h['uuid'],'version':h['version']}]
write(wp,json.dumps(packs,indent=2).encode())
text=props.decode()
cheat=[l.strip() for l in text.splitlines() if l.startswith('allow-cheats=')]
print('::notice title=cheats-before::',cheat)
if cheat!=['allow-cheats=true']:
    write('/server.properties.bak-before-structures',props)
    lines=[l for l in text.splitlines() if not l.startswith('allow-cheats=')]+['allow-cheats=true']
    write('/server.properties',('\n'.join(lines)+'\n').encode())
print('::notice title=installed::level',level,'packs',len(packs))
