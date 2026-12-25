"""Vẽ khu rừng cổ tích ban đêm (web/public/scene.svg). Chạy lại: python3 scripts/draw-scene.py"""
import random, math
R=random.Random(11); W,H=1600,1000; o=[]
def P(d,fill,extra=''): o.append(f'<path d="{d}" fill="{fill}"{extra}/>')
def trunk(x,w,base,lean,col,op=1,branches=3,top=-20):
    tx=x+lean; w2=w*.55; f=w*1.1
    d=f'M{x-w/2-f:.0f} {base} C{x-w/2-f*.2:.0f} {base-18:.0f} {x-w/2:.0f} {base-60:.0f} {x-w/2+lean*.15:.0f} {base-190:.0f} C{x-w/2+lean*.4:.0f} {base*.55:.0f} {tx-w2/2:.0f} {base*.3:.0f} {tx-w2/2:.0f} {top} L{tx+w2/2:.0f} {top} C{tx+w2/2:.0f} {base*.3:.0f} {x+w/2+lean*.4:.0f} {base*.55:.0f} {x+w/2+lean*.15:.0f} {base-190:.0f} C{x+w/2:.0f} {base-60:.0f} {x+w/2+f*.3:.0f} {base-16:.0f} {x+w/2+f*1.15:.0f} {base} Z'
    o.append(f'<g fill="{col}" opacity="{op}"><path d="{d}"/>')
    for i in range(branches):
        s=R.choice([-1,1]); y=base*R.uniform(.08,.5); bx=x+lean*(1-y/base); w1=min(w,62); L=w1*R.uniform(3,6); t=w1*R.uniform(.14,.24)
        ex=bx+s*L; ey=y-L*R.uniform(.35,.8)
        o.append('<path d="'+f'M{bx:.0f} {y+t:.0f} C{bx+s*L*.35:.0f} {y+t-6:.0f} {bx+s*L*.7:.0f} {(y+ey)/2+t*.6:.0f} {ex:.0f} {ey:.0f} C{bx+s*L*.6:.0f} {(y+ey)/2-t*.6:.0f} {bx+s*L*.3:.0f} {y-t:.0f} {bx:.0f} {y-t*1.6:.0f} Z'+'"/>')
    o.append('</g>')
def canopy(y,n,r,col,op):
    d=''
    for i in range(n):
        x=W*(i+R.uniform(-.4,.4))/(n-1); rr=r*R.uniform(.7,1.35); yy=y*R.uniform(-.6,.9)
        k=abs(x-W*.44)/(W*.5); yy=yy*k**1.2-rr*.35*(1-k); d+=f'M{x-rr:.0f} {yy:.0f}a{rr:.0f} {rr*.62:.0f} 0 1 0 {2*rr:.0f} 0a{rr:.0f} {rr*.62:.0f} 0 1 0 {-2*rr:.0f} 0Z'
    P(d,col,f' opacity="{op}"')
def hill(y,a,col,seed,op=1):
    q=random.Random(seed); d=f'M0 {H} L0 {y}'; x=0
    while x<W: s=q.uniform(180,320); d+=f' q{s/2:.0f} {q.uniform(-a,a):.0f} {s:.0f} {q.uniform(-a/3,a/3):.0f}'; x+=s
    P(d+f' L{W+200} {H} Z',col,f' opacity="{op}"')
def grass(y,n,h,col,op=1):
    d=''
    for i in range(n):
        x=R.uniform(-10,W+10); hh=h*R.uniform(.5,1.3); b=R.uniform(-14,14); yy=y+R.uniform(-6,14); d+=f'M{x:.0f} {yy:.0f}q{b*.2:.1f} {-hh*.6:.0f} {b:.1f} {-hh:.0f}q{-b*.2+1:.1f} {hh*.5:.0f} {4-b:.1f} {hh:.0f}Z'
    P(d,col,f' opacity="{op}"')
def fern(x,y,s,col):
    d=''
    for a in range(-70,71,20):
        ang=math.radians(a-90); L=s*R.uniform(.8,1.1)
        for k in range(1,11):
            t=k/11; px=x+math.cos(ang)*L*t+a*.25*t*t*s/90; py=y+math.sin(ang)*L*t+abs(a)*.7*t*t*s/90; l=s*.17*(1-t)+3
            for sd in(-1,1):
                q=ang+sd*1.05; d+=f'M{px:.1f} {py:.1f}q{math.cos(q)*l*.5-2:.1f} {math.sin(q)*l*.5-3:.1f} {math.cos(q)*l:.1f} {math.sin(q)*l:.1f}q{-math.cos(q)*l*.4+2:.1f} {-math.sin(q)*l*.4+3:.1f} {-math.cos(q)*l:.1f} {-math.sin(q)*l:.1f}Z'
    P(d,col)
def shroom(x,y,s,warm=False,lean=0):
    g='capW' if warm else 'cap'; gl='glowW' if warm else 'glow'
    o.append(f'<g transform="translate({x} {y}) rotate({lean}) scale({s})"><circle r="70" cy="-34" fill="url(#{gl})"/><path d="M-6 0C-5 -14 -5 -26 -4 -36L5 -36C6 -26 6 -12 9 0Q1 4 -6 0Z" fill="#DCEFF7"/><path d="M-6 0C-5 -14 -5 -26 -4 -36L0 -36C-1 -24 -1 -12 0 2Q-4 2 -6 0Z" fill="#9FC3D6"/><path d="M-30 -33C-28 -56 -12 -68 1 -68C16 -68 30 -54 32 -33C20 -27 -18 -27 -30 -33Z" fill="url(#{g})"/><path d="M-30 -33C-18 -27 20 -27 32 -33C20 -36 -18 -36 -30 -33Z" fill="#fff" opacity=".6"/><ellipse cx="-10" cy="-53" rx="5" ry="3.4" fill="#fff" opacity=".7" transform="rotate(-28 -10 -53)"/><ellipse cx="9" cy="-57" rx="3.4" ry="2.3" fill="#fff" opacity=".6"/></g>')
def flower(x,y,s,gold=True):
    # bông hoa phát sáng ấm dọc theo nền
    c1,c2=('#F6CE7A','#E8A24E') if gold else ('#F2B8C0','#D98BA0')
    o.append(f'<g transform="translate({x} {y}) scale({s})"><circle r="46" fill="url(#bloom)"/>')
    for a in range(0,360,72): o.append(f'<ellipse cx="{math.cos(math.radians(a))*11:.1f}" cy="{math.sin(math.radians(a))*11:.1f}" rx="7" ry="11" fill="{c1}" transform="rotate({a})"/>')
    o.append(f'<circle r="6.5" fill="{c2}"/><circle r="3" fill="#FFF3D0"/></g>')
def star(x,y,r,op=1,c='#FFF6DC'):
    k=r*.16; o.append(f'<path d="M{x} {y-r}Q{x+k} {y-k} {x+r} {y}Q{x+k} {y+k} {x} {y+r}Q{x-k} {y+k} {x-r} {y}Q{x-k} {y-k} {x} {y-r}Z" fill="{c}" opacity="{op}"/>')
o.append(f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMax slice"><defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0B1627"/><stop offset=".4" stop-color="#112F49"/><stop offset=".72" stop-color="#18506E"/><stop offset="1" stop-color="#123247"/></linearGradient>
<radialGradient id="moon" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#EAF6FB" stop-opacity=".9"/><stop offset=".3" stop-color="#Bfe3f0" stop-opacity=".4"/><stop offset=".6" stop-color="#7Fc4de" stop-opacity=".12"/><stop offset="1" stop-color="#7Fc4de" stop-opacity="0"/></radialGradient>
<radialGradient id="glow"><stop offset="0" stop-color="#A9ECFF" stop-opacity=".85"/><stop offset="1" stop-color="#6FD0EC" stop-opacity="0"/></radialGradient><radialGradient id="glowW"><stop offset="0" stop-color="#FFD98A" stop-opacity=".9"/><stop offset="1" stop-color="#F0B255" stop-opacity="0"/></radialGradient>
<radialGradient id="bloom"><stop offset="0" stop-color="#FFE3A0" stop-opacity=".95"/><stop offset=".5" stop-color="#F7C978" stop-opacity=".3"/><stop offset="1" stop-color="#F7C978" stop-opacity="0"/></radialGradient>
<linearGradient id="cap" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3C93B8"/><stop offset="1" stop-color="#9DE4F6"/></linearGradient><linearGradient id="capW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C9923C"/><stop offset="1" stop-color="#F7D98F"/></linearGradient>
<linearGradient id="ray" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CFEFFB" stop-opacity=".30"/><stop offset="1" stop-color="#CFEFFB" stop-opacity="0"/></linearGradient>
<linearGradient id="mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2E6E8E" stop-opacity="0"/><stop offset=".5" stop-color="#3E89AA" stop-opacity=".4"/><stop offset="1" stop-color="#2E6E8E" stop-opacity="0"/></linearGradient>
<linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#13344C"/><stop offset="1" stop-color="#0A1D30"/></linearGradient><linearGradient id="g2" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="1000"><stop offset="0" stop-color="#0E2740"/><stop offset="1" stop-color="#081626"/></linearGradient>
<linearGradient id="path" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CFEAF5" stop-opacity=".9"/><stop offset="1" stop-color="#3F7C98" stop-opacity=".6"/></linearGradient></defs><rect width="{W}" height="{H}" fill="url(#sky)"/>''')
o.append('<circle cx="770" cy="300" r="470" fill="url(#moon)"/>')
# sao trời
for _ in range(150):
    x,y=R.uniform(0,W),R.uniform(0,760); r=R.choice([1,1,1.4,1.8,2.4]); c=R.choice(['#FFFFFF','#FFF3CC','#Dff3ff','#CfeaFf']); o.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r}" fill="{c}" opacity="{R.uniform(.35,.95):.2f}"/>')
for x,y,r in [(470,150,13),(910,110,10),(1040,230,15),(360,250,9),(1230,330,10),(650,90,8),(250,180,7),(1330,180,8)]: star(x,y,r,.95)
# rừng xa
for _ in range(26): trunk(R.uniform(-20,W+20),R.uniform(9,18),690+R.uniform(-15,15),R.uniform(-18,18),'#1C4056',.55,2)
canopy(90,18,120,'#1B3F57',.5)
o.append(f'<rect y="560" width="{W}" height="190" fill="url(#mist)"/>')
for x in [40,130,255,330,455,540,905,990,1100,1180,1290,1390,1500,1570]: trunk(x+R.uniform(-20,20),R.uniform(20,32),745+R.uniform(-8,12),R.uniform(-28,28),'#16344C',.8,3)
canopy(105,16,150,'#14304A',.6)
for a,b,c,d,op in [(640,700,250,470,.5),(700,790,620,900,.55),(720,775,960,1130,.35)]: P(f'M{a} -20 L{b} -20 L{d} 860 L{c} 860 Z','url(#ray)',f' opacity="{op}"')
hill(748,26,'#174863',3); o.append(f'<rect y="640" width="{W}" height="200" fill="url(#mist)"/>')
for x,w in [(20,58),(205,46),(395,38),(1050,40),(1235,52),(1440,60),(1585,50)]: trunk(x,w,835,R.uniform(-34,34),'#102B42',.95,4)
canopy(120,13,185,'#0F2A42',.66)
hill(812,22,'#123B54',8); P('M690 800 C740 830 640 860 700 900 C760 935 640 965 590 1000 L980 1000 C960 960 860 935 850 895 C842 862 800 835 748 800 Z','url(#path)',' opacity=".7"')
grass(822,130,30,'#123B54')
for x,y,s,w in [(505,858,.62,0),(548,866,.42,1),(1010,850,.6,1),(1046,860,.45,0),(330,850,.5,0)]: shroom(x,y,s,w)
trunk(-6,120,960,40,'url(#g2)',1,4); trunk(1560,140,965,-60,'url(#g2)',1,5)
P('M0 1000 L0 868 C120 846 260 878 400 900 C500 916 560 950 600 1000 Z','url(#g1)'); P('M960 1000 C1000 940 1090 900 1220 884 C1360 866 1500 872 1600 852 L1600 1000 Z','url(#g1)')
o.append('<g>'); grass(888,70,46,'#0C2A40'); o.append('</g>')
fern(150,900,120,'#0D2C44'); fern(1480,892,135,'#0D2C44'); fern(1290,912,80,'#133A55')
# hoa phát sáng vàng ấm dọc nền
for x,y,s in [(120,905,1.0),(250,930,.8),(430,900,.7),(560,935,.6),(760,955,.9),(930,935,.7),(1080,955,.85),(1250,930,.75),(1400,945,.9),(1520,915,.7),(70,945,.8),(680,905,.55)]: flower(x+R.uniform(-8,8),y,s)
for x,y,s,w,l in [(278,912,1.15,0,-4),(338,926,.74,1,6),(1150,928,1.2,1,5),(1090,944,.72,0,-6),(1392,906,.85,0,3)]: shroom(x,y,s,w,l)
P('M0 1000 L0 948 C200 930 380 962 520 1000 Z','#081626'); P('M1080 1000 C1240 950 1420 944 1600 934 L1600 1000 Z','#081626'); grass(972,60,40,'#081626')
# đom đóm vàng bay trong rừng
for _ in range(46):
    x,y=R.uniform(60,1540),R.uniform(300,900); r=R.choice([2,2.5,3,3.6])
    o.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r*2.4:.1f}" fill="#FFD98A" opacity="{R.uniform(.05,.14):.2f}"/><circle cx="{x:.0f}" cy="{y:.0f}" r="{r:.1f}" fill="#FFF0C0" opacity="{R.uniform(.6,.95):.2f}"/>')
o.append('</svg>'); open('web/public/scene.svg','w').write('\n'.join(o))
