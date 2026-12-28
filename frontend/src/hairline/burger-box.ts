import { Cam, clamp, facing, fit, hull, lerp, open, poly, proj, rad, ringAt, rrect, run, type Projector, type Ring, type Vec2 } from "./core/iso";
import { spring, stepS } from "./core/motion";
import { disposer, mk, pointer, register } from "./core/stage";
import { inject } from "./core/styles";

/**
 * Box: an empty takeaway burger box, for empty states. The pointer's height is
 * the hand on the lid: high opens it, low shuts it.
 *
 * The lid is a frustum hinged on the rim's far edge. Past 39 degrees the camera
 * sees into it, and it is painted behind the near walls; before that, over them.
 *
 * Drawn with the core of Hairline (MIT, github.com/lucasmarkes/hairline), kept unchanged in ./core.
 */
const A = 42, FOOT = 33, H = 19, LH = 27, SHUT = 6, MAX = 112, REST = 74, TURN = 39.2;

const LR = (pts: Vec2[]) => (pts[0][0] <= pts[pts.length - 1][0] ? pts : pts.slice().reverse());
const square = (half: number, r: number) => rrect(-half, -half, half, half, r, 8);

/** The runs of a closed outline that lie inside a convex one: what shows of a far panel through an opening. */
function through(shape: Vec2[], hole: Vec2[]) {
  const inside = ([x, y]: Vec2) => {
    let s = 0;
    return hole.every(([ax, ay], i) => {
      const [bx, by] = hole[(i + 1) % hole.length], c = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
      if (Math.abs(c) < 1e-6) return true;
      if (!s) s = Math.sign(c);
      return Math.sign(c) === s;
    });
  };
  const fine = shape.flatMap((p, i) => { const q = shape[(i + 1) % shape.length]; return Array.from({ length: 12 }, (_, k): Vec2 => [lerp(p[0], q[0], k / 12), lerp(p[1], q[1], k / 12)]); });
  const first = fine.findIndex((p) => !inside(p)), runs: Vec2[][] = [[]];
  for (let i = 0; i < fine.length; i++) {
    const p = fine[(i + Math.max(first, 0)) % fine.length];
    if (inside(p)) runs[runs.length - 1].push(p); else if (runs[runs.length - 1].length) runs.push([]);
  }
  return runs.filter((r) => r.length > 1).map(open).join("");
}

/** The lid open by th degrees, hinged on the far edge of the rim. */
function lid(P: Projector, th: number) {
  const s = Math.sin(rad(th)), c = Math.cos(rad(th));
  const at = (ring: Ring, w: number) => ring.map((q) => P(q.u, -A + (q.v + A) * c - w * s, H + (q.v + A) * s + w * c));
  const rim = square(A, 8), hole = at(square(A - 2, 6.5), 0), seen = th > TURN;
  return {
    sil: poly(hull([...at(rim, 0), ...at(square(FOOT, 6), LH)])),
    mouth: seen ? poly(hole) : "",
    panel: seen ? through(at(square(FOOT - 1, 5), LH - 1), hole) : poly(at(square(FOOT - 2.4, 4.5), LH)),
    lip: open(at(run(rim, (q) => q.nv > 0.05), 0)),
    seen,
  };
}

export type BoxHandle = {
  destroy(): void;
};

export function burgerBox(stage: HTMLElement): BoxHandle {
  inject(document);
  const svg = mk("svg", { viewBox: "0 0 400 320", "aria-hidden": "true" }, stage);
  const bag = disposer();

  // Fitted to the box with its lid as far back as it goes.
  const C = Cam(45, 0.5, 1.72), sn = Math.sin(rad(MAX)), cs = Math.cos(rad(MAX));
  fit(C, [[A, A, 0], [-A, A, H], [A, -A, H], [A, -A + 2 * A * cs, H + 2 * A * sn], [-A, -A + 2 * A * cs, H + 2 * A * sn]], 200, 166);
  const P = proj(C), front = facing(C);
  const rim = square(A, 8), hole = square(A - 2, 6.5), foot = square(FOOT, 6);

  const g = mk("g", {}, svg);
  mk("path", { d: poly(hull([...ringAt(P, foot, 0), ...ringAt(P, rim, H)])), class: "sil" }, g);
  mk("path", { d: poly(ringAt(P, hole, H)), class: "nf" }, g);
  const floor = mk("path", { d: through(ringAt(P, square(FOOT - 1, 5), 1), ringAt(P, hole, H)), class: "nf lo" }, g);

  const top = mk("g", {}, g), body = mk("g", {}, g), near = mk("g", {}, g);
  const shell = mk("path", { class: "sil" }, top), mouth = mk("path", { class: "nf" }, top), panel = mk("path", { class: "nf lo" }, top), lip = mk("path", { class: "nf sil" }, top);

  // the near walls: one opaque piece, so whatever stands in the box stands behind them
  const iF = LR(ringAt(P, run(hole, front), H)), oT = LR(ringAt(P, run(rim, front), H)), oB = LR(ringAt(P, run(foot, front), 0));
  mk("path", { d: poly([...iF, oT[oT.length - 1], ...oB.slice().reverse(), oT[0]]), class: "fo" }, near);
  mk("path", { d: open(oT), class: "nf lo" }, near);
  mk("path", { d: open(iF), class: "nf" }, near);
  mk("path", { d: open([oT[0], ...oB, oT[oT.length - 1]]), class: "nf sil" }, near);

  const turn = spring(REST);
  let drawn = NaN, held = false, y = 0;
  function draw() {
    if (turn.x === drawn) return;
    drawn = turn.x;
    const q = lid(P, drawn);
    shell.setAttribute("d", q.sil); mouth.setAttribute("d", q.mouth); panel.setAttribute("d", q.panel); lip.setAttribute("d", q.lip);
    if (q.seen) { if (top.nextSibling !== body) floor.after(top); } else if (near.nextSibling !== top) near.after(top);
  }
  const B = register(stage, (dt) => { const moving = stepS(turn, dt); draw(); return moving; });
  bag.add(B.unregister);

  /** The lid follows the pointer's height in the frame, which nothing in the drawing can move. */
  function aim() {
    turn.t = held ? lerp(MAX, SHUT, clamp((y - 50) / 200, 0, 1)) : REST;
    lip.classList.toggle("hi", held); floor.classList.toggle("hi", !held); floor.classList.toggle("lo", held);
    B.wake();
  }
  bag.add(pointer(stage, { move: (p) => { held = true; y = p[1]; aim(); }, leave: () => { held = false; aim(); } }));
  bag.add(() => svg.remove());
  aim();

  return { destroy: bag.dispose };
}
