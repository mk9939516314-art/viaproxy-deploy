import json, os, re, shutil, subprocess, sys, threading, time, queue, urllib.request, zipfile
sys.path.insert(0, 'structure_pack')
from enable_offhand import patch
def note(t, m, k='notice'): print(f"::{k} title={t}::" + m.replace('%', '%25').replace('\n', '%0A')[-3900:], flush=True)
import traceback
sys.excepthook = lambda t, e, tb: note('crash', ''.join(traceback.format_exception(t, e, tb))[-2000:], 'error')
ua = {'User-Agent': 'Mozilla/5.0'}
links = json.load(urllib.request.urlopen(urllib.request.Request('https://net-secondary.web.minecraft-services.net/api/v1.0/download/links', headers=ua)))
url = next(l['downloadUrl'] for l in links['result']['links'] if l['downloadType'] == 'serverBedrockLinux')
note('bds', url)
r = subprocess.run(['curl', '-fsSL', '--http1.1', '--retry', '3', '--max-time', '300', '-A', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130 Safari/537.36', '-H', 'Accept-Language: en-US', '-o', 'bds.zip', url], capture_output=True, text=True)
if r.returncode: raise RuntimeError(f'download {r.returncode} {r.stderr}')
zipfile.ZipFile('bds.zip').extractall('bds'); os.chmod('bds/bedrock_server', 0o755)
p = open('bds/server.properties').read()
for k, v in {'level-name': 'level', 'allow-cheats': 'true', 'online-mode': 'false', 'allow-list': 'false', 'content-log-console-output-enabled': 'true', 'view-distance': '8'}.items():
    p = re.sub(rf'(?m)^{k}=.*$', '', p) + f'\n{k}={v}'
open('bds/server.properties', 'w').write(p)
def run(seconds, until, on=None):
    pr = subprocess.Popen(['./bedrock_server'], cwd='bds', stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, env={**os.environ, 'LD_LIBRARY_PATH': '.'})
    q = queue.Queue(); threading.Thread(target=lambda: [q.put(l) for l in pr.stdout], daemon=True).start()
    log, end = [], time.time() + seconds
    while time.time() < end and pr.poll() is None:
        try: l = q.get(timeout=1)
        except queue.Empty: continue
        log.append(l.rstrip()); print(l, end='', flush=True)
        if on and on[0] in l: on[1](); on = None
        if until in l: break
    time.sleep(3)
    try: pr.stdin.write('stop\n'); pr.stdin.flush(); pr.wait(60)
    except Exception: pr.kill()
    return log
first = run(180, 'Server started')
if not os.path.exists('bds/worlds/level/level.dat'): note('first-start', '\n'.join(first[-40:]) + '\nworlds=' + str(os.listdir('bds/worlds') if os.path.exists('bds/worlds') else None), 'error'); sys.exit(1)
dat = 'bds/worlds/level/level.dat'
b = patch(open(dat, 'rb').read()); open(dat, 'wb').write(b)
packs = []
for src in ['farm_pack', 'bot_pack', 'hearts_pack', 'emote_pack', 'tests/farm_test']:
    m = json.load(open(src + '/manifest.json'))
    shutil.copytree(src, 'bds/behavior_packs/' + os.path.basename(src))
    packs.append({'pack_id': m['header']['uuid'], 'version': m['header']['version']})
json.dump(packs, open('bds/worlds/level/world_behavior_packs.json', 'w'))
shutil.copytree('emote_rp', 'bds/resource_packs/emote_rp')
h = json.load(open('emote_rp/manifest.json'))['header']
json.dump([{'pack_id': h['uuid'], 'version': h['version']}], open('bds/worlds/level/world_resource_packs.json', 'w'))
vlog = open('viewer.log', 'w'); procs = []
log = run(600, ' DONE', ('Server started', lambda: procs.append(subprocess.Popen(['./viewer/viewer'], stdout=vlog, stderr=subprocess.STDOUT))))
for pr in procs: pr.kill()
note('net', '\n'.join([l for l in open('bds/server.properties').read().splitlines() if re.match(r'(?i)^[a-z-]*(port|transport|net|lan|protocol|auth)[a-z0-9-]*=', l)] + [l[-150:] for l in log if re.search(r'(?i)ipv4|port|nethernet|raknet|transport', l)][:15]))
note('viewer', open('viewer.log').read()[-2500:] or 'no output')
res = [l.split('RESULT ', 1)[1] for l in log if 'RESULT ' in l]
note('results', '\n'.join(res) or 'no results')
bad = [l for l in log if re.search(r'ERROR|farm:|animation|\[Scripting\].*(Error|SmartFarm|Emote)|Version|Pack Stack', l) and 'RESULT' not in l]
note('log', '\n'.join(bad[-30:]) or 'clean')
