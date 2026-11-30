// Coral Bay: Underworld - Post-processing: anti-aliased HDR frame, bloom on light sources, filmic tone mapping
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Sunlit walls peak near 1.1 in the HDR frame; lamps, neon and lit windows are drawn brighter than
// GLOW_FROM, so they are all that glows.
const GLOW_FROM = 1.3;
const GLOW_KNEE = 0.6;

// What bloom picks up, judged on the brightest channel so that red, blue and purple neon glow as
// readily as white light. Pixels that are not finite numbers are dropped: blurred, a single one
// would wipe out the whole frame.
const GLOW_SHADER = `
  uniform sampler2D tDiffuse;
  uniform float luminosityThreshold;
  uniform float smoothWidth;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tDiffuse, vUv).rgb;
    float v = max(c.r, max(c.g, c.b));
    if (isnan(v) || isinf(v)) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
      return;
    }
    float k = smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, v);
    gl_FragColor = vec4(min(c, vec3(16.0)) * k, 1.0);
  }`;

export function createPost(renderer, scene, view, { pixelRatio, samples }) {
  const target = new THREE.WebGLRenderTarget(1280, 720, { type: THREE.HalfFloatType, samples });
  const composer = new EffectComposer(renderer, target);
  composer.setPixelRatio(pixelRatio);
  composer.addPass(new RenderPass(scene, view));

  const bloom = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.42, 0.55, GLOW_FROM);
  bloom.materialHighPassFilter.fragmentShader = GLOW_SHADER;
  bloom.materialHighPassFilter.needsUpdate = true;
  bloom.highPassUniforms.smoothWidth.value = GLOW_KNEE;
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  return {
    setSize(width, height) {
      composer.setSize(width, height);
    },
    render() {
      composer.render();
    },
  };
}
