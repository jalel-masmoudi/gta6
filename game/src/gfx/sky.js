// Coral Bay: Underworld - Golden-hour sky, sun, lighting, fog and the ocean
import * as THREE from 'three';

export const SUN_DIR = new THREE.Vector3(-0.72, 0.3, 0.42).normalize();
const HORIZON = new THREE.Color(0xffa36b);
const ZENITH = new THREE.Color(0x2b3f8f);
const HAZE = new THREE.Color(0xe59a86);

export function createAtmosphere(scene, renderer, { shadowMapSize = 2048 } = {}) {
  scene.background = HAZE.clone();
  scene.fog = new THREE.Fog(HAZE.clone(), 60, 330);

  // Sky dome: a vertical gradient with a glowing sun, always centred on the camera.
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(700, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        sunDir: { value: SUN_DIR },
        horizon: { value: HORIZON },
        zenith: { value: ZENITH },
        haze: { value: HAZE },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 sunDir, horizon, zenith, haze;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(horizon, zenith, pow(h, 0.55));
          col = mix(haze, col, smoothstep(0.0, 0.18, d.y));
          float s = max(dot(d, sunDir), 0.0);
          col += vec3(1.0, 0.55, 0.25) * pow(s, 6.0) * 0.4;
          col += vec3(1.0, 0.8, 0.5) * pow(s, 90.0) * 0.7;
          col += vec3(1.0, 0.95, 0.85) * smoothstep(0.9993, 0.9997, s) * 4.0;
          // Thin cloud bands near the horizon.
          float band = sin(d.y * 60.0 + sin(d.x * 5.0 + d.z * 3.0) * 2.5);
          col += vec3(1.0, 0.62, 0.5) * smoothstep(0.55, 1.0, band) * (1.0 - smoothstep(0.04, 0.32, d.y)) * 0.22;
          gl_FragColor = vec4(col, 1.0);
        }`,
    })
  );
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);

  // The same sky lights the world and shows up in its reflections: car paint, glass towers and
  // the sheen on the road all mirror the sunset.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const skyOnly = new THREE.Scene();
  skyOnly.add(new THREE.Mesh(sky.geometry, sky.material));
  scene.environment = pmrem.fromScene(skyOnly, 0, 1, 1000).texture;
  scene.environmentIntensity = 0.75;
  pmrem.dispose();

  // Fill light: cool from the sky, warm where it bounces off the sunlit ground, so shaded walls
  // keep their colour.
  scene.add(new THREE.HemisphereLight(0xbfd0ff, 0xffb38a, 1.0));

  const sun = new THREE.DirectionalLight(0xffc48f, 3.0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 320;
  const R = 90;
  sun.shadow.camera.left = -R;
  sun.shadow.camera.right = R;
  sun.shadow.camera.top = R;
  sun.shadow.camera.bottom = -R;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.06;
  scene.add(sun, sun.target);

  // Ocean: animated ripples, sky reflection and a sun glitter path.
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(3200, 3200, 1, 1),
    new THREE.ShaderMaterial({
      fog: false,
      uniforms: {
        time: { value: 0 },
        sunDir: { value: SUN_DIR },
        deep: { value: new THREE.Color(0x0b3a5c) },
        shallow: { value: new THREE.Color(0x1e8fa3) },
        skyCol: { value: HORIZON },
        haze: { value: HAZE },
      },
      vertexShader: `
        varying vec3 vWorld;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vWorld = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `
        uniform float time;
        uniform vec3 sunDir, deep, shallow, skyCol, haze;
        varying vec3 vWorld;
        float wave(vec2 p, vec2 d, float f, float sp) { return sin(dot(p, d) * f + time * sp); }
        void main() {
          vec2 p = vWorld.xz;
          float dx = wave(p, vec2(0.8, 0.6), 0.9, 1.3) + 0.6 * wave(p, vec2(-0.5, 0.86), 2.1, 1.9) + 0.35 * wave(p, vec2(0.2, -0.98), 4.3, 2.6);
          float dz = wave(p, vec2(0.6, -0.8), 1.1, 1.1) + 0.6 * wave(p, vec2(0.9, 0.42), 2.6, 2.2) + 0.35 * wave(p, vec2(-0.97, 0.2), 4.9, 2.9);
          vec3 n = normalize(vec3(dx * 0.09, 1.0, dz * 0.09));
          vec3 v = normalize(cameraPosition - vWorld);
          float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
          float beach = step(vWorld.x, 23.0) * step(9.0, vWorld.z) * step(vWorld.z, 234.0);
          float shore = smoothstep(-40.0, 21.0, vWorld.x) * step(vWorld.x, 30.0);
          vec3 col = mix(mix(deep, shallow, shore * 0.8), skyCol, 0.18 + fres * 0.72);
          vec3 r = reflect(-sunDir, n);
          col += vec3(1.0, 0.72, 0.42) * pow(max(dot(r, v), 0.0), 140.0) * 3.0;
          col += vec3(1.0, 0.6, 0.35) * pow(max(dot(r, v), 0.0), 12.0) * 0.22;
          // Foam where the swell meets the beach.
          float foam = smoothstep(0.75, 1.0, sin(vWorld.x * 1.6 - time * 1.4 + sin(p.y * 0.35) * 1.5)) * smoothstep(12.0, 20.5, vWorld.x) * beach;
          col = mix(col, vec3(1.0), foam * 0.75);
          float dist = length(cameraPosition - vWorld);
          col = mix(col, haze, smoothstep(120.0, 520.0, dist));
          gl_FragColor = vec4(col, 1.0);
        }`,
    })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(120, -0.35, 120); // the island sits on top of it
  scene.add(water);

  return {
    update(time, focus, camera) {
      sky.position.copy(camera.position);
      water.material.uniforms.time.value = time;
      // Keep the shadow box around the action, snapped so shadows do not shimmer.
      const fx = Math.round(focus.x / 2) * 2;
      const fz = Math.round(focus.z / 2) * 2;
      sun.target.position.set(fx, 0, fz);
      sun.position.set(fx + SUN_DIR.x * 160, SUN_DIR.y * 160, fz + SUN_DIR.z * 160);
    },
  };
}
