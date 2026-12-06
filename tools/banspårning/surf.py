import sys, json, numpy as np
from PIL import Image
IMG={'tam':'467c971a','ran':'484dcee1','pih':'18afcfa1','kou':'942af220','aka':'3e7e1d5a','jou':'6727e3b1','hyv':'d274c417','vir':'f60280af','vil':'d4b12732','pie':'1430f48f','kar':'ab446bdb','hei':'1c54b839'}
def feats(k, key='main'):
    a=np.asarray(Image.open('/mnt/user-data/uploads/%s-image.jpg'%IMG[k]).convert('RGB')).astype(float)
    R,G,B=a[...,0],a[...,1],a[...,2]
    mark=((B>R+25)&(B>G+10))|((R>150)&(G<100)&(B<100))
    P=np.array(json.load(open(f'/tmp/trk/{k}_out.json'))[key]['pts']); H,W=R.shape; out=[]
    for p in P:
        x,y=int(round(p[0])),int(round(p[1])); r=4
        win=a[max(0,y-r):y+r+1,max(0,x-r):x+r+1].reshape(-1,3); m=mark[max(0,y-r):y+r+1,max(0,x-r):x+r+1].reshape(-1)
        win=win[~m]
        if len(win)<5: out.append((np.nan,np.nan)); continue
        mu=win.mean(0); out.append((mu[0]-mu[2], mu.mean()))
    return np.array(out)
if __name__=='__main__':
    for k in IMG:
        f=feats(k); w=f[:,0]; b=f[:,1]; ok=~np.isnan(w)
        h=np.histogram(w[ok],bins=[-30,0,5,10,15,20,25,30,40,60])[0]
        print(k, 'warm pct', np.percentile(w[ok],[10,25,50,75,90]).round(1), 'bright med', np.nanmedian(b).round(0), h)
