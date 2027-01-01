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
    sftp([f'get worlds/level/level.dat {tmp}/level.dat'])
    raw = open(tmp+'/level.dat','rb').read()
    open(tmp+'/new.dat','wb').write(patch(raw))
    sftp([f'put {tmp}/level.dat worlds/level/level.dat.before-offhand-{int(time.time())}', f'put {tmp}/new.dat worlds/level/level.dat'])
    print('::notice title=experiments::Off-hand + Beta APIs ON. Ab server start karo.')
