import bpy,math,sys
rot=float(sys.argv[-1]) if sys.argv[-1].replace('.','',1).replace('-','',1).isdigit() else 0
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES';sc.cycles.samples=64;sc.cycles.device='CPU';sc.cycles.use_denoising=True
sc.render.resolution_x=sc.render.resolution_y=640;sc.render.film_transparent=True;sc.view_settings.view_transform='Standard';sc.view_settings.look='None'
sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGBA'
bpy.ops.mesh.primitive_uv_sphere_add(radius=1,segments=128,ring_count=64);e=bpy.context.object;e.name='Earth'
bpy.ops.object.shade_smooth()
e.rotation_euler=(math.radians(18),0,math.radians(rot))
m=bpy.data.materials.new('E');m.use_nodes=True;nt=m.node_tree;nt.nodes.clear()
def N(t,**k):
    n=nt.nodes.new(t)
    for a,b in k.items():setattr(n,a,b)
    return n
def img(f,cs):
    i=N('ShaderNodeTexImage');i.image=bpy.data.images.load('/tmp/earth/'+f);i.image.colorspace_settings.name=cs;i.extension='REPEAT';return i
col=img('color.png','sRGB');spec=img('spec.png','Non-Color');bump=img('bump.png','Non-Color');cl=img('clouds.png','Non-Color')
b=N('ShaderNodeBump');b.inputs['Strength'].default_value=0.35;b.inputs['Distance'].default_value=0.02
p=N('ShaderNodeBsdfPrincipled');p.inputs['Roughness'].default_value=0.55
try:p.inputs['Specular IOR Level'].default_value=0.5
except:pass
cp=N('ShaderNodeBsdfPrincipled');cp.inputs['Base Color'].default_value=(1,1,1,1);cp.inputs['Roughness'].default_value=1
# invert spec for roughness: water smoother
inv=N('ShaderNodeMath',operation='MULTIPLY');inv.inputs[1].default_value=-0.45
add=N('ShaderNodeMath',operation='ADD');add.inputs[1].default_value=0.95
l=nt.links
l.new(col.outputs['Color'],p.inputs['Base Color']);l.new(bump.outputs['Color'],b.inputs['Height']);l.new(b.outputs['Normal'],p.inputs['Normal'])
l.new(spec.outputs['Color'],inv.inputs[0]);l.new(inv.outputs[0],add.inputs[0]);l.new(add.outputs[0],p.inputs['Roughness'])
mix=N('ShaderNodeMixShader');l.new(cl.outputs['Color'],mix.inputs[0]);l.new(p.outputs['BSDF'],mix.inputs[1]);l.new(cp.outputs['BSDF'],mix.inputs[2])
mult=N('ShaderNodeMath',operation='MULTIPLY');mult.inputs[1].default_value=0.7;l.new(cl.outputs['Color'],mult.inputs[0]);l.new(mult.outputs[0],mix.inputs[0])
lw=N('ShaderNodeLayerWeight');lw.inputs['Blend'].default_value=0.5
pr=N('ShaderNodeMath',operation='POWER');pr.inputs[1].default_value=3.0;l.new(lw.outputs['Facing'],pr.inputs[0])
rim=N('ShaderNodeEmission');rim.inputs['Color'].default_value=(0.3,0.65,1,1);rim.inputs['Strength'].default_value=1.4
sm=N('ShaderNodeMath',operation='MULTIPLY');sm.inputs[1].default_value=1.6;l.new(pr.outputs[0],sm.inputs[0]);l.new(sm.outputs[0],rim.inputs['Strength'])
ad=N('ShaderNodeAddShader');l.new(mix.outputs[0],ad.inputs[0]);l.new(rim.outputs[0],ad.inputs[1])
out=N('ShaderNodeOutputMaterial');l.new(ad.outputs[0],out.inputs[0])
e.data.materials.append(m)
# sun + fill
bpy.ops.object.light_add(type='SUN',location=(-4,-3,3));s=bpy.context.object;s.data.energy=3.2;s.rotation_euler=(math.radians(55),0,math.radians(-35))
bpy.ops.object.light_add(type='AREA',location=(4,-2,-1));f=bpy.context.object;f.data.energy=15;f.data.color=(0.4,0.6,1);f.data.size=5
bpy.ops.object.camera_add(location=(0,-4.6,0.0));c=bpy.context.object;c.rotation_euler=(math.radians(90),0,0);c.data.lens=70;sc.camera=c
w=bpy.data.worlds.new('W');w.use_nodes=True;w.node_tree.nodes['Background'].inputs['Strength'].default_value=0.0;sc.world=w
sc.render.filepath='/tmp/earth/earth_%d.png'%int(rot)
bpy.ops.render.render(write_still=True)
