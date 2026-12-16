import * as THREE from 'three';

const PRESETS = {
  idle: {
    rpm: 750,
    camAdvanceDeg: 0,
    note: 'Mechanical lock pin engaged at max retard (0°). Minimal valve overlap yields crisp combustion stability and glass-smooth V8 idle.',
  },
  cruise: {
    rpm: 2200,
    camAdvanceDeg: 15,
    note: 'Advancing the intake cam +15° (+30° crank) expands valve overlap, creating internal EGR that cuts pumping loss and NOx emissions.',
  },
  torque: {
    rpm: 3400,
    camAdvanceDeg: 22,
    note: 'Early intake valve closing (+22° cam / +44° crank) prevents reversion at low–mid RPM, maximizing volumetric efficiency and torque.',
  },
  power: {
    rpm: 6000,
    camAdvanceDeg: 6,
    note: 'ACIS changeover snaps to short runners (>4,500 RPM) while retarding intake cam back to +6° harnesses high-speed intake inertia for peak horsepower.',
  },
};

const TOUR_STEPS = [
  {
    title: '1. Oil Pump & Main Rifle',
    parts: ['oil_pump_housing_front', 'oil_pump_gerotor_inner', 'oil_gallery_pump_to_filter', 'oil_gallery_main_rifle', 'oil_gallery_vvti_ocv_feed_b1'],
    camPos: new THREE.Vector3(-0.46, 0.14, 0.64),
    camTarget: new THREE.Vector3(-0.04, 0.08, 0.18),
    xray: 0.72,
    oilFlow: true,
    desc: 'The crank-driven front trochoid oil pump draws oil from the lower sump, pushes it through the left-front cooler/filter into the central V-valley main rifle, and branches high-pressure feed drillings up to the front of both cylinder decks.',
  },
  {
    title: '2. VVT-i OCV Spool Valve',
    parts: ['vvti_ocv_solenoid_b1', 'oil_gallery_ocv_to_phaser_b1'],
    camPos: new THREE.Vector3(-0.24, 0.42, 0.44),
    camTarget: new THREE.Vector3(-0.14, 0.28, 0.22),
    xray: 0.45,
    oilFlow: true,
    desc: 'Toyota’s ECU modulates the cylindrical Oil Control Valve (OCV) via PWM duty cycle. Shifting its internal spool directs pressurized oil to Advance chambers (>50% duty), Retard chambers (<50%), or locks both ports in HOLD (~50%).',
  },
  {
    title: '3. Advance & Retard Chambers',
    parts: ['vvti_chamber_oil_advance_b1', 'vvti_chamber_oil_retard_b1', 'vvti_stator_sprocket_b1'],
    camPos: new THREE.Vector3(-0.22, 0.27, 0.49),
    camTarget: new THREE.Vector3(-0.19, 0.25, 0.256),
    xray: 0.15,
    oilFlow: true,
    desc: 'Inside the 64-tooth timing sprocket, 4 inward stator lobes form sealed hydraulic quadrants. Pressurizing the cyan Advance chambers pushes the vanes clockwise ahead of the belt; amber Retard chambers return timing toward 0°.',
  },
  {
    title: '4. 4-Vane Rotor & Intake Cam',
    parts: ['vvti_vane_rotor_b1', 'camshaft_intake_b1'],
    camPos: new THREE.Vector3(-0.34, 0.34, 0.46),
    camTarget: new THREE.Vector3(-0.19, 0.25, 0.18),
    xray: 0.65,
    oilFlow: false,
    desc: 'The billet 4-vane rotor is bolted rigidly to the intake camshaft. Spring-loaded apex seals hold oil pressure across up to 25° of cam rotation (50° crank), while a spring-loaded lock pin in Vane #1 locks 0° retard on engine startup.',
  },
  {
    title: '5. Scissor Gear & Exhaust Cam',
    parts: ['camshaft_intake_b1', 'camshaft_exhaust_b1'],
    camPos: new THREE.Vector3(-0.46, 0.42, 0.34),
    camTarget: new THREE.Vector3(-0.22, 0.23, 0.16),
    xray: 0.78,
    oilFlow: false,
    desc: 'Notice the exhaust camshaft has no front timing pulley: it is driven directly off the intake cam by Toyota’s narrow-angle 36-tooth split anti-backlash scissor gear—keeping the 90° V8 heads remarkably compact and silent.',
  },
];

function polarPoint(cx, cy, r, degCwFromTop) {
  const rad = ((degCwFromTop - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

function describeArc(cx, cy, r, startDeg, endDeg) {
  let sweep = (endDeg - startDeg + 360) % 360;
  if (sweep === 0) sweep = 0.01;
  const [x0, y0] = polarPoint(cx, cy, r, startDeg);
  const [x1, y1] = polarPoint(cx, cy, r, endDeg);
  const large = sweep > 180 ? 1 : 0;
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

function describeWedge(cx, cy, rIn, rOut, startDeg, endDeg) {
  let sweep = (endDeg - startDeg + 360) % 360;
  if (sweep <= 0.1) return '';
  const [ox0, oy0] = polarPoint(cx, cy, rOut, startDeg);
  const [ox1, oy1] = polarPoint(cx, cy, rOut, endDeg);
  const [ix1, iy1] = polarPoint(cx, cy, rIn, endDeg);
  const [ix0, iy0] = polarPoint(cx, cy, rIn, startDeg);
  const large = sweep > 180 ? 1 : 0;
  return [
    `M ${ox0.toFixed(2)} ${oy0.toFixed(2)}`,
    `A ${rOut} ${rOut} 0 ${large} 1 ${ox1.toFixed(2)} ${oy1.toFixed(2)}`,
    `L ${ix1.toFixed(2)} ${iy1.toFixed(2)}`,
    `A ${rIn} ${rIn} 0 ${large} 0 ${ix0.toFixed(2)} ${iy0.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export class VvtiLabController {
  constructor(rig, studio, syncUI) {
    this.rig = rig;
    this.studio = studio;
    this.syncUI = syncUI;

    this.active = false;
    this.tourIndex = 0;
    this.lastOverlap = -1;

    this.panel = document.getElementById('vvti-lab-panel');
    this.btnToggle = document.getElementById('btn-vvti-lab');
    this.btnExit = document.getElementById('btn-exit-lab');
    this.sliderAdv = document.getElementById('slider-cam-advance');
    this.valAdv = document.getElementById('val-cam-advance');
    this.ocvBadge = document.getElementById('ocv-state-badge');
    this.ocvPwmVal = document.getElementById('ocv-pwm-val');
    this.presetNote = document.getElementById('preset-note');
    this.overlapReadout = document.getElementById('overlap-readout');
    this.svg = document.getElementById('valve-timing-svg');
    this.tourBadge = document.getElementById('tour-step-badge');
    this.tourTitle = document.getElementById('tour-title');
    this.tourDesc = document.getElementById('tour-desc');

    this._initSvgDiagram();
    this._bindEvents();
    this._renderTourStep(0, false);
    this.updatePolarDiagram(0);
  }

  _bindEvents() {
    this.btnToggle.addEventListener('click', () => this.toggle());
    this.btnExit.addEventListener('click', () => this.setActive(false));

    this.sliderAdv.addEventListener('input', (e) => {
      const deg = parseFloat(e.target.value);
      this.rig.setCamAdvanceDeg(deg);
      this._clearPresetHighlight();
      this._updateAdvanceLabel(deg);
    });

    document.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.preset;
        const p = PRESETS[key];
        if (!p) return;
        document.querySelectorAll('.preset-btn').forEach((b) => b.classList.toggle('active', b === btn));
        this.rig.setRpm(p.rpm);
        this.rig.setPlaying(true);
        this.rig.setCamAdvanceDeg(p.camAdvanceDeg);
        this.sliderAdv.value = String(p.camAdvanceDeg);
        this._updateAdvanceLabel(p.camAdvanceDeg);
        this.presetNote.textContent = p.note;
        this.syncUI();
      });
    });

    document.getElementById('tour-prev').addEventListener('click', () => {
      const next = (this.tourIndex - 1 + TOUR_STEPS.length) % TOUR_STEPS.length;
      this._renderTourStep(next, true);
    });
    document.getElementById('tour-next').addEventListener('click', () => {
      const next = (this.tourIndex + 1) % TOUR_STEPS.length;
      this._renderTourStep(next, true);
    });
  }

  _clearPresetHighlight() {
    document.querySelectorAll('.preset-btn').forEach((b) => b.classList.remove('active'));
  }

  _updateAdvanceLabel(deg) {
    const crankDeg = (deg * 2).toFixed(0);
    this.valAdv.textContent = `+${deg.toFixed(1)}° Cam (+${crankDeg}° Crank)`;
  }

  toggle() {
    this.setActive(!this.active);
  }

  setActive(active) {
    this.active = active;
    this.panel.classList.toggle('hidden', !active);
    this.btnToggle.classList.toggle('active', active);
    this.rig.setVvtiLabActive(active);

    if (active) {
      // Smooth close-up focus on Bank 1 VVT-i hydraulic vane phaser
      this.studio.flyTo(
        new THREE.Vector3(-0.24, 0.27, 0.52),
        new THREE.Vector3(-0.185, 0.252, 0.250),
        0.78
      );
      this.rig.setTourHighlight([]);
      this._renderTourStep(this.tourIndex, false);
    } else {
      this.rig.setTourHighlight([]);
    }
    this.syncUI();
  }

  _renderTourStep(idx, focusCamera) {
    this.tourIndex = idx;
    const step = TOUR_STEPS[idx];
    this.tourBadge.textContent = `STEP ${idx + 1} / ${TOUR_STEPS.length}`;
    this.tourTitle.textContent = step.title;
    this.tourDesc.textContent = step.desc;

    if (focusCamera && this.active) {
      this.studio.flyTo(step.camPos, step.camTarget, 0.78);
      this.rig.setTourHighlight(step.parts);
      this.rig.setXrayLevel(step.xray);
      this.rig.setOilFlowActive(step.oilFlow);
      this.syncUI();
    }
  }

  _initSvgDiagram() {
    this.svg.innerHTML = `
      <defs>
        <filter id="glow-cyan" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.5" result="b" />
          <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>
      <!-- Outer reference dial -->
      <circle cx="110" cy="110" r="88" fill="rgba(8,10,14,0.65)" stroke="rgba(255,255,255,0.12)" stroke-width="1"/>
      <circle cx="110" cy="110" r="64" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1" stroke-dasharray="3 3"/>
      <line x1="110" y1="16" x2="110" y2="204" stroke="rgba(255,255,255,0.12)" stroke-width="1"/>
      <line x1="16" y1="110" x2="204" y2="110" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>

      <!-- Shaded Valve Overlap Wedge -->
      <path id="svg-overlap-wedge" fill="rgba(168, 85, 247, 0.42)" stroke="#c084fc" stroke-width="1.2" />

      <!-- Fixed Exhaust Valve Open/Close Arc (EVO ~ 52 deg BBDC = 128 deg -> EVC ~ 3 deg ATDC = 3 deg) -->
      <path id="svg-exhaust-arc" fill="none" stroke="#ff6d00" stroke-width="7" stroke-linecap="round" opacity="0.88" />

      <!-- Live Rotating VVT-i Intake Valve Arc (IVO 1 deg BTDC -> +50 deg crank advance) -->
      <path id="svg-intake-arc" fill="none" stroke="#00e5ff" stroke-width="7" stroke-linecap="round" filter="url(#glow-cyan)" />

      <!-- Live Crank Marker Needle -->
      <line id="svg-crank-needle" x1="110" y1="110" x2="110" y2="30" stroke="rgba(255,255,255,0.45)" stroke-width="1.5" stroke-linecap="round"/>
      <circle cx="110" cy="110" r="4" fill="#e2e8f0"/>

      <!-- TDC / BDC Labels -->
      <text x="110" y="13" text-anchor="middle" fill="#f8fafc" font-size="9" font-family="JetBrains Mono, monospace" font-weight="600">TDC (0°)</text>
      <text x="110" y="216" text-anchor="middle" fill="#94a3b8" font-size="9" font-family="JetBrains Mono, monospace">BDC (180°)</text>
      <text x="208" y="113" text-anchor="end" fill="#64748b" font-size="8" font-family="JetBrains Mono, monospace">90°</text>
      <text x="12" y="113" text-anchor="start" fill="#64748b" font-size="8" font-family="JetBrains Mono, monospace">270°</text>
    `;

    // Draw fixed Exhaust arc once (1UZ-FE VVT-i: EVO 44° BBDC = 136° CW -> EVC 4° ATDC = 4° CW)
    const exArc = this.svg.querySelector('#svg-exhaust-arc');
    exArc.setAttribute('d', describeArc(110, 110, 74, 136, 4));
  }

  updatePolarDiagram(camAdvanceDeg, crankDeg = 0) {
    // 1UZ-FE VVT-i base intake timing at 0° cam advance: IVO = 0° TDC (0°), IVC = 52° ABDC (232°)
    // Advancing cam by +A deg advances intake events by 2*A crank degrees (CCW on 360° crank dial!)
    const crankAdv = camAdvanceDeg * 2.0;
    const ivo = (360 - crankAdv) % 360;
    const ivc = (232 - crankAdv + 360) % 360;

    // EVC is fixed at +4° ATDC; overlap spans from IVO across TDC (0°) to EVC (+4°)
    const overlapDeg = Math.max(0, 4 + crankAdv);

    const inArc = this.svg.querySelector('#svg-intake-arc');
    inArc.setAttribute('d', describeArc(110, 110, 62, ivo, ivc));

    const ovWedge = this.svg.querySelector('#svg-overlap-wedge');
    ovWedge.setAttribute('d', describeWedge(110, 110, 42, 82, ivo, 4));

    // Rotate live crank needle
    const needle = this.svg.querySelector('#svg-crank-needle');
    const [nx, ny] = polarPoint(110, 110, 82, crankDeg % 360);
    needle.setAttribute('x2', nx.toFixed(1));
    needle.setAttribute('y2', ny.toFixed(1));

    if (Math.abs(overlapDeg - this.lastOverlap) > 0.2) {
      this.lastOverlap = overlapDeg;
      this.overlapReadout.textContent = `OVERLAP: ${overlapDeg.toFixed(0)}° CRANK`;
    }
  }

  updateTelemetry() {
    // Update OCV Spool State badge & PWM duty cycle
    const st = this.rig.ocvState;
    this.ocvBadge.textContent = st;
    this.ocvBadge.className = `ocv-badge mono ${st.toLowerCase()}`;
    this.ocvPwmVal.textContent = `${this.rig.ocvPwm.toFixed(1)}%`;

    const crankDeg = ((this.rig.crankAngle * 180) / Math.PI) % 360;
    if (this.active) {
      this.updatePolarDiagram(this.rig.camAdvanceDeg, crankDeg);
    }
  }
}
