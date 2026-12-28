import { AdditiveBlending, BackSide, CircleGeometry, FrontSide, Group, LatheGeometry, Mesh, MeshBasicMaterial, ShaderMaterial, Vector2, EqualStencilFunc, AlwaysStencilFunc, KeepStencilOp, ReplaceStencilOp } from "three";

/* The glass dome, the lacquered plinth and the dark table. They are round, so only the burger ever needs to turn.
   Their softboxes are worked out exactly, per pixel, which keeps the highlights sharp at any size. */

const SOFTBOXES = `
  // how much of a softbox a mirrored ray meets: 1 inside, soft at the edge
  float box( vec3 from, vec3 way, vec3 at, vec3 across, vec3 up, vec2 half_, float edge ) {
    vec3 n = normalize( cross( across, up ) );
    float d = dot( way, n );
    float t = dot( at - from, n ) / ( abs( d ) < 1e-4 ? 1e-4 : d );
    if ( t < 0.0 ) return 0.0;
    vec3 hit = from + way * t - at;
    vec2 q = abs( vec2( dot( hit, across ), dot( hit, up ) ) ) / half_;
    vec2 e = smoothstep( vec2( 1.0 + edge ), vec2( 1.0 - edge ), q );
    return e.x * e.y;
  }
  float glow( vec3 from, vec3 way, vec3 at, vec3 across, vec3 up, vec2 half_ ) {
    vec3 n = normalize( cross( across, up ) );
    float d = dot( way, n );
    float t = dot( at - from, n ) / ( abs( d ) < 1e-4 ? 1e-4 : d );
    if ( t < 0.0 ) return 0.0;
    vec3 hit = from + way * t - at;
    float r = length( vec2( dot( hit, across ), dot( hit, up ) ) / half_ );
    return pow( max( 0.0, 1.0 - r ), 1.7 );
  }
  vec3 studio( vec3 from, vec3 way ) {
    vec3 c = vec3( 0.0 );
    c += vec3( 1.0, 0.95, 0.93 ) * 9.0 * box( from, way, vec3( -4.6, 2.6, 1.2 ), normalize( vec3( 0.25, 0.0, 1.0 ) ), vec3( 0.0, 1.0, 0.0 ), vec2( 0.16, 2.2 ), 0.35 );
    c += vec3( 1.0, 0.0, 0.022 ) * 6.0 * box( from, way, vec3( 4.8, 2.4, -0.6 ), normalize( vec3( 0.12, 0.0, 1.0 ) ), vec3( 0.0, 1.0, 0.0 ), vec2( 0.2, 2.3 ), 0.35 );
    c += vec3( 1.0, 0.0, 0.022 ) * 0.5 * glow( from, way, vec3( 0.8, 2.2, -7.0 ), vec3( 1.0, 0.0, 0.0 ), vec3( 0.0, 1.0, 0.0 ), vec2( 6.0, 3.4 ) );
    c += vec3( 1.0, 0.0, 0.022 ) * 0.45 * glow( from, way, vec3( 5.6, 3.4, 1.5 ), vec3( 0.26, 0.0, -0.97 ), vec3( 0.0, 1.0, 0.0 ), vec2( 2.2, 3.6 ) );
    return c;
  }
  float mirror( float c, float f0 ) { return f0 + ( 1.0 - f0 ) * pow( 1.0 - clamp( c, 0.0, 1.0 ), 5.0 ); }`;

const vertexShader = `
  varying vec3 vAt; varying vec3 vNormal_;
  void main() {
    vec4 at = modelMatrix * vec4( position, 1.0 );
    vAt = at.xyz;
    vNormal_ = normalize( mat3( modelMatrix ) * normal );
    gl_Position = projectionMatrix * viewMatrix * at;
  }`;
const END = "\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n";

const glass = (back: boolean) => new ShaderMaterial({
  transparent: true, depthWrite: false, blending: AdditiveBlending, side: back ? BackSide : FrontSide, uniforms: { seen: { value: 1 } }, vertexShader,
  fragmentShader: `varying vec3 vAt; varying vec3 vNormal_; uniform float seen; ${SOFTBOXES}
  void main() {
    vec3 n = normalize( vNormal_ ) * ${back ? "-1.0" : "1.0"};
    vec3 eye = normalize( vAt - cameraPosition );
    float facing = abs( dot( n, eye ) );
    vec3 c = studio( vAt, reflect( eye, n ) ) * mirror( facing, 0.05 );
    ${back ? `
    // the red light behind the table, caught and bent by the far wall
    float rim = pow( 1.0 - facing, 1.6 );
    float high = smoothstep( 0.1, 1.6, vAt.y - 0.2 ) ;
    c += vec3( 1.0, 0.0, 0.022 ) * ( 0.045 + 0.05 * rim ) * ( 0.5 + 0.5 * high );` : `
    c += vec3( 1.0, 0.08, 0.09 ) * 0.05 * pow( 1.0 - facing, 3.0 );`}
    gl_FragColor = vec4( c * seen, 1.0 );${END}
  }`,
});

export function table() {
  const all = new Group(), dome = new Group();
  const R = 1.72, WALL = 1.35;
  const outer = [new Vector2(R + 0.045, 0), new Vector2(R + 0.05, 0.03), new Vector2(R + 0.02, 0.07), new Vector2(R, 0.12), new Vector2(R, 0.5), new Vector2(R, 0.95), new Vector2(R, WALL)];
  for (let d = 2; d <= 88; d += 2) { const a = (d * Math.PI) / 180; outer.push(new Vector2(R * Math.cos(a), WALL + 1.62 * Math.sin(a))); }
  outer.push(new Vector2(0.0005, WALL + 1.62));
  const TOP = WALL + 1.62;
  const knob = [new Vector2(0.1, TOP - 0.005), new Vector2(0.085, TOP + 0.05), new Vector2(0.07, TOP + 0.09)];
  for (let d = -66; d <= 90; d += 6) { const a = (d * Math.PI) / 180; knob.push(new Vector2(Math.max(0.0005, 0.19 * Math.cos(a)), TOP + 0.245 + 0.17 * Math.sin(a))); }
  const walls = new LatheGeometry(outer, 128), top = new LatheGeometry(knob, 48);
  const far = glass(true), near = glass(false);
  for (const shape of [walls, top]) {
    const a = new Mesh(shape, far), b = new Mesh(shape, near);
    a.renderOrder = -5; // behind the burger
    b.renderOrder = 20;
    dome.add(a, b);
  }

  const lacquer = new ShaderMaterial({
    vertexShader,
    fragmentShader: `varying vec3 vAt; varying vec3 vNormal_; ${SOFTBOXES}
    void main() {
      vec3 n = normalize( vNormal_ ); vec3 eye = normalize( vAt - cameraPosition );
      gl_FragColor = vec4( vec3( 0.0012, 0.0006, 0.0008 ) + studio( vAt, reflect( eye, n ) ) / ( 1.0 + 40.0 * length( fwidth( n ) ) ) * mirror( abs( dot( n, eye ) ), 0.04 ), 1.0 );${END}
    }`,
  });
  const sides = new Mesh(new LatheGeometry([new Vector2(1.9, 0), new Vector2(1.935, 0.01), new Vector2(1.95, 0.035), new Vector2(1.95, 0.165), new Vector2(1.935, 0.19), new Vector2(1.9, 0.2)], 160), lacquer);
  // The top is drawn twice: first it marks where a reflection may show, then it lies over that reflection like a coat of varnish.
  const disc = new CircleGeometry(1.902, 160).rotateX(-Math.PI / 2);
  const mark = new Mesh(disc, new MeshBasicMaterial({ color: 0, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: AlwaysStencilFunc, stencilZPass: ReplaceStencilOp }));
  const varnish = new Mesh(disc, new ShaderMaterial({
    transparent: true, depthWrite: false, vertexShader,
    fragmentShader: `varying vec3 vAt; ${SOFTBOXES}
    void main() {
      vec3 eye = normalize( vAt - cameraPosition ); float f = mirror( abs( eye.y ), 0.04 );
      gl_FragColor = vec4( studio( vAt, reflect( eye, vec3( 0.0, 1.0, 0.0 ) ) ) * f, 1.0 - clamp( f * 1.5, 0.0, 0.5 ) );${END}
    }`,
  }));
  mark.position.y = varnish.position.y = 0.2;
  mark.renderOrder = -4;
  varnish.renderOrder = -2;

  const floor = new Mesh(new CircleGeometry(40, 64).rotateX(-Math.PI / 2), new ShaderMaterial({
    depthWrite: false, vertexShader,
    fragmentShader: `varying vec3 vAt;
    void main() {
      vec2 p = ( vAt.xz - vec2( 0.4, -1.6 ) ) / vec2( 6.4, 5.0 );
      float pool = exp( - dot( p, p ) * 1.7 );
      float under = smoothstep( 1.85, 2.9, length( vAt.xz ) );
      vec3 c = vec3( 1.0, 0.0, 0.022 ) * 0.009 * pool * mix( 0.25, 1.0, under );
      gl_FragColor = vec4( c, 1.0 );${END}
    }`,
  }));
  floor.renderOrder = -10;
  sides.renderOrder = -6;
  all.add(floor, sides, mark, varnish, dome);
  return {
    all, dome,
    /** Materials of the mirrored burger only draw where the plinth's top is. */
    inPlinth: { stencilWrite: true, stencilRef: 1, stencilFunc: EqualStencilFunc, stencilZPass: KeepStencilOp },
    fade(seen: number) { far.uniforms.seen.value = near.uniforms.seen.value = seen; dome.visible = seen > 0.001; },
    dispose() { all.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as ShaderMaterial).dispose(); } }); },
  };
}
