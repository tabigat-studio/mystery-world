# Текстура Земли для заставки: снимок NASA Blue Marble (public domain) + рельеф + процедурные облака.
# Источники: npm pack three-globe -> package/example/img/{earth-blue-marble.jpg,earth-topology.png}
# Запуск: python3 bm.py <папка img> <выход.jpg>
import sys, numpy as np
from PIL import Image, ImageFilter
src, out = sys.argv[1], sys.argv[2]
W, H = 2048, 1024
base = np.asarray(Image.open(src+'/earth-blue-marble.jpg').convert('RGB').resize((W,H), Image.LANCZOS), np.float32)/255
topo = np.asarray(Image.open(src+'/earth-topology.png').convert('L').resize((W,H), Image.LANCZOS), np.float32)/255
# рельеф: свет с северо-запада
gy, gx = np.gradient(topo)
base *= np.clip(1 + (gx + gy)*5.0, .72, 1.32)[..., None]
# чуть ярче и живее, океан менее чёрный
ocean = ((base[...,2] > base[...,1]*1.15) & (topo < .02)).astype(np.float32)[...,None]
base = np.power(np.clip(base,0,1), .86)
base = base*(1-ocean) + (base*np.array([1.0,1.14,1.16])+np.array([.004,.024,.045]))*ocean

# бесшовный 3D-шум на сфере
rng = np.random.default_rng(7)
N = 64
G = rng.random((N,N,N), np.float32)
def noise(x,y,z):
    xi,yi,zi = (np.floor(v).astype(np.int32) for v in (x,y,z))
    fx,fy,fz = x-xi, y-yi, z-zi
    fx,fy,fz = (f*f*(3-2*f) for f in (fx,fy,fz))
    r = 0
    for dx in (0,1):
        for dy in (0,1):
            for dz in (0,1):
                w = (fx if dx else 1-fx)*(fy if dy else 1-fy)*(fz if dz else 1-fz)
                r = r + w*G[(xi+dx)%N,(yi+dy)%N,(zi+dz)%N]
    return r.astype(np.float32)
def fbm(x,y,z,o=6):
    s,a,f,t = 0,.5,1,0
    for i in range(o):
        s = s + a*noise(x*f+i*17.3, y*f+i*5.1, z*f+i*9.7); t += a; a *= .55; f *= 2.03
    return s/t
lon = (np.arange(W)/W*2*np.pi - np.pi).astype(np.float32)
lat = (np.pi/2 - (np.arange(H)+.5)/H*np.pi).astype(np.float32)
lon, lat = np.meshgrid(lon, lat)
X,Y,Z = np.cos(lat)*np.cos(lon), np.sin(lat)*1.7, np.cos(lat)*np.sin(lon)   # вытянуты вдоль широт
w1 = fbm(X*2.2,Y*2.2,Z*2.2,4)-.5
w2 = fbm(X*2.2+31,Y*2.2,Z*2.2,4)-.5
w3 = fbm(X*2.2,Y*2.2+47,Z*2.2,4)-.5
c = fbm(X*3.6+w1*5.5, Y*3.6+w2*5.5, Z*3.6+w3*5.5, 7)
d = fbm(X*14+w2*7, Y*14+w3*7, Z*14+w1*7, 5)
deg = np.abs(np.degrees(lat))
band = .05*np.exp(-((deg-4)/9)**2) + .07*np.exp(-((deg-52)/14)**2) - .06*np.exp(-((deg-24)/9)**2)
cl = np.clip((c+band-.528)/.2, 0, 1)**1.25
cl = np.clip(cl*(.55+1.0*d), 0, 1)*.9
# тень облаков на поверхности
sh = np.roll(np.roll(cl,5,1),4,0)
base *= (1-.28*sh)[...,None]
col = base*(1-cl[...,None]) + np.array([.95,.96,.98])*cl[...,None]
img = Image.fromarray((np.clip(col,0,1)*255).astype(np.uint8)).filter(ImageFilter.UnsharpMask(1.2,60,2))
img.save(out, quality=82, optimize=True, progressive=True)
