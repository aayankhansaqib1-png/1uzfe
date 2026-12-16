import { CAMERA_PRESETS } from '../engine/sceneSetup.js';

export function initControls(rig, studio, vvtiLab, audio) {
  const sliderRpm = document.getElementById('slider-rpm');
  const valRpm = document.getElementById('val-rpm');
  const btnPlay = document.getElementById('btn-play-pause');
  const iconPause = document.getElementById('icon-pause');
  const iconPlay = document.getElementById('icon-play');

  const sliderXray = document.getElementById('slider-xray');
  const valXray = document.getElementById('val-xray');

  const sliderExplode = document.getElementById('slider-explode');
  const valExplode = document.getElementById('val-explode');

  const btnOilFlow = document.getElementById('btn-oil-flow');
  const btnTimingCovers = document.getElementById('btn-timing-covers');

  const btnSound = document.getElementById('btn-sound');
  const soundLabel = document.getElementById('sound-label');
  const soundMute1 = document.getElementById('sound-mute-1');
  const soundMute2 = document.getElementById('sound-mute-2');
  const soundWave1 = document.getElementById('sound-wave-1');
  const soundWave2 = document.getElementById('sound-wave-2');

  const pillAcis = document.getElementById('pill-acis');
  const acisText = document.getElementById('acis-text');
  const telCrank = document.getElementById('tel-crank');
  const telAdv = document.getElementById('tel-adv');

  const dock = document.getElementById('control-dock');
  const dockCollapseBtn = document.getElementById('dock-collapse-btn');
  const dockChevron = document.getElementById('dock-chevron');

  function syncUI() {
    sliderRpm.value = String(Math.round(rig.rpm));
    valRpm.textContent = `${Math.round(rig.rpm).toLocaleString()} RPM`;

    iconPause.classList.toggle('hidden', !rig.playing);
    iconPlay.classList.toggle('hidden', rig.playing);

    const xrayPct = Math.round(rig.xrayLevel * 100);
    sliderXray.value = String(xrayPct);
    valXray.textContent = `${xrayPct}%`;

    const expPct = Math.round(rig.explodeLevel * 100);
    sliderExplode.value = String(expPct);
    valExplode.textContent = `${expPct}%`;

    btnOilFlow.classList.toggle('active', rig.oilFlowActive);
    btnOilFlow.setAttribute('aria-pressed', String(rig.oilFlowActive));

    btnTimingCovers.classList.toggle('active', rig.showTimingCovers);
    btnTimingCovers.setAttribute('aria-pressed', String(rig.showTimingCovers));

    const acisHigh = rig.rpm >= 4500;
    acisText.textContent = acisHigh
      ? 'ACIS: SHORT RUNNERS (HIGH RPM)'
      : 'ACIS: LONG RUNNERS (TORQUE)';
    pillAcis.classList.toggle('high-rpm', acisHigh);
  }

  // Play / Pause
  btnPlay.addEventListener('click', () => {
    rig.setPlaying(!rig.playing);
    syncUI();
  });

  // RPM Slider
  sliderRpm.addEventListener('input', (e) => {
    rig.setRpm(parseFloat(e.target.value));
    syncUI();
  });

  // X-Ray Slider
  sliderXray.addEventListener('input', (e) => {
    rig.setXrayLevel(parseFloat(e.target.value) / 100);
    syncUI();
  });

  // Exploded View Slider
  sliderExplode.addEventListener('input', (e) => {
    rig.setExplodeLevel(parseFloat(e.target.value) / 100);
    syncUI();
  });

  // Oil Flow Circuit Toggle (auto-bumps X-ray to 65% when X-ray is 0%!)
  btnOilFlow.addEventListener('click', () => {
    const next = !rig.oilFlowActive;
    rig.setOilFlowActive(next);
    if (next && rig.xrayLevel < 0.05) {
      rig.setXrayLevel(0.65);
    }
    syncUI();
  });

  // Timing Covers Toggle
  btnTimingCovers.addEventListener('click', () => {
    rig.setShowTimingCovers(!rig.showTimingCovers);
    syncUI();
  });

  // V8 Procedural Sound Toggle
  btnSound.addEventListener('click', () => {
    const on = audio.toggle();
    btnSound.classList.toggle('active', on);
    btnSound.setAttribute('aria-pressed', String(on));
    soundLabel.textContent = on ? 'V8 AUDIO ON' : 'AUDIO OFF';
    soundMute1.classList.toggle('hidden', on);
    soundMute2.classList.toggle('hidden', on);
    soundWave1.classList.toggle('hidden', !on);
    soundWave2.classList.toggle('hidden', !on);
  });

  // Camera View Pills
  document.querySelectorAll('.pill-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const view = btn.dataset.view;
      document.querySelectorAll('.pill-btn').forEach((b) => b.classList.toggle('active', b === btn));

      if (view === 'vvti') {
        vvtiLab.setActive(true);
        return;
      }

      if (view === 'reset') {
        vvtiLab.setActive(false);
        rig.restoreAllParts();
        rig.setXrayLevel(0);
        rig.setExplodeLevel(0);
        rig.setOilFlowActive(false);
        rig.setShowTimingCovers(true);
        rig.setCamAdvanceDeg(0);
        document.getElementById('slider-cam-advance').value = '0';
        document.getElementById('val-cam-advance').textContent = '0.0° Cam (0° Crank)';
        studio.flyTo(CAMERA_PRESETS.front34.pos, CAMERA_PRESETS.front34.target, 0.72);
        syncUI();
        return;
      }

      const preset = CAMERA_PRESETS[view];
      if (preset) {
        studio.flyTo(preset.pos, preset.target, 0.72);
      }
    });
  });

  // Mobile Dock Collapse
  dockCollapseBtn.addEventListener('click', () => {
    const collapsed = dock.classList.toggle('collapsed');
    dockChevron.textContent = collapsed ? '▴' : '▾';
  });

  // Auto-fade hint toast after 6 seconds
  const hint = document.getElementById('hint-toast');
  setTimeout(() => {
    if (hint) hint.classList.add('faded');
  }, 6000);

  syncUI();

  return {
    syncUI,
    updateLiveTelemetry() {
      const crankDeg = Math.round(((rig.crankAngle * 180) / Math.PI) % 360);
      telCrank.textContent = `${crankDeg}°`;
      telAdv.textContent = `+${(rig.camAdvanceDeg * 2).toFixed(0)}°`;
    },
  };
}
