import {
  CompressedTexture, CustomToneMapping, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, ObjectSpaceNormalMap,
  PCFShadowMap, PlaneGeometry, PMREMGenerator, Scene, ShaderChunk, SRGBColorSpace, Color, Vector3, WebGLRenderer, type Material, type Texture, type WebGLProgramParametersWithUniforms,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import burgerShapes from "./assets/burger.glb?url";
import boxShapes from "./assets/box.glb?url";

/* Everything both 3D scenes share: one renderer, the food, its materials. Made by tools/bake.py and tools/simplify.mjs. */

const maps = import.meta.glob<string>("./assets/**/*.ktx2", { eager: true, query: "?url", import: "default" });
/** Phones get maps of half the size: enough for their screens, and a third of the download. */
const folder = Math.min(screen.width, screen.height) < 700 ? "small/" : "";
const mapUrl = (name: string) => maps[`./assets/${folder}${name}.ktx2`];

/** The layers from bottom to top, and the parts each is made of. */
export const LAYERS = {
  heel: ["heel"], pickles: ["pickles"], "patty-lower": ["patty", "cheese-low"], patty: ["half-low", "half-high"], cheese: ["cheese"],
  tomato: ["tomato", "dew-red"], lettuce: ["lettuce", "dew-green"], sauce: ["sauce"], crown: ["crown", "sesame"],
} as const;
export type LayerName = keyof typeof LAYERS;
export const STACK = Object.keys(LAYERS) as LayerName[];

/** How each surface takes light. soft: light that travels inside it. through: light that comes out at the back of a leaf. */
const LOOKS: Record<string, { map: string; soft: number; shine: number; through?: number; bounce: [number, number, number] }> = {
  crown: { map: "crown", soft: 0.18, shine: 0.85, bounce: [0.8, 1, 1.15] },
  heel: { map: "heel", soft: 0.18, shine: 0.7, bounce: [0.8, 1, 1.15] },
  pickles: { map: "pickles", soft: 0.35, shine: 1, bounce: [0.95, 0.85, 1.1] },
  patty: { map: "patty", soft: 0.08, shine: 1.1, bounce: [0.85, 1, 1.05] },
  "half-low": { map: "half-low", soft: 0.08, shine: 1.1, bounce: [0.85, 1, 1.05] },
  "half-high": { map: "half-high", soft: 0.08, shine: 1.1, bounce: [0.85, 1, 1.05] },
  cheese: { map: "cheese", soft: 0.4, shine: 0.85, bounce: [0.65, 0.95, 1.2] },
  "cheese-low": { map: "cheese", soft: 0.4, shine: 0.85, bounce: [0.65, 0.95, 1.2] },
  tomato: { map: "tomato", soft: 0.35, shine: 1, bounce: [0.65, 1.05, 1.1] },
  lettuce: { map: "lettuce", soft: 0.2, shine: 0.85, through: 0.55, bounce: [0.95, 0.75, 1.15] },
  sauce: { map: "sauce", soft: 0.35, shine: 1, bounce: [0.75, 0.95, 1.1] },
  tray: { map: "box", soft: 0.1, shine: 0.5, bounce: [0.8, 0.95, 1.1] },
  lid: { map: "box", soft: 0.1, shine: 0.5, bounce: [0.8, 0.95, 1.1] },
  paper: { map: "paper", soft: 0.3, shine: 0.5, through: 0.25, bounce: [0.6, 0.95, 1.2] },
};

/** Film-like response (AgX), printed with a little more contrast and colour, as in a food photograph. */
ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace("vec3 CustomToneMapping( vec3 color ) { return color; }", `
vec3 CustomToneMapping( vec3 color ) {
  vec3 c = pow( max( AgXToneMapping( color ), 0.0 ), vec3( 1.0 / 2.2 ) );
  c = mix( c, c * c * ( 3.0 - 2.0 * c ), 0.62 );
  float grey = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  c = max( vec3( 0.0 ), mix( vec3( grey ), c, 1.36 ) );
  return pow( min( c, 1.0 ), vec3( 2.2 ) );
}`);

export type Panel = { at: [number, number, number]; to?: [number, number, number]; size: [number, number]; power: number; color: [number, number, number] };

export type Kitchen = Awaited<ReturnType<typeof build>>;

async function build() {
  const renderer = new WebGLRenderer({ antialias: true, alpha: false, stencil: true, powerPreference: "high-performance" });
  renderer.setClearColor(0x000000, 1);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = CustomToneMapping;
  renderer.toneMappingExposure = 0.9;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.domElement.setAttribute("aria-hidden", "true");

  const small = Math.min(screen.width, screen.height) < 700;
  const ktx = new KTX2Loader().setTranscoderPath(`${import.meta.env.BASE_URL}basis/`).detectSupport(renderer);
  const shapes = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const anisotropy = Math.min(small ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
  const textures = new Map<string, Promise<Texture>>();
  const texture = (name: string) => {
    let made = textures.get(name);
    if (!made) {
      made = ktx.loadAsync(mapUrl(name)).then((t: CompressedTexture) => {
        // Phones start one step down the chain: a quarter of the memory, still finer than their screens.
        if (small && t.mipmaps && t.mipmaps.length > 4 && t.image.width >= 2048) {
          t.mipmaps.shift();
          t.image = { width: t.image.width / 2, height: t.image.height / 2 } as CompressedTexture["image"];
        }
        t.anisotropy = anisotropy;
        t.needsUpdate = true;
        return t as Texture;
      });
      textures.set(name, made);
    }
    return made;
  };

  /** 1 while the layers stand apart, 0 when the burger is closed: how much of each other's shade they lose. */
  const apart = { value: 0 };
  const materials = new Map<string, Promise<Material>>();
  const material = (part: string): Promise<Material> => {
    const look = LOOKS[part];
    const key = look ? `${look.map}` : part;
    let made = materials.get(key);
    if (!made) {
      made = look ? food(look) : Promise.resolve(plain(part));
      materials.set(key, made);
    }
    return made;
  };
  const food = async (look: (typeof LOOKS)[string]) => {
    const [map, normalMap, orm] = await Promise.all([texture(`${look.map}-color`), texture(`${look.map}-normal`), texture(`${look.map}-orm`)]);
    const m = new MeshStandardMaterial({ map, normalMap, normalMapType: ObjectSpaceNormalMap, roughnessMap: orm, aoMap: orm, roughness: 1, metalness: 0 });
    m.side = look.through ? DoubleSide : 0;
    m.onBeforeCompile = (shader) => tissue(shader, look, apart);
    m.customProgramCacheKey = () => JSON.stringify(look);
    return m;
  };
  const plain = (part: string) => {
    if (part.startsWith("dew")) return new MeshStandardMaterial({ color: 0xffffff, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.22, depthWrite: false });
    return new MeshStandardMaterial({ vertexColors: true, roughness: part === "mark" ? 0.75 : 0.46, side: part === "mark" ? DoubleSide : 0 });
  };

  const files = new Map<string, Promise<Map<string, Group>>>();
  const load = (url: string) => {
    let made = files.get(url);
    if (!made) {
      made = shapes.loadAsync(url).then(async ({ scene }) => {
        const parts = new Map<string, Group>();
        await Promise.all([...scene.children].map(async (node) => {
          const group = new Group();
          const surface = await material(node.name);
          node.traverse((o) => { if (o instanceof Mesh) { o.material = surface; o.castShadow = !node.name.startsWith("dew"); o.receiveShadow = true; } });
          group.add(node);
          group.name = node.name;
          parts.set(node.name, group);
        }));
        return parts;
      });
      files.set(url, made);
    }
    return made;
  };

  const pmrem = new PMREMGenerator(renderer);
  /** The studio as the food sees it: softboxes in a dark room. */
  const room = (panels: Panel[], centre: Vector3, dark: number) => {
    const studio = new Scene();
    studio.background = new Color(dark, dark, dark);
    for (const { at, to = [0, 1.3, 0], size, power, color } of panels) {
      const light = power / (Math.PI * size[0] * size[1]);
      const sheet = new Mesh(new PlaneGeometry(size[0], size[1]), new MeshBasicMaterial({ color: new Color(color[0], color[1], color[2]).multiplyScalar(light), side: DoubleSide, toneMapped: false }));
      sheet.position.set(at[0], at[1], at[2]);
      sheet.lookAt(to[0], to[1], to[2]);
      studio.add(sheet);
    }
    const target = pmrem.fromScene(studio, 0.02, 0.1, 60, { position: centre });
    studio.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); o.material.dispose(); } });
    return target;
  };

  return {
    renderer, apart, room,
    /** A fresh set of the parts, sharing shapes and materials with every other set. */
    async parts(box = false) {
      const [burger, extra] = await Promise.all([load(burgerShapes), box ? load(boxShapes) : null]);
      const own = new Map<string, Group>();
      for (const [name, group] of [...burger, ...(extra ?? [])]) own.set(name, group.clone(true));
      return own;
    },
    dispose() {
      files.forEach((file) => void file.then((parts) => parts.forEach((g) => g.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); })), () => {}));
      textures.forEach((t) => void t.then((x) => x.dispose(), () => {}));
      materials.forEach((m) => void m.then((x) => x.dispose(), () => {}));
      ktx.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}

/** Food is not paint on plastic. This lets light bleed past the edge of shade, warms the crevices and lights leaves from behind. */
function tissue(shader: WebGLProgramParametersWithUniforms, look: (typeof LOOKS)[string], apart: { value: number }) {
  shader.uniforms.apart = apart;
  const [r, g, b] = look.bounce.map((v) => v.toFixed(3));
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>
uniform float apart;
      float inside( float facing ) { return ${look.soft.toFixed(3)} * ( max( 0.0, ( facing + 0.5 ) / 1.5 ) - max( 0.0, facing ) ) + ${(look.through ?? 0).toFixed(3)} * max( 0.0, - facing ); }`)
    .replace("#include <aomap_fragment>", `
      vec3 shades = texture2D( aoMap, vAoMapUv ).rgb;
      float shade = mix( shades.r, shades.b, apart );
      float ambientOcclusion = shade;
      vec3 warm = pow( vec3( max( shade, 0.02 ) ), vec3( ${r}, ${g}, ${b} ) );
      reflectedLight.indirectDiffuse *= warm;
      reflectedLight.directDiffuse *= mix( vec3( 1.0 ), warm, 0.55 );
      reflectedLight.indirectSpecular *= computeSpecularOcclusion( saturate( dot( geometryNormal, geometryViewDir ) ), shade, material.roughness ) * ${look.shine.toFixed(3)};
      reflectedLight.directSpecular *= mix( 1.0, shade, 0.6 ) * ${look.shine.toFixed(3)};
      #if NUM_DIR_LIGHTS > 0
      {
        vec3 inner = vec3( 0.0 );
        #pragma unroll_loop_start
        for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
          inner += directionalLights[ i ].color * inside( dot( geometryNormal, directionalLights[ i ].direction ) );
        }
        #pragma unroll_loop_end
        reflectedLight.directDiffuse += inner * warm * shade * BRDF_Lambert( diffuseColor.rgb );
      }
      #endif`);
}

/* One kitchen for the whole page. The last scene to leave turns off the lights. */
let kitchen: Promise<Kitchen> | null = null;
let guests = 0;
export function enter() {
  guests += 1;
  kitchen ??= build();
  const mine = kitchen;
  let gone = false;
  return {
    ready: mine,
    leave() {
      if (gone) return;
      gone = true;
      guests -= 1;
      if (guests) return;
      kitchen = null;
      void mine.then((k) => k.dispose(), () => {});
    },
  };
}
