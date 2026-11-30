import math, json, sys
P0,P1,P2=(10,56),(22,26),(56,10)
def spine(t):
    x=(1-t)**2*P0[0]+2*(1-t)*t*P1[0]+t*t*P2[0]
    y=(1-t)**2*P0[1]+2*(1-t)*t*P1[1]+t*t*P2[1]
    dx=2*(1-t)*(P1[0]-P0[0])+2*t*(P2[0]-P1[0])
    dy=2*(1-t)*(P1[1]-P0[1])+2*t*(P2[1]-P1[1])
    L=math.hypot(dx,dy); return (x,y),(-dy/L,dx/L)
def width(t):
    base=9.6+4.6*t+7*max(0,t-0.5)  # half width
    if t<0.08: base*=math.sqrt(max(t,0.0)/0.08)*0.8+0.2
    if t>0.9: base*=math.sqrt(max(0,(1-t))/0.1)*0.85+0.15
    return base
def pt(t,o):
    (x,y),(nx,ny)=spine(t); return (x+nx*o,y+ny*o)
def band(t0,t1,lo,hi,N=40,ruffle=None,taper=(0,0)):
    """lo/hi: functions t->offset (in units of half width, -1..1)"""
    a=[];b=[]
    for i in range(N+1):
        t=t0+(t1-t0)*i/N; w=width(t)
        ol=lo(t)*w; oh=hi(t)*w
        k=1
        if taper[1] and t>t1-taper[1]: k=min(k,max(0,(t1-t)/taper[1])**0.6)
        if taper[0] and t<t0+taper[0]: k=min(k,max(0,(t-t0)/taper[0])**0.6)
        if k<1:
            m=(ol+oh)/2; ol=m+(ol-m)*k; oh=m+(oh-m)*k
        if ruffle: 
            r=ruffle(t); ol-=r; oh+=r
        a.append(pt(t,oh)); b.append(pt(t,ol))
    pts=a+b[::-1]
    return 'M'+' '.join(f'{x:.1f} {y:.1f}' for x,y in pts)+'Z'
def ruf(t,amp=1.6,f=7,start=0.5):
    if t<start: return 0
    k=min(1,(t-start)/0.12)
    return amp*k*abs(math.sin(t*f*math.pi))
out={}
# whole silhouette
out['SIL']=band(0,1,lambda t:-1,lambda t:1,80,lambda t:ruf(t))
# outer leaves (back)
out['LEAF_L']=band(0.38,1,lambda t:-1,lambda t:0.15,60,lambda t:ruf(t))
out['LEAF_R']=band(0.38,1,lambda t:-0.15,lambda t:1,60,lambda t:ruf(t,1.6,7.6))
# middle leaf (front), slightly shorter
out['LEAF_M']=band(0.45,0.97,lambda t:-0.5,lambda t:0.5,50,lambda t:ruf(t,1.3,8.4,0.55))
# ribs (stems): cream, taper toward tip
def rib(c,half,t1):
    return band(0,t1,lambda t:c-half*(1-0.6*t/t1)*min(1,(t1-t)/0.08)**0.5,lambda t:c+half*(1-0.6*t/t1)*min(1,(t1-t)/0.08)**0.5,40)
out['RIB_L']=rib(-0.62,0.36,0.66)
out['RIB_R']=rib(0.62,0.36,0.68)
out['RIB_M']=rib(0,0.4,0.72)
# paste between ribs and on edges (wavy)
def wav(c,amp,f,ph): return lambda t:c+amp*math.sin(t*f+ph)
out['PASTE_EDGE_L']=band(0,0.8,lambda t:-1.02,wav(-0.8,0.07,23,0),50,None,(0,0.12))
out['PASTE_EDGE_R']=band(0,0.82,wav(0.8,0.07,19,1),lambda t:1.02,50,None,(0,0.12))
out['PASTE_GAP_L']=band(0.04,0.82,wav(-0.38,0.06,21,0.5),wav(-0.17,0.07,17,2),50,None,(0.05,0.14))
out['PASTE_GAP_R']=band(0.04,0.84,wav(0.17,0.07,18,1),wav(0.38,0.06,22,0),50,None,(0.05,0.14))
# paste collar where stems meet leaves
out['SMEAR_L']=band(0.56,0.86,wav(-0.95,0.1,30,0),wav(-0.55,0.15,26,1),30,None,(0.08,0.1))
out['SMEAR_R']=band(0.58,0.88,wav(0.55,0.15,24,0),wav(0.95,0.1,31,2),30,None,(0.08,0.1))
out['VEIN']=band(0.5,0.95,lambda t:-0.05,lambda t:0.05,20,None,(0.1,0.1))
json.dump(out,open(sys.argv[1],'w'),indent=0)
print({k:len(v) for k,v in out.items()})
