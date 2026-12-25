// After the picture: glow, colour grade, vignette, a breath of film grain.
import * as T from '../../vendor/three.js';
const GRADE = { uniforms: { tDiffuse: { value: null }, uExp: { value: 1 }, uTint: { value: new T.Color(1, 1, 1) }, uSat: { value: 1.08 }, uVig: { value: .34 }, uHurt: { value: 0 }, uTime: { value: 0 }, uGrain: { value: .025 }, uSlow: { value: 0 }, uFade: { value: 0 }, uBright: { value: 1 }, uInk: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uExp, uSat, uVig, uHurt, uTime, uGrain, uSlow, uFade, uBright, uInk; uniform vec3 uTint; varying vec2 vUv;
  vec3 aces(vec3 v) { v *= 0.78; mat3 a = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777), b = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602); v = a * v; v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081); return clamp(b * v, 0.0, 1.0); }
  float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime) * 43758.5453); }
  void main() { vec2 q = vUv - 0.5; float r = dot(q, q); vec3 c = texture2D(tDiffuse, vUv).rgb; if (uSlow > 0.0) { vec2 o = q * r * 0.022 * uSlow; c.r = texture2D(tDiffuse, vUv + o).r; c.b = texture2D(tDiffuse, vUv - o).b; }
  c = min(c, vec3(24.0)) * uExp * uTint * 1.25; c = aces(c); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, uSat - uSlow * 0.22); if (uInk > 0.0) c = mix(c, mix(vec3(0.07, 0.06, 0.06), vec3(0.94, 0.90, 0.80), smoothstep(0.08, 0.62, l)), uInk); c *= 1.0 - uVig * smoothstep(0.12, 0.62, r); c = mix(c, vec3(0.45, 0.01, 0.01), uHurt * smoothstep(0.08, 0.5, r));
  c = pow(c, vec3(1.0 / (2.2 * uBright))); c += (h(vUv * 913.0) - 0.5) * uGrain; gl_FragColor = vec4(c * (1.0 - uFade), 1.0); }` };
export class Post {
  constructor(renderer, scene, camera, { bloom = true, samples = 4 } = {}) {
    this.r = renderer; renderer.toneMapping = T.NoToneMapping; const s = renderer.getDrawingBufferSize(new T.Vector2()), rt = new T.WebGLRenderTarget(s.x, s.y, { type: T.HalfFloatType, samples }); this.c = new T.EffectComposer(renderer, rt); this.c.setPixelRatio(1); this.pass = new T.RenderPass(scene, camera); this.c.addPass(this.pass); if (bloom) this.c.addPass(new T.ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: GRADE.vertexShader, fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { vec4 c = texture2D(tDiffuse, vUv); float m = max(c.r, max(c.g, c.b)); if (!(m >= 0.0)) c = vec4(0.0, 0.0, 0.0, 1.0); gl_FragColor = vec4(c.rgb * min(1.0, 5.0 / max(m, 0.001)), 1.0); }' })); if (bloom) { this.bloom = new T.UnrealBloomPass(new T.Vector2(s.x / 2, s.y / 2), .26, .55, 1.35); this.c.addPass(this.bloom); }
    this.g = new T.ShaderPass(GRADE); this.g.renderToScreen = true; this.c.addPass(this.g); this.u = this.g.uniforms;
  }
  size(w, h) { this.c.setSize(w, h); }
  render(dt) { this.u.uTime.value = (this.u.uTime.value + dt) % 10; this.c.render(dt); }
  dispose() { this.c.dispose(); this.bloom?.dispose(); }
}
