import { Box3, DirectionalLight, Group, Mesh, Scene, Vector3, type Object3D } from "three";
import { table } from "./dome";
import { LAYERS, STACK, type Kitchen, type LayerName, type Panel } from "./kitchen";
import { aim, blend, clamp, makeCamera, ramp, type Shot } from "./shot";
import type { Live } from "./live";

/* The opening: the dome lifts, the layers part and are named, everything closes again. */

/** How far each layer rises when they part. */
const GAPS = [0, 0.42, 0.72, 1.1, 1.42, 1.8, 2.22, 2.62, 3.12];
const BASE = 0.2;



const WHITE: [number, number, number] = [1, 0.94, 0.86], RED: [number, number, number] = [1, 0, 0.022];
const PANELS: Panel[] = [
  { at: [-4.2, 5.8, 2.0], size: [3, 3], power: 230, color: WHITE },
  { at: [3.4, 1.8, 5.6], size: [4, 4], power: 190, color: [1, 0.94, 0.88] },
  { at: [-3.6, 6.5, -4.4], size: [3, 3], power: 200, color: WHITE },
  { at: [0, 9.5, -0.8], to: [0, 2, 0], size: [1.8, 1.8], power: 240, color: [1, 0.9, 0.86] },
  { at: [4.2, 2.6, -3.6], size: [1.2, 3], power: 90, color: RED },
  { at: [-4.6, 1.0, -3.4], size: [1.6, 2.2], power: 30, color: RED },
];

export function sun(scene: Scene, at: [number, number, number], power: number, color: [number, number, number], shadow = 0, reach = 3.4, middle = 2) {
  const light = new DirectionalLight(undefined, power);
  light.color.setRGB(...color);
  light.position.set(...at);
  light.target.position.set(0, middle, 0);
  if (shadow) {
    light.castShadow = true;
    light.shadow.mapSize.set(shadow, shadow);
    Object.assign(light.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 24 });
    light.shadow.radius = 5;
    light.shadow.bias = -0.0006;
    light.shadow.normalBias = 0.012;
  }
  scene.add(light, light.target);
  return light;
}

export async function hero(kitchen: Kitchen): Promise<Live> {
  const parts = await kitchen.parts();
  const scene = new Scene(), camera = makeCamera(), burger = new Group(), twin = new Group();
  const studio = kitchen.room(PANELS, new Vector3(0, 1.3, 0), 0.002);
  scene.environment = studio.texture;
  const small = Math.min(screen.width, screen.height) < 700;
  sun(scene, [-4.2, 7.0, 3.4], 5.2, WHITE, small ? 1024 : 2048);
  sun(scene, [-3.6, 7.2, -4.4], 3.0, WHITE);

  const layers = new Map<LayerName, Object3D>(), edge: { r: number; y: number }[] = [];
  const mirrored = new Map<LayerName, Object3D>();
  const setting = table();
  for (const name of STACK) {
    const layer = new Group();
    for (const part of LAYERS[name]) layer.add(parts.get(part)!);
    const size = new Box3().setFromObject(layer);
    edge.push({ r: Math.max(size.max.x, size.max.z, -size.min.x, -size.min.z), y: name === "patty-lower" ? size.max.y - 0.1 : (size.min.y + size.max.y) / 2 });
    layers.set(name, layer);
    burger.add(layer);
    if (["heel", "pickles", "patty-lower"].includes(name)) {
      const copy = layer.clone(true);
      copy.traverse((o) => { if (o instanceof Mesh) { const real = o.material; o.material = Object.assign(real.clone(), setting.inPlinth, { onBeforeCompile: real.onBeforeCompile, customProgramCacheKey: real.customProgramCacheKey }); o.castShadow = false; o.renderOrder = -3; } });
      mirrored.set(name, copy);
      twin.add(copy);
    }
  }
  parts.get("half-high")!.position.y = -0.012; // pressed into its other half, so the cut does not show here
  twin.scale.y = -1;
  scene.add(setting.all, burger, twin);

  // named from the top down, as the list on the page is
  const names = STACK.map((_, i) => STACK.length - 1 - i);
  const point = new Vector3();
  let heights = GAPS.map(() => 0);

  const shots = (wide: boolean): Record<"start" | "close" | "open" | "end", Shot> => wide ? {
    start: { wide: 3.9, high: 3.75, middle: 1.75, x: 0.72, y: 0.52, fillX: 0.5, fillY: 0.8, tilt: 0.105 },
    close: { wide: 2.6, high: 2.35, middle: 1.3, x: 0.5, y: 0.5, fillX: 0.7, fillY: 0.72, tilt: 0.1 },
    open: { wide: 2.6, high: 5.35, middle: 2.8, x: 0.5, y: 0.5, fillX: 0.42, fillY: 0.8, tilt: 0.12 },
    end: { wide: 3.9, high: 3.75, middle: 1.75, x: 0.5, y: 0.5, fillX: 0.6, fillY: 0.78, tilt: 0.105 },
  } : {
    start: { wide: 3.9, high: 3.75, middle: 1.75, x: 0.5, y: 0.51, fillX: 0.92, fillY: 0.5, tilt: 0.1 },
    close: { wide: 2.6, high: 2.35, middle: 1.3, x: 0.5, y: 0.48, fillX: 0.86, fillY: 0.5, tilt: 0.1 },
    open: { wide: 2.5, high: 5.35, middle: 2.8, x: 0.31, y: 0.43, fillX: 0.58, fillY: 0.6, tilt: 0.12 },
    end: { wide: 3.9, high: 3.75, middle: 1.75, x: 0.5, y: 0.5, fillX: 0.92, fillY: 0.6, tilt: 0.1 },
  };

  return {
    scene, camera,
    /** at: how far the page is scrolled through the scene. time: seconds, for the turning that never stops. */
    pose(at, time, width, height) {
      const s = shots(width >= height);
      const lift = ramp(at, 0, 0.26) - ramp(at, 0.76, 1);
      const part = ramp(at, 0.17, 0.43) - ramp(at, 0.61, 0.86);
      const drift = clamp((at - 0.38) / 0.26);
      setting.dome.position.set(0, BASE + 0.002 + 5.6 * lift, 0);
      setting.dome.rotation.set(0.1 * Math.sin(Math.PI * lift), 0, 0.05 * Math.sin(Math.PI * lift));
      setting.fade(1 - ramp(lift, 0.55, 1));
      heights = GAPS.map((gap, n) => BASE + gap * (0.93 + 0.12 * drift) * clamp(part * 1.12 - (0.12 * Math.abs(n - 4)) / 4));
      STACK.forEach((name, n) => { layers.get(name)!.position.y = heights[n]; const copy = mirrored.get(name); if (copy) copy.position.y = heights[n]; });
      twin.position.y = 2 * BASE;
      burger.rotation.y = twin.rotation.y = -0.35 + 3.3 * at + 0.16 * time;
      kitchen.apart.value = clamp(part * 1.4);
      // The first two moves overlap, so the camera never comes to a stop between them.
      const near = ramp(at, 0, 0.24), far = ramp(at, 0.14, 0.4);
      if (at < 0.6) aim(camera, width, height, blend(s.start, s.close, near), s.open, far);
      else aim(camera, width, height, s.open, s.end, ramp(at, 0.61, 0.94));
    },
    anchor(index, width, height) {
      const n = names[index];
      point.set(edge[n].r + 0.04, edge[n].y + heights[n], 0).project(camera);
      return [((point.x + 1) / 2) * width, ((1 - point.y) / 2) * height];
    },
    dispose() { studio.dispose(); setting.dispose(); mirrored.forEach((m) => m.traverse((o) => { if (o instanceof Mesh) o.material.dispose(); })); },
  };
}
