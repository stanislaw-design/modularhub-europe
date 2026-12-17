"""Run in Blender after studio-seating.mjs. All coordinates in metres, Z up."""
from math import sin, cos, pi, exp, tau
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector

root = Path("public/studio").resolve()
rng = Random(23)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def save(name):
    if name != "sofa":
        for mat in bpy.data.materials:
            shader = mat.node_tree.nodes.get("Principled BSDF")
            shader.inputs["Base Color"].default_value = mat.diffuse_color
            shader.inputs["Roughness"].default_value = mat.roughness
            if mat.name == "foil":
                shader.inputs["Metallic"].default_value = .73
    bpy.ops.export_scene.gltf(
        filepath=str(root / f"cove-{name}.glb"), export_format="GLB",
        export_yup=True, export_vertex_color="ACTIVE", export_apply=True,
    )


def mesh(name, verts, faces, rgb, rough=.65):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.roughness = rough
    mat.use_backface_culling = False
    data.materials.append(mat)
    for poly in data.polygons:
        poly.use_smooth = True
    return obj


def grid(cols, rows, offset=0):
    return [(i, i+1, i+cols+2, i+cols+1)
            for y in range(rows) for x in range(cols)
            for i in [offset+y*(cols+1)+x]]


def sofa():
    reset()
    bpy.ops.import_scene.gltf(filepath=str(Path("tmp/cove-base.glb").resolve()))
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        obj.name = obj.data.materials[0].name
        if obj.name == "walnut":
            continue
        # Apply the same displacement field to the welt and the panels.
        # Tension lines radiate from the lower corners of the back cushions.
        for v in obj.data.vertices:
            x, y, z = v.co
            side = abs(x) - .4
            if abs(x) > .81 or z < .3 or y > .29:
                continue
            fade = min(1, (.81-abs(x))*25, (z-.3)*15)
            if z > .48:
                t = z-.48
                crease = sum(exp(-((side-a+b*t)/.022)**2)
                             for a,b in [(-.31,-.42),(-.22,-.13),(.32,.54),(.24,.18)])
                v.co.y += fade*(.015*crease*exp(-8*t) +
                                 .004*sin(58*x+11*z+sin(z*24))*exp(-4*t))
            elif z > .4:
                v.co.z -= fade*(.016*exp(-18*(side**2+(y+.07)**2)) +
                                 .004*sin(x*66+y*12)*exp(-45*(y+.34)**2))
        if obj.data.has_custom_normals:
            bpy.context.view_layer.objects.active = obj
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
    save("sofa")


def curtain():
    reset()
    cols, rows = 48, 48
    verts, uv = [], []
    for j in range(rows+1):
        t = j/rows
        for i in range(cols+1):
            u = i/cols
            phase = tau*(5*u+.07*sin(13*u)+.045*t*sin(9*u+3*t))
            verts.append(((u-.5)*(.42+.08*t), .042*cos(phase)+.008*sin(12*u+4*t),
                          2.63-2.58*t-.008*sin(phase)*t**5))
            uv.append((u*2.7, (1-t)*6.8))
    obj = mesh("flax", verts, grid(cols, rows), (.93,.84,.71), .94)
    layer = obj.data.uv_layers.new()
    for loop in obj.data.loops:
        layer.data[loop.index].uv = uv[loop.vertex_index]
    pin = obj.vertex_groups.new(name="Rail")
    pin.add(list(range(cols+1)), 1, "REPLACE")
    cloth = obj.modifiers.new("Linen", "CLOTH")
    cloth.settings.vertex_group_mass = pin.name
    cloth.settings.mass = .22
    cloth.settings.bending_stiffness = .28
    cloth.settings.quality = 7
    cloth.collision_settings.use_collision = False
    scene = bpy.context.scene
    for frame in range(1, 26):
        scene.frame_set(frame)
        bpy.context.view_layer.update()
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=cloth.name)
    # Fit the settled drape to the rail and retain a 25 mm floor clearance.
    bottom = min(v.co.z for v in obj.data.vertices)
    half = max(abs(v.co.x) for v in obj.data.vertices)
    for v in obj.data.vertices:
        v.co.z = 2.63-(2.63-v.co.z)*2.605/(2.63-bottom)
        v.co.x *= .25/half
    save("curtain")




def vessel(name, x, y, profile, color, rough=.35, ribs=0):
    verts = []
    n = 96 if ribs else 48
    for radius, height in profile:
        for i in range(n+1):
            a = tau*i/n
            r = radius*(1+.012*cos(ribs*a) if ribs else 1)
            verts.append((x+r*cos(a), y+r*sin(a), height))
    mesh(name, verts, grid(n, len(profile)-1), color, rough)


def plant():
    reset()
    vessel("planter", 0, 0, [(.001,0),(.143,0),(.15,.009),(.15,.028),
           (.16,.035),(.188,.09),(.205,.36),(.203,.406),(.2,.412),
           (.188,.412),(.184,.4),(.18,.36)], (.52,.24,.125), .71, 24)
    vessel("soil", 0, 0, [(.185,.375),(.14,.382),(.001,.385)], (.06,.034,.02), .96)
    stems, tubes, leaves, faces, colors = [], [], [], [], []
    up = Vector((0,0,1))
    for k in range(25):
        a = k*2.39996
        radial = Vector((cos(a),sin(a),0))
        tangent = up.cross(radial)
        height = .57+k*.033+rng.uniform(-.05,.05)
        length = rng.uniform(.148,.188)
        reach = .118-.003*k
        def stalk(t):
            return radial*(.034+reach*t*t)+up*(.375+(height-.375)*t)
        tubes.extend(grid(6, 8, len(stems)))
        for j in range(9):
            for i in range(7):
                angle = tau*i/6
                stems.append(stalk(j/8)+(.006-.00038*j)*(radial*cos(angle)+tangent*sin(angle)))
        width = rng.uniform(.051,.086)
        lift = .09+.012*k
        twist = rng.uniform(-.7,.7)
        tone = rng.uniform(.62,1.22)
        faces.extend(grid(8, 16, len(leaves)))
        for j in range(17):
            t = j/16
            mid = stalk(1)+radial*length*t+up*(lift*t-.185*t*t)
            for i in range(9):
                s = (4-i)/4
                w = width*(.004+sin(pi*t)**.73)
                fold = .31*abs(s)+s*twist*t+.045*sin(19*t+s*4)*s*s
                leaves.append(mid+w*(tangent*s+up*fold))
                light = tone*(.7+.3*t+.09*cos(42*t-abs(s)*4))
                colors.append((.18,.32,.053,1) if i==4 else
                              (.037*light,.185*light,.054*light,1))
    mesh("stems", stems, tubes, (.095,.195,.043))
    blades = mesh("leaves", leaves, faces, (1,1,1), .46).data
    attr = blades.color_attributes.new(name="Veins", type="BYTE_COLOR", domain="POINT")
    for v, color in zip(attr.data, colors):
        v.color = color
    blades.color_attributes.active_color = attr
    save("plant")


def decor(shelf=False):
    reset()
    vessel("stoneware", -.19,.025, [(.001,0),(.063,0),(.065,.009),(.064,.015),
           (.08,.023),(.096,.05),(.102,.084),(.101,.119),(.09,.15),(.067,.177),
           (.037,.194),(.03,.207),(.03,.247),(.032,.252),(.031,.256),
           (.024,.256),(.023,.25),(.023,.205),(.05,.16),(.001,.13)],
           (.69,.59,.46), .44, 24)
    vessel("celadon", -.02,-.087, [(.001,0),(.036,0),(.038,.006),(.038,.012),
           (.061,.018),(.076,.03),(.083,.048),(.084,.057),(.08,.058),
           (.073,.041),(.062,.031),(.043,.024),(.001,.022)], (.09,.21,.17), .22)
    # Hardcovers with recessed paper blocks and brass bands across the spine.
    books = [
        (.245,0,.303,.21,.043,-.055,(.59,.31,.16)),
        (.236,.043,.262,.18,.036,.13,(.042,.069,.069))]
    if shelf:
        for obj in bpy.context.scene.objects:
            obj.location = (.38,0,.9375)
        colors = [(.052,.096,.098),(.64,.44,.28),(.42,.14,.059),(.68,.62,.49)]
        books = []
        for left, base in [(-.49,.5125), (.08,1.3625)]:
            for j in range(6):
                h = rng.uniform(.033,.06)
                books.append((left+h/2,base,rng.uniform(.22,.31),rng.uniform(.17,.23),
                              h,0,colors[(j+len(books)//6)%4]))
                left += h+.002
    for index,(x,z,w,d,h,angle,color) in enumerate(books):
        def box(label, dx, dy, dz, width, depth, height, rgb):
            bpy.ops.mesh.primitive_cube_add(size=1, location=(
                x+dx*cos(angle)-dy*sin(angle), .02+dy*cos(angle)+dx*sin(angle), z+dz))
            obj = bpy.context.object
            obj.name = label
            obj.dimensions = (width,depth,height)
            if shelf:
                obj.location = (x+h/2-dz,dy-.044,z+w/2+dx)
                obj.rotation_euler.y = -pi/2
            else:
                obj.rotation_euler.z = angle
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
            bevel = obj.modifiers.new("Edges","BEVEL")
            bevel.width = min(.0015,depth*.28)
            bevel.segments = 1 if shelf else 3
            mat = bpy.data.materials.get(label) or bpy.data.materials.new(label)
            mat.diffuse_color = (*rgb,1)
            mat.roughness = .62
            obj.data.materials.append(mat)
        cover = f"cloth{colors.index(color) if shelf else index}"
        for dz in [.002,h-.002]:
            box(cover,0,0,dz,w,d,.004,color)
        box(cover,0,-d/2+.003,h/2,w,.006,h,color)
        box("paper",0,.001,h/2,w-.009,d-.012,h-.008,(.86,.77,.61))
        for dx in [-w*.4,-w*.37,w*.4]:
            box("foil",dx,-d/2,h/2,.003,.001,h-.005,(.79,.52,.19))
    # Batch the hardcovers by finish to keep draw calls low.
    bpy.ops.object.select_all(action="DESELECT")
    for obj in list(bpy.context.scene.objects):
        if obj.modifiers:
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.modifier_apply(modifier="Edges")
    bpy.ops.object.join()
    bpy.context.object.name = "books"
    save("shelf" if shelf else "decor")


sofa()
curtain()
plant()
decor()
decor(shelf=True)
