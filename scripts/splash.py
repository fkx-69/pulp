"""Back-lit sheet of juice. Parametric crown with droplets and torn edges, rendered on alpha."""
import bpy as b, math, random, sys
from math import cos,sin,exp,pi
from pathlib import Path
b.ops.wm.read_factory_settings(use_empty=True)
scene=b.context.scene
random.seed(421)
def location(u,v):
    x=7.95*u-4
    y=-1.93+6.8*(u-.442)**2+.42*sin(7*u+1)
    z=1.1*cos(u*7.9)+.26*sin(28*u)
    r=(.12+.4*sin(pi*u)**.68)*(.81+.16*sin(32*u)+.19*cos(62*u))
    for at,size in spikes:
        r+=size*exp(-((u-at)/.014)**2)
    x+=v*r*1.18*(.46-u)*2.8+.045*sin(41*u+3*v)
    y+=v*r+.06*sin(38*u+v*2)+.022*sin(73*u+7*v)
    z+=v*r*.65*sin(14*u+1)+.049*sin(55*u+5*v)+.026*cos(24*u-8*v)
    return (x,y,z)
spikes=[(.083,.41),(.156,.38),(.24,.45),(.31,.31),(.68,.32),(.73,.56),(.83,.42),(.92,.33)]
verts=[]
faces=[]
holes=[(random.random(),random.uniform(-.93,.93),random.uniform(.004,.02),random.uniform(.09,.35)) for _ in range(40)]
N,M=360,40
for i in range(N+1):
    for j in range(M+1):
        u=i/N
        v=j*2/M-1
        verts.append(location(u,v))
        if i*j==0: continue
        a=i*(M+1)+j
        if any(((u-x)/w)**2+((v-y)/h)**2<1 for x,y,w,h in holes):continue
        faces.append((a-M-2,a-1,a,a-M-1))
mesh=b.data.meshes.new('Nappe')
mesh.from_pydata(verts,[],faces)
mesh.update()
obj=b.data.objects.new('Jet',mesh)
scene.collection.objects.link(obj)
b.context.view_layer.objects.active=obj
obj.select_set(True)
mod=obj.modifiers.new('Film','SOLIDIFY')
mod.thickness=.087
mod.offset=0
b.ops.object.modifier_apply(modifier=mod.name)
# Rounded lobes along the free edge
for _ in range(95):
    u=random.random()
    xyz=location(u,random.choice([-1,1]))
    b.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=random.uniform(.044,.125),location=xyz)
b.ops.object.select_all(action='SELECT')
b.context.view_layer.objects.active=obj
b.ops.object.join()
obj.data.remesh_voxel_size=.022
b.ops.object.voxel_remesh()
mod=obj.modifiers.new('Tension','SMOOTH')
mod.iterations=9
mod.factor=.97
b.ops.object.modifier_apply(modifier=mod.name)
for _ in range(170):
    u=random.choice([random.uniform(.0,.37),random.uniform(.62,1)])
    v=random.choice([-1,1])
    x,y,z=location(u,v)
    speed=random.uniform(.1,1.9)
    x+=random.uniform(-.72,.72)
    y+=v*speed
    radius=.014+.119*random.random()**3
    if abs(x)>4.75 or abs(y)>4.7:continue
    b.ops.mesh.primitive_ico_sphere_add(subdivisions=3,radius=radius,location=(x,y,z+random.random()))
    drop=b.context.object
    drop.scale=(.87,random.uniform(1,2.1),1)
    drop.rotation_euler.z=(.45-u)*1.6+random.uniform(-.5,.5)
b.ops.object.select_all(action='SELECT')
b.context.view_layer.objects.active=obj
b.ops.object.join()
b.ops.object.shade_smooth()
mat=b.data.materials.new('Jus')
mat.use_nodes=True
shader=mat.node_tree.nodes.get('Principled BSDF')
shader.inputs['Base Color'].default_value=(1,.29,.005,1)
shader.inputs['Roughness'].default_value=.105
shader.inputs['Transmission Weight'].default_value=.8
shader.inputs['IOR'].default_value=1.342
shader.inputs['Coat Weight'].default_value=.64
shader.inputs['Coat Roughness'].default_value=.065
obj.data.materials.append(mat)
scene.world=b.data.worlds.new('Plateau')
scene.world.use_nodes=True
world=scene.world.node_tree
env=world.nodes.new('ShaderNodeTexEnvironment')
env.image=b.data.images.load(str(Path.cwd()/'public/art/studio.hdr'))
world.links.new(env.outputs[0],world.nodes.get('Background').inputs[0])
world.nodes.get('Background').inputs[1].default_value=1.35
for x,y,z,w,h,energy in [(-2,4,4,.75,6,480),(4,-1,3,1,5,220),(1,2,-3,8,7,425)]:
    b.ops.object.light_add(type='AREA',location=(x,y,z))
    light=b.context.object
    light.rotation_euler=(-light.location).to_track_quat('-Z','Y').to_euler()
    light.data.shape='RECTANGLE'
    light.data.size=w
    light.data.size_y=h
    light.data.energy=energy
b.ops.object.camera_add(location=(0,0,10))
scene.camera=b.context.object
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=10
scene.render.engine='CYCLES'
scene.cycles.samples=12
scene.cycles.max_bounces=8
scene.render.film_transparent=True
scene.view_settings.view_transform='Standard'
scene.render.resolution_x=scene.render.resolution_y=1500
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='WEBP'
scene.render.image_settings.color_mode='RGBA'
scene.render.image_settings.quality=96
scene.render.filepath=str(Path.cwd()/'public/art/splash.webp')
b.ops.render.render(write_still=True)
