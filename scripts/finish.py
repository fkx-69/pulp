"""Bake the microstructure of printed aluminium and the refraction under water drops."""
import json
from pathlib import Path
import numpy as np
from PIL import Image

root=Path('textures')
models=Path('public/models')
models.mkdir(parents=True,exist_ok=True)
rng=np.random.default_rng(42)
H,W=1600,2400
relief=np.zeros((H,W),np.float32)
for _ in range(3780):
    x,y=rng.integers(20,W-20),rng.integers(54,H-54)
    if abs(x-1200)<277 and rng.random()<.11: continue
    r=2.1+11*rng.random()**5
    dx,dy=np.mgrid[-19:20,-19:20]
    radius=(dy/r)**2+(dx/(r*rng.uniform(.93,1.27)))**2
    z=np.sqrt(np.clip(1-radius,0,1))*r
    patch=relief[y-19:y+20,x-19:x+20]
    np.maximum(z,patch,out=patch)
v,u=np.gradient(relief)
lens=relief>0
rough=rng.normal(0,.019,(H,W))
normal=np.stack((-u*.62+rough,v*.62+np.roll(rough,2,0),np.ones_like(relief)),axis=2)
normal/=np.linalg.norm(normal,axis=2,keepdims=True)
def save(arr,path,size=None,quant=False,**kw):
    img=Image.fromarray(arr.clip(0,255).astype('uint8'))
    if size: img=img.resize(size,Image.Resampling.LANCZOS)
    if quant: img=img.point(lambda n: round(n/6)*6)
    img.save(path,**kw)

# High-res maps kept in textures/ for optional Cycles packshots (npm run models -- -- render).
save((normal+1)*127.5,root/'normal.png',(1200,800),True)
orm=np.stack([np.full_like(v,255),np.where(lens,33,105+rough*300),np.where(lens,15,55)],axis=2)
save(orm,root/'orm.png',(1200,800),True)
shade=np.where(lens,(-.24-v*.40).clip(-.53,.34),0)
glint=np.exp(-((u-.52)**2+(v-.63)**2)*9)*lens

# Compact noise-free shared droplet map (R=nx, G=ny, B=mask) for WebGL.
clean=np.stack((-u*.62,v*.62,np.ones_like(relief)),axis=2)
clean/=np.linalg.norm(clean,axis=2,keepdims=True)
drops=np.stack([(clean[:,:,0]+1)*127.5,(clean[:,:,1]+1)*127.5,lens.astype(np.float32)*255],axis=2)
save(drops,models/'drops.webp',(768,512),format='WEBP',quality=78,method=6)

for entry in json.load(open('app/products.json')):
    name=entry['id']
    src=Image.open(root/(name+'.png')).convert('RGB')
    col=np.array(src,dtype=np.float32)
    finish=col*(1+shade[:,:,None])+glint[:,:,None]*302+rough[:,:,None]*94
    save(finish,root/(name+'.jpg'),quality=89,subsampling=0)
    # Clean crisp flavor label WebP; droplet refraction and glint are applied in the shader.
    src.resize((1024,684),Image.Resampling.LANCZOS).save(
        models/(name+'.webp'),format='WEBP',quality=75,method=6)

def rle(channel):
    out=bytearray()
    n=len(channel)
    i=0
    while i<n:
        run=1
        while i+run<n and run<127 and channel[i+run]==channel[i]: run+=1
        if run>=4:
            out.append(128+run); out.append(channel[i]); i+=run
        else:
            start=i
            while i<n and i-start<128:
                r=1
                while i+r<n and r<4 and channel[i+r]==channel[i]: r+=1
                if r>=4: break
                i+=1
            out.append(i-start); out.extend(channel[start:i])
    return bytes(out)

# Equirectangular linear RGBE cyclorama (256x128 RLE) for Blender Cycles renders.
# The WebGL viewer synthesizes the exact same studio procedurally at 0 KB network cost.
SH,SW=128,256
Y,X=np.mgrid[0:SH,0:SW]
scale=1024/SW
Ys=Y*scale
Xs=(X*scale-768+512)%1024-512
L=.06+.24*np.cos((Ys-148)*.008)**2
for x,y,w,h,power in [(-164,207,54,185,3.5),(-285,240,21,215,6),(96,170,78,128,.95),(240,224,22,174,4.3),(441,225,64,189,3), (0,14,700,45,.53), (0,455,760,21,1.4)]:
    L+=power*np.exp(-((Xs-x)/w)**4-((Ys-y)/h)**4)
mantissa,exponent=np.frexp(L)
rgb=(mantissa*255).astype('uint8')
exp=(exponent+128).astype('uint8')
with open('public/art/studio.hdr','wb') as f:
    f.write(f'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y {SH} +X {SW}\n'.encode())
    for row in range(SH):
        f.write(bytes([2,2,SW>>8,SW&255]))
        ch=rle(rgb[row].tolist())
        f.write(ch); f.write(ch); f.write(ch); f.write(rle(exp[row].tolist()))
