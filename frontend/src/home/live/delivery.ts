import { Group, Matrix4, Scene, Vector3 } from "three";
import { sun } from "./hero";
import { LAYERS, STACK, type Kitchen, type Panel } from "./kitchen";
import { aim, blend, clamp, makeCamera, mix, ramp, type Shot } from "./shot";
import { OPENED } from "./index";
import type { Live } from "./live";

/* The takeaway box: its lid opens, the burger rises out of it, grows, and is cut through the middle. */



const RIM = 1.42, HIGH = 0.74, LID = 1.3, CARD = 0.028, CUT = 0.79, SEAT = 0.075;
const TURN = (32 * Math.PI) / 180, SHUT = 0.035, WIDE_OPEN = 1.885;
const LOWER = new Set(["heel", "pickles", "patty", "cheese-low", "half-low"]);

const PANELS: Panel[] = [
  { at: [-4.6, 5.0, -2.2], size: [3, 3], power: 260, color: [1, 0.93, 0.84] },
  { at: [3.0, 3.4, 5.4], size: [4, 4], power: 250, color: [1, 0.95, 0.9] },
  { at: [-3.8, 2.0, 4.6], size: [3, 3], power: 200, color: [1, 0.94, 0.88] },
  { at: [4.6, 2.2, -3.0], size: [1.2, 3.4], power: 110, color: [1, 0.1, 0.08] },
];

export async function delivery(kitchen: Kitchen): Promise<Live> {
  const parts = await kitchen.parts(true);
  const scene = new Scene(), camera = makeCamera(), box = new Group(), lid = new Group(), low = new Group(), high = new Group();
  const studio = kitchen.room(PANELS, new Vector3(0, 1, 0), 0.004);
  scene.environment = studio.texture;
  const small = Math.min(screen.width, screen.height) < 700;
  sun(scene, [-3.2, 6.4, 4.2], 3.6, [1, 0.94, 0.87], small ? 1024 : 2048, 3.2, 1.2);
  sun(scene, [-4.6, 5.0, -2.6], 2.6, [1, 0.93, 0.84]);

  const under = sun(scene, [1.2, -1.6, 6], 0, [1, 0.9, 0.8], 0, 0, 1.6); // shows the cut face of the upper half

  for (const name of ["tray", "paper", "mark"]) box.add(parts.get(name)!);
  lid.add(parts.get("lid")!);
  box.add(lid);
  box.rotation.y = TURN;
  for (const layer of STACK) for (const part of LAYERS[layer]) (LOWER.has(part) ? low : high).add(parts.get(part)!);
  scene.add(box, low, high);
  lid.matrixAutoUpdate = low.matrixAutoUpdate = high.matrixAutoUpdate = false;
  const hinge = new Vector3(0, HIGH + CARD, -(RIM + 0.02));
  const shut = new Matrix4().makeTranslation(0, HIGH + LID + CARD, 0).multiply(new Matrix4().makeRotationZ(Math.PI));
  const m = new Matrix4(), whole = new Matrix4();

  const shots = (wide: boolean): Record<"box" | "burger" | "halves", Shot> => wide ? {
    box: { wide: 4.4, high: 4.5, middle: 1.75, x: 0.71, y: 0.53, fillX: 0.44, fillY: 0.8, tilt: 0.24 },
    burger: { wide: 2.7, high: 2.5, middle: 1.45, x: 0.7, y: 0.5, fillX: 0.42, fillY: 0.66, tilt: 0.16 },
    halves: { wide: 2.9, high: 3.55, middle: 1.62, x: 0.7, y: 0.565, fillX: 0.42, fillY: 0.73, tilt: 0.16 },
  } : {
    box: { wide: 4.2, high: 4.4, middle: 1.75, x: 0.53, y: 0.5, fillX: 0.88, fillY: 0.92, tilt: 0.24 },
    burger: { wide: 2.7, high: 2.5, middle: 1.45, x: 0.5, y: 0.5, fillX: 0.8, fillY: 0.72, tilt: 0.16 },
    halves: { wide: 2.9, high: 3.55, middle: 1.62, x: 0.5, y: 0.5, fillX: 0.86, fillY: 0.94, tilt: 0.16 },
  };

  return {
    scene, camera,
    pose(at, time, width, height) {
      const s = shots(width >= height * 1.15);
      const u = clamp((at - OPENED) / (1 - OPENED));
      const rise = ramp(u, 0, 0.42), away = ramp(u, 0.03, 0.52), part = ramp(u, 0.4, 0.96);
      const swing = mix(SHUT, WIDE_OPEN, ramp(at, 0, OPENED));
      box.position.set(0, -9 * away, 0);
      box.visible = away < 0.999;
      lid.matrix.makeTranslation(hinge.x, hinge.y, hinge.z).multiply(m.makeRotationX(-swing)).multiply(m.makeTranslation(-hinge.x, -hinge.y, -hinge.z)).multiply(shut);
      // In the box it sits still. Once out it turns with the scroll and sways a little on its own.
      const yaw = TURN + 1.5 * u + rise * 0.22 * Math.sin(time * 0.55);
      const size = mix(0.87, 1, rise);
      whole.makeTranslation(0, SEAT + 0.55 * rise + rise * 0.02 * Math.sin(time * 0.9), 0).multiply(m.makeRotationY(yaw)).multiply(m.makeScale(size, size, size));
      low.matrix.makeTranslation(0, CUT + 0.55 * rise, 0).multiply(m.makeRotationX(0.3 * part)).multiply(m.makeTranslation(0, -CUT - 0.55 * rise - 0.46 * part, 0)).multiply(whole);
      high.matrix.makeTranslation(0, CUT + 0.55 * rise, 0).multiply(m.makeRotationX(-0.36 * part)).multiply(m.makeTranslation(0, -CUT - 0.55 * rise + 0.66 * part, 0)).multiply(whole);
      under.intensity = 2.2 * part;
      kitchen.apart.value = part;
      const near = ramp(u, 0, 0.5);
      aim(camera, width, height, blend(s.box, s.burger, near), s.halves, ramp(u, 0.36, 0.96));
    },
    dispose() { studio.dispose(); },
  };
}
