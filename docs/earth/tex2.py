import json,numpy as np
from PIL import Image,ImageDraw,ImageFilter
W,H=4096,2048
m=Image.open('land.png').convert('L')  # 4096x2048 mask already (poly fix applied)
land=np.asarray(m,dtype=np.float32)/255
def fbm(seed,scales,w):
    out=np.zeros((H,W),np.float32)
    for k,(sc,wt) in enumerate(zip(scales,w)):
        r=np.random.default_rng(seed*100+k);a=r.random((max(2,H//sc),max(2,W//sc))).astype(np.float32)
        # tile horizontally smooth via wrap pad
        im=Image.fromarray((a*255).astype(np.uint8)).resize((W,H),Image.BICUBIC)
        out+=wt*np.asarray(im,dtype=np.float32)/255
    return out/sum(w)
lat=np.abs(np.linspace(90,-90,H))[:,None]*np.ones((1,W),np.float32)
elev0=fbm(1,[256,96,40,16,6],[.35,.3,.2,.1,.05])
ridge=1-np.abs(2*fbm(2,[96,40,14,6],[.4,.3,.2,.1])-1)
belt=np.clip((fbm(3,[300,120],[.6,.4])-.5)*4,0,1)
elev=land*(0.25+0.45*elev0+0.55*belt*ridge)
moist=fbm(4,[200,80,30,10],[.4,.3,.2,.1])
# hillshade
e=np.asarray(Image.fromarray((np.clip(elev,0,1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)),dtype=np.float32)/255
gy,gx=np.gradient(e)
shade=np.clip(1.0+ (-gx*0.9-gy*0.9)*14,0.65,1.3)
tropic=np.exp(-(lat/18.0)**2)
desert=np.exp(-((lat-25)/12.0)**2)*np.clip(1.9-moist*2.0,0,1)
forest_c=np.array([27,84,40],np.float32);grass_c=np.array([86,128,52],np.float32);sand_c=np.array([201,170,112],np.float32);rock_c=np.array([112,98,84],np.float32);tund_c=np.array([120,128,104],np.float32);jung_c=np.array([20,92,44],np.float32)
base=grass_c*(1-moist[...,None])+forest_c*moist[...,None]
base=base*(1-tropic[...,None]*.5)+jung_c*(tropic[...,None]*.5)*np.clip(moist[...,None]*1.6,0,1)+ base*(tropic[...,None]*.5)*(moist[...,None]<=.0)
base=base*(1-desert[...,None])+sand_c*desert[...,None]
hi=np.clip((elev-.55)*3,0,1)
base=base*(1-hi[...,None]*.7)+rock_c*hi[...,None]*.7
tu=np.clip((lat-56)/10,0,1);base=base*(1-tu[...,None])+tund_c*tu[...,None]
snow=np.clip(((lat-68)/6)+np.clip((elev-.72)*6,0,1)*np.clip((lat-20)/30,0,1),0,1)
base=base*(1-snow[...,None])+np.array([238,244,248],np.float32)*snow[...,None]
base=1.18*base*shade[...,None]*(0.92+0.16*fbm(5,[4,2],[.6,.4])[...,None])
# ocean
dist=np.asarray(m.filter(ImageFilter.GaussianBlur(7)),dtype=np.float32)/255
shallow=np.clip(dist*1.9,0,1)
deep=np.array([4,24,66],np.float32);mid=np.array([10,62,120],np.float32);shl=np.array([36,150,170],np.float32)
oc=deep*(1-shallow[...,None])+shl*shallow[...,None]
oc=oc*(0.85+0.3*fbm(6,[128,48,16],[.4,.4,.2])[...,None])
icesea=np.clip((lat-72)/6,0,1);oc=oc*(1-icesea[...,None]*.85)+np.array([225,236,244],np.float32)*icesea[...,None]*.85
out=np.where(land[...,None]>0.5,base,oc)
# antialias coast: blend by blurred mask
a=np.asarray(m.filter(ImageFilter.GaussianBlur(0.8)),dtype=np.float32)[...,None]/255
out=base*a+oc*(1-a)
Image.fromarray(np.clip(out,0,255).astype(np.uint8)).save('color.png')
Image.fromarray((np.clip(elev,0,1)*255).astype(np.uint8)).save('bump.png')
# clouds: warped fbm, thin and detailed
wx=fbm(7,[200,80],[.5,.5]);wy=fbm(8,[200,80],[.5,.5])
c=fbm(9,[160,64,26,10,4],[.3,.3,.22,.12,.06])
sh=int(30)
c=np.roll(c,sh,axis=1)*0.0+c
c=np.clip((c-0.56)*3.2,0,1)**1.4
jet=np.exp(-((lat-8)/6.0)**2)*.35+np.exp(-((lat-55)/12.0)**2)*.25
c=np.clip(c*(0.85+jet),0,1)
Image.fromarray((c*255).astype(np.uint8)).save('clouds.png')
print('ok')
