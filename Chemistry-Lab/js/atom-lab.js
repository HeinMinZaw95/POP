import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { getShellLabel, evaluateNuclideStability, isRadioactiveElement } from './elements.js';

export class AtomLab3D {
  constructor(canvas, tooltipEl, onStatusChange) {
    this.canvas = canvas;
    this.tooltipEl = tooltipEl;
    this.onStatusChange = onStatusChange;
    this.lang = 'en';

    this.scene = new THREE.Scene();
    this.baseBgHex = 0x07090f;
    this.scene.background = new THREE.Color(this.baseBgHex);
    this.scene.fog = new THREE.FogExp2(this.baseBgHex, 0.018);

    // Subtle toxic atmosphere colors for radioactive elements
    this.toxicMode = false;
    this.toxicBlend = 0;
    this.toxicBgColor = new THREE.Color(0x07150d);
    this.toxicFogColor = new THREE.Color(0x10331e);

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 220);
    this.camera.position.set(0, 4.6, 10.2);

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 3.2;
    this.controls.maxDistance = 38;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.85;
    this.idlePauseTimer = 0;

    this.setupLightingAndEnvironment();

    this.atomGroup = new THREE.Group();
    this.nucleusGroup = new THREE.Group();
    this.shellsGroup = new THREE.Group();
    this.projectilesGroup = new THREE.Group();
    this.effectsGroup = new THREE.Group();
    this.atomGroup.add(this.nucleusGroup);
    this.atomGroup.add(this.shellsGroup);
    this.scene.add(this.atomGroup);
    this.scene.add(this.projectilesGroup);
    this.scene.add(this.effectsGroup);

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2(-99, -99);
    this.hoverables = [];
    this.shellMeshes = [];
    this.electronMeshes = [];
    this.projectiles = [];
    this.effects = [];

    this.currentElement = null;
    this.activeProtons = 6;
    this.activeNeutrons = 6;
    this.activeElectrons = 6;

    this.temperatureK = 300;
    this.isPaused = false;
    this.autoDecayEnabled = false;
    this.showShells = true;
    this.showNucleons = true;
    this.showTrails = true;
    this.showHover3D = true;

    this.excitedElectron = null;
    this.excitedTimer = 0;
    this.spawnScale = 1;
    this.elapsed = 0;
    this.decayTimer = 0;
    this.autoDecayTimer = 0;

    this.envFlashIntensity = 0;
    this.envFlashColor = new THREE.Color(0x00ffcc);
    this.cameraShake = 0;
    this.cameraShakeMax = 0.24;
    this.sparks = [];
    this.fissionClusters = [];
    this.fissionCompleted = false;
    this.scopeAim = { y: 0.55, z: 0 };
    this.createNucleusAura();
    this.createScopeReticle3D();

    this.bindEvents();
    this.resize();
    this.animate();
  }

  setLang(lang) {
    this.lang = lang === 'mm' ? 'mm' : 'en';
  }

  setToxicMode(enabled) {
    this.toxicMode = Boolean(enabled);
    if (this.toxicMode) {
      this.triggerEnvironmentFlash(0x84cc16, 0.65);
    }
  }

  setAutoDecay(enabled) {
    this.autoDecayEnabled = Boolean(enabled);
    this.autoDecayTimer = 0;
  }

  setupLightingAndEnvironment() {
    this.ambientLight = new THREE.AmbientLight(0xdbe7ff, 1.05);
    this.scene.add(this.ambientLight);

    this.keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
    this.keyLight.position.set(7, 12, 9);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x00ffcc, 0.65);
    this.rimLight.position.set(-8, -5, -7);
    this.scene.add(this.rimLight);

    this.reactionLight = new THREE.PointLight(0x00ffcc, 0.8, 26, 1.4);
    this.reactionLight.position.set(0, 1.2, 0);
    this.scene.add(this.reactionLight);

    const gridHelper = new THREE.GridHelper(22, 22, 0x24344d, 0x111827);
    gridHelper.position.y = -2.8;
    gridHelper.material.transparent = true;
    gridHelper.material.opacity = 0.28;
    this.gridHelper = gridHelper;
    this.scene.add(gridHelper);
  }

  createNucleusAura() {
    const auraGeo = new THREE.SphereGeometry(0.95, 32, 32);
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0x00ffcc,
      transparent: true,
      opacity: 0.14,
      wireframe: true
    });
    this.nucleusAura = new THREE.Mesh(auraGeo, auraMat);
    this.atomGroup.add(this.nucleusAura);

    const haloGeo = new THREE.SphereGeometry(1.18, 28, 28);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.08,
      depthWrite: false
    });
    this.nucleusHalo = new THREE.Mesh(haloGeo, haloMat);
    this.atomGroup.add(this.nucleusHalo);
  }

  createScopeReticle3D() {
    const group = new THREE.Group();
    const ringGeo = new THREE.RingGeometry(0.28, 0.34, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x00ffcc,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.y = Math.PI / 2;
    group.add(ring);

    const linePts = [
      new THREE.Vector3(-9.8, 0.55, 0),
      new THREE.Vector3(0, 0, 0)
    ];
    const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x00ffcc,
      transparent: true,
      opacity: 0.22
    });
    this.scopeSightLine = new THREE.Line(lineGeo, lineMat);
    group.position.set(-9.8, 0.55, 0);
    this.scopeReticle3D = group;
    this.scene.add(this.scopeReticle3D);
    this.scene.add(this.scopeSightLine);
  }

  setScopeAim(yOffset = 0, zOffset = 0) {
    this.scopeAim = {
      y: Number(yOffset) || 0,
      z: Number(zOffset) || 0
    };
    if (this.scopeReticle3D) {
      this.scopeReticle3D.position.set(-9.8, this.scopeAim.y, this.scopeAim.z);
    }
    if (this.scopeSightLine) {
      this.scopeSightLine.geometry.setFromPoints([
        new THREE.Vector3(-9.8, this.scopeAim.y, this.scopeAim.z),
        new THREE.Vector3(0, this.scopeAim.y * 0.2, this.scopeAim.z * 0.2)
      ]);
    }
  }

  addCameraImpulse(amount = 0.14) {
    this.cameraShake = Math.min(0.45, Math.max(this.cameraShake, amount));
  }

  spawnSparkBurst(origin, colorHex, count = 18, speedScale = 6.5) {
    const geo = new THREE.SphereGeometry(0.065, 8, 8);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 1
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = (0.35 + Math.random() * 0.85) * speedScale;
      const vel = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * spd,
        Math.cos(phi) * spd * 0.8 + 1.2,
        Math.sin(phi) * Math.sin(theta) * spd
      );
      this.effectsGroup.add(mesh);
      this.sparks.push({
        mesh,
        vel,
        age: 0,
        duration: 0.45 + Math.random() * 0.35
      });
    }
  }

  triggerEnvironmentFlash(hexColor, strength = 1.0) {
    this.envFlashColor.setHex(hexColor);
    this.envFlashIntensity = Math.min(1.6, Math.max(this.envFlashIntensity, strength));
    this.reactionLight.color.setHex(hexColor);
  }

  bindEvents() {
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => {
      setTimeout(() => this.resize(), 120);
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.updateHover(e.clientX - rect.left, e.clientY - rect.top);
    });

    this.canvas.addEventListener('pointerleave', () => this.hideTooltip());

    this.controls.addEventListener('start', () => {
      this.idlePauseTimer = 3.5;
      this.controls.autoRotate = false;
    });
  }

  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const w = Math.max(260, parent.clientWidth);
    const h = Math.max(240, parent.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  syncThemeColors() {
    const isLight = document.body.classList.contains('light-theme') || document.documentElement.classList.contains('light-theme');
    this.baseBgHex = isLight ? 0xf3f5f8 : 0x07090f;
    if (this.gridHelper) {
      this.gridHelper.material.opacity = isLight ? 0.16 : 0.28;
    }
  }

  getStabilityInfo() {
    return evaluateNuclideStability(this.activeProtons, this.activeNeutrons, this.lang);
  }

  setElement(element) {
    this.fissionCompleted = false;
    this.atomGroup.visible = true;
    this.initialElement = element;
    this.currentElement = element;
    this.activeProtons = element.z;
    this.activeNeutrons = element.n;
    this.activeElectrons = element.z;
    this.excitedElectron = null;
    this.excitedTimer = 0;
    this.decayTimer = 0;
    this.autoDecayTimer = 0;
    this.spawnScale = 0.72;
    this.setToxicMode(isRadioactiveElement(element));
    this.rebuildAtom({ preserveAngles: false });

    const shellCount = this.computeShellDistribution(this.activeElectrons).length;
    const aspectBoost = this.camera.aspect < 0.85 ? 2.4 : 0;
    const targetDist = Math.min(25, Math.max(7.2, 6.2 + shellCount * 1.45 + aspectBoost));
    this.camera.position.set(0, targetDist * 0.44, targetDist);
    this.controls.update();

    this.spawnPulseRing(new THREE.Vector3(0, 0, 0), isRadioactiveElement(element) ? 0x84cc16 : 0x00ffcc, 2.0);
    this.triggerEnvironmentFlash(isRadioactiveElement(element) ? 0x84cc16 : 0x00ffcc, 0.75);
    const stab = this.getStabilityInfo();
    this.emitStatus(`${stab.status} · ${element.sym}-${this.getActiveMassNumber()}`);
  }

  resetExperiment(targetElement = null) {
    const baseElement = targetElement || this.initialElement || this.currentElement;
    if (!baseElement) return;
    this.fissionCompleted = false;
    this.atomGroup.visible = true;
    this.initialElement = baseElement;
    this.currentElement = baseElement;
    this.activeProtons = baseElement.z;
    this.activeNeutrons = baseElement.n;
    this.activeElectrons = baseElement.z;
    this.excitedElectron = null;
    this.excitedTimer = 0;
    this.decayTimer = 0;
    this.autoDecayTimer = 0;
    this.spawnScale = 0.82;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      this.removeProjectile(i);
    }
    if (Array.isArray(this.fissionClusters)) {
      this.fissionClusters.forEach((cl) => {
        if (cl.cluster && cl.cluster.parent) {
          cl.cluster.parent.remove(cl.cluster);
        }
        if (cl.badgeSprite) {
          this.projectilesGroup.remove(cl.badgeSprite);
          if (cl.badgeSprite.material && cl.badgeSprite.material.map) {
            cl.badgeSprite.material.map.dispose();
          }
          if (cl.badgeSprite.material) {
            cl.badgeSprite.material.dispose();
          }
        }
        if (cl.trail) {
          this.projectilesGroup.remove(cl.trail);
          if (cl.trail.geometry) cl.trail.geometry.dispose();
          if (cl.trail.material) cl.trail.material.dispose();
        }
        if (cl.hitMesh) {
          const hIdx = this.hoverables.indexOf(cl.hitMesh);
          if (hIdx !== -1) this.hoverables.splice(hIdx, 1);
        }
      });
      this.fissionClusters = [];
    }
    this.sparks = [];
    this.setToxicMode(isRadioactiveElement(baseElement));
    this.rebuildAtom({ preserveAngles: false });
    this.spawnPulseRing(new THREE.Vector3(0, 0, 0), 0x00ffcc, 2.2);
    this.triggerEnvironmentFlash(0x00ffcc, 0.85);
    const stab = this.getStabilityInfo();
    this.emitStatus(`Reset to ${baseElement.sym}-${this.getActiveMassNumber()} · ${stab.status}`);
  }

  setTemperature(tempK) {
    this.temperatureK = Number(tempK);
    if (this.temperatureK > 2500) {
      this.triggerEnvironmentFlash(0xf97316, 0.45);
    }
  }

  setPaused(paused) {
    this.isPaused = paused;
    this.controls.autoRotate = !paused && this.idlePauseTimer === 0;
  }

  setVisibility({ shells, nucleons, trails, hover3D }) {
    if (typeof shells === 'boolean') {
      this.showShells = shells;
      this.shellsGroup.visible = shells;
    }
    if (typeof nucleons === 'boolean') {
      this.showNucleons = nucleons;
      this.nucleusGroup.visible = nucleons;
    }
    if (typeof trails === 'boolean') {
      this.showTrails = trails;
      for (const p of this.projectiles) {
        if (p.trail) p.trail.visible = trails;
        if (p.rayWave) p.rayWave.visible = trails;
      }
    }
    if (typeof hover3D === 'boolean') {
      this.showHover3D = hover3D;
      if (!hover3D) this.hideTooltip();
    }
  }

  getActiveProtons() { return this.activeProtons; }
  getActiveNeutrons() { return this.activeNeutrons; }
  getActiveElectrons() { return this.activeElectrons; }
  getActiveMassNumber() { return this.activeProtons + this.activeNeutrons; }

  getChargeLabel() {
    const net = this.activeProtons - this.activeElectrons;
    if (net === 0) return this.lang === 'mm' ? 'လျှပ်စစ်ဓာတ် ညီမျှ (0)' : 'Neutral (0)';
    return net > 0 ? (this.lang === 'mm' ? `+${net} Cation (e⁻ နည်းနေသည်)` : `+${net} Cation`) : (this.lang === 'mm' ? `${net} Anion (e⁻ ပိုနေသည်)` : `${net} Anion`);
  }

  computeShellDistribution(electronCount) {
    const caps = [2, 8, 18, 32, 32, 18, 8];
    let rem = Math.max(0, electronCount);
    const shells = [];
    for (let i = 0; i < caps.length && rem > 0; i++) {
      const take = Math.min(rem, caps[i]);
      shells.push(take);
      rem -= take;
    }
    if (shells.length === 0) shells.push(0);
    return shells;
  }

  createParticleBadgeSprite(text, bgHex = '#f59e0b', fgHex = '#07090f') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 84;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const padX = 16;
    const padY = 12;
    const w = canvas.width - padX * 2;
    const h = canvas.height - padY * 2;
    const r = h / 2;

    ctx.fillStyle = bgHex;
    ctx.beginPath();
    ctx.roundRect(padX, padY, w, h, r);
    ctx.fill();

    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.stroke();

    ctx.fillStyle = fgHex;
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(1.55, 0.52, 1);
    return sprite;
  }

  syncElementWithActiveProtons() {
    if (!this.currentElement) return;
    const clampedZ = Math.max(1, Math.min(118, Math.round(this.activeProtons)));
    if (this.currentElement.z !== clampedZ && typeof window !== 'undefined' && Array.isArray(window.ELEMENTS)) {
      const found = window.ELEMENTS.find((el) => el.z === clampedZ);
      if (found) {
        this.currentElement = found;
        this.setToxicMode(isRadioactiveElement(found));
      }
    }
  }

  spawnPulseRing(position, colorHex, maxRadius = 2.4) {
    const geo = new THREE.RingGeometry(0.16, 0.26, 56);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(position);
    mesh.rotation.x = Math.PI / 2;
    this.effectsGroup.add(mesh);
    this.effects.push({ mesh, age: 0, duration: 0.7, maxScale: maxRadius });
  }

  createRayWaveMesh(colorHex) {
    const segCount = 48;
    const positions = new Float32Array(segCount * 3);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95
    });
    const line = new THREE.Line(geom, mat);
    line.visible = this.showTrails;
    return line;
  }

  spawnEjectedParticle(kind, fromPos, colorHex, vel, labelTitle = '', labelDetail = '', badgeText = '') {
    const resolvedColor = kind === 'photon' ? 0xbef264 : colorHex;
    const geo = kind === 'photon'
      ? new THREE.OctahedronGeometry(0.26, 0)
      : new THREE.SphereGeometry(kind === 'alpha' ? 0.23 : 0.16, 16, 16);
    const mat = new THREE.MeshBasicMaterial({ color: resolvedColor });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(fromPos);
    if (labelTitle) {
      mesh.userData = { title: labelTitle, detail: labelDetail };
      this.hoverables.push(mesh);
    }
    const trail = this.createTrail(resolvedColor);
    const rayWave = kind === 'photon' ? this.createRayWaveMesh(resolvedColor) : null;
    this.projectilesGroup.add(mesh);
    if (trail) this.projectilesGroup.add(trail);
    if (rayWave) this.projectilesGroup.add(rayWave);

    const badgeMap = {
      alpha: 'α (He²⁺)',
      electron: 'β⁻ (e⁻)',
      positron: 'β⁺ (e⁺)',
      photon: 'γ Ray',
      neutron: 'n⁰'
    };
    const resolvedBadge = badgeText || badgeMap[kind] || '';
    let badgeSprite = null;
    if (resolvedBadge) {
      const hexStr = '#' + new THREE.Color(colorHex).getHexString();
      badgeSprite = this.createParticleBadgeSprite(resolvedBadge, hexStr, '#07090f');
      badgeSprite.position.copy(fromPos).add(new THREE.Vector3(0, 0.42, 0));
      this.projectilesGroup.add(badgeSprite);
    }

    this.projectiles.push({
      kind,
      mode: 'ejected',
      mesh,
      badgeSprite,
      trail,
      rayWave,
      points: [mesh.position.clone()],
      vel,
      settled: true,
      triggered: true,
      age: 0
    });
  }

  createFissionCluster(protons, neutrons, origin, vel, colorHex, badgeText, title, detail) {
    const cluster = new THREE.Group();
    cluster.position.copy(origin);

    const visualCount = Math.min(28, Math.max(4, protons + neutrons));
    const pRatio = (protons + neutrons) > 0 ? protons / (protons + neutrons) : 0.5;
    const pCountVis = Math.max(1, Math.round(visualCount * pRatio));
    const radius = 0.22 + Math.cbrt(visualCount) * 0.14;

    const pGeo = new THREE.SphereGeometry(0.13, 12, 12);
    const pMat = new THREE.MeshStandardMaterial({
      color: 0xee1c4b,
      emissive: 0x450612,
      emissiveIntensity: 0.45,
      roughness: 0.3
    });
    const nGeo = new THREE.SphereGeometry(0.13, 12, 12);
    const nMat = new THREE.MeshStandardMaterial({
      color: 0x4f86f7,
      emissive: 0x0b1f4a,
      emissiveIntensity: 0.4,
      roughness: 0.3
    });

    for (let i = 0; i < visualCount; i++) {
      const isP = i < pCountVis;
      const m = new THREE.Mesh(isP ? pGeo : nGeo, isP ? pMat : nMat);
      const phi = Math.acos(1 - (2 * (i + 0.5)) / visualCount);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const r = radius * Math.cbrt((i + 0.5) / visualCount);
      m.position.set(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi),
        r * Math.sin(phi) * Math.sin(theta)
      );
      cluster.add(m);
    }

    const aura = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 1.35, 16, 16),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        wireframe: true,
        transparent: true,
        opacity: 0.32
      })
    );
    cluster.add(aura);

    const hitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 1.45, 12, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.userData = { title, detail };
    cluster.add(hitMesh);
    this.hoverables.push(hitMesh);

    const hexStr = '#' + new THREE.Color(colorHex).getHexString();
    const badgeSprite = this.createParticleBadgeSprite(badgeText, hexStr, '#07090f');
    badgeSprite.position.copy(origin).add(new THREE.Vector3(0, radius + 0.45, 0));

    const trail = this.createTrail(colorHex);
    this.projectilesGroup.add(cluster);
    this.projectilesGroup.add(badgeSprite);
    if (trail) this.projectilesGroup.add(trail);

    this.fissionClusters.push({
      cluster,
      hitMesh,
      badgeSprite,
      trail,
      points: [origin.clone()],
      vel: vel.clone(),
      rotSpeed: new THREE.Vector3(
        (Math.random() - 0.5) * 5.5,
        (Math.random() - 0.5) * 6.5,
        (Math.random() - 0.5) * 5.0
      ),
      age: 0,
      maxAge: 2.6
    });
  }

  triggerFission(dirVel, stab) {
    const totalNucleons = this.activeProtons + this.activeNeutrons;
    if (this.activeProtons < 4 || totalNucleons < 8) {
      this.emitStatus('Nucleus too light for fission (need Z ≥ 4 & A ≥ 8) — emitting γ photon instead');
      this.spawnEjectedParticle(
        'photon',
        new THREE.Vector3(0, 0.1, 0),
        0xa3e635,
        dirVel.clone().multiplyScalar(1.2),
        'Gamma Ray (γ)',
        'Light nucleus relaxed via γ emission instead of fission'
      );
      this.spawnPulseRing(new THREE.Vector3(0, 0, 0), 0xa3e635, 1.95);
      this.triggerEnvironmentFlash(0xa3e635, 0.95);
      this.emitStatus(`γ Emission → Nucleus relaxed (${this.currentElement.sym}-${this.getActiveMassNumber()})`);
      return;
    }

    const promptNeutrons = totalNucleons >= 40 ? 3 : (totalNucleons >= 18 ? 2 : 1);
    const usableNeutrons = Math.max(0, this.activeNeutrons - promptNeutrons);
    const z1 = Math.max(2, Math.round(this.activeProtons * 0.44));
    const z2 = Math.max(2, this.activeProtons - z1);
    const n1 = Math.max(1, Math.round(usableNeutrons * 0.46));
    const n2 = Math.max(1, usableNeutrons - n1);

    const frag1El = (typeof window !== 'undefined' && Array.isArray(window.ELEMENTS))
      ? window.ELEMENTS.find((item) => item.z === z1)
      : null;
    const frag2El = (typeof window !== 'undefined' && Array.isArray(window.ELEMENTS))
      ? window.ELEMENTS.find((item) => item.z === z2)
      : null;

    const sym1 = frag1El ? frag1El.sym : `Z${z1}`;
    const sym2 = frag2El ? frag2El.sym : `Z${z2}`;
    const a1 = z1 + n1;
    const a2 = z2 + n2;

    const splitAngle = Math.random() * Math.PI * 2;
    const f1Dir = new THREE.Vector3(Math.cos(splitAngle), 0.25, Math.sin(splitAngle)).normalize();
    const f2Dir = f1Dir.clone().negate();
    f2Dir.y = -0.25;
    f2Dir.normalize();

    this.createFissionCluster(
      z1,
      n1,
      f1Dir.clone().multiplyScalar(0.55),
      f1Dir.clone().multiplyScalar(4.4),
      0xf97316,
      `Daughter 1: ${sym1}-${a1}`,
      `Fission Daughter Nucleus 1 (${sym1}-${a1})`,
      `Cluster Z=${z1} (p⁺), N=${n1} (n⁰), Mass A=${a1}`
    );

    this.createFissionCluster(
      z2,
      n2,
      f2Dir.clone().multiplyScalar(0.55),
      f2Dir.clone().multiplyScalar(4.4),
      0xeab308,
      `Daughter 2: ${sym2}-${a2}`,
      `Fission Daughter Nucleus 2 (${sym2}-${a2})`,
      `Cluster Z=${z2} (p⁺), N=${n2} (n⁰), Mass A=${a2}`
    );

    for (let k = 0; k < promptNeutrons; k++) {
      const nAngle = splitAngle + ((k + 1) / (promptNeutrons + 1)) * Math.PI * 1.4 + 0.35;
      const nVel = new THREE.Vector3(Math.cos(nAngle) * 8.4, 2.6 + k * 0.45, Math.sin(nAngle) * 8.4);
      this.spawnEjectedParticle(
        'neutron',
        new THREE.Vector3(0, 0.15, 0),
        0x38bdf8,
        nVel,
        `Prompt Neutron (n⁰ #${k + 1})`,
        'Released during nuclear fission',
        'n⁰'
      );
    }

    this.activeProtons = z1;
    this.activeNeutrons = n1;
    this.activeElectrons = Math.max(1, Math.min(this.activeElectrons, z1 + 1));

    this.spawnPulseRing(new THREE.Vector3(0, 0, 0), 0xf97316, 2.8);
    this.spawnPulseRing(new THREE.Vector3(0, 0, 0), 0xfacc15, 2.2);
    this.spawnSparkBurst(new THREE.Vector3(0, 0, 0), 0xf97316, 28, 9.2);
    this.addCameraImpulse(0.28);
    this.triggerEnvironmentFlash(0xf97316, 1.45);
    this.fissionCompleted = true;
    this.atomGroup.visible = false;
    this.autoDecayEnabled = false;
    this.autoDecayTimer = 0;
    const autoChk = document.getElementById('toggleAutoDecay');
    if (autoChk) autoChk.checked = false;
    const autoPill = document.getElementById('pillAutoDecay');
    if (autoPill) autoPill.classList.remove('is-on');
    this.syncElementWithActiveProtons();
    this.rebuildAtom({ preserveAngles: false });
    this.emitStatus(
      `Fission Complete · Parent Hidden → Daughters ${sym1}-${a1} & ${sym2}-${a2} + ${promptNeutrons}n⁰`
    );
  }

  triggerDecay(mode = 'auto') {
    if (!this.currentElement) return;
    const angle = Math.random() * Math.PI * 2;
    const speed = 7.4;
    const dirVel = new THREE.Vector3(Math.cos(angle) * speed, 2.2, Math.sin(angle) * speed);
    const stab = this.getStabilityInfo();

    let resolvedMode = mode;
    if (mode === 'auto') {
      if (this.activeProtons >= 92 && (this.activeProtons + this.activeNeutrons) >= 230 && Math.random() < 0.25) {
        resolvedMode = 'fission';
      } else if (this.activeProtons >= 84 && this.activeProtons > 2 && this.activeNeutrons > 2) {
        resolvedMode = 'alpha';
      } else if (!stab.stable && this.activeNeutrons > this.activeProtons) {
        resolvedMode = 'beta-minus';
      } else if (!stab.stable && this.activeProtons > this.activeNeutrons && this.activeProtons > 1) {
        resolvedMode = 'beta-plus';
      } else {
        resolvedMode = 'gamma';
      }
    }

    if (resolvedMode === 'alpha') {
      if (this.activeProtons <= 2 || this.activeNeutrons <= 2) {
        this.emitStatus('Nucleus too light for α decay — emitting γ photon instead');
        resolvedMode = 'gamma';
      } else {
        this.activeProtons -= 2;
        this.activeNeutrons -= 2;
        this.activeElectrons = Math.max(1, this.activeElectrons - 2);
        this.spawnEjectedParticle(
          'alpha',
          new THREE.Vector3(0, 0.1, 0),
          0xf59e0b,
          dirVel,
          'Alpha Particle (α · He²⁺)',
          'Emitted 2p⁺ + 2n⁰ → Z-2, N-2, A-4'
        );
        this.spawnPulseRing(new THREE.Vector3(0, 0, 0), 0xf59e0b, 2.1);
        this.triggerEnvironmentFlash(0xf59e0b, 1.05);
        this.syncElementWithActiveProtons();
        this.rebuildAtom({ preserveAngles: true });
        this.emitStatus(`α Decay (He²⁺) → ${this.currentElement.sym}-${this.getActiveMassNumber()} (p⁺=${this.activeProtons}, n⁰=${this.activeNeutrons})`);
        return;
      }
    }

    if (resolvedMode === 'beta-minus') {
      if (this.activeNeutrons <= 0) {
        this.emitStatus('No neutrons left for β⁻ decay');
        return;
      }
      this.activeNeutrons -= 1;
      this.activeProtons += 1;
      this.spawnEjectedParticle(
        'electron',
        new THREE.Vector3(0, 0.12, 0),
        0x38bdf8,
        dirVel.clone().multiplyScalar(1.12),
        'Beta-Minus Emission (β⁻ · e⁻)',
        'Neutron converts into proton + fast electron (n⁰ → p⁺ + e⁻ + ν̄ₑ)'
      );
      this.spawnPulseRing(new THREE.Vector3(0, 0, 0), 0x38bdf8, 1.85);
      this.triggerEnvironmentFlash(0x38bdf8, 0.95);
      this.syncElementWithActiveProtons();
      this.rebuildAtom({ preserveAngles: true });
      this.emitStatus(`β⁻ Decay (n⁰ → p⁺ + e⁻) → Z=${this.activeProtons}, N=${this.activeNeutrons}`);
      return;
    }

    if (resolvedMode === 'beta-plus') {
      if (this.activeProtons <= 1) {
        this.emitStatus('Minimum proton count reached for β⁺ decay');
        return;
      }
      this.activeProtons -= 1;
      this.activeNeutrons += 1;
      this.activeElectrons = Math.max(1, this.activeElectrons - 1);
      this.spawnEjectedParticle(
        'positron',
        new THREE.Vector3(0, 0.12, 0),
        0xf472b6,
        dirVel.clone().multiplyScalar(1.1),
        'Beta-Plus Emission (β⁺ · e⁺)',
        'Proton converts into neutron + positron (p⁺ → n⁰ + e⁺ + νₑ)'
      );
      this.spawnPulseRing(new THREE.Vector3(0, 0, 0), 0xf472b6, 1.85);
      this.triggerEnvironmentFlash(0xf472b6, 0.95);
      this.syncElementWithActiveProtons();
      this.rebuildAtom({ preserveAngles: true });
      this.emitStatus(`β⁺ Decay (p⁺ → n⁰ + e⁺) → Z=${this.activeProtons}, N=${this.activeNeutrons}`);
      return;
    }

    if (resolvedMode === 'fission') {
      this.triggerFission(dirVel, stab);
      return;
    }

    this.spawnEjectedParticle(
      'photon',
      new THREE.Vector3(0, 0.1, 0),
      0xa3e635,
      dirVel.clone().multiplyScalar(1.2),
      'Gamma Ray (γ)',
      'Nucleus releases high-energy γ photon without changing Z or A'
    );
    this.spawnPulseRing(new THREE.Vector3(0, 0, 0), 0xa3e635, 1.95);
    this.triggerEnvironmentFlash(0xa3e635, 0.95);
    this.emitStatus(`γ Emission → Nucleus relaxed (${this.currentElement.sym}-${this.getActiveMassNumber()})`);
  }

  rebuildAtom({ preserveAngles = false } = {}) {
    if (!this.currentElement) return;
    const savedAngles = preserveAngles ? this.electronMeshes.map((e) => e.angle) : [];

    this.hoverables = [];
    this.shellMeshes = [];
    this.electronMeshes = [];
    this.excitedElectron = null;

    while (this.nucleusGroup.children.length > 0) {
      this.nucleusGroup.remove(this.nucleusGroup.children[0]);
    }
    while (this.shellsGroup.children.length > 0) {
      this.shellsGroup.remove(this.shellsGroup.children[0]);
    }

    const pCount = this.activeProtons;
    const nCount = this.activeNeutrons;
    const massA = pCount + nCount;
    const visualNucleons = Math.min(massA, 120);
    const pVisual = massA > 0 ? Math.max(pCount > 0 ? 1 : 0, Math.round(visualNucleons * (pCount / massA))) : 0;

    const protonGeo = new THREE.SphereGeometry(0.22, 16, 16);
    const protonMat = new THREE.MeshStandardMaterial({ color: 0xee1c4b, roughness: 0.3, metalness: 0.2, emissive: 0x3b0510, emissiveIntensity: 0.4 });
    const neutronGeo = new THREE.SphereGeometry(0.22, 16, 16);
    const neutronMat = new THREE.MeshStandardMaterial({ color: 0x4f86f7, roughness: 0.3, metalness: 0.2, emissive: 0x0b1f4a, emissiveIntensity: 0.35 });

    const clusterRadius = 0.24 + Math.cbrt(Math.max(1, visualNucleons)) * 0.2;

    for (let i = 0; i < visualNucleons; i++) {
      const isProton = i < pVisual;
      const mesh = new THREE.Mesh(isProton ? protonGeo : neutronGeo, isProton ? protonMat : neutronMat);

      const phi = Math.acos(1 - (2 * (i + 0.5)) / visualNucleons);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const r = clusterRadius * Math.cbrt((i + 0.5) / visualNucleons);

      mesh.position.set(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi),
        r * Math.sin(phi) * Math.sin(theta)
      );

      mesh.userData = {
        title: isProton ? 'Proton (p⁺)' : 'Neutron (n⁰)',
        detail: isProton
          ? `Charge +1e · Active Z=${pCount} in ${this.currentElement.sym}`
          : `Charge 0e · Active N=${nCount} (Mass A=${massA})`
      };

      this.nucleusGroup.add(mesh);
      this.hoverables.push(mesh);
    }

    const stab = this.getStabilityInfo();
    const coreHit = new THREE.Mesh(
      new THREE.SphereGeometry(clusterRadius + 0.25, 16, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    coreHit.userData = {
      title: `Nucleus (${this.currentElement.sym}-${massA}) · ${stab.status}`,
      detail: `p⁺=${pCount}, n⁰=${nCount} · ${this.getChargeLabel()}`
    };
    this.nucleusGroup.add(coreHit);
    this.hoverables.push(coreHit);

    const shells = this.computeShellDistribution(this.activeElectrons);
    const shellPalette = [0x00ffcc, 0x38bdf8, 0x818cf8, 0xc084fc, 0xf472b6, 0xfbbf24, 0x34d399];

    shells.forEach((count, sIdx) => {
      const radius = 1.65 + sIdx * 1.18;
      const sColor = shellPalette[sIdx % shellPalette.length];

      const shellHolder = new THREE.Group();
      const tiltX = (sIdx % 2 === 0 ? 1 : -1) * Math.min(0.28, sIdx * 0.06);
      const tiltZ = (sIdx % 3 === 0 ? 1 : -1) * Math.min(0.22, sIdx * 0.045);
      shellHolder.rotation.set(tiltX, 0, tiltZ);

      const ringGeo = new THREE.RingGeometry(radius - 0.022, radius + 0.022, 88);
      const ringMat = new THREE.MeshBasicMaterial({
        color: sColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.45
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;

      const labelText = getShellLabel(sIdx, this.currentElement.subshells, this.lang);
      ring.userData = {
        title: labelText,
        detail: `Shell n=${sIdx + 1} · ${count} electron(s) · Radius ${radius.toFixed(2)}`
      };

      shellHolder.add(ring);
      this.hoverables.push(ring);

      const eGeo = new THREE.SphereGeometry(0.145, 16, 16);
      const eMat = new THREE.MeshStandardMaterial({
        color: sColor,
        emissive: sColor,
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.15
      });

      for (let eIdx = 0; eIdx < count; eIdx++) {
        const flatIndex = this.electronMeshes.length;
        const defaultAngle = (eIdx / Math.max(count, 1)) * Math.PI * 2;
        const angle = savedAngles[flatIndex] !== undefined ? savedAngles[flatIndex] : defaultAngle;
        const eMesh = new THREE.Mesh(eGeo, eMat.clone());
        eMesh.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
        eMesh.userData = {
          title: `Electron (e⁻) · ${labelText}`,
          detail: `Charge -1e · Active electrons: ${this.activeElectrons}`
        };
        shellHolder.add(eMesh);
        this.hoverables.push(eMesh);
        this.electronMeshes.push({
          mesh: eMesh,
          shellIndex: sIdx,
          baseRadius: radius,
          angle,
          speed: (1.45 / (1 + sIdx * 0.42)) * (sIdx % 2 === 0 ? 1 : -0.88)
        });
      }

      this.shellsGroup.add(shellHolder);
      this.shellMeshes.push({ holder: shellHolder, mesh: ring, mat: ringMat, baseColor: sColor, baseRadius: radius, shellIndex: sIdx });
    });

    this.shellsGroup.visible = this.showShells;
    this.nucleusGroup.visible = this.showNucleons;
  }

  firePhoton(mode) {
    if (!this.currentElement) return;
    if (this.electronMeshes.length === 0) {
      this.emitStatus("No bound electrons available for photon absorption");
      return;
    }

    const targetEntry = this.electronMeshes[this.electronMeshes.length - 1];
    const color = mode === 'off' ? 0x94a3b8 : mode === 'uv' ? 0x60a5fa : 0xfacc15;
    const photonGeo = new THREE.OctahedronGeometry(0.18, 0);
    const photonMat = new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(photonGeo, photonMat);
    mesh.position.set(-9.5, 0, 0);
    mesh.userData = {
      title: `Photon (hν) · ${mode === 'resonant' ? 'Resonant ΔE' : mode === 'uv' ? 'UV Excitation' : 'Off-Resonant'}`,
      detail: mode === 'resonant'
        ? 'Matches quantized shell gap → excites a single electron, then emits photon on relaxation'
        : mode === 'uv'
          ? 'High energy pulse → excites valence electron if absorbed'
          : 'Off-resonant energy → passes through without exciting shell'
    };

    const trail = this.createTrail(color);
    this.projectilesGroup.add(mesh);
    if (trail) this.projectilesGroup.add(trail);

    this.projectiles.push({
      kind: 'photon',
      mode,
      targetEntry,
      mesh,
      trail,
      points: [mesh.position.clone()],
      vel: new THREE.Vector3(10.5, 0, 0),
      triggered: false,
      age: 0
    });

    this.hoverables.push(mesh);
    this.triggerEnvironmentFlash(color, 0.45);
    this.emitStatus(`Photon (hν) fired (${mode}) — electronic shell interaction`);
  }

  fireParticle(type, aimMode, scopeCal = null) {
    if (!this.currentElement) return;

    let color = 0xf59e0b;
    let title = "Alpha Particle (α · He²⁺)";
    let detail = "Charge +2e, heavy mass (~4u) · Coulomb deflection scales with nuclear charge Z and impact parameter";
    let yOffset = 0.55;
    let zOffset = 0;

    if (type === 'electron') {
      color = 0x38bdf8;
      title = "Incident Electron (e⁻)";
      detail = "Charge -1e · Deflects or captures depending on impact parameter";
      yOffset = 1.65;
    } else if (type === 'neutron') {
      color = 0xcbd5e1;
      title = "Incident Neutron (n⁰)";
      detail = "Charge 0e · Zero Coulomb barrier; entering nucleus forms isotope (N + 1)";
      yOffset = 0.08;
    }

    const outerR = 1.65 + Math.max(0, this.computeShellDistribution(this.activeElectrons).length - 1) * 1.18;
    if (aimMode === 'direct') {
      yOffset = type === 'neutron' ? 0.02 : 0.16;
    } else if (aimMode === 'shell') {
      yOffset = outerR * 0.92;
    }

    if (scopeCal && typeof scopeCal.y === 'number' && !Number.isNaN(scopeCal.y)) {
      yOffset = scopeCal.y;
    }
    if (scopeCal && typeof scopeCal.z === 'number' && !Number.isNaN(scopeCal.z)) {
      zOffset = scopeCal.z;
    }

    const geo = new THREE.SphereGeometry(type === 'alpha' ? 0.22 : 0.15, 14, 14);
    const mat = new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(-9.8, yOffset, zOffset);
    mesh.userData = { title, detail };

    const trail = this.createTrail(color);
    this.projectilesGroup.add(mesh);
    if (trail) this.projectilesGroup.add(trail);

    const vy = -yOffset * 0.12;
    const vz = -zOffset * 0.12;

    this.projectiles.push({
      kind: type,
      aimMode,
      mesh,
      trail,
      points: [mesh.position.clone()],
      vel: new THREE.Vector3(8.8, vy, vz),
      settled: false,
      age: 0
    });

    this.hoverables.push(mesh);
    this.triggerEnvironmentFlash(color, 0.5);
    this.emitStatus(`Fired ${title} @ Scope (Y=${yOffset.toFixed(2)}, Z=${zOffset.toFixed(2)})`);
  }

  createTrail(colorHex) {
    const geom = new THREE.BufferGeometry();
    const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.75 });
    const line = new THREE.Line(geom, mat);
    line.visible = this.showTrails;
    return line;
  }

  updateHover(clientX, clientY) {
    if (!this.showHover3D) {
      this.hideTooltip();
      return;
    }
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.hoverables, false);
    if (hits.length > 0) {
      const data = hits[0].object.userData;
      if (data && data.title) {
        this.tooltipEl.hidden = false;
        this.tooltipEl.style.left = `${Math.min(clientX + 14, Math.max(10, this.canvas.clientWidth - 290))}px`;
        this.tooltipEl.style.top = `${Math.max(10, Math.min(clientY - 10, this.canvas.clientHeight - 75))}px`;
        this.tooltipEl.innerHTML = `<strong>${data.title}</strong><span>${data.detail}</span>`;
        return;
      }
    }
    this.hideTooltip();
  }

  hideTooltip() {
    if (this.tooltipEl) this.tooltipEl.hidden = true;
  }

  emitStatus(msg) {
    if (this.onStatusChange) this.onStatusChange(msg);
  }

  stepSimulation(dt) {
    this.elapsed += dt;

    if (this.idlePauseTimer > 0) {
      this.idlePauseTimer = Math.max(0, this.idlePauseTimer - dt);
      if (this.idlePauseTimer === 0 && !this.isPaused) {
        this.controls.autoRotate = true;
      }
    }

    if (this.spawnScale < 1) {
      this.spawnScale = Math.min(1, this.spawnScale + dt * 2.6);
      this.atomGroup.scale.setScalar(this.spawnScale);
    }

    const stab = this.getStabilityInfo();
    const idealLightN = this.activeProtons <= 20 ? this.activeProtons : Math.round(this.activeProtons * 1.32);
    const hasSevereNeutronExcess = this.activeProtons <= 30 && !stab.stable && this.activeNeutrons > idealLightN + 1;
    if (hasSevereNeutronExcess) {
      this.decayTimer += dt;
      if (this.decayTimer >= 1.8) {
        this.decayTimer = 0;
        this.activeNeutrons = Math.max(1, this.activeNeutrons - 1);
        const angle = Math.random() * Math.PI * 2;
        this.spawnEjectedParticle(
          'neutron',
          new THREE.Vector3(0, 0.1, 0),
          0x4f86f7,
          new THREE.Vector3(Math.cos(angle) * 7.5, 2.2, Math.sin(angle) * 7.5),
          'Excess Neutron (n⁰)',
          'Single excess neutron released after neutron capture'
        );
        this.spawnPulseRing(new THREE.Vector3(0, 0, 0), 0x4f86f7, 1.85);
        this.triggerEnvironmentFlash(0x4f86f7, 1.0);
        this.rebuildAtom({ preserveAngles: true });
        this.emitStatus(`Excess neutron released → ${this.currentElement.sym}-${this.getActiveMassNumber()}`);
      }
    } else {
      this.decayTimer = 0;
    }

    if (this.autoDecayEnabled) {
      if (stab.stable && !this.toxicMode) {
        this.autoDecayEnabled = false;
        this.autoDecayTimer = 0;
        const autoChk = document.getElementById('toggleAutoDecay');
        if (autoChk) autoChk.checked = false;
        this.emitStatus(
          this.lang === 'mm'
            ? `Stable ဖြစ်သွားသဖြင့် Auto Decay Loop ရပ်သွားပါပြီ (${this.currentElement.sym}-${this.getActiveMassNumber()}) — ပြန်စလိုလျှင် Reset/Restart နှိပ်ပါ။`
            : `Nuclide reached stability (${this.currentElement.sym}-${this.getActiveMassNumber()}) — Auto Decay Loop stopped. Click Reset to restart.`
        );
      } else {
        this.autoDecayTimer += dt;
        if (this.autoDecayTimer >= 2.4) {
          this.autoDecayTimer = 0;
          const selEl = document.getElementById('decayTypeSelect');
          const chosenMode = selEl ? selEl.value : 'auto';
          this.triggerDecay(chosenMode);
        }
      }
    }

    if (this.envFlashIntensity > 0.001) {
      this.envFlashIntensity = Math.max(0, this.envFlashIntensity - dt * 1.45);
    }

    const targetToxic = this.toxicMode ? 1 : 0;
    this.toxicBlend += (targetToxic - this.toxicBlend) * Math.min(1, dt * 3.0);

    this.reactionLight.intensity = 0.8 + this.envFlashIntensity * 3.2 + Math.sin(this.elapsed * 2.2) * 0.15;
    this.ambientLight.intensity = 1.05 + this.envFlashIntensity * 0.35;

    const bgCol = new THREE.Color(this.baseBgHex);
    if (this.toxicBlend > 0.001) {
      bgCol.lerp(this.toxicBgColor, this.toxicBlend * 0.72);
    }
    if (this.envFlashIntensity > 0.001) {
      bgCol.lerp(this.envFlashColor, Math.min(0.22, this.envFlashIntensity * 0.14));
    }

    this.scene.background = bgCol;
    if (this.scene.fog) {
      const fogCol = bgCol.clone();
      if (this.toxicBlend > 0.001) {
        fogCol.lerp(this.toxicFogColor, this.toxicBlend * 0.55);
      }
      this.scene.fog.color.copy(fogCol);
      this.scene.fog.density = 0.018 + this.toxicBlend * 0.008;
    }

    const thermalFactor = this.temperatureK / 300;
    const jitterAmp = Math.min(0.18, (this.temperatureK / 5000) * 0.14);

    if (jitterAmp > 0.001) {
      this.nucleusGroup.position.set(
        (Math.random() - 0.5) * jitterAmp,
        (Math.random() - 0.5) * jitterAmp,
        (Math.random() - 0.5) * jitterAmp
      );
    } else {
      this.nucleusGroup.position.set(0, 0, 0);
    }

    this.nucleusGroup.rotation.y += dt * (0.4 + thermalFactor * 0.3);

    if (this.excitedTimer > 0) {
      this.excitedTimer -= dt;
      if (this.excitedTimer <= 0) {
        if (this.excitedElectron) {
          const fromPos = this.excitedElectron.mesh.position.clone();
          const angle = Math.random() * Math.PI * 2;
          this.spawnEjectedParticle(
            'photon',
            fromPos,
            0x38bdf8,
            new THREE.Vector3(Math.cos(angle) * 8.5, 2.4, Math.sin(angle) * 8.5),
            'Emitted Photon (hν)',
            'Electron relaxed to lower shell → released hν photon (not nuclear γ ray)',
            'hν Photon'
          );
          this.spawnPulseRing(fromPos, 0x38bdf8, 1.55);
          this.spawnSparkBurst(fromPos, 0x38bdf8, 14, 4.5);
          this.triggerEnvironmentFlash(0x38bdf8, 0.9);
          this.excitedElectron = null;
        }
        this.emitStatus("Relaxed to Ground State · Emitted Photon (hν)");
      }
    }

    for (const s of this.shellMeshes) {
      const isExcitedShell = this.excitedElectron && this.excitedElectron.shellIndex === s.shellIndex && this.excitedTimer > 0;
      s.mat.opacity = isExcitedShell
        ? 0.72 + Math.sin(this.elapsed * 15) * 0.22
        : 0.38 + Math.sin(this.elapsed * 2.4 + s.shellIndex) * 0.08;
    }

    const speedScale = 0.25 + thermalFactor * 0.85;
    for (const e of this.electronMeshes) {
      e.angle += e.speed * dt * speedScale;
      const isExc = (e === this.excitedElectron && this.excitedTimer > 0);
      const offset = isExc ? 0.58 : 0;
      const r = e.baseRadius + offset;
      const yJitter = jitterAmp > 0.002 ? (Math.random() - 0.5) * jitterAmp * 1.4 : 0;
      e.mesh.position.set(
        Math.cos(e.angle) * r,
        yJitter,
        Math.sin(e.angle) * r
      );
      e.mesh.scale.setScalar(isExc ? 1.38 : 1.0);
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      const distToOrigin = p.mesh.position.length();

      if (p.kind === 'photon') {
        if (!p.triggered && Math.abs(p.mesh.position.x) < 1.1) {
          p.triggered = true;
          if (p.mode === 'resonant' || p.mode === 'uv') {
            this.excitedElectron = p.targetEntry;
            this.excitedTimer = 2.0;
            const flashHex = p.mode === 'uv' ? 0x60a5fa : 0xfacc15;
            this.spawnPulseRing(p.mesh.position, flashHex, 1.65);
            this.triggerEnvironmentFlash(flashHex, 1.15);
            this.emitStatus(
              `Absorbed ${p.mode === 'uv' ? 'UV' : 'Resonant'} Photon → 1 Electron Excited to Shell n=${p.targetEntry.shellIndex + 2}`
            );
          } else {
            this.emitStatus("Off-resonant photon passed through");
          }
        }
      } else if (p.kind === 'alpha' && !p.settled && distToOrigin < 1.35 && p.aimMode === 'direct' && this.activeProtons >= 80) {
        p.settled = true;
        this.activeProtons += 2;
        this.activeNeutrons += 2;
        this.removeProjectile(i);
        this.triggerFission(new THREE.Vector3(7.5, 2.0, 0), this.getStabilityInfo());
        continue;
      } else if (p.kind === 'alpha' && !p.settled && distToOrigin < 2.3) {
        p.settled = true;
        const impactB = Math.max(0.15, Math.hypot(p.mesh.position.y, p.mesh.position.z));
        const strength = Math.min(2.6, (this.activeProtons / Math.max(1, this.activeProtons + 4)) * (1.2 / impactB));
        const signY = p.mesh.position.y >= 0 ? 1 : -1;
        const speed = p.vel.length();
        const angle = Math.min(Math.PI * 0.85, strength * 0.72) * signY;
        p.vel.set(Math.cos(angle) * speed * 0.85, Math.sin(angle) * speed * 0.85, (Math.random() - 0.5) * 1.6);
        this.spawnPulseRing(p.mesh.position, 0xf59e0b, 1.7);
        this.triggerEnvironmentFlash(0xf59e0b, 1.1);
        this.emitStatus(`Coulomb scattering (θ ≈ ${(Math.abs(angle) * 180 / Math.PI).toFixed(0)}°)`);
      } else if (p.kind === 'electron' && !p.settled && distToOrigin < 3.1) {
        p.settled = true;
        if (p.aimMode === 'shell') {
          this.activeElectrons += 1;
          this.rebuildAtom({ preserveAngles: true });
          this.spawnPulseRing(new THREE.Vector3(0, 0, 0), 0x38bdf8, 2.3);
          this.triggerEnvironmentFlash(0x38bdf8, 1.2);
          this.emitStatus(`Electron captured! Now ${this.getChargeLabel()} (e⁻ = ${this.activeElectrons})`);
          this.removeProjectile(i);
          continue;
        } else {
          const away = p.mesh.position.clone().normalize();
          p.vel.addScaledVector(away, 8.0);
          p.vel.y += (p.mesh.position.y >= 0 ? 1 : -1) * 4.6;
          this.triggerEnvironmentFlash(0x38bdf8, 0.75);
          this.emitStatus("Electron-shell repulsion deflected incident e⁻");
        }
      } else if (p.kind === 'neutron' && !p.settled && distToOrigin < 0.85) {
        p.settled = true;
        this.activeNeutrons += 1;
        const massNow = this.activeProtons + this.activeNeutrons;
        const isFissileTarget = this.activeProtons >= 88 || massNow >= 225;
        if (isFissileTarget) {
          this.removeProjectile(i);
          this.triggerFission(p.vel.clone().normalize().multiplyScalar(7.5), this.getStabilityInfo());
          continue;
        }
        this.rebuildAtom({ preserveAngles: true });
        const nextStab = this.getStabilityInfo();
        this.spawnPulseRing(new THREE.Vector3(0, 0, 0), 0x4f86f7, 2.1);
        this.triggerEnvironmentFlash(0x4f86f7, 1.25);
        this.emitStatus(`Neutron captured → ${this.currentElement.sym}-${this.getActiveMassNumber()} (${nextStab.status})`);
        this.removeProjectile(i);
        continue;
      }

      p.mesh.position.addScaledVector(p.vel, dt);
      p.points.push(p.mesh.position.clone());
      if (p.points.length > 52) p.points.shift();

      if (p.badgeSprite) {
        p.badgeSprite.position.copy(p.mesh.position).add(new THREE.Vector3(0, 0.42, 0));
        p.badgeSprite.material.opacity = Math.max(0, 1 - p.age / 2.2);
      }

      if (p.trail) {
        p.trail.geometry.setFromPoints(p.points);
        p.trail.visible = this.showTrails;
      }

      if (p.rayWave && p.vel.lengthSq() > 0.0001) {
        const dir = p.vel.clone().normalize();
        const perp1 = new THREE.Vector3(-dir.z, 0, dir.x);
        if (perp1.lengthSq() < 0.001) perp1.set(0, 1, 0);
        perp1.normalize();
        const perp2 = new THREE.Vector3().crossVectors(dir, perp1).normalize();

        const posAttr = p.rayWave.geometry.getAttribute('position');
        const segCount = posAttr.count;
        const raySpan = 2.6;
        const amp = 0.24;
        const freq = 9.5;
        for (let s = 0; s < segCount; s++) {
          const frac = s / (segCount - 1);
          const backDist = frac * raySpan;
          const basePt = p.mesh.position.clone().addScaledVector(dir, -backDist);
          const wavePhase = frac * freq - p.age * 22.0;
          const envelope = Math.sin(frac * Math.PI);
          const w1 = Math.sin(wavePhase) * amp * envelope;
          const w2 = Math.cos(wavePhase * 0.7) * amp * 0.35 * envelope;
          const pt = basePt.addScaledVector(perp1, w1).addScaledVector(perp2, w2);
          posAttr.setXYZ(s, pt.x, pt.y, pt.z);
        }
        posAttr.needsUpdate = true;
        p.mesh.rotation.x += dt * 7;
        p.mesh.rotation.y += dt * 9;
        p.rayWave.visible = this.showTrails;
      }

      if (p.mesh.position.length() > 22 || p.age > 5.5) {
        this.removeProjectile(i);
      }
    }

    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.age += dt;
      const t = Math.min(1, fx.age / fx.duration);
      const scale = 1 + t * fx.maxScale;
      fx.mesh.scale.setScalar(scale);
      fx.mesh.material.opacity = (1 - t) * 0.88;
      if (t >= 1) {
        this.effectsGroup.remove(fx.mesh);
        fx.mesh.geometry.dispose();
        fx.mesh.material.dispose();
        this.effects.splice(i, 1);
      }
    }

    for (let i = this.fissionClusters.length - 1; i >= 0; i--) {
      const fc = this.fissionClusters[i];
      fc.age += dt;
      fc.vel.multiplyScalar(Math.max(0.86, 1 - dt * 1.45));
      if (fc.cluster.position.length() > 7.5) {
        fc.vel.multiplyScalar(0.65);
      }
      fc.cluster.position.addScaledVector(fc.vel, dt);
      fc.cluster.rotation.x += fc.rotSpeed.x * dt * 0.45;
      fc.cluster.rotation.y += fc.rotSpeed.y * dt * 0.45;
      fc.cluster.rotation.z += fc.rotSpeed.z * dt * 0.45;

      fc.cluster.scale.setScalar(1.05);
      if (fc.badgeSprite) {
        fc.badgeSprite.position.copy(fc.cluster.position).add(new THREE.Vector3(0, 1.05, 0));
        fc.badgeSprite.material.opacity = 0.96;
      }
      fc.points.push(fc.cluster.position.clone());
      if (fc.points.length > 48) fc.points.shift();
      if (fc.trail) {
        fc.trail.geometry.setFromPoints(fc.points);
        fc.trail.material.opacity = 0.75;
        fc.trail.visible = this.showTrails;
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.age += dt;
      const st = Math.min(1, sp.age / sp.duration);
      sp.vel.y -= 9.8 * dt * 0.45;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      sp.mesh.scale.setScalar(Math.max(0.05, 1 - st));
      sp.mesh.material.opacity = 1 - st;
      if (st >= 1) {
        this.effectsGroup.remove(sp.mesh);
        sp.mesh.material.dispose();
        this.sparks.splice(i, 1);
      }
    }

    if (this.nucleusAura && this.nucleusHalo) {
      const coreScale = 0.75 + Math.cbrt(Math.max(1, this.activeProtons + this.activeNeutrons)) * 0.22;
      const pulse = 1 + Math.sin(this.elapsed * 3.6) * 0.06 + this.envFlashIntensity * 0.14;
      this.nucleusAura.scale.setScalar(coreScale * pulse);
      this.nucleusAura.rotation.y += dt * 0.55;
      this.nucleusAura.rotation.x += dt * 0.25;
      this.nucleusAura.material.color.setHex(this.toxicMode ? 0xa3e635 : 0x00ffcc);
      this.nucleusAura.material.opacity = this.showNucleons ? (0.11 + this.envFlashIntensity * 0.12) : 0;

      this.nucleusHalo.scale.setScalar(coreScale * 1.15 * pulse);
      this.nucleusHalo.material.color.setHex(this.toxicMode ? 0x84cc16 : 0x38bdf8);
      this.nucleusHalo.material.opacity = this.showNucleons ? (0.06 + this.envFlashIntensity * 0.08) : 0;
    }

    if (this.cameraShake > 0.001) {
      const shakeOffset = new THREE.Vector3(
        (Math.random() - 0.5) * this.cameraShake,
        (Math.random() - 0.5) * this.cameraShake,
        (Math.random() - 0.5) * this.cameraShake
      );
      this.camera.position.add(shakeOffset);
      this.cameraShake = Math.max(0, this.cameraShake - dt * 0.95);
    }
  }

  removeProjectile(index) {
    const p = this.projectiles[index];
    this.projectilesGroup.remove(p.mesh);
    if (p.badgeSprite) {
      this.projectilesGroup.remove(p.badgeSprite);
      if (p.badgeSprite.material.map) p.badgeSprite.material.map.dispose();
      p.badgeSprite.material.dispose();
    }
    if (p.trail) {
      p.trail.geometry.dispose();
      this.projectilesGroup.remove(p.trail);
    }
    if (p.rayWave) {
      p.rayWave.geometry.dispose();
      p.rayWave.material.dispose();
      this.projectilesGroup.remove(p.rayWave);
    }
    const hIdx = this.hoverables.indexOf(p.mesh);
    if (hIdx !== -1) this.hoverables.splice(hIdx, 1);
    this.projectiles.splice(index, 1);
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const dt = Math.min(0.05, 1 / 60);
    if (!this.isPaused) {
      this.stepSimulation(dt);
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
