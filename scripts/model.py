"""Generate the shared optimized canette.glb. Pass -- render for Cycles packshots."""
import bpy as b, json, sys
from pathlib import Path
from mathutils import Vector
from math import pi,sin,cos
root=Path.cwd()
b.ops.wm.read_factory_settings(use_empty=True)
scene=b.context.scene
def material(name,metal,rough,value):
    m=b.data.materials.new(name)
    m.use_nodes=True
    shader=m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(value,value,value,1)
    shader.inputs['Metallic'].default_value=metal
    shader.inputs['Roughness'].default_value=rough
    return m
alloy=material("Aluminium",.94,.235,.61)
satin=material("Aluminium brossé",.83,.33,.57)
score=material("Gravure",.72,.29,.114)
label=material("Encre",.2,.36,1)

def add(name,data,mat):
    obj=b.data.objects.new(name,data)
    scene.collection.objects.link(obj)
    data.materials.append(mat)
    return obj

# Cross sections run from the centre of the underside upwards, then inward over the lid.
# UV seam at the back. Keep welded vertices so lighting remains smooth across it.
def spin(name,profile,mat,N=64,offset=(0,0),aspect=1,uvs=False):
    points=[(r*sin(2*pi*j/N-pi)+offset[0],-aspect*r*cos(2*pi*j/N-pi)+offset[1],z)
            for r,z in profile for j in range(N)]
    faces=[]
    for i in range(len(profile)-1):
        for j in range(N):
            a=i*N+j
            c=i*N+(j+1)%N
            faces.append((a,c,c+N,a+N))
    mesh=b.data.meshes.new(name)
    mesh.from_pydata(points,[],faces)
    uv=mesh.uv_layers.new(name='UVMap') if uvs else None
    for face in mesh.polygons:
        face.use_smooth=True
        if uv:
            i,j=divmod(face.index,N)
            for k,l in enumerate(face.loop_indices):
                u=(j+(k in (1,2)))/N
                v=(points[mesh.loops[l].vertex_index][2]+2.07)/4.14
                uv.data[l].uv=(u,v)
    mesh.update()
    return add(name,mesh,mat)

# Match radial segments (N=56) and exact seam rings across all four lathed parts so
# there are zero Z-buffer intersections or T-junctions along the metallic rims.
spin('Fond concave',[(.0001,-1.879),(.22,-1.89),(.45,-1.932),(.61,-2.002),(.665,-2.06),(.688,-2.132),(.718,-2.16),(.758,-2.158),(.78,-2.131),(.792,-2.073),(.824,-2.049)],alloy,56)
spin('Corps embouti',[(.824,-2.049),(.855,-2.037),(.91,-2.016),(.962,-1.98),(.988,-1.942),(1,-1.86),(1,1.679),(.994,1.74),(.972,1.792),(.934,1.842),(.898,1.902),(.878,1.955),(.870,2.006),(.874,2.038)],label,56,uvs=True)
spin('Sertissage',[(.874,2.038),(.888,2.047),(.918,2.055),(.929,2.075),(.929,2.129),(.92,2.149),(.901,2.16),(.876,2.158),(.859,2.145),(.853,2.105),(.835,2.063),(.818,2.015),(.81,1.974),(.798,1.969),(.786,1.982),(.774,2.02),(.748,2.037)],alloy,56)
spin('Couvercle',[(.748,2.037),(.714,2.035),(.695,2.024),(.672,2.024),(.648,2.035),(.58,2.037),(.001,2.037)],satin,56)

def curve(name,paths,z,thick,radius,mat,solid=False,res_u=3,bev_res=1):
    data=b.data.curves.new(name,'CURVE')
    data.dimensions='2D' if solid else '3D'
    if solid:data.fill_mode='BOTH'
    data.extrude=thick
    data.bevel_depth=radius
    data.bevel_resolution=bev_res
    data.resolution_u=res_u
    for pts in paths:
        spline=data.splines.new('BEZIER')
        spline.bezier_points.add(len(pts)-1)
        for pt,(x,y) in zip(spline.bezier_points,pts):
            pt.co=(x,y,0)
            pt.handle_left_type=pt.handle_right_type='AUTO'
        spline.use_cyclic_u=True
    obj=add(name,data,mat)
    obj.location.z=z
def symmetric(points):
    return points+[(-x,y) for x,y in reversed(points)]
opening=symmetric([(.08,-.072),(.285,-.19),(.324,-.366),(.202,-.533),(.077,-.57)])
curve('Prédécoupe',[opening],2.037,0,.008,score,res_u=3,bev_res=1)
curve('Renfort ouverture',[[(x*.88,(y+.31)*.88-.31) for x,y in opening]],2.036,0,.012,alloy,res_u=3,bev_res=1)
curve('Nervure',[symmetric([(.235,-.06),(.262,.159),(.193,.509),(.087,.57)])],2.035,0,.01,alloy,res_u=3,bev_res=1)
tab=symmetric([(.068,-.165),(.16,-.126),(.176,.021),(.148,.157),(.191,.338),(.158,.461),(.09,.497)])
hole=symmetric([(.05,.204),(.099,.239),(.112,.335),(.054,.409)])
inner=symmetric([(.046,-.074),(.103,-.036),(.094,.078),(.038,.112)])
curve('Languette',[tab,hole[::-1],inner[::-1]],2.074,.009,.012,alloy,True,res_u=4,bev_res=2)
curve('Bord roulé',[tab,hole],2.087,0,.01,alloy,res_u=3,bev_res=1)
curve('Patte rivetée',[symmetric([(.043,-.047),(.069,.016),(.074,.135)])],2.067,.006,.008,satin,True,res_u=3,bev_res=1)
spin('Rivet',[(.048,2.037),(.054,2.082),(.062,2.094),(.05,2.104),(.001,2.107)],alloy,16)

b.ops.object.select_all(action='SELECT')
b.context.view_layer.objects.active=scene.objects[0]
b.ops.object.convert(target='MESH')

# Strip unused UVs from untextured metal meshes, ensure smooth normals, and merge by material
# so each can renders in 4 draw calls instead of 11.
groups={}
for obj in list(scene.objects):
    mat=obj.data.materials[0]
    if mat!=label:
        while obj.data.uv_layers:
            obj.data.uv_layers.remove(obj.data.uv_layers[0])
    for poly in obj.data.polygons:
        poly.use_smooth=True
    groups.setdefault(mat.name,[]).append(obj)

for mat_name,objs in groups.items():
    if len(objs)>1:
        b.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        b.context.view_layer.objects.active=objs[0]
        b.ops.object.join()
        objs[0].name=mat_name

out_dir=root/'public/models'
out_dir.mkdir(parents=True,exist_ok=True)
b.ops.export_scene.gltf(
    filepath=str(out_dir/'canette.glb'),
    export_format='GLB',
    export_texcoords=True,
    export_normals=True,
    export_tangents=False,
    export_materials='EXPORT',
    export_meshopt_compression_enable=True,
)

if 'render' in sys.argv:
    tree=label.node_tree
    bsdf=tree.nodes.get('Principled BSDF')
    def tex(path):
        return b.data.images.load(str(root/'textures'/path),check_existing=True)
    def node(kind):
        return tree.nodes.new('ShaderNode'+kind)
    def link(src,out,dst,inp):
        tree.links.new(src.outputs[out],dst.inputs[inp])
    albedo=node('TexImage')
    link(albedo,0,bsdf,'Base Color')
    norm=node('TexImage')
    norm.image=tex('normal.png')
    norm.image.colorspace_settings.name='Non-Color'
    normal=node('NormalMap')
    link(norm,0,normal,'Color')
    link(normal,0,bsdf,'Normal')
    orm=node('TexImage')
    orm.image=tex('orm.png')
    orm.image.colorspace_settings.name='Non-Color'
    split=node('SeparateColor')
    link(orm,0,split,0)
    link(split,1,bsdf,'Roughness')
    link(split,2,bsdf,'Metallic')

    albedo.image=tex('peche.jpg')
    scene.render.engine='CYCLES'
    scene.cycles.samples=8
    scene.render.film_transparent=True
    scene.view_settings.view_transform='Standard'
    scene.render.resolution_x=580
    scene.render.resolution_y=740
    scene.render.resolution_percentage=100
    world=b.data.worlds.new('Studio')
    scene.world=world
    world.use_nodes=True
    env=world.node_tree.nodes.new('ShaderNodeTexEnvironment')
    env.image=b.data.images.load(str(root/'public/art/studio.hdr'))
    bg=world.node_tree.nodes.get('Background')
    bg.inputs['Strength'].default_value=.86
    world.node_tree.links.new(env.outputs[0],bg.inputs['Color'])
    b.ops.object.camera_add()
    camera=b.context.object
    scene.camera=camera
    camera.data.lens=70
    for title,pos in [('face',(0,-10.5,1.4)),('dessus',(2,-3,8.3)),('fond',(-5,4,-8.2))]:
        camera.location=pos
        camera.rotation_euler=(-Vector(pos)).to_track_quat('-Z','Y').to_euler()
        scene.render.filepath=str(root/'validation'/(title+'.png'))
        b.ops.render.render(write_still=True)
    camera.location=(0,-11.5,3.64)
    camera.rotation_euler=(-Vector(camera.location)).to_track_quat('-Z','Y').to_euler()
    scene.render.resolution_x=416
    scene.render.resolution_y=788
    scene.render.image_settings.file_format='WEBP'
    scene.render.image_settings.color_mode='RGBA'
    scene.render.image_settings.quality=90
    camera.data.lens=92
    for item in json.load(open('app/products.json')):
        key=item['id']
        albedo.image=tex(key+'.jpg')
        scene.render.filepath=str(root/'public/art'/(key+'.webp'))
        b.ops.render.render(write_still=True)
