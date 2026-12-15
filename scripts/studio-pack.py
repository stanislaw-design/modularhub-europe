"""Denoise the Cycles vertex pass along mesh edges, then pack linear RGB."""
import json
from pathlib import Path
import struct
import numpy as np
from scipy.sparse import coo_matrix
from scipy.spatial import cKDTree

work=Path("tmp/cycles")
data=json.loads((work/"scene.json").read_text())
raw=np.load(work/"indirect.npy")
counts=[len(mesh["vertices"])//3 for mesh in data["meshes"]]
assert raw.shape==(sum(counts),3) and np.isfinite(raw).all()
offset=0
edges=[]
for mesh,n in zip(data["meshes"],counts):
    faces=np.asarray(mesh["indices"]).reshape(-1,3)
    # Share samples along UV splits in rounded, non-indexed furniture.
    p=np.asarray(mesh["vertices"]).reshape(-1,3)
    if n==faces.size and n>100:
        _,first,inverse=np.unique(p,axis=0,return_index=True,return_inverse=True)
        edges.append(np.stack([np.arange(n),first[inverse.ravel()]])+offset)
    edges.append(np.stack([faces.ravel(),np.roll(faces,1,axis=1).ravel()])+offset)
    offset+=n
row,col=np.concatenate(edges,axis=1)
matrix=coo_matrix((np.ones(len(row),dtype=np.float32),(row,col)),shape=(offset,offset)).tocsr()
matrix=matrix+matrix.T
matrix.data.fill(1)
degree=np.maximum(matrix.sum(axis=1).A,1)
light=np.clip(raw,0,.85)
for i in range(7):
    light=.42*light+.58*(matrix@light)/degree
parts=[]
offset=0
for mesh,n in zip(data["meshes"],counts):
    part=light[offset:offset+n]
    offset+=n
    if "bevel" in mesh:
        tree=cKDTree(np.array(mesh["vertices"]).reshape(-1,3))
        distance,index=tree.query(np.array(mesh["bevel"]).reshape(-1,3),k=4)
        weight=1/(distance+.003)**2
        part=(part[index]*weight[:,:,None]).sum(axis=1)/weight.sum(axis=1)[:,None]
    parts.append(part)
light=np.concatenate(parts)
counts=list(map(len,parts))
# A length-prefixed plan and per-object vertex counts guard against stale data.
header=json.dumps(dict(plan=data["house"],counts=counts),separators=(',',':')).encode()
rgb=np.rint(np.sqrt(light)*255).astype(np.uint8)
Path("public/studio/showroom.bin").write_bytes(struct.pack("<I",len(header))+header+rgb.tobytes())
print("Baked RGB",np.percentile(light,[0,50,80,95,99,100]),flush=True)
