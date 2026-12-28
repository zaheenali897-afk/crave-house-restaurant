/* Second half of bake.py: thins and packs the shapes, and compresses the maps into a format graphics cards read directly.
   Needs Node, `npm i @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions meshoptimizer` and `ktx` from
   github.com/KhronosGroup/KTX-Software on the PATH.   Usage: node simplify.mjs BAKED_DIR OUT_DIR [--shapes] [--maps] */
import { execFile } from "node:child_process";
import { mkdirSync, readdirSync, statSync } from "node:fs";
import { promisify } from "node:util";
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { cloneDocument, dedup, meshopt, prune, simplifyPrimitive, weldPrimitive } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

const [from, to, ...flags] = process.argv.slice(2);
const all = !flags.length;
mkdirSync(to, { recursive: true });

/** Triangles left in each part. */
const KEEP = {
  burger: { crown: 34e3, heel: 16e3, pickles: 16e3, patty: 46e3, "half-low": 46e3, "half-high": 46e3, cheese: 13e3, "cheese-low": 13e3, tomato: 44e3, lettuce: 96e3, sauce: 14e3, sesame: 15e3, "dew-red": 4e3, "dew-green": 8e3 },
  box: { tray: 9e3, lid: 9e3, paper: 12e3, mark: 1e3 },
};

if (all || flags.includes("--shapes")) {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
  const source = await io.read(`${from}/shapes.glb`);
  for (const [file, keep] of Object.entries(KEEP)) {
    const doc = cloneDocument(source);
    for (const node of doc.getRoot().listNodes()) {
      const name = node.getName();
      if (!keep[name]) { node.dispose(); continue; }
      const prims = node.getMesh().listPrimitives();
      const count = (p) => p.getIndices().getCount() / 3;
      const before = prims.reduce((n, p) => n + count(p), 0);
      for (const p of prims) {
        const colored = ["sesame", "mark"].includes(name);
        for (const key of p.listSemantics()) if ((key.startsWith("COLOR") && !colored) || (key.startsWith("TEXCOORD") && (colored || name.startsWith("dew"))) || key === "TEXCOORD_1") p.setAttribute(key, null);
        weldPrimitive(p);
        const ratio = keep[name] / before;
        if (ratio < 1) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio, error: 0.02 });
      }
      console.log(name, before, "->", prims.reduce((n, p) => n + count(p), 0));
    }
    await doc.transform(prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: "high", quantizePosition: 14, quantizeTexcoord: 14, quantizeNormal: 8 }));
    await io.write(`${to}/${file}.glb`, doc);
    console.log(file, (statSync(`${to}/${file}.glb`).size / 1e6).toFixed(2), "MB");
  }
}

if (all || flags.includes("--maps")) {
  const run = promisify(execFile);
  // Seen from close by, so they keep the most detail. The cut faces, the underside and the box need less.
  const CLOSE = ["crown", "patty", "cheese", "tomato", "lettuce"];
  mkdirSync(`${to}/small`, { recursive: true });
  const jobs = readdirSync(from).filter((f) => f.endsWith(".png")).flatMap((file) => ["", "small/"].map((folder) => ({ file, folder })));
  const bytes = { "": 0, "small/": 0 };
  const work = async () => {
    for (let job; (job = jobs.shift()); ) {
      const { file, folder } = job, [, part, kind] = file.match(/^(.+)-(color|normal|orm)\.png$/);
      const close = CLOSE.includes(part);
      const side = String({ color: close ? 2048 : 1024, normal: close ? 1536 : 1024, orm: 1024 }[kind] / (folder ? 2 : 1));
      const out = `${to}/${folder}${file.replace(".png", ".ktx2")}`;
      // the first row of a picture is its top, the first row of a texture its bottom: bake.py's v runs upwards, glTF's downwards, so they agree
      await run("ktx", ["create", "--width", side, "--height", side, "--generate-mipmap",
        ...(kind === "color"
          ? ["--format", "R8G8B8_SRGB", "--assign-tf", "srgb", "--encode", "basis-lz", "--qlevel", "230", "--clevel", "2"]
          : ["--format", "R8G8B8_UNORM", "--assign-tf", "linear", "--encode", "uastc", "--uastc-quality", "1", "--uastc-rdo", "--uastc-rdo-l", "1.5", "--zstd", "18"]),
        `${from}/${file}`, out]);
      bytes[folder] += statSync(out).size;
    }
  };
  await Promise.all([work(), work(), work()]);
  console.log("maps", (bytes[""] / 1e6).toFixed(1), "MB, for phones", (bytes["small/"] / 1e6).toFixed(1), "MB");
}
