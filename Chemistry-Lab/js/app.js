import { ELEMENTS, CATEGORY_META, getShellLabel, evaluateNuclideStability, isRadioactiveElement } from './elements.js';
import { AtomLab3D } from './atom-lab.js';

const periodicGrid = document.getElementById('periodicGrid');
const periodicCard = document.querySelector('.periodic-lab-card');
const periodicModalBackdrop = document.getElementById('periodicModalBackdrop');
const openPeriodicModalBtn = document.getElementById('openPeriodicModalBtn');
const closePeriodicModalBtn = document.getElementById('closePeriodicModalBtn');
const inspectorDrawer = document.getElementById('inspectorDrawer');
const toggleInspectorDrawerBtn = document.getElementById('toggleInspectorDrawerBtn');
const closeInspectorDrawerBtn = document.getElementById('closeInspectorDrawerBtn');
const scene3dHud = document.getElementById('scene3dHud');
const toggleHudBtn = document.getElementById('toggleHudBtn');

const canvasContainer = document.getElementById('canvasContainer');
const atomCanvas = document.getElementById('atomCanvas');
const hoverTooltip = document.getElementById('atomHoverTip');
const themeToggleBtn = document.getElementById('theme-toggle');
const langToggleBtn = document.getElementById('lang-toggle');
const inspectorEl = document.getElementById('elementInspectorCard');
const statusEl = document.getElementById('atomStatusOut');

let currentLang = localStorage.getItem('portfolio-lang') === 'mm' ? 'mm' : 'en';
let selectedElement = ELEMENTS.find((el) => el.z === 6) || ELEMENTS[0];

const I18N = {
  en: {
    home: 'HeinPop',
    openTable: 'Periodic Table',
    closeTable: 'Close',
    inspector: 'Element Info',
    controls: 'Controls',
    tagline: 'HeinPop-Lab · Atomic Structure & Periodic Table',
    title: 'Periodic Table (118 Elements)',
    subtitle: 'Select an element tile to launch it in the 3D scene.',
    gridHint: 'Click any element tile to update the 3D simulation immediately.',
    photonLabel: 'Photon (hν)',
    firePhoton: 'Fire',
    particleLabel: 'Particle (α, e⁻, n⁰)',
    fireParticle: 'Fire',
    decayLabel: 'Decay & Fission',
    triggerDecay: 'Trigger',
    autoDecay: 'Auto Decay',
    tempLabel: 'Temp:',
    shells: 'Shells',
    nucleons: 'Nucleons',
    trails: 'Trails',
    hover3D: '3D Hover',
    stateTitle: 'Element & Nuclide Details',
    pause: 'Pause',
    resume: 'Resume',
    reset: 'Reset',
    backLab: 'Back to Main-Lab',
    legend: {
      nonmetal: 'Nonmetal',
      noble: 'Noble Gas',
      alkali: 'Alkali Metal',
      alkaline: 'Alkaline Earth',
      metalloid: 'Metalloid',
      metal: 'Metal',
      radioactive: 'Radioactive'
    }
  },
  mm: {
    home: 'HeinPop',
    openTable: 'Periodic Table',
    closeTable: 'ပိတ်မည်',
    inspector: 'ဒြပ်စင်အချက်အလက်',
    controls: 'ထိန်းချုပ်ခလုတ်များ',
    tagline: 'HeinPop-Lab · အက်တမ်ဖွဲ့စည်းပုံ နှင့် ဒြပ်စင်အလှည့်ကျဇယား',
    title: 'Periodic Table (ဒြပ်စင် ၁၁၈ မျိုး)',
    subtitle: 'ဒြပ်စင်ကွက်ကို နှိပ်၍ 3D တွင် ချက်ချင်းပြောင်းလဲကြည့်ရှုပါ။',
    gridHint: 'မည်သည့်ဒြပ်စင်ကွက်ကိုမဆို နှိပ်ပြီး 3D Atom ကို ပြောင်းလဲနိုင်ပါသည်။',
    photonLabel: 'Photon (hν)',
    firePhoton: 'ပစ်မည်',
    particleLabel: 'အမှုန် (α, e⁻, n⁰)',
    fireParticle: 'ပစ်မည်',
    decayLabel: 'Decay & Fission',
    triggerDecay: 'ဖြစ်စေမည်',
    autoDecay: 'Auto Decay',
    tempLabel: 'အပူချိန်:',
    shells: 'Shells',
    nucleons: 'Nucleons',
    trails: 'Trails',
    hover3D: '3D Hover',
    stateTitle: 'ဒြပ်စင်နှင့် Nuclide အသေးစိတ်',
    pause: 'ခေတ္တရပ်မည်',
    resume: 'ဆက်သွားမည်',
    reset: 'မူလအတိုင်း ပြန်စရန်',
    backLab: 'ပင်မစမ်းသပ်ခန်းများသို့ပြန်ရန်',
    legend: {
      nonmetal: 'အသတ္တု',
      noble: 'နိုဘယ်လ်ဓာတ်ငွေ့',
      alkali: 'အယ်လ်ကာလီ သတ္တု',
      alkaline: 'အယ်လ်ကာလိုင်းမြေ သတ္တု',
      metalloid: 'သတ္တုတု',
      metal: 'သတ္တု',
      radioactive: 'ရေဒီယိုသတ္တိကြွ'
    }
  }
};

function syncBodyThemeClass() {
  const isLight = document.body.classList.contains('light-theme') || document.documentElement.classList.contains('light-theme');
  document.body.classList.toggle('light-theme', isLight);
  document.body.classList.toggle('dark-theme', !isLight);
  if (typeof lab3D !== 'undefined') lab3D.syncThemeColors();
}

window.ELEMENTS = ELEMENTS;
const lab3D = new AtomLab3D(atomCanvas, hoverTooltip, (statusText) => {
  if (statusEl) statusEl.textContent = statusText;
  refreshReadouts();
});

function syncDrawerBounds() {
  if (!inspectorDrawer) return;
  const isHudVisible = scene3dHud && !scene3dHud.classList.contains('hud-collapsed');
  const hudRect = isHudVisible ? scene3dHud.getBoundingClientRect() : null;
  if (window.innerWidth <= 768) {
    inspectorDrawer.style.bottom = hudRect ? `${Math.max(12, window.innerHeight - hudRect.top + 8)}px` : '12px';
  } else {
    inspectorDrawer.style.bottom = hudRect ? `${Math.max(24, window.innerHeight - hudRect.top + 10)}px` : '20px';
  }
}

function setPeriodicModalOpen(isOpen) {
  if (!periodicModalBackdrop) return;
  periodicModalBackdrop.hidden = !isOpen;
  periodicModalBackdrop.style.display = isOpen ? 'flex' : 'none';
  canvasContainer?.classList.toggle('scene-blurred-mode', isOpen);
}

openPeriodicModalBtn?.addEventListener('click', () => setPeriodicModalOpen(true));
closePeriodicModalBtn?.addEventListener('click', () => setPeriodicModalOpen(false));
periodicModalBackdrop?.addEventListener('click', (e) => {
  if (e.target === periodicModalBackdrop) setPeriodicModalOpen(false);
});

function setInspectorOpen(isOpen) {
  if (!inspectorDrawer) return;
  inspectorDrawer.hidden = !isOpen;
  if (isOpen) syncDrawerBounds();
}

toggleInspectorDrawerBtn?.addEventListener('click', () => {
  setInspectorOpen(inspectorDrawer ? inspectorDrawer.hidden : true);
});
closeInspectorDrawerBtn?.addEventListener('click', () => setInspectorOpen(false));

toggleHudBtn?.addEventListener('click', () => {
  scene3dHud?.classList.toggle('hud-collapsed');
  syncDrawerBounds();
  setTimeout(() => lab3D.resize(), 60);
});

window.addEventListener('resize', () => {
  syncDrawerBounds();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (periodicModalBackdrop && !periodicModalBackdrop.hidden) {
      setPeriodicModalOpen(false);
    } else if (inspectorDrawer && !inspectorDrawer.hidden) {
      setInspectorOpen(false);
    }
  }
});

function applyLanguage(lang) {
  currentLang = lang === 'mm' ? 'mm' : 'en';
  localStorage.setItem('portfolio-lang', currentLang);
  lab3D.setLang(currentLang);
  const t = I18N[currentLang];

  if (langToggleBtn) {
    const span = langToggleBtn.querySelector('.lang-text');
    if (span) span.textContent = currentLang === 'mm' ? 'EN' : 'MM';
  }

  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setText('btnHomeText', t.home);
  setText('btnOpenTableText', t.openTable);
  setText('btnCloseTableText', t.closeTable);
  setText('btnInspectorText', t.inspector);
  setText('btnControlsText', t.controls);
  setText('labTagline', t.tagline);
  setText('periodicModalTitle', t.title);
  setText('labSubtitle', t.subtitle);
  setText('gridHintText', t.gridHint);
  setText('photonLabel', t.photonLabel);
  setText('firePhotonBtn', t.firePhoton);
  setText('particleLabel', t.particleLabel);
  setText('fireParticleBtn', t.fireParticle);
  setText('decayLabel', t.decayLabel);
  setText('triggerDecayBtn', t.triggerDecay);
  setText('lblAutoDecay', t.autoDecay);
  setText('tempLabelPrefix', t.tempLabel);
  setText('lblShells', t.shells);
  setText('lblNucleons', t.nucleons);
  setText('lblTrails', t.trails);
  setText('lblHover3D', t.hover3D);
  setText('stateHeading', t.stateTitle);
  setText('resetSim', t.reset);
  setText('backLabBtn', t.backLab);

  const pauseBtn = document.getElementById('pauseAtomBtn');
  if (pauseBtn) pauseBtn.textContent = lab3D.isPaused ? t.resume : t.pause;

  Object.entries(t.legend).forEach(([key, label]) => {
    setText(`leg-${key}`, label);
  });

  updateParticleNote();
  rebuildPeriodicGrid();
  refreshReadouts();
  syncDrawerBounds();
}

themeToggleBtn?.addEventListener('click', () => {
  setTimeout(syncBodyThemeClass, 20);
});

langToggleBtn?.addEventListener('click', () => {
  applyLanguage(currentLang === 'en' ? 'mm' : 'en');
});

function renderElementInspector(el) {
  if (!inspectorEl || !el) return;
  const activeZ = lab3D.getActiveProtons();
  const activeN = lab3D.getActiveNeutrons();
  const activeE = lab3D.getActiveElectrons();
  const activeA = lab3D.getActiveMassNumber();
  const charge = lab3D.getChargeLabel();
  const stab = evaluateNuclideStability(activeZ, activeN, currentLang);
  const shells = lab3D.computeShellDistribution(activeE);
  const catMeta = CATEGORY_META[el.cat] || { en: el.cat, mm: el.cat, descEn: '', descMm: '' };
  const isRadio = isRadioactiveElement(el) || !stab.stable;

  const displayName = currentLang === 'mm' ? `${el.nameMm} (${el.name})` : el.name;
  const catLabel = currentLang === 'mm' ? catMeta.mm : catMeta.en;
  const catDesc = currentLang === 'mm' ? catMeta.descMm : catMeta.descEn;
  const summaryText = currentLang === 'mm' ? el.summaryMm : el.summaryEn;
  const radioBadge = isRadio
    ? (currentLang === 'mm' ? ' · ☢ ရေဒီယိုသတ္တိကြွ' : ' · ☢ Radioactive')
    : '';

  const shellBadges = shells
    .map((cnt, idx) => `<span class="inspector-shell-chip">${getShellLabel(idx, el.subshells, currentLang)}: <strong>${cnt} e⁻</strong></span>`)
    .join('');

  inspectorEl.innerHTML = `
    <div class="inspector-head">
      <div class="inspector-identity">
        <div class="inspector-sym cat-accent-${el.cat}">${el.sym}</div>
        <div>
          <h3>${displayName} <span class="inspector-sub">(${el.sym}-${activeA})</span></h3>
          <p>
            Z = <strong>${el.z}</strong> · Period ${el.period}, Group ${el.group} ·
            <span class="inspector-cat-badge cat-badge-${el.cat}">${catLabel}</span>
          </p>
        </div>
      </div>
      <div class="inspector-charge ${isRadio ? 'toxic-badge' : ''}">${charge} · ${stab.status}${radioBadge}</div>
    </div>

    <div class="inspector-stats">
      <div class="inspector-stat"><span>p⁺</span><strong>${activeZ} <small>(base ${el.z})</small></strong></div>
      <div class="inspector-stat"><span>n⁰</span><strong>${activeN} <small>(base ${el.n})</small></strong></div>
      <div class="inspector-stat"><span>e⁻</span><strong>${activeE} <small>(base ${el.z})</small></strong></div>
      <div class="inspector-stat"><span>Mass (A)</span><strong>${activeA} u <small>(std ${el.mass})</small></strong></div>
      <div class="inspector-stat"><span>Valence e⁻</span><strong>${el.valence}</strong></div>
    </div>

    <div class="inspector-details-grid">
      <div class="inspector-detail-box">
        <strong>Electron Configuration</strong>
        <p>${el.fullConfig}</p>
      </div>
      <div class="inspector-detail-box">
        <strong>Category Profile</strong>
        <p>${catDesc}</p>
      </div>
    </div>

    <div class="inspector-shells-row">
      <span class="inspector-label">Active Shells:</span>
      <div class="inspector-shell-chips">${shellBadges}</div>
    </div>

    <p class="inspector-summary">${summaryText} <strong>Nuclide Stability:</strong> ${stab.note}</p>
    <div style="margin-top:0.85rem;">
      <a href="detail.html?z=${el.z}" class="dock-action-btn primary" style="text-decoration:none;">
        ${currentLang === 'mm' ? 'အပြည့်အစုံ ကြည့်ရန် →' : 'Open Full Element Sheet →'}
      </a>
    </div>
  `;
}

function refreshReadouts() {
  const z = lab3D.getActiveProtons();
  const n = lab3D.getActiveNeutrons();
  const eCount = lab3D.getActiveElectrons();
  const a = lab3D.getActiveMassNumber();
  const charge = lab3D.getChargeLabel();
  const shells = lab3D.computeShellDistribution(eCount);

  const matchedEl = ELEMENTS.find((el) => el.z === z);
  if (matchedEl && matchedEl.z !== selectedElement.z) {
    selectedElement = matchedEl;
    document.querySelectorAll('.el-tile').forEach((tile) => {
      tile.classList.toggle('active', Number(tile.dataset.z) === matchedEl.z);
    });
    if (periodicCard) {
      periodicCard.classList.toggle('is-radioactive', isRadioactiveElement(matchedEl));
    }
  }

  const elTitle = currentLang === 'mm'
    ? `${selectedElement.nameMm}-${a} (${selectedElement.sym})`
    : `${selectedElement.name}-${a} (${selectedElement.sym})`;

  const elOut = document.getElementById('elNameOut');
  const nucOut = document.getElementById('nucCountOut');
  const shellOut = document.getElementById('shellConfigOut');
  if (elOut) elOut.textContent = elTitle;
  if (nucOut) nucOut.textContent = `p⁺=${z}, n⁰=${n}, e⁻=${eCount} (${charge})`;
  if (shellOut) shellOut.textContent = shells.join(', ');
  renderElementInspector(selectedElement);
}

function selectElement(el, syncLab = true, closeModalAfter = false) {
  selectedElement = el;
  const isRadio = isRadioactiveElement(el);
  if (periodicCard) {
    periodicCard.classList.toggle('is-radioactive', isRadio);
  }
  document.querySelectorAll('.el-tile').forEach((tile) => {
    tile.classList.toggle('active', Number(tile.dataset.z) === el.z);
  });
  if (syncLab) {
    lab3D.setElement(el);
    lab3D.setToxicMode(isRadio);
  }
  refreshReadouts();
  if (closeModalAfter) {
    setPeriodicModalOpen(false);
  }
}

function createSeriesTagTile(text, subText, accentCat = 'metal') {
  const tag = document.createElement('div');
  tag.className = `series-row-tag p-${accentCat}`;
  tag.innerHTML = `<strong>${text}</strong><span>${subText}</span>`;
  return tag;
}

function rebuildPeriodicGrid() {
  if (!periodicGrid) return;
  periodicGrid.innerHTML = '';
  const map = new Map();
  ELEMENTS.forEach((el) => map.set(`${el.gridRow || el.period}-${el.gridCol || el.group}`, el));

  for (let r = 1; r <= 10; r++) {
    if (r === 8) {
      for (let c = 1; c <= 18; c++) {
        const gap = document.createElement('div');
        gap.className = 'periodic-series-gap';
        periodicGrid.appendChild(gap);
      }
      continue;
    }

    if (r === 9 || r === 10) {
      for (let c = 1; c <= 3; c++) {
        const spacer = document.createElement('div');
        spacer.style.minHeight = '54px';
        periodicGrid.appendChild(spacer);
      }
      periodicGrid.appendChild(
        createSeriesTagTile(
          r === 9 ? 'Lanthanides' : 'Actinides',
          r === 9 ? '58–71 (La–Lu)' : '90–103 (Th–Lr)',
          'metal'
        )
      );
      for (let c = 4; c <= 17; c++) {
        const el = map.get(`${r}-${c}`);
        if (!el) continue;
        const tile = document.createElement('button');
        tile.type = 'button';
        const radioClass = isRadioactiveElement(el) ? ' is-radioactive' : '';
        tile.className = `el-tile p-${el.cat}${radioClass}${el.z === selectedElement.z ? ' active' : ''}`;
        tile.dataset.z = String(el.z);
        const labelName = currentLang === 'mm' ? el.nameMm : el.name;
        tile.innerHTML = `
          <div class="el-top"><span>${el.z}</span><span>${el.shells.length}s</span></div>
          <div class="el-sym">${el.sym}</div>
          <div class="el-name">${labelName}</div>
        `;
        tile.addEventListener('click', () => selectElement(el, true, true));
        periodicGrid.appendChild(tile);
      }
      continue;
    }

    for (let c = 1; c <= 18; c++) {
      const el = map.get(`${r}-${c}`);
      if (!el) {
        const spacer = document.createElement('div');
        spacer.style.minHeight = '58px';
        periodicGrid.appendChild(spacer);
        continue;
      }

      const tile = document.createElement('button');
      tile.type = 'button';
      const radioClass = isRadioactiveElement(el) ? ' is-radioactive' : '';
      tile.className = `el-tile p-${el.cat}${radioClass}${el.z === selectedElement.z ? ' active' : ''}`;
      tile.dataset.z = String(el.z);
      const labelName = currentLang === 'mm' ? el.nameMm : el.name;
      tile.innerHTML = `
        <div class="el-top"><span>${el.z}</span><span>${el.shells.length}s</span></div>
        <div class="el-sym">${el.sym}</div>
        <div class="el-name">${labelName}</div>
      `;

      tile.addEventListener('click', () => selectElement(el, true, true));
      periodicGrid.appendChild(tile);
    }
  }
}

const photonPreset = document.getElementById('photonPreset');
document.getElementById('firePhotonBtn')?.addEventListener('click', () => {
  lab3D.firePhoton(photonPreset?.value || 'resonant');
});

const tempSlider = document.getElementById('tempSlider');
const tempValOut = document.getElementById('tempValOut');
tempSlider?.addEventListener('input', () => {
  if (tempValOut) tempValOut.textContent = tempSlider.value;
  lab3D.setTemperature(tempSlider.value);
});

const particleType = document.getElementById('particleType');
const aimMode = document.getElementById('aimMode');
const particleNote = document.getElementById('particleNote');
const sniperScopeBox = document.getElementById('sniperScopeBox');
const scopeReticleGroup = document.getElementById('scopeReticleGroup');
const scopeCoordsOut = document.getElementById('scopeCoordsOut');
const scopeZeroBtn = document.getElementById('scopeZeroBtn');

const SCOPE_MAX_OFFSET = 4.2;
let scopeOffset = { y: 0.55, z: 0 };
let isDraggingScope = false;

function renderScopeCalibration() {
  const clampedY = Math.max(-SCOPE_MAX_OFFSET, Math.min(SCOPE_MAX_OFFSET, scopeOffset.y));
  const clampedZ = Math.max(-SCOPE_MAX_OFFSET, Math.min(SCOPE_MAX_OFFSET, scopeOffset.z));
  scopeOffset = { y: clampedY, z: clampedZ };

  const svgX = (clampedZ / SCOPE_MAX_OFFSET) * 40;
  const svgY = -(clampedY / SCOPE_MAX_OFFSET) * 40;
  if (scopeReticleGroup) {
    scopeReticleGroup.setAttribute('transform', `translate(${svgX.toFixed(2)}, ${svgY.toFixed(2)})`);
  }
  if (scopeCoordsOut) {
    const signY = clampedY >= 0 ? '+' : '';
    const signZ = clampedZ >= 0 ? '+' : '';
    scopeCoordsOut.textContent = `Y: ${signY}${clampedY.toFixed(2)} · Z: ${signZ}${clampedZ.toFixed(2)}`;
  }
  lab3D.setScopeAim(clampedY, clampedZ);
}

function applyPresetToScope() {
  const mode = aimMode?.value || 'offset';
  const pType = particleType?.value || 'alpha';
  const outerR = Math.min(
    3.8,
    1.65 + Math.max(0, lab3D.computeShellDistribution(lab3D.getActiveElectrons()).length - 1) * 0.65
  );
  if (mode === 'direct') {
    scopeOffset = { y: pType === 'neutron' ? 0.02 : 0.16, z: 0 };
  } else if (mode === 'shell') {
    scopeOffset = { y: outerR * 0.9, z: 0 };
  } else {
    scopeOffset = { y: pType === 'electron' ? 1.65 : pType === 'neutron' ? 0.08 : 0.55, z: 0 };
  }
  renderScopeCalibration();
}

function updateScopeFromPointer(clientX, clientY) {
  if (!sniperScopeBox) return;
  const rect = sniperScopeBox.getBoundingClientRect();
  const nx = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
  const ny = ((clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
  scopeOffset = {
    y: -ny * SCOPE_MAX_OFFSET,
    z: nx * SCOPE_MAX_OFFSET
  };
  renderScopeCalibration();
}

sniperScopeBox?.addEventListener('pointerdown', (e) => {
  isDraggingScope = true;
  sniperScopeBox.setPointerCapture?.(e.pointerId);
  updateScopeFromPointer(e.clientX, e.clientY);
});

sniperScopeBox?.addEventListener('pointermove', (e) => {
  if (!isDraggingScope) return;
  updateScopeFromPointer(e.clientX, e.clientY);
});

const stopScopeDrag = (e) => {
  if (!isDraggingScope) return;
  isDraggingScope = false;
  if (e && e.pointerId !== undefined) {
    sniperScopeBox?.releasePointerCapture?.(e.pointerId);
  }
};

sniperScopeBox?.addEventListener('pointerup', stopScopeDrag);
sniperScopeBox?.addEventListener('pointercancel', stopScopeDrag);

scopeZeroBtn?.addEventListener('click', () => {
  scopeOffset = { y: 0, z: 0 };
  renderScopeCalibration();
});

function updateParticleNote() {
  if (!particleNote || !particleType) return;
  const t = particleType.value;
  if (currentLang === 'mm') {
    if (t === 'alpha') particleNote.textContent = 'α (+2e) သည် Nucleus ၏ အပေါင်းဓာတ်နှင့် တွန်းကန်၍ လမ်းကြောင်းလွဲနိုင်သည်။';
    else if (t === 'electron') particleNote.textContent = 'e⁻ (-1e) သည် shell များနှင့် တွန်းကန်နိုင်သလို outer shell တွင် ဖမ်းယူခံရနိုင်သည်။';
    else particleNote.textContent = 'n⁰ (0e) သည် တွန်းကန်အားမရှိဘဲ Nucleus ထဲ ဝင်၍ Isotope ဖြစ်စေသည်။';
  } else {
    if (t === 'alpha') particleNote.textContent = 'α (+2e) scatters via Coulomb repulsion near nucleus.';
    else if (t === 'electron') particleNote.textContent = 'e⁻ (-1e) deflects off shells or captures on outer shell graze.';
    else particleNote.textContent = 'n⁰ (0e) has zero charge barrier; enters nucleus to form isotope.';
  }
}

particleType?.addEventListener('change', () => {
  updateParticleNote();
  applyPresetToScope();
});

aimMode?.addEventListener('change', applyPresetToScope);

document.getElementById('fireParticleBtn')?.addEventListener('click', () => {
  lab3D.fireParticle(particleType?.value || 'alpha', aimMode?.value || 'offset', scopeOffset);
});

renderScopeCalibration();

const decayTypeSelect = document.getElementById('decayTypeSelect');
document.getElementById('triggerDecayBtn')?.addEventListener('click', () => {
  lab3D.triggerDecay(decayTypeSelect?.value || 'auto');
});

document.querySelectorAll('.dock-toggle-pill').forEach((pill) => {
  const targetId = pill.dataset.target;
  const chk = document.getElementById(targetId);
  if (!chk) return;
  pill.classList.toggle('is-on', chk.checked);
  pill.addEventListener('click', () => {
    chk.checked = !chk.checked;
    pill.classList.toggle('is-on', chk.checked);
    chk.dispatchEvent(new Event('change'));
  });
});

document.getElementById('toggleAutoDecay')?.addEventListener('change', (e) => {
  document.getElementById('pillAutoDecay')?.classList.toggle('is-on', e.target.checked);
  lab3D.setAutoDecay(e.target.checked);
  if (e.target.checked && statusEl) {
    statusEl.textContent = currentLang === 'mm'
      ? 'Auto Decay Loop ဖွင့်ထားပါသည်...'
      : 'Auto Decay Loop enabled...';
  } else {
    refreshReadouts();
  }
});

document.getElementById('toggleShells')?.addEventListener('change', (e) => {
  document.getElementById('pillShells')?.classList.toggle('is-on', e.target.checked);
  lab3D.setVisibility({ shells: e.target.checked });
});

document.getElementById('toggleNucleons')?.addEventListener('change', (e) => {
  document.getElementById('pillNucleons')?.classList.toggle('is-on', e.target.checked);
  lab3D.setVisibility({ nucleons: e.target.checked });
});

document.getElementById('toggleTrails')?.addEventListener('change', (e) => {
  document.getElementById('pillTrails')?.classList.toggle('is-on', e.target.checked);
  lab3D.setVisibility({ trails: e.target.checked });
});

document.getElementById('toggleHover3D')?.addEventListener('change', (e) => {
  document.getElementById('pillHover3D')?.classList.toggle('is-on', e.target.checked);
  lab3D.setVisibility({ hover3D: e.target.checked });
});

const pauseBtn = document.getElementById('pauseAtomBtn');
pauseBtn?.addEventListener('click', () => {
  const nextPaused = !lab3D.isPaused;
  lab3D.setPaused(nextPaused);
  const t = I18N[currentLang];
  pauseBtn.textContent = nextPaused ? t.resume : t.pause;
  pauseBtn.classList.toggle('is-active-state', nextPaused);
});

const fullscreenBtn = document.getElementById('fullscreenBtn');
function toggleCanvasFullscreen() {
  if (!canvasContainer) return;
  const fsSupported = document.fullscreenEnabled && typeof canvasContainer.requestFullscreen === 'function';
  if (!fsSupported) {
    canvasContainer.classList.toggle('pseudo-fullscreen');
    setTimeout(() => { lab3D.resize(); syncDrawerBounds(); }, 80);
    return;
  }
  if (!document.fullscreenElement) {
    Promise.resolve(canvasContainer.requestFullscreen()).catch(() => {
      canvasContainer.classList.toggle('pseudo-fullscreen');
      setTimeout(() => { lab3D.resize(); syncDrawerBounds(); }, 80);
    });
  } else {
    Promise.resolve(document.exitFullscreen()).catch(() => {
      canvasContainer.classList.remove('pseudo-fullscreen');
      setTimeout(() => { lab3D.resize(); syncDrawerBounds(); }, 80);
    });
  }
}

fullscreenBtn?.addEventListener('click', toggleCanvasFullscreen);
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) {
    canvasContainer?.classList.remove('pseudo-fullscreen');
  }
  setTimeout(() => { lab3D.resize(); syncDrawerBounds(); }, 80);
});

document.getElementById('resetSim')?.addEventListener('click', () => {
  if (tempSlider) tempSlider.value = 300;
  if (tempValOut) tempValOut.textContent = '300';
  lab3D.setTemperature(300);
  lab3D.resetExperiment();
  const autoChk = document.getElementById('toggleAutoDecay');
  if (autoChk && autoChk.checked) {
    lab3D.setAutoDecay(true);
  }
  lab3D.setToxicMode(isRadioactiveElement(selectedElement));
  refreshReadouts();
});

syncBodyThemeClass();
applyLanguage(currentLang);
setPeriodicModalOpen(false);
selectElement(selectedElement, true, false);
syncDrawerBounds();

if (window.innerWidth <= 768 && scene3dHud) {
  scene3dHud.classList.add('hud-collapsed');
  syncDrawerBounds();
}
