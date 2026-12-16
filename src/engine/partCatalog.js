import * as THREE from 'three';

const S45 = Math.SQRT1_2;
const B1_NORMAL = new THREE.Vector3(-S45, S45, 0); // Bank 1 outward-up normal (Three.js Y-up)
const B2_NORMAL = new THREE.Vector3(S45, S45, 0);  // Bank 2 outward-up normal

/**
 * Outer housing meshes faded by the X-Ray Housing slider (0% - 100%).
 */
export const XRAY_HOUSING_NAMES = new Set([
  'block_aluminum_90deg_v8',
  'cylinder_head_b1',
  'cylinder_head_b2',
  'valve_cover_b1',
  'valve_cover_b2',
  'oil_pan_upper_aluminum',
  'oil_pan_lower_steel_sump',
  'timing_cover_b1',
  'timing_cover_b2',
  'timing_cover_lower',
  'intake_plenum_acis_upper',
  'intake_manifold_lower',
  'oil_pump_housing_front',
]);

/**
 * Removable front timing covers (hidden independently or during VVT-i Lab).
 */
export const TIMING_COVER_NAMES = new Set([
  'timing_cover_b1',
  'timing_cover_b2',
  'timing_cover_lower',
]);

/**
 * All 15 internal UV-mapped oil circuit flow meshes.
 */
export const OIL_CIRCUIT_NAMES = new Set([
  'oil_flow_sump_to_pump',
  'oil_flow_filter_loop',
  'oil_gallery_pump_to_filter',
  'oil_gallery_main_rifle',
  'oil_gallery_main_feed_01',
  'oil_gallery_main_feed_02',
  'oil_gallery_main_feed_03',
  'oil_gallery_main_feed_04',
  'oil_gallery_main_feed_05',
  'oil_gallery_head_feed_b1',
  'oil_gallery_head_feed_b2',
  'oil_gallery_vvti_ocv_feed_b1',
  'oil_gallery_vvti_ocv_feed_b2',
  'oil_gallery_ocv_to_phaser_b1',
  'oil_gallery_ocv_to_phaser_b2',
]);

export const VVTI_OIL_GALLERY_NAMES = new Set([
  'oil_gallery_vvti_ocv_feed_b1',
  'oil_gallery_vvti_ocv_feed_b2',
  'oil_gallery_ocv_to_phaser_b1',
  'oil_gallery_ocv_to_phaser_b2',
]);

/**
 * Compute a clean, collision-free exploded-view translation vector (meters at 100% explode)
 * in Three.js Y-Up coordinates (+Z front, -Z rear, +Y up, -X Bank 1, +X Bank 2).
 */
export function getExplodeVector(name) {
  // Block core stays anchored at origin
  if (name === 'block_aluminum_90deg_v8') return new THREE.Vector3(0, 0, 0);

  // Oil galleries stay anchored to the block/circuit reference
  if (OIL_CIRCUIT_NAMES.has(name)) {
    if (name === 'oil_flow_sump_to_pump') return new THREE.Vector3(0, -0.14, 0);
    if (name === 'oil_flow_filter_loop') return new THREE.Vector3(-0.12, -0.05, 0);
    return new THREE.Vector3(0, 0, 0);
  }

  // Cylinder liners slide cleanly out along their respective 45-deg bank axes
  if (name.startsWith('liner_cyl_')) {
    const n = parseInt(name.slice(-2), 10);
    return (n % 2 === 1 ? B1_NORMAL : B2_NORMAL).clone().multiplyScalar(0.11);
  }

  // Rotating assembly (crank drops slightly, pistons/rods follow slightly so kinematics stay coherent)
  if (
    name === 'crankshaft_crossplane_v8' ||
    name === 'main_bearing_shells' ||
    name.startsWith('conrod_cyl_') ||
    name.startsWith('piston_cyl_')
  ) {
    return new THREE.Vector3(0, -0.09, 0);
  }

  // Main caps & 6-bolt hardware
  if (name.startsWith('main_cap_')) return new THREE.Vector3(0, -0.17, 0);
  if (name.startsWith('main_bolt_vert_')) return new THREE.Vector3(0, -0.23, 0);
  if (name.startsWith('main_bolt_cross_')) {
    return new THREE.Vector3(name.endsWith('_L') ? -0.15 : 0.15, 0, 0);
  }

  // Bottom end & lubrication
  if (name === 'windage_tray_baffle') return new THREE.Vector3(0, -0.21, 0);
  if (name === 'oil_pan_upper_aluminum') return new THREE.Vector3(0, -0.29, 0);
  if (name === 'oil_pickup_strainer') return new THREE.Vector3(0, -0.34, 0.04);
  if (name === 'oil_pan_lower_steel_sump') return new THREE.Vector3(0, -0.42, 0);
  if (name === 'oil_drain_plug') return new THREE.Vector3(0, -0.45, -0.06);
  if (name === 'oil_filter_bracket_and_cooler') return new THREE.Vector3(-0.15, -0.06, 0);
  if (name === 'oil_filter_spin_on') return new THREE.Vector3(-0.27, -0.11, 0);
  if (name === 'rear_main_seal_retainer') return new THREE.Vector3(0, 0, -0.14);
  if (name === 'flywheel_flexplate') return new THREE.Vector3(0, 0, -0.25);

  // Cylinder heads, gaskets, valvetrain, covers, coils (along ±45° bank axes)
  const isB1 = name.endsWith('_b1') || (name.startsWith('coil_pack_cyl_') && parseInt(name.slice(-2), 10) % 2 === 1);
  const bankDir = isB1 ? B1_NORMAL : B2_NORMAL;

  if (name.startsWith('head_gasket_')) return bankDir.clone().multiplyScalar(0.14);
  if (name.startsWith('cylinder_head_')) return bankDir.clone().multiplyScalar(0.22);
  if (name.startsWith('valves_springs_')) return bankDir.clone().multiplyScalar(0.20);
  if (name.startsWith('camshaft_intake_') || name.startsWith('camshaft_exhaust_')) {
    return bankDir.clone().multiplyScalar(0.29);
  }
  if (name.startsWith('vvti_ocv_solenoid_')) return bankDir.clone().multiplyScalar(0.26).add(new THREE.Vector3(0, 0, 0.06));
  if (name.startsWith('valve_cover_')) return bankDir.clone().multiplyScalar(0.38);
  if (name === 'oil_filler_cap') return B1_NORMAL.clone().multiplyScalar(0.47);
  if (name.startsWith('coil_pack_cyl_')) return bankDir.clone().multiplyScalar(0.46);

  // Exhaust manifolds & O2 sensors -> outward along bank & side
  if (name === 'exhaust_manifold_b1') return new THREE.Vector3(-0.24, -0.04, 0);
  if (name === 'exhaust_manifold_b2') return new THREE.Vector3(0.24, -0.04, 0);
  if (name === 'o2_sensor_b1') return new THREE.Vector3(-0.31, -0.04, 0);
  if (name === 'o2_sensor_b2') return new THREE.Vector3(0.31, -0.04, 0);

  // ACIS Intake & Fuel Delivery -> straight upward (+Y)
  if (name === 'intake_manifold_lower') return new THREE.Vector3(0, 0.22, 0);
  if (name.startsWith('fuel_injector_cyl_')) return new THREE.Vector3(0, 0.29, 0);
  if (name.startsWith('fuel_rail_')) return new THREE.Vector3(0, 0.34, 0);
  if (name === 'fuel_crossover_line_and_fpr') return new THREE.Vector3(0, 0.36, -0.05);
  if (name === 'intake_plenum_acis_upper') return new THREE.Vector3(0, 0.39, 0);
  if (name === 'acis_butterfly_valve_shaft') return new THREE.Vector3(0, 0.39, 0);
  if (name === 'acis_vacuum_actuator') return new THREE.Vector3(0.05, 0.41, -0.08);
  if (name === 'throttle_body_etcsi' || name === 'throttle_butterfly_plate') {
    return new THREE.Vector3(0, 0.39, 0.14);
  }

  // Front timing drive & serpentine accessories (+Z forward layered cleanly)
  if (name === 'oil_pump_housing_front') return new THREE.Vector3(0, 0, 0.10);
  if (name === 'oil_pump_gerotor_inner' || name === 'oil_pump_gerotor_outer') return new THREE.Vector3(0, 0, 0.14);
  if (name === 'water_pump_housing') return new THREE.Vector3(0, 0, 0.12);
  if (name === 'timing_tensioner_arm' || name === 'timing_tensioner_hydraulic') return new THREE.Vector3(0, 0, 0.14);
  if (
    name === 'crank_timing_gear' ||
    name === 'water_pump_pulley' ||
    name === 'timing_idler_pulley_b2' ||
    name === 'timing_tensioner_pulley_b1' ||
    name === 'timing_belt_toothed'
  ) {
    return new THREE.Vector3(0, 0, 0.21);
  }
  if (
    name.startsWith('vvti_stator_sprocket_') ||
    name.startsWith('vvti_vane_rotor_') ||
    name.startsWith('vvti_chamber_oil_')
  ) {
    return new THREE.Vector3(0, 0, 0.21);
  }
  if (name.startsWith('vvti_cover_plate_')) return new THREE.Vector3(0, 0, 0.28);
  if (TIMING_COVER_NAMES.has(name)) return new THREE.Vector3(0, 0, 0.32);

  if (name === 'fan_bracket_assembly') return new THREE.Vector3(0, 0.04, 0.34);
  if (name === 'alternator_housing') return new THREE.Vector3(0.14, 0, 0.18);
  if (name === 'power_steering_pump') return new THREE.Vector3(-0.14, 0.03, 0.18);
  if (name === 'serpentine_tensioner_assembly') return new THREE.Vector3(0.06, 0, 0.34);
  if (
    name === 'harmonic_balancer_pulley' ||
    name === 'fan_bracket_pulley' ||
    name === 'alternator_pulley' ||
    name === 'power_steering_pulley' ||
    name === 'serpentine_tensioner_pulley' ||
    name === 'serpentine_drive_belt'
  ) {
    return new THREE.Vector3(0, 0, 0.42);
  }

  return new THREE.Vector3(0, 0, 0);
}

/**
 * Return authentic 1UZ-FE VVT-i engineering inspection metadata for any of the 164 parts.
 */
export function getPartMetadata(name) {
  const exact = {
    block_aluminum_90deg_v8: {
      title: '90° V8 Deep-Skirt Aluminum Block',
      subsystem: 'Block Core',
      material: 'Die-Cast Aluminum Alloy',
      pass: 'Pass 1 • Block Core',
      desc: 'Oversquare 87.5 × 82.5 mm (3,969 cc) open-deck aluminum 90° V8 block with deep-skirt crankcase, 5 cross-bolted 6-bolt main bulkheads, twin V-valley knock sensor bosses, and the signature central rear valley starter-motor pocket.',
    },
    crankshaft_crossplane_v8: {
      title: 'Cross-Plane Forged Crankshaft',
      subsystem: 'Rotating Assembly',
      material: 'Forged Carbon Steel',
      pass: 'Pass 2 • Rotating Assembly',
      desc: '90° cross-plane V8 forged crankshaft phased [0°, 270°, 90°, 180°] for the 1-8-4-3-6-5-7-2 firing order. Five 64 mm main journals and four 52 mm shared crankpins with 8 counterweights deliver turbine-like primary and secondary balance.',
    },
    main_bearing_shells: {
      title: 'Tri-Metal Main Bearing Shells',
      subsystem: 'Rotating Assembly',
      material: 'Copper-Lead Tri-Metal',
      pass: 'Pass 2 • Rotating Assembly',
      desc: 'Five paired upper/lower bearing shells (64 mm ID / 67 mm OD) featuring 180° upper circumferential oil grooves fed directly from the central V-valley main rifle.',
    },
    crank_timing_gear: {
      title: '32-Tooth Crank Timing Sprocket',
      subsystem: 'Timing Drive',
      material: 'Hardened Sintered Steel',
      pass: 'Pass 2 • Rotating Assembly',
      desc: '32-tooth timing belt drive sprocket (68 mm pitch diameter) keyed to the front crank snout, driving the 64-tooth VVT-i intake cam sprockets at an exact 2:1 speed reduction.',
    },
    harmonic_balancer_pulley: {
      title: 'Harmonic Balancer & 6-Rib Damper',
      subsystem: 'Serpentine Drive',
      material: 'Forged Steel + Elastomer',
      pass: 'Pass 2 • Rotating Assembly',
      desc: '155 mm OD bonded elastomer torsional vibration damper with 6-rib serpentine pulley driving the alternator, power steering pump, and viscous fan bracket.',
    },
    flywheel_flexplate: {
      title: 'Starter Ring Gear & Flexplate',
      subsystem: 'Rotating Assembly',
      material: 'Stamped & Hardened Steel',
      pass: 'Pass 2 • Rotating Assembly',
      desc: '305 mm OD lightened 6-spoked flexplate bolted with 8 crank flange bolts; outer ring gear engages the valley-mounted starter motor pinion.',
    },
    oil_pan_upper_aluminum: {
      title: 'Cast Aluminum Upper Oil Pan',
      subsystem: 'Lubrication System',
      material: 'Die-Cast Aluminum',
      pass: 'Pass 3 • Lubrication',
      desc: 'Structural finned aluminum upper pan mating to the deep-skirt rail at Z = -85 mm, adding lower-end rigidity via its semi-circular rear bellhousing tie-in flange.',
    },
    windage_tray_baffle: {
      title: 'Perforated Windage Tray & Baffle',
      subsystem: 'Lubrication System',
      material: 'Stamped Steel',
      pass: 'Pass 3 • Lubrication',
      desc: 'Louvered oil-scraper baffle seated beneath the 6-bolt main caps to strip aerated oil off the spinning counterweights and minimize high-RPM windage losses.',
    },
    oil_pan_lower_steel_sump: {
      title: 'Lower Steel Oil Sump',
      subsystem: 'Lubrication System',
      material: 'Stamped Painted Steel',
      pass: 'Pass 3 • Lubrication',
      desc: 'Deep front-mid stamped steel oil sump reservoir protecting the pickup strainer bell with bottom reinforcement ribs and perimeter flange bolts.',
    },
    oil_drain_plug: {
      title: 'M12 Sump Drain Plug',
      subsystem: 'Lubrication System',
      material: 'Zinc-Plated Steel + Crush Washer',
      pass: 'Pass 3 • Lubrication',
      desc: 'M12 hex-head service drain plug with metallic crush washer seated in the lower-rear welded boss of the steel sump.',
    },
    oil_pickup_strainer: {
      title: 'Oil Pickup Pipe & Mesh Strainer',
      subsystem: 'Lubrication System',
      material: 'Brushed Steel Tubing',
      pass: 'Pass 3 • Lubrication',
      desc: 'Flared wire-mesh suction bell resting 15 mm above the sump floor, feeding unfiltered sump oil cleanly up to the crank-driven front trochoid oil pump.',
    },
    oil_pump_housing_front: {
      title: 'Crank-Driven Front Oil Pump Housing',
      subsystem: 'Lubrication System',
      material: 'Die-Cast Aluminum',
      pass: 'Pass 3 • Lubrication',
      desc: 'Front-mounted aluminum trochoid oil pump housing with integrated pressure-relief valve boss, discharging directly into the block pump-to-filter gallery.',
    },
    oil_pump_gerotor_inner: {
      title: 'Trochoid Inner Gerotor Gear',
      subsystem: 'Lubrication System',
      material: 'Sintered Powdered Steel',
      pass: 'Pass 3 • Lubrication',
      desc: '8-lobe inner star rotor driven directly off flats on the crankshaft snout at 1.0× crank RPM.',
    },
    oil_pump_gerotor_outer: {
      title: 'Eccentric Outer Gerotor Ring',
      subsystem: 'Lubrication System',
      material: 'Sintered Powdered Steel',
      pass: 'Pass 3 • Lubrication',
      desc: '9-lobe eccentric outer rotor creating expanding suction and compressing discharge crescents to pressurize the entire lubrication and VVT-i circuit.',
    },
    oil_filter_bracket_and_cooler: {
      title: 'Oil Filter Bracket & Oil Cooler',
      subsystem: 'Lubrication System',
      material: 'Cast Aluminum Heat Exchanger',
      pass: 'Pass 3 • Lubrication',
      desc: 'Left-front mounting adapter incorporating a compact coolant-to-oil laminated heat exchanger puck to stabilize oil temperature under sustained high-RPM load.',
    },
    oil_filter_spin_on: {
      title: 'Toyota Spin-On Oil Filter',
      subsystem: 'Lubrication System',
      material: 'Painted Steel Canister',
      pass: 'Pass 3 • Lubrication',
      desc: 'Full-flow pleated spin-on canister (74 mm OD) angled downward at 22° for clean service clearance beneath Bank 1 exhaust headers and power steering pump.',
    },
    rear_main_seal_retainer: {
      title: 'Rear Main Crank Seal Retainer',
      subsystem: 'Lubrication System',
      material: 'Cast Aluminum + Viton Seal',
      pass: 'Pass 3 • Lubrication',
      desc: 'Rear crankshaft housing carrying a high-temperature Viton lip seal around the 74 mm rear main seal journal cleanly ahead of the flexplate.',
    },
    oil_filler_cap: {
      title: 'Oil Filler Cap',
      subsystem: 'Cylinder Heads',
      material: 'Molded Composite Polymer',
      pass: 'Pass 4 • Cylinder Heads',
      desc: 'Twist-lock service oil filler cap positioned on the front of the Bank 1 valve cover.',
    },
    water_pump_housing: {
      title: 'V-Valley Water Pump Housing',
      subsystem: 'Timing Drive',
      material: 'Die-Cast Aluminum',
      pass: 'Pass 5 • Timing Drive',
      desc: 'Front-valley coolant pump housing bridging both cylinder banks, featuring an integrated forward-angled thermostat outlet neck.',
    },
    water_pump_pulley: {
      title: 'Timing-Driven Water Pump Pulley',
      subsystem: 'Timing Drive',
      material: 'Black-Oxide Steel',
      pass: 'Pass 5 • Timing Drive',
      desc: '72 mm diameter smooth steel pulley driven on the backside of the toothed timing belt inside the V-valley.',
    },
    timing_idler_pulley_b2: {
      title: 'Bank 2 Timing Guide Idler',
      subsystem: 'Timing Drive',
      material: 'Flanged Bearing Steel',
      pass: 'Pass 5 • Timing Drive',
      desc: '56 mm flanged guide idler maintaining positive wrap around the crank gear and Bank 2 VVT-i intake cam sprocket.',
    },
    timing_tensioner_pulley_b1: {
      title: 'Bank 1 Timing Tensioner Pulley',
      subsystem: 'Timing Drive',
      material: 'Flanged Bearing Steel',
      pass: 'Pass 5 • Timing Drive',
      desc: '56 mm tensioner pulley carried on the cast pivot arm to keep constant timing belt tension across all thermal expansion regimes.',
    },
    timing_tensioner_arm: {
      title: 'Timing Tensioner Pivot Arm',
      subsystem: 'Timing Drive',
      material: 'Cast Aluminum',
      pass: 'Pass 5 • Timing Drive',
      desc: 'Pivoting aluminum carrier arm transferring upward damping force from the hydraulic tensioner cylinder onto the Bank 1 tensioner pulley.',
    },
    timing_tensioner_hydraulic: {
      title: 'Hydraulic Timing Belt Tensioner',
      subsystem: 'Timing Drive',
      material: 'Cast Aluminum + Chrome Plunger',
      pass: 'Pass 5 • Timing Drive',
      desc: 'Self-adjusting oil-damped spring plunger cylinder eliminating belt whip during rapid V8 throttle transients.',
    },
    timing_belt_toothed: {
      title: 'Toothed Timing Belt',
      subsystem: 'Timing Drive',
      material: 'HNBR Reinforced Rubber',
      pass: 'Pass 5 • Timing Drive',
      desc: 'Single continuous 1.65 m toothed belt synchronizing the 32T crank gear to both 64T VVT-i intake cam sprockets while driving the valley water pump.',
    },
    fan_bracket_assembly: {
      title: 'Viscous Fan Bracket Assembly',
      subsystem: 'Serpentine Drive',
      material: 'Die-Cast Aluminum',
      pass: 'Pass 5 • Accessories',
      desc: 'Signature 1UZ-FE front valley bridge bracket arching cleanly over the timing belt to support the viscous cooling fan hub.',
    },
    fan_bracket_pulley: {
      title: 'Fan Bracket Drive Pulley',
      subsystem: 'Serpentine Drive',
      material: 'Black-Oxide Stamped Steel',
      pass: 'Pass 5 • Accessories',
      desc: '88 mm diameter serpentine-driven pulley spinning the central cooling fan bearing hub at 1.70× crank speed.',
    },
    alternator_housing: {
      title: 'Denso Vented Alternator',
      subsystem: 'Serpentine Drive',
      material: 'Ribbed Aluminum + Copper Stator',
      pass: 'Pass 5 • Accessories',
      desc: 'High-output compact Denso alternator mounted on the lower Bank 2 flank with visible copper stator windings through open cooling ribs.',
    },
    alternator_pulley: {
      title: '6-Rib Alternator Pulley',
      subsystem: 'Serpentine Drive',
      material: 'Machined Black Steel',
      pass: 'Pass 5 • Accessories',
      desc: '56 mm 6-rib serpentine pulley spinning the alternator rotor at 2.68× crank RPM for strong idle charging output.',
    },
    power_steering_pump: {
      title: 'Vane Power Steering Pump',
      subsystem: 'Serpentine Drive',
      material: 'Cast Aluminum + Integrated Reservoir',
      pass: 'Pass 5 • Accessories',
      desc: 'High-pressure rotary-vane hydraulic steering pump positioned on upper Bank 1 cleanly above the spin-on oil filter.',
    },
    power_steering_pulley: {
      title: '5-Spoke Power Steering Pulley',
      subsystem: 'Serpentine Drive',
      material: 'Stamped Black Steel',
      pass: 'Pass 5 • Accessories',
      desc: '104 mm 6-rib spoked drive pulley providing easy bolt access through its weight-reduced spokes.',
    },
    serpentine_tensioner_assembly: {
      title: 'Automatic Serpentine Tensioner',
      subsystem: 'Serpentine Drive',
      material: 'Cast Aluminum + Coil Spring',
      pass: 'Pass 5 • Accessories',
      desc: 'Spring-loaded pivot arm maintaining automatic tension across the 6-rib accessory drive belt.',
    },
    serpentine_tensioner_pulley: {
      title: 'Serpentine Tensioner Idler',
      subsystem: 'Serpentine Drive',
      material: 'Flanged Steel',
      pass: 'Pass 5 • Accessories',
      desc: '64 mm smooth backside idler pulley maximizing belt wrap around the fan bracket and alternator.',
    },
    serpentine_drive_belt: {
      title: '6-Rib Serpentine Accessory Belt',
      subsystem: 'Serpentine Drive',
      material: 'EPDM Multi-Rib Rubber',
      pass: 'Pass 5 • Accessories',
      desc: 'Continuous 1.26 m 6-rib Poly-V belt driving the power steering pump, cooling fan bracket, and alternator off the harmonic balancer.',
    },
    intake_manifold_lower: {
      title: 'Lower Intake Runner Manifold',
      subsystem: 'ACIS Induction',
      material: 'Die-Cast Aluminum',
      pass: 'Pass 6 • Intake & ACIS',
      desc: 'V-valley lower intake manifold with 8 curved primary runners mating flush to both cylinder head intake flanges and housing the 8 fuel injector bosses.',
    },
    intake_plenum_acis_upper: {
      title: 'ACIS Dual-Stage Upper Plenum',
      subsystem: 'ACIS Induction',
      material: 'Bead-Blasted Cast Aluminum',
      pass: 'Pass 6 • Intake & ACIS',
      desc: '1998+ 1UZ-FE VVT-i Acoustic Control Induction System (ACIS) upper plenum with 8 cross-over acoustic runner ribs. Switches effective runner length above 4,500 RPM via internal butterfly valves.',
    },
    acis_butterfly_valve_shaft: {
      title: 'ACIS Changeover Butterfly Shaft',
      subsystem: 'ACIS Induction',
      material: 'Stainless Steel + Brass Flaps',
      pass: 'Pass 6 • Intake & ACIS',
      desc: 'Internal dual-plenum divider shaft with 4 butterfly valves: closed below 4,500 RPM for long-runner torque pulses, snapping open above 4,500 RPM for short-runner top-end breathing.',
    },
    acis_vacuum_actuator: {
      title: 'ACIS Vacuum Diaphragm Actuator',
      subsystem: 'ACIS Induction',
      material: 'Polymer + Zinc Diaphragm Pod',
      pass: 'Pass 6 • Intake & ACIS',
      desc: 'ECU-controlled vacuum diaphragm canister linked directly to the rear crank arm of the ACIS changeover shaft.',
    },
    throttle_body_etcsi: {
      title: 'ETCS-i Drive-by-Wire Throttle Body',
      subsystem: 'ACIS Induction',
      material: 'Machined Aluminum + Polymer',
      pass: 'Pass 6 • Intake & ACIS',
      desc: '70 mm Electronic Throttle Control System-intelligent (ETCS-i) housing with integrated DC stepper actuator and dual-track Throttle Position Sensor.',
    },
    throttle_butterfly_plate: {
      title: 'Brass Throttle Butterfly Plate',
      subsystem: 'ACIS Induction',
      material: 'Machined Solid Brass',
      pass: 'Pass 6 • Intake & ACIS',
      desc: 'Precision-fit 68.5 mm brass throttle blade pivoting from 8° idle crack to 90° wide-open throttle in proportion to engine load.',
    },
    fuel_crossover_line_and_fpr: {
      title: 'Fuel Crossover Line & FPR',
      subsystem: 'Fuel Delivery',
      material: 'Stainless Steel + Zinc FPR',
      pass: 'Pass 6 • Fuel Delivery',
      desc: 'Rear high-pressure stainless balance line equalizing fuel pressure between Bank 1 and Bank 2 rails, paired with a manifold-referenced Fuel Pressure Regulator.',
    },
  };

  if (exact[name]) return exact[name];

  // Pattern-based metadata for numbered/banked assemblies
  if (name.startsWith('liner_cyl_')) {
    const n = name.slice(-2);
    const bank = parseInt(n, 10) % 2 === 1 ? 'Bank 1 (-45°)' : 'Bank 2 (+45°)';
    return {
      title: `Cylinder #${parseInt(n, 10)} Cast-Iron Liner`,
      subsystem: 'Block Core',
      material: 'Honed Cast Iron',
      pass: 'Pass 1 • Cylinder Liners',
      desc: `87.5 mm precision-honed cast-iron cylinder sleeve (3.5 mm wall, 130 mm length) cast into ${bank} surrounded by open-deck coolant jackets.`,
    };
  }
  if (name.startsWith('main_cap_')) {
    const n = parseInt(name.slice(-2), 10);
    return {
      title: `Main Bearing Cap #${n} (6-Bolt)`,
      subsystem: 'Bottom-End Hardware',
      material: 'Forged Machined Steel',
      pass: 'Pass 1 • Main Caps',
      desc: `Heavy-duty 6-bolt main bearing cap #${n} secured by 4 vertical main bolts and 2 horizontal deep-skirt cross-bolts—famous for supporting 700+ HP on stock bottom ends.`,
    };
  }
  if (name.startsWith('main_bolt_cross_')) {
    return {
      title: 'Horizontal Main Cross-Bolt',
      subsystem: 'Bottom-End Hardware',
      material: 'Grade 10.9 Alloy Steel',
      pass: 'Pass 1 • Main Hardware',
      desc: 'Lateral M10 cross-bolt passing through the outer deep-skirt aluminum block wall directly into the side of the forged main cap to eliminate cap walk.',
    };
  }
  if (name.startsWith('main_bolt_vert_')) {
    return {
      title: 'Vertical Main Bearing Bolt',
      subsystem: 'Bottom-End Hardware',
      material: 'Grade 10.9 Alloy Steel',
      pass: 'Pass 1 • Main Hardware',
      desc: 'High-tensile M11 hex-flange main cap bolt clamping the forged main cap upward into the aluminum block bulkhead.',
    };
  }
  if (name.startsWith('conrod_cyl_')) {
    const n = parseInt(name.slice(-2), 10);
    return {
      title: `Cylinder #${n} Connecting Rod`,
      subsystem: 'Rotating Assembly',
      material: 'Forged Steel + Bronze Bushing',
      pass: 'Pass 2 • Rotating Assembly',
      desc: `146.0 mm center-to-center forged I-beam connecting rod with split bolted 52 mm big-end cap and 22 mm bronze-bushed small end.`,
    };
  }
  if (name.startsWith('piston_cyl_')) {
    const n = parseInt(name.slice(-2), 10);
    return {
      title: `Cylinder #${n} 32-Valve Piston`,
      subsystem: 'Rotating Assembly',
      material: 'Hypereutectic Cast Aluminum',
      pass: 'Pass 2 • Rotating Assembly',
      desc: `87.1 mm compact slipper-skirt piston with 4-valve crown reliefs (10.5:1 VVT-i compression ratio), 3 piston rings, and a 22 mm hollow floating wrist pin.`,
    };
  }
  if (name.startsWith('head_gasket_')) {
    const b = name.endsWith('b1') ? 'Bank 1' : 'Bank 2';
    return {
      title: `${b} MLS Head Gasket`,
      subsystem: 'Cylinder Heads',
      material: 'Multi-Layer Stainless Steel',
      pass: 'Pass 4 • Cylinder Heads',
      desc: `1.5 mm multi-layer steel (MLS) head gasket sealing ${b}'s 4 combustion chambers, open-deck coolant passages, and pressurized VVT-i oil feed port.`,
    };
  }
  if (name.startsWith('cylinder_head_')) {
    const b = name.endsWith('b1') ? 'Bank 1 (Cyls 1,3,5,7)' : 'Bank 2 (Cyls 2,4,6,8)';
    return {
      title: `DOHC 16-Valve Cylinder Head (${b})`,
      subsystem: 'Cylinder Heads',
      material: 'Die-Cast Aluminum Alloy',
      pass: 'Pass 4 • Cylinder Heads',
      desc: `Narrow-angle 21.55° pent-roof DOHC aluminum cylinder head for ${b} featuring high-velocity oval intake ports, 5 cam bearing towers, central spark plug tubes, and front VVT-i OCV oil passages.`,
    };
  }
  if (name.startsWith('valve_cover_')) {
    const b = name.endsWith('b1') ? 'Bank 1' : 'Bank 2';
    return {
      title: `${b} Ribbed Magnesium Valve Cover`,
      subsystem: 'Cylinder Heads',
      material: 'Die-Cast Magnesium/Aluminum',
      pass: 'Pass 4 • Cylinder Heads',
      desc: `Twin-dome ribbed cam cover enclosing ${b}'s narrow-angle cams and scissor gears, with a central recessed valley housing 4 individual Coil-on-Plug packs.`,
    };
  }
  if (name.startsWith('coil_pack_cyl_')) {
    const n = parseInt(name.slice(-2), 10);
    return {
      title: `Cylinder #${n} Coil-on-Plug (COP)`,
      subsystem: 'Ignition System',
      material: 'Molded Polymer + Silicone Boot',
      pass: 'Pass 4 • Cylinder Heads',
      desc: `1998+ 1UZ-FE VVT-i individual Denso Coil-on-Plug direct ignition unit firing Cylinder #${n} directly from the ECU without distributor caps or plug wires.`,
    };
  }
  if (name.startsWith('camshaft_intake_')) {
    const b = name.endsWith('b1') ? 'Bank 1' : 'Bank 2';
    return {
      title: `${b} VVT-i Intake Camshaft`,
      subsystem: 'VVT-i Valvetrain',
      material: 'Chilled Cast Iron / Hardened Steel',
      pass: 'Pass 4 • Valvetrain',
      desc: `${b} intake camshaft driven directly by the hydraulic VVT-i vane rotor, allowing up to +25° cam (+50° crank) continuous phase advance while driving the exhaust cam via its 36-tooth spur gear.`,
    };
  }
  if (name.startsWith('camshaft_exhaust_')) {
    const b = name.endsWith('b1') ? 'Bank 1' : 'Bank 2';
    return {
      title: `${b} Exhaust Camshaft & Scissor Gear`,
      subsystem: 'VVT-i Valvetrain',
      material: 'Hardened Steel + Bronze-Steel Gear',
      pass: 'Pass 4 • Valvetrain',
      desc: `${b} exhaust camshaft driven internally by Toyota's signature spring-loaded split anti-backlash scissor gear—eliminating gear lash noise and keeping the head ultra-compact.`,
    };
  }
  if (name.startsWith('valves_springs_')) {
    const b = name.endsWith('b1') ? 'Bank 1' : 'Bank 2';
    return {
      title: `${b} 16-Valve & Spring Assembly`,
      subsystem: 'VVT-i Valvetrain',
      material: 'Alloy Valve Steel + Shim Buckets',
      pass: 'Pass 4 • Valvetrain',
      desc: `16 narrow-angle valves (8 intake, 8 exhaust) with helical springs, retainers, and direct-acting shim-over-bucket tappets engineered for smooth 6,500+ RPM revs.`,
    };
  }
  if (name.startsWith('vvti_stator_sprocket_')) {
    const b = name.endsWith('b1') ? 'Bank 1' : 'Bank 2';
    return {
      title: `${b} VVT-i 64T Stator Sprocket`,
      subsystem: 'VVT-i Hydraulic Phaser',
      material: 'Gunmetal Machined Steel',
      pass: 'Pass 4 • VVT-i Phaser',
      desc: `64-tooth timing belt sprocket (136 mm pitch dia) integrated with a 4-lobe hollow stator housing spinning at 0.5× crank RPM. Forms 4 sealed hydraulic advance/retard chambers.`,
    };
  }
  if (name.startsWith('vvti_vane_rotor_')) {
    const b = name.endsWith('b1') ? 'Bank 1' : 'Bank 2';
    return {
      title: `${b} VVT-i 4-Vane Rotor Hub`,
      subsystem: 'VVT-i Hydraulic Phaser',
      material: 'Billet Machined Steel',
      pass: 'Pass 4 • VVT-i Phaser',
      desc: `Coaxial 4-vane billet rotor bolted directly to the ${b} intake camshaft. Spring-loaded apex seals divide each stator pocket into Advance and Retard oil chambers, with a mechanical lock pin in Vane #1 for startup stability.`,
    };
  }
  if (name.startsWith('vvti_cover_plate_')) {
    const b = name.endsWith('b1') ? 'Bank 1' : 'Bank 2';
    return {
      title: `${b} VVT-i Front Seal Cover Plate`,
      subsystem: 'VVT-i Hydraulic Phaser',
      material: 'Machined Steel + 5 Bolts',
      pass: 'Pass 4 • VVT-i Phaser',
      desc: `Precision front hydraulic end-cover sealing the 4-vane phaser chambers. Automatically fades away in VVT-i Lab Cutaway Mode to reveal the live hydraulic vanes.`,
    };
  }
  if (name.startsWith('vvti_chamber_oil_advance_')) {
    return {
      title: 'VVT-i Advance Hydraulic Chambers',
      subsystem: 'VVT-i Hydraulic Phaser',
      material: 'Pressurized Engine Oil (Cyan)',
      pass: 'Pass 4 • VVT-i Phaser',
      desc: '4 hydraulic chambers behind each rotor vane. When the OCV directs pressurized oil here, the rotor rotates clockwise ahead of the sprocket—advancing intake valve timing up to +50° crank.',
    };
  }
  if (name.startsWith('vvti_chamber_oil_retard_')) {
    return {
      title: 'VVT-i Retard Hydraulic Chambers',
      subsystem: 'VVT-i Hydraulic Phaser',
      material: 'Pressurized Engine Oil (Amber)',
      pass: 'Pass 4 • VVT-i Phaser',
      desc: '4 hydraulic chambers ahead of each rotor vane. Pressurizing these chambers drives the intake cam back toward 0° max retard for smooth idle or high-RPM top-end power.',
    };
  }
  if (name.startsWith('vvti_ocv_solenoid_')) {
    const b = name.endsWith('b1') ? 'Bank 1' : 'Bank 2';
    return {
      title: `${b} VVT-i Oil Control Valve (OCV)`,
      subsystem: 'VVT-i Hydraulic Control',
      material: 'Zinc Spool Body + Electromagnetic Coil',
      pass: 'Pass 4 • VVT-i OCV',
      desc: `ECU PWM-driven proportional spool valve metering high-pressure oil into ${b}'s Advance chambers (>50% duty), Retard chambers (<50% duty), or locking both ports closed in HOLD (~50% duty).`,
    };
  }
  if (OIL_CIRCUIT_NAMES.has(name)) {
    const isVvti = VVTI_OIL_GALLERY_NAMES.has(name);
    return {
      title: isVvti ? 'VVT-i High-Pressure Oil Passage' : 'Pressurized Engine Oil Gallery',
      subsystem: isVvti ? 'VVT-i Oil Circuit' : 'Lubrication Circuit',
      material: 'Internal Drilled Hydraulic Passage',
      pass: isVvti ? 'Pass 1/4 • VVT-i Oil' : 'Pass 1/3 • Oil Galleries',
      desc: isVvti
        ? 'Dedicated 8–9 mm high-pressure hydraulic gallery routing filtered oil from the front of the main rifle through the OCV spool valve straight into the VVT-i phaser hub.'
        : 'Pressurized internal oil circuit carrying filtered lubricant from the sump strainer through the front trochoid pump and cooler into the central V-valley main rifle, 5 main journals, and cylinder heads.',
    };
  }
  if (TIMING_COVER_NAMES.has(name)) {
    return {
      title: 'Removable Composite Timing Cover',
      subsystem: 'Timing Covers',
      material: 'Glass-Reinforced Polymer',
      pass: 'Pass 5 • Timing Covers',
      desc: 'Protective front timing belt enclosure shielding the toothed timing belt and VVT-i sprockets from debris while remaining cleanly clear of the serpentine accessory plane.',
    };
  }
  if (name.startsWith('fuel_rail_')) {
    const b = name.endsWith('b1') ? 'Bank 1' : 'Bank 2';
    return {
      title: `${b} Extruded Aluminum Fuel Rail`,
      subsystem: 'Fuel Delivery',
      material: 'Anodized Extruded Aluminum',
      pass: 'Pass 6 • Fuel Delivery',
      desc: `High-pressure anodized aluminum fuel gallery supplying 44 psi (3.0 bar) fuel evenly to ${b}'s four sequential port fuel injectors.`,
    };
  }
  if (name.startsWith('fuel_injector_cyl_')) {
    const n = parseInt(name.slice(-2), 10);
    return {
      title: `Cylinder #${n} Denso Fuel Injector`,
      subsystem: 'Fuel Delivery',
      material: 'Denso Composite (Pink-Magenta)',
      pass: 'Pass 6 • Fuel Delivery',
      desc: `1998+ 1UZ-FE VVT-i high-impedance Denso multi-hole sequential injector (251 cc/min, signature pink-magenta body) atomizing fuel directly onto Cylinder #${n}'s intake valves.`,
    };
  }
  if (name.startsWith('exhaust_manifold_')) {
    const b = name.endsWith('b1') ? 'Bank 1 (Cyls 1,3,5,7)' : 'Bank 2 (Cyls 2,4,6,8)';
    return {
      title: `${b} 4-into-1 Tubular Exhaust Header`,
      subsystem: 'Exhaust System',
      material: 'Heat-Cycled 304 Stainless Steel',
      pass: 'Pass 6 • Exhaust Manifolds',
      desc: `4-into-1 swept tubular stainless steel header (42 mm OD primaries) routing cleanly past front accessories into a tapered merge collector and 2-bolt exit flange.`,
    };
  }
  if (name.startsWith('o2_sensor_')) {
    const b = name.endsWith('b1') ? 'Bank 1' : 'Bank 2';
    return {
      title: `${b} Upstream Oxygen (O2) Sensor`,
      subsystem: 'Exhaust System',
      material: 'Stainless + Zirconia Element',
      pass: 'Pass 6 • Exhaust Manifolds',
      desc: `Heated planar zirconia lambda sensor threaded into ${b}'s 4-into-1 collector for closed-loop per-bank air/fuel ratio feedback.`,
    };
  }

  return {
    title: name.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    subsystem: 'Engine Assembly',
    material: 'OEM Engineered Alloy',
    pass: '1UZ-FE VVT-i',
    desc: 'Precision-modeled 1:1 scale component of the 4.0L Toyota 1UZ-FE VVT-i 90° DOHC V8 digital twin.',
  };
}
