import bpy,math
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.samples=16;sc.cycles.device='CPU'
bpy.ops.mesh.primitive_uv_sphere_add(radius=1,segments=64,ring_count=32);e=bpy.context.object
m=bpy.data.materials.new('B');m.use_nodes=True;nt=m.node_tree;nt.nodes.clear();l=nt.links
def N(t,**k):
    n=nt.nodes.new(t)
    for a,b in k.items():setattr(n,a,b)
    return n
def img(f,cs):
    i=N('ShaderNodeTexImage');i.image=bpy.data.images.load('/tmp/earth/'+f);i.image.colorspace_settings.name=cs;return i
col=img('color.png','sRGB');bump=img('bump.png','Non-Color');cl=img('clouds.png','Non-Color')
# relief: lighten/darken land by bump
rl=N('ShaderNodeMath',operation='MULTIPLY');rl.inputs[1].default_value=0.28;l.new(bump.outputs['Color'],rl.inputs[0])
ra=N('ShaderNodeMath',operation='ADD');ra.inputs[1].default_value=0.86;l.new(rl.outputs[0],ra.inputs[0])
mc=N('ShaderNodeMix',data_type='RGBA',blend_type='MULTIPLY');mc.inputs[0].default_value=1
l.new(col.outputs['Color'],mc.inputs[6]);
rgb=N('ShaderNodeCombineColor');
for k in ('Red','Green','Blue'):l.new(ra.outputs[0],rgb.inputs[k])
l.new(rgb.outputs['Color'],mc.inputs[7])
cm=N('ShaderNodeMath',operation='MULTIPLY');cm.inputs[1].default_value=0.72;l.new(cl.outputs['Color'],cm.inputs[0])
mx=N('ShaderNodeMix',data_type='RGBA');l.new(cm.outputs[0],mx.inputs[0]);l.new(mc.outputs[2],mx.inputs[6]);mx.inputs[7].default_value=(0.95,0.97,1,1)
em=N('ShaderNodeEmission');l.new(mx.outputs[2],em.inputs['Color'])
out=N('ShaderNodeOutputMaterial');l.new(em.outputs[0],out.inputs[0])
tgt=bpy.data.images.new('bake',2048,1024);tn=N('ShaderNodeTexImage');tn.image=tgt;nt.nodes.active=tn
e.data.materials.append(m)
sc.cycles.bake_type='EMIT'
bpy.context.view_layer.objects.active=e;e.select_set(True)
bpy.ops.object.bake(type='EMIT')
tgt.filepath_raw='/tmp/earth/baked.png';tgt.file_format='PNG';tgt.save()
