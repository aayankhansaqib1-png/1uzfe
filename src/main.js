import './styles/main.css';
import * as THREE from 'three';
import { createStudioScene } from './engine/sceneSetup.js';
import { EngineRig } from './engine/engineRig.js';
import { V8AudioSynth } from './engine/audioSynth.js';
import { PartInspector } from './ui/inspector.js';
import { VvtiLabController } from './ui/vvtiLab.js';
import { initControls } from './ui/controls.js';

async function bootstrap() {
  const canvas = document.getElementById('engine-canvas');
  const loadingOverlay = document.getElementById('loading-overlay');
  const loadingBarFill = document.getElementById('loading-bar-fill');
  const loadingStatus = document.getElementById('loading-status');
  const telParts = document.getElementById('tel-parts');

  const studio = createStudioScene(canvas);
  const rig = new EngineRig(studio.scene);
  const audio = new V8AudioSynth();

  // Wire UI modules
  let controlsApi = { syncUI: () => {}, updateLiveTelemetry: () => {} };
  const vvtiLab = new VvtiLabController(rig, studio, () => controlsApi.syncUI());
  new PartInspector(canvas, studio.camera, rig, studio);
  controlsApi = initControls(rig, studio, vvtiLab, audio);

  // Load 1UZ-FE VVT-i Digital Twin GLB
  try {
    const info = await rig.load('./models/1uzfe_digital_twin.glb', (progress) => {
      const pct = Math.round(progress * 100);
      loadingBarFill.style.width = `${pct}%`;
      loadingStatus.textContent = `Loading 1UZ-FE VVT-i digital twin (${pct}%)...`;
    });

    loadingBarFill.style.width = '100%';
    loadingStatus.textContent = `Loaded ${info.partCount} precision parts • Ready`;
    if (telParts) telParts.textContent = String(info.partCount);

    // Expose rig for debugging / inspection
    window.__1UZFE_RIG__ = rig;

    setTimeout(() => {
      loadingOverlay.classList.add('fade-out');
      setTimeout(() => loadingOverlay.remove(), 450);
    }, 180);
  } catch (err) {
    console.error('Failed to load 1uzfe_digital_twin.glb:', err);
    loadingStatus.textContent = `Error loading GLB model: ${err.message || err}`;
    loadingStatus.style.color = '#ff6d00';
    return;
  }

  // Main 60 FPS Animation Loop
  const clock = new THREE.Clock();
  let elapsed = 0;

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    elapsed += dt;

    rig.updateKinematics(dt, elapsed);
    studio.updateCamera(dt);
    audio.update(rig.rpm, rig.playing);
    vvtiLab.updateTelemetry();
    controlsApi.updateLiveTelemetry();

    studio.renderer.render(studio.scene, studio.camera);
  }

  animate();
}

bootstrap();
