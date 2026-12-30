import numpy as np
def load(fn):
    T=open(fn).read().split(); i=0; names=[];par=[];off=[];ch=[];st=[];end=False
    while T[i]!='MOTION':
        t=T[i]
        if t in('ROOT','JOINT'): names.append(T[i+1]);par.append(st[-1] if st else -1);off.append(None);ch.append([]);cur=len(names)-1;i+=2;end=False
        elif t=='End': end=True;i+=2
        elif t=='{': st.append(st[-1] if end else len(names)-1);i+=1
        elif t=='}': st.pop();i+=1;end=False
        elif t=='OFFSET':
            if not end: off[-1]=[float(x) for x in T[i+1:i+4]]
            i+=4
        elif t=='CHANNELS': n=int(T[i+1]);ch[-1]=T[i+2:i+2+n];i+=2+n
        else:i+=1
    n=int(T[i+2]);ft=float(T[i+5]);d=np.array(T[i+6:],float).reshape(n,-1)
    off=np.array(off);J=len(names);L=np.tile(np.eye(3),(n,J,1,1));P=np.tile(off,(n,1,1));c=0
    def R(a,x):
        x=np.radians(x);C,S=np.cos(x),np.sin(x);m=np.zeros((n,3,3));m[:,a,a]=1;b,e=(a+1)%3,(a+2)%3;m[:,b,b]=C;m[:,e,e]=C;m[:,b,e]=-S;m[:,e,b]=S;return m
    for j in range(J):
        for k in ch[j]:
            v=d[:,c];c+=1;a='XYZ'.index(k[0])
            if 'pos' in k:P[:,j,a]=v
            else:L[:,j]=L[:,j]@R(a,v)
    W=L.copy();X=P.copy()
    for j in range(J):
        p=par[j]
        if p>=0:W[:,j]=W[:,p]@L[:,j];X[:,j]=X[:,p]+np.einsum('nab,nb->na',W[:,p],P[:,j])
    return dict(names=names,par=par,off=off,W=W,X=X/100,ft=ft,n=n)
