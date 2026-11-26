// Photo-real rooms: each concept image is a mesh displaced by its depth map.
// Scroll walks the camera in, the pointer shifts the viewpoint, a soft wipe reveals the next room.
import * as THREE from 'three';

const HFOV = (62 * Math.PI) / 180;
const NEAR_D = 2.8, FAR_D = 9;
const WALK = 0.3, LOOK_X = 0.16, LOOK_Y = 0.08;

const VERTEX = /* glsl */ `
  uniform sampler2D depthMap;
  uniform float nearD, farD;
  uniform vec2 halfSize;
  const float SKIRT = 0.07;
  varying vec2 vUv;
  void main() {
    vUv = uv * (1.0 + 2.0 * SKIRT) - SKIRT;
    float d = texture2D(depthMap, clamp(vUv, 0.0, 1.0)).r;
    float D = 1.0 / (1.0 / farD + d * (1.0 / nearD - 1.0 / farD));
    vec3 ray = vec3((vUv.x * 2.0 - 1.0) * halfSize.x, (vUv.y * 2.0 - 1.0) * halfSize.y, -1.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(ray * D, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D colorMap;
  uniform float reveal;
  uniform vec2 resolution;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(colorMap, clamp(vUv, 0.0, 1.0)).rgb;
    vec2 v = vUv - 0.5;
    c *= 1.0 - dot(v, v) * 0.35;
    // Soft wipe from left to right; reveal 1 = fully shown.
    float xs = gl_FragCoord.x / resolution.x;
    float edge = mix(-0.3, 1.0, reveal);
    float a = 1.0 - smoothstep(edge, edge + 0.3, xs);
    gl_FragColor = vec4(c, a);
    #include <colorspace_fragment>
  }
`;

export class DepthStage {
  constructor(host, names) {
    this.host = host;
    this.state = { index: 0, mix: 0, walk: 0 };
    this.pointer = new THREE.Vector2();
    this.look = new THREE.Vector2();
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.05, 100);
    this.size = new THREE.Vector2(1, 1);
    this.renderer = this.#makeRenderer();
    this.rooms = names.map(n => this.#makeRoom(n));
    this.#bindPointer();
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    this.clock = new THREE.Clock();
    this.#loop();
  }

  // index: room in view, mix: 0..1 crossfade to the next room, walk: 0..1 progress through the room.
  set(index, mix, walk) { Object.assign(this.state, { index, mix, walk }); }

  ready() { return Promise.all(this.rooms.map(r => r.loaded)); }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.host;
    this.camera.aspect = w / h;
    // Fill the screen: match the photo's width, or its height on tall screens.
    const halfX = Math.tan(HFOV / 2), halfY = halfX / 1.5;
    const fitHalfY = Math.min(halfY * 0.9, (halfX * 0.9) / this.camera.aspect);
    this.camera.fov = (2 * Math.atan(fitHalfY) * 180) / Math.PI;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.renderer.getDrawingBufferSize(this.size);
  }

  #makeRenderer() {
    const r = new THREE.WebGLRenderer({ antialias: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.autoClear = false;
    r.domElement.className = 'gl';
    this.host.prepend(r.domElement);
    return r;
  }

  #makeRoom(name) {
    const scene = new THREE.Scene();
    const uniforms = {
      colorMap: { value: null }, depthMap: { value: null }, reveal: { value: 1 }, resolution: { value: this.size },
      nearD: { value: NEAR_D }, farD: { value: FAR_D },
      halfSize: { value: new THREE.Vector2(Math.tan(HFOV / 2), Math.tan(HFOV / 2) / 1.5) },
    };
    const material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, transparent: true });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 400, 268), material);
    mesh.frustumCulled = false;
    scene.add(mesh);
    const loader = new THREE.TextureLoader();
    const loaded = Promise.all([loader.loadAsync(`assets/scenes/${name}.webp`), loader.loadAsync(`assets/scenes/${name}-depth.png`)]).then(([c, d]) => {
      c.colorSpace = THREE.SRGBColorSpace;
      c.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      uniforms.colorMap.value = c;
      uniforms.depthMap.value = d;
      uniforms.halfSize.value.y = uniforms.halfSize.value.x * (c.image.height / c.image.width);
    });
    return { scene, uniforms, loaded };
  }

  // Hovering looks around a little; dragging pushes it further.
  #bindPointer() {
    const move = e => {
      const r = this.host.getBoundingClientRect();
      const k = this.dragging ? 1.6 : 1;
      this.pointer.set(((e.clientX - r.left) / r.width - 0.5) * 2 * k, ((e.clientY - r.top) / r.height - 0.5) * 2 * k);
    };
    addEventListener('pointermove', move, { passive: true });
    this.host.addEventListener('pointerdown', () => { this.dragging = true; });
    addEventListener('pointerup', () => { this.dragging = false; });
  }

  #draw(room, reveal, walk) {
    if (!room.uniforms.colorMap.value || reveal <= 0.001) return;
    room.uniforms.reveal.value = reveal;
    this.camera.position.set(this.look.x * LOOK_X, -this.look.y * LOOK_Y, -walk * WALK);
    this.renderer.clearDepth();
    this.renderer.render(room.scene, this.camera);
  }

  #loop() {
    requestAnimationFrame(() => this.#loop());
    if (document.hidden) return;
    const dt = Math.min(this.clock.getDelta(), 0.05), t = this.clock.elapsedTime;
    const sway = new THREE.Vector2(Math.sin(t * 0.25) * 0.25, Math.sin(t * 0.18) * 0.15);
    this.look.lerp(this.pointer.clone().add(sway), Math.min(dt * 2.2, 1));
    const { index, mix, walk } = this.state;
    const ease = mix * mix * (3 - 2 * mix);
    this.renderer.setClearColor(0xf4ecdd, 1);
    this.renderer.clear();
    this.#draw(this.rooms[index], 1, walk + ease * 0.3);
    const next = this.rooms[index + 1];
    if (next && ease > 0) this.#draw(next, ease, (ease - 1) * 0.4);
  }
}
