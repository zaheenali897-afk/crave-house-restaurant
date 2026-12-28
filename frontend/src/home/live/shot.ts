import { PerspectiveCamera, Vector3 } from "three";

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 before a, 1 after b, soft at both ends. */
export const ramp = (t: number, a: number, b: number) => { const x = clamp((t - a) / (b - a)); return x * x * (3 - 2 * x); };

/** What the camera frames: a thing this wide and high, its middle at a height, filling a share of the window around a point of it. */
export type Shot = { wide: number; high: number; middle: number; x: number; y: number; fillX: number; fillY: number; tilt: number };

export const LENS = 16.1;
const REACH = Math.tan((LENS / 2) * (Math.PI / 180)) * 2;

export const makeCamera = () => new PerspectiveCamera(LENS, 1, 1, 200);

export const blend = (a: Shot, b: Shot, t: number): Shot =>
  Object.fromEntries(Object.entries(a).map(([key, value]) => [key, mix(value, b[key as keyof Shot], t)])) as Shot;

/** Between two shots; the distance is mixed by ratio, so moving in and out has an even speed. */
export function aim(camera: PerspectiveCamera, width: number, height: number, from: Shot, to: Shot, t: number) {
  const aspect = width / height;
  const away = (s: Shot) => Math.max(s.high / (s.fillY * REACH), s.wide / (s.fillX * REACH * aspect));
  const reach = Math.exp(mix(Math.log(away(from)), Math.log(away(to)), t));
  const tilt = mix(from.tilt, to.tilt, t), middle = mix(from.middle, to.middle, t);
  camera.position.set(0, middle + Math.sin(tilt) * reach, Math.cos(tilt) * reach);
  camera.up.set(0, 1, 0);
  camera.lookAt(new Vector3(0, middle, 0));
  camera.aspect = aspect;
  // sliding the picture, not turning the camera, so the burger does not lean at the side of the window
  camera.setViewOffset(width, height, (0.5 - mix(from.x, to.x, t)) * width, (0.5 - mix(from.y, to.y, t)) * height, width, height);
  camera.updateMatrixWorld();
}
