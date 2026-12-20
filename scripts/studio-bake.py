"""Run from the repo root after node scripts/studio-prepare.mjs.
Blender --background --factory-startup --python-exit-code 1 -P scripts/studio-bake.py -- 32
"""
import bpy
import json
import math
import sys
import numpy as np
from pathlib import Path
from mathutils import Vector

work=Path("tmp/cycles").resolve()
data=json.loads((work/"scene.json").read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine="CYCLES"
scene.cycles.samples=int(sys.argv[sys.argv.index("--")+1]) if "--" in sys.argv else 24
scene.cycles.max_bounces=5
scene.cycles.diffuse_bounces=4
scene.cycles.use_adaptive_sampling=False
scene.cycles.sample_clamp_indirect=7
scene.cycles.use_denoising=False
scene.render.bake.target="VERTEX_COLORS"

def xyz(p):
    return p[0],-p[2],p[1]

world=bpy.data.worlds.new("Meadow")
scene.world=world
world.use_nodes=True
nodes=world.node_tree.nodes
links=world.node_tree.links
env=nodes.new("ShaderNodeTexEnvironment")
env.image=bpy.data.images.load(str(work/"meadow.exr"))
mapping=nodes.new("ShaderNodeMapping")
coords=nodes.new("ShaderNodeTexCoord")
links.new(coords.outputs["Generated"],mapping.inputs[0])
mapping.inputs["Rotation"].default_value[2]=math.pi*.59
links.new(mapping.outputs[0],env.inputs[0])
links.new(env.outputs[0],nodes["Background"].inputs[0])
nodes["Background"].inputs[1].default_value=1.1
scene.render.image_settings.file_format='JPEG'
scene.render.image_settings.quality=94
scene.view_settings.view_transform="AgX"
env.image.save_render(str(work/"meadow.jpg"),scene=scene)

def lamp(kind,position,energy,rgb):
    light=bpy.data.lights.new(kind,kind)
    light.energy=energy
    light.color=rgb
    obj=bpy.data.objects.new(kind,light)
    scene.collection.objects.link(obj)
    obj.location=xyz(position)
    if kind=="SUN":
        obj.rotation_euler=(-Vector(obj.location)).to_track_quat("-Z","Y").to_euler()
        light.angle=.035
    else:
        light.shadow_soft_size=.12

lamp("SUN",[-9,3.65,5.85],5.3,(1,.83,.62))
for light in data["lights"]:
    lamp("POINT",light["xyz"],light["power"]*4*math.pi,light["rgb"])

verts=[]
faces=[]
slots=[]
materials={}
for m in data["meshes"]:
    offset=len(verts)
    v=np.asarray(m["vertices"],dtype=np.float32).reshape(-1,3)
    verts.extend(np.column_stack((v[:,0],-v[:,2],v[:,1])).tolist())
    tri=np.asarray(m["indices"],dtype=np.int32).reshape(-1,3)
    faces.extend((tri+offset).tolist())
    key=tuple(round(min(.82,max(.018,c*.79)),3) for c in m["rgb"])
    slots.extend([materials.setdefault(key,len(materials))]*len(tri))

mesh=bpy.data.meshes.new("Showroom")
mesh.from_pydata(verts,[],faces)
mesh.update()
obj=bpy.data.objects.new("Showroom",mesh)
scene.collection.objects.link(obj)
for rgb in materials:
    mat=bpy.data.materials.new("Bounce")
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    diffuse=nodes.new("ShaderNodeBsdfDiffuse")
    diffuse.inputs[0].default_value=(*rgb,1)
    mat.node_tree.links.new(diffuse.outputs[0],nodes.get("Material Output").inputs[0])
    mesh.materials.append(mat)
mesh.polygons.foreach_set("material_index",np.array(slots,dtype=np.int32))
attr=mesh.color_attributes.new(name="Indirect",type="FLOAT_COLOR",domain="POINT")
mesh.color_attributes.active_color=attr
obj.select_set(True)
bpy.context.view_layer.objects.active=obj
print("Baking",len(verts),"points",len(faces),"faces",scene.cycles.samples,flush=True)
bpy.ops.object.bake(type="DIFFUSE",pass_filter={"INDIRECT"},target="VERTEX_COLORS")
colors=np.empty((len(verts),4),dtype=np.float32)
mesh.color_attributes["Indirect"].data.foreach_get("color",colors.ravel())
print("Light quantiles",np.percentile(colors[:,:3],[0,10,25,50,75,90,99,100]),flush=True)
np.save(work/"indirect.npy",colors[:,:3])
