import type { WebGLRenderer } from "three";

/** Add ?speed to the address to see how fast the 3D really runs on this machine. */
export const meter = new URLSearchParams(location.search).has("speed") ? start() : null;

function start() {
  const box = document.createElement("output");
  box.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:9999;padding:8px 12px;background:#000c;color:#fff;font:14px/1.5 monospace;white-space:pre;pointer-events:none";
  document.body.append(box);
  let times: number[] = [];
  return (passed: number, renderer: WebGLRenderer) => {
    times.push(passed * 1000);
    if (times.length < 60) return;
    const mean = times.reduce((a, b) => a + b) / times.length;
    const { width, height } = renderer.domElement;
    box.textContent = `${(1000 / mean).toFixed(0)} frames a second\nslowest ${Math.max(...times).toFixed(0)} ms\n${width} x ${height}, ${(renderer.info.render.triangles / 1000).toFixed(0)}k triangles`;
    times = [];
  };
}
