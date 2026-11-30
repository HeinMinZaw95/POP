document.addEventListener("DOMContentLoaded", () => {
    const canvas = document.getElementById('physics-canvas');
    if (!canvas) return;

    // 1. Scene & Camera Setup
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x06090f);
    scene.fog = new THREE.FogExp2(0x06090f, 0.015);

    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(1.0, 6.2, 18.0);

    const renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        antialias: true,
        powerPreference: "high-performance"
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.target.set(0.8, 0.1, 0);
    controls.minDistance = 6;
    controls.maxDistance = 32;

    // 2. Post-Processing Bloom
    const renderScene = new THREE.RenderPass(scene, camera);
    const bloomPass = new THREE.UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.26,
        0.3,
        0.88
    );
    const composer = new THREE.EffectComposer(renderer);
    composer.addPass(renderScene);
    composer.addPass(bloomPass);

    // 3. Lighting & Industrial Deck
    const ambientLight = new THREE.AmbientLight(0x9cb4d4, 0.85);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.1);
    keyLight.position.set(10, 16, 12);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    scene.add(keyLight);

    const coolFillLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
    coolFillLight.position.set(-10, 6, -8);
    scene.add(coolFillLight);

    const coreGlowLight = new THREE.PointLight(0x00ffcc, 1.8, 15);
    coreGlowLight.position.set(-5.2, 0.2, 0);
    scene.add(coreGlowLight);

    const floorMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(22, 22, 0.3, 64),
        new THREE.MeshStandardMaterial({ color: 0x0d131f, metalness: 0.75, roughness: 0.35 })
    );
    floorMesh.position.y = -4.35;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const gridHelper = new THREE.GridHelper(24, 28, 0x1e3a5f, 0x101c2d);
    gridHelper.position.y = -4.19;
    scene.add(gridHelper);

    // Hoverable Component Registry
    const hoverTargets = [];
    function registerHover(obj, info) {
        obj.traverse((child) => {
            if (child.isMesh) {
                child.userData.componentInfo = info;
                hoverTargets.push(child);
            }
        });
    }

    // Shared Industrial Materials
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.86, roughness: 0.22 });
    const darkAlloyMat = new THREE.MeshStandardMaterial({ color: 0x161f2e, metalness: 0.82, roughness: 0.34 });
    const accentCopperMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.8, roughness: 0.28 });

    const steamPipeMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0x78350f,
        emissiveIntensity: 0.25,
        metalness: 0.55,
        roughness: 0.28,
        transparent: true,
        opacity: 0.34
    });

    const exhaustPipeMat = new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        emissive: 0x1e293b,
        emissiveIntensity: 0.2,
        metalness: 0.65,
        roughness: 0.3,
        transparent: true,
        opacity: 0.34
    });

    const cooledPipeMat = new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        emissive: 0x0c4a6e,
        emissiveIntensity: 0.32,
        metalness: 0.6,
        roughness: 0.25,
        transparent: true,
        opacity: 0.38
    });

    function buildIndustrialPipe(points, radius, pipeMat) {
        const group = new THREE.Group();
        const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.12);
        const tubeGeo = new THREE.TubeGeometry(curve, 64, radius, 16, false);
        const tubeMesh = new THREE.Mesh(tubeGeo, pipeMat);
        group.add(tubeMesh);

        const flangeGeo = new THREE.CylinderGeometry(radius * 1.38, radius * 1.38, 0.08, 20);
        for (let i = 1; i < points.length - 1; i++) {
            const flange = new THREE.Mesh(flangeGeo, steelMat);
            flange.position.copy(points[i]);
            const prev = points[i - 1];
            const next = points[i + 1];
            const dir = new THREE.Vector3().subVectors(next, prev).normalize();
            flange.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
            group.add(flange);
        }
        return { group, curve };
    }

    function addPipeSupport(x, yTop, z = 0) {
        const heightLen = Math.max(0.2, yTop - (-4.2));
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, heightLen, 12), darkAlloyMat);
        post.position.set(x, -4.2 + heightLen / 2, z);
        scene.add(post);

        const collar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.24), steelMat);
        collar.position.set(x, yTop, z);
        scene.add(collar);
    }

    function createSteamCloudTexture(innerColor, midColor) {
        const c = document.createElement('canvas');
        c.width = 96;
        c.height = 96;
        const ctx = c.getContext('2d');
        const g = ctx.createRadialGradient(48, 48, 3, 48, 48, 45);
        g.addColorStop(0, innerColor);
        g.addColorStop(0.5, midColor);
        g.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 96, 96);
        return new THREE.CanvasTexture(c);
    }

    const hotSteamTex = createSteamCloudTexture('rgba(255, 247, 214, 0.72)', 'rgba(251, 191, 36, 0.24)');
    const exhaustSteamTex = createSteamCloudTexture('rgba(241, 245, 249, 0.62)', 'rgba(186, 230, 253, 0.18)');

    // 4. Reactor Core Assembly (Left: x = -5.2)
    const reactorGroup = new THREE.Group();
    reactorGroup.position.set(-5.2, 0, 0);
    scene.add(reactorGroup);

    const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.5, 0.55, 48), darkAlloyMat);
    basePlinth.position.y = -3.9;
    basePlinth.receiveShadow = true;
    reactorGroup.add(basePlinth);

    const lowerFlange = new THREE.Mesh(new THREE.TorusGeometry(2.65, 0.12, 16, 64), steelMat);
    lowerFlange.rotation.x = Math.PI / 2;
    lowerFlange.position.y = -3.4;
    reactorGroup.add(lowerFlange);

    const upperFlange = new THREE.Mesh(new THREE.TorusGeometry(2.65, 0.12, 16, 64), steelMat);
    upperFlange.rotation.x = Math.PI / 2;
    upperFlange.position.y = 3.1;
    reactorGroup.add(upperFlange);

    const domeCap = new THREE.Mesh(new THREE.SphereGeometry(2.62, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), steelMat);
    domeCap.position.y = 3.1;
    reactorGroup.add(domeCap);

    const vesselShell = new THREE.Mesh(
        new THREE.CylinderGeometry(2.58, 2.58, 6.2, 48, 1, true),
        new THREE.MeshPhysicalMaterial({
            color: 0x7dd3fc,
            transparent: true,
            opacity: 0.14,
            roughness: 0.08,
            metalness: 0.05,
            side: THREE.DoubleSide,
            depthWrite: false
        })
    );
    vesselShell.position.y = -0.15;
    reactorGroup.add(vesselShell);

    const primaryCoolantMat = new THREE.MeshBasicMaterial({
        color: 0x00ffcc,
        transparent: true,
        opacity: 0.04,
        side: THREE.DoubleSide,
        depthWrite: false
    });
    const primaryCoolantColumn = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 1.95, 5.4, 36, 1, true), primaryCoolantMat);
    primaryCoolantColumn.position.y = -0.15;
    reactorGroup.add(primaryCoolantColumn);

    registerHover(reactorGroup, {
        category: 'PRIMARY CORE',
        name: 'Reactor Pressure Vessel',
        desc: 'Houses fuel assemblies, control rods, and internal steam heat-exchanger coil.',
        color: '#00ffcc'
    });

    const coilPoints = [];
    for (let i = 0; i <= 48; i++) {
        const u = i / 48;
        const angle = u * Math.PI * 2 * 4;
        coilPoints.push(new THREE.Vector3(Math.cos(angle) * 2.22, -1.55 + u * 2.9, Math.sin(angle) * 2.22));
    }
    const internalSteamCoil = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPoints), 64, 0.1, 10, false),
        new THREE.MeshStandardMaterial({
            color: 0xf8fafc,
            metalness: 0.8,
            roughness: 0.25,
            transparent: true,
            opacity: 0.65
        })
    );
    reactorGroup.add(internalSteamCoil);
    registerHover(internalSteamCoil, {
        category: 'HEAT EXCHANGER',
        name: 'Secondary Steam Coil',
        desc: 'Transfers core thermal energy into clean secondary steam without mixing primary coolant.',
        color: '#fbbf24'
    });

    const nuclei = [];
    const rodCladdingMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.75, roughness: 0.35 });
    const nucleusGeo = new THREE.IcosahedronGeometry(0.24, 2);

    const fuelCoords = [
        [-0.95, 1.15, 0.35], [0.95, 1.15, -0.35], [0, 1.15, 0.95], [0, 1.15, -0.95],
        [-1.0, 0.0, -0.6], [1.0, 0.0, 0.6], [0, 0.0, 0],
        [-0.95, -1.15, 0.55], [0.95, -1.15, -0.55], [0, -1.15, -0.9]
    ];

    const fuelAssemblyGroup = new THREE.Group();
    fuelCoords.forEach(([x, , z]) => {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 5.0, 12), rodCladdingMat);
        rod.position.set(x, -0.15, z);
        fuelAssemblyGroup.add(rod);
    });

    fuelCoords.forEach(([x, y, z], idx) => {
        const mat = new THREE.MeshStandardMaterial({
            color: 0xf59e0b,
            emissive: 0xea580c,
            emissiveIntensity: 0.55,
            roughness: 0.25,
            metalness: 0.4
        });
        const mesh = new THREE.Mesh(nucleusGeo, mat);
        mesh.position.set(x, y, z);
        fuelAssemblyGroup.add(mesh);
        nuclei.push({ mesh, basePos: new THREE.Vector3(x, y, z), phase: idx * 0.65, hitFlash: 0 });
    });
    reactorGroup.add(fuelAssemblyGroup);
    registerHover(fuelAssemblyGroup, {
        category: 'FISSION FUEL',
        name: 'U-235 Fuel Rods & Nuclei',
        desc: 'Neutron-induced fission releases heat energy and sustains the chain reaction.',
        color: '#f59e0b'
    });

    const controlRods = [];
    const controlRodsGroup = new THREE.Group();
    const absorberMat = new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        emissive: 0x7f1d1d,
        emissiveIntensity: 0.35,
        metalness: 0.75,
        roughness: 0.3
    });
    [[-0.58, -0.58], [0.58, -0.58], [-0.58, 0.58], [0.58, 0.58]].forEach(([rx, rz]) => {
        const rodGroup = new THREE.Group();
        const rodMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.8, 16), absorberMat);
        rodGroup.add(rodMesh);
        rodGroup.position.set(rx, 2.3, rz);
        controlRodsGroup.add(rodGroup);
        controlRods.push(rodGroup);
    });
    reactorGroup.add(controlRodsGroup);
    registerHover(controlRodsGroup, {
        category: 'REACTIVITY CONTROL',
        name: 'Neutron Absorber Control Rods',
        desc: 'Adjusts neutron population and multiplication factor (k) to regulate reactor power.',
        color: '#f87171'
    });

    // 5. Detailed Multi-Stage Steam Turbine with Airfoil Blades & Shroud Rings
    const turbineGroup = new THREE.Group();
    turbineGroup.position.set(1.4, 1.2, 0);
    scene.add(turbineGroup);

    const skidBase = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.35, 2.4), darkAlloyMat);
    skidBase.position.set(0.6, -5.35, 0);
    skidBase.receiveShadow = true;
    scene.add(skidBase);

    [-1.4, 0.1, 2.5].forEach((px) => {
        const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.6, 1.35), steelMat);
        pedestal.position.set(px, -4.0, 0);
        scene.add(pedestal);
    });

    const turbineCasing = new THREE.Mesh(
        new THREE.CylinderGeometry(1.38, 1.68, 2.4, 36, 1, true),
        new THREE.MeshPhysicalMaterial({
            color: 0x94a3b8,
            transparent: true,
            opacity: 0.2,
            roughness: 0.18,
            metalness: 0.78,
            side: THREE.DoubleSide,
            depthWrite: false
        })
    );
    turbineCasing.rotation.z = Math.PI / 2;
    turbineGroup.add(turbineCasing);

    [-0.95, 0, 0.95].forEach((fx) => {
        const flange = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.07, 12, 36), steelMat);
        flange.rotation.y = Math.PI / 2;
        flange.position.x = fx;
        turbineGroup.add(flange);
    });

    const turbineRotor = new THREE.Group();
    const mainShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 4.6, 24), steelMat);
    mainShaft.rotation.z = Math.PI / 2;
    mainShaft.position.x = 0.6;
    turbineRotor.add(mainShaft);

    function createAirfoilBladeGeometry(length, chordWidth) {
        const shape = new THREE.Shape();
        shape.moveTo(-chordWidth * 0.5, 0);
        shape.quadraticCurveTo(0, chordWidth * 0.22, chordWidth * 0.5, 0);
        shape.quadraticCurveTo(0, -chordWidth * 0.14, -chordWidth * 0.5, 0);

        const geo = new THREE.ExtrudeGeometry(shape, {
            depth: length,
            bevelEnabled: true,
            bevelThickness: 0.025,
            bevelSize: 0.02,
            bevelSegments: 2,
            curveSegments: 12
        });

        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
            const zNorm = THREE.MathUtils.clamp(pos.getZ(i) / length, 0, 1);
            const taper = 1 - zNorm * 0.28;
            pos.setX(i, pos.getX(i) * taper);
            pos.setY(i, pos.getY(i) * taper);
        }
        geo.computeVertexNormals();
        return geo;
    }

    const bladeMat = new THREE.MeshStandardMaterial({
        color: 0x2dd4bf,
        emissive: 0x0f766e,
        emissiveIntensity: 0.28,
        metalness: 0.85,
        roughness: 0.18
    });

    const shroudMat = new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        metalness: 0.88,
        roughness: 0.2
    });

    const stageConfigs = [
        { x: -0.75, hubR: 0.34, bladeLen: 0.44, chord: 0.22, count: 14 },
        { x: 0.0,   hubR: 0.38, bladeLen: 0.62, chord: 0.26, count: 16 },
        { x: 0.75,  hubR: 0.42, bladeLen: 0.78, chord: 0.30, count: 18 }
    ];

    stageConfigs.forEach((st, sIdx) => {
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(st.hubR, st.hubR, 0.28, 28), steelMat);
        disc.rotation.z = Math.PI / 2;
        disc.position.x = st.x;
        turbineRotor.add(disc);

        const tipRadius = st.hubR + st.bladeLen;
        const shroud = new THREE.Mesh(new THREE.TorusGeometry(tipRadius, 0.026, 10, 40), shroudMat);
        shroud.rotation.y = Math.PI / 2;
        shroud.position.x = st.x;
        turbineRotor.add(shroud);

        const bladeGeo = createAirfoilBladeGeometry(st.bladeLen, st.chord);
        for (let b = 0; b < st.count; b++) {
            const angle = (b / st.count) * Math.PI * 2;
            const bladeGroup = new THREE.Group();
            const bladeMesh = new THREE.Mesh(bladeGeo, bladeMat);
            bladeMesh.rotation.x = -Math.PI / 2;
            bladeMesh.rotation.y = 0.38 + sIdx * 0.08;
            bladeGroup.add(bladeMesh);
            bladeGroup.position.set(st.x, 0, 0);
            bladeGroup.rotation.x = angle;
            bladeMesh.position.y = st.hubR - 0.02;
            turbineRotor.add(bladeGroup);
        }
    });

    turbineGroup.add(turbineRotor);
    registerHover(turbineRotor, {
        category: 'MECHANICAL POWER',
        name: '3-Stage Airfoil Steam Turbine',
        desc: 'Converts high-pressure steam expansion into rotational shaft torque.',
        color: '#00ffcc'
    });

    const generatorGroup = new THREE.Group();
    const genHousing = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 1.75, 32), darkAlloyMat);
    genHousing.rotation.z = Math.PI / 2;
    genHousing.position.set(2.35, 0, 0);
    generatorGroup.add(genHousing);

    const genBand = new THREE.Mesh(new THREE.CylinderGeometry(1.09, 1.09, 0.35, 32), accentCopperMat);
    genBand.rotation.z = Math.PI / 2;
    genBand.position.set(2.35, 0, 0);
    generatorGroup.add(genBand);
    turbineGroup.add(generatorGroup);
    registerHover(generatorGroup, {
        category: 'ELECTRICAL OUTPUT',
        name: 'Synchronous Generator',
        desc: 'Coupled to the turbine shaft to convert mechanical rotation into electrical power.',
        color: '#fbbf24'
    });

    // 6. Hyperboloid Cooling Tower & Condenser Assembly (Right: x = 7.8)
    const coolingGroup = new THREE.Group();
    coolingGroup.position.set(7.8, 0, 0);
    scene.add(coolingGroup);

    const basinWall = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.85, 0.85, 48), darkAlloyMat);
    basinWall.position.y = -3.75;
    coolingGroup.add(basinWall);

    const condensedWaterPool = new THREE.Mesh(
        new THREE.CylinderGeometry(2.3, 2.3, 0.55, 44),
        new THREE.MeshPhysicalMaterial({
            color: 0x0ea5e9,
            emissive: 0x0369a1,
            emissiveIntensity: 0.35,
            transparent: true,
            opacity: 0.82,
            roughness: 0.1,
            metalness: 0.1
        })
    );
    condensedWaterPool.position.y = -3.35;
    coolingGroup.add(condensedWaterPool);

    const hyperPoints = [];
    const steps = 20;
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const y = THREE.MathUtils.lerp(-3.3, 3.4, t);
        const waistCurve = Math.pow(t - 0.68, 2);
        const radius = 1.35 + waistCurve * 2.15 + (t > 0.68 ? Math.pow(t - 0.68, 2) * 1.4 : 0);
        hyperPoints.push(new THREE.Vector2(radius, y));
    }
    const hyperGeo = new THREE.LatheGeometry(hyperPoints, 48);
    const hyperMat = new THREE.MeshPhysicalMaterial({
        color: 0x64748b,
        metalness: 0.52,
        roughness: 0.34,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.42,
        depthWrite: false
    });
    const hyperTower = new THREE.Mesh(hyperGeo, hyperMat);
    coolingGroup.add(hyperTower);

    [-2.4, -0.8, 0.9, 2.5, 3.4].forEach((ry) => {
        const frac = THREE.MathUtils.clamp((ry + 3.3) / 6.7, 0, 1);
        const r = 1.35 + Math.pow(frac - 0.68, 2) * 2.15 + (frac > 0.68 ? Math.pow(frac - 0.68, 2) * 1.4 : 0);
        const ringRib = new THREE.Mesh(new THREE.TorusGeometry(r, 0.055, 10, 48), steelMat);
        ringRib.rotation.x = Math.PI / 2;
        ringRib.position.y = ry;
        coolingGroup.add(ringRib);
    });

    const sprayRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.15, 0.07, 12, 32),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.6, roughness: 0.25 })
    );
    sprayRing.rotation.x = Math.PI / 2;
    sprayRing.position.y = 1.25;
    coolingGroup.add(sprayRing);

    const packingGrid = new THREE.Mesh(
        new THREE.CylinderGeometry(1.45, 1.65, 0.22, 24),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, transparent: true, opacity: 0.45, wireframe: true })
    );
    packingGrid.position.y = -0.35;
    coolingGroup.add(packingGrid);

    registerHover(coolingGroup, {
        category: 'HEAT REJECTION',
        name: 'Cooling Tower & Condensate Basin',
        desc: 'Condenses exhaust steam into liquid water and collects cooled feedwater in the basin.',
        color: '#38bdf8'
    });

    function createSoftVaporTexture() {
        const c = document.createElement('canvas');
        c.width = 64;
        c.height = 64;
        const ctx = c.getContext('2d');
        const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
        g.addColorStop(0, 'rgba(224, 242, 254, 0.45)');
        g.addColorStop(0.55, 'rgba(186, 230, 253, 0.16)');
        g.addColorStop(1, 'rgba(186, 230, 253, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 64);
        return new THREE.CanvasTexture(c);
    }

    const vaporWisps = [];
    const wispGeo = new THREE.PlaneGeometry(1.5, 1.5);
    const wispTex = createSoftVaporTexture();

    for (let w = 0; w < 14; w++) {
        const mat = new THREE.MeshBasicMaterial({
            map: wispTex,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            side: THREE.DoubleSide
        });
        const mesh = new THREE.Mesh(wispGeo, mat);
        scene.add(mesh);
        vaporWisps.push({
            mesh,
            progress: w / 14,
            driftX: (Math.random() - 0.5) * 0.9,
            driftZ: (Math.random() - 0.5) * 0.9,
            baseScale: 0.75 + (w % 4) * 0.22
        });
    }

    // 7. Orthogonal Industrial Piping + Feedwater Pump + Supports + Flow
    const steamPipe = buildIndustrialPipe([
        new THREE.Vector3(-3.0, 1.2, 0),
        new THREE.Vector3(-1.9, 1.2, 0),
        new THREE.Vector3(-1.9, 1.85, 0),
        new THREE.Vector3(-0.7, 1.85, 0),
        new THREE.Vector3(-0.7, 1.2, 0),
        new THREE.Vector3(0.2, 1.2, 0)
    ], 0.14, steamPipeMat);
    scene.add(steamPipe.group);
    addPipeSupport(-1.3, 1.85);
    registerHover(steamPipe.group, {
        category: 'STEAM HEADER',
        name: 'Main Steam Supply Line',
        desc: 'Delivers pressurized non-radioactive steam from the reactor coil to the turbine.',
        color: '#fbbf24'
    });

    const exhaustPipe = buildIndustrialPipe([
        new THREE.Vector3(2.6, 1.2, 0),
        new THREE.Vector3(4.5, 1.2, 0),
        new THREE.Vector3(4.5, 1.65, 0),
        new THREE.Vector3(5.6, 1.65, 0),
        new THREE.Vector3(5.6, 1.15, 0),
        new THREE.Vector3(6.35, 1.15, 0)
    ], 0.14, exhaustPipeMat);
    scene.add(exhaustPipe.group);
    addPipeSupport(5.05, 1.65);
    registerHover(exhaustPipe.group, {
        category: 'EXHAUST LINE',
        name: 'Turbine Exhaust Steam Line',
        desc: 'Routes spent turbine steam into the condenser/cooling tower for condensation.',
        color: '#cbd5e1'
    });

    const cooledPipe = buildIndustrialPipe([
        new THREE.Vector3(7.8, -3.5, 0),
        new THREE.Vector3(5.4, -3.5, 0),
        new THREE.Vector3(5.4, -2.55, 0),
        new THREE.Vector3(-1.6, -2.55, 0),
        new THREE.Vector3(-1.6, -1.5, 0),
        new THREE.Vector3(-3.0, -1.5, 0)
    ], 0.135, cooledPipeMat);
    scene.add(cooledPipe.group);
    addPipeSupport(0.2, -2.55);
    registerHover(cooledPipe.group, {
        category: 'FEEDWATER LOOP',
        name: 'Cooled Condensate Return Line',
        desc: 'Returns condensed water from the cooling tower basin back to the reactor coil.',
        color: '#38bdf8'
    });

    // Industrial Feedwater / Condensate Pump on Cooled Return Line (x = 3.2, y = -2.55)
    const pumpGroup = new THREE.Group();
    pumpGroup.position.set(3.2, -2.55, 0);
    scene.add(pumpGroup);

    const pumpSkid = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.16, 0.9), darkAlloyMat);
    pumpSkid.position.set(0, -0.45, 0);
    pumpGroup.add(pumpSkid);

    // Pump Casing (volute drum)
    const pumpCasing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.36, 0.34, 28),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.78, roughness: 0.24 })
    );
    pumpCasing.rotation.x = Math.PI / 2;
    pumpCasing.position.set(-0.25, 0, 0);
    pumpGroup.add(pumpCasing);

    // Spinning Pump Impeller Vanes
    const pumpImpeller = new THREE.Group();
    pumpImpeller.position.set(-0.25, 0, 0.18);
    const vaneGeo = new THREE.BoxGeometry(0.05, 0.44, 0.04);
    const vaneMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
    for (let v = 0; v < 4; v++) {
        const vane = new THREE.Mesh(vaneGeo, vaneMat);
        vane.rotation.z = (v / 4) * Math.PI;
        pumpImpeller.add(vane);
    }
    pumpGroup.add(pumpImpeller);

    // Drive Motor attached to Pump
    const pumpMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.68, 24), steelMat);
    pumpMotor.rotation.z = Math.PI / 2;
    pumpMotor.position.set(0.45, -0.05, 0);
    pumpGroup.add(pumpMotor);

    registerHover(pumpGroup, {
        category: 'CIRCULATION PUMP',
        name: 'Condensate Feedwater Pump',
        desc: 'Pressurizes and pumps cooled water back to the reactor heat exchanger.',
        color: '#38bdf8'
    });

    // Realistic Steam Vapor Clouds flowing along Inlet Line, Turbine & Exhaust Line
    const steamClouds = [];
    const cloudPlaneGeo = new THREE.PlaneGeometry(0.62, 0.62);

    for (let i = 0; i < 20; i++) {
        const mat = new THREE.MeshBasicMaterial({
            map: hotSteamTex,
            transparent: true,
            opacity: 0.55,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide
        });
        const mesh = new THREE.Mesh(cloudPlaneGeo, mat);
        scene.add(mesh);
        steamClouds.push({
            mesh,
            t: i / 20,
            jitterY: ((i % 5) - 2) * 0.032,
            jitterZ: (((i * 3) % 5) - 2) * 0.032,
            phase: i * 0.8
        });
    }

    const turbineJets = [];
    for (let j = 0; j < 14; j++) {
        const mat = new THREE.MeshBasicMaterial({
            map: exhaustSteamTex,
            transparent: true,
            opacity: 0.45,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide
        });
        const mesh = new THREE.Mesh(cloudPlaneGeo, mat);
        scene.add(mesh);
        turbineJets.push({
            mesh,
            progress: j / 14,
            angle: (j / 14) * Math.PI * 4,
            radial: 0.18 + (j % 4) * 0.14
        });
    }

    const exhaustClouds = [];
    for (let k = 0; k < 14; k++) {
        const mat = new THREE.MeshBasicMaterial({
            map: exhaustSteamTex,
            transparent: true,
            opacity: 0.45,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide
        });
        const mesh = new THREE.Mesh(cloudPlaneGeo, mat);
        scene.add(mesh);
        exhaustClouds.push({
            mesh,
            t: k / 14,
            jitterY: ((k % 3) - 1) * 0.03,
            jitterZ: (((k * 2) % 3) - 1) * 0.03
        });
    }

    const coldPulses = [];
    function spawnColdPulses(curve, colorHex, targetArr, count = 7) {
        const ringGeo = new THREE.TorusGeometry(0.11, 0.032, 10, 24);
        const mat = new THREE.MeshBasicMaterial({ color: colorHex });
        for (let i = 0; i < count; i++) {
            const mesh = new THREE.Mesh(ringGeo, mat);
            scene.add(mesh);
            targetArr.push({ mesh, curve, t: i / count });
        }
    }
    spawnColdPulses(cooledPipe.curve, 0x38bdf8, coldPulses, 7);

    const condensateDrops = [];
    const dropGeo = new THREE.SphereGeometry(0.085, 10, 10);
    for (let i = 0; i < 30; i++) {
        const mesh = new THREE.Mesh(
            dropGeo,
            new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.88 })
        );
        scene.add(mesh);
        condensateDrops.push({
            mesh,
            progress: i / 30,
            angle: (i / 30) * Math.PI * 6,
            radius: 0.3 + ((i * 7) % 10) * 0.11
        });
    }

    // 8. Primary Core Neutrons (Realistic Glowing Core + Energy Halo) & Shockwaves
    const maxNeutrons = 140;
    const neutrons = [];
    const neutronGeo = new THREE.SphereGeometry(0.072, 16, 16);
    const neutronHaloGeo = new THREE.SphereGeometry(0.145, 14, 14);

    function createNeutron(pos, vel, active = false) {
        const coreMat = new THREE.MeshStandardMaterial({
            color: 0xe0f2fe,
            emissive: 0x38bdf8,
            emissiveIntensity: 1.85,
            roughness: 0.15,
            metalness: 0.1,
            transparent: true,
            opacity: active ? 0.98 : 0,
            depthWrite: false
        });
        const mesh = new THREE.Mesh(neutronGeo, coreMat);
        mesh.position.copy(pos);

        const haloMat = new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: active ? 0.28 : 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        const halo = new THREE.Mesh(neutronHaloGeo, haloMat);
        mesh.add(halo);

        reactorGroup.add(mesh);
        return { mesh, halo, vel: vel.clone(), active, life: 0, maxLife: 2.0 };
    }

    for (let i = 0; i < maxNeutrons; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 2.0 + Math.random() * 1.5;
        neutrons.push(
            createNeutron(
                new THREE.Vector3((Math.random() - 0.5) * 1.3, (Math.random() - 0.5) * 1.7, (Math.random() - 0.5) * 1.3),
                new THREE.Vector3(Math.cos(angle) * speed, (Math.random() - 0.5) * 1.4, Math.sin(angle) * speed),
                i < 12
            )
        );
    }

    const shockwaves = [];
    const shockGeo = new THREE.RingGeometry(0.15, 0.24, 28);

    function triggerShockwave(origin) {
        if (shockwaves.length >= 14) return;
        const ring = new THREE.Mesh(
            shockGeo,
            new THREE.MeshBasicMaterial({ color: 0x00ffcc, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
        );
        ring.position.copy(origin);
        ring.lookAt(camera.position);
        reactorGroup.add(ring);
        shockwaves.push({ mesh: ring, age: 0, maxAge: 0.5 });
    }

    // 9. Raycaster Hover Tooltip Logic
    const raycaster = new THREE.Raycaster();
    const pointerNDC = new THREE.Vector2();
    const tooltipEl = document.getElementById('component-tooltip');
    const tooltipTag = document.getElementById('tooltipCategory');
    const tooltipName = document.getElementById('tooltipName');
    const tooltipDesc = document.getElementById('tooltipDesc');
    const tooltipDot = document.getElementById('tooltipDot');

    function positionTooltip(clientX, clientY) {
        if (!tooltipEl) return;
        const pad = 16;
        const rect = tooltipEl.getBoundingClientRect();
        const tw = rect.width || 220;
        const th = rect.height || 76;

        let left = clientX + 14;
        let top = clientY + 14;

        if (left + tw > window.innerWidth - pad) {
            left = clientX - tw - 14;
        }
        if (top + th > window.innerHeight - pad) {
            top = clientY - th - 14;
        }
        left = Math.max(pad, left);
        top = Math.max(pad, top);

        tooltipEl.style.left = `${left}px`;
        tooltipEl.style.top = `${top}px`;
    }

    function hideTooltip() {
        canvas.style.cursor = 'grab';
        if (!tooltipEl) return;
        tooltipEl.classList.remove('visible');
        tooltipEl.setAttribute('aria-hidden', 'true');
    }

    canvas.addEventListener('pointermove', (e) => {
        const rect = canvas.getBoundingClientRect();
        pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(pointerNDC, camera);
        const hits = raycaster.intersectObjects(hoverTargets, false);

        if (hits.length > 0 && hits[0].object.userData.componentInfo) {
            const info = hits[0].object.userData.componentInfo;
            canvas.style.cursor = 'pointer';
            if (tooltipEl && tooltipTag && tooltipName && tooltipDesc) {
                tooltipTag.textContent = info.category;
                tooltipTag.style.color = info.color || '#00ffcc';
                tooltipName.textContent = info.name;
                tooltipDesc.textContent = info.desc;
                if (tooltipDot) {
                    tooltipDot.style.background = info.color || '#00ffcc';
                    tooltipDot.style.boxShadow = `0 0 8px ${info.color || '#00ffcc'}`;
                }
                tooltipEl.style.borderColor = `${info.color || '#38bdf8'}55`;
                tooltipEl.classList.add('visible');
                tooltipEl.setAttribute('aria-hidden', 'false');
                positionTooltip(e.clientX, e.clientY);
            }
        } else {
            hideTooltip();
        }
    });

    canvas.addEventListener('pointerleave', hideTooltip);
    canvas.addEventListener('pointerdown', () => {
        canvas.style.cursor = 'grabbing';
    });
    window.addEventListener('pointerup', () => {
        if (canvas.style.cursor === 'grabbing') canvas.style.cursor = 'grab';
    });

    // Realistic PWR Thermal Overheat -> Automatic SCRAM -> Pressure Relief Venting & Core Meltdown
    let coreTempC = 315;          // Normal PWR operating coolant temp (~315 °C)
    let pressureBar = 155;        // Normal PWR primary pressure (~155 bar)
    let isScrammed = false;       // Automatic Emergency SCRAM at ~650 °C (control rods slam down)
    let isMeltedDown = false;     // Zircaloy cladding oxidation & Core Meltdown at ~1200 °C
    let cameraShakeIntensity = 0;

    // Uranium-235 Fuel Consumption & Burnup State
    // ~1 g of fissioned U-235 yields ~1 MW-day (~86.4 GJ); 120 MWt baseline ≈ 120 g/day
    const initialUraniumKg = 50.0; // Active fissile U-235 inventory modeled in simulation (kg)
    let uraniumConsumedGrams = 0;  // Cumulative U-235 consumed (g)
    let fuelRemainingPct = 100.0;  // Remaining fissile U-235 (%)

    // Molten Corium / Slumped Fuel Pool at bottom of the intact Reactor Pressure Vessel
    const coriumPool = new THREE.Mesh(
        new THREE.CylinderGeometry(2.15, 2.35, 0.65, 36),
        new THREE.MeshStandardMaterial({
            color: 0xff3b00,
            emissive: 0xff2200,
            emissiveIntensity: 2.2,
            roughness: 0.4,
            metalness: 0.2,
            transparent: true,
            opacity: 0
        })
    );
    coriumPool.position.y = -3.05;
    coriumPool.visible = false;
    reactorGroup.add(coriumPool);

    // High-pressure Safety Relief Valve (PRV) Steam Vent Plumes at top of Reactor Dome
    const ventSteamPlumes = [];
    const prvTex = createSteamCloudTexture('rgba(255, 255, 255, 0.85)', 'rgba(203, 213, 225, 0.35)');
    const prvGeo = new THREE.PlaneGeometry(1.3, 1.3);
    for (let v = 0; v < 22; v++) {
        const mat = new THREE.MeshBasicMaterial({
            map: prvTex,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            side: THREE.DoubleSide
        });
        const mesh = new THREE.Mesh(prvGeo, mat);
        reactorGroup.add(mesh);
        ventSteamPlumes.push({
            mesh,
            progress: v / 22,
            driftX: (Math.random() - 0.5) * 1.4,
            driftZ: (Math.random() - 0.5) * 1.4,
            speedMult: 0.85 + Math.random() * 0.45
        });
    }

    function triggerEmergencyScram() {
        if (isScrammed) return;
        isScrammed = true;
        cameraShakeIntensity = 0.16;

        const statusEl = document.getElementById('reactorStatus') || document.getElementById('statusVal');
        if (statusEl && !isMeltedDown) {
            statusEl.textContent = 'AUTO SCRAM — CONTROL RODS INSERTED (DECAY HEAT)';
            statusEl.style.color = '#f59e0b';
        }
    }

    function triggerCoreMeltdown() {
        if (isMeltedDown) return;
        isMeltedDown = true;
        isScrammed = true;
        cameraShakeIntensity = 0.28;
        coriumPool.visible = true;

        // Sustained chain reaction stops as fuel geometry slumps & control rods remain inserted
        neutrons.forEach((n) => {
            n.active = false;
            n.mesh.material.opacity = 0;
            if (n.halo) n.halo.material.opacity = 0;
        });

        const statusEl = document.getElementById('reactorStatus') || document.getElementById('statusVal');
        if (statusEl) {
            statusEl.textContent = 'CORE MELTDOWN / STEAM RELIEF VENTING — RESET REQUIRED';
            statusEl.style.color = '#ef4444';
        }
    }

    function resetSimulationState() {
        multiplicationFactor = 1.0;
        coolingFlow = 1.0;
        simSpeed = 1.0;
        coreTempC = 315;
        pressureBar = 155;
        isScrammed = false;
        isMeltedDown = false;
        cameraShakeIntensity = 0;
        uraniumConsumedGrams = 0;
        fuelRemainingPct = 100.0;

        if (multiplicationRange) multiplicationRange.value = "1.0";
        if (multiplicationVal) multiplicationVal.textContent = "1.0";
        if (coolingFlowRange) coolingFlowRange.value = "1.0";
        if (coolingFlowVal) coolingFlowVal.textContent = "1.0";
        if (simSpeedRange) simSpeedRange.value = "1.0";
        if (simSpeedVal) simSpeedVal.textContent = "1.0";

        vesselShell.material.color.setHex(0x7dd3fc);
        vesselShell.material.opacity = 0.14;
        primaryCoolantMat.color.setHex(0x00ffcc);
        primaryCoolantMat.opacity = 0.04;

        coriumPool.visible = false;
        coriumPool.material.opacity = 0;

        fuelAssemblyGroup.position.set(0, 0, 0);
        fuelAssemblyGroup.scale.set(1, 1, 1);

        coreGlowLight.color.setHex(0x00ffcc);
        coreGlowLight.intensity = 1.8;

        nuclei.forEach((n) => {
            n.hitFlash = 0;
            n.mesh.visible = true;
            n.mesh.scale.setScalar(1);
            n.mesh.position.copy(n.basePos);
            n.mesh.material.color.setHex(0xf59e0b);
            n.mesh.material.emissive.setHex(0xea580c);
        });

        ventSteamPlumes.forEach((vp) => {
            vp.mesh.material.opacity = 0;
        });

        neutrons.forEach((n, idx) => {
            const isBase = idx < 14;
            n.active = isBase;
            n.life = 0;
            n.mesh.position.set(
                (Math.random() - 0.5) * 1.3,
                (Math.random() - 0.5) * 1.7,
                (Math.random() - 0.5) * 1.3
            );
            n.mesh.material.opacity = isBase ? 0.98 : 0;
            if (n.halo) n.halo.material.opacity = isBase ? 0.28 : 0;
        });

        const statusEl = document.getElementById('reactorStatus') || document.getElementById('statusVal');
        if (statusEl) {
            statusEl.textContent = 'NOMINAL (315 °C / 155 bar)';
            statusEl.style.color = '#00ffcc';
        }
    }

    // 10. Controls & Telemetry
    let multiplicationFactor = 1.0;
    let coolingFlow = 1.0;
    let simSpeed = 1.0;

    const multiplicationRange = document.getElementById('multiplicationRange');
    const multiplicationVal = document.getElementById('multiplicationVal');
    const coolingFlowRange = document.getElementById('coolingFlowRange');
    const coolingFlowVal = document.getElementById('coolingFlowVal');
    const simSpeedRange = document.getElementById('simSpeedRange');
    const simSpeedVal = document.getElementById('simSpeedVal');
    const powerVal = document.getElementById('powerVal');
    const turbineRpmVal = document.getElementById('turbineRpmVal');
    const uraniumRateVal = document.getElementById('uraniumRateVal');
    const fuelRemainingVal = document.getElementById('fuelRemainingVal');
    const resetBtn = document.getElementById('resetSim');

    if (multiplicationRange) {
        multiplicationRange.addEventListener('input', (e) => {
            multiplicationFactor = parseFloat(e.target.value);
            if (multiplicationVal) multiplicationVal.textContent = multiplicationFactor.toFixed(1);
        });
    }

    if (coolingFlowRange) {
        coolingFlowRange.addEventListener('input', (e) => {
            coolingFlow = parseFloat(e.target.value);
            if (coolingFlowVal) coolingFlowVal.textContent = coolingFlow.toFixed(1);
        });
    }

    if (simSpeedRange) {
        simSpeedRange.addEventListener('input', (e) => {
            simSpeed = parseFloat(e.target.value);
            if (simSpeedVal) simSpeedVal.textContent = simSpeed.toFixed(1);
        });
    }

    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            resetSimulationState();
        });
    }

    function getTargetActiveNeutrons(kVal) {
        if (kVal <= 0.85) return Math.max(4, Math.round(6 * kVal));
        if (kVal <= 1.05) return Math.round(14 + (kVal - 0.85) * 20);
        // Noticeable multiplication growth as k increases above 1.05
        const growth = Math.pow(kVal - 0.55, 2.35) * 26;
        return Math.min(maxNeutrons, Math.max(18, Math.round(16 + growth)));
    }

    function activateNeutron(origin, kVal, count = 1, spreadBoost = 1.0) {
        const targetActive = getTargetActiveNeutrons(kVal);
        let activeCount = neutrons.filter((n) => n.active).length;
        const allowed = Math.min(count, Math.max(0, targetActive - activeCount));

        for (let c = 0; c < allowed; c++) {
            const slot = neutrons.find((n) => !n.active);
            if (!slot) break;

            const theta = Math.random() * Math.PI * 2;
            const phi = (Math.random() - 0.5) * Math.PI * 0.75;
            const speed = (1.85 + kVal * 1.45) * spreadBoost * (0.8 + Math.random() * 0.45);

            slot.mesh.position.copy(origin);
            slot.vel.set(
                Math.cos(theta) * Math.cos(phi) * speed,
                Math.sin(phi) * speed,
                Math.sin(theta) * Math.cos(phi) * speed
            );
            slot.life = 0;
            slot.maxLife = 1.85 + Math.random() * 1.1;
            slot.active = true;
            slot.mesh.material.opacity = 0.98;
            if (slot.halo) slot.halo.material.opacity = 0.28;
            activeCount++;
        }
    }

    // 11. Main Loop
    const clock = new THREE.Clock();
    let simTime = 0;
    let spawnTimer = 0;

    function animate() {
        requestAnimationFrame(animate);

        const rawDt = Math.min(clock.getDelta(), 0.05);
        const dt = rawDt * simSpeed;
        simTime += dt;

        // 1. Realistic PWR Thermal Hydraulics: Fission Heat + Decay Heat vs. Cooling Flow
        // Even after SCRAM stops fission, residual radioactive decay heat (~6.5%) continues
        // and can cause a meltdown if coolingFlow is insufficient!
        const activeK = (isScrammed || isMeltedDown) ? 0.0 : multiplicationFactor;
        const heatGenRate = isMeltedDown
            ? 85.0
            : (isScrammed ? 68.0 : 120.0 * Math.pow(activeK, 2.1));

        const coolingCapacity = 35.0 + coolingFlow * 115.0;
        const targetTemp = 260 + (heatGenRate / Math.max(0.22, coolingFlow)) * 0.52;

        if (!isMeltedDown) {
            const tempRate = heatGenRate > coolingCapacity ? 0.42 : 0.28;
            coreTempC = THREE.MathUtils.lerp(coreTempC, targetTemp, Math.min(1, rawDt * tempRate));
            if (activeK >= 1.45) {
                coreTempC += rawDt * (activeK - 1.35) * 145.0;
            }
            if (coolingFlow < 0.45 && (activeK >= 1.0 || isScrammed)) {
                coreTempC += rawDt * (0.55 - coolingFlow) * 165.0;
            }
        } else {
            coreTempC = THREE.MathUtils.lerp(coreTempC, 1680, Math.min(1, rawDt * 0.5));
        }

        const targetPressure = 155 + Math.max(0, coreTempC - 315) * 0.14;
        pressureBar = THREE.MathUtils.lerp(pressureBar, targetPressure, Math.min(1, rawDt * 1.5));

        // ~650 °C -> Automatic Emergency SCRAM (absorber rods drop fully into core)
        // ~1200 °C -> Fuel cladding failure & Core Meltdown (containment vessel stays intact; vents steam)
        if (!isScrammed && coreTempC >= 650) {
            triggerEmergencyScram();
        }
        if (!isMeltedDown && coreTempC >= 1200) {
            triggerCoreMeltdown();
        }

        cameraShakeIntensity = Math.max(0, cameraShakeIntensity - rawDt * 0.35);

        // 2. Telemetry Readouts (Thermal Power, Temp, Turbine RPM & U-235 Consumption)
        const thermalPower = isMeltedDown
            ? 0
            : (isScrammed ? Math.max(12.0, 120.0 * 0.065) : 120.0 * Math.pow(multiplicationFactor, 2.2));

        // U-235 burn rate (g/day): ~1.05 g/day per MWt of fission heat (0 during SCRAM/meltdown)
        const activeFissionMW = (isScrammed || isMeltedDown) ? 0 : thermalPower;
        const uraniumBurnGramsPerDay = fuelRemainingPct > 0.01 ? activeFissionMW * 1.05 : 0;

        // Advance cumulative fuel burnup (accelerated slightly in sim time so depletion is observable)
        if (uraniumBurnGramsPerDay > 0 && dt > 0) {
            const simDaysElapsed = dt * 0.65;
            uraniumConsumedGrams = Math.min(
                initialUraniumKg * 1000,
                uraniumConsumedGrams + uraniumBurnGramsPerDay * simDaysElapsed
            );
            fuelRemainingPct = Math.max(
                0,
                100.0 * (1.0 - uraniumConsumedGrams / (initialUraniumKg * 1000))
            );
        }

        const effectivePowerForTurbine = fuelRemainingPct <= 0.05 ? thermalPower * 0.15 : thermalPower;
        const turbineFactor = (isMeltedDown || isScrammed)
            ? (isScrammed && !isMeltedDown ? 0.18 : 0)
            : Math.pow(Math.max(0, effectivePowerForTurbine / 120.0), 0.63) * (0.65 + 0.35 * coolingFlow);
        const turbineRpm = Math.round(1500 * turbineFactor);

        if (powerVal) {
            powerVal.textContent = isMeltedDown
                ? `MELTDOWN (${Math.round(coreTempC)} °C)`
                : `${thermalPower.toFixed(1)} MW | ${Math.round(coreTempC)} °C`;
        }
        if (turbineRpmVal) {
            turbineRpmVal.textContent = isMeltedDown ? '0 (TRIPPED)' : turbineRpm.toLocaleString();
        }
        if (uraniumRateVal) {
            uraniumRateVal.textContent = `${uraniumBurnGramsPerDay.toFixed(1)} g/day (${uraniumConsumedGrams.toFixed(1)} g used)`;
        }
        if (fuelRemainingVal) {
            fuelRemainingVal.textContent = `${fuelRemainingPct.toFixed(1)}%`;
            fuelRemainingVal.style.color = fuelRemainingPct < 25 ? '#ef4444' : (fuelRemainingPct < 60 ? '#f59e0b' : '#00ffcc');
        }

        const statusEl = document.getElementById('reactorStatus') || document.getElementById('statusVal');
        if (statusEl && !isMeltedDown) {
            if (isScrammed) {
                statusEl.textContent = `SCRAM ACTIVE (${Math.round(coreTempC)} °C | ${Math.round(pressureBar)} bar)`;
                statusEl.style.color = coreTempC > 950 ? '#ef4444' : '#f59e0b';
            } else if (coreTempC > 460) {
                statusEl.textContent = `HIGH TEMP WARNING (${Math.round(coreTempC)} °C)`;
                statusEl.style.color = '#f59e0b';
            } else {
                statusEl.textContent = `NOMINAL (${Math.round(coreTempC)} °C | ${Math.round(pressureBar)} bar)`;
                statusEl.style.color = '#00ffcc';
            }
        }

        // 3. Control Rods Position (Slam fully into core on SCRAM)
        const targetRodY = (isScrammed || isMeltedDown)
            ? -0.85
            : THREE.MathUtils.lerp(-0.4, 2.8, (multiplicationFactor - 0.5) / 1.3);
        const rodSpeed = (isScrammed || isMeltedDown) ? 14 : 6;
        controlRods.forEach((rod) => {
            rod.position.y = THREE.MathUtils.lerp(rod.position.y, targetRodY, Math.min(1, rawDt * rodSpeed));
        });

        // 4. Core Visuals: Coolant Boiling / Steam Voiding, Glow Shift & Meltdown Slumping
        const heatNorm = THREE.MathUtils.clamp((coreTempC - 315) / 885, 0, 1);

        if (!isMeltedDown) {
            const coolColor = new THREE.Color(0x00ffcc).lerp(new THREE.Color(0xff4500), heatNorm);
            primaryCoolantMat.color.copy(coolColor);
            primaryCoolantMat.opacity = THREE.MathUtils.clamp(0.035 + heatNorm * 0.16, 0.03, 0.22);

            coreGlowLight.color.copy(coolColor);
            coreGlowLight.intensity = 1.2 + multiplicationFactor * 0.9 + heatNorm * 4.2;

            nuclei.forEach((n) => {
                n.hitFlash = Math.max(0, n.hitFlash - dt * 2.8);
                const thermalVib = heatNorm > 0.35 ? (Math.random() - 0.5) * heatNorm * 0.05 : 0;
                const scale = 1 + Math.sin(simTime * (2.5 + multiplicationFactor * 2.0) + n.phase) * 0.05 + n.hitFlash * 0.28 + heatNorm * 0.14;
                n.mesh.scale.setScalar(scale);
                n.mesh.position.set(
                    n.basePos.x + thermalVib,
                    n.basePos.y + thermalVib * 0.6,
                    n.basePos.z - thermalVib * 0.6
                );
                n.mesh.material.emissiveIntensity = 0.45 + multiplicationFactor * 0.35 + n.hitFlash * 0.8 + heatNorm * 1.6;
            });

            if (!isScrammed) {
                const spawnInterval = Math.max(0.11, 0.75 / Math.pow(multiplicationFactor, 1.45));
                spawnTimer += dt;
                if (spawnTimer >= spawnInterval) {
                    spawnTimer = 0;
                    const targetNuc = nuclei[Math.floor(Math.random() * nuclei.length)];
                    const burstCount = multiplicationFactor > 1.25 ? 2 : 1;
                    activateNeutron(targetNuc.basePos, multiplicationFactor, burstCount, 1.0);
                }
            }

            const desiredActive = isScrammed ? 0 : getTargetActiveNeutrons(multiplicationFactor);
            let activeCount = neutrons.filter((n) => n.active).length;

            neutrons.forEach((n) => {
                if (!n.active) return;
                n.life += dt;
                n.mesh.position.addScaledVector(n.vel, dt * (0.68 + multiplicationFactor * 0.58));

                if (isScrammed && Math.random() < rawDt * 4.5) {
                    n.active = false;
                    n.mesh.material.opacity = 0;
                    if (n.halo) n.halo.material.opacity = 0;
                    return;
                }

                for (let i = 0; i < nuclei.length; i++) {
                    const nuc = nuclei[i];
                    if (n.mesh.position.distanceTo(nuc.basePos) < 0.48) {
                        nuc.hitFlash = 1.0;
                        triggerShockwave(nuc.basePos);
                        if (!isScrammed && multiplicationFactor > 1.05 && activeCount < desiredActive) {
                            const offspring = multiplicationFactor > 1.35 ? 2 : 1;
                            activateNeutron(nuc.basePos, multiplicationFactor, offspring, 1.15);
                            activeCount = neutrons.filter((item) => item.active).length;
                        }
                        if ((isScrammed || multiplicationFactor < 0.85) && activeCount > desiredActive) {
                            n.active = false;
                            n.mesh.material.opacity = 0;
                            if (n.halo) n.halo.material.opacity = 0;
                            activeCount--;
                        } else {
                            n.vel.reflect(n.mesh.position.clone().sub(nuc.basePos).normalize());
                            n.life = 0;
                        }
                        break;
                    }
                }

                const radial = Math.hypot(n.mesh.position.x, n.mesh.position.z);
                if (radial > 1.75) {
                    const s = 1.7 / radial;
                    n.mesh.position.x *= s;
                    n.mesh.position.z *= s;
                    n.vel.x *= -1;
                    n.vel.z *= -1;
                }
                if (Math.abs(n.mesh.position.y + 0.15) > 2.2) {
                    n.mesh.position.y = -0.15 + Math.sign(n.mesh.position.y + 0.15) * 2.15;
                    n.vel.y *= -1;
                }

                if (n.life > n.maxLife) {
                    if (activeCount > desiredActive) {
                        n.active = false;
                        n.mesh.material.opacity = 0;
                        if (n.halo) n.halo.material.opacity = 0;
                        activeCount--;
                    } else {
                        n.life = 0;
                    }
                } else if (n.active) {
                    const lifeFade = 1 - Math.max(0, (n.life / n.maxLife - 0.72) / 0.28);
                    n.mesh.material.opacity = 0.98 * lifeFade;
                    if (n.halo) {
                        n.halo.material.opacity = (0.24 + multiplicationFactor * 0.08) * lifeFade;
                        n.halo.scale.setScalar(1 + Math.sin(simTime * 10 + n.maxLife * 5) * 0.12);
                    }
                }
            });
        } else {
            // Core Meltdown State: Pressure Vessel remains intact; fuel assemblies slump downward into molten corium pool
            vesselShell.material.color.setHex(0xfb923c);
            vesselShell.material.opacity = 0.24;
            primaryCoolantMat.color.setHex(0xff3b00);
            primaryCoolantMat.opacity = 0.16;

            coreGlowLight.color.setHex(0xff3300);
            coreGlowLight.intensity = 4.5 + Math.sin(simTime * 6) * 0.6;

            fuelAssemblyGroup.position.y = THREE.MathUtils.lerp(fuelAssemblyGroup.position.y, -1.35, Math.min(1, rawDt * 1.4));
            fuelAssemblyGroup.scale.y = THREE.MathUtils.lerp(fuelAssemblyGroup.scale.y, 0.42, Math.min(1, rawDt * 1.4));
            fuelAssemblyGroup.scale.x = THREE.MathUtils.lerp(fuelAssemblyGroup.scale.x, 1.22, Math.min(1, rawDt * 1.4));
            fuelAssemblyGroup.scale.z = THREE.MathUtils.lerp(fuelAssemblyGroup.scale.z, 1.22, Math.min(1, rawDt * 1.4));

            coriumPool.material.opacity = THREE.MathUtils.lerp(coriumPool.material.opacity, 0.92, Math.min(1, rawDt * 1.5));
            coriumPool.material.emissiveIntensity = 2.0 + Math.sin(simTime * 5) * 0.4;
        }

        // 5. Pressure Relief Valve (PRV) Steam Venting when over-pressurized (> 175 bar) or in Meltdown
        const ventIntensity = isMeltedDown
            ? 1.0
            : THREE.MathUtils.clamp((pressureBar - 175) / 85, 0, 0.85);

        ventSteamPlumes.forEach((vp) => {
            if (ventIntensity <= 0.01) {
                vp.mesh.material.opacity = 0;
                return;
            }
            vp.progress = (vp.progress + rawDt * (0.65 + ventIntensity * 0.75) * vp.speedMult) % 1;
            const p = vp.progress;
            vp.mesh.position.set(
                vp.driftX * (0.2 + p * 1.6) + Math.sin(simTime * 3 + vp.driftX * 5) * 0.18,
                5.35 + p * 3.8,
                vp.driftZ * (0.2 + p * 1.6)
            );
            vp.mesh.lookAt(camera.position);
            vp.mesh.scale.setScalar(0.55 + p * 1.85);
            vp.mesh.material.opacity = Math.sin(p * Math.PI) * 0.65 * ventIntensity;
        });

        // 6. Secondary Steam Loop, Turbine & Cooling Tower
        const steamSpeed = isMeltedDown ? 0 : dt * (0.34 + (isScrammed ? 0.35 : multiplicationFactor) * 0.32);
        const steamIntensity = isMeltedDown
            ? 0
            : THREE.MathUtils.clamp(0.45 + (isScrammed ? 0.3 : multiplicationFactor) * 0.35, 0.25, 1.0);

        steamClouds.forEach((sc) => {
            sc.t = (sc.t + steamSpeed) % 1;
            const pt = steamPipe.curve.getPointAt(sc.t);
            const swell = 0.55 + Math.sin(sc.t * Math.PI) * 0.55;
            sc.mesh.position.set(
                pt.x,
                pt.y + sc.jitterY + Math.sin(simTime * 4 + sc.phase) * 0.02,
                pt.z + sc.jitterZ + Math.cos(simTime * 4 + sc.phase) * 0.02
            );
            sc.mesh.lookAt(camera.position);
            sc.mesh.scale.setScalar(swell);
            sc.mesh.material.opacity = Math.sin(sc.t * Math.PI) * 0.68 * steamIntensity;
        });

        turbineJets.forEach((tj) => {
            tj.progress = (tj.progress + steamSpeed * 1.15) % 1;
            const p = tj.progress;
            const x = THREE.MathUtils.lerp(0.25, 2.45, p);
            const r = tj.radial * (0.65 + p * 1.45);
            const swirl = tj.angle + simTime * (4.5 * Math.max(0.15, turbineFactor));
            tj.mesh.position.set(
                x,
                1.2 + Math.cos(swirl) * r,
                Math.sin(swirl) * r
            );
            tj.mesh.lookAt(camera.position);
            tj.mesh.scale.setScalar(0.55 + p * 0.95);
            tj.mesh.material.opacity = Math.sin(p * Math.PI) * 0.55 * steamIntensity;
        });

        exhaustClouds.forEach((ec) => {
            ec.t = (ec.t + steamSpeed * 0.85) % 1;
            const pt = exhaustPipe.curve.getPointAt(ec.t);
            ec.mesh.position.set(pt.x, pt.y + ec.jitterY, pt.z + ec.jitterZ);
            ec.mesh.lookAt(camera.position);
            ec.mesh.scale.setScalar(0.5 + Math.sin(ec.t * Math.PI) * 0.45);
            ec.mesh.material.opacity = Math.sin(ec.t * Math.PI) * 0.5 * steamIntensity;
        });

        const coldPulseSpeed = dt * (0.25 + coolingFlow * 0.35);
        const upVec = new THREE.Vector3(0, 1, 0);
        coldPulses.forEach((p) => {
            p.t = (p.t + coldPulseSpeed) % 1;
            const pt = p.curve.getPointAt(p.t);
            const tan = p.curve.getTangentAt(p.t).normalize();
            p.mesh.position.copy(pt);
            p.mesh.quaternion.setFromUnitVectors(upVec, tan);
        });

        pumpImpeller.rotation.z -= dt * (7.5 * (0.5 + coolingFlow * 0.7));
        turbineRotor.rotation.x += dt * (4.8 * turbineFactor);

        const condenseRate = dt * (0.35 + coolingFlow * 0.45);
        condensateDrops.forEach((d) => {
            d.progress = (d.progress + condenseRate) % 1;
            const y = THREE.MathUtils.lerp(1.2, -3.15, d.progress);
            const swirl = d.angle + simTime * 1.2;
            d.mesh.position.set(
                7.8 + Math.cos(swirl) * d.radius,
                y,
                Math.sin(swirl) * d.radius
            );
            d.mesh.scale.setScalar(0.65 + d.progress * 0.65);
        });

        const wispRate = dt * (0.22 + coolingFlow * 0.16);
        const wispStrength = THREE.MathUtils.clamp(0.45 + coolingFlow * 0.25, 0.35, 0.95);
        vaporWisps.forEach((w) => {
            w.progress = (w.progress + wispRate) % 1;
            const p = w.progress;
            w.mesh.position.set(
                7.8 + w.driftX * (0.3 + p * 1.1) + Math.sin(simTime * 1.4 + w.driftX * 4) * 0.15,
                3.45 + p * 2.3,
                w.driftZ * (0.3 + p * 1.1)
            );
            w.mesh.lookAt(camera.position);
            w.mesh.scale.setScalar(w.baseScale * (0.65 + p * 1.15));
            const fade = Math.sin(p * Math.PI);
            w.mesh.material.opacity = fade * 0.32 * wispStrength;
        });

        condensedWaterPool.position.y = -3.35 + Math.sin(simTime * 3) * 0.02;

        for (let i = shockwaves.length - 1; i >= 0; i--) {
            const sw = shockwaves[i];
            sw.age += dt;
            const progress = sw.age / sw.maxAge;
            if (progress >= 1) {
                reactorGroup.remove(sw.mesh);
                sw.mesh.geometry.dispose();
                sw.mesh.material.dispose();
                shockwaves.splice(i, 1);
            } else {
                sw.mesh.scale.setScalar(1 + progress * 2.8);
                sw.mesh.material.opacity = (1 - progress) * 0.8;
                sw.mesh.lookAt(camera.position);
            }
        }

        const shakeOffset = new THREE.Vector3();
        if (cameraShakeIntensity > 0.001) {
            shakeOffset.set(
                (Math.random() - 0.5) * cameraShakeIntensity,
                (Math.random() - 0.5) * cameraShakeIntensity,
                (Math.random() - 0.5) * cameraShakeIntensity
            );
            camera.position.add(shakeOffset);
        }

        controls.update();
        composer.render();

        if (shakeOffset.lengthSq() > 0) {
            camera.position.sub(shakeOffset);
        }
    }

    animate();

    window.addEventListener('resize', () => {
        const w = Math.max(1, canvas.clientWidth);
        const h = Math.max(1, canvas.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        composer.setSize(w, h);
        bloomPass.resolution.set(w, h);
    });
});