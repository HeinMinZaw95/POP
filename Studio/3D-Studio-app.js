import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const DEFAULT_LAYOUT = { leftWidth: 280, rightWidth: 324, timelineHeight: 152 };

const state = {
  items: [],
  selectedId: null,
  selectedSubMeshUuid: null,
  cameraTargetId: null,
  cameraTrackEnabled: true,
  scaleLockXYZ: true,
  trackShowAllObjects: false,
  editMode: false,
  selectLevel: 'vertex', // 'vertex' | 'face' | 'loop'
  selectedVertices: [],
  selectedFaces: [],
  softSelectRadius: 0,
  modelOpAmount: 0.2,
  showWireOverlay: false,
  sculptBrush: null,
  sculptRadius: 0.65,
  sculptStrength: 0.12,
  sculptSymmetryX: true,
  turntable: false,
  gridVisible: true,
  camPathVisible: true,
  isPlaying: false,
  loopPlayback: true,
  autoKeyframe: false,
  currentFrame: 0,
  totalFrames: 120,
  fps: 24,
  easing: 'easeInOut',
  keyframes: {},
  cameraKeyframes: [],
  copiedKeyframe: null,
  uvRepeat: { x: 1, y: 1 },
  uvOffset: { x: 0, y: 0 },
  undoStack: [],
  redoStack: [],
  maxHistory: 40,
  activeExportTab: 'html',
  customEnvTexture: null,
  modalTransform: null,
  draggingMarker: null,
  isScrubbingTimeline: false,
  activeResizer: null,
  layout: { ...DEFAULT_LAYOUT }
};

let idCounter = 1;
const nextId = (prefix = 'obj') => `${prefix}_${idCounter++}`;

const canvas = document.getElementById('three-canvas');
const viewportContainer = document.getElementById('viewport-container');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(viewportContainer.clientWidth, viewportContainer.clientHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0a0a0a');

const camera = new THREE.PerspectiveCamera(45, Math.max(1, viewportContainer.clientWidth) / Math.max(1, viewportContainer.clientHeight), 0.05, 500);
camera.position.set(4.5, 3.4, 5.5);

const orbitControls = new OrbitControls(camera, renderer.domElement);
orbitControls.enableDamping = true;
orbitControls.dampingFactor = 0.06;
orbitControls.target.set(0, 1.1, 0);
orbitControls.update();

// Virtual pivot used when transforming selected vertices/faces in Edit Mode
const subElementPivot = new THREE.Object3D();
subElementPivot.name = '__SubElementPivot__';
scene.add(subElementPivot);

let editGizmoSession = null;

const transformControls = new TransformControls(camera, renderer.domElement);
transformControls.setMode('translate');
transformControls.addEventListener('dragging-changed', (event) => {
  orbitControls.enabled = !event.value && !state.sculptBrush;
  if (event.value && state.editMode && getActiveSubElementVertexSet().size > 0) {
    beginSubElementGizmoSession();
  } else if (!event.value) {
    if (editGizmoSession) {
      editGizmoSession = null;
      pushHistorySnapshot();
    } else if (state.selectedId) {
      const item = getSelectedItem();
      syncInspectorFromObject(item);
      if (state.autoKeyframe) insertKeyframeAtCurrentFrame(true);
      pushHistorySnapshot();
    }
  }
});
transformControls.addEventListener('objectChange', () => {
  if (editGizmoSession && state.editMode) {
    applySubElementGizmoSession();
    return;
  }
  const item = getSelectedItem();
  if (item) {
    syncTransformInputs(item.object3D);
    updateEditOverlays(item);
    applyCameraNullTracking();
  }
});

if (typeof transformControls.getHelper === 'function') scene.add(transformControls.getHelper());
else if (transformControls.isObject3D) scene.add(transformControls);

const pmremGenerator = new THREE.PMREMGenerator(renderer);
pmremGenerator.compileEquirectangularShader();
const defaultEnvTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = defaultEnvTexture;
scene.environmentIntensity = 1.0;

const ambientLight = new THREE.AmbientLight('#dbeafe', 0.55);
scene.add(ambientLight);

const keyLight = new THREE.DirectionalLight('#fff5e0', 2.4);
keyLight.position.set(5, 8, 5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 35;
const d = 7;
keyLight.shadow.camera.left = -d; keyLight.shadow.camera.right = d;
keyLight.shadow.camera.top = d; keyLight.shadow.camera.bottom = -d;
keyLight.shadow.bias = -0.0005;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight('#EE1C4B', 0.45);
rimLight.position.set(-5, 4, -5);
scene.add(rimLight);

const gridHelper = new THREE.GridHelper(16, 16, '#EE1C4B', '#222226');
scene.add(gridHelper);

// Edit Mode Overlays: All Vertices (muted), Selected Vertices (bright yellow), Selected Faces (accent translucent), Wire Overlay
const allVerticesPoints = new THREE.Points(
  new THREE.BufferGeometry(),
  new THREE.PointsMaterial({ color: '#94a3b8', size: 0.06, sizeAttenuation: true, transparent: true, opacity: 0.72, depthTest: false })
);
allVerticesPoints.visible = false;
allVerticesPoints.renderOrder = 10;
scene.add(allVerticesPoints);

const selectedVerticesPoints = new THREE.Points(
  new THREE.BufferGeometry(),
  new THREE.PointsMaterial({ color: '#fbbf24', size: 0.11, sizeAttenuation: true, transparent: true, opacity: 1.0, depthTest: false })
);
selectedVerticesPoints.visible = false;
selectedVerticesPoints.renderOrder = 12;
scene.add(selectedVerticesPoints);

const selectedFacesMesh = new THREE.Mesh(
  new THREE.BufferGeometry(),
  new THREE.MeshBasicMaterial({ color: '#EE1C4B', transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthTest: false })
);
selectedFacesMesh.visible = false;
selectedFacesMesh.renderOrder = 11;
scene.add(selectedFacesMesh);

const meshWireOverlay = new THREE.LineSegments(
  new THREE.BufferGeometry(),
  new THREE.LineBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.48 })
);
meshWireOverlay.visible = false;
scene.add(meshWireOverlay);

const sculptBrushCursor = new THREE.Mesh(
  new THREE.RingGeometry(0.88, 1.0, 48),
  new THREE.MeshBasicMaterial({ color: '#fbbf24', side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthTest: false })
);
sculptBrushCursor.visible = false;
scene.add(sculptBrushCursor);

const camPathLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#EE1C4B' }));
camPathLine.visible = false;
scene.add(camPathLine);

function showToast(message) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = 'studio-toast';
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translateY(6px)'; setTimeout(() => el.remove(), 220); }, 2200);
}

function getSelectedItem() { return state.items.find((it) => it.id === state.selectedId) || null; }
function getCameraTargetItem() { return state.items.find((it) => it.id === state.cameraTargetId) || null; }

function getAllMeshes(root) {
  const list = [];
  if (!root) return list;
  root.traverse((child) => {
    if (child.isMesh && child.geometry && !child.userData.isNullHelper && child !== sculptBrushCursor && child !== selectedFacesMesh) {
      list.push(child);
    }
  });
  return list;
}

function getTargetMesh(item) {
  if (!item || item.type === 'null') return null;
  const meshes = getAllMeshes(item.object3D);
  if (!meshes.length) return null;
  if (state.selectedSubMeshUuid) {
    const found = meshes.find((m) => m.uuid === state.selectedSubMeshUuid);
    if (found) return found;
  }
  return meshes[0];
}

function enableShadows(obj) {
  obj.traverse((child) => {
    if (child.isMesh && !child.userData.isNullHelper && child !== sculptBrushCursor) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

function disposeObject3D(obj) {
  if (!obj) return;
  obj.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => {
        if (!m) return;
        ['map', 'roughnessMap', 'metalnessMap', 'normalMap', 'emissiveMap', 'bumpMap'].forEach((k) => { if (m[k]?.dispose) m[k].dispose(); });
        m.dispose();
      });
    }
  });
}

function createMaterial(colorHex = '#EE1C4B', metalness = 0.25, roughness = 0.35) {
  return new THREE.MeshPhysicalMaterial({ color: new THREE.Color(colorHex), metalness, roughness, clearcoat: 0.1, clearcoatRoughness: 0.25, transparent: false, opacity: 1 });
}

function ensureEditableGeometry(mesh) {
  if (!mesh || !mesh.geometry) return null;
  if (mesh.geometry.index) {
    const nonIdx = mesh.geometry.toNonIndexed();
    mesh.geometry.dispose();
    mesh.geometry = nonIdx;
    mesh.geometry.computeVertexNormals();
  }
  return mesh.geometry;
}

function buildCoincidentVertexMap(posAttr, eps = 1e-4) {
  const map = new Map();
  const inv = 1 / eps;
  for (let i = 0; i < posAttr.count; i++) {
    const key = `${Math.round(posAttr.getX(i) * inv)}_${Math.round(posAttr.getY(i) * inv)}_${Math.round(posAttr.getZ(i) * inv)}`;
    let bucket = map.get(key);
    if (!bucket) { bucket = []; map.set(key, bucket); }
    bucket.push(i);
  }
  return map;
}

function getCoincidentGroup(posAttr, vertexIdx, eps = 1e-4) {
  const vx = posAttr.getX(vertexIdx), vy = posAttr.getY(vertexIdx), vz = posAttr.getZ(vertexIdx);
  const res = [];
  for (let i = 0; i < posAttr.count; i++) {
    if (Math.abs(posAttr.getX(i) - vx) < eps && Math.abs(posAttr.getY(i) - vy) < eps && Math.abs(posAttr.getZ(i) - vz) < eps) {
      res.push(i);
    }
  }
  return res;
}

function getFaceVertexIndices(geom, faceIndex) {
  if (!geom) return [];
  if (geom.index) {
    const idx = geom.index.array;
    const base = faceIndex * 3;
    if (base + 2 >= idx.length) return [];
    return [idx[base], idx[base + 1], idx[base + 2]];
  }
  const base = faceIndex * 3;
  const pos = geom.getAttribute('position');
  if (!pos || base + 2 >= pos.count) return [];
  return [base, base + 1, base + 2];
}

function getActiveSubElementVertexSet() {
  const item = getSelectedItem();
  const mesh = getTargetMesh(item);
  const set = new Set();
  if (!mesh || !mesh.geometry) return set;
  const pos = mesh.geometry.getAttribute('position');
  if (!pos) return set;

  if (state.selectLevel === 'face') {
    state.selectedFaces.forEach((fIdx) => {
      getFaceVertexIndices(mesh.geometry, fIdx).forEach((vIdx) => {
        getCoincidentGroup(pos, vIdx).forEach((cIdx) => set.add(cIdx));
      });
    });
  } else {
    state.selectedVertices.forEach((vIdx) => {
      if (vIdx >= 0 && vIdx < pos.count) {
        getCoincidentGroup(pos, vIdx).forEach((cIdx) => set.add(cIdx));
      }
    });
  }
  return set;
}

function updateSelectionStatsUI() {
  const badge = document.getElementById('selection-stats-badge');
  if (!badge) return;
  if (state.selectLevel === 'face') badge.textContent = `${state.selectedFaces.length} faces`;
  else badge.textContent = `${state.selectedVertices.length} verts`;
}

function clearSubElementSelection() {
  state.selectedVertices = [];
  state.selectedFaces = [];
  editGizmoSession = null;
  updateSelectionStatsUI();
  syncGizmoAttachment();
  updateEditOverlays(getSelectedItem());
}

function syncGizmoAttachment() {
  const item = getSelectedItem();
  if (!item || !item.object3D.visible || state.sculptBrush) {
    transformControls.detach();
    return;
  }
  if (state.editMode) {
    const mesh = getTargetMesh(item);
    const vSet = getActiveSubElementVertexSet();
    if (mesh && vSet.size > 0) {
      const pos = mesh.geometry.getAttribute('position');
      const center = new THREE.Vector3();
      const tmp = new THREE.Vector3();
      mesh.updateWorldMatrix(true, false);
      vSet.forEach((idx) => {
        tmp.fromBufferAttribute(pos, idx).applyMatrix4(mesh.matrixWorld);
        center.add(tmp);
      });
      center.divideScalar(vSet.size);
      subElementPivot.position.copy(center);
      subElementPivot.rotation.set(0, 0, 0);
      subElementPivot.scale.set(1, 1, 1);
      subElementPivot.updateMatrixWorld(true);
      transformControls.attach(subElementPivot);
    } else {
      transformControls.detach();
    }
  } else {
    transformControls.attach(item.object3D);
  }
}

function beginSubElementGizmoSession() {
  const item = getSelectedItem();
  const mesh = getTargetMesh(item);
  if (!mesh || !mesh.geometry) return;
  const pos = mesh.geometry.getAttribute('position');
  const activeSet = getActiveSubElementVertexSet();
  if (!pos || activeSet.size === 0) return;

  mesh.updateWorldMatrix(true, false);
  const activeWorld = [];
  activeSet.forEach((idx) => {
    activeWorld.push(new THREE.Vector3().fromBufferAttribute(pos, idx).applyMatrix4(mesh.matrixWorld));
  });

  const weights = new Float32Array(pos.count);
  const tmpW = new THREE.Vector3();
  const softRad = state.softSelectRadius;

  for (let i = 0; i < pos.count; i++) {
    if (activeSet.has(i)) {
      weights[i] = 1.0;
    } else if (softRad > 0.001) {
      tmpW.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      let minD = Infinity;
      for (let j = 0; j < activeWorld.length; j++) {
        const d = tmpW.distanceTo(activeWorld[j]);
        if (d < minD) minD = d;
      }
      if (minD < softRad) {
        weights[i] = Math.pow(1 - minD / softRad, 2);
      }
    }
  }

  const startLocalPositions = new Float32Array(pos.array);
  subElementPivot.updateMatrixWorld(true);
  editGizmoSession = {
    mesh,
    weights,
    startLocalPositions,
    startPivotInv: subElementPivot.matrixWorld.clone().invert(),
    meshWorld: mesh.matrixWorld.clone(),
    meshWorldInv: mesh.matrixWorld.clone().invert()
  };
}

function applySubElementGizmoSession() {
  if (!editGizmoSession) return;
  const { mesh, weights, startLocalPositions, startPivotInv, meshWorld, meshWorldInv } = editGizmoSession;
  const pos = mesh.geometry.getAttribute('position');
  subElementPivot.updateMatrixWorld(true);

  const deltaWorld = new THREE.Matrix4().multiplyMatrices(subElementPivot.matrixWorld, startPivotInv);
  const vOrig = new THREE.Vector3();
  const vTransformed = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    const w = weights[i];
    if (w <= 0) continue;
    vOrig.set(startLocalPositions[i * 3], startLocalPositions[i * 3 + 1], startLocalPositions[i * 3 + 2]);
    vTransformed.copy(vOrig).applyMatrix4(meshWorld).applyMatrix4(deltaWorld).applyMatrix4(meshWorldInv);
    vOrig.lerp(vTransformed, w);
    pos.setXYZ(i, vOrig.x, vOrig.y, vOrig.z);
  }
  pos.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  mesh.geometry.computeBoundingSphere();
  mesh.geometry.computeBoundingBox();
  updateEditOverlays(getSelectedItem());
}

// =========================================================================
// 3D MODELING OPERATIONS (Extrude, Inset, Bevel, Mirror X, Merge, Smooth)
// =========================================================================
function setSelectLevel(level) {
  state.selectLevel = level;
  document.querySelectorAll('.select-level-btn').forEach((b) => b.classList.toggle('active', b.dataset.selectLevel === level));
  clearSubElementSelection();
  showToast(`Selection Mode: ${level.toUpperCase()}`);
}

function growSubElementSelection() {
  const item = getSelectedItem();
  const mesh = getTargetMesh(item);
  if (!mesh || !mesh.geometry) return;
  const pos = mesh.geometry.getAttribute('position');
  if (!pos) return;
  const currentSet = getActiveSubElementVertexSet();
  if (currentSet.size === 0) { showToast('အရင်ဆုံး Vertex သို့မဟုတ် Face တစ်ခု ရွေးပါ'); return; }

  const triCount = mesh.geometry.index ? mesh.geometry.index.count / 3 : pos.count / 3;
  if (state.selectLevel === 'face') {
    const nextFaces = new Set(state.selectedFaces);
    for (let f = 0; f < triCount; f++) {
      const fVerts = getFaceVertexIndices(mesh.geometry, f);
      const touches = fVerts.some((vi) => getCoincidentGroup(pos, vi).some((ci) => currentSet.has(ci)));
      if (touches) nextFaces.add(f);
    }
    state.selectedFaces = Array.from(nextFaces);
  } else {
    const nextVerts = new Set(currentSet);
    for (let f = 0; f < triCount; f++) {
      const fVerts = getFaceVertexIndices(mesh.geometry, f);
      const touches = fVerts.some((vi) => getCoincidentGroup(pos, vi).some((ci) => currentSet.has(ci)));
      if (touches) fVerts.forEach((vi) => getCoincidentGroup(pos, vi).forEach((ci) => nextVerts.add(ci)));
    }
    state.selectedVertices = Array.from(nextVerts);
  }
  updateSelectionStatsUI();
  syncGizmoAttachment();
  updateEditOverlays(item);
}

function selectAllSubElements() {
  const item = getSelectedItem();
  const mesh = getTargetMesh(item);
  if (!mesh || !mesh.geometry) return;
  if (!state.editMode) setEditMode(true);
  const pos = mesh.geometry.getAttribute('position');
  const triCount = mesh.geometry.index ? mesh.geometry.index.count / 3 : pos.count / 3;
  if (state.selectLevel === 'face') {
    state.selectedFaces = Array.from({ length: triCount }, (_, i) => i);
  } else {
    state.selectedVertices = Array.from({ length: pos.count }, (_, i) => i);
  }
  updateSelectionStatsUI();
  syncGizmoAttachment();
  updateEditOverlays(item);
}

function extrudeSelectedFaces() {
  const item = getSelectedItem();
  const mesh = getTargetMesh(item);
  if (!mesh || !mesh.geometry) { showToast('Mesh တစ်ခုကို ရွေးပေးပါ'); return; }
  if (!state.editMode) setEditMode(true);

  const geom = ensureEditableGeometry(mesh);
  const pos = geom.getAttribute('position');
  const triCount = Math.floor(pos.count / 3);

  let targetFaces = [...state.selectedFaces];
  if (targetFaces.length === 0 && state.selectedVertices.length > 0) {
    const vSet = getActiveSubElementVertexSet();
    for (let f = 0; f < triCount; f++) {
      if (vSet.has(f * 3) && vSet.has(f * 3 + 1) && vSet.has(f * 3 + 2)) targetFaces.push(f);
    }
  }
  if (targetFaces.length === 0) { showToast('Extrude လုပ်ရန် Face (သို့) Triangle vertex ၃ ခု ရွေးပါ'); return; }

  const selectedSet = new Set(targetFaces);
  const dist = state.modelOpAmount;

  const avgNorm = new THREE.Vector3();
  const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();

  selectedSet.forEach((f) => {
    p0.fromBufferAttribute(pos, f * 3);
    p1.fromBufferAttribute(pos, f * 3 + 1);
    p2.fromBufferAttribute(pos, f * 3 + 2);
    fn.crossVectors(e1.subVectors(p1, p0), e2.subVectors(p2, p0)).normalize();
    avgNorm.add(fn);
  });
  if (avgNorm.lengthSq() < 1e-6) avgNorm.set(0, 1, 0);
  avgNorm.normalize();

  const eps = 1e-4, inv = 1 / eps;
  const vKey = (v) => `${Math.round(v.x * inv)}_${Math.round(v.y * inv)}_${Math.round(v.z * inv)}`;
  const edgeCount = new Map();
  const edgeVerts = new Map();

  selectedSet.forEach((f) => {
    const pts = [
      new THREE.Vector3().fromBufferAttribute(pos, f * 3),
      new THREE.Vector3().fromBufferAttribute(pos, f * 3 + 1),
      new THREE.Vector3().fromBufferAttribute(pos, f * 3 + 2)
    ];
    for (let k = 0; k < 3; k++) {
      const a = pts[k], b = pts[(k + 1) % 3];
      const ka = vKey(a), kb = vKey(b);
      const ek = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      edgeCount.set(ek, (edgeCount.get(ek) || 0) + 1);
      if (!edgeVerts.has(ek)) edgeVerts.set(ek, [a, b]);
    }
  });

  const outPositions = [];
  const newSelectedFaces = [];

  for (let f = 0; f < triCount; f++) {
    p0.fromBufferAttribute(pos, f * 3);
    p1.fromBufferAttribute(pos, f * 3 + 1);
    p2.fromBufferAttribute(pos, f * 3 + 2);
    if (selectedSet.has(f)) {
      const newFaceIdx = Math.floor(outPositions.length / 9);
      newSelectedFaces.push(newFaceIdx);
      const t0 = p0.clone().addScaledVector(avgNorm, dist);
      const t1 = p1.clone().addScaledVector(avgNorm, dist);
      const t2 = p2.clone().addScaledVector(avgNorm, dist);
      outPositions.push(t0.x, t0.y, t0.z, t1.x, t1.y, t1.z, t2.x, t2.y, t2.z);
    } else {
      outPositions.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    }
  }

  edgeCount.forEach((cnt, ek) => {
    if (cnt === 1) {
      const [a, b] = edgeVerts.get(ek);
      const ta = a.clone().addScaledVector(avgNorm, dist);
      const tb = b.clone().addScaledVector(avgNorm, dist);
      outPositions.push(a.x, a.y, a.z, b.x, b.y, b.z, tb.x, tb.y, tb.z);
      outPositions.push(a.x, a.y, a.z, tb.x, tb.y, tb.z, ta.x, ta.y, ta.z);
    }
  });

  const nextGeo = new THREE.BufferGeometry();
  nextGeo.setAttribute('position', new THREE.Float32BufferAttribute(outPositions, 3));
  nextGeo.computeVertexNormals();
  nextGeo.computeBoundingSphere();
  nextGeo.computeBoundingBox();
  mesh.geometry.dispose();
  mesh.geometry = nextGeo;

  state.selectLevel = 'face';
  document.querySelectorAll('.select-level-btn').forEach((b) => b.classList.toggle('active', b.dataset.selectLevel === 'face'));
  state.selectedFaces = newSelectedFaces;
  state.selectedVertices = [];
  updateSelectionStatsUI();
  syncGizmoAttachment();
  updateEditOverlays(item);
  pushHistorySnapshot();
  showToast(`Extruded ${newSelectedFaces.length} faces (${dist.toFixed(2)})`);
}

function insetSelectedFaces() {
  const item = getSelectedItem();
  const mesh = getTargetMesh(item);
  if (!mesh || !mesh.geometry) { showToast('Mesh တစ်ခုကို ရွေးပေးပါ'); return; }
  if (!state.editMode) setEditMode(true);
  if (state.selectedFaces.length === 0) { showToast('Inset လုပ်ရန် Face ရွေးပါ'); return; }

  const geom = ensureEditableGeometry(mesh);
  const pos = geom.getAttribute('position');
  const triCount = Math.floor(pos.count / 3);
  const selectedSet = new Set(state.selectedFaces);
  const insetRatio = Math.max(0.08, Math.min(0.85, Math.abs(state.modelOpAmount) || 0.25));

  const outPositions = [];
  const newSelectedFaces = [];
  const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3();
  const c = new THREE.Vector3();

  for (let f = 0; f < triCount; f++) {
    p0.fromBufferAttribute(pos, f * 3);
    p1.fromBufferAttribute(pos, f * 3 + 1);
    p2.fromBufferAttribute(pos, f * 3 + 2);
    if (!selectedSet.has(f)) {
      outPositions.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    } else {
      c.copy(p0).add(p1).add(p2).divideScalar(3);
      const i0 = p0.clone().lerp(c, insetRatio);
      const i1 = p1.clone().lerp(c, insetRatio);
      const i2 = p2.clone().lerp(c, insetRatio);

      newSelectedFaces.push(Math.floor(outPositions.length / 9));
      outPositions.push(i0.x, i0.y, i0.z, i1.x, i1.y, i1.z, i2.x, i2.y, i2.z);

      outPositions.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, i1.x, i1.y, i1.z);
      outPositions.push(p0.x, p0.y, p0.z, i1.x, i1.y, i1.z, i0.x, i0.y, i0.z);

      outPositions.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, i2.x, i2.y, i2.z);
      outPositions.push(p1.x, p1.y, p1.z, i2.x, i2.y, i2.z, i1.x, i1.y, i1.z);

      outPositions.push(p2.x, p2.y, p2.z, p0.x, p0.y, p0.z, i0.x, i0.y, i0.z);
      outPositions.push(p2.x, p2.y, p2.z, i0.x, i0.y, i0.z, i2.x, i2.y, i2.z);
    }
  }

  const nextGeo = new THREE.BufferGeometry();
  nextGeo.setAttribute('position', new THREE.Float32BufferAttribute(outPositions, 3));
  nextGeo.computeVertexNormals();
  nextGeo.computeBoundingSphere();
  nextGeo.computeBoundingBox();
  mesh.geometry.dispose();
  mesh.geometry = nextGeo;

  state.selectedFaces = newSelectedFaces;
  updateSelectionStatsUI();
  syncGizmoAttachment();
  updateEditOverlays(item);
  pushHistorySnapshot();
  showToast('Inset faces applied');
}

function bevelSelectedElements() {
  const item = getSelectedItem();
  const mesh = getTargetMesh(item);
  if (!mesh || !mesh.geometry) return;
  const geom = ensureEditableGeometry(mesh);
  const pos = geom.getAttribute('position');
  const activeSet = getActiveSubElementVertexSet();
  if (activeSet.size === 0) { showToast('Bevel / Chamfer လုပ်ရန် Vertex/Face ရွေးပါ'); return; }

  geom.computeVertexNormals();
  const norm = geom.getAttribute('normal');
  const center = new THREE.Vector3();
  const v = new THREE.Vector3(), n = new THREE.Vector3();
  activeSet.forEach((idx) => { v.fromBufferAttribute(pos, idx); center.add(v); });
  center.divideScalar(activeSet.size);

  const amt = Math.abs(state.modelOpAmount) || 0.15;
  activeSet.forEach((idx) => {
    v.fromBufferAttribute(pos, idx);
    n.fromBufferAttribute(norm, idx);
    v.lerp(center, Math.min(0.45, amt * 0.6));
    v.addScaledVector(n, -amt * 0.35);
    pos.setXYZ(idx, v.x, v.y, v.z);
  });

  pos.needsUpdate = true;
  geom.computeVertexNormals();
  geom.computeBoundingSphere();
  geom.computeBoundingBox();
  syncGizmoAttachment();
  updateEditOverlays(item);
  pushHistorySnapshot();
  showToast('Bevel / Chamfer applied');
}

function smoothSelectedElements() {
  const item = getSelectedItem();
  const mesh = getTargetMesh(item);
  if (!mesh || !mesh.geometry) return;
  const pos = mesh.geometry.getAttribute('position');
  const activeSet = getActiveSubElementVertexSet();
  if (activeSet.size === 0) { showToast('Smooth လုပ်ရန် Vertex/Face ရွေးပါ'); return; }

  const triCount = mesh.geometry.index ? mesh.geometry.index.count / 3 : pos.count / 3;
  const coordMap = buildCoincidentVertexMap(pos);
  const eps = 1e-4, inv = 1 / eps;
  const keyOf = (i) => `${Math.round(pos.getX(i) * inv)}_${Math.round(pos.getY(i) * inv)}_${Math.round(pos.getZ(i) * inv)}`;

  const neighbors = new Map();
  for (let f = 0; f < triCount; f++) {
    const fv = getFaceVertexIndices(mesh.geometry, f);
    const keys = fv.map(keyOf);
    for (let a = 0; a < 3; a++) {
      if (!neighbors.has(keys[a])) neighbors.set(keys[a], new Set());
      for (let b = 0; b < 3; b++) {
        if (a !== b && keys[a] !== keys[b]) neighbors.get(keys[a]).add(keys[b]);
      }
    }
  }

  const nextCoords = new Map();
  coordMap.forEach((group, k) => {
    if (!group.some((idx) => activeSet.has(idx))) return;
    const nbKeys = neighbors.get(k);
    if (!nbKeys || nbKeys.size === 0) return;
    const avg = new THREE.Vector3();
    nbKeys.forEach((nk) => {
      const repIdx = coordMap.get(nk)[0];
      avg.add(new THREE.Vector3().fromBufferAttribute(pos, repIdx));
    });
    avg.divideScalar(nbKeys.size);
    const cur = new THREE.Vector3().fromBufferAttribute(pos, group[0]);
    cur.lerp(avg, 0.55);
    nextCoords.set(k, cur);
  });

  nextCoords.forEach((pt, k) => {
    coordMap.get(k).forEach((idx) => pos.setXYZ(idx, pt.x, pt.y, pt.z));
  });

  pos.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  mesh.geometry.computeBoundingSphere();
  syncGizmoAttachment();
  updateEditOverlays(item);
  pushHistorySnapshot();
  showToast('Smoothed selection');
}

function mirrorMeshAcrossX() {
  const item = getSelectedItem();
  const mesh = getTargetMesh(item);
  if (!mesh || !mesh.geometry) { showToast('Mesh တစ်ခုကို ရွေးပေးပါ'); return; }
  const geom = ensureEditableGeometry(mesh);
  const pos = geom.getAttribute('position');
  const out = [];
  const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3();

  for (let i = 0; i < pos.count; i += 3) {
    p0.fromBufferAttribute(pos, i);
    p1.fromBufferAttribute(pos, i + 1);
    p2.fromBufferAttribute(pos, i + 2);
    if (p0.x >= -0.001 || p1.x >= -0.001 || p2.x >= -0.001) {
      out.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
      out.push(-p0.x, p0.y, p0.z, -p2.x, p2.y, p2.z, -p1.x, p1.y, p1.z);
    }
  }

  if (out.length === 0) { showToast('Mirror လုပ်ရန် +X ဘက်တွင် mesh ရှိရပါမည်'); return; }
  const nextGeo = new THREE.BufferGeometry();
  nextGeo.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  nextGeo.computeVertexNormals();
  nextGeo.computeBoundingSphere();
  nextGeo.computeBoundingBox();
  mesh.geometry.dispose();
  mesh.geometry = nextGeo;
  clearSubElementSelection();
  updateEditOverlays(item);
  pushHistorySnapshot();
  showToast('Mirrored +X to -X');
}

function mergeSelectedVerticesToCenter() {
  const item = getSelectedItem();
  const mesh = getTargetMesh(item);
  if (!mesh || !mesh.geometry) return;
  const pos = mesh.geometry.getAttribute('position');
  const activeSet = getActiveSubElementVertexSet();
  if (activeSet.size < 2) { showToast('Merge လုပ်ရန် Vertex ၂ ခုနှင့်အထက် ရွေးပါ'); return; }

  const center = new THREE.Vector3();
  const v = new THREE.Vector3();
  activeSet.forEach((idx) => { v.fromBufferAttribute(pos, idx); center.add(v); });
  center.divideScalar(activeSet.size);

  activeSet.forEach((idx) => pos.setXYZ(idx, center.x, center.y, center.z));
  pos.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  mesh.geometry.computeBoundingSphere();
  syncGizmoAttachment();
  updateEditOverlays(item);
  pushHistorySnapshot();
  showToast('Merged selected vertices to center');
}

// =========================================================================
// NULL & CAMERA TRACKING
// =========================================================================
function createNullGroup(name, position = [0, 1.1, 0]) {
  const group = new THREE.Group();
  group.name = name;
  group.position.set(...position);
  const axisLen = 0.45;
  [
    { dir: [1, 0, 0], color: '#ef4444' },
    { dir: [0, 1, 0], color: '#22c55e' },
    { dir: [0, 0, 1], color: '#3b82f6' }
  ].forEach((a) => {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-a.dir[0] * axisLen, -a.dir[1] * axisLen, -a.dir[2] * axisLen),
      new THREE.Vector3(a.dir[0] * axisLen, a.dir[1] * axisLen, a.dir[2] * axisLen)
    ]);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: a.color }));
    line.userData.isNullHelper = true;
    group.add(line);
  });
  const ring = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), new THREE.MeshBasicMaterial({ color: '#38bdf8', wireframe: true }));
  ring.userData.isNullHelper = true;
  group.add(ring);
  return group;
}

function addNullObject(options = {}) {
  const name = options.name || `Cam Null ${idCounter}`;
  const group = createNullGroup(name, options.position || [0, 1.1, 0]);
  if (options.rotation) group.rotation.set(...options.rotation);
  if (options.scale) group.scale.set(...options.scale);
  scene.add(group);
  const entry = { id: nextId('null'), name, type: 'null', object3D: group };
  state.items.push(entry);
  if (!state.cameraTargetId) state.cameraTargetId = entry.id;
  selectItem(entry.id);
  refreshCameraTargetUI();
  applyCameraNullTracking();
  renderSceneHierarchy();
  renderKeyframeTrack();
  if (!options.skipHistory) pushHistorySnapshot();
  showToast(`Added "${name}"`);
  return entry;
}

function applyCameraNullTracking() {
  if (!state.cameraTrackEnabled || !state.cameraTargetId) return;
  const targetItem = getCameraTargetItem();
  if (!targetItem || !targetItem.object3D) return;
  const worldPos = new THREE.Vector3();
  targetItem.object3D.getWorldPosition(worldPos);
  orbitControls.target.copy(worldPos);
  camera.lookAt(worldPos);
  orbitControls.update();
}

function refreshCameraTargetUI() {
  const sel = document.getElementById('cam-target-select');
  const visCb = document.getElementById('cam-null-visible');
  const trackCb = document.getElementById('cam-track-enabled');
  if (trackCb) trackCb.checked = Boolean(state.cameraTrackEnabled);
  if (sel) {
    sel.innerHTML = '<option value="">-- No Target --</option>';
    state.items.forEach((it) => {
      const opt = document.createElement('option');
      opt.value = it.id;
      opt.textContent = `${it.type === 'null' ? '⊕ Null:' : '◆'} ${it.name}`;
      if (it.id === state.cameraTargetId) opt.selected = true;
      sel.appendChild(opt);
    });
  }
  const targetItem = getCameraTargetItem();
  if (visCb) {
    visCb.checked = targetItem ? Boolean(targetItem.object3D.visible) : true;
    visCb.disabled = !targetItem;
  }
}

function applyMaterialPreset(presetName) {
  const item = getSelectedItem();
  const mesh = getTargetMesh(item);
  if (!mesh || !mesh.material) { showToast('Mesh ရှိသော အရာတစ်ခုကို ရွေးပေးပါ'); return; }
  const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  if (presetName === 'gold') { mat.color.set('#d4a024'); mat.metalness = 0.92; mat.roughness = 0.22; mat.clearcoat = 0.2; mat.opacity = 1; mat.transparent = false; }
  else if (presetName === 'chrome') { mat.color.set('#e2e8f0'); mat.metalness = 0.96; mat.roughness = 0.16; mat.clearcoat = 0.3; mat.opacity = 1; mat.transparent = false; }
  else if (presetName === 'glass') { mat.color.set('#e0f2fe'); mat.metalness = 0.05; mat.roughness = 0.06; mat.clearcoat = 1.0; mat.opacity = 0.38; mat.transparent = true; }
  else if (presetName === 'clay') { mat.color.set('#EE1C4B'); mat.metalness = 0.0; mat.roughness = 0.85; mat.clearcoat = 0.0; mat.opacity = 1; mat.transparent = false; }
  mat.needsUpdate = true;
  syncInspectorFromObject(item);
  pushHistorySnapshot();
  showToast(`Applied ${presetName.toUpperCase()} preset`);
}

function applyTextureTransformToTex(tex) {
  if (!tex) return;
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(state.uvRepeat.x, state.uvRepeat.y);
  tex.offset.set(state.uvOffset.x, state.uvOffset.y);
  tex.needsUpdate = true;
}

function updateAllTextureTransformsOnSelected() {
  const mesh = getTargetMesh(getSelectedItem());
  if (!mesh || !mesh.material) return;
  (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((mat) => {
    if (!mat) return;
    ['map', 'roughnessMap', 'normalMap', 'emissiveMap', 'bumpMap'].forEach((slot) => { if (mat[slot]) applyTextureTransformToTex(mat[slot]); });
  });
}

function applyImageTexture(file, slot = 'map') {
  const item = getSelectedItem();
  const mesh = getTargetMesh(item);
  if (!file || !mesh || !mesh.material) { showToast('Mesh တစ်ခုကို ရွေးပေးပါ'); return; }
  const url = URL.createObjectURL(file);
  new THREE.TextureLoader().load(url, (tex) => {
    tex.colorSpace = (slot === 'map' || slot === 'emissiveMap') ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    applyTextureTransformToTex(tex);
    (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((mat) => {
      if (!mat) return;
      if (mat[slot]?.dispose) mat[slot].dispose();
      mat[slot] = tex;
      if (slot === 'map' && mat.color) mat.color.set('#ffffff');
      if (slot === 'roughnessMap') mat.roughness = 1.0;
      mat.needsUpdate = true;
    });
    URL.revokeObjectURL(url);
    syncInspectorFromObject(item);
    pushHistorySnapshot();
    showToast(`Applied ${slot} texture`);
  }, undefined, () => { URL.revokeObjectURL(url); showToast('Texture ဖတ်မရပါ'); });
}

function buildGeometry(type, params = {}) {
  const radius = params.radius ?? 1.0;
  const height = params.height ?? 1.2;
  const segs = Math.max(4, Math.round(params.segments ?? 32));
  switch (type) {
    case 'box': return new THREE.BoxGeometry(radius * 1.6, height, radius * 1.6, Math.max(2, Math.round(segs / 4)), Math.max(2, Math.round(segs / 4)), Math.max(2, Math.round(segs / 4)));
    case 'sphere': return new THREE.SphereGeometry(radius, segs, Math.max(6, Math.round(segs * 0.75)));
    case 'cylinder': return new THREE.CylinderGeometry(radius * 0.85, radius, height, segs, 6);
    case 'cone': return new THREE.ConeGeometry(radius, height, segs, 6);
    case 'torus': return new THREE.TorusGeometry(radius, Math.min(radius * 0.42, height * 0.35 || 0.35), Math.max(10, Math.round(segs / 2)), segs);
    case 'torusknot': return new THREE.TorusKnotGeometry(radius * 0.75, Math.min(radius * 0.25, height * 0.22 || 0.24), segs * 3, Math.max(10, Math.round(segs / 2)));
    case 'lathe': return new THREE.LatheGeometry([new THREE.Vector2(0.01, 0), new THREE.Vector2(radius * 0.55, 0.05), new THREE.Vector2(radius * 0.95, height * 0.45), new THREE.Vector2(radius * 0.72, height * 0.8), new THREE.Vector2(radius * 0.88, height)], segs);
    case 'plane': return new THREE.PlaneGeometry(radius * 2.5, height * 2.5 || radius * 2.5, 16, 16);
    default: return new THREE.BoxGeometry(1.2, 1.2, 1.2, 4, 4, 4);
  }
}

function addPrimitiveObject(shapeType, options = {}) {
  const geom = buildGeometry(shapeType, options);
  const mat = options.material || createMaterial(options.color || '#EE1C4B', 0.25, 0.35);
  const mesh = new THREE.Mesh(geom, mat);
  const labelMap = { box: 'Box', sphere: 'Sphere', cylinder: 'Cylinder', cone: 'Cone', torus: 'Torus', torusknot: 'Torus Knot', lathe: 'Lathe Vase', plane: 'Plane' };
  const name = options.name || `${labelMap[shapeType] || 'Mesh'} ${idCounter}`;
  mesh.name = name; mesh.castShadow = true; mesh.receiveShadow = true;
  if (options.position) mesh.position.set(...options.position);
  else if (shapeType === 'plane') { mesh.rotation.x = -Math.PI / 2; mesh.position.set(0, 0.01, 0); }
  else mesh.position.set(0, Math.max(0.5, (options.height ?? 1.2) * 0.5), 0);
  if (options.rotation) mesh.rotation.set(...options.rotation);
  if (options.scale) mesh.scale.set(...options.scale);
  scene.add(mesh);
  const entry = { id: nextId('mesh'), name, type: 'mesh', shapeType, object3D: mesh, originalGeometry: geom.clone() };
  state.items.push(entry);
  selectItem(entry.id);
  refreshCameraTargetUI();
  renderSceneHierarchy();
  renderKeyframeTrack();
  if (!options.skipHistory) pushHistorySnapshot();
  return entry;
}

function addLightObject(lightType, options = {}) {
  let light;
  const color = options.color || '#fff3d1';
  const intensity = options.intensity ?? 2.2;
  const name = options.name || `${lightType[0].toUpperCase() + lightType.slice(1)} Light ${idCounter}`;
  if (lightType === 'point') { light = new THREE.PointLight(color, intensity, 25, 1.5); light.position.set(...(options.position || [0, 3.2, 0])); }
  else if (lightType === 'spot') { light = new THREE.SpotLight(color, intensity * 6, 30, Math.PI / 5, 0.45, 1.2); light.position.set(...(options.position || [3, 5, 3])); light.castShadow = true; }
  else { light = new THREE.DirectionalLight(color, intensity); light.position.set(...(options.position || [-4, 6, 4])); light.castShadow = true; light.shadow.mapSize.set(1024, 1024); }
  light.name = name;
  const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), new THREE.MeshBasicMaterial({ color: '#EE1C4B', wireframe: true }));
  marker.name = `${name}_Helper`;
  marker.userData.isNullHelper = true;
  light.add(marker);
  scene.add(light);
  const entry = { id: nextId('light'), name, type: 'light', lightType, object3D: light };
  state.items.push(entry);
  selectItem(entry.id);
  refreshCameraTargetUI();
  renderSceneHierarchy();
  renderKeyframeTrack();
  if (!options.skipHistory) pushHistorySnapshot();
  return entry;
}

function setSculptBrush(brushMode) {
  if (brushMode && !getTargetMesh(getSelectedItem())) {
    showToast('Sculpt လုပ်ရန် Mesh တစ်ခုကို အရင်ရွေးပေးပါ');
    return;
  }
  state.sculptBrush = brushMode || null;
  document.querySelectorAll('.sculpt-brush-btn').forEach((b) => b.classList.toggle('active', b.dataset.sculptBrush === state.sculptBrush));
  const badge = document.getElementById('sculpt-brush-badge');
  if (badge) {
    badge.style.display = state.sculptBrush ? 'inline-block' : 'none';
    badge.textContent = state.sculptBrush ? `Sculpt: ${state.sculptBrush.toUpperCase()}` : '';
  }
  if (state.sculptBrush) {
    if (!state.editMode) setEditMode(true);
    orbitControls.enabled = false;
    transformControls.detach();
    showToast(`Sculpt Brush "${state.sculptBrush}" ON — Viewport ပေါ်မှာ ဆွဲပုံသွင်းပါ`);
  } else {
    sculptBrushCursor.visible = false;
    orbitControls.enabled = true;
    syncGizmoAttachment();
  }
}

function selectItem(id, subMeshUuid = null) {
  state.selectedId = id;
  state.selectedVertices = [];
  state.selectedFaces = [];
  editGizmoSession = null;
  updateSelectionStatsUI();

  const item = getSelectedItem();
  const meshes = item ? getAllMeshes(item.object3D) : [];
  state.selectedSubMeshUuid = subMeshUuid || (meshes[0] ? meshes[0].uuid : null);
  if (state.sculptBrush && !getTargetMesh(item)) setSculptBrush(null);

  syncGizmoAttachment();
  updateEditOverlays(item);
  renderSceneHierarchy();
  syncInspectorFromObject(item);
  renderKeyframeTrack();
  updateActionButtonsState();
}

function deleteSelectedItem() {
  const item = getSelectedItem();
  if (!item) return;
  if (state.sculptBrush) setSculptBrush(null);
  if (state.editMode) setEditMode(false);
  state.modalTransform = null;
  transformControls.detach();
  scene.remove(item.object3D);
  disposeObject3D(item.object3D);
  if (item.originalGeometry) item.originalGeometry.dispose();
  delete state.keyframes[item.id];
  state.items = state.items.filter((it) => it.id !== item.id);
  if (state.cameraTargetId === item.id) {
    const fallbackNull = state.items.find((it) => it.type === 'null');
    state.cameraTargetId = fallbackNull ? fallbackNull.id : null;
  }
  const next = state.items[state.items.length - 1] || null;
  selectItem(next ? next.id : null);
  refreshCameraTargetUI();
  renderKeyframeTrack();
  pushHistorySnapshot();
  showToast(`Deleted "${item.name}"`);
}

function duplicateSelectedItem() {
  const item = getSelectedItem();
  if (!item) return;
  const copyName = `${item.name} Copy`;
  if (item.type === 'null') {
    const pos = item.object3D.position.toArray();
    pos[0] += 0.8;
    addNullObject({ name: copyName, position: pos, rotation: item.object3D.rotation.toArray(), scale: item.object3D.scale.toArray() });
    return;
  }
  const cloneObj = item.object3D.clone(true);
  cloneObj.traverse((child) => {
    if (child.isMesh) {
      child.geometry = child.geometry.clone();
      child.material = Array.isArray(child.material) ? child.material.map((m) => m.clone()) : child.material?.clone();
    }
  });
  cloneObj.position.x += 0.8;
  cloneObj.name = copyName;
  scene.add(cloneObj);
  const firstMesh = getAllMeshes(cloneObj)[0];
  const newEntry = { id: nextId(item.type), name: copyName, type: item.type, lightType: item.lightType, shapeType: item.shapeType, object3D: cloneObj, originalGeometry: firstMesh ? firstMesh.geometry.clone() : undefined };
  state.items.push(newEntry);
  selectItem(newEntry.id);
  refreshCameraTargetUI();
  pushHistorySnapshot();
  showToast(`Duplicated "${item.name}"`);
}

function focusSelectedItem() {
  const item = getSelectedItem();
  if (!item) return;
  const box = new THREE.Box3().setFromObject(item.object3D);
  const center = new THREE.Vector3(), size = new THREE.Vector3();
  if (!box.isEmpty()) { box.getCenter(center); box.getSize(size); } else { item.object3D.getWorldPosition(center); size.set(1.5, 1.5, 1.5); }
  const dist = Math.max(size.x, size.y, size.z, 1) * 2.1;
  const dir = camera.position.clone().sub(orbitControls.target).normalize();
  if (dir.lengthSq() < 0.001) dir.set(0.6, 0.45, 0.7).normalize();
  orbitControls.target.copy(center);
  camera.position.copy(center).addScaledVector(dir, dist);
  orbitControls.update();
}

function setEditMode(enabled) {
  const item = getSelectedItem();
  const mesh = getTargetMesh(item);
  if (enabled && !mesh) { showToast('Mesh တစ်ခုကို အရင်ရွေးပေးပါ'); return; }
  state.editMode = Boolean(enabled);
  if (!state.editMode) {
    if (state.sculptBrush) setSculptBrush(null);
    state.selectedVertices = [];
    state.selectedFaces = [];
    editGizmoSession = null;
    updateSelectionStatsUI();
  }
  document.getElementById('btn-mode-object')?.classList.toggle('active', !state.editMode);
  document.getElementById('btn-mode-edit')?.classList.toggle('active', state.editMode);
  const statusEl = document.getElementById('edit-mode-status');
  if (statusEl) statusEl.textContent = state.editMode ? `Edit Mode (${state.selectLevel})` : 'Object Mode';
  syncGizmoAttachment();
  updateEditOverlays(item);
}

function updateEditOverlays(item) {
  const mesh = getTargetMesh(item);

  if (mesh && mesh.geometry && (state.showWireOverlay || state.editMode)) {
    mesh.updateWorldMatrix(true, false);
    meshWireOverlay.geometry.dispose();
    meshWireOverlay.geometry = new THREE.WireframeGeometry(mesh.geometry);
    meshWireOverlay.matrixAutoUpdate = false;
    meshWireOverlay.matrix.copy(mesh.matrixWorld);
    meshWireOverlay.visible = true;
  } else {
    meshWireOverlay.visible = false;
  }

  if (!state.editMode || !mesh || !mesh.geometry) {
    allVerticesPoints.visible = false;
    selectedVerticesPoints.visible = false;
    selectedFacesMesh.visible = false;
    return;
  }

  const posAttr = mesh.geometry.getAttribute('position');
  if (!posAttr) {
    allVerticesPoints.visible = false;
    selectedVerticesPoints.visible = false;
    selectedFacesMesh.visible = false;
    return;
  }

  mesh.updateWorldMatrix(true, false);
  const statusEl = document.getElementById('edit-mode-status');
  if (statusEl) statusEl.textContent = `Edit (${state.selectLevel.toUpperCase()})`;

  if (state.selectLevel !== 'face') {
    const count = Math.min(posAttr.count, 30000);
    const positions = new Float32Array(count * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      v.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld);
      positions[i * 3] = v.x; positions[i * 3 + 1] = v.y; positions[i * 3 + 2] = v.z;
    }
    allVerticesPoints.geometry.dispose();
    allVerticesPoints.geometry = new THREE.BufferGeometry();
    allVerticesPoints.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    allVerticesPoints.visible = true;
  } else {
    allVerticesPoints.visible = false;
  }

  const activeVSet = getActiveSubElementVertexSet();
  if (activeVSet.size > 0 && state.selectLevel !== 'face') {
    const selArr = new Float32Array(activeVSet.size * 3);
    const v = new THREE.Vector3();
    let ptr = 0;
    activeVSet.forEach((idx) => {
      if (idx < posAttr.count) {
        v.fromBufferAttribute(posAttr, idx).applyMatrix4(mesh.matrixWorld);
        selArr[ptr++] = v.x; selArr[ptr++] = v.y; selArr[ptr++] = v.z;
      }
    });
    selectedVerticesPoints.geometry.dispose();
    selectedVerticesPoints.geometry = new THREE.BufferGeometry();
    selectedVerticesPoints.geometry.setAttribute('position', new THREE.BufferAttribute(selArr.subarray(0, ptr), 3));
    selectedVerticesPoints.visible = true;
  } else {
    selectedVerticesPoints.visible = false;
  }

  if (state.selectLevel === 'face' && state.selectedFaces.length > 0) {
    const triArr = new Float32Array(state.selectedFaces.length * 9);
    const v = new THREE.Vector3();
    let ptr = 0;
    state.selectedFaces.forEach((fIdx) => {
      const fVerts = getFaceVertexIndices(mesh.geometry, fIdx);
      fVerts.forEach((vi) => {
        v.fromBufferAttribute(posAttr, vi).applyMatrix4(mesh.matrixWorld);
        triArr[ptr++] = v.x; triArr[ptr++] = v.y; triArr[ptr++] = v.z;
      });
    });
    selectedFacesMesh.geometry.dispose();
    selectedFacesMesh.geometry = new THREE.BufferGeometry();
    selectedFacesMesh.geometry.setAttribute('position', new THREE.BufferAttribute(triArr.subarray(0, ptr), 3));
    selectedFacesMesh.visible = true;
  } else {
    selectedFacesMesh.visible = false;
  }
}

let activeSculptStroke = null;
const sculptRaycaster = new THREE.Raycaster();
const sculptNdc = new THREE.Vector2();

function raycastSelectedMesh(clientX, clientY) {
  const item = getSelectedItem();
  const mesh = getTargetMesh(item);
  if (!mesh || !mesh.geometry) return null;
  const rect = renderer.domElement.getBoundingClientRect();
  sculptNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
  sculptNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
  sculptRaycaster.setFromCamera(sculptNdc, camera);
  const hits = sculptRaycaster.intersectObject(mesh, false);
  return hits.length > 0 ? { hit: hits[0], mesh, item } : null;
}

function updateSculptBrushCursor(clientX, clientY) {
  if (!state.sculptBrush) { sculptBrushCursor.visible = false; return; }
  const res = raycastSelectedMesh(clientX, clientY);
  if (!res) { sculptBrushCursor.visible = false; return; }
  sculptBrushCursor.visible = true;
  sculptBrushCursor.position.copy(res.hit.point);
  const worldNormal = res.hit.face ? res.hit.face.normal.clone().transformDirection(res.mesh.matrixWorld).normalize() : new THREE.Vector3(0, 1, 0);
  sculptBrushCursor.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), worldNormal);
  sculptBrushCursor.position.addScaledVector(worldNormal, 0.01);
  sculptBrushCursor.scale.setScalar(state.sculptRadius);
}

function applyBrushStrokeAtPoint(mesh, localPoint, localNormal, deltaLocal) {
  const geom = mesh.geometry;
  const pos = geom.getAttribute('position');
  if (!pos) return;
  if (!geom.getAttribute('normal')) geom.computeVertexNormals();
  const norm = geom.getAttribute('normal');

  const invScale = new THREE.Vector3(
    1 / Math.max(0.001, mesh.scale.x),
    1 / Math.max(0.001, mesh.scale.y),
    1 / Math.max(0.001, mesh.scale.z)
  );
  const localRadius = state.sculptRadius * Math.max(invScale.x, invScale.y, invScale.z);
  const strength = state.sculptStrength * 0.25;
  const mirrorX = Boolean(state.sculptSymmetryX);
  const mirrorPoint = new THREE.Vector3(-localPoint.x, localPoint.y, localPoint.z);
  const mirrorNormal = new THREE.Vector3(-localNormal.x, localNormal.y, localNormal.z);

  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  const applyToCenter = (centerPt, centerNorm, isMirrored) => {
    const moveVec = deltaLocal ? new THREE.Vector3(isMirrored ? -deltaLocal.x : deltaLocal.x, deltaLocal.y, deltaLocal.z) : null;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const dist = v.distanceTo(centerPt);
      if (dist >= localRadius) continue;
      const falloff = Math.pow(1 - dist / localRadius, 2);
      const w = falloff * strength;
      n.fromBufferAttribute(norm, i);

      if (state.sculptBrush === 'draw') {
        v.addScaledVector(centerNorm.lengthSq() > 0.001 ? centerNorm : n, w);
      } else if (state.sculptBrush === 'pinch') {
        v.subScaledVector(centerNorm.lengthSq() > 0.001 ? centerNorm : n, w);
        v.lerp(centerPt, falloff * 0.22);
      } else if (state.sculptBrush === 'flatten') {
        const planeDist = v.clone().sub(centerPt).dot(centerNorm);
        v.addScaledVector(centerNorm, -planeDist * falloff * 0.45);
      } else if (state.sculptBrush === 'grab' && moveVec) {
        v.addScaledVector(moveVec, falloff * 1.15);
      } else if (state.sculptBrush === 'smooth') {
        v.lerp(centerPt, falloff * 0.14);
      }
      pos.setXYZ(i, v.x, v.y, v.z);
    }
  };

  applyToCenter(localPoint, localNormal, false);
  if (mirrorX && Math.abs(localPoint.x) > 0.002) {
    applyToCenter(mirrorPoint, mirrorNormal, true);
  }

  pos.needsUpdate = true;
  geom.computeVertexNormals();
  geom.computeBoundingSphere();
  geom.computeBoundingBox();
  updateEditOverlays(getSelectedItem());
}

function applySculptOperation(operation) {
  const item = getSelectedItem();
  const mesh = getTargetMesh(item);
  if (!mesh || !mesh.geometry) { showToast('Mesh တစ်ခုကို အရင်ရွေးပေးပါ'); return; }
  const geom = mesh.geometry;
  const pos = geom.getAttribute('position');
  if (!pos) return;
  geom.computeVertexNormals();
  const norm = geom.getAttribute('normal');
  const s = state.sculptStrength;
  const v = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i); n.fromBufferAttribute(norm, i);
    if (operation === 'inflate') v.addScaledVector(n, s);
    else if (operation === 'pinch') v.addScaledVector(n, -s);
    else if (operation === 'noise') { const wave = Math.sin(v.x * 5.2 + i * 0.15) * Math.cos(v.y * 5.2) * Math.sin(v.z * 5.2); v.addScaledVector(n, wave * s); }
    else if (operation === 'twist') { const angle = v.y * s * 1.8; const c = Math.cos(angle), sn = Math.sin(angle); const nx = v.x * c - v.z * sn; const nz = v.x * sn + v.z * c; v.x = nx; v.z = nz; }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true; geom.computeVertexNormals(); geom.computeBoundingSphere(); geom.computeBoundingBox();
  updateEditOverlays(item); pushHistorySnapshot();
  showToast(`Applied ${operation}`);
}

function subdivideSelectedMesh() {
  const item = getSelectedItem();
  const mesh = getTargetMesh(item);
  if (!mesh || !mesh.geometry) { showToast('Mesh တစ်ခုကို အရင်ရွေးပေးပါ'); return; }
  const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  const pos = src.getAttribute('position');
  if (!pos || pos.count > 120000) { showToast('Mesh vertex များလွန်းနေပါသည်'); return; }

  const newPositions = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const ab = new THREE.Vector3(), bc = new THREE.Vector3(), ca = new THREE.Vector3();

  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    ab.addVectors(a, b).multiplyScalar(0.5);
    bc.addVectors(b, c).multiplyScalar(0.5);
    ca.addVectors(c, a).multiplyScalar(0.5);

    const tris = [
      [a, ab, ca],
      [ab, b, bc],
      [ca, bc, c],
      [ab, bc, ca]
    ];
    tris.forEach(([p1, p2, p3]) => {
      newPositions.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z);
    });
  }

  const nextGeo = new THREE.BufferGeometry();
  nextGeo.setAttribute('position', new THREE.Float32BufferAttribute(newPositions, 3));
  nextGeo.computeVertexNormals();
  nextGeo.computeBoundingSphere();
  nextGeo.computeBoundingBox();
  mesh.geometry.dispose();
  mesh.geometry = nextGeo;
  clearSubElementSelection();
  updateEditOverlays(item);
  pushHistorySnapshot();
  showToast(`Subdivided (${nextGeo.getAttribute('position').count} verts)`);
}

function extrudePushSelectedMesh() {
  const item = getSelectedItem();
  const mesh = getTargetMesh(item);
  if (!mesh || !mesh.geometry) { showToast('Mesh တစ်ခုကို အရင်ရွေးပေးပါ'); return; }
  const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  const pos = src.getAttribute('position');
  if (!pos || pos.count > 90000) { showToast('Mesh vertex များလွန်းနေပါသည်'); return; }

  const pushDist = Math.max(0.05, state.sculptStrength * 1.4);
  const newPositions = [];
  const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();

  for (let i = 0; i < pos.count; i += 3) {
    p0.fromBufferAttribute(pos, i);
    p1.fromBufferAttribute(pos, i + 1);
    p2.fromBufferAttribute(pos, i + 2);
    e1.subVectors(p1, p0);
    e2.subVectors(p2, p0);
    fn.crossVectors(e1, e2).normalize();

    const t0 = p0.clone().addScaledVector(fn, pushDist);
    const t1 = p1.clone().addScaledVector(fn, pushDist);
    const t2 = p2.clone().addScaledVector(fn, pushDist);

    newPositions.push(t0.x, t0.y, t0.z, t1.x, t1.y, t1.z, t2.x, t2.y, t2.z);
    newPositions.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, t1.x, t1.y, t1.z);
    newPositions.push(p0.x, p0.y, p0.z, t1.x, t1.y, t1.z, t0.x, t0.y, t0.z);

    newPositions.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, t2.x, t2.y, t2.z);
    newPositions.push(p1.x, p1.y, p1.z, t2.x, t2.y, t2.z, t1.x, t1.y, t1.z);

    newPositions.push(p2.x, p2.y, p2.z, p0.x, p0.y, p0.z, t0.x, t0.y, t0.z);
    newPositions.push(p2.x, p2.y, p2.z, t0.x, t0.y, t0.z, t2.x, t2.y, t2.z);
  }

  const nextGeo = new THREE.BufferGeometry();
  nextGeo.setAttribute('position', new THREE.Float32BufferAttribute(newPositions, 3));
  nextGeo.computeVertexNormals();
  nextGeo.computeBoundingSphere();
  nextGeo.computeBoundingBox();
  mesh.geometry.dispose();
  mesh.geometry = nextGeo;
  clearSubElementSelection();
  updateEditOverlays(item);
  pushHistorySnapshot();
  showToast('Shell extruded / pushed faces');
}

function flipSelectedNormals() {
  const item = getSelectedItem(); const mesh = getTargetMesh(item);
  if (!mesh || !mesh.geometry) return;
  const geom = mesh.geometry;
  if (geom.index) {
    const arr = geom.index.array;
    for (let i = 0; i < arr.length; i += 3) { const tmp = arr[i + 1]; arr[i + 1] = arr[i + 2]; arr[i + 2] = tmp; }
    geom.index.needsUpdate = true;
  } else {
    const pos = geom.getAttribute('position');
    for (let i = 0; i < pos.count; i += 3) { const x1 = pos.getX(i + 1), y1 = pos.getY(i + 1), z1 = pos.getZ(i + 1); pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2)); pos.setXYZ(i + 2, x1, y1, z1); }
    pos.needsUpdate = true;
  }
  geom.computeVertexNormals(); updateEditOverlays(item); pushHistorySnapshot();
}

function resetSelectedGeometry() {
  const item = getSelectedItem(); const mesh = getTargetMesh(item);
  if (!mesh || !item.originalGeometry) return;
  mesh.geometry.dispose(); mesh.geometry = item.originalGeometry.clone(); mesh.geometry.computeVertexNormals();
  clearSubElementSelection();
  updateEditOverlays(item); pushHistorySnapshot();
  showToast('Reset mesh geometry');
}

const gltfLoader = new GLTFLoader(), objLoader = new OBJLoader(), fbxLoader = new FBXLoader();
const rgbeLoader = new RGBELoader(), exrLoader = new EXRLoader(), gltfExporter = new GLTFExporter();

function normalizeImportedModel(root, fileName, clips = []) {
  enableShadows(root);
  const box = new THREE.Box3().setFromObject(root);
  if (!box.isEmpty()) {
    const size = new THREE.Vector3(), center = new THREE.Vector3();
    box.getSize(size); box.getCenter(center);
    root.scale.multiplyScalar(2.2 / Math.max(size.x, size.y, size.z, 0.001));
    root.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(root), scaledCenter = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);
    root.position.x -= scaledCenter.x; root.position.z -= scaledCenter.z; root.position.y -= scaledBox.min.y;
  }
  const cleanName = (fileName || 'Model').replace(/\.[^/.]+$/, '');
  root.name = cleanName; scene.add(root);
  const firstMesh = getAllMeshes(root)[0];
  const entry = { id: nextId('model'), name: cleanName, type: 'model', object3D: root, originalGeometry: firstMesh ? firstMesh.geometry.clone() : undefined };
  if (clips?.length > 0) { entry.mixer = new THREE.AnimationMixer(root); entry.animations = clips; entry.activeAction = entry.mixer.clipAction(clips[0]); entry.activeAction.play(); }
  state.items.push(entry); selectItem(entry.id); refreshCameraTargetUI(); renderSceneHierarchy(); focusSelectedItem(); pushHistorySnapshot();
  showToast(`Imported "${cleanName}"`);
}

function handleModelFile(file) {
  if (!file) return;
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const url = URL.createObjectURL(file);
  const done = () => URL.revokeObjectURL(url);
  const err = () => { done(); showToast(`Failed to load ${file.name}`); };
  if (ext === 'glb' || ext === 'gltf') gltfLoader.load(url, (g) => { normalizeImportedModel(g.scene, file.name, g.animations || []); done(); }, undefined, err);
  else if (ext === 'obj') objLoader.load(url, (o) => { o.traverse((c) => { if (c.isMesh && !c.material) c.material = createMaterial('#EE1C4B', 0.2, 0.45); }); normalizeImportedModel(o, file.name); done(); }, undefined, err);
  else if (ext === 'fbx') fbxLoader.load(url, (f) => { normalizeImportedModel(f, file.name, f.animations || []); done(); }, undefined, err);
  else { done(); showToast(`Unsupported format: .${ext}`); }
}

function exportSceneToGLB() {
  const exportGroup = new THREE.Group();
  state.items.forEach((it) => { if (it.type !== 'light' && it.type !== 'null' && it.object3D.visible) exportGroup.add(it.object3D.clone(true)); });
  if (!exportGroup.children.length) { showToast('Export လုပ်ရန် Mesh တစ်ခု ရှိရပါမည်'); return; }
  gltfExporter.parse(exportGroup, (result) => {
    if (result instanceof ArrayBuffer) { downloadFile('studio3d-scene.glb', result, 'model/gltf-binary'); showToast('Exported studio3d-scene.glb'); }
  }, () => showToast('GLB Export failed'), { binary: true });
}

function handleHdriFile(file) {
  if (!file) return;
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const url = URL.createObjectURL(file);
  (ext === 'exr' ? exrLoader : rgbeLoader).load(url, (tex) => {
    tex.mapping = THREE.EquirectangularReflectionMapping;
    if (state.customEnvTexture && state.customEnvTexture !== defaultEnvTexture) state.customEnvTexture.dispose();
    state.customEnvTexture = tex; scene.environment = tex;
    if (document.getElementById('world-hdri-bg')?.checked) scene.background = tex;
    URL.revokeObjectURL(url); pushHistorySnapshot(); showToast(`Applied HDRI "${file.name}"`);
  }, undefined, () => { URL.revokeObjectURL(url); showToast('HDRI ဖတ်မရပါ'); });
}

function renderSceneHierarchy() {
  const listEl = document.getElementById('scene-list');
  const countEl = document.getElementById('scene-count');
  if (!listEl) return;
  if (countEl) countEl.textContent = String(state.items.length);
  listEl.innerHTML = '';
  if (!state.items.length) { listEl.innerHTML = '<div style="text-align:center;color:var(--text-deep-muted);font-size:0.74rem;padding:10px;">ပုံ သို့မဟုတ် Null ထည့်ပါ။</div>'; return; }

  state.items.forEach((item) => {
    const row = document.createElement('div');
    row.className = `scene-row ${item.id === state.selectedId ? 'selected' : ''}`;
    const icon = item.type === 'null' ? '⊕' : item.type === 'light' ? '✦' : item.type === 'model' ? '📦' : '◆';
    const trackBadge = item.id === state.cameraTargetId && state.cameraTrackEnabled ? ' [Cam]' : '';
    const left = document.createElement('span');
    left.textContent = `${icon} ${item.name}${trackBadge}`;
    left.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
    left.addEventListener('click', () => selectItem(item.id));

    const visBtn = document.createElement('button');
    visBtn.textContent = item.object3D.visible ? '👁' : '🚫';
    visBtn.style.cssText = 'background:none;border:none;cursor:pointer;font-size:0.76rem;';
    visBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      item.object3D.visible = !item.object3D.visible;
      if (state.selectedId === item.id) syncGizmoAttachment();
      refreshCameraTargetUI(); renderSceneHierarchy(); syncInspectorFromObject(item);
    });
    row.appendChild(left); row.appendChild(visBtn); listEl.appendChild(row);
  });
}

function syncTransformInputs(obj) {
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setVal('pos-x', obj.position.x.toFixed(2)); setVal('pos-y', obj.position.y.toFixed(2)); setVal('pos-z', obj.position.z.toFixed(2));
  setVal('rot-x', THREE.MathUtils.radToDeg(obj.rotation.x).toFixed(1)); setVal('rot-y', THREE.MathUtils.radToDeg(obj.rotation.y).toFixed(1)); setVal('rot-z', THREE.MathUtils.radToDeg(obj.rotation.z).toFixed(1));
  setVal('scale-x', obj.scale.x.toFixed(2)); setVal('scale-y', obj.scale.y.toFixed(2)); setVal('scale-z', obj.scale.z.toFixed(2));
  const avgScale = (obj.scale.x + obj.scale.y + obj.scale.z) / 3;
  setVal('scale-uniform', avgScale.toFixed(2));
  setText('val-scale-uniform', avgScale.toFixed(2));
}

function syncInspectorFromObject(item) {
  const selLabel = document.getElementById('selected-label'), subBadge = document.getElementById('submesh-badge');
  const noSel = document.getElementById('no-selection-card'), propsCard = document.getElementById('object-props-card');
  const lightSec = document.getElementById('light-props-section'), noMat = document.getElementById('no-material-card'), matCard = document.getElementById('material-props-card');
  const subWrap = document.getElementById('submesh-selector-wrap'), subSelect = document.getElementById('submesh-select');

  if (!item) {
    if (selLabel) selLabel.textContent = 'No Selection'; if (subBadge) subBadge.textContent = '';
    if (noSel) noSel.style.display = 'block'; if (propsCard) propsCard.style.display = 'none';
    if (noMat) noMat.style.display = 'block'; if (matCard) matCard.style.display = 'none';
    return;
  }

  if (selLabel) selLabel.textContent = item.name;
  if (noSel) noSel.style.display = 'none'; if (propsCard) propsCard.style.display = 'flex';
  const nameInput = document.getElementById('prop-name'); if (nameInput) nameInput.value = item.name;
  const visBtn = document.getElementById('prop-visible'); if (visBtn) visBtn.textContent = item.object3D.visible ? 'Visible' : 'Hidden';
  syncTransformInputs(item.object3D);

  const lockBtn = document.getElementById('btn-lock-scale-xyz');
  if (lockBtn) lockBtn.classList.toggle('active', state.scaleLockXYZ);

  const meshes = getAllMeshes(item.object3D);
  if (meshes.length > 1 && subWrap && subSelect) {
    subWrap.style.display = 'flex'; subSelect.innerHTML = '';
    meshes.forEach((m, idx) => {
      const opt = document.createElement('option'); opt.value = m.uuid; opt.textContent = m.name || `Part ${idx + 1}`;
      if (m.uuid === state.selectedSubMeshUuid) opt.selected = true; subSelect.appendChild(opt);
    });
  } else if (subWrap) subWrap.style.display = 'none';

  const activeMesh = getTargetMesh(item);
  if (subBadge) subBadge.textContent = item.type === 'null' ? '[Camera Null]' : (activeMesh && meshes.length > 1 ? `[Part: ${activeMesh.name || 'Mesh'}]` : '');
  if (lightSec) {
    const isLight = item.type === 'light' && item.object3D.isLight;
    lightSec.style.display = isLight ? 'flex' : 'none';
    if (isLight) {
      const lc = document.getElementById('light-color');
      const li = document.getElementById('light-intensity');
      const liv = document.getElementById('val-light-intensity');
      if (lc && item.object3D.color) lc.value = '#' + item.object3D.color.getHexString();
      if (li) li.value = String(item.object3D.intensity ?? 2.2);
      if (liv) liv.textContent = (item.object3D.intensity ?? 2.2).toFixed(2);
    }
  }

  if (activeMesh?.material) {
    const mat = Array.isArray(activeMesh.material) ? activeMesh.material[0] : activeMesh.material;
    if (noMat) noMat.style.display = 'none'; if (matCard) matCard.style.display = 'flex';
    const setInput = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    if (mat.color) setInput('mat-color', '#' + mat.color.getHexString());
    setInput('mat-metalness', String(mat.metalness ?? 0)); setText('val-mat-metalness', (mat.metalness ?? 0).toFixed(2));
    setInput('mat-roughness', String(mat.roughness ?? 0.5)); setText('val-mat-roughness', (mat.roughness ?? 0.5).toFixed(2));
    setInput('mat-clearcoat', String(mat.clearcoat ?? 0)); setText('val-mat-clearcoat', (mat.clearcoat ?? 0).toFixed(2));
    setInput('mat-opacity', String(mat.opacity ?? 1)); setText('val-mat-opacity', (mat.opacity ?? 1).toFixed(2));
    if (mat.emissive) setInput('mat-emissive', '#' + mat.emissive.getHexString());
    setInput('mat-emissive-intensity', String(mat.emissiveIntensity ?? 0)); setText('val-mat-emissive-intensity', (mat.emissiveIntensity ?? 0).toFixed(2));
    const wf = document.getElementById('mat-wireframe'); if (wf) wf.checked = Boolean(mat.wireframe);
  } else {
    if (noMat) noMat.style.display = 'block'; if (matCard) matCard.style.display = 'none';
  }
}

function updateActionButtonsState() {
  const hasSel = Boolean(getSelectedItem());
  ['btn-duplicate', 'btn-focus', 'btn-delete'].forEach((id) => { const b = document.getElementById(id); if (b) b.disabled = !hasSel; });
}

function applyEasing(t, mode = state.easing) {
  const clamped = Math.max(0, Math.min(1, t));
  if (mode === 'easeIn') return clamped * clamped;
  if (mode === 'easeOut') return 1 - Math.pow(1 - clamped, 2);
  if (mode === 'easeInOut') return clamped < 0.5 ? 2 * clamped * clamped : 1 - Math.pow(-2 * clamped + 2, 2) / 2;
  return clamped;
}

function updateCameraPathCurve() {
  if (!state.camPathVisible || state.cameraKeyframes.length < 2) { camPathLine.visible = false; return; }
  const pts = state.cameraKeyframes.map((k) => new THREE.Vector3(...k.pos));
  camPathLine.geometry.dispose();
  camPathLine.geometry = new THREE.BufferGeometry().setFromPoints(new THREE.CatmullRomCurve3(pts).getPoints(64));
  camPathLine.visible = true;
}

function insertKeyframeAtCurrentFrame(silent = false) {
  const item = getSelectedItem();
  if (!item) { if (!silent) showToast('Keyframe ထည့်ရန် Object သို့မဟုတ် Null ရွေးပါ'); return; }
  const frame = state.currentFrame, obj = item.object3D;
  const kf = { frame, pos: obj.position.toArray(), rot: obj.rotation.toArray(), scale: obj.scale.toArray() };
  if (!state.keyframes[item.id]) state.keyframes[item.id] = [];
  const list = state.keyframes[item.id];
  const idx = list.findIndex((k) => k.frame === frame);
  if (idx >= 0) list[idx] = kf; else { list.push(kf); list.sort((a, b) => a.frame - b.frame); }
  renderKeyframeTrack();
  if (!silent) showToast(`${item.name} key @ F${frame}`);
}

function insertCameraKeyframeAtCurrentFrame() {
  const frame = state.currentFrame;
  const ck = { frame, pos: camera.position.toArray(), target: orbitControls.target.toArray(), fov: camera.fov };
  const idx = state.cameraKeyframes.findIndex((k) => k.frame === frame);
  if (idx >= 0) state.cameraKeyframes[idx] = ck; else { state.cameraKeyframes.push(ck); state.cameraKeyframes.sort((a, b) => a.frame - b.frame); }
  updateCameraPathCurve(); renderKeyframeTrack(); showToast(`Cam key @ F${frame}`);
}

function copyKeyframeAtCurrentFrame() {
  const item = getSelectedItem();
  if (item && state.keyframes[item.id]) {
    const found = state.keyframes[item.id].find((k) => k.frame === state.currentFrame);
    if (found) {
      state.copiedKeyframe = { kind: 'object', data: structuredClone(found) };
      document.getElementById('dd-paste-key').disabled = false;
      showToast(`Copied Obj Key @ F${state.currentFrame}`);
      return;
    }
  }
  const camFound = state.cameraKeyframes.find((k) => k.frame === state.currentFrame);
  if (camFound) {
    state.copiedKeyframe = { kind: 'camera', data: structuredClone(camFound) };
    document.getElementById('dd-paste-key').disabled = false;
    showToast(`Copied Cam Key @ F${state.currentFrame}`);
    return;
  }
  showToast('လက်ရှိ Frame မှာ Keyframe မရှိပါ');
}

function pasteKeyframeAtCurrentFrame() {
  if (!state.copiedKeyframe) return;
  if (state.copiedKeyframe.kind === 'object') {
    const item = getSelectedItem();
    if (!item) { showToast('Object တစ်ခု ရွေးပါ'); return; }
    const pasted = { ...structuredClone(state.copiedKeyframe.data), frame: state.currentFrame };
    if (!state.keyframes[item.id]) state.keyframes[item.id] = [];
    const list = state.keyframes[item.id];
    const idx = list.findIndex((k) => k.frame === state.currentFrame);
    if (idx >= 0) list[idx] = pasted; else { list.push(pasted); list.sort((a, b) => a.frame - b.frame); }
    setTimelineFrame(state.currentFrame);
  } else {
    const pasted = { ...structuredClone(state.copiedKeyframe.data), frame: state.currentFrame };
    const idx = state.cameraKeyframes.findIndex((k) => k.frame === state.currentFrame);
    if (idx >= 0) state.cameraKeyframes[idx] = pasted; else { state.cameraKeyframes.push(pasted); state.cameraKeyframes.sort((a, b) => a.frame - b.frame); }
    updateCameraPathCurve(); setTimelineFrame(state.currentFrame);
  }
  renderKeyframeTrack(); showToast(`Pasted Key @ F${state.currentFrame}`);
}

function deleteKeyframeAtCurrentFrame() {
  const item = getSelectedItem();
  let deleted = false;
  if (item && state.keyframes[item.id]) {
    const before = state.keyframes[item.id].length;
    state.keyframes[item.id] = state.keyframes[item.id].filter((k) => k.frame !== state.currentFrame);
    if (!state.keyframes[item.id].length) delete state.keyframes[item.id];
    if ((state.keyframes[item.id]?.length || 0) !== before) deleted = true;
  }
  const camBefore = state.cameraKeyframes.length;
  state.cameraKeyframes = state.cameraKeyframes.filter((k) => k.frame !== state.currentFrame);
  if (state.cameraKeyframes.length !== camBefore) { deleted = true; updateCameraPathCurve(); }
  if (deleted) { renderKeyframeTrack(); showToast(`Deleted Key @ F${state.currentFrame}`); }
  else showToast('လက်ရှိ Frame မှာ ဖျက်စရာ Keyframe မရှိပါ');
}

function clearSelectedItemKeyframes() {
  const item = getSelectedItem();
  if (!item || !state.keyframes[item.id]) { showToast('ဖျက်စရာ Object Keyframe မရှိပါ'); return; }
  delete state.keyframes[item.id];
  renderKeyframeTrack();
  pushHistorySnapshot();
  showToast(`Cleared keys for "${item.name}"`);
}

function jumpToNeighborKeyframe(direction = 1) {
  const frames = new Set();
  const sel = getSelectedItem();
  if (!state.trackShowAllObjects && sel && state.keyframes[sel.id]) state.keyframes[sel.id].forEach((k) => frames.add(k.frame));
  else Object.values(state.keyframes).forEach((arr) => (arr || []).forEach((k) => frames.add(k.frame)));
  state.cameraKeyframes.forEach((k) => frames.add(k.frame));
  const sorted = Array.from(frames).sort((a, b) => a - b);
  if (!sorted.length) return;
  if (direction > 0) {
    const next = sorted.find((f) => f > state.currentFrame);
    setTimelineFrame(next !== undefined ? next : sorted[0]);
  } else {
    const prev = [...sorted].reverse().find((f) => f < state.currentFrame);
    setTimelineFrame(prev !== undefined ? prev : sorted[sorted.length - 1]);
  }
}

function evaluateKeyframesAtFrame(frame) {
  Object.entries(state.keyframes).forEach(([itemId, keys]) => {
    if (!keys?.length) return;
    const item = state.items.find((it) => it.id === itemId);
    if (!item) return;
    const obj = item.object3D;
    if (frame <= keys[0].frame) { obj.position.set(...keys[0].pos); obj.rotation.set(...keys[0].rot); obj.scale.set(...keys[0].scale); return; }
    if (frame >= keys[keys.length - 1].frame) { const last = keys[keys.length - 1]; obj.position.set(...last.pos); obj.rotation.set(...last.rot); obj.scale.set(...last.scale); return; }
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i], b = keys[i + 1];
      if (frame >= a.frame && frame <= b.frame) {
        const t = applyEasing((frame - a.frame) / Math.max(1, b.frame - a.frame));
        obj.position.set(THREE.MathUtils.lerp(a.pos[0], b.pos[0], t), THREE.MathUtils.lerp(a.pos[1], b.pos[1], t), THREE.MathUtils.lerp(a.pos[2], b.pos[2], t));
        obj.rotation.set(THREE.MathUtils.lerp(a.rot[0], b.rot[0], t), THREE.MathUtils.lerp(a.rot[1], b.rot[1], t), THREE.MathUtils.lerp(a.rot[2], b.rot[2], t));
        obj.scale.set(THREE.MathUtils.lerp(a.scale[0], b.scale[0], t), THREE.MathUtils.lerp(a.scale[1], b.scale[1], t), THREE.MathUtils.lerp(a.scale[2], b.scale[2], t));
        break;
      }
    }
  });
}

function evaluateCameraKeyframesAtFrame(frame) {
  if (!state.cameraKeyframes.length) return;
  const keys = state.cameraKeyframes;
  const applyCam = (k) => {
    camera.position.set(...k.pos);
    if (!state.cameraTrackEnabled || !state.cameraTargetId) orbitControls.target.set(...k.target);
    if (typeof k.fov === 'number') { camera.fov = k.fov; camera.updateProjectionMatrix(); }
    orbitControls.update();
  };
  if (frame <= keys[0].frame) { applyCam(keys[0]); applyCameraNullTracking(); return; }
  if (frame >= keys[keys.length - 1].frame) { applyCam(keys[keys.length - 1]); applyCameraNullTracking(); return; }
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (frame >= a.frame && frame <= b.frame) {
      const t = applyEasing((frame - a.frame) / Math.max(1, b.frame - a.frame));
      camera.position.set(THREE.MathUtils.lerp(a.pos[0], b.pos[0], t), THREE.MathUtils.lerp(a.pos[1], b.pos[1], t), THREE.MathUtils.lerp(a.pos[2], b.pos[2], t));
      if (!state.cameraTrackEnabled || !state.cameraTargetId) {
        orbitControls.target.set(THREE.MathUtils.lerp(a.target[0], b.target[0], t), THREE.MathUtils.lerp(a.target[1], b.target[1], t), THREE.MathUtils.lerp(a.target[2], b.target[2], t));
      }
      if (typeof a.fov === 'number' && typeof b.fov === 'number') { camera.fov = THREE.MathUtils.lerp(a.fov, b.fov, t); camera.updateProjectionMatrix(); }
      orbitControls.update();
      applyCameraNullTracking();
      break;
    }
  }
}

function setTimelineFrame(frame) {
  state.currentFrame = Math.max(0, Math.min(state.totalFrames, Math.round(frame)));
  evaluateKeyframesAtFrame(state.currentFrame);
  evaluateCameraKeyframesAtFrame(state.currentFrame);
  applyCameraNullTracking();
  const disp = document.getElementById('anim-frame-display');
  const scrub = document.getElementById('anim-scrubber');
  const head = document.getElementById('track-playhead');
  if (disp) disp.textContent = String(state.currentFrame);
  if (scrub) { scrub.max = String(state.totalFrames); scrub.value = String(state.currentFrame); }
  if (head) head.style.left = `${(state.currentFrame / Math.max(1, state.totalFrames)) * 100}%`;
  const sel = getSelectedItem();
  if (sel) {
    syncTransformInputs(sel.object3D);
    syncInspectorFromObject(sel);
    updateEditOverlays(sel);
  }
}

function getFrameFromClientX(clientX) {
  const lanesEl = document.getElementById('track-lanes-canvas') || document.getElementById('timeline-ruler');
  if (!lanesEl) return state.currentFrame;
  const rect = lanesEl.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
  return Math.round(ratio * state.totalFrames);
}

function renderTimelineRuler() {
  const ruler = document.getElementById('timeline-ruler');
  if (!ruler) return;
  ruler.innerHTML = '';
  const total = Math.max(10, state.totalFrames);
  const step = total <= 120 ? 10 : total <= 300 ? 25 : 50;
  for (let f = 0; f <= total; f += step) {
    const tick = document.createElement('div');
    tick.className = 'ruler-tick';
    tick.style.left = `${(f / total) * 100}%`;
    tick.textContent = String(f);
    ruler.appendChild(tick);
  }
}

function renderKeyframeTrack() {
  renderTimelineRuler();
  const sidebar = document.getElementById('timeline-lanes-sidebar');
  const lanesCanvas = document.getElementById('track-lanes-canvas');
  const countEl = document.getElementById('anim-key-count');
  const scopeLbl = document.getElementById('dd-scope-label');
  if (scopeLbl) scopeLbl.textContent = state.trackShowAllObjects ? 'All' : 'Sel';
  if (!sidebar || !lanesCanvas) return;

  const sel = getSelectedItem();
  const objectIdsWithKeys = Object.keys(state.keyframes).filter((id) => (state.keyframes[id]?.length || 0) > 0);
  const laneIds = state.trackShowAllObjects
    ? objectIdsWithKeys
    : (sel && (state.keyframes[sel.id]?.length || 0) > 0 ? [sel.id] : (sel ? [sel.id] : objectIdsWithKeys));

  sidebar.innerHTML = '';
  lanesCanvas.innerHTML = `
    <div class="track-ticks"></div>
    <div id="track-playhead" class="track-playhead" style="left:${(state.currentFrame / Math.max(1, state.totalFrames)) * 100}%;"></div>
    <div id="track-markers-layer"></div>
    <input id="anim-scrubber" type="range" min="0" max="${state.totalFrames}" step="1" value="${state.currentFrame}" class="track-scrubber-input" />
  `;

  document.getElementById('anim-scrubber')?.addEventListener('input', (e) => {
    state.isPlaying = false;
    document.getElementById('anim-play-icon').textContent = '▶';
    document.getElementById('anim-play-label').textContent = 'Play';
    setTimelineFrame(parseInt(e.target.value, 10) || 0);
  });

  const camSide = document.createElement('div');
  camSide.className = 'lane-label-row active-lane';
  camSide.innerHTML = `<span>🎥 Camera</span><span>${state.cameraKeyframes.length}</span>`;
  camSide.addEventListener('click', () => setTimelineFrame(state.cameraKeyframes[0]?.frame ?? 0));
  sidebar.appendChild(camSide);

  const camLane = document.createElement('div');
  camLane.className = 'dope-lane-row';
  state.cameraKeyframes.forEach((k) => {
    const m = document.createElement('div');
    m.className = 'kf-marker cam-key';
    m.style.left = `${(k.frame / Math.max(1, state.totalFrames)) * 100}%`;
    m.title = `Camera Key @ Frame ${k.frame} (Drag to move)`;
    m.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      state.draggingMarker = { kind: 'camera', fromFrame: k.frame };
    });
    camLane.appendChild(m);
  });
  lanesCanvas.appendChild(camLane);

  laneIds.forEach((itemId) => {
    const item = state.items.find((it) => it.id === itemId);
    const keys = state.keyframes[itemId] || [];
    const sideRow = document.createElement('div');
    sideRow.className = `lane-label-row ${itemId === state.selectedId ? 'active-lane' : ''}`;
    sideRow.innerHTML = `<span>◆ ${item ? item.name : itemId}</span><span>${keys.length}</span>`;
    sideRow.addEventListener('click', () => {
      if (item) selectItem(item.id);
    });
    sidebar.appendChild(sideRow);

    const laneRow = document.createElement('div');
    laneRow.className = 'dope-lane-row';
    keys.forEach((k) => {
      const m = document.createElement('div');
      m.className = 'kf-marker';
      m.style.left = `${(k.frame / Math.max(1, state.totalFrames)) * 100}%`;
      m.title = `${item ? item.name : 'Object'} Key @ Frame ${k.frame} (Drag to move)`;
      m.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        state.draggingMarker = { kind: 'object', itemId, fromFrame: k.frame };
      });
      laneRow.appendChild(m);
    });
    lanesCanvas.appendChild(laneRow);
  });

  const allObjCount = Object.values(state.keyframes).reduce((s, arr) => s + (arr?.length || 0), 0);
  if (countEl) countEl.textContent = `${allObjCount + state.cameraKeyframes.length} keys (Cam:${state.cameraKeyframes.length})`;
}

function togglePlayback() {
  state.isPlaying = !state.isPlaying;
  document.getElementById('anim-play-icon').textContent = state.isPlaying ? '❚❚' : '▶';
  document.getElementById('anim-play-label').textContent = state.isPlaying ? 'Pause' : 'Play';
}

function applyLayoutSizes() {
  document.documentElement.style.setProperty('--left-w', `${state.layout.leftWidth}px`);
  document.documentElement.style.setProperty('--right-w', `${state.layout.rightWidth}px`);
  document.documentElement.style.setProperty('--timeline-h', `${state.layout.timelineHeight}px`);
  const w = Math.max(1, viewportContainer.clientWidth), h = Math.max(1, viewportContainer.clientHeight);
  camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h, false);
}

// =========================================================================
// SERIALIZATION & UNDO/REDO
// =========================================================================
function serializeSceneSnapshot() {
  return {
    version: '3.0', selectedId: state.selectedId, cameraTargetId: state.cameraTargetId, cameraTrackEnabled: state.cameraTrackEnabled,
    totalFrames: state.totalFrames, fps: state.fps, easing: state.easing,
    layout: { ...state.layout },
    keyframes: state.keyframes, cameraKeyframes: state.cameraKeyframes,
    world: { bgColor: '#' + (scene.background?.isColor ? scene.background.getHexString() : '0a0a0a'), exposure: renderer.toneMappingExposure, keyLight: keyLight.intensity, ambientLight: ambientLight.intensity, envIntensity: scene.environmentIntensity, fov: camera.fov },
    items: state.items.map((item) => {
      const mesh = getAllMeshes(item.object3D)[0];
      const mat = mesh && !Array.isArray(mesh.material) ? mesh.material : null;
      let customPositions = null;
      if (mesh && mesh.geometry && item.type === 'mesh') {
        const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
        const p = g.getAttribute('position');
        if (p && p.count <= 60000) customPositions = Array.from(p.array);
        if (g !== mesh.geometry) g.dispose();
      }
      return {
        id: item.id, name: item.name, type: item.type, shapeType: item.shapeType || 'box', lightType: item.lightType || 'directional',
        visible: item.object3D.visible, position: item.object3D.position.toArray(), rotation: item.object3D.rotation.toArray(), scale: item.object3D.scale.toArray(),
        customPositions,
        lightColor: item.type === 'light' && item.object3D.color ? '#' + item.object3D.color.getHexString() : '#fff3d1',
        lightIntensity: item.type === 'light' ? item.object3D.intensity : 2.2,
        material: mat ? { color: mat.color ? '#' + mat.color.getHexString() : '#EE1C4B', metalness: mat.metalness ?? 0.25, roughness: mat.roughness ?? 0.35, clearcoat: mat.clearcoat ?? 0.1, opacity: mat.opacity ?? 1, emissive: mat.emissive ? '#' + mat.emissive.getHexString() : '#000000', emissiveIntensity: mat.emissiveIntensity ?? 0, wireframe: Boolean(mat.wireframe) } : null
      };
    })
  };
}

function restoreSceneSnapshot(snap) {
  if (!snap || !Array.isArray(snap.items)) return;
  if (state.sculptBrush) setSculptBrush(null);
  if (state.editMode) setEditMode(false);
  state.modalTransform = null; transformControls.detach();
  state.items.forEach((it) => { scene.remove(it.object3D); disposeObject3D(it.object3D); if (it.originalGeometry) it.originalGeometry.dispose(); });
  state.items = [];
  state.keyframes = snap.keyframes || {};
  state.cameraKeyframes = Array.isArray(snap.cameraKeyframes) ? snap.cameraKeyframes : [];
  state.cameraTargetId = snap.cameraTargetId || null;
  state.cameraTrackEnabled = snap.cameraTrackEnabled !== false;
  if (snap.layout) {
    state.layout = { ...DEFAULT_LAYOUT, ...snap.layout };
    applyLayoutSizes();
  }
  if (typeof snap.totalFrames === 'number') { state.totalFrames = snap.totalFrames; document.getElementById('anim-total-frames').value = String(snap.totalFrames); }
  if (typeof snap.fps === 'number') { state.fps = snap.fps; document.getElementById('anim-fps').value = String(snap.fps); }
  if (snap.easing) { state.easing = snap.easing; document.getElementById('anim-easing').value = snap.easing; }

  if (snap.world) {
    if (snap.world.bgColor && (!scene.background || scene.background.isColor)) scene.background = new THREE.Color(snap.world.bgColor);
    if (typeof snap.world.exposure === 'number') renderer.toneMappingExposure = snap.world.exposure;
    if (typeof snap.world.keyLight === 'number') keyLight.intensity = snap.world.keyLight;
    if (typeof snap.world.ambientLight === 'number') ambientLight.intensity = snap.world.ambientLight;
    if (typeof snap.world.envIntensity === 'number') scene.environmentIntensity = snap.world.envIntensity;
    if (typeof snap.world.fov === 'number') { camera.fov = snap.world.fov; camera.updateProjectionMatrix(); }
  }

  snap.items.forEach((data) => {
    if (data.type === 'null') {
      const entry = addNullObject({ name: data.name, position: data.position || [0, 1.1, 0], rotation: data.rotation || [0, 0, 0], scale: data.scale || [1, 1, 1], skipHistory: true });
      entry.id = data.id; entry.object3D.visible = data.visible !== false;
    } else if (data.type === 'light') {
      const entry = addLightObject(data.lightType, { name: data.name, color: data.lightColor, intensity: data.lightIntensity, position: data.position, skipHistory: true });
      entry.id = data.id; entry.object3D.rotation.set(...(data.rotation || [0, 0, 0])); entry.object3D.scale.set(...(data.scale || [1, 1, 1])); entry.object3D.visible = data.visible !== false;
    } else {
      const m = data.material || {};
      const mat = createMaterial(m.color || '#EE1C4B', m.metalness ?? 0.25, m.roughness ?? 0.35);
      mat.clearcoat = m.clearcoat ?? 0.1; mat.opacity = m.opacity ?? 1; mat.transparent = (m.opacity ?? 1) < 0.999;
      if (m.emissive) mat.emissive = new THREE.Color(m.emissive); mat.emissiveIntensity = m.emissiveIntensity ?? 0; mat.wireframe = Boolean(m.wireframe);
      const entry = addPrimitiveObject(data.shapeType || 'box', { name: data.name, material: mat, position: data.position || [0, 0.6, 0], rotation: data.rotation || [0, 0, 0], scale: data.scale || [1, 1, 1], skipHistory: true });
      entry.id = data.id; entry.object3D.visible = data.visible !== false;
      if (Array.isArray(data.customPositions) && data.customPositions.length >= 9) {
        const customGeo = new THREE.BufferGeometry();
        customGeo.setAttribute('position', new THREE.Float32BufferAttribute(data.customPositions, 3));
        customGeo.computeVertexNormals();
        customGeo.computeBoundingSphere();
        customGeo.computeBoundingBox();
        entry.object3D.geometry.dispose();
        entry.object3D.geometry = customGeo;
      }
    }
  });

  selectItem(snap.selectedId && state.items.some((i) => i.id === snap.selectedId) ? snap.selectedId : (state.items[0]?.id || null));
  refreshCameraTargetUI(); applyCameraNullTracking(); updateCameraPathCurve(); renderSceneHierarchy(); renderKeyframeTrack(); updateHistoryButtons();
}

function pushHistorySnapshot() {
  const snap = JSON.stringify(serializeSceneSnapshot());
  if (state.undoStack[state.undoStack.length - 1] === snap) return;
  state.undoStack.push(snap);
  if (state.undoStack.length > state.maxHistory) state.undoStack.shift();
  state.redoStack = []; updateHistoryButtons();
}

function undo() { if (state.undoStack.length <= 1) return; state.redoStack.push(state.undoStack.pop()); restoreSceneSnapshot(JSON.parse(state.undoStack[state.undoStack.length - 1])); showToast('Undo'); }
function redo() { if (!state.redoStack.length) return; const next = state.redoStack.pop(); state.undoStack.push(next); restoreSceneSnapshot(JSON.parse(next)); showToast('Redo'); }
function updateHistoryButtons() { document.getElementById('btn-undo').disabled = state.undoStack.length <= 1; document.getElementById('btn-redo').disabled = state.redoStack.length === 0; }

function downloadFile(filename, content, mime = 'text/plain') {
  const blob = content instanceof ArrayBuffer ? new Blob([content], { type: mime }) : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 400);
}

function generateVanillaThreeCode() {
  const safeJson = JSON.stringify(serializeSceneSnapshot(), null, 2).replace(/<\/script>/gi, '<\\/script>');
  return `import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const cfg = ${safeJson};
const scene = new THREE.Scene();
scene.background = new THREE.Color(cfg.world?.bgColor || '#0a0a0a');

const camera = new THREE.PerspectiveCamera(cfg.world?.fov || 45, window.innerWidth / window.innerHeight, 0.1, 300);
camera.position.set(4.5, 3.4, 5.5);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = cfg.world?.exposure ?? 1.1;
document.body.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

scene.add(new THREE.AmbientLight('#dbeafe', cfg.world?.ambientLight ?? 0.55));
const keyDir = new THREE.DirectionalLight('#fff5e0', cfg.world?.keyLight ?? 2.4);
keyDir.position.set(5, 8, 5);
keyDir.castShadow = true;
scene.add(keyDir);

function makeGeo(item) {
  if (Array.isArray(item.customPositions) && item.customPositions.length >= 9) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(item.customPositions, 3));
    g.computeVertexNormals();
    return g;
  }
  switch (item.shapeType) {
    case 'sphere': return new THREE.SphereGeometry(1, 32, 24);
    case 'cylinder': return new THREE.CylinderGeometry(0.85, 1, 1.2, 32);
    case 'cone': return new THREE.ConeGeometry(1, 1.2, 32);
    case 'torus': return new THREE.TorusGeometry(1, 0.35, 16, 48);
    case 'torusknot': return new THREE.TorusKnotGeometry(0.75, 0.24, 96, 16);
    case 'lathe': return new THREE.LatheGeometry([new THREE.Vector2(0.01,0), new THREE.Vector2(0.55,0.05), new THREE.Vector2(0.95,0.54), new THREE.Vector2(0.72,0.96), new THREE.Vector2(0.88,1.2)], 32);
    case 'plane': return new THREE.PlaneGeometry(2.5, 2.5);
    default: return new THREE.BoxGeometry(1.6, 1.2, 1.6);
  }
}

const objMap = new Map();
for (const item of cfg.items || []) {
  if (item.visible === false && item.type !== 'null') continue;
  if (item.type === 'light') {
    const l = item.lightType === 'point'
      ? new THREE.PointLight(item.lightColor || '#fff3d1', item.lightIntensity ?? 2.2, 25)
      : item.lightType === 'spot'
      ? new THREE.SpotLight(item.lightColor || '#fff3d1', (item.lightIntensity ?? 2.2) * 6)
      : new THREE.DirectionalLight(item.lightColor || '#fff3d1', item.lightIntensity ?? 2.2);
    l.position.set(...(item.position || [0, 4, 0]));
    scene.add(l);
    objMap.set(item.id, l);
    continue;
  }
  if (item.type === 'null') {
    const g = new THREE.Group();
    g.position.set(...(item.position || [0, 1.1, 0]));
    scene.add(g);
    objMap.set(item.id, g);
    continue;
  }
  const m = item.material || {};
  const mesh = new THREE.Mesh(makeGeo(item), new THREE.MeshPhysicalMaterial({
    color: m.color || '#EE1C4B',
    metalness: m.metalness ?? 0.25,
    roughness: m.roughness ?? 0.35,
    clearcoat: m.clearcoat ?? 0.1,
    opacity: m.opacity ?? 1,
    transparent: (m.opacity ?? 1) < 0.999,
    emissive: m.emissive || '#000000',
    emissiveIntensity: m.emissiveIntensity ?? 0,
    wireframe: Boolean(m.wireframe)
  }));
  mesh.position.set(...(item.position || [0, 0.6, 0]));
  mesh.rotation.set(...(item.rotation || [0, 0, 0]));
  mesh.scale.set(...(item.scale || [1, 1, 1]));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  objMap.set(item.id, mesh);
}

function ease(t, mode) {
  const c = Math.max(0, Math.min(1, t));
  if (mode === 'easeIn') return c * c;
  if (mode === 'easeOut') return 1 - Math.pow(1 - c, 2);
  if (mode === 'easeInOut') return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
  return c;
}

function applyAnim(frame) {
  for (const [id, keys] of Object.entries(cfg.keyframes || {})) {
    const obj = objMap.get(id);
    if (!obj || !keys?.length) continue;
    if (frame <= keys[0].frame) { obj.position.set(...keys[0].pos); obj.rotation.set(...keys[0].rot); obj.scale.set(...keys[0].scale); continue; }
    if (frame >= keys[keys.length - 1].frame) { const last = keys[keys.length - 1]; obj.position.set(...last.pos); obj.rotation.set(...last.rot); obj.scale.set(...last.scale); continue; }
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i], b = keys[i + 1];
      if (frame >= a.frame && frame <= b.frame) {
        const t = ease((frame - a.frame) / Math.max(1, b.frame - a.frame), cfg.easing);
        obj.position.set(THREE.MathUtils.lerp(a.pos[0], b.pos[0], t), THREE.MathUtils.lerp(a.pos[1], b.pos[1], t), THREE.MathUtils.lerp(a.pos[2], b.pos[2], t));
        obj.rotation.set(THREE.MathUtils.lerp(a.rot[0], b.rot[0], t), THREE.MathUtils.lerp(a.rot[1], b.rot[1], t), THREE.MathUtils.lerp(a.rot[2], b.rot[2], t));
        obj.scale.set(THREE.MathUtils.lerp(a.scale[0], b.scale[0], t), THREE.MathUtils.lerp(a.scale[1], b.scale[1], t), THREE.MathUtils.lerp(a.scale[2], b.scale[2], t));
        break;
      }
    }
  }
  const cKeys = cfg.cameraKeyframes || [];
  if (cKeys.length) {
    if (frame <= cKeys[0].frame) { camera.position.set(...cKeys[0].pos); controls.target.set(...cKeys[0].target); }
    else if (frame >= cKeys[cKeys.length - 1].frame) { const l = cKeys[cKeys.length - 1]; camera.position.set(...l.pos); controls.target.set(...l.target); }
    else {
      for (let i = 0; i < cKeys.length - 1; i++) {
        const a = cKeys[i], b = cKeys[i + 1];
        if (frame >= a.frame && frame <= b.frame) {
          const t = ease((frame - a.frame) / Math.max(1, b.frame - a.frame), cfg.easing);
          camera.position.set(THREE.MathUtils.lerp(a.pos[0], b.pos[0], t), THREE.MathUtils.lerp(a.pos[1], b.pos[1], t), THREE.MathUtils.lerp(a.pos[2], b.pos[2], t));
          controls.target.set(THREE.MathUtils.lerp(a.target[0], b.target[0], t), THREE.MathUtils.lerp(a.target[1], b.target[1], t), THREE.MathUtils.lerp(a.target[2], b.target[2], t));
          break;
        }
      }
    }
  }
  if (cfg.cameraTrackEnabled && cfg.cameraTargetId) {
    const targetObj = objMap.get(cfg.cameraTargetId);
    if (targetObj) {
      const wp = new THREE.Vector3();
      targetObj.getWorldPosition(wp);
      controls.target.copy(wp);
    }
  }
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

let f = 0, last = performance.now(), acc = 0;
(function animate(now = performance.now()) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  acc += dt;
  const step = 1 / Math.max(1, cfg.fps || 24);
  while (acc >= step) { acc -= step; f = f + 1 > (cfg.totalFrames || 120) ? 0 : f + 1; }
  applyAnim(f);
  controls.update();
  renderer.render(scene, camera);
})();`;
}

function generateStandaloneHTML() {
  const jsBody = generateVanillaThreeCode().replace(/^import .*;$/gm, '').replace(/<\/script>/gi, '<\\/script>');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><title>Studio3D Export</title><style>html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#0a0a0a;}canvas{display:block;width:100%;height:100%;}</style><script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"}}</script></head><body><script type="module">import * as THREE from 'three';import { OrbitControls } from 'three/addons/controls/OrbitControls.js';${jsBody}</script></body></html>`;
}

function refreshExportModalText() {
  const area = document.getElementById('export-code-area');
  if (area) area.value = state.activeExportTab === 'html' ? generateStandaloneHTML() : generateVanillaThreeCode();
}

// =========================================================================
// MODAL TRANSFORM (G = Grab/Move, S = Scale) - SUPPORTS BOTH OBJECT & EDIT MODE
// =========================================================================
function startModalTransform(mode, clientX, clientY) {
  const item = getSelectedItem();
  if (!item || !item.object3D.visible) return;

  if (state.editMode && getActiveSubElementVertexSet().size > 0) {
    beginSubElementGizmoSession();
    state.modalTransform = { mode, axis: null, isSubElement: true, startMouse: { x: clientX, y: clientY }, startPivotPos: subElementPivot.position.clone(), startPivotScale: subElementPivot.scale.clone() };
    orbitControls.enabled = false;
    transformControls.detach();
    return;
  }

  const obj = item.object3D;
  state.modalTransform = { mode, axis: null, isSubElement: false, startMouse: { x: clientX, y: clientY }, startPos: obj.position.clone(), startRot: obj.rotation.clone(), startScale: obj.scale.clone() };
  orbitControls.enabled = false; transformControls.detach();
}

function updateModalTransform(clientX, clientY) {
  const mt = state.modalTransform, item = getSelectedItem();
  if (!mt || !item) return;
  const dx = (clientX - mt.startMouse.x) * 0.015, dy = -(clientY - mt.startMouse.y) * 0.015;
  const delta = Math.abs(dx) > Math.abs(dy) ? dx : dy;

  if (mt.isSubElement) {
    if (mt.mode === 'translate') {
      subElementPivot.position.copy(mt.startPivotPos);
      if (mt.axis === 'x') subElementPivot.position.x += delta * 2.2;
      else if (mt.axis === 'y') subElementPivot.position.y += delta * 2.2;
      else if (mt.axis === 'z') subElementPivot.position.z += delta * 2.2;
      else { subElementPivot.position.x += dx * 2.2; subElementPivot.position.y += dy * 2.2; }
    } else if (mt.mode === 'scale') {
      subElementPivot.scale.copy(mt.startPivotScale);
      const f = Math.max(0.05, 1 + delta * 1.5);
      if (mt.axis === 'x') subElementPivot.scale.x *= f;
      else if (mt.axis === 'y') subElementPivot.scale.y *= f;
      else if (mt.axis === 'z') subElementPivot.scale.z *= f;
      else subElementPivot.scale.multiplyScalar(f);
    }
    applySubElementGizmoSession();
    return;
  }

  const obj = item.object3D;
  if (mt.mode === 'translate') {
    obj.position.copy(mt.startPos);
    if (mt.axis === 'x') obj.position.x += delta * 2.2; else if (mt.axis === 'y') obj.position.y += delta * 2.2; else if (mt.axis === 'z') obj.position.z += delta * 2.2;
    else { obj.position.x += dx * 2.2; obj.position.y += dy * 2.2; }
  } else if (mt.mode === 'rotate') {
    obj.rotation.copy(mt.startRot); const r = delta * 2.2;
    if (mt.axis === 'x') obj.rotation.x += r; else if (mt.axis === 'y') obj.rotation.y += r; else if (mt.axis === 'z') obj.rotation.z += r;
    else { obj.rotation.y += dx * 2.2; obj.rotation.x -= dy * 2.2; }
  } else if (mt.mode === 'scale') {
    obj.scale.copy(mt.startScale); const f = Math.max(0.05, 1 + delta * 1.5);
    if (mt.axis === 'x') obj.scale.x *= f; else if (mt.axis === 'y') obj.scale.y *= f; else if (mt.axis === 'z') obj.scale.z *= f; else obj.scale.multiplyScalar(f);
  }
  syncTransformInputs(obj); updateEditOverlays(item); applyCameraNullTracking();
}

function finishModalTransform(commit) {
  const mt = state.modalTransform, item = getSelectedItem();
  if (!mt) return;
  if (mt.isSubElement && editGizmoSession) {
    if (!commit) {
      const pos = editGizmoSession.mesh.geometry.getAttribute('position');
      pos.array.set(editGizmoSession.startLocalPositions);
      pos.needsUpdate = true;
      editGizmoSession.mesh.geometry.computeVertexNormals();
    } else {
      pushHistorySnapshot();
    }
    editGizmoSession = null;
    updateEditOverlays(item);
    syncGizmoAttachment();
    state.modalTransform = null;
    orbitControls.enabled = !state.sculptBrush;
    return;
  }

  if (item) {
    if (!commit) { item.object3D.position.copy(mt.startPos); item.object3D.rotation.copy(mt.startRot); item.object3D.scale.copy(mt.startScale); }
    else {
      if (state.autoKeyframe) insertKeyframeAtCurrentFrame(true);
      pushHistorySnapshot();
    }
    syncTransformInputs(item.object3D); updateEditOverlays(item); applyCameraNullTracking();
    syncGizmoAttachment();
  }
  state.modalTransform = null; orbitControls.enabled = !state.sculptBrush;
}

function bindUIEvents() {
  document.getElementById('btn-theme-toggle')?.addEventListener('click', () => {
    const isLight = document.body.classList.toggle('light-theme');
    document.body.classList.toggle('dark-theme', !isLight);
    scene.background = new THREE.Color(isLight ? '#f8f9fa' : '#0a0a0a');
    renderKeyframeTrack();
  });
  document.getElementById('btn-toggle-left')?.addEventListener('click', () => {
    document.getElementById('left-panel')?.classList.toggle('collapsed-left');
    applyLayoutSizes();
  });
  document.getElementById('btn-toggle-right')?.addEventListener('click', () => {
    document.getElementById('right-panel')?.classList.toggle('collapsed-right');
    applyLayoutSizes();
  });
  document.getElementById('btn-reset-layout')?.addEventListener('click', () => {
    state.layout = { ...DEFAULT_LAYOUT };
    document.getElementById('left-panel')?.classList.remove('collapsed-left');
    document.getElementById('right-panel')?.classList.remove('collapsed-right');
    applyLayoutSizes();
    showToast('Reset workspace layout');
  });

  document.getElementById('resizer-left')?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    state.activeResizer = { type: 'left', startX: e.clientX, startW: state.layout.leftWidth };
    e.currentTarget.classList.add('resizing');
  });
  document.getElementById('resizer-right')?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    state.activeResizer = { type: 'right', startX: e.clientX, startW: state.layout.rightWidth };
    e.currentTarget.classList.add('resizing');
  });
  document.getElementById('resizer-timeline')?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    state.activeResizer = { type: 'timeline', startY: e.clientY, startH: state.layout.timelineHeight };
    e.currentTarget.classList.add('resizing');
  });

  document.getElementById('btn-mode-object')?.addEventListener('click', () => setEditMode(false));
  document.getElementById('btn-mode-edit')?.addEventListener('click', () => setEditMode(true));

  const setTool = (m) => {
    if (state.sculptBrush) setSculptBrush(null);
    transformControls.setMode(m);
    ['translate', 'rotate', 'scale'].forEach((x) => document.getElementById(`tool-${x}`)?.classList.toggle('active', x === m));
  };
  document.getElementById('tool-translate')?.addEventListener('click', () => setTool('translate'));
  document.getElementById('tool-rotate')?.addEventListener('click', () => setTool('rotate'));
  document.getElementById('tool-scale')?.addEventListener('click', () => setTool('scale'));
  document.getElementById('btn-undo')?.addEventListener('click', undo);
  document.getElementById('btn-redo')?.addEventListener('click', redo);

  document.getElementById('btn-save-json')?.addEventListener('click', () => downloadFile('studio3d-scene.json', JSON.stringify(serializeSceneSnapshot(), null, 2), 'application/json'));
  const loadJsonInp = document.getElementById('input-load-json');
  document.getElementById('btn-load-json')?.addEventListener('click', () => loadJsonInp?.click());
  loadJsonInp?.addEventListener('change', (e) => { const f = e.target.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = () => { try { restoreSceneSnapshot(JSON.parse(String(r.result))); pushHistorySnapshot(); } catch { showToast('Invalid JSON'); } }; r.readAsText(f); e.target.value = ''; });

  const modelInp = document.getElementById('input-model-file');
  document.getElementById('btn-upload-model')?.addEventListener('click', () => modelInp?.click());
  modelInp?.addEventListener('change', (e) => { if (e.target.files?.[0]) handleModelFile(e.target.files[0]); e.target.value = ''; });
  document.getElementById('btn-export-glb')?.addEventListener('click', exportSceneToGLB);

  document.querySelectorAll('.add-shape-btn').forEach((b) => b.addEventListener('click', () => addPrimitiveObject(b.dataset.addShape)));
  document.getElementById('btn-add-null')?.addEventListener('click', () => addNullObject());
  document.getElementById('btn-create-null-insp')?.addEventListener('click', () => addNullObject());
  document.querySelectorAll('.add-light-btn').forEach((b) => b.addEventListener('click', () => addLightObject(b.dataset.addLight)));

  ['builder-radius', 'builder-height', 'builder-segments'].forEach((id) => {
    document.getElementById(id)?.addEventListener('input', (e) => { const l = document.getElementById(`val-${id}`); if (l) l.textContent = id === 'builder-segments' ? e.target.value : parseFloat(e.target.value).toFixed(2); });
  });
  document.getElementById('btn-create-custom')?.addEventListener('click', () => addPrimitiveObject(document.getElementById('builder-type')?.value || 'box', {
    name: (document.getElementById('builder-name')?.value || '').trim() || undefined,
    radius: parseFloat(document.getElementById('builder-radius')?.value || '1'),
    height: parseFloat(document.getElementById('builder-height')?.value || '1.2'),
    segments: parseInt(document.getElementById('builder-segments')?.value || '32', 10)
  }));

  document.getElementById('btn-duplicate')?.addEventListener('click', duplicateSelectedItem);
  document.getElementById('btn-focus')?.addEventListener('click', focusSelectedItem);
  document.getElementById('btn-delete')?.addEventListener('click', deleteSelectedItem);

  document.getElementById('btn-toggle-grid')?.addEventListener('click', (e) => { state.gridVisible = !state.gridVisible; gridHelper.visible = state.gridVisible; e.currentTarget.classList.toggle('active', state.gridVisible); });
  document.getElementById('btn-toggle-wire-overlay')?.addEventListener('click', (e) => {
    state.showWireOverlay = !state.showWireOverlay;
    e.currentTarget.classList.toggle('active', state.showWireOverlay);
    updateEditOverlays(getSelectedItem());
  });
  document.getElementById('btn-toggle-cam-path')?.addEventListener('click', (e) => { state.camPathVisible = !state.camPathVisible; e.currentTarget.classList.toggle('active', state.camPathVisible); updateCameraPathCurve(); });
  document.getElementById('btn-turntable')?.addEventListener('click', (e) => { state.turntable = !state.turntable; e.currentTarget.classList.toggle('active', state.turntable); });
  document.getElementById('btn-reset-camera')?.addEventListener('click', () => { camera.fov = 45; camera.updateProjectionMatrix(); camera.position.set(4.5, 3.4, 5.5); orbitControls.target.set(0, 1.1, 0); orbitControls.update(); applyCameraNullTracking(); });

  document.querySelectorAll('.ins-tab-btn').forEach((btn) => btn.addEventListener('click', () => {
    document.querySelectorAll('.ins-tab-btn').forEach((b) => b.classList.remove('active')); btn.classList.add('active');
    document.querySelectorAll('.inspector-tab').forEach((sec) => { sec.style.display = sec.id === `tab-${btn.dataset.tab}` ? 'flex' : 'none'; });
  }));

  document.getElementById('submesh-select')?.addEventListener('change', (e) => selectItem(state.selectedId, e.target.value));
  document.getElementById('prop-name')?.addEventListener('input', (e) => { const it = getSelectedItem(); if (it) { it.name = e.target.value || 'Unnamed'; it.object3D.name = it.name; refreshCameraTargetUI(); renderSceneHierarchy(); renderKeyframeTrack(); syncInspectorFromObject(it); } });
  document.getElementById('prop-name')?.addEventListener('change', () => pushHistorySnapshot());
  document.getElementById('prop-visible')?.addEventListener('click', () => { const it = getSelectedItem(); if (!it) return; it.object3D.visible = !it.object3D.visible; syncGizmoAttachment(); refreshCameraTargetUI(); syncInspectorFromObject(it); renderSceneHierarchy(); pushHistorySnapshot(); });

  const bindNum = (id, ax, kind) => document.getElementById(id)?.addEventListener('change', (e) => {
    const it = getSelectedItem(), v = parseFloat(e.target.value);
    if (!it || Number.isNaN(v)) return;
    if (kind === 'pos') it.object3D.position[ax] = v;
    else if (kind === 'rot') it.object3D.rotation[ax] = THREE.MathUtils.degToRad(v);
    else if (kind === 'scale') {
      const clamped = Math.max(0.01, v);
      if (state.scaleLockXYZ) it.object3D.scale.set(clamped, clamped, clamped);
      else it.object3D.scale[ax] = clamped;
    }
    syncTransformInputs(it.object3D); updateEditOverlays(it); applyCameraNullTracking();
    if (state.autoKeyframe) insertKeyframeAtCurrentFrame(true);
    pushHistorySnapshot();
  });
  ['x', 'y', 'z'].forEach((ax) => { bindNum(`pos-${ax}`, ax, 'pos'); bindNum(`rot-${ax}`, ax, 'rot'); bindNum(`scale-${ax}`, ax, 'scale'); });

  document.getElementById('btn-lock-scale-xyz')?.addEventListener('click', (e) => {
    state.scaleLockXYZ = !state.scaleLockXYZ;
    e.currentTarget.classList.toggle('active', state.scaleLockXYZ);
    showToast(state.scaleLockXYZ ? 'Scale XYZ Locked (တစ်ပြိုင်နက်)' : 'Scale XYZ Unlocked');
  });

  document.getElementById('scale-uniform')?.addEventListener('input', (e) => {
    const it = getSelectedItem(), val = Math.max(0.01, parseFloat(e.target.value) || 1);
    document.getElementById('val-scale-uniform').textContent = val.toFixed(2);
    if (!it) return;
    if (state.scaleLockXYZ) it.object3D.scale.set(val, val, val);
    else {
      const curAvg = Math.max(0.01, (it.object3D.scale.x + it.object3D.scale.y + it.object3D.scale.z) / 3);
      it.object3D.scale.multiplyScalar(val / curAvg);
    }
    syncTransformInputs(it.object3D); updateEditOverlays(it);
  });
  document.getElementById('scale-uniform')?.addEventListener('change', () => {
    if (getSelectedItem()) {
      if (state.autoKeyframe) insertKeyframeAtCurrentFrame(true);
      pushHistorySnapshot();
    }
  });

  document.getElementById('btn-reset-pos')?.addEventListener('click', () => { const it = getSelectedItem(); if (it) { it.object3D.position.set(0, 0, 0); syncTransformInputs(it.object3D); applyCameraNullTracking(); if (state.autoKeyframe) insertKeyframeAtCurrentFrame(true); pushHistorySnapshot(); } });
  document.getElementById('btn-reset-rot')?.addEventListener('click', () => { const it = getSelectedItem(); if (it) { it.object3D.rotation.set(0, 0, 0); syncTransformInputs(it.object3D); if (state.autoKeyframe) insertKeyframeAtCurrentFrame(true); pushHistorySnapshot(); } });
  document.getElementById('btn-reset-scale')?.addEventListener('click', () => { const it = getSelectedItem(); if (it) { it.object3D.scale.set(1, 1, 1); syncTransformInputs(it.object3D); if (state.autoKeyframe) insertKeyframeAtCurrentFrame(true); pushHistorySnapshot(); } });

  document.getElementById('light-color')?.addEventListener('input', (e) => {
    const it = getSelectedItem();
    if (it?.type === 'light' && it.object3D.color) it.object3D.color.set(e.target.value);
  });
  document.getElementById('light-color')?.addEventListener('change', () => pushHistorySnapshot());
  document.getElementById('light-intensity')?.addEventListener('input', (e) => {
    const v = parseFloat(e.target.value);
    document.getElementById('val-light-intensity').textContent = v.toFixed(2);
    const it = getSelectedItem();
    if (it?.type === 'light') it.object3D.intensity = it.lightType === 'spot' ? v * 6 : v;
  });
  document.getElementById('light-intensity')?.addEventListener('change', () => pushHistorySnapshot());

  // 3D Modeling Bindings
  document.querySelectorAll('.select-level-btn').forEach((b) => {
    b.addEventListener('click', () => {
      if (!state.editMode) setEditMode(true);
      setSelectLevel(b.dataset.selectLevel);
    });
  });
  document.getElementById('btn-sel-grow')?.addEventListener('click', growSubElementSelection);
  document.getElementById('btn-sel-all')?.addEventListener('click', selectAllSubElements);
  document.getElementById('btn-sel-clear')?.addEventListener('click', clearSubElementSelection);

  document.getElementById('soft-select-radius')?.addEventListener('input', (e) => {
    state.softSelectRadius = parseFloat(e.target.value) || 0;
    document.getElementById('val-soft-radius').textContent = state.softSelectRadius.toFixed(2);
  });
  document.getElementById('model-op-amount')?.addEventListener('input', (e) => {
    state.modelOpAmount = parseFloat(e.target.value) || 0.2;
    document.getElementById('val-model-amount').textContent = state.modelOpAmount.toFixed(2);
  });
  document.getElementById('btn-model-extrude')?.addEventListener('click', extrudeSelectedFaces);
  document.getElementById('btn-model-inset')?.addEventListener('click', insetSelectedFaces);
  document.getElementById('btn-model-bevel')?.addEventListener('click', bevelSelectedElements);
  document.getElementById('btn-model-smooth-sel')?.addEventListener('click', smoothSelectedElements);
  document.getElementById('btn-model-mirror-x')?.addEventListener('click', mirrorMeshAcrossX);
  document.getElementById('btn-model-merge-center')?.addEventListener('click', mergeSelectedVerticesToCenter);

  // Sculpt & Mesh Ops Bindings
  document.querySelectorAll('.sculpt-brush-btn').forEach((b) => {
    b.addEventListener('click', () => {
      const mode = b.dataset.sculptBrush;
      setSculptBrush(state.sculptBrush === mode ? null : mode);
    });
  });
  document.getElementById('btn-sculpt-brush-off')?.addEventListener('click', () => setSculptBrush(null));
  document.getElementById('sculpt-radius')?.addEventListener('input', (e) => {
    state.sculptRadius = parseFloat(e.target.value);
    document.getElementById('val-sculpt-radius').textContent = state.sculptRadius.toFixed(2);
  });
  document.getElementById('sculpt-symmetry-x')?.addEventListener('change', (e) => {
    state.sculptSymmetryX = e.target.checked;
    showToast(state.sculptSymmetryX ? 'X Symmetry ON' : 'X Symmetry OFF');
  });

  document.getElementById('sculpt-strength')?.addEventListener('input', (e) => { state.sculptStrength = parseFloat(e.target.value); document.getElementById('val-sculpt-strength').textContent = state.sculptStrength.toFixed(2); });
  document.getElementById('btn-sculpt-inflate')?.addEventListener('click', () => applySculptOperation('inflate'));
  document.getElementById('btn-sculpt-pinch')?.addEventListener('click', () => applySculptOperation('pinch'));
  document.getElementById('btn-sculpt-noise')?.addEventListener('click', () => applySculptOperation('noise'));
  document.getElementById('btn-sculpt-twist')?.addEventListener('click', () => applySculptOperation('twist'));
  document.getElementById('btn-subdivide-mesh')?.addEventListener('click', subdivideSelectedMesh);
  document.getElementById('btn-extrude-faces')?.addEventListener('click', extrudePushSelectedMesh);
  document.getElementById('btn-flip-normals')?.addEventListener('click', flipSelectedNormals);
  document.getElementById('btn-reset-geometry')?.addEventListener('click', resetSelectedGeometry);

  // Material Bindings
  document.querySelectorAll('.mat-preset-btn').forEach((b) => b.addEventListener('click', () => applyMaterialPreset(b.dataset.matPreset)));
  const withMat = (fn) => { const m = getTargetMesh(getSelectedItem()); if (!m?.material) return; (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x && fn(x)); };
  document.getElementById('mat-color')?.addEventListener('input', (e) => withMat((m) => m.color?.set(e.target.value)));
  document.getElementById('mat-metalness')?.addEventListener('input', (e) => { const v = parseFloat(e.target.value); document.getElementById('val-mat-metalness').textContent = v.toFixed(2); withMat((m) => { m.metalness = v; }); });
  document.getElementById('mat-roughness')?.addEventListener('input', (e) => { const v = parseFloat(e.target.value); document.getElementById('val-mat-roughness').textContent = v.toFixed(2); withMat((m) => { m.roughness = v; }); });
  document.getElementById('mat-clearcoat')?.addEventListener('input', (e) => { const v = parseFloat(e.target.value); document.getElementById('val-mat-clearcoat').textContent = v.toFixed(2); withMat((m) => { m.clearcoat = v; }); });
  document.getElementById('mat-opacity')?.addEventListener('input', (e) => { const v = Math.max(0, Math.min(1, parseFloat(e.target.value))); document.getElementById('val-mat-opacity').textContent = v.toFixed(2); withMat((m) => { m.opacity = v; m.transparent = v < 0.999; m.needsUpdate = true; }); });
  document.getElementById('mat-emissive')?.addEventListener('input', (e) => withMat((m) => m.emissive?.set(e.target.value)));
  document.getElementById('mat-emissive-intensity')?.addEventListener('input', (e) => { const v = parseFloat(e.target.value); document.getElementById('val-mat-emissive-intensity').textContent = v.toFixed(2); withMat((m) => { m.emissiveIntensity = v; }); });
  document.getElementById('mat-wireframe')?.addEventListener('change', (e) => { withMat((m) => { m.wireframe = e.target.checked; }); pushHistorySnapshot(); });

  const bindTex = (bId, iId, slot) => { const inp = document.getElementById(iId); document.getElementById(bId)?.addEventListener('click', () => inp?.click()); inp?.addEventListener('change', (e) => { if (e.target.files?.[0]) applyImageTexture(e.target.files[0], slot); e.target.value = ''; }); };
  bindTex('btn-tex-map', 'input-tex-map', 'map'); bindTex('btn-tex-roughness', 'input-tex-roughness', 'roughnessMap'); bindTex('btn-tex-normal', 'input-tex-normal', 'normalMap');
  document.getElementById('input-uv-repeat')?.addEventListener('input', (e) => { const v = parseFloat(e.target.value) || 1; document.getElementById('val-uv-repeat').textContent = `${v.toFixed(2)}x`; state.uvRepeat.x = v; state.uvRepeat.y = v; updateAllTextureTransformsOnSelected(); });
  document.getElementById('btn-clear-textures')?.addEventListener('click', () => { withMat((m) => { ['map', 'roughnessMap', 'normalMap', 'emissiveMap'].forEach((k) => { if (m[k]?.dispose) m[k].dispose(); m[k] = null; }); m.needsUpdate = true; }); pushHistorySnapshot(); showToast('Cleared textures'); });

  // World & Camera Null Bindings
  document.getElementById('cam-target-select')?.addEventListener('change', (e) => {
    state.cameraTargetId = e.target.value || null;
    refreshCameraTargetUI();
    applyCameraNullTracking();
    renderSceneHierarchy();
  });
  document.getElementById('cam-track-enabled')?.addEventListener('change', (e) => {
    state.cameraTrackEnabled = e.target.checked;
    applyCameraNullTracking();
    renderSceneHierarchy();
  });
  document.getElementById('cam-null-visible')?.addEventListener('change', (e) => {
    const targetItem = getCameraTargetItem();
    if (targetItem && targetItem.object3D) {
      targetItem.object3D.visible = e.target.checked;
      if (state.selectedId === targetItem.id) syncGizmoAttachment();
      renderSceneHierarchy();
    }
  });
  document.getElementById('btn-select-cam-null')?.addEventListener('click', () => {
    if (state.cameraTargetId) selectItem(state.cameraTargetId);
    else showToast('Camera Target မရွေးရသေးပါ');
  });

  document.getElementById('world-bg-color')?.addEventListener('input', (e) => { if (!document.getElementById('world-hdri-bg')?.checked || !state.customEnvTexture) scene.background = new THREE.Color(e.target.value); });
  const hdriInp = document.getElementById('input-hdri-file');
  document.getElementById('btn-upload-hdri')?.addEventListener('click', () => hdriInp?.click());
  hdriInp?.addEventListener('change', (e) => { if (e.target.files?.[0]) handleHdriFile(e.target.files[0]); e.target.value = ''; });
  document.getElementById('btn-clear-hdri')?.addEventListener('click', () => { if (state.customEnvTexture && state.customEnvTexture !== defaultEnvTexture) state.customEnvTexture.dispose(); state.customEnvTexture = null; scene.environment = defaultEnvTexture; scene.background = new THREE.Color(document.getElementById('world-bg-color')?.value || '#0a0a0a'); pushHistorySnapshot(); });
  document.getElementById('world-hdri-bg')?.addEventListener('change', (e) => { scene.background = (e.target.checked && state.customEnvTexture) ? state.customEnvTexture : new THREE.Color(document.getElementById('world-bg-color')?.value || '#0a0a0a'); });
  document.getElementById('world-env-intensity')?.addEventListener('input', (e) => { const v = parseFloat(e.target.value); document.getElementById('val-env-intensity').textContent = v.toFixed(2); scene.environmentIntensity = v; });
  document.getElementById('world-exposure')?.addEventListener('input', (e) => { const v = parseFloat(e.target.value); document.getElementById('val-exposure').textContent = v.toFixed(2); renderer.toneMappingExposure = v; });
  document.getElementById('world-key-light')?.addEventListener('input', (e) => { const v = parseFloat(e.target.value); document.getElementById('val-key-light').textContent = v.toFixed(2); keyLight.intensity = v; });
  document.getElementById('world-ambient-light')?.addEventListener('input', (e) => { const v = parseFloat(e.target.value); document.getElementById('val-ambient-light').textContent = v.toFixed(2); ambientLight.intensity = v; });
  document.getElementById('world-cam-fov')?.addEventListener('input', (e) => { const v = parseFloat(e.target.value); document.getElementById('val-cam-fov').textContent = `${v}°`; camera.fov = v; camera.updateProjectionMatrix(); });

  // Timeline Bindings & Direct Scrubbing on Ruler + Lanes
  const kfMenu = document.getElementById('kf-dropdown-menu');
  const kfDdBtn = document.getElementById('btn-kf-dropdown');
  kfDdBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const rect = kfDdBtn.getBoundingClientRect();
    kfMenu.style.right = `${Math.max(10, window.innerWidth - rect.right)}px`;
    kfMenu.classList.toggle('open');
  });
  window.addEventListener('click', () => kfMenu?.classList.remove('open'));
  kfMenu?.addEventListener('click', (e) => e.stopPropagation());

  document.getElementById('keyframe-track-stage')?.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.kf-marker')) return;
    if (e.target.closest('#anim-scrubber')) return;
    state.isPlaying = false;
    const icon = document.getElementById('anim-play-icon');
    const lbl = document.getElementById('anim-play-label');
    if (icon) icon.textContent = '▶';
    if (lbl) lbl.textContent = 'Play';
    state.isScrubbingTimeline = true;
    setTimelineFrame(getFrameFromClientX(e.clientX));
  });

  document.getElementById('btn-anim-rewind')?.addEventListener('click', () => { state.isPlaying = false; setTimelineFrame(0); });
  document.getElementById('btn-prev-key')?.addEventListener('click', () => jumpToNeighborKeyframe(-1));
  document.getElementById('btn-next-key')?.addEventListener('click', () => jumpToNeighborKeyframe(1));
  document.getElementById('btn-anim-play')?.addEventListener('click', togglePlayback);
  document.getElementById('btn-anim-loop')?.addEventListener('click', (e) => {
    state.loopPlayback = !state.loopPlayback;
    e.currentTarget.classList.toggle('active', state.loopPlayback);
    showToast(state.loopPlayback ? 'Loop Playback ON' : 'Loop Playback OFF');
  });
  document.getElementById('btn-auto-key')?.addEventListener('click', (e) => {
    state.autoKeyframe = !state.autoKeyframe;
    e.currentTarget.classList.toggle('active', state.autoKeyframe);
    showToast(state.autoKeyframe ? 'Auto Keyframe ON' : 'Auto Keyframe OFF');
  });

  document.getElementById('anim-total-frames')?.addEventListener('change', (e) => {
    state.totalFrames = Math.max(10, Math.min(2000, parseInt(e.target.value, 10) || 120));
    e.target.value = String(state.totalFrames);
    if (state.currentFrame > state.totalFrames) setTimelineFrame(state.totalFrames);
    renderKeyframeTrack();
  });
  document.getElementById('anim-fps')?.addEventListener('change', (e) => { state.fps = Math.max(1, Math.min(120, parseInt(e.target.value, 10) || 24)); });
  document.getElementById('anim-easing')?.addEventListener('change', (e) => { state.easing = e.target.value; setTimelineFrame(state.currentFrame); });

  document.getElementById('btn-keyframe-add')?.addEventListener('click', () => insertKeyframeAtCurrentFrame(false));
  document.getElementById('btn-keyframe-cam')?.addEventListener('click', insertCameraKeyframeAtCurrentFrame);
  document.getElementById('btn-add-cam-key')?.addEventListener('click', insertCameraKeyframeAtCurrentFrame);
  document.getElementById('btn-key-all')?.addEventListener('click', () => { insertKeyframeAtCurrentFrame(true); insertCameraKeyframeAtCurrentFrame(); });

  document.getElementById('dd-copy-key')?.addEventListener('click', () => { copyKeyframeAtCurrentFrame(); kfMenu?.classList.remove('open'); });
  document.getElementById('dd-paste-key')?.addEventListener('click', () => { pasteKeyframeAtCurrentFrame(); kfMenu?.classList.remove('open'); });
  document.getElementById('dd-key-all')?.addEventListener('click', () => { insertKeyframeAtCurrentFrame(true); insertCameraKeyframeAtCurrentFrame(); kfMenu?.classList.remove('open'); });
  document.getElementById('dd-track-scope')?.addEventListener('click', () => {
    state.trackShowAllObjects = !state.trackShowAllObjects;
    renderKeyframeTrack();
    showToast(state.trackShowAllObjects ? 'Showing All Object Keys' : 'Showing Selected Object Keys');
  });
  document.getElementById('dd-clear-selected-keys')?.addEventListener('click', () => { clearSelectedItemKeyframes(); kfMenu?.classList.remove('open'); });
  document.getElementById('dd-delete-key')?.addEventListener('click', () => { deleteKeyframeAtCurrentFrame(); kfMenu?.classList.remove('open'); });

  window.addEventListener('pointermove', (e) => {
    if (state.activeResizer) {
      const ar = state.activeResizer;
      if (ar.type === 'left') {
        state.layout.leftWidth = Math.max(200, Math.min(window.innerWidth * 0.45, ar.startW + (e.clientX - ar.startX)));
      } else if (ar.type === 'right') {
        state.layout.rightWidth = Math.max(240, Math.min(window.innerWidth * 0.45, ar.startW - (e.clientX - ar.startX)));
      } else if (ar.type === 'timeline') {
        state.layout.timelineHeight = Math.max(92, Math.min(window.innerHeight * 0.55, ar.startH - (e.clientY - ar.startY)));
      }
      applyLayoutSizes();
      return;
    }

    if (state.isScrubbingTimeline) {
      setTimelineFrame(getFrameFromClientX(e.clientX));
      return;
    }

    if (state.modalTransform) { updateModalTransform(e.clientX, e.clientY); return; }

    if (state.sculptBrush) {
      updateSculptBrushCursor(e.clientX, e.clientY);
      if (activeSculptStroke) {
        const res = raycastSelectedMesh(e.clientX, e.clientY);
        if (res && res.mesh === activeSculptStroke.mesh) {
          const localPt = res.mesh.worldToLocal(res.hit.point.clone());
          const worldNorm = res.hit.face ? res.hit.face.normal.clone().transformDirection(res.mesh.matrixWorld).normalize() : new THREE.Vector3(0, 1, 0);
          const localNorm = res.mesh.worldToLocal(res.hit.point.clone().add(worldNorm)).sub(localPt).normalize();
          const deltaLocal = activeSculptStroke.lastLocalPt ? localPt.clone().sub(activeSculptStroke.lastLocalPt) : new THREE.Vector3();
          applyBrushStrokeAtPoint(res.mesh, localPt, localNorm, deltaLocal);
          activeSculptStroke.lastLocalPt = localPt;
        }
      }
      return;
    }

    const lc = document.getElementById('track-lanes-canvas');
    if (state.draggingMarker && lc) {
      const newFrame = getFrameFromClientX(e.clientX);
      const dm = state.draggingMarker;
      if (newFrame === dm.fromFrame) return;
      if (dm.kind === 'object') {
        const list = state.keyframes[dm.itemId] || [];
        const idx = list.findIndex((k) => k.frame === dm.fromFrame);
        if (idx >= 0) { list[idx].frame = newFrame; list.sort((a, b) => a.frame - b.frame); dm.fromFrame = newFrame; renderKeyframeTrack(); setTimelineFrame(newFrame); }
      } else if (dm.kind === 'camera') {
        const idx = state.cameraKeyframes.findIndex((k) => k.frame === dm.fromFrame);
        if (idx >= 0) { state.cameraKeyframes[idx].frame = newFrame; state.cameraKeyframes.sort((a, b) => a.frame - b.frame); dm.fromFrame = newFrame; updateCameraPathCurve(); renderKeyframeTrack(); setTimelineFrame(newFrame); }
      }
    }
  });

  window.addEventListener('pointerup', () => {
    if (state.activeResizer) {
      document.querySelectorAll('.panel-resizer.resizing').forEach((el) => el.classList.remove('resizing'));
      state.activeResizer = null;
      pushHistorySnapshot();
    }
    if (state.isScrubbingTimeline) {
      state.isScrubbingTimeline = false;
    }
    if (activeSculptStroke) {
      activeSculptStroke = null;
      pushHistorySnapshot();
    }
    if (state.draggingMarker) { state.draggingMarker = null; pushHistorySnapshot(); }
  });

  const expModal = document.getElementById('export-modal');
  document.getElementById('btn-open-export')?.addEventListener('click', () => { refreshExportModalText(); expModal?.classList.add('active'); });
  document.getElementById('btn-close-export')?.addEventListener('click', () => expModal?.classList.remove('active'));
  document.getElementById('export-tab-html')?.addEventListener('click', (e) => { state.activeExportTab = 'html'; e.target.classList.add('active'); document.getElementById('export-tab-js')?.classList.remove('active'); refreshExportModalText(); });
  document.getElementById('export-tab-js')?.addEventListener('click', (e) => { state.activeExportTab = 'js'; e.target.classList.add('active'); document.getElementById('export-tab-html')?.classList.remove('active'); refreshExportModalText(); });
  document.getElementById('btn-copy-export')?.addEventListener('click', async () => { const a = document.getElementById('export-code-area'); if (a) { await navigator.clipboard.writeText(a.value); showToast('Copied code'); } });
  document.getElementById('btn-download-export')?.addEventListener('click', () => { if (state.activeExportTab === 'html') downloadFile('scene-viewer.html', generateStandaloneHTML(), 'text/html'); else downloadFile('scene-threejs.js', generateVanillaThreeCode(), 'text/javascript'); });

  const kidsPanel = document.getElementById('kids-learning-panel');
  document.getElementById('btn-kids-mode')?.addEventListener('click', () => kidsPanel?.classList.toggle('active'));
  document.getElementById('kids-panel-close')?.addEventListener('click', () => kidsPanel?.classList.remove('active'));
  document.querySelectorAll('[data-kids-shape]').forEach((b) => b.addEventListener('click', () => addPrimitiveObject(b.dataset.kidsShape)));
  document.querySelectorAll('[data-kids-color]').forEach((b) => b.addEventListener('click', () => { const m = getTargetMesh(getSelectedItem()); if (m?.material?.color) { m.material.color.set(b.dataset.kidsColor); syncInspectorFromObject(getSelectedItem()); } }));

  const lessons = [
    { title: 'Build a little robot!', text: 'Add a cube for the body, a sphere for the head, then pick bright colors.' },
    { title: '3D Vertex & Face Modeling!', text: 'Press Tab for Edit Mode, pick Vertex or Face, and use Extrude or Gizmo arrows!' },
    { title: 'Camera Null Tracking!', text: 'Add a Camera Null, turn on Track Target in World & Cam, and move the Null!' }
  ];
  let lIdx = 0;
  const syncLesson = () => { document.getElementById('kids-lesson-title').textContent = lessons[lIdx].title; document.getElementById('kids-lesson-text').textContent = lessons[lIdx].text; document.getElementById('kids-lesson-progress').textContent = `${lIdx + 1} / ${lessons.length}`; };
  document.getElementById('kids-lesson-prev')?.addEventListener('click', () => { lIdx = (lIdx - 1 + lessons.length) % lessons.length; syncLesson(); });
  document.getElementById('kids-lesson-next')?.addEventListener('click', () => { lIdx = (lIdx + 1) % lessons.length; syncLesson(); });

  const dropEl = document.getElementById('drop-overlay');
  let depth = 0;
  viewportContainer.addEventListener('dragenter', (e) => { e.preventDefault(); depth++; dropEl?.classList.add('active'); });
  viewportContainer.addEventListener('dragover', (e) => e.preventDefault());
  viewportContainer.addEventListener('dragleave', (e) => { e.preventDefault(); depth = Math.max(0, depth - 1); if (!depth) dropEl?.classList.remove('active'); });
  viewportContainer.addEventListener('drop', (e) => {
    e.preventDefault(); depth = 0; dropEl?.classList.remove('active');
    Array.from(e.dataTransfer?.files || []).forEach((f) => {
      const ext = (f.name.split('.').pop() || '').toLowerCase();
      if (['glb', 'gltf', 'obj', 'fbx'].includes(ext)) handleModelFile(f);
      else if (['hdr', 'exr'].includes(ext)) handleHdriFile(f);
      else if (f.type.startsWith('image/')) applyImageTexture(f, 'map');
    });
  });

  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let downPos = { x: 0, y: 0 };
  renderer.domElement.addEventListener('pointerdown', (e) => {
    downPos = { x: e.clientX, y: e.clientY };
    if (state.modalTransform && e.button === 0) { e.stopPropagation(); finishModalTransform(true); return; }

    if (state.sculptBrush && e.button === 0) {
      const res = raycastSelectedMesh(e.clientX, e.clientY);
      if (res) {
        const localPt = res.mesh.worldToLocal(res.hit.point.clone());
        const worldNorm = res.hit.face ? res.hit.face.normal.clone().transformDirection(res.mesh.matrixWorld).normalize() : new THREE.Vector3(0, 1, 0);
        const localNorm = res.mesh.worldToLocal(res.hit.point.clone().add(worldNorm)).sub(localPt).normalize();
        activeSculptStroke = { mesh: res.mesh, lastLocalPt: localPt };
        applyBrushStrokeAtPoint(res.mesh, localPt, localNorm, null);
      }
    }
  });

  renderer.domElement.addEventListener('pointerup', (e) => {
    if (activeSculptStroke) return;
    if (state.modalTransform || e.button !== 0 || transformControls.dragging) return;
    if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 5) return;

    const rect = renderer.domElement.getBoundingClientRect();
    ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);

    if (state.editMode && !state.sculptBrush) {
      const item = getSelectedItem();
      const mesh = getTargetMesh(item);
      if (mesh && mesh.geometry) {
        const hits = raycaster.intersectObject(mesh, false);
        if (hits.length > 0) {
          const hit = hits[0];
          const pos = mesh.geometry.getAttribute('position');
          const multi = e.shiftKey;

          if (state.selectLevel === 'face' && typeof hit.faceIndex === 'number') {
            if (multi) {
              const idx = state.selectedFaces.indexOf(hit.faceIndex);
              if (idx >= 0) state.selectedFaces.splice(idx, 1);
              else state.selectedFaces.push(hit.faceIndex);
            } else {
              state.selectedFaces = [hit.faceIndex];
            }
          } else if (hit.face) {
            mesh.updateWorldMatrix(true, false);
            const candidates = [hit.face.a, hit.face.b, hit.face.c];
            let bestVert = candidates[0], bestDist = Infinity;
            const tmp = new THREE.Vector3();
            candidates.forEach((vi) => {
              tmp.fromBufferAttribute(pos, vi).applyMatrix4(mesh.matrixWorld);
              const d = tmp.distanceTo(hit.point);
              if (d < bestDist) { bestDist = d; bestVert = vi; }
            });

            if (state.selectLevel === 'loop') {
              const targetY = pos.getY(bestVert);
              const ring = [];
              for (let i = 0; i < pos.count; i++) {
                if (Math.abs(pos.getY(i) - targetY) < 0.04) ring.push(i);
              }
              state.selectedVertices = multi ? Array.from(new Set([...state.selectedVertices, ...ring])) : ring;
            } else {
              const group = getCoincidentGroup(pos, bestVert);
              if (multi) {
                const already = group.some((g) => state.selectedVertices.includes(g));
                if (already) state.selectedVertices = state.selectedVertices.filter((v) => !group.includes(v));
                else state.selectedVertices.push(...group);
              } else {
                state.selectedVertices = group;
              }
            }
          }
          updateSelectionStatsUI();
          syncGizmoAttachment();
          updateEditOverlays(item);
          return;
        }
      }
    }

    const selectableObjs = state.items.filter((i) => i.object3D.visible).map((i) => i.object3D);
    const hits = raycaster.intersectObjects(selectableObjs, true);
    if (hits.length > 0) {
      let obj = hits[0].object; const hitMeshUuid = obj.isMesh ? obj.uuid : null; let matched = null;
      while (obj) { matched = state.items.find((it) => it.object3D === obj); if (matched) break; obj = obj.parent; }
      if (matched) selectItem(matched.id, hitMeshUuid);
    }
  });

  window.addEventListener('keydown', (e) => {
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    const key = e.key.toLowerCase();
    if (state.modalTransform) {
      if (key === 'escape') { e.preventDefault(); finishModalTransform(false); }
      else if (key === 'enter') { e.preventDefault(); finishModalTransform(true); }
      else if (['x', 'y', 'z'].includes(key)) { e.preventDefault(); state.modalTransform.axis = state.modalTransform.axis === key ? null : key; }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && key === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if ((e.ctrlKey || e.metaKey) && key === 'y') { e.preventDefault(); redo(); return; }
    if ((e.ctrlKey || e.metaKey) && key === 'd') { e.preventDefault(); duplicateSelectedItem(); return; }
    if (e.shiftKey && key === 'a') { e.preventDefault(); addPrimitiveObject('box'); return; }
    if (e.altKey && key === 'e') { e.preventDefault(); extrudeSelectedFaces(); return; }
    if (key === 'tab') { e.preventDefault(); setEditMode(!state.editMode); return; }

    if (state.editMode) {
      if (key === '1') { setSelectLevel('vertex'); return; }
      if (key === '2') { setSelectLevel('face'); return; }
      if (key === '3') { setSelectLevel('loop'); return; }
      if (key === 'a') { e.preventDefault(); selectAllSubElements(); return; }
    }

    if (key === 'w') setTool('translate');
    else if (key === 'e') setTool('rotate');
    else if (key === 'r') setTool('scale');
    else if (key === 'g') startModalTransform('translate', downPos.x || window.innerWidth * 0.5, downPos.y || window.innerHeight * 0.5);
    else if (key === 's') startModalTransform('scale', downPos.x || window.innerWidth * 0.5, downPos.y || window.innerHeight * 0.5);
    else if (key === 'f') focusSelectedItem();
    else if (key === 'i') insertKeyframeAtCurrentFrame(false);
    else if (key === 'c') insertCameraKeyframeAtCurrentFrame();
    else if (e.key === '[') jumpToNeighborKeyframe(-1);
    else if (e.key === ']') jumpToNeighborKeyframe(1);
    else if (e.code === 'Space') { e.preventDefault(); togglePlayback(); }
    else if (key === 'delete' || key === 'backspace') {
      if (e.shiftKey) deleteKeyframeAtCurrentFrame();
      else deleteSelectedItem();
    }
  });

  new ResizeObserver(() => {
    const w = Math.max(1, viewportContainer.clientWidth), h = Math.max(1, viewportContainer.clientHeight);
    camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h, false);
  }).observe(viewportContainer);
}

let lastTime = performance.now(), acc = 0;
function animate(now = performance.now()) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.1, (now - lastTime) / 1000); lastTime = now;
  for (const it of state.items) { if (it.mixer) it.mixer.update(dt); }
  if (state.isPlaying) {
    acc += dt; const step = 1 / Math.max(1, state.fps);
    while (acc >= step) {
      acc -= step;
      if (state.currentFrame + 1 > state.totalFrames) {
        if (state.loopPlayback) setTimelineFrame(0);
        else { state.isPlaying = false; document.getElementById('anim-play-icon').textContent = '▶'; document.getElementById('anim-play-label').textContent = 'Play'; break; }
      } else {
        setTimelineFrame(state.currentFrame + 1);
      }
    }
  }
  if (state.turntable) {
    const obj = getSelectedItem()?.object3D;
    if (obj) { obj.rotation.y += dt * 0.85; syncTransformInputs(obj); updateEditOverlays(getSelectedItem()); }
    else orbitControls.autoRotate = true;
  } else orbitControls.autoRotate = false;

  applyCameraNullTracking();
  orbitControls.update();
  renderer.render(scene, camera);
}

function init() {
  applyLayoutSizes();
  bindUIEvents();
  const camNull = addNullObject({ name: 'Cam Null', position: [0, 1.35, 0], skipHistory: true });
  state.cameraTargetId = camNull.id;

  const hero = addPrimitiveObject('torusknot', { name: 'Hero Knot', radius: 0.9, height: 0.9, segments: 48, color: '#EE1C4B', position: [0, 1.35, 0], skipHistory: true });
  state.keyframes[hero.id] = [
    { frame: 0, pos: [0, 1.35, 0], rot: [0, 0, 0], scale: [1, 1, 1] },
    { frame: 60, pos: [0, 1.65, 0], rot: [0.4, Math.PI, 0.2], scale: [1.06, 1.06, 1.06] },
    { frame: 120, pos: [0, 1.35, 0], rot: [0, Math.PI * 2, 0], scale: [1, 1, 1] }
  ];
  state.cameraKeyframes = [
    { frame: 0, pos: [4.5, 3.4, 5.5], target: [0, 1.35, 0], fov: 45 },
    { frame: 60, pos: [-4.2, 3.8, 4.8], target: [0, 1.35, 0], fov: 40 },
    { frame: 120, pos: [4.5, 3.4, 5.5], target: [0, 1.35, 0], fov: 45 }
  ];

  selectItem(hero.id);
  refreshCameraTargetUI();
  applyCameraNullTracking();
  updateCameraPathCurve();
  renderKeyframeTrack();
  pushHistorySnapshot();
  animate();
}

init();
