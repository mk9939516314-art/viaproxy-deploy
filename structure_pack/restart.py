import asyncio, json, os, re, time, websockets
exec(open(os.path.join(os.path.dirname(__file__),'install.py')).read().split("c,props=read(")[0])
J='application/json'
def post(p,d): return req(p,data=json.dumps(d).encode(),method='POST',ctype=J)[0]
def state(): return json.loads(req('/resources')[1])['attributes']['current_state']
def note(t,m): print(f"::notice title={t}::"+m.replace('\n','%0A')[:3900])
async def console(seconds, command=None):
    d=json.loads(req('/websocket')[1])['data']; out=[]
    async with websockets.connect(d['socket'],origin=base) as ws:
        await ws.send(json.dumps({'event':'auth','args':[d['token']]})); await asyncio.sleep(2)
        if command: post('/command',{'command':command})
        else: await ws.send(json.dumps({'event':'send logs','args':[None]}))
        end=time.time()+seconds
        while time.time()<end:
            try: m=json.loads(await asyncio.wait_for(ws.recv(),3))
            except asyncio.TimeoutError: continue
            if m['event'] in ('console output','daemon message','daemon error'):
                out.append(re.sub(r'\x1b\[[0-9;]*m','',' '.join(m.get('args',[])))[:220])
    return '\n'.join(out)
if state()=='running':
    out=asyncio.run(console(8,'list')); note('list',out[-1000:])
    n=re.search(r'There are (\d+)/\d+ players',out)
    if (not n or int(n.group(1))>0) and os.environ.get('FORCE')!='true':
        note('restart','SKIPPED: players online or count unknown'); raise SystemExit(0)
post('/power',{'signal':'stop'})
for i in range(30):
    time.sleep(3)
    if state()=='offline': break
post('/power',{'signal':'start'})
time.sleep(5)
out=asyncio.run(console(90))
note('boot','\n'.join(l for l in out.split('\n') if re.search(r'Pack|SMP|ERROR|WARN|Server started|Version|structure',l,re.I))[-3800:])
note('state',state())
