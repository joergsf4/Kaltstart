#!/usr/bin/env python3
"""Rechnet BVH-Aufnahmen auf das Skelett aus src/zombie.js um und schreibt public/mocap.json.
Aufruf: python3 tools/mocap.py <Ordner des geklonten Bandai-Namco-Research-Motiondataset>
Quelle: Bandai Namco Research Inc., CC BY-NC 4.0. Braucht numpy."""
import sys, os, json, glob, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bvh import load
J = dict(pelvis=[0,.98,0],spine=[0,1.12,0],chest=[0,1.3,0],head=[0,1.53,0],uaL=[.185,1.44,0],faL=[.375,1.215,0],uaR=[-.185,1.44,0],faR=[-.375,1.215,0],thL=[.095,.93,0],shL=[.105,.5,.01],ftL=[.11,.09,-.01],thR=[-.095,.93,0],shR=[-.105,.5,.01],ftR=[-.11,.09,-.01])
PAR = dict(spine='pelvis',chest='spine',head='chest',uaL='chest',faL='uaL',uaR='chest',faR='uaR',thL='pelvis',shL='thL',ftL='shL',thR='pelvis',shR='thR',ftR='shR')
NAMES = list(J); J = {k: np.array(v, float) for k, v in J.items()}
nz = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def basis(x, y):  # y bleibt, x wird senkrecht dazu gestellt
    y = nz(y); x = nz(x - y * (x * y).sum(-1, keepdims=True)); return np.stack([x, y, np.cross(x, y)], -1)
def between(a, b):  # kürzeste Drehung a -> b
    a = np.broadcast_to(a, b.shape); v = np.cross(a, b); c = (a * b).sum(-1)[:, None, None]; K = np.zeros((len(b), 3, 3)); K[:,0,1]=-v[:,2];K[:,0,2]=v[:,1];K[:,1,0]=v[:,2];K[:,1,2]=-v[:,0];K[:,2,0]=-v[:,1];K[:,2,1]=v[:,0]
    return np.eye(3) + K + K @ K / np.maximum(1 + c, 1e-6)
def quat(R):
    w = np.sqrt(np.maximum(0, 1+R[:,0,0]+R[:,1,1]+R[:,2,2]))/2; x = np.sqrt(np.maximum(0, 1+R[:,0,0]-R[:,1,1]-R[:,2,2]))/2; y = np.sqrt(np.maximum(0, 1-R[:,0,0]+R[:,1,1]-R[:,2,2]))/2; z = np.sqrt(np.maximum(0, 1-R[:,0,0]-R[:,1,1]+R[:,2,2]))/2
    q = np.stack([np.copysign(x, R[:,2,1]-R[:,1,2]), np.copysign(y, R[:,0,2]-R[:,2,0]), np.copysign(z, R[:,1,0]-R[:,0,1]), w], -1); q = nz(q)
    for i in range(1, len(q)):
        if (q[i] * q[i-1]).sum() < 0: q[i] = -q[i]
    return q
def rotq(q, v):
    u, w = q[..., :3], q[..., 3:]; t = 2 * np.cross(u, v); return v + w * t + np.cross(u, t)
def mulq(a, b):
    ax, bx = a[..., :3], b[..., :3]; return np.concatenate([a[...,3:]*bx+b[...,3:]*ax+np.cross(ax,bx), a[...,3:]*b[...,3:]-(ax*bx).sum(-1,keepdims=True)], -1)
def low(x, k):
    k = int(k) | 1; h = np.hanning(k + 2)[1:-1]; h /= h.sum(); p = np.pad(x, [(k//2, k//2)] + [(0,0)]*(x.ndim-1), 'edge'); return np.apply_along_axis(lambda c: np.convolve(c, h, 'valid'), 0, p)
def convert(fn, smoothHead=31):
    m = load(fn); N = m['names'].index; X = m['X']; W = m['W']; P = lambda n: X[:, N(n)]
    lat = P('UpperLeg_L') - P('UpperLeg_R') + P('UpperArm_L') - P('UpperArm_R'); yaw = low(np.unwrap(np.arctan2(-lat[:,2], lat[:,0]))[:,None], smoothHead)[:,0]
    c, s = np.cos(yaw), np.sin(yaw); Y = np.zeros((m['n'],3,3)); Y[:,0,0]=c;Y[:,0,2]=-s;Y[:,1,1]=1;Y[:,2,0]=s;Y[:,2,2]=c  # Blickrichtung herausdrehen
    X = np.einsum('nab,njb->nja', Y, X); HW = Y @ W[:, N('Head')]; G = {}
    G['pelvis'] = basis(P2 := X[:,N('UpperLeg_L')]-X[:,N('UpperLeg_R')], X[:,N('Spine')]-(X[:,N('UpperLeg_L')]+X[:,N('UpperLeg_R')])/2)
    G['chest'] = basis(X[:,N('UpperArm_L')]-X[:,N('UpperArm_R')], X[:,N('Neck')]-X[:,N('Chest')]); G['spine'] = basis(P2+nz(X[:,N('UpperArm_L')]-X[:,N('UpperArm_R')])*.13, X[:,N('Chest')]-X[:,N('Spine')])
    G['head'] = np.stack([HW[:,:,2], HW[:,:,0], HW[:,:,1]], -1)
    for S in 'LR':
        rest = nz(J['fa'+S]-J['ua'+S]); d = nz(X[:,N('LowerArm_'+S)]-X[:,N('UpperArm_'+S)]); C = G['chest']; G['ua'+S] = C @ between(rest, np.einsum('nba,nb->na', C, d))
        hand = np.array([.545,1.01,.02]) * ([1,1,1] if S=='L' else [-1,1,1]); rest = nz(hand-J['fa'+S]); d = nz(X[:,N('Hand_'+S)]-X[:,N('LowerArm_'+S)]); C = G['ua'+S]; G['fa'+S] = C @ between(rest, np.einsum('nba,nb->na', C, d))
        px = G['pelvis'][:,:,0]; G['th'+S] = basis(px, X[:,N('UpperLeg_'+S)]-X[:,N('LowerLeg_'+S)]); G['sh'+S] = basis(px, X[:,N('LowerLeg_'+S)]-X[:,N('Foot_'+S)])
        t = nz(X[:,N('Toes_'+S)]-X[:,N('Foot_'+S)]); y = X[:,N('Foot_'+S),1]; st = y < np.percentile(y, 25); p0 = np.median(np.arcsin(-t[st,1])); p = np.arcsin(np.clip(-t[:,1],-1,1))-p0; h = np.arctan2(t[:,0], t[:,2])
        cp,sp,ch,sh = np.cos(p),np.sin(p),np.cos(h),np.sin(h); F = np.zeros_like(Y); F[:,0]=np.stack([ch,sh*sp,sh*cp],-1);F[:,1]=np.stack([0*p,cp,-sp],-1);F[:,2]=np.stack([-sh,ch*sp,ch*cp],-1); G['ft'+S] = F
    Q = np.stack([quat(np.swapaxes(G[PAR[n]],1,2) @ G[n] if n in PAR else G[n]) for n in NAMES], 1); hip = X[:, N('Hips')]; return Q, hip, X[:, N('Foot_L'),2]-X[:, N('Foot_R'),2]
def fk(Q):
    O, G = {}, {}
    for i, n in enumerate(NAMES):
        if n in PAR: p = PAR[n]; G[n] = mulq(G[p], Q[:,i]); O[n] = O[p] + rotq(G[p], np.broadcast_to(J[n]-J[p], (len(Q),3)))
        else: G[n] = Q[:,i]; O[n] = np.zeros((len(Q),3))
    foot = {}
    for S in 'LR': foot[S] = (O['ft'+S]-[0,.09,0], O['ft'+S]+rotq(G['ft'+S], np.broadcast_to(np.array([0,-.075,.14]),(len(Q),3))), O['ft'+S]+rotq(G['ft'+S], np.broadcast_to(np.array([0,-.09,-.03]),(len(Q),3))))
    return O, G, foot
def ground(Q):  # Beckenhöhe so, dass der tiefere Fuß aufsteht
    _, _, f = fk(Q); return -np.minimum(np.minimum(f['L'][1][:,1], f['L'][2][:,1]), np.minimum(f['R'][1][:,1], f['R'][2][:,1]))
def blend(a, b, w):
    b = np.where((a*b).sum(-1,keepdims=True) < 0, -b, b); return nz(a*(1-w)+b*w)
def cont(Q):
    for i in range(1, len(Q)): Q[i] = np.where((Q[i]*Q[i-1]).sum(-1,keepdims=True) < 0, -Q[i], Q[i])
    return Q
def resample(A, n, loop):
    L = len(A); t = np.arange(n) * L / n if loop else np.linspace(0, L-1, n); i = t.astype(int); f = (t-i).reshape(-1, *[1]*(A.ndim-1)); b = A[(i+1) % L] if loop else A[np.minimum(i+1, L-1)]; return (blend(A[i], b, f) if A.ndim == 3 else A[i]*(1-f)+b*f)
def walk(fn, n=32):
    Q, hip, rel = convert(fn); rel = low((rel-rel.mean())[:,None], 5)[:,0]; up = [i for i in range(1,len(rel)) if rel[i-1] < 0 <= rel[i]]; best = None
    for a, b in zip(up, up[1:]):
        if b-a < 14 or b+6 >= len(Q) or a < 6: continue
        e = np.abs(np.abs((Q[a-3:a+4]*Q[b-3:b+4]).sum(-1))-1).sum(); best = min(best or (1e9,), (e, a, b))
    e, a, b = best; k = max(4, (b-a)//5); C = Q[a:b].copy()
    for i in range(k): w = (i+1)/(k+1); C[len(C)-k+i] = blend(Q[b-k+i], Q[a-k+i], w) if a >= k else blend(Q[b-k+i], Q[a], w**3)
    C = resample(cont(C), n, True); y = ground(C); y = (np.roll(y,1)+2*y+np.roll(y,-1))/4; _, _, f = fk(C); L, R = f['L'], f['R']; d = np.zeros(n)
    for i in range(n):  # Vortrieb = Rückwärtsweg des Standfußes
        j = (i+1) % n; F = L if min(L[1][i,1],L[2][i,1]) < min(R[1][i,1],R[2][i,1]) else R; d[i] = F[0][i,2]-F[0][j,2]
    d = np.maximum(d, 0); d = (np.roll(d,1)+2*d+np.roll(d,-1))/4; sx = hip[a:b,0]-low(hip[:,[0]], 2*(b-a))[a:b,0]; return dict(q=C, y=y, x=resample(sx-sx.mean(), n, True)*0+np.clip(resample(sx-sx.mean(), n, True),-.07,.07), d=d, stride=float(d.sum()), sec=(b-a)/30, src=os.path.basename(fn)[:-4])
def shot(fn, a, b, n=28):
    Q, hip, _ = convert(fn, 61); C = resample(cont(Q[a:b].copy()), n, False); y = ground(C); return dict(q=C, y=y, x=np.zeros(n), src=os.path.basename(fn)[:-4])
CLIPS = dict(
  walk=dict(old='1_walk_old_001', tired='1_walk_tired_001', exhausted='2_walk_exhausted_001', elderly='2_walk_elderly_001', giant='1_walk_giant_001', sad='1_walk_sad_001', chimpira='1_walk_chimpira_001'),
  attack=dict(punch=('1_punch_normal_002', 81, 128), slash=('1_slash_normal_001', 180, 230)))
if __name__ == '__main__':
    root = sys.argv[1]; F = {os.path.basename(p)[:-4].replace('dataset-',''): p for p in glob.glob(root+'/dataset/*/data/*.bvh')}; out = dict(bones=NAMES, clips={}); raw = {}
    for k, f in CLIPS['walk'].items(): raw[k] = walk(F[f])
    for k, (f, a, b) in CLIPS['attack'].items(): raw[k] = shot(F[f], a, b)
    r = lambda a, k: [round(float(v), k) for v in np.asarray(a).ravel()]
    for k, c in raw.items():
        out['clips'][k] = dict(n=len(c['q']), src=c['src'], q=[int(round(v*32767)) for v in c['q'].ravel()], y=r(c['y'],4), x=r(c['x'],4)); 
        if 'd' in c: out['clips'][k].update(d=r(c['d'],4), stride=round(c['stride'],3), sec=round(c['sec'],2))
        print(k, c['src'], 'n', len(c['q']), 'Becken %.2f-%.2f' % (c['y'].min(), c['y'].max()), 'Schritt %.2f m in %.2f s' % (c.get('stride',0), c.get('sec',0)))
    p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/mocap.json'); json.dump(out, open(p,'w'), separators=(',',':')); print(os.path.getsize(p)//1024, 'KB')
