import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * Camera preset definitions in Three.js Y-Up coordinates:
 *   +Z = Front (Timing & VVT-i), -Z = Rear (Flywheel), +Y = Up, -X = Bank 1, +X = Bank 2
 */
export const CAMERA_PRESETS = {
  front34: {
    pos: new THREE.Vector3(-0.78, 0.44, 0.88),
    target: new THREE.Vector3(0.0, 0.10, 0.02),
  },
  vvti: {
    pos: new THREE.Vector3(-0.26, 0.28, 0.56),
    target: new THREE.Vector3(-0.185, 0.252, 0.250),
  },
  rear: {
    pos: new THREE.Vector3(0.46, 0.34, -0.94),
    target: new THREE.Vector3(0.0, 0.11, -0.02),
  },
  top: {
    pos: new THREE.Vector3(0.0, 1.12, 0.22),
    target: new THREE.Vector3(0.0, 0.16, 0.0),
  },
  reset: {
    pos: new THREE.Vector3(-0.78, 0.44, 0.88),
    target: new THREE.Vector3(0.0, 0.10, 0.02),
  },
};

export function createStudioScene(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();

  // Studio PBR Reflections via RoomEnvironment
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.85;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(
    36,
    window.innerWidth / window.innerHeight,
    0.015,
    25
  );
  camera.position.copy(CAMERA_PRESETS.front34.pos);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.rotateSpeed = 0.78;
  controls.zoomSpeed = 0.9;
  controls.panSpeed = 0.75;
  controls.minDistance = 0.18;
  controls.maxDistance = 3.2;
  controls.target.copy(CAMERA_PRESETS.front34.target);
  controls.update();

  // Crisp 3-Point Automotive Studio Lighting
  const keyLight = new THREE.DirectionalLight(0xfff6ea, 2.4);
  keyLight.position.set(-1.6, 2.1, 1.8);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 0.4;
  keyLight.shadow.camera.far = 6.5;
  const s = 0.85;
  keyLight.shadow.camera.left = -s;
  keyLight.shadow.camera.right = s;
  keyLight.shadow.camera.top = s;
  keyLight.shadow.camera.bottom = -s;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.radius = 4;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x88d4ff, 1.45);
  rimLight.position.set(1.8, 1.2, -1.6);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight(0xd8e4ff, 0.75);
  fillLight.position.set(1.4, -0.4, 1.4);
  scene.add(fillLight);

  const underBounce = new THREE.HemisphereLight(0xc8d8f0, 0x161a22, 0.45);
  scene.add(underBounce);

  // Subtle grounded contact shadow & radial studio floor disc below oil sump (Y = -0.228 m)
  const floorGroup = new THREE.Group();
  floorGroup.name = '__studio_floor';

  const shadowMat = new THREE.ShadowMaterial({ opacity: 0.36 });
  const shadowPlane = new THREE.Mesh(new THREE.CircleGeometry(1.4, 64), shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = -0.228;
  shadowPlane.receiveShadow = true;
  floorGroup.add(shadowPlane);

  // Subtle radial reflection floor ring
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = 256;
  floorCanvas.height = 256;
  const fctx = floorCanvas.getContext('2d');
  const grad = fctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  grad.addColorStop(0, 'rgba(38, 46, 62, 0.35)');
  grad.addColorStop(0.55, 'rgba(18, 22, 30, 0.18)');
  grad.addColorStop(1, 'rgba(10, 12, 16, 0.0)');
  fctx.fillStyle = grad;
  fctx.fillRect(0, 0, 256, 256);

  const floorTex = new THREE.CanvasTexture(floorCanvas);
  const floorDisc = new THREE.Mesh(
    new THREE.CircleGeometry(1.15, 64),
    new THREE.MeshBasicMaterial({
      map: floorTex,
      transparent: true,
      depthWrite: false,
    })
  );
  floorDisc.rotation.x = -Math.PI / 2;
  floorDisc.position.y = -0.229;
  floorGroup.add(floorDisc);
  scene.add(floorGroup);

  // Smooth Camera Transition State
  const camTransition = {
    active: false,
    startPos: new THREE.Vector3(),
    endPos: new THREE.Vector3(),
    startTarget: new THREE.Vector3(),
    endTarget: new THREE.Vector3(),
    t: 0,
    duration: 0.72,
  };

  function flyTo(pos, target, duration = 0.72) {
    camTransition.startPos.copy(camera.position);
    camTransition.endPos.copy(pos);
    camTransition.startTarget.copy(controls.target);
    camTransition.endTarget.copy(target);
    camTransition.t = 0;
    camTransition.duration = duration;
    camTransition.active = true;
  }

  // Cancel transition if user grabs orbit controls manually
  controls.addEventListener('start', () => {
    camTransition.active = false;
  });

  function updateCamera(dt) {
    if (camTransition.active) {
      camTransition.t = Math.min(1, camTransition.t + dt / camTransition.duration);
      // Cubic ease-in-out
      const u = camTransition.t;
      const ease = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      camera.position.lerpVectors(camTransition.startPos, camTransition.endPos, ease);
      controls.target.lerpVectors(camTransition.startTarget, camTransition.endTarget, ease);
      if (camTransition.t >= 1) {
        camTransition.active = false;
      }
    }
    controls.update();
  }

  function handleResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  window.addEventListener('resize', handleResize);

  return {
    renderer,
    scene,
    camera,
    controls,
    flyTo,
    updateCamera,
  };
}
