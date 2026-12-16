import * as THREE from 'three';
import { getPartMetadata } from '../engine/partCatalog.js';

export class PartInspector {
  constructor(canvas, camera, rig, studio) {
    this.canvas = canvas;
    this.camera = camera;
    this.rig = rig;
    this.studio = studio;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.downPos = { x: 0, y: 0 };
    this.selectedName = null;

    this.card = document.getElementById('inspector-card');
    this.elSub = document.getElementById('inspector-subsystem');
    this.elTitle = document.getElementById('inspector-title');
    this.elMesh = document.getElementById('inspector-mesh-id');
    this.elMat = document.getElementById('inspector-material');
    this.elPass = document.getElementById('inspector-pass');
    this.elDesc = document.getElementById('inspector-desc');
    this.btnFocus = document.getElementById('btn-focus-part');
    this.btnIsolate = document.getElementById('btn-isolate-part');
    this.btnHide = document.getElementById('btn-hide-part');
    this.btnShowAll = document.getElementById('btn-show-all-parts');
    this.btnClose = document.getElementById('inspector-close');

    this._bindEvents();
  }

  _bindEvents() {
    this.canvas.addEventListener('pointerdown', (e) => {
      this.downPos.x = e.clientX;
      this.downPos.y = e.clientY;
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (e.buttons !== 0) return;
      const hit = this._pick(e.clientX, e.clientY);
      this.rig.setHoveredPart(hit);
      this.canvas.style.cursor = hit ? 'pointer' : 'grab';
    });

    this.canvas.addEventListener('pointerup', (e) => {
      const dist = Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y);
      if (dist > 6) return; // Ignore orbit drags
      const hit = this._pick(e.clientX, e.clientY);
      if (hit) {
        this.selectPart(hit);
      } else {
        this.clearSelection();
      }
    });

    this.btnClose.addEventListener('click', () => this.clearSelection());

    this.btnFocus.addEventListener('click', () => {
      if (!this.selectedName) return;
      const bounds = this.rig.getPartWorldBounds(this.selectedName);
      if (!bounds) return;
      const radius = Math.max(0.08, bounds.size.length() * 0.65);
      const dir = new THREE.Vector3()
        .subVectors(this.camera.position, bounds.center)
        .normalize();
      if (dir.lengthSq() < 0.01) dir.set(-0.5, 0.35, 0.8).normalize();
      const targetPos = bounds.center.clone().addScaledVector(dir, radius * 2.35);
      this.studio.flyTo(targetPos, bounds.center, 0.68);
    });

    this.btnIsolate.addEventListener('click', () => {
      if (!this.selectedName) return;
      const isolated = this.rig.toggleIsolatePart(this.selectedName);
      this.btnIsolate.textContent = isolated ? 'Un-Isolate' : 'Isolate';
      this.btnIsolate.classList.toggle('active', isolated);
      this._syncShowAllBtn();
    });

    this.btnHide.addEventListener('click', () => {
      if (!this.selectedName) return;
      this.rig.hidePart(this.selectedName);
      this._syncShowAllBtn();
      this.clearSelection(false);
    });

    this.btnShowAll.addEventListener('click', () => {
      this.rig.restoreAllParts();
      this.btnIsolate.textContent = 'Isolate';
      this.btnIsolate.classList.remove('active');
      this._syncShowAllBtn();
    });
  }

  _pick(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const hits = this.raycaster.intersectObjects(this.rig.root.children, true);
    for (const h of hits) {
      let obj = h.object;
      let vis = true;
      while (obj) {
        if (!obj.visible) {
          vis = false;
          break;
        }
        obj = obj.parent;
      }
      if (!vis) continue;
      // Skip highly ghosted X-ray shells so user can click internal parts through X-ray!
      if (h.object.material && h.object.material.transparent && h.object.material.opacity < 0.28) {
        continue;
      }
      if (h.object.userData && h.object.userData.partName) {
        return h.object.userData.partName;
      }
    }
    return null;
  }

  selectPart(partName) {
    this.selectedName = partName;
    this.rig.setSelectedPart(partName);

    const meta = getPartMetadata(partName);
    this.elSub.textContent = meta.subsystem.toUpperCase();
    this.elTitle.textContent = meta.title;
    this.elMesh.textContent = partName;
    this.elMat.textContent = meta.material;
    this.elPass.textContent = meta.pass;
    this.elDesc.textContent = meta.desc;

    const isIso = this.rig.isolatedPart === partName;
    this.btnIsolate.textContent = isIso ? 'Un-Isolate' : 'Isolate';
    this.btnIsolate.classList.toggle('active', isIso);
    this._syncShowAllBtn();
    this.card.classList.remove('hidden');
  }

  clearSelection(hideCard = true) {
    this.selectedName = null;
    this.rig.setSelectedPart(null);
    if (hideCard && !this.rig.hasHiddenParts()) {
      this.card.classList.add('hidden');
    } else if (hideCard) {
      this.card.classList.add('hidden');
    }
  }

  _syncShowAllBtn() {
    this.btnShowAll.classList.toggle('hidden', !this.rig.hasHiddenParts());
  }
}
