import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  XRAY_HOUSING_NAMES,
  TIMING_COVER_NAMES,
  OIL_CIRCUIT_NAMES,
  VVTI_OIL_GALLERY_NAMES,
  getExplodeVector,
} from './partCatalog.js';

const CRANK_R = 0.04125;
const ROD_L = 0.146;
const S45 = Math.SQRT1_2;

// Cylinder kinematic specs: [cylNum, bank (1=-X, 2=+X), crankpinPhaseDeg]
const CYLINDER_SPECS = [
  [1, 1, 0],
  [2, 2, 0],
  [3, 1, 270],
  [4, 2, 270],
  [5, 1, 90],
  [6, 2, 90],
  [7, 1, 180],
  [8, 2, 180],
];

// Pulley spin ratios relative to crank angle theta (+1 = CW same as crank, -1 = CCW opposite)
const PULLEY_RATIOS = {
  crank_timing_gear: 1.0,
  harmonic_balancer_pulley: 1.0,
  flywheel_flexplate: 1.0,
  oil_pump_gerotor_inner: 1.0,
  oil_pump_gerotor_outer: 8 / 9,
  water_pump_pulley: -(0.034 / 0.036),
  timing_tensioner_pulley_b1: -(0.034 / 0.028),
  timing_idler_pulley_b2: -(0.034 / 0.028),
  fan_bracket_pulley: 0.075 / 0.044,
  power_steering_pulley: 0.075 / 0.052,
  serpentine_tensioner_pulley: -(0.075 / 0.032),
  alternator_pulley: 0.075 / 0.028,
};

function createFlowPulseTexture(primaryHex, glowHex, darkHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = darkHex;
  ctx.fillRect(0, 0, 64, 256);

  // Repeating directional pressure wave pulses along V (y)
  for (let i = 0; i < 4; i++) {
    const y0 = i * 64;
    const grad = ctx.createLinearGradient(0, y0, 0, y0 + 64);
    grad.addColorStop(0.0, darkHex);
    grad.addColorStop(0.35, primaryHex);
    grad.addColorStop(0.62, glowHex);
    grad.addColorStop(0.82, primaryHex);
    grad.addColorStop(1.0, darkHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, y0, 64, 64);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBeltTexture(stripes = 48) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#14171c';
  ctx.fillRect(0, 0, 64, 512);

  const step = 512 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#232830' : '#111418';
    ctx.fillRect(0, i * step, 64, step * 0.45);
  }
  // Subtle Kevlar edge thread lines
  ctx.fillStyle = '#2d333d';
  ctx.fillRect(4, 0, 3, 512);
  ctx.fillRect(57, 0, 3, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class EngineRig {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = '1uzfe_engine_root';
    this.scene.add(this.root);

    this.parts = new Map();       // partName -> { name, wrapper, node, meshes, materials, explodeVec, hiddenByUser, isolated }
    this.cylinders = [];          // Analytical slider-crank records
    this.oilFlowMeshes = [];      // { name, mesh, mat, isVvti }
    this.beltTextures = {};       // timing, serpentine

    // Live simulation state
    this.rpm = 850;
    this.playing = true;
    this.crankAngle = 0;          // radians, clockwise viewed from +Z front
    this.camAdvanceTargetDeg = 0; // 0..25 deg cam
    this.camAdvanceDeg = 0;       // smoothed actual advance
    this.ocvState = 'HOLD';       // ADVANCE | HOLD | RETARD
    this.ocvPwm = 50.0;

    this.xrayLevel = 0;           // 0..1
    this.explodeLevel = 0;        // 0..1
    this.oilFlowActive = false;
    this.showTimingCovers = true;
    this.vvtiLabActive = false;
    this.vvtiCutawayLerp = 0;     // 0..1 smooth slide/fade of vvti_cover_plate_b1
    this.acisOpenLerp = 0;        // 0..1
    this.throttleLerp = 0;        // 0..1

    // Highlight state
    this.selectedPart = null;
    this.hoveredPart = null;
    this.tourHighlightParts = new Set();
    this.isolatedPart = null;

    // Shared animated textures
    this.oilTexMain = createFlowPulseTexture('#f59e0b', '#fff0b3', '#522c00');
    this.oilTexVvti = createFlowPulseTexture('#ff6b00', '#00e5ff', '#3a1400');
    this.timingBeltTex = createBeltTexture(64);
    this.serpBeltTex = createBeltTexture(40);
  }

  async load(url, onProgress) {
    const loader = new GLTFLoader();
    return new Promise((resolve, reject) => {
      loader.load(
        url,
        (gltf) => {
          this._ingestGLTF(gltf.scene);
          resolve({
            partCount: this.parts.size,
            partNames: Array.from(this.parts.keys()).sort(),
          });
        },
        (xhr) => {
          if (onProgress && xhr.total) {
            onProgress(Math.min(1, xhr.loaded / xhr.total));
          }
        },
        (err) => reject(err)
      );
    });
  }

  _ingestGLTF(gltfScene) {
    // Collect logical top-level part nodes (in Blender glTF export, every Blender object is a direct child of gltf.scene)
    const rawChildren = [...gltfScene.children];

    for (const node of rawChildren) {
      const name = node.name;
      if (!name) continue;

      // Wrap every part in an orthogonal explode wrapper so exploded view NEVER interferes with kinematics
      const wrapper = new THREE.Group();
      wrapper.name = `__wrap_${name}`;
      this.root.add(wrapper);
      wrapper.add(node);

      const meshes = [];
      const materials = [];
      const baseEmissives = [];

      node.traverse((child) => {
        if (child.isMesh) {
          child.userData.partName = name;
          child.castShadow = !OIL_CIRCUIT_NAMES.has(name);
          child.receiveShadow = true;

          // Clone material per mesh so opacity/emissive modifications never bleed across parts
          if (child.material) {
            const mat = child.material.clone();
            // Store original material parameters
            mat.userData.origOpacity = mat.opacity ?? 1.0;
            mat.userData.origTransparent = !!mat.transparent;
            mat.userData.origDepthWrite = mat.depthWrite !== false;
            mat.userData.origEmissive = mat.emissive ? mat.emissive.clone() : new THREE.Color(0x000000);
            mat.userData.origEmissiveIntensity = mat.emissiveIntensity ?? 1.0;
            child.material = mat;
            materials.push(mat);
            baseEmissives.push(mat.userData.origEmissive.clone());
          }
          meshes.push(child);
        }
      });

      this.parts.set(name, {
        name,
        wrapper,
        node,
        meshes,
        materials,
        baseLocalPos: node.position.clone(),
        baseLocalRot: node.rotation.clone(),
        explodeVec: getExplodeVector(name),
        hiddenByUser: false,
      });
    }

    this._initSliderCrankAnchors();
    this._initBeltsAndOilShaders();
    this.applyVisibilityAndXray();
    this.updateKinematics(0);
  }

  _initSliderCrankAnchors() {
    this.cylinders = [];
    for (const [cylNum, bank, phaseDeg] of CYLINDER_SPECS) {
      const id = String(cylNum).padStart(2, '0');
      const pRec = this.parts.get(`piston_cyl_${id}`);
      const rRec = this.parts.get(`conrod_cyl_${id}`);
      if (!pRec || !rRec) continue;

      const phi = THREE.MathUtils.degToRad(phaseDeg);
      const u = bank === 1 ? { x: -S45, y: S45 } : { x: S45, y: S45 };
      const v = bank === 1 ? { x: S45, y: S45 } : { x: S45, y: -S45 };

      // Exact initial vectors at theta = 0 derived from actual loaded node positions
      const zCyl = rRec.baseLocalPos.z;
      const xcp0 = CRANK_R * Math.sin(phi);
      const ycp0 = CRANK_R * Math.cos(phi);
      const a0 = xcp0 * u.x + ycp0 * u.y;
      const b0 = xcp0 * v.x + ycp0 * v.y;
      const s0 = a0 + Math.sqrt(ROD_L * ROD_L - b0 * b0);
      const xwp0 = s0 * u.x;
      const ywp0 = s0 * u.y;
      const ang0 = Math.atan2(ywp0 - ycp0, xwp0 - xcp0);

      this.cylinders.push({
        cylNum,
        bank,
        phi,
        u,
        v,
        zCyl,
        ang0,
        pistonNode: pRec.node,
        conrodNode: rRec.node,
      });
    }
  }

  _initBeltsAndOilShaders() {
    // Procedural scrolling stripe maps on belts (synced to crank RPM)
    const tb = this.parts.get('timing_belt_toothed');
    if (tb) {
      for (const m of tb.materials) {
        m.map = this.timingBeltTex;
        m.needsUpdate = true;
      }
    }
    const sb = this.parts.get('serpentine_drive_belt');
    if (sb) {
      for (const m of sb.materials) {
        m.map = this.serpBeltTex;
        m.needsUpdate = true;
      }
    }

    // Prepare animated oil-flow emissive materials
    this.oilFlowMeshes = [];
    for (const name of OIL_CIRCUIT_NAMES) {
      const rec = this.parts.get(name);
      if (!rec) continue;
      const isVvti = VVTI_OIL_GALLERY_NAMES.has(name);
      for (let i = 0; i < rec.meshes.length; i++) {
        const mat = rec.materials[i];
        if (!mat) continue;
        mat.emissiveMap = isVvti ? this.oilTexVvti : this.oilTexMain;
        mat.needsUpdate = true;
        this.oilFlowMeshes.push({ name, mesh: rec.meshes[i], mat, isVvti });
      }
    }
  }

  setRpm(rpm) {
    this.rpm = Math.max(0, Math.min(6500, rpm));
  }

  setPlaying(playing) {
    this.playing = playing;
  }

  setCamAdvanceDeg(deg) {
    this.camAdvanceTargetDeg = Math.max(0, Math.min(25, deg));
  }

  setXrayLevel(level01) {
    this.xrayLevel = Math.max(0, Math.min(1, level01));
    this.applyVisibilityAndXray();
  }

  setExplodeLevel(level01) {
    this.explodeLevel = Math.max(0, Math.min(1, level01));
    for (const rec of this.parts.values()) {
      rec.wrapper.position.copy(rec.explodeVec).multiplyScalar(this.explodeLevel);
    }
  }

  setOilFlowActive(active) {
    this.oilFlowActive = active;
    this.applyVisibilityAndXray();
  }

  setShowTimingCovers(show) {
    this.showTimingCovers = show;
    this.applyVisibilityAndXray();
  }

  setVvtiLabActive(active) {
    this.vvtiLabActive = active;
    if (!active) {
      this.tourHighlightParts.clear();
    }
    this.applyVisibilityAndXray();
  }

  setTourHighlight(partNames) {
    this.tourHighlightParts = new Set(partNames || []);
    this._refreshHighlights();
  }

  setSelectedPart(partName) {
    this.selectedPart = partName;
    this._refreshHighlights();
  }

  setHoveredPart(partName) {
    if (this.hoveredPart === partName) return;
    this.hoveredPart = partName;
    this._refreshHighlights();
  }

  hidePart(partName) {
    const rec = this.parts.get(partName);
    if (!rec) return;
    rec.hiddenByUser = true;
    this.applyVisibilityAndXray();
  }

  toggleIsolatePart(partName) {
    this.isolatedPart = this.isolatedPart === partName ? null : partName;
    this.applyVisibilityAndXray();
    return this.isolatedPart !== null;
  }

  restoreAllParts() {
    this.isolatedPart = null;
    for (const rec of this.parts.values()) {
      rec.hiddenByUser = false;
    }
    this.applyVisibilityAndXray();
  }

  hasHiddenParts() {
    if (this.isolatedPart) return true;
    for (const rec of this.parts.values()) {
      if (rec.hiddenByUser) return true;
    }
    return false;
  }

  getPartWorldBounds(partName) {
    const rec = this.parts.get(partName);
    if (!rec) return null;
    const box = new THREE.Box3().setFromObject(rec.node);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);
    return { box, center, size };
  }

  applyVisibilityAndXray() {
    const xrayOpacity = 1.0 - this.xrayLevel * 0.86; // 1.0 -> 0.14 frosted X-ray ghost

    for (const rec of this.parts.values()) {
      const { name, wrapper, materials } = rec;

      // 1. Visibility logic
      let visible = !rec.hiddenByUser;
      if (this.isolatedPart && name !== this.isolatedPart) {
        visible = false;
      }
      if (!this.showTimingCovers && TIMING_COVER_NAMES.has(name)) {
        visible = false;
      }
      if (this.vvtiLabActive && name === 'timing_cover_b1') {
        visible = false;
      }
      wrapper.visible = visible;

      // 2. X-ray opacity on outer housings (never fade internal rotating/valvetrain/oil parts)
      if (XRAY_HOUSING_NAMES.has(name)) {
        const isTransparent = xrayOpacity < 0.98;
        for (const mat of materials) {
          mat.opacity = xrayOpacity;
          mat.transparent = isTransparent;
          mat.depthWrite = !isTransparent;
          mat.needsUpdate = true;
        }
      }
    }

    this._refreshHighlights();
  }

  _refreshHighlights() {
    for (const rec of this.parts.values()) {
      const { name, materials } = rec;
      // Don't clobber live VVT-i chamber glow or oil circuit emissive
      if (
        name.startsWith('vvti_chamber_oil_') ||
        OIL_CIRCUIT_NAMES.has(name)
      ) {
        continue;
      }

      const isSelected = name === this.selectedPart;
      const isHovered = name === this.hoveredPart;
      const isTour = this.tourHighlightParts.has(name);
      const isVvtiLabOcv =
        this.vvtiLabActive &&
        this.tourHighlightParts.size === 0 &&
        name === 'vvti_ocv_solenoid_b1';

      for (const mat of materials) {
        if (!mat.emissive) continue;
        if (isSelected) {
          mat.emissive.setHex(0x00d4ff);
          mat.emissiveIntensity = 0.52;
        } else if (isTour) {
          mat.emissive.setHex(0x00e5ff);
          mat.emissiveIntensity = 0.45;
        } else if (isVvtiLabOcv) {
          mat.emissive.setHex(0xff7a1a);
          mat.emissiveIntensity = 0.35;
        } else if (isHovered) {
          mat.emissive.setHex(0x4fc3f7);
          mat.emissiveIntensity = 0.22;
        } else {
          mat.emissive.copy(mat.userData.origEmissive);
          mat.emissiveIntensity = mat.userData.origEmissiveIntensity;
        }
      }
    }
  }

  updateKinematics(dt, elapsedSec = 0) {
    // Smooth visual time-scale so crank/piston/vane motion stays crisp and readable up to 6,500 RPM
    // 850 RPM -> ~1.35 rev/s visual; 6,500 RPM -> ~5.8 rev/s visual (no stroboscopic aliasing!)
    const visualRevPerSec =
      this.rpm <= 0
        ? 0
        : 0.45 + Math.pow(this.rpm / 6500, 0.72) * 5.35;

    if (this.playing && dt > 0) {
      this.crankAngle += visualRevPerSec * Math.PI * 2 * dt;
    }

    // Smooth VVT-i hydraulic phaser response (models real oil pressure actuation lag)
    const prevAdv = this.camAdvanceDeg;
    const diff = this.camAdvanceTargetDeg - this.camAdvanceDeg;
    if (dt > 0) {
      const rate = 28.0; // deg/sec hydraulic slew
      if (Math.abs(diff) < 0.08) {
        this.camAdvanceDeg = this.camAdvanceTargetDeg;
      } else {
        const step = Math.sign(diff) * Math.min(Math.abs(diff), rate * dt);
        this.camAdvanceDeg += step;
      }
    }

    const deltaAdv = this.camAdvanceDeg - prevAdv;
    if (diff > 0.25 || deltaAdv > 0.015) {
      this.ocvState = 'ADVANCE';
      this.ocvPwm = Math.min(94, 62 + Math.abs(diff) * 2.2);
    } else if (diff < -0.25 || deltaAdv < -0.015) {
      this.ocvState = 'RETARD';
      this.ocvPwm = Math.max(8, 38 - Math.abs(diff) * 2.2);
    } else {
      this.ocvState = 'HOLD';
      this.ocvPwm = 50.0 + Math.sin(elapsedSec * 6.0) * 0.6;
    }

    const theta = this.crankAngle;
    const camAdvRad = THREE.MathUtils.degToRad(this.camAdvanceDeg);

    // 1. Crankshaft & attached rotating parts (clockwise viewed from +Z = negative Z rotation)
    const crankPart = this.parts.get('crankshaft_crossplane_v8');
    if (crankPart) crankPart.node.rotation.z = -theta;

    for (const [pName, ratio] of Object.entries(PULLEY_RATIOS)) {
      const rec = this.parts.get(pName);
      if (rec) rec.node.rotation.z = -theta * ratio;
    }

    // 2. Exact Analytical Slider-Crank Kinematics for all 8 Pistons & Con-Rods
    for (const c of this.cylinders) {
      const ph = c.phi + theta;
      const xcp = CRANK_R * Math.sin(ph);
      const ycp = CRANK_R * Math.cos(ph);

      const a = xcp * c.u.x + ycp * c.u.y;
      const b = xcp * c.v.x + ycp * c.v.y;
      const sWp = a + Math.sqrt(ROD_L * ROD_L - b * b);

      const xwp = sWp * c.u.x;
      const ywp = sWp * c.u.y;

      c.pistonNode.position.set(xwp, ywp, c.zCyl);
      c.conrodNode.position.set(xcp, ycp, c.zCyl);

      const ang = Math.atan2(ywp - ycp, xwp - xcp);
      c.conrodNode.rotation.z = ang - c.ang0;
    }

    // 3. Quad-Cam & VVT-i Hydraulic Phaser Rotation
    const halfTheta = 0.5 * theta;
    const statorRot = -halfTheta;
    const rotorRot = -(halfTheta + camAdvRad);

    for (const b of ['b1', 'b2']) {
      const stator = this.parts.get(`vvti_stator_sprocket_${b}`);
      const cover = this.parts.get(`vvti_cover_plate_${b}`);
      const advOil = this.parts.get(`vvti_chamber_oil_advance_${b}`);
      const retOil = this.parts.get(`vvti_chamber_oil_retard_${b}`);
      const rotor = this.parts.get(`vvti_vane_rotor_${b}`);
      const inCam = this.parts.get(`camshaft_intake_${b}`);
      const exCam = this.parts.get(`camshaft_exhaust_${b}`);

      if (stator) stator.node.rotation.z = statorRot;
      if (cover) cover.node.rotation.z = statorRot;
      if (advOil) advOil.node.rotation.z = statorRot;
      if (retOil) retOil.node.rotation.z = statorRot;
      if (rotor) rotor.node.rotation.z = rotorRot;
      if (inCam) inCam.node.rotation.z = rotorRot;
      // Exhaust cam spins opposite to intake cam via 36T scissor gear mesh
      if (exCam) exCam.node.rotation.z = +halfTheta;
    }

    // 4. VVT-i Lab Cutaway Animation (slide & fade Bank 1 front phaser cover plate)
    const targetCutaway = this.vvtiLabActive ? 1.0 : 0.0;
    if (dt > 0) {
      this.vvtiCutawayLerp += (targetCutaway - this.vvtiCutawayLerp) * Math.min(1, dt * 6.5);
    }
    const cpB1 = this.parts.get('vvti_cover_plate_b1');
    if (cpB1) {
      cpB1.node.position.z = cpB1.baseLocalPos.z + this.vvtiCutawayLerp * 0.055;
      const op = Math.max(0, 1.0 - this.vvtiCutawayLerp * 1.15);
      cpB1.node.visible = op > 0.02;
      for (const m of cpB1.materials) {
        m.opacity = op;
        m.transparent = op < 0.99;
        m.depthWrite = op >= 0.99;
      }
    }

    // 5. Dynamic VVT-i Advance / Retard Chamber Hydraulic Glow
    const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * (6 + (this.rpm / 6500) * 10));
    const advFrac = this.camAdvanceDeg / 25.0;
    for (const b of ['b1', 'b2']) {
      const advRec = this.parts.get(`vvti_chamber_oil_advance_${b}`);
      const retRec = this.parts.get(`vvti_chamber_oil_retard_${b}`);
      if (advRec && retRec) {
        let advGlow = 0.8 + advFrac * 1.1;
        let retGlow = 1.6 - advFrac * 1.0;

        if (this.ocvState === 'ADVANCE') {
          advGlow = 2.4 + pulse * 1.4;
          retGlow = 0.25;
        } else if (this.ocvState === 'RETARD') {
          advGlow = 0.25;
          retGlow = 2.4 + pulse * 1.4;
        } else if (this.vvtiLabActive) {
          // Balanced HOLD pressure with subtle shimmer
          advGlow = 1.1 + advFrac * 0.9 + pulse * 0.25;
          retGlow = 1.1 + (1 - advFrac) * 0.8 + pulse * 0.25;
        }

        for (const m of advRec.materials) {
          m.emissive.setHex(0x00e5ff);
          m.emissiveIntensity = advGlow;
        }
        for (const m of retRec.materials) {
          m.emissive.setHex(0xff6d00);
          m.emissiveIntensity = retGlow;
        }
      }
    }

    // 6. Scroll Belt Textures Synced to Crank Angle
    if (this.playing && dt > 0) {
      const beltDelta = visualRevPerSec * dt * 0.55;
      this.timingBeltTex.offset.y = (this.timingBeltTex.offset.y - beltDelta) % 1;
      this.serpBeltTex.offset.y = (this.serpBeltTex.offset.y - beltDelta * 1.25) % 1;
    }

    // 7. ETCS-i Throttle Butterfly & ACIS Changeover Shaft (> 4,500 RPM)
    const targetThrottle = Math.min(1, Math.max(0, (this.rpm - 650) / 5600));
    const targetAcis = this.rpm >= 4500 ? 1.0 : 0.0;
    if (dt > 0) {
      this.throttleLerp += (targetThrottle - this.throttleLerp) * Math.min(1, dt * 8.0);
      this.acisOpenLerp += (targetAcis - this.acisOpenLerp) * Math.min(1, dt * 10.0);
    }

    const thRec = this.parts.get('throttle_butterfly_plate');
    if (thRec) {
      // Rotates smoothly from 0 deg (8 deg idle baked) to +80 deg WOT around X axis
      thRec.node.rotation.x = THREE.MathUtils.degToRad(this.throttleLerp * 80.0);
    }
    const acisRec = this.parts.get('acis_butterfly_valve_shaft');
    if (acisRec) {
      // Snaps open 76 deg around Z axis above 4,500 RPM
      acisRec.node.rotation.z = THREE.MathUtils.degToRad(this.acisOpenLerp * 76.0);
    }

    // 8. Animated Directional Pressurized Oil-Flow Circuit
    const oilSpeed = (0.35 + (this.rpm / 6500) * 2.4) * (this.playing ? 1 : 0.25);
    if (dt > 0) {
      this.oilTexMain.offset.y = (this.oilTexMain.offset.y - oilSpeed * dt) % 1;
      this.oilTexVvti.offset.y = (this.oilTexVvti.offset.y - oilSpeed * 1.45 * dt) % 1;
    }

    const oilBoost = this.oilFlowActive ? 1.0 : 0.0;
    for (const item of this.oilFlowMeshes) {
      const isTour = this.tourHighlightParts.has(item.name);
      const isVvtiHighlight =
        this.vvtiLabActive &&
        (item.name === 'oil_gallery_ocv_to_phaser_b1' ||
          item.name === 'oil_gallery_vvti_ocv_feed_b1');

      if (this.oilFlowActive || isTour || isVvtiHighlight) {
        const wave = 1.4 + 0.8 * Math.sin(elapsedSec * 7.5 + (item.isVvti ? 1.4 : 0));
        item.mat.emissive.setHex(
          item.isVvti
            ? this.ocvState === 'ADVANCE'
              ? 0x00e5ff
              : 0xff6b00
            : 0xf59e0b
        );
        item.mat.emissiveIntensity = (isTour || isVvtiHighlight ? 2.6 : 2.1 * oilBoost) * (0.75 + 0.25 * wave);
      } else {
        item.mat.emissive.copy(item.mat.userData.origEmissive);
        item.mat.emissiveIntensity = item.mat.userData.origEmissiveIntensity * 0.75;
      }
    }
  }
}
