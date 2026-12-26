document.addEventListener("DOMContentLoaded", () => {
    const canvas = document.getElementById("physics-canvas");
    const container = document.getElementById("canvasContainer");
    if (!canvas || !container) return;

    const CLOUD_COUNT = 14000;
    const MAX_DPR = 2.0;
    const BLOOM_STRENGTH = 0.42;
    const TDSE_STEPS_PER_FRAME = 4;
    const FIXED_CLOUD_GLOW = 1.0;
    const FIXED_SIM_SPEED = 1.0;

    const ORBITAL_META = {
        "1s": { n: 1, l: 0, maxM: 0, maxR: 2.8, densityScale: 2.6 },
        "2p": { n: 2, l: 1, maxM: 1, maxR: 5.6, densityScale: 9.5 },
        "3d": { n: 3, l: 2, maxM: 2, maxR: 8.5, densityScale: 22.0 },
        "4f": { n: 4, l: 3, maxM: 3, maxR: 11.5, densityScale: 42.0 }
    };

    const THEORY_STEPS = [
        {
            preset: "1s",
            cam: [4.2, 2.2, 6.8],
            titleEn: "1. Ground State ψ₁₀₀",
            titleMm: "၁။ အခြေအနေ ψ₁₀₀",
            bodyEn: "Spherically symmetric orbital (n=1, l=0, m=0) with exponential radial decay and no angular nodes.",
            bodyMm: "စက်လုံးပုံ orbital (n=1, l=0, m=0) ဖြစ်ပြီး angular node မရှိပါ။"
        },
        {
            preset: "2p",
            cam: [6.4, 3.8, 10.2],
            titleEn: "2. Orbitals & Nodal Planes",
            titleMm: "၂။ Orbital များနှင့် Node မျက်နှာပြင်",
            bodyEn: "Real spherical harmonics Y_lm form signed lobes separated by zero-probability nodal planes.",
            bodyMm: "Real spherical harmonic Y_lm က lobe များကို ဖြစ်စေပြီး node နေရာတွင် |ψ|² = 0 ဖြစ်သည်။"
        },
        {
            preset: "3d",
            cam: [8.8, 5.2, 13.0],
            titleEn: "3. 3d & 4f Magnetic Sublevels",
            titleMm: "၃။ 3d နှင့် 4f Sublevel များ",
            bodyEn: "Adjust m across all valid values (-l..+l) to inspect angular redistributions of |ψ|².",
            bodyMm: "m (-l..+l) ကို ပြောင်းကြည့်ခြင်းဖြင့် |ψ|² ၏ ထောင့်အလိုက် ဖြန့်ဝေမှုကို လေ့လာပါ။"
        },
        {
            preset: "surface",
            cam: [0.0, 8.2, 13.0],
            titleEn: "4. Domain Coloring (|ψ|, arg ψ)",
            titleMm: "၄။ Phase အရောင်ခွဲခြင်း",
            bodyEn: "Height maps magnitude |ψ| while cyclic hue maps complex phase arg(ψ) with barrier attenuation.",
            bodyMm: "အမြင့်က |ψ| ကို ပြပြီး အရောင်က phase arg(ψ) ကို ဖော်ပြသည်။"
        },
        {
            preset: "tunnel",
            cam: [0.0, 5.6, 13.2],
            titleEn: "5. Crank-Nicolson TDSE Tunneling",
            titleMm: "၅။ Crank-Nicolson TDSE ဖြတ်ကျော်မှု",
            bodyEn: "Implicit Crank-Nicolson evolves a normalized Gaussian wavepacket; compare TDSE T,R with plane-wave T,R.",
            bodyMm: "Crank-Nicolson solver ဖြင့် Gaussian wavepacket ကို တွက်ချက်ပြီး T, R ကို နှိုင်းယှဉ်ပါ။"
        }
    ];

    // ---------------- Math Utilities (Natural units: hbar = 1, m = 1) ----------------
    function factorial(n) {
        let r = 1;
        for (let i = 2; i <= n; i++) r *= i;
        return r;
    }

    function assocLaguerre(nMinusLMinus1, alpha, x) {
        if (nMinusLMinus1 <= 0) return 1.0;
        let L0 = 1.0;
        let L1 = 1.0 + alpha - x;
        if (nMinusLMinus1 === 1) return L1;
        let Lprev2 = L0;
        let Lprev1 = L1;
        for (let k = 1; k < nMinusLMinus1; k++) {
            const kNext = k + 1;
            const Lcurr = ((2 * kNext + alpha - 1 - x) * Lprev1 - (kNext + alpha - 1) * Lprev2) / kNext;
            Lprev2 = Lprev1;
            Lprev1 = Lcurr;
        }
        return Lprev1;
    }

    function assocLegendre(l, mAbs, x) {
        let pmm = 1.0;
        if (mAbs > 0) {
            const somx2 = Math.sqrt(Math.max(0.0, (1.0 - x) * (1.0 + x)));
            let fact = 1.0;
            for (let i = 1; i <= mAbs; i++) {
                pmm *= -fact * somx2;
                fact += 2.0;
            }
        }
        if (l === mAbs) return pmm;
        let pmmp1 = x * (2.0 * mAbs + 1.0) * pmm;
        if (l === mAbs + 1) return pmmp1;
        let pll = 0.0;
        for (let ll = mAbs + 2; ll <= l; ll++) {
            pll = ((2.0 * ll - 1.0) * x * pmmp1 - (ll + mAbs - 1.0) * pmm) / (ll - mAbs);
            pmm = pmmp1;
            pmmp1 = pll;
        }
        return pll;
    }

    function realSphericalHarmonic(l, m, cosTheta, phi) {
        const mAbs = Math.abs(m);
        const norm = Math.sqrt(((2 * l + 1) / (4 * Math.PI)) * (factorial(l - mAbs) / factorial(l + mAbs)));
        const P = assocLegendre(l, mAbs, cosTheta);
        if (m === 0) return norm * P;
        const sqrt2 = Math.SQRT2;
        if (m > 0) return sqrt2 * norm * P * Math.cos(m * phi);
        return sqrt2 * norm * P * Math.sin(mAbs * phi);
    }

    function radialHydrogen(n, l, r) {
        const rho = (2.0 * r) / n;
        const norm = Math.sqrt(Math.pow(2.0 / n, 3) * (factorial(n - l - 1) / (2.0 * n * factorial(n + l))));
        const lag = assocLaguerre(n - l - 1, 2 * l + 1, rho);
        return norm * Math.exp(-rho * 0.5) * Math.pow(rho, l) * lag;
    }

    function evalHydrogen(key, m, x, y, z) {
        const meta = ORBITAL_META[key] || ORBITAL_META["2p"];
        const mClamped = Math.max(-meta.maxM, Math.min(meta.maxM, m));
        const r = Math.hypot(x, y, z) + 1e-6;
        const cosTheta = Math.max(-1.0, Math.min(1.0, y / r));
        const phi = Math.atan2(z, x);
        const R = radialHydrogen(meta.n, meta.l, r);
        const Y = realSphericalHarmonic(meta.l, mClamped, cosTheta, phi);
        const psi = R * Y;
        return { psi, prob: psi * psi, sign: psi >= 0 ? 1 : -1 };
    }

    function computePlaneWaveTransmission(E, V0, a) {
        const eps = 1e-6;
        const safeE = Math.max(eps, E);
        const safeA = Math.max(0.0, a);
        if (safeA === 0) return { T: 1.0, R: 0.0, regime: "NO_BARRIER" };

        const diff = V0 - safeE;
        let T = 1.0;
        let regime = "ABOVE";

        if (Math.abs(diff) < 1e-3) {
            T = 1.0 / (1.0 + 0.5 * V0 * safeA * safeA);
            regime = "RESONANT_LIMIT";
        } else if (diff > 0) {
            const kappa = Math.sqrt(2.0 * diff);
            const ka = kappa * safeA;
            const sinhVal = ka > 35.0 ? 0.5 * Math.exp(ka) : Math.sinh(ka);
            const ratio = (V0 * V0 * sinhVal * sinhVal) / (4.0 * safeE * diff);
            T = Number.isFinite(ratio) ? 1.0 / (1.0 + ratio) : 0.0;
            regime = "TUNNELING";
        } else {
            const q = Math.sqrt(2.0 * (-diff));
            const sinVal = Math.sin(q * safeA);
            const ratio = (V0 * V0 * sinVal * sinVal) / (4.0 * safeE * (-diff));
            T = 1.0 / (1.0 + ratio);
            regime = "OVER_BARRIER";
        }

        T = Math.max(0.0, Math.min(1.0, T));
        return { T, R: 1.0 - T, regime };
    }

    // ---------------- Atom Core Model ----------------
    function createAtomCoreModel(scene, showBohrOverlay = false) {
        const group = new THREE.Group();
        const nucleusGroup = new THREE.Group();

        const pGeo = new THREE.SphereGeometry(0.14, 14, 14);
        const nGeo = new THREE.SphereGeometry(0.14, 14, 14);
        const pMat = new THREE.MeshStandardMaterial({
            color: 0xee1c4b,
            emissive: 0x3b0510,
            emissiveIntensity: 0.45,
            roughness: 0.3,
            metalness: 0.2
        });
        const nMat = new THREE.MeshStandardMaterial({
            color: 0x4f86f7,
            emissive: 0x0b1f4a,
            emissiveIntensity: 0.35,
            roughness: 0.3,
            metalness: 0.2
        });

        const count = 18;
        for (let i = 0; i < count; i++) {
            const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
            const theta = Math.PI * (1 + Math.sqrt(5)) * i;
            const r = 0.28 * Math.cbrt((i + 0.5) / count);
            const m = new THREE.Mesh(i % 2 === 0 ? pGeo : nGeo, i % 2 === 0 ? pMat : nMat);
            m.position.set(
                r * Math.sin(phi) * Math.cos(theta),
                r * Math.cos(phi),
                r * Math.sin(phi) * Math.sin(theta)
            );
            nucleusGroup.add(m);
        }
        group.add(nucleusGroup);

        const auraGeo = new THREE.SphereGeometry(0.56, 24, 24);
        const auraMat = new THREE.MeshBasicMaterial({
            color: 0x00ffcc,
            wireframe: true,
            transparent: true,
            opacity: 0.14
        });
        const aura = new THREE.Mesh(auraGeo, auraMat);
        group.add(aura);

        const haloGeo = new THREE.SphereGeometry(0.76, 24, 24);
        const haloMat = new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.06,
            depthWrite: false
        });
        const halo = new THREE.Mesh(haloGeo, haloMat);
        group.add(halo);

        const shellsGroup = new THREE.Group();
        shellsGroup.visible = Boolean(showBohrOverlay);
        const shellGeos = [];
        const shellMats = [];
        const shellPalette = [0x00ffcc, 0x38bdf8, 0x818cf8];

        [1.65, 2.83, 4.01].forEach((radius, idx) => {
            const rGeo = new THREE.RingGeometry(radius - 0.02, radius + 0.02, 72);
            const rMat = new THREE.MeshBasicMaterial({
                color: shellPalette[idx % shellPalette.length],
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.28
            });
            const ring = new THREE.Mesh(rGeo, rMat);
            ring.rotation.x = Math.PI / 2 + (idx % 2 === 0 ? 0.12 : -0.12);
            ring.rotation.z = idx % 3 === 0 ? 0.08 : -0.06;
            shellsGroup.add(ring);
            shellGeos.push(rGeo);
            shellMats.push(rMat);
        });
        group.add(shellsGroup);

        scene.add(group);
        return {
            group,
            nucleusGroup,
            aura,
            halo,
            shellsGroup,
            dispose() {
                pGeo.dispose();
                nGeo.dispose();
                pMat.dispose();
                nMat.dispose();
                auraGeo.dispose();
                auraMat.dispose();
                haloGeo.dispose();
                haloMat.dispose();
                shellGeos.forEach((g) => g.dispose());
                shellMats.forEach((m) => m.dispose());
            }
        };
    }

    // ---------------- Crank-Nicolson 1D TDSE Solver ----------------
    class CrankNicolsonTDSE {
        constructor(N = 420, xMin = -14.0, xMax = 14.0, dt = 0.008) {
            this.N = N;
            this.xMin = xMin;
            this.xMax = xMax;
            this.dx = (xMax - xMin) / (N - 1);
            this.dt = dt;
            this.x = new Float64Array(N);
            this.V = new Float64Array(N);
            this.psiRe = new Float64Array(N);
            this.psiIm = new Float64Array(N);
            this.prob = new Float64Array(N);
            this.cdf = new Float64Array(N);
            this.rhsRe = new Float64Array(N);
            this.rhsIm = new Float64Array(N);
            this.diagRe = new Float64Array(N);
            this.diagIm = new Float64Array(N);
            this.subRe = new Float64Array(N);
            this.subIm = new Float64Array(N);
            this.supRe = new Float64Array(N);
            this.supIm = new Float64Array(N);
            this.cRe = new Float64Array(N);
            this.cIm = new Float64Array(N);
            this.dRe = new Float64Array(N);
            this.dIm = new Float64Array(N);

            for (let i = 0; i < N; i++) {
                this.x[i] = xMin + i * this.dx;
            }
            this.barrierCenter = 0.0;
            this.barrierWidth = 1.2;
            this.barrierHeight = 11.0;
            this.k0 = 4.6;
            this.time = 0.0;
            this.norm = 1.0;
            this.R = 0.0;
            this.B = 0.0;
            this.T = 0.0;
        }

        setPotential(V0, width, center = 0.0) {
            this.barrierHeight = V0;
            this.barrierWidth = width;
            this.barrierCenter = center;
            const halfW = width * 0.5;
            for (let i = 0; i < this.N; i++) {
                const dist = Math.abs(this.x[i] - center);
                this.V[i] = dist <= halfW ? V0 : 0.0;
            }
            this._buildMatrices();
        }

        _buildMatrices() {
            const inv2dx2 = 1.0 / (2.0 * this.dx * this.dx);
            const alpha = 0.5 * this.dt;

            for (let i = 0; i < this.N; i++) {
                const hDiag = 2.0 * inv2dx2 + this.V[i];
                this.diagRe[i] = 1.0;
                this.diagIm[i] = alpha * hDiag;
                this.subRe[i] = 0.0;
                this.subIm[i] = i > 0 ? -alpha * inv2dx2 : 0.0;
                this.supRe[i] = 0.0;
                this.supIm[i] = i < this.N - 1 ? -alpha * inv2dx2 : 0.0;
            }
        }

        resetPacket(k0, V0, width, x0 = -5.5, sigma = 1.15) {
            this.k0 = k0;
            this.time = 0.0;
            this.setPotential(V0, width, 0.0);

            let normSq = 0.0;
            for (let i = 0; i < this.N; i++) {
                const dx0 = this.x[i] - x0;
                const env = Math.exp(-(dx0 * dx0) / (2.0 * sigma * sigma));
                const phase = k0 * this.x[i];
                this.psiRe[i] = env * Math.cos(phase);
                this.psiIm[i] = env * Math.sin(phase);
                normSq += (this.psiRe[i] * this.psiRe[i] + this.psiIm[i] * this.psiIm[i]) * this.dx;
            }
            const invNorm = normSq > 0 ? 1.0 / Math.sqrt(normSq) : 1.0;
            for (let i = 0; i < this.N; i++) {
                this.psiRe[i] *= invNorm;
                this.psiIm[i] *= invNorm;
            }
            this._computeDiagnostics();
        }

        step(steps = 1) {
            const inv2dx2 = 1.0 / (2.0 * this.dx * this.dx);
            const alpha = 0.5 * this.dt;
            const N = this.N;

            for (let s = 0; s < steps; s++) {
                for (let i = 0; i < N; i++) {
                    const hDiag = 2.0 * inv2dx2 + this.V[i];
                    let hPsiRe = hDiag * this.psiRe[i];
                    let hPsiIm = hDiag * this.psiIm[i];
                    if (i > 0) {
                        hPsiRe -= inv2dx2 * this.psiRe[i - 1];
                        hPsiIm -= inv2dx2 * this.psiIm[i - 1];
                    }
                    if (i < N - 1) {
                        hPsiRe -= inv2dx2 * this.psiRe[i + 1];
                        hPsiIm -= inv2dx2 * this.psiIm[i + 1];
                    }
                    this.rhsRe[i] = this.psiRe[i] + alpha * hPsiIm;
                    this.rhsIm[i] = this.psiIm[i] - alpha * hPsiRe;
                }

                const cDiv = (aRe, aIm, bRe, bIm) => {
                    const d = bRe * bRe + bIm * bIm;
                    return [(aRe * bRe + aIm * bIm) / d, (aIm * bRe - aRe * bIm) / d];
                };

                let [c0Re, c0Im] = cDiv(this.supRe[0], this.supIm[0], this.diagRe[0], this.diagIm[0]);
                let [d0Re, d0Im] = cDiv(this.rhsRe[0], this.rhsIm[0], this.diagRe[0], this.diagIm[0]);
                this.cRe[0] = c0Re; this.cIm[0] = c0Im;
                this.dRe[0] = d0Re; this.dIm[0] = d0Im;

                for (let i = 1; i < N; i++) {
                    const prodRe = this.subRe[i] * this.cRe[i - 1] - this.subIm[i] * this.cIm[i - 1];
                    const prodIm = this.subRe[i] * this.cIm[i - 1] + this.subIm[i] * this.cRe[i - 1];
                    const denomRe = this.diagRe[i] - prodRe;
                    const denomIm = this.diagIm[i] - prodIm;

                    if (i < N - 1) {
                        const [ciRe, ciIm] = cDiv(this.supRe[i], this.supIm[i], denomRe, denomIm);
                        this.cRe[i] = ciRe; this.cIm[i] = ciIm;
                    }
                    const rhsDiffRe = this.rhsRe[i] - (this.subRe[i] * this.dRe[i - 1] - this.subIm[i] * this.dIm[i - 1]);
                    const rhsDiffIm = this.rhsIm[i] - (this.subRe[i] * this.dIm[i - 1] + this.subIm[i] * this.dRe[i - 1]);
                    const [diRe, diIm] = cDiv(rhsDiffRe, rhsDiffIm, denomRe, denomIm);
                    this.dRe[i] = diRe; this.dIm[i] = diIm;
                }

                this.psiRe[N - 1] = this.dRe[N - 1];
                this.psiIm[N - 1] = this.dIm[N - 1];
                for (let i = N - 2; i >= 0; i--) {
                    const prodRe = this.cRe[i] * this.psiRe[i + 1] - this.cIm[i] * this.psiIm[i + 1];
                    const prodIm = this.cRe[i] * this.psiIm[i + 1] + this.cIm[i] * this.psiRe[i + 1];
                    this.psiRe[i] = this.dRe[i] - prodRe;
                    this.psiIm[i] = this.dIm[i] - prodIm;
                }

                for (let i = 0; i < N; i++) {
                    const absX = Math.abs(this.x[i]);
                    if (absX > 11.8) {
                        const damp = Math.exp(-Math.pow((absX - 11.8) / 1.4, 2.0) * 0.08);
                        this.psiRe[i] *= damp;
                        this.psiIm[i] *= damp;
                    }
                }
                this.time += this.dt;
            }
            this._computeDiagnostics();
        }

        _computeDiagnostics() {
            const halfW = this.barrierWidth * 0.5;
            let total = 0.0, rSum = 0.0, bSum = 0.0, tSum = 0.0;
            for (let i = 0; i < this.N; i++) {
                const p = (this.psiRe[i] * this.psiRe[i] + this.psiIm[i] * this.psiIm[i]) * this.dx;
                this.prob[i] = p;
                total += p;
                this.cdf[i] = total;
                const xi = this.x[i];
                if (xi < -halfW) rSum += p;
                else if (xi <= halfW) bSum += p;
                else tSum += p;
            }
            this.norm = total;
            const denom = Math.max(1e-9, rSum + tSum);
            this.R = rSum / denom;
            this.T = tSum / denom;
            this.B = bSum / Math.max(1e-9, total);
        }

        sampleXFromCDF() {
            const target = Math.random() * Math.max(1e-9, this.norm);
            let lo = 0, hi = this.N - 1;
            while (lo < hi) {
                const mid = (lo + hi) >> 1;
                if (this.cdf[mid] < target) lo = mid + 1;
                else hi = mid;
            }
            return this.x[lo];
        }
    }

    // ---------------- State & DOM Refs ----------------
    const state = {
        mode: "orbital",
        orbitalKey: "2p",
        magneticM: 0,
        momentumK0: 4.6,
        barrierHeight: 11.0,
        barrierWidth: 1.2,
        phaseFreq: 4.5,
        surfaceAmp: 2.6,
        cloudGlow: FIXED_CLOUD_GLOW,
        simSpeed: FIXED_SIM_SPEED,
        isPaused: false,
        showAxes: true,
        showSlice: false,
        showBohrShells: false,
        theoryIndex: 1,
        simTime: 0,
        lastHit: null
    };

    const tdse = new CrankNicolsonTDSE(420, -14.0, 14.0, 0.007);
    tdse.resetPacket(state.momentumK0, state.barrierHeight, state.barrierWidth);

    const contextLostEl = document.getElementById("context-lost-overlay");
    const tooltipEl = document.getElementById("component-tooltip");
    const tooltipDot = document.getElementById("tooltipDot");

    let engine = null;
    let rafId = null;
    let loopGeneration = 0;
    let isDisposingForLoss = false;
    let lastHudSignature = "";

    function isMM() {
        return (localStorage.getItem("portfolio-lang") === "mm") || document.documentElement.lang === "mm";
    }

    function createSceneEngine() {
        const rect = container.getBoundingClientRect();
        const w = Math.max(1, Math.floor(rect.width || canvas.clientWidth || 800));
        const h = Math.max(1, Math.floor(rect.height || canvas.clientHeight || 520));

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x03060f);
        scene.fog = new THREE.FogExp2(0x03060f, 0.014);

        const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 1000);
        camera.position.set(6.4, 3.8, 10.2);

        const renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: true,
            powerPreference: "high-performance"
        });
        renderer.setSize(w, h, false);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR));
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.15;

        const controls = new THREE.OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.06;
        controls.minDistance = 3.0;
        controls.maxDistance = 38;
        controls.autoRotate = false;

        const composer = new THREE.EffectComposer(renderer);
        composer.addPass(new THREE.RenderPass(scene, camera));
        const bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(w, h), BLOOM_STRENGTH, 0.4, 0.78);
        composer.addPass(bloomPass);

        scene.add(new THREE.AmbientLight(0x9cb4d4, 0.9));
        const keyLight = new THREE.DirectionalLight(0xffffff, 1.6);
        keyLight.position.set(8, 12, 10);
        scene.add(keyLight);

        // Axes & Reference Ring
        const guidesGroup = new THREE.Group();
        const axisGeos = [];
        [
            [[-4.5, 0, 0], [4.5, 0, 0], 0x38bdf8],
            [[0, -4.5, 0], [0, 4.5, 0], 0x00ffcc],
            [[0, 0, -4.5], [0, 0, 4.5], 0xa855f7]
        ].forEach(([a, b, color]) => {
            const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]);
            axisGeos.push(g);
            guidesGroup.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.22 })));
        });
        const eqRingGeo = new THREE.TorusGeometry(4.6, 0.02, 12, 96);
        const eqRing = new THREE.Mesh(eqRingGeo, new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.18 }));
        eqRing.rotation.x = Math.PI / 2;
        guidesGroup.add(eqRing);
        guidesGroup.visible = state.showAxes;
        scene.add(guidesGroup);

        // Nodal Slice Plane
        const sliceGeo = new THREE.CircleGeometry(4.6, 64);
        const slicePlane = new THREE.Mesh(
            sliceGeo,
            new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false })
        );
        slicePlane.rotation.x = Math.PI / 2;
        slicePlane.visible = state.mode === "orbital" && state.showSlice;
        scene.add(slicePlane);

        // Atom Core Model
        const atomCore = createAtomCoreModel(scene, state.showBohrShells);

        // Volumetric Orbital Cloud (Spherical Sampling + Clamped Additive Glow)
        const cloudPositions = new Float32Array(CLOUD_COUNT * 3);
        const cloudColors = new Float32Array(CLOUD_COUNT * 3);
        const cloudAlphas = new Float32Array(CLOUD_COUNT);
        const cloudGeo = new THREE.BufferGeometry();
        cloudGeo.setAttribute("position", new THREE.BufferAttribute(cloudPositions, 3));
        cloudGeo.setAttribute("aColor", new THREE.BufferAttribute(cloudColors, 3));
        cloudGeo.setAttribute("aAlpha", new THREE.BufferAttribute(cloudAlphas, 1));

        const cloudMat = new THREE.ShaderMaterial({
            uniforms: {
                uSize: { value: 68 + state.cloudGlow * 24 },
                uGlow: { value: state.cloudGlow }
            },
            vertexShader: `
                attribute vec3 aColor;
                attribute float aAlpha;
                uniform float uSize;
                varying vec3 vColor;
                varying float vAlpha;
                void main() {
                    vColor = aColor;
                    vAlpha = aAlpha;
                    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                    gl_PointSize = clamp(uSize / max(1.2, -mvPosition.z), 2.5, 36.0);
                    gl_Position = projectionMatrix * mvPosition;
                }
            `,
            fragmentShader: `
                uniform float uGlow;
                varying vec3 vColor;
                varying float vAlpha;
                void main() {
                    if (vAlpha <= 0.01) discard;
                    vec2 uv = gl_PointCoord * 2.0 - 1.0;
                    float d2 = dot(uv, uv);
                    if (d2 > 1.0) discard;
                    vec3 outCol = clamp(vColor * (uGlow * 0.72), 0.0, 1.15);
                    gl_FragColor = vec4(outCol, clamp(exp(-d2 * 2.2) * vAlpha, 0.0, 0.78));
                }
            `,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        const cloudPoints = new THREE.Points(cloudGeo, cloudMat);
        scene.add(cloudPoints);

        // TDSE Barrier + Live Wavepacket Surface
        const barrierGroup = new THREE.Group();
        barrierGroup.visible = state.mode === "tunnel";
        const slabGeo = new THREE.BoxGeometry(1.0, 1.0, 4.4);
        const slabMat = new THREE.MeshPhysicalMaterial({
            color: 0xf43f5e,
            emissive: 0x9f1239,
            emissiveIntensity: 0.45,
            transparent: true,
            opacity: 0.22,
            roughness: 0.15,
            side: THREE.DoubleSide
        });
        const slabMesh = new THREE.Mesh(slabGeo, slabMat);
        const slabEdges = new THREE.LineSegments(
            new THREE.EdgesGeometry(slabGeo),
            new THREE.LineBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.72 })
        );
        slabMesh.add(slabEdges);
        slabMesh.userData.componentInfo = {
            category: "TDSE BARRIER",
            name: "Potential Slab V₀",
            desc: "Height scales with V₀ and width with a. Wavepackets evolve via Crank-Nicolson.",
            color: "#f43f5e"
        };
        barrierGroup.add(slabMesh);

        const segX = 240;
        const segZ = 24;
        const wallWaveGeo = new THREE.PlaneGeometry(15.0, 4.2, segX, segZ);
        wallWaveGeo.rotateX(-Math.PI / 2);
        const wallColors = new Float32Array((segX + 1) * (segZ + 1) * 3);
        wallWaveGeo.setAttribute("color", new THREE.BufferAttribute(wallColors, 3));

        const wallWaveMat = new THREE.MeshBasicMaterial({
            vertexColors: true,
            transparent: true,
            opacity: 0.88,
            side: THREE.DoubleSide,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        const wallWaveMesh = new THREE.Mesh(wallWaveGeo, wallWaveMat);
        barrierGroup.add(wallWaveMesh);
        scene.add(barrierGroup);

        // Domain-Colored Phase Surface
        const surfGeo = new THREE.PlaneGeometry(14, 10, 160, 120);
        surfGeo.rotateX(-Math.PI / 2);
        const surfMat = new THREE.ShaderMaterial({
            uniforms: {
                uTime: { value: 0 },
                uPhaseFreq: { value: state.phaseFreq },
                uAmp: { value: state.surfaceAmp },
                uGlow: { value: state.cloudGlow },
                uBarrierW: { value: state.barrierWidth },
                uBarrierH: { value: state.barrierHeight },
                uK0: { value: state.momentumK0 }
            },
            vertexShader: `
                uniform float uTime, uPhaseFreq, uAmp, uBarrierW, uBarrierH, uK0;
                varying float vPhase; varying float vMag; varying vec2 vXZ;
                void main() {
                    vec3 pos = position;
                    float r = length(pos.xz);
                    float env = exp(-r * 0.22) * (1.0 + 0.35 * sin(r * 2.2 - uTime * 2.6));
                    float barrierFactor = 1.0 - 0.65 * exp(-pow(pos.x / max(0.35, uBarrierW), 2.0)) * clamp(uBarrierH / 24.0, 0.0, 1.0);
                    float mag = env * barrierFactor;
                    float phase = uK0 * pos.x + uPhaseFreq * r - uTime * 3.2;
                    pos.y = mag * uAmp;
                    vMag = mag; vPhase = phase; vXZ = pos.xz;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
                }
            `,
            fragmentShader: `
                uniform float uGlow; varying float vPhase; varying float vMag; varying vec2 vXZ;
                vec3 hsv2rgb(vec3 c) {
                    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
                    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
                    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
                }
                void main() {
                    vec3 col = hsv2rgb(vec3(fract(vPhase / 6.2831853), 0.92, 0.58));
                    float contour = smoothstep(0.92, 1.0, abs(sin(vPhase * 2.0)));
                    col = mix(col, vec3(1.0), contour * 0.18);
                    float edge = smoothstep(7.0, 6.2, abs(vXZ.x)) * smoothstep(5.0, 4.3, abs(vXZ.y));
                    gl_FragColor = vec4(col * (0.45 + vMag * 1.15) * uGlow, clamp(vMag * 1.45, 0.18, 0.98) * edge);
                }
            `,
            transparent: true,
            side: THREE.DoubleSide
        });
        const surfaceMesh = new THREE.Mesh(surfGeo, surfMat);
        surfaceMesh.visible = state.mode === "surface";
        scene.add(surfaceMesh);

        const frameGeo = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(-7, 0, -5), new THREE.Vector3(7, 0, -5),
            new THREE.Vector3(7, 0, 5), new THREE.Vector3(-7, 0, 5),
            new THREE.Vector3(-7, 0, -5)
        ]);
        const surfaceFrame = new THREE.Line(frameGeo, new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.45 }));
        surfaceFrame.visible = state.mode === "surface";
        scene.add(surfaceFrame);

        // Hit Marker
        const hitMarker = new THREE.Group();
        hitMarker.visible = false;
        const hitOrbGeo = new THREE.SphereGeometry(0.24, 24, 24);
        const hitOrb = new THREE.Mesh(hitOrbGeo, new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 2.4 }));
        const hitRingGeo = new THREE.RingGeometry(0.28, 0.4, 32);
        const hitRing = new THREE.Mesh(hitRingGeo, new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
        hitMarker.add(hitOrb, hitRing);
        scene.add(hitMarker);

        return {
            scene, camera, renderer, controls, composer, bloomPass,
            guidesGroup, slicePlane, atomCore,
            cloudPoints, cloudGeo, cloudMat, cloudPositions, cloudColors, cloudAlphas,
            barrierGroup, slabMesh, slabMat, slabEdges, wallWaveGeo, wallWaveMat, wallWaveMesh, segX, segZ,
            surfaceMesh, surfGeo, surfMat, surfaceFrame,
            hitMarker, hitRing, hitAge: 999,
            axisGeos, eqRingGeo, sliceGeo, slabGeo, frameGeo, hitOrbGeo, hitRingGeo
        };
    }

    function disposeSceneEngine(eng) {
        if (!eng) return;
        eng.controls.dispose();
        eng.atomCore?.dispose();
        eng.axisGeos.forEach((g) => g.dispose());
        eng.eqRingGeo.dispose();
        eng.sliceGeo.dispose();
        eng.cloudGeo.dispose();
        eng.cloudMat.dispose();
        eng.slabGeo.dispose();
        eng.slabMat.dispose();
        eng.slabEdges.geometry.dispose();
        eng.wallWaveGeo.dispose();
        eng.wallWaveMat.dispose();
        eng.surfGeo.dispose();
        eng.surfMat.dispose();
        eng.frameGeo.dispose();
        eng.hitOrbGeo.dispose();
        eng.hitRingGeo.dispose();
        eng.composer.dispose();
        eng.renderer.dispose();
    }

    function rebuildOrbitalCloud() {
        if (!engine) return;
        const meta = ORBITAL_META[state.orbitalKey] || ORBITAL_META["2p"];
        const maxR = meta.maxR;
        const { cloudPositions, cloudColors, cloudAlphas, cloudGeo } = engine;
        const posCol = new THREE.Color(0x00ffcc);
        const negCol = new THREE.Color(0xc084fc);

        let i = 0;
        let guard = 0;
        while (i < CLOUD_COUNT && guard < CLOUD_COUNT * 60) {
            guard++;
            const u = Math.random();
            const r = maxR * Math.cbrt(u);
            const cosTheta = Math.random() * 2 - 1;
            const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
            const phi = Math.random() * Math.PI * 2;

            const x = r * sinTheta * Math.cos(phi);
            const y = r * cosTheta;
            const z = r * sinTheta * Math.sin(phi);

            const { prob, sign } = evalHydrogen(state.orbitalKey, state.magneticM, x, y, z);
            const edgeFade = 1.0 - Math.pow(r / maxR, 4);
            const weight = Math.min(1.0, prob * meta.densityScale * 22.0 * Math.max(0, edgeFade));

            if (Math.random() < weight) {
                cloudPositions[i * 3] = x;
                cloudPositions[i * 3 + 1] = y;
                cloudPositions[i * 3 + 2] = z;

                const shade = 0.65 + Math.random() * 0.35;
                const c = (sign >= 0 ? posCol : negCol).clone().multiplyScalar(shade);
                cloudColors[i * 3] = Math.min(1.0, c.r);
                cloudColors[i * 3 + 1] = Math.min(1.0, c.g);
                cloudColors[i * 3 + 2] = Math.min(1.0, c.b);
                cloudAlphas[i] = 0.22 + Math.min(0.45, weight * 0.45);
                i++;
            }
        }
        for (; i < CLOUD_COUNT; i++) {
            cloudPositions[i * 3] = cloudPositions[i * 3 + 1] = cloudPositions[i * 3 + 2] = 0;
            cloudAlphas[i] = 0;
        }
        cloudGeo.attributes.position.needsUpdate = true;
        cloudGeo.attributes.aColor.needsUpdate = true;
        cloudGeo.attributes.aAlpha.needsUpdate = true;
    }

    function updateTDSEMesh() {
        if (!engine) return;
        const { wallWaveGeo, segX, segZ } = engine;
        const posAttr = wallWaveGeo.attributes.position;
        const colAttr = wallWaveGeo.attributes.color;
        const halfW = state.barrierWidth * 0.5;
        const N = tdse.N;

        for (let iz = 0; iz <= segZ; iz++) {
            const zNorm = (iz / segZ) * 2.0 - 1.0;
            const z = zNorm * 2.1;
            const zEnv = Math.exp(-(z * z) / 1.9);

            for (let ix = 0; ix <= segX; ix++) {
                const idx = iz * (segX + 1) + ix;
                const u = ix / segX;
                const x = (u * 2.0 - 1.0) * 7.5;

                const gx = ((x - tdse.xMin) / (tdse.xMax - tdse.xMin)) * (N - 1);
                const i0 = Math.max(0, Math.min(N - 2, Math.floor(gx)));
                const frac = gx - i0;
                const re = tdse.psiRe[i0] * (1 - frac) + tdse.psiRe[i0 + 1] * frac;
                const im = tdse.psiIm[i0] * (1 - frac) + tdse.psiIm[i0 + 1] * frac;
                const mag = Math.sqrt(re * re + im * im);

                const y = re * zEnv * 3.6;
                posAttr.setXYZ(idx, x, y, z);

                let rCol = 0.66, gCol = 0.33, bCol = 0.97;
                if (Math.abs(x) <= halfW) {
                    rCol = 0.96; gCol = 0.25; bCol = 0.37;
                } else if (x > halfW) {
                    rCol = 0.0; gCol = 1.0; bCol = 0.80;
                }
                const glow = (0.35 + Math.min(1.6, mag * 2.6)) * zEnv * state.cloudGlow;
                colAttr.setXYZ(idx, rCol * glow, gCol * glow, bCol * glow);
            }
        }
        posAttr.needsUpdate = true;
        colAttr.needsUpdate = true;
    }

    function updateBarrierVisuals() {
        tdse.setPotential(state.barrierHeight, state.barrierWidth, 0.0);
        if (engine) {
            const hRatio = Math.max(0.06, state.barrierHeight / 24.0);
            engine.slabMesh.scale.set(Math.max(0.35, state.barrierWidth), 1.4 + hRatio * 4.8, 1.0);
            engine.slabMat.opacity = 0.10 + hRatio * 0.26;
            engine.slabMat.emissiveIntensity = 0.2 + hRatio * 0.9;
            engine.surfMat.uniforms.uBarrierH.value = state.barrierHeight;
            engine.surfMat.uniforms.uBarrierW.value = state.barrierWidth;
            updateTDSEMesh();
        }
        syncHUD(true);
    }

    function sampleParticle() {
        if (!engine) return;
        let x = 0, y = 0, z = 0;

        if (state.mode === "orbital") {
            const meta = ORBITAL_META[state.orbitalKey] || ORBITAL_META["2p"];
            const maxR = meta.maxR;
            let accepted = false;
            for (let tries = 0; tries < 250; tries++) {
                const u = Math.random();
                const r = maxR * Math.cbrt(u);
                const cosTheta = Math.random() * 2 - 1;
                const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
                const phi = Math.random() * Math.PI * 2;
                const cx = r * sinTheta * Math.cos(phi);
                const cy = r * cosTheta;
                const cz = r * sinTheta * Math.sin(phi);
                const { prob } = evalHydrogen(state.orbitalKey, state.magneticM, cx, cy, cz);
                const edgeFade = 1.0 - Math.pow(r / maxR, 4);
                const pAccept = Math.min(1.0, prob * meta.densityScale * 22.0 * Math.max(0, edgeFade));
                if (Math.random() < pAccept) {
                    x = cx; y = cy; z = cz;
                    accepted = true;
                    break;
                }
            }
            if (!accepted) return;
            const rotY = engine.cloudPoints.rotation.y;
            const cosR = Math.cos(rotY);
            const sinR = Math.sin(rotY);
            const rx = x * cosR + z * sinR;
            const rz = -x * sinR + z * cosR;
            x = rx; z = rz;
        } else if (state.mode === "tunnel") {
            x = tdse.sampleXFromCDF();
            z = (Math.random() * 2 - 1) * 1.4;
            const gx = Math.max(0, Math.min(tdse.N - 1, Math.round(((x - tdse.xMin) / (tdse.xMax - tdse.xMin)) * (tdse.N - 1))));
            const zEnv = Math.exp(-(z * z) / 1.9);
            y = tdse.psiRe[gx] * zEnv * 3.6;
        } else {
            let accepted = false;
            for (let tries = 0; tries < 120; tries++) {
                const cx = (Math.random() * 2 - 1) * 6.2;
                const cz = (Math.random() * 2 - 1) * 4.3;
                const r = Math.hypot(cx, cz);
                const env = Math.exp(-r * 0.22) * (1.0 + 0.35 * Math.sin(r * 2.2 - state.simTime * 2.6));
                const bf = 1.0 - 0.65 * Math.exp(-Math.pow(cx / Math.max(0.35, state.barrierWidth), 2.0)) * Math.min(1.0, state.barrierHeight / 24.0);
                const mag = Math.max(0, env * bf);
                if (Math.random() < Math.min(0.95, mag * 1.15)) {
                    x = cx; z = cz; y = mag * state.surfaceAmp;
                    accepted = true;
                    break;
                }
            }
            if (!accepted) return;
        }

        state.lastHit = Math.hypot(x, y, z);
        engine.hitMarker.position.set(x, y, z);
        engine.hitMarker.visible = true;
        engine.hitAge = 0;
        syncHUD(true);
    }

    function syncHUD(force = false) {
        const E = 0.5 * state.momentumK0 * state.momentumK0;
        const plane = computePlaneWaveTransmission(E, state.barrierHeight, state.barrierWidth);
        const meta = ORBITAL_META[state.orbitalKey] || ORBITAL_META["2p"];
        const hitStr = state.lastHit !== null ? `${state.lastHit.toFixed(2)} a₀` : "—";
        const sig = `${state.mode}|${state.orbitalKey}|${state.magneticM}|${E.toFixed(2)}|${state.barrierHeight.toFixed(1)}|${plane.T.toFixed(3)}|${tdse.T.toFixed(3)}|${tdse.norm.toFixed(3)}|${hitStr}|${isMM()}`;
        if (!force && sig === lastHudSignature) return;
        lastHudSignature = sig;

        const modeEl = document.getElementById("modeStatus");
        const energyEl = document.getElementById("energyVal");
        const transEl = document.getElementById("transVal");
        const tdseEl = document.getElementById("tdseVal");
        const badgeEl = document.getElementById("regimeBadge");
        const hitEl = document.getElementById("measureVal");
        const normEl = document.getElementById("normVal");
        const readoutEl = document.getElementById("physicsReadout");
        const noteEl = document.getElementById("orbitalBasisNote");

        if (modeEl) {
            modeEl.textContent = state.mode === "orbital"
                ? `${state.orbitalKey} (${meta.n},${meta.l},${state.magneticM})`
                : state.mode === "tunnel" ? "TDSE 1D" : "SURFACE";
        }
        if (energyEl) {
            energyEl.textContent = state.mode === "orbital"
                ? `${(-0.5 / (meta.n * meta.n)).toFixed(3)} Ha / 0.0`
                : `${E.toFixed(2)} / ${state.barrierHeight.toFixed(1)}`;
        }
        if (transEl) {
            transEl.textContent = `${(plane.T * 100).toFixed(1)}% / ${(plane.R * 100).toFixed(1)}%`;
        }
        if (tdseEl) {
            tdseEl.textContent = `${(tdse.T * 100).toFixed(1)}% / ${(tdse.R * 100).toFixed(1)}%`;
        }
        if (badgeEl) {
            if (state.mode === "orbital") {
                badgeEl.textContent = "REAL Y_lm EIGENSTATE";
                badgeEl.style.color = "#00ffcc";
            } else if (state.mode === "tunnel") {
                badgeEl.textContent = `PLANE: ${plane.regime}`;
                badgeEl.style.color = plane.regime === "TUNNELING" ? "#f43f5e" : "#38bdf8";
            } else {
                badgeEl.textContent = "DOMAIN COLORING";
                badgeEl.style.color = "#a855f7";
            }
        }
        if (hitEl) hitEl.textContent = `HIT: ${hitStr}`;
        if (normEl) normEl.textContent = `∫|ψ|²: ${tdse.norm.toFixed(3)}`;

        if (noteEl) {
            noteEl.textContent = isMM()
                ? `Real Y_lm (m ∈ [-${meta.maxM}, +${meta.maxM}]); |ψ|² သည် complex m နှင့် တူညီသည်။`
                : `Real Y_lm (m ∈ [-${meta.maxM}, +${meta.maxM}]); |ψ|² matches complex eigenstate.`;
        }

        if (readoutEl) {
            const sumCheck = (plane.T + plane.R).toFixed(4);
            readoutEl.innerHTML = isMM()
                ? `<strong>အချက်အလက်:</strong> E=${E.toFixed(2)}, V₀=${state.barrierHeight.toFixed(1)}, Plane T+R=${sumCheck} · TDSE B=${(tdse.B * 100).toFixed(1)}%`
                : `<strong>Readout:</strong> E=${E.toFixed(2)}, V₀=${state.barrierHeight.toFixed(1)}, Plane T+R=${sumCheck} · TDSE B=${(tdse.B * 100).toFixed(1)}%`;
        }
    }

    function renderTheoryStep() {
        const step = THEORY_STEPS[state.theoryIndex];
        const mm = isMM();
        const tEl = document.getElementById("theoryStepTitle");
        const bEl = document.getElementById("theoryStepBody");
        const cEl = document.getElementById("theoryStepCounter");
        if (tEl) tEl.textContent = mm ? step.titleMm : step.titleEn;
        if (bEl) bEl.textContent = mm ? step.bodyMm : step.bodyEn;
        if (cEl) cEl.textContent = `${state.theoryIndex + 1} / ${THEORY_STEPS.length}`;
        syncHUD(true);
    }

    function applyPreset(name, syncControls = true) {
        document.querySelectorAll(".preset-btn").forEach((b) => b.classList.toggle("active", b.dataset.preset === name));
        if (engine) engine.hitMarker.visible = false;
        state.lastHit = null;

        if (name === "tunnel") {
            state.mode = "tunnel";
        } else if (name === "surface") {
            state.mode = "surface";
        } else {
            state.mode = "orbital";
            state.orbitalKey = name;
            const meta = ORBITAL_META[name] || ORBITAL_META["2p"];
            state.magneticM = Math.max(-meta.maxM, Math.min(meta.maxM, state.magneticM));
            const mRange = document.getElementById("magneticRange");
            if (mRange) {
                mRange.min = String(-meta.maxM);
                mRange.max = String(meta.maxM);
                mRange.value = String(state.magneticM);
            }
            const mVal = document.getElementById("magneticVal");
            if (mVal) mVal.textContent = String(state.magneticM);
            const oSelect = document.getElementById("orbitalSelect");
            if (oSelect) oSelect.value = name;
            rebuildOrbitalCloud();
        }

        if (syncControls) {
            const modeSelect = document.getElementById("modeSelect");
            if (modeSelect) modeSelect.value = state.mode;
        }
        document.getElementById("orbitalControls").style.display = state.mode === "orbital" ? "block" : "none";
        document.getElementById("tunnelControls").style.display = state.mode === "tunnel" ? "block" : "none";
        document.getElementById("surfaceControls").style.display = state.mode === "surface" ? "block" : "none";

        if (engine) {
            engine.atomCore.group.visible = state.mode === "orbital";
            engine.atomCore.shellsGroup.visible = state.mode === "orbital" && state.showBohrShells;
            engine.cloudPoints.visible = state.mode === "orbital";
            engine.barrierGroup.visible = state.mode === "tunnel";
            engine.surfaceMesh.visible = engine.surfaceFrame.visible = state.mode === "surface";
            engine.slicePlane.visible = state.mode === "orbital" && state.showSlice;
        }
        updateBarrierVisuals();
    }

    function goToTheoryStep(idx) {
        state.theoryIndex = (idx + THEORY_STEPS.length) % THEORY_STEPS.length;
        const step = THEORY_STEPS[state.theoryIndex];
        applyPreset(step.preset);
        if (engine) {
            engine.camera.position.set(...step.cam);
            engine.controls.target.set(0, 0.35, 0);
            engine.controls.update();
        }
        renderTheoryStep();
    }

    function startLoop() {
        if (rafId !== null) cancelAnimationFrame(rafId);
        const gen = ++loopGeneration;
        const clock = new THREE.Clock();

        const animate = () => {
            if (gen !== loopGeneration || !engine) return;
            rafId = requestAnimationFrame(animate);

            const rawDt = Math.min(clock.getDelta(), 0.05);
            const dt = state.isPaused ? 0 : rawDt * state.simSpeed;
            state.simTime += dt;

            engine.controls.autoRotate = false;

            if (state.mode === "orbital") {
                engine.cloudPoints.rotation.y = state.simTime * 0.25;
                engine.atomCore.nucleusGroup.rotation.y += dt * 0.45;
                engine.atomCore.aura.rotation.y += dt * 0.55;
                engine.atomCore.aura.rotation.x += dt * 0.25;
                const pulse = 1 + Math.sin(state.simTime * 3.6) * 0.05;
                engine.atomCore.aura.scale.setScalar(pulse);
                engine.atomCore.halo.scale.setScalar(pulse * 1.04);
            } else if (state.mode === "tunnel") {
                if (!state.isPaused && state.simSpeed > 0) {
                    const steps = Math.max(1, Math.round(TDSE_STEPS_PER_FRAME * state.simSpeed));
                    tdse.step(steps);
                    updateTDSEMesh();
                    syncHUD(false);
                }
            } else {
                engine.surfMat.uniforms.uTime.value = state.simTime;
                engine.surfMat.uniforms.uPhaseFreq.value = state.phaseFreq;
                engine.surfMat.uniforms.uAmp.value = Math.max(0.5, state.surfaceAmp);
                engine.surfMat.uniforms.uK0.value = state.momentumK0;
            }

            if (engine.hitMarker.visible) {
                engine.hitAge += rawDt;
                engine.hitRing.lookAt(engine.camera.position);
                const s = 1 + Math.min(2.4, engine.hitAge * 2.8);
                engine.hitRing.scale.set(s, s, 1);
                engine.hitRing.material.opacity = Math.max(0.1, 0.9 - engine.hitAge * 0.5);
            }

            engine.controls.update();
            engine.composer.render();
        };
        rafId = requestAnimationFrame(animate);
    }

    function rebuildEngine(preserveCamera = false) {
        const prevPos = preserveCamera && engine ? engine.camera.position.clone() : null;
        const prevTarget = preserveCamera && engine ? engine.controls.target.clone() : null;
        const old = engine;
        engine = createSceneEngine();
        if (old) disposeSceneEngine(old);

        if (prevPos && prevTarget) {
            engine.camera.position.copy(prevPos);
            engine.controls.target.copy(prevTarget);
            engine.controls.update();
        }
        applyPreset(state.mode === "orbital" ? state.orbitalKey : state.mode, false);
        startLoop();
    }

    // ---------------- Event Listeners ----------------
    document.querySelectorAll(".preset-btn").forEach((btn) => {
        btn.addEventListener("click", () => applyPreset(btn.dataset.preset));
    });
    document.getElementById("modeSelect")?.addEventListener("change", (e) => {
        const v = e.target.value;
        applyPreset(v === "orbital" ? state.orbitalKey : v, false);
    });
    document.getElementById("orbitalSelect")?.addEventListener("change", (e) => applyPreset(e.target.value));
    document.getElementById("magneticRange")?.addEventListener("input", (e) => {
        state.magneticM = parseInt(e.target.value, 10) || 0;
        document.getElementById("magneticVal").textContent = String(state.magneticM);
        rebuildOrbitalCloud();
        syncHUD(true);
    });
    document.getElementById("toggleBohrShells")?.addEventListener("change", (e) => {
        state.showBohrShells = e.target.checked;
        if (engine) {
            engine.atomCore.shellsGroup.visible = state.mode === "orbital" && state.showBohrShells;
        }
    });
    document.getElementById("momentumRange")?.addEventListener("input", (e) => {
        state.momentumK0 = parseFloat(e.target.value) || 4.6;
        document.getElementById("momentumVal").textContent = state.momentumK0.toFixed(1);
        tdse.resetPacket(state.momentumK0, state.barrierHeight, state.barrierWidth);
        updateBarrierVisuals();
    });
    document.getElementById("barrierHeightRange")?.addEventListener("input", (e) => {
        state.barrierHeight = parseFloat(e.target.value) || 0;
        document.getElementById("barrierHeightVal").textContent = state.barrierHeight.toFixed(1);
        updateBarrierVisuals();
    });
    document.getElementById("barrierWidthRange")?.addEventListener("input", (e) => {
        state.barrierWidth = parseFloat(e.target.value) || 1.2;
        document.getElementById("barrierWidthVal").textContent = state.barrierWidth.toFixed(1);
        updateBarrierVisuals();
    });
    document.getElementById("firePacketBtn")?.addEventListener("click", () => {
        tdse.resetPacket(state.momentumK0, state.barrierHeight, state.barrierWidth);
        if (engine) engine.hitMarker.visible = false;
        state.lastHit = null;
        updateBarrierVisuals();
    });
    document.getElementById("phaseFreqRange")?.addEventListener("input", (e) => {
        state.phaseFreq = parseFloat(e.target.value) || 4.5;
        document.getElementById("phaseFreqVal").textContent = state.phaseFreq.toFixed(1);
    });
    document.getElementById("surfaceAmpRange")?.addEventListener("input", (e) => {
        state.surfaceAmp = parseFloat(e.target.value) || 2.6;
        document.getElementById("surfaceAmpVal").textContent = state.surfaceAmp.toFixed(1);
        if (engine) engine.surfMat.uniforms.uAmp.value = state.surfaceAmp;
    });
    document.getElementById("playPauseBtn")?.addEventListener("click", (e) => {
        state.isPaused = !state.isPaused;
        e.currentTarget.textContent = state.isPaused ? "Play" : "Pause";
    });
    document.getElementById("measureBtn")?.addEventListener("click", sampleParticle);
    document.getElementById("toggleAxes")?.addEventListener("change", (e) => {
        state.showAxes = e.target.checked;
        if (engine) engine.guidesGroup.visible = state.showAxes;
    });
    document.getElementById("toggleSlice")?.addEventListener("change", (e) => {
        state.showSlice = e.target.checked;
        if (engine) engine.slicePlane.visible = state.mode === "orbital" && state.showSlice;
    });
    document.getElementById("prevTheoryStep")?.addEventListener("click", () => goToTheoryStep(state.theoryIndex - 1));
    document.getElementById("nextTheoryStep")?.addEventListener("click", () => goToTheoryStep(state.theoryIndex + 1));

    document.getElementById("resetSim")?.addEventListener("click", () => {
        state.orbitalKey = "2p";
        state.magneticM = 0;
        state.momentumK0 = 4.6;
        state.barrierHeight = 11.0;
        state.barrierWidth = 1.2;
        state.phaseFreq = 4.5;
        state.surfaceAmp = 2.6;
        state.cloudGlow = FIXED_CLOUD_GLOW;
        state.simSpeed = FIXED_SIM_SPEED;
        state.isPaused = false;
        state.showAxes = true;
        state.showSlice = false;
        state.showBohrShells = false;
        state.theoryIndex = 1;
        state.lastHit = null;

        document.getElementById("momentumRange").value = "4.6";
        document.getElementById("momentumVal").textContent = "4.6";
        document.getElementById("barrierHeightRange").value = "11.0";
        document.getElementById("barrierHeightVal").textContent = "11.0";
        document.getElementById("barrierWidthRange").value = "1.2";
        document.getElementById("barrierWidthVal").textContent = "1.2";
        document.getElementById("phaseFreqRange").value = "4.5";
        document.getElementById("phaseFreqVal").textContent = "4.5";
        document.getElementById("surfaceAmpRange").value = "2.6";
        document.getElementById("surfaceAmpVal").textContent = "2.6";
        document.getElementById("playPauseBtn").textContent = "Pause";
        document.getElementById("toggleAxes").checked = true;
        document.getElementById("toggleSlice").checked = false;
        const bohrChk = document.getElementById("toggleBohrShells");
        if (bohrChk) bohrChk.checked = false;

        tdse.resetPacket(state.momentumK0, state.barrierHeight, state.barrierWidth);
        rebuildEngine(false);
        renderTheoryStep();
    });

    const langBtn = document.getElementById("lang-toggle");
    if (langBtn) {
        langBtn.addEventListener("click", () => {
            setTimeout(renderTheoryStep, 50);
        });
    }

    // Hover Tooltip
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    canvas.addEventListener("pointermove", (e) => {
        if (!engine || !engine.barrierGroup.visible || !tooltipEl) {
            if (tooltipEl) {
                tooltipEl.classList.remove("visible");
                tooltipEl.style.display = "none";
            }
            return;
        }
        const r = canvas.getBoundingClientRect();
        pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        raycaster.setFromCamera(pointer, engine.camera);
        const info = raycaster.intersectObject(engine.slabMesh, false)[0]?.object?.userData?.componentInfo;
        if (info) {
            document.getElementById("tooltipCategory").textContent = info.category;
            document.getElementById("tooltipCategory").style.color = info.color || "#00ffcc";
            document.getElementById("tooltipName").textContent = info.name;
            document.getElementById("tooltipDesc").textContent = info.desc;
            if (tooltipDot) {
                tooltipDot.style.background = info.color || "#00ffcc";
                tooltipDot.style.boxShadow = `0 0 8px ${info.color || "#00ffcc"}`;
            }
            tooltipEl.style.borderColor = `${info.color || "#38bdf8"}55`;
            tooltipEl.classList.add("visible");
            tooltipEl.style.display = "block";
            tooltipEl.setAttribute("aria-hidden", "false");
            tooltipEl.style.left = `${Math.min(window.innerWidth - 275, e.clientX + 14)}px`;
            tooltipEl.style.top = `${Math.min(window.innerHeight - 110, e.clientY + 14)}px`;
        } else {
            tooltipEl.classList.remove("visible");
            tooltipEl.style.display = "none";
            tooltipEl.setAttribute("aria-hidden", "true");
        }
    });

    canvas.addEventListener("pointerleave", () => {
        if (tooltipEl) {
            tooltipEl.classList.remove("visible");
            tooltipEl.style.display = "none";
            tooltipEl.setAttribute("aria-hidden", "true");
        }
    });

    // Context loss & recovery
    canvas.addEventListener("webglcontextlost", (e) => {
        e.preventDefault();
        isDisposingForLoss = true;
        loopGeneration++;
        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        if (contextLostEl) contextLostEl.style.display = "flex";
    });
    canvas.addEventListener("webglcontextrestored", () => {
        if (contextLostEl) contextLostEl.style.display = "none";
        isDisposingForLoss = false;
        rebuildEngine(true);
        renderTheoryStep();
    });

    // Responsive ResizeObserver
    const resizeObserver = new ResizeObserver(() => {
        if (!engine || isDisposingForLoss) return;
        const w = Math.max(1, Math.floor(container.clientWidth));
        const h = Math.max(1, Math.floor(container.clientHeight));
        engine.camera.aspect = w / h;
        engine.camera.updateProjectionMatrix();
        engine.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_DPR));
        engine.renderer.setSize(w, h, false);
        engine.composer.setSize(w, h);
        engine.bloomPass.resolution.set(w, h);
    });
    resizeObserver.observe(container);

    window.addEventListener("beforeunload", () => {
        loopGeneration++;
        if (rafId !== null) cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        disposeSceneEngine(engine);
    });

    // Initialize
    engine = createSceneEngine();
    applyPreset("2p");
    renderTheoryStep();
    startLoop();
});
