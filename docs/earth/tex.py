import json,numpy as np
from PIL import Image,ImageDraw,ImageFilter
W,H=4096,2048
g=json.load(open('land.json'))
m=Image.new('L',(W,H),0);d=ImageDraw.Draw(m)
def ring(r):return [((x+180)/360*W,(90-y)/180*H) for x,y in r]
geoms=g['features'][0]['geometry'] if 'features' in g else g['geometry']
polys=geoms['coordinates'] if geoms['type']=='MultiPolygon' else [geoms['coordinates']]
for pi,p in enumerate(polys):
    if pi in (60,1345):continue
    d.polygon(ring(p[0]),fill=255)
    for h in p[1:]:d.polygon(ring(h),fill=0)
m.save('land.png')
land=np.asarray(m,dtype=np.float32)/255
rng=np.random.default_rng(7)
def noise(sc,seed):
    r=np.random.default_rng(seed);s=(H//sc,W//sc);a=r.random(s).astype(np.float32)
    return np.asarray(Image.fromarray((a*255).astype(np.uint8)).resize((W,H),Image.BICUBIC),dtype=np.float32)/255
n=0.5*noise(64,1)+0.3*noise(24,2)+0.2*noise(8,3)
lat=np.abs(np.linspace(90,-90,H))[:,None]*np.ones((1,W),np.float32)
# biome: dry (tan) near 15-35 lat, green elsewhere, ice at poles
dry=np.exp(-((lat-25)/12)**2)*(0.4+0.8*n)
green=np.array([46,110,52],np.float32);tan=np.array([176,150,96],np.float32);dk=np.array([30,80,42],np.float32)
col=green*(1-dry[...,None])+tan*dry[...,None]
col=col*(0.75+0.5*n[...,None])
col=np.where((n>0.62)[...,None]&(lat<45)[...,None],col*0.8+dk*0.2,col)
ice=np.clip((lat-66)/10,0,1)
col=col*(1-ice[...,None])+np.array([240,246,250],np.float32)*ice[...,None]
# ocean
depth=np.asarray(m.filter(ImageFilter.GaussianBlur(14)),dtype=np.float32)/255
oc=np.array([8,38,92],np.float32)*(1-depth[...,None]*0.0)+np.array([22,110,170],np.float32)*np.clip(depth[...,None]*2.2,0,1)
oc=oc*(0.9+0.2*n[...,None])
oc=oc*(1-ice[...,None]*0.9)+np.array([230,240,248],np.float32)*ice[...,None]*0.9
out=np.where(land[...,None]>0.5,col,oc)
Image.fromarray(np.clip(out,0,255).astype(np.uint8)).save('color.png')
# bump / spec
Image.fromarray((np.clip(land*0.6+n*0.4*land,0,1)*255).astype(np.uint8)).save('bump.png')
Image.fromarray(((1-land)*255).astype(np.uint8)).save('spec.png')
# clouds
c=0.55*noise(96,11)+0.3*noise(32,12)+0.15*noise(10,13)
c=np.clip((c-0.6)*3.5,0,1)
Image.fromarray((c*255).astype(np.uint8)).save('clouds.png')
print('ok')
