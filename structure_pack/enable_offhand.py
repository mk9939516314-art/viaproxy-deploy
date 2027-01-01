# level.dat mein Off-hand Parity + Beta APIs experiments on karta hai. SERVER BAND HONA CHAHIYE.
import io, os, struct, subprocess, sys, tempfile, time
import nbtlib
def patch(raw):
    ver, n = struct.unpack('<ii', raw[:8])
    f = nbtlib.File.parse(io.BytesIO(raw[8:8+n]), byteorder='little')
    ex = f.get('experiments', nbtlib.Compound())
    for k in ('offhand_parity', 'gametest', 'experiments_ever_used', 'saved_with_toggled_experiments'):
        ex[k] = nbtlib.Byte(1)
    f['experiments'] = ex
    out = io.BytesIO(); f.write(out, byteorder='little'); b = out.getvalue()
    return struct.pack('<ii', ver, len(b)) + b
if __name__ == '__main__':
    tmp = tempfile.mkdtemp(); user = 'redshotog.' + os.environ['SERVER_ID'][:8]
    def sftp(lines):
        subprocess.run(['sftp','-i',os.path.expanduser('~/.ssh/panel_key'),'-P','2022','-o','StrictHostKeyChecking=no','-b','-',user+'@p1.heavycore.in'],
            input='\n'.join(lines)+'\n', text=True, check=True, timeout=600)
    # 1) poori world ka backup; fail hua to aage nahi badhega
    import tarfile, filecmp
    ts = int(time.time()); os.makedirs('backup', exist_ok=True); arc = f'backup/level-{ts}.tar.gz'
    sftp([f'get -r worlds/level {tmp}/world'])
    assert os.path.getsize(tmp+'/world/level.dat') > 8 and os.listdir(tmp+'/world/db'), 'backup adhoora'
    with tarfile.open(arc, 'w:gz') as t: t.add(tmp+'/world', 'level')
    sftp(['-mkdir backups', f'put {arc} backups/level-{ts}.tar.gz', f'get backups/level-{ts}.tar.gz {tmp}/check.tgz'])
    assert filecmp.cmp(arc, tmp+'/check.tgz', shallow=False), 'server backup mismatch'
    print(f'::notice title=backup::backups/level-{ts}.tar.gz ({os.path.getsize(arc)//1048576} MB) verified')
    # 2) experiments
    sftp([f'get worlds/level/level.dat {tmp}/level.dat'])
    raw = open(tmp+'/level.dat','rb').read()
    open(tmp+'/new.dat','wb').write(patch(raw))
    sftp([f'put {tmp}/level.dat worlds/level/level.dat.before-offhand-{int(time.time())}', f'put {tmp}/new.dat worlds/level/level.dat'])
    sftp([f'get worlds/level/level.dat {tmp}/after.dat'])
    assert filecmp.cmp(tmp+'/new.dat', tmp+'/after.dat', shallow=False), 'level.dat verify fail'
    print('::notice title=experiments::Off-hand + Beta APIs ON. Ab server start karo.')
