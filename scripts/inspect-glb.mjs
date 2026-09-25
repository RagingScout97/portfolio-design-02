/**
 * Offline GLB mesh inspector — lists meshes/materials for AvatarHead discovery.
 * Usage: node scripts/inspect-glb.mjs
 */
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const path = resolve(root, "public/assets/portrait/model.glb");

const io = new NodeIO();
const document = await io.read(path);
const rootNode = document.getRoot();

console.log("meshes:");
for (const mesh of rootNode.listMeshes()) {
  const name = mesh.getName() || "(unnamed)";
  let verts = 0;
  let tris = 0;
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute("POSITION");
    if (pos) verts += pos.getCount();
    const indices = prim.getIndices();
    if (indices) tris += indices.getCount() / 3;
    else if (pos) tris += pos.getCount() / 3;
  }
  const mats = mesh
    .listPrimitives()
    .map((p) => p.getMaterial()?.getName() || "(no-mat)")
    .join(", ");
  console.log(`- mesh="${name}" verts=${verts} tris=${Math.floor(tris)} mats=[${mats}]`);
}

console.log("\nmaterials:");
for (const mat of rootNode.listMaterials()) {
  console.log(`- ${mat.getName() || "(unnamed)"}`);
}

console.log("\nnodes:");
for (const node of rootNode.listNodes()) {
  const mesh = node.getMesh();
  if (mesh) {
    console.log(`- node="${node.getName()}" mesh="${mesh.getName()}"`);
  }
}
