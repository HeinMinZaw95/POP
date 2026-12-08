// ==========================================
// 1. THEME SWITCHER ENGINE
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
    const themeToggle = document.getElementById("theme-toggle");
    const body = document.body;
    const themeIcon = themeToggle ? themeToggle.querySelector(".material-symbols-outlined") : null;

    const savedTheme = localStorage.getItem("portfolio-theme") || "dark";
    if (savedTheme === "light") {
        body.classList.remove("dark-theme");
        body.classList.add("light-theme");
        if (themeIcon) themeIcon.textContent = "dark_mode";
    }

    if (themeToggle) {
        themeToggle.addEventListener("click", () => {
            const toggleThemeLogic = () => {
                if (body.classList.contains("dark-theme")) {
                    body.classList.remove("dark-theme");
                    body.classList.add("light-theme");
                    localStorage.setItem("portfolio-theme", "light");
                    if (themeIcon) themeIcon.textContent = "dark_mode";
                } else {
                    body.classList.remove("light-theme");
                    body.classList.add("dark-theme");
                    localStorage.setItem("portfolio-theme", "dark");
                    if (themeIcon) themeIcon.textContent = "light_mode";
                }
            };

            if (!document.startViewTransition) {
                toggleThemeLogic();
            } else {
                document.startViewTransition(() => toggleThemeLogic());
            }
        });
    }
});

// ==========================================
// 2. RUNTIME LANGUAGE TOGGLE SYSTEM
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
    const langToggle = document.getElementById("lang-toggle");
    const langText = langToggle ? langToggle.querySelector(".lang-text") : null;
    let currentLang = localStorage.getItem("portfolio-lang") || "en";

    const updateDOMText = (lang) => {
        const translatableElements = document.querySelectorAll("[data-en]");
        
        translatableElements.forEach(el => el.classList.add("text-swapping"));
        if (langText) langText.classList.add("text-swapping");

        setTimeout(() => {
            translatableElements.forEach(el => {
                const translation = el.getAttribute(`data-${lang}`);
                if (translation) {
                    el.textContent = translation;
                }
                el.classList.remove("text-swapping");
                el.classList.add("text-swapped-in");
            });

            if (langText) {
                langText.textContent = lang === "en" ? "MM" : "EN";
                langText.classList.remove("text-swapping");
                langText.classList.add("text-swapped-in");
            }
        }, 200);

        setTimeout(() => {
            translatableElements.forEach(el => el.classList.remove("text-swapped-in"));
            if (langText) langText.classList.remove("text-swapped-in");
        }, 450);
    };

    document.querySelectorAll("[data-en]").forEach(el => {
        const translation = el.getAttribute(`data-${currentLang}`);
        if (translation) el.textContent = translation;
    });
    if (langText) langText.textContent = currentLang === "en" ? "MM" : "EN";

    if (langToggle) {
        langToggle.addEventListener("click", () => {
            currentLang = currentLang === "en" ? "mm" : "en";
            localStorage.setItem("portfolio-lang", currentLang);
            updateDOMText(currentLang);

       // မေးခွန်းအသစ် ပြန်မလဲဘဲ ရွေးထားပြီးသား မေးခွန်း ၃ ပုဒ်ကို ဘာသာစကားပဲ ပြောင်းပေးမည်
        if (typeof window.renderQuiz === "function") {
            window.renderQuiz();
        }
        });
    }
});

// ==========================================
// 3. HERO ROLE TEXT INTERVAL ENGINE
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
    const subtitleElement = document.getElementById("dynamic-subtitle");
    
    const rolesEN = ["Motion Graphic Designer", "3D Multimedia Artist", "Visual Content Creator"];
    const rolesMM = ["မိုရှင်းဂရပ်ဖစ် ဒီဇိုင်နာ", "၃ဒီ မာလ်တီမီဒီယာ ပညာရှင်", "ဗီဒီယို ဖန်တီးမှု ဒါရိုက်တာ"];
    let currentRoleIndex = 0;

    if (subtitleElement) {
        setInterval(() => {
            const activeLang = localStorage.getItem("portfolio-lang") || "en";
            const currentRolesList = activeLang === "en" ? rolesEN : rolesMM;
            
            subtitleElement.style.opacity = '0';
            subtitleElement.style.transform = 'translateY(5px)';
            
            setTimeout(() => {
                currentRoleIndex = (currentRoleIndex + 1) % currentRolesList.length;
                subtitleElement.textContent = currentRolesList[currentRoleIndex];
                subtitleElement.style.opacity = '1';
                subtitleElement.style.transform = 'translateY(0)';
            }, 300);
        }, 3500);
    }
});

// ==========================================
// 4. IMAGE CONTRAST SLIDER
// ==========================================
const slider = document.getElementById('slider');
const foreground = document.getElementById('foreground');
const line = document.getElementById('line');
const button = document.getElementById('button');

if (slider && foreground && line && button) {
    let animationFrameId;
    let isUserInteracting = false;
    let startTime = null;

    const updateSplit = (percentage) => {
        const cappedPercent = Math.max(0, Math.min(100, percentage));
        foreground.style.clipPath = `polygon(0 0, ${cappedPercent}% 0, ${cappedPercent}% 100%, 0 100%)`;
        line.style.left = `${cappedPercent}%`;
        button.style.left = `${cappedPercent}%`;
    };

    const handleMove = (clientX) => {
        stopAutoMovement();
        const rect = slider.getBoundingClientRect();
        const percentage = ((clientX - rect.left) / rect.width) * 100;
        updateSplit(percentage);
    };

    const animatePeek = (timestamp) => {
        if (isUserInteracting) return;
        if (!startTime) startTime = timestamp;
        const autoPercentage = 50 + (Math.sin((timestamp - startTime) * 0.0015) * 12);
        updateSplit(autoPercentage);
        animationFrameId = requestAnimationFrame(animatePeek);
    };

    const stopAutoMovement = () => {
        if (!isUserInteracting) {
            isUserInteracting = true;
            cancelAnimationFrame(animationFrameId);
            line.style.transition = 'none';
            button.style.transition = 'none';
            foreground.style.transition = 'none';
        }
    };

    line.style.transition = 'left 0.1s ease-out';
    button.style.transition = 'left 0.1s ease-out';
    foreground.style.transition = 'clip-path 0.1s ease-out';
    animationFrameId = requestAnimationFrame(animatePeek);

    slider.addEventListener('mousemove', (e) => handleMove(e.clientX));
    slider.addEventListener('touchmove', (e) => {
        if (e.touches.length > 0) handleMove(e.touches[0].clientX);
    }, { passive: true });
    slider.addEventListener('mouseenter', stopAutoMovement);
    slider.addEventListener('touchstart', stopAutoMovement, { passive: true });
}

// ==========================================
// 5. ACCORDION CARD CONTROLLER
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
    const accordionHeaders = document.querySelectorAll('.accordion-header');
    const accordionItems = document.querySelectorAll('.accordion-item');
    
    const evaluateResponsiveLayoutBehavior = () => {
        const isMobileScreen = window.innerWidth <= 768;

        if (isMobileScreen) {
            accordionItems.forEach(item => {
                item.classList.add('active');
            });
        } else {
            accordionItems.forEach((item, index) => {
                if (index === 0) {
                    item.classList.add('active');
                } else {
                    item.classList.remove('active');
                }
            });
        }
    };

    accordionHeaders.forEach(header => {
        header.addEventListener('click', () => {
            if (window.innerWidth > 768) {
                const currentItem = header.parentElement;
                const isAlreadyActive = currentItem.classList.contains('active');

                accordionItems.forEach(item => {
                    item.classList.remove('active');
                });

                if (!isAlreadyActive) {
                    currentItem.classList.add('active');
                }
            }
        });
    });

    evaluateResponsiveLayoutBehavior();

    let resizeDebounceTimeout;
    window.addEventListener('resize', () => {
        clearTimeout(resizeDebounceTimeout);
        resizeDebounceTimeout = setTimeout(evaluateResponsiveLayoutBehavior, 150);
    });
});

// ==========================================
// 6. VIEWPORT SCROLL REVEAL ENGINE
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
    const revealElements = document.querySelectorAll('.reveal-on-scroll');
    const observer = new IntersectionObserver((entries, obs) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('appeared');
                obs.unobserve(entry.target);
            }
        });
    }, { threshold: 0.1 });

    revealElements.forEach(el => observer.observe(el));
});

// ==========================================
// 7. NAVIGATION CONTROLLER & SCROLLSPY
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
    const menuToggle = document.querySelector('.menu-toggle');
    const navLinks = document.querySelector('.nav-links');
    const trackedSections = document.querySelectorAll('section, footer');
    const dropdown = document.querySelector('.dropdown');
    const dropdownBtn = document.querySelector('.dropdown-btn');

    // Mobile Navigation Drawer Toggle
    if (menuToggle && navLinks) {
        menuToggle.addEventListener('click', (e) => {
            e.stopPropagation();
            navLinks.classList.toggle('mobile-active');
        });

        document.addEventListener('click', (e) => {
            if (!navLinks.contains(e.target) && !menuToggle.contains(e.target)) {
                navLinks.classList.remove('mobile-active');
            }
        });
    }

    // Mobile Dropdown Toggle (Specializations Click Event)
    if (dropdownBtn) {
        dropdownBtn.addEventListener('click', (e) => {
            if (window.innerWidth <= 768) {
                e.preventDefault();
                dropdown.classList.toggle('active');
            }
        });
    }

    // Close Mobile Drawer when selecting sub-menu item
    const allNavSubLinks = document.querySelectorAll('.dropdown-menu a');
    allNavSubLinks.forEach(link => {
        link.addEventListener('click', () => {
            if (window.innerWidth <= 768) {
                navLinks.classList.remove('mobile-active');
            }
        });
    });

    // High-performance Scrollspy
    const processActiveScrollspyTrack = () => {
        const viewportCenterLine = window.innerHeight / 2;
        let activeSectionId = "";

        trackedSections.forEach(section => {
            const boundary = section.getBoundingClientRect();
            if (boundary.top <= viewportCenterLine && boundary.bottom >= viewportCenterLine) {
                activeSectionId = section.getAttribute('id');
            }
        });

        if (window.scrollY < 120) {
            activeSectionId = "home";
        }

        document.querySelectorAll('.nav-links > li > a').forEach(link => {
            const targetHref = link.getAttribute('href');
            if (targetHref === `#${activeSectionId}`) {
                link.classList.add('scroll-active');
            } else {
                link.classList.remove('scroll-active');
            }
        });
    };

    window.addEventListener('scroll', processActiveScrollspyTrack, { passive: true });
    window.addEventListener('resize', processActiveScrollspyTrack, { passive: true });
    processActiveScrollspyTrack();
});

// ==========================================
// 8. 3D MODEL VIEWER TOUCH/POINTER CONTROLLER
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
    const viewer = document.querySelector('#active-3d-model');

    if (viewer) {
        viewer.addEventListener('load', () => {
            viewer.addEventListener('pointerdown', () => viewer.play());
            viewer.addEventListener('pointerup', () => viewer.pause());
            viewer.addEventListener('pointerleave', () => viewer.pause());
        });
    }
});

// ==========================================
// 9. THREE.JS NODE-STYLE BACKGROUND ANIMATION
// ==========================================
document.addEventListener("DOMContentLoaded", () => {
    const container = document.getElementById("three-studio-world-mount");
    const section = document.getElementById("pro-studio-intro");

    if (!container || !section || typeof THREE === "undefined") return;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isLightMode = () => document.body.classList.contains("light-theme");

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
        42,
        Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
        0.1,
        100
    );
    camera.position.set(0.6, 0.4, 9.5);
    camera.lookAt(0.8, 0, 0);

    const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance"
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.75);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xfff5eb, 1.2);
    keyLight.position.set(4, 6, 6);
    scene.add(keyLight);

    const accentLight = new THREE.PointLight(0xee1c4b, 2.0, 18);
    accentLight.position.set(2.5, 1.5, 3.5);
    scene.add(accentLight);

    // Subtle Dot / Node Grid in Background
    const gridHelper = new THREE.GridHelper(24, 30, 0xee1c4b, 0x262b36);
    gridHelper.position.set(0, -2.6, -2.5);
    gridHelper.rotation.x = 0.14;
    gridHelper.material.transparent = true;
    gridHelper.material.opacity = 0.22;
    scene.add(gridHelper);

    const graphGroup = new THREE.Group();
    scene.add(graphGroup);

    // Helper: Build a Node Plate with Header Strip, Param Bars & Input/Output Port Dots
    const createNodeMesh = (cfg) => {
        const group = new THREE.Group();
        const w = cfg.w || 1.9;
        const h = cfg.h || 1.25;
        const d = 0.12;

        // Node body
        const bodyGeo = new THREE.BoxGeometry(w, h, d);
        const bodyMat = new THREE.MeshStandardMaterial({
            color: 0x151821,
            metalness: 0.45,
            roughness: 0.35,
            transparent: true,
            opacity: 0.88
        });
        const body = new THREE.Mesh(bodyGeo, bodyMat);
        group.add(body);

        // Node crisp outline
        const outlineGeo = new THREE.EdgesGeometry(bodyGeo);
        const outlineMat = new THREE.LineBasicMaterial({
            color: cfg.accent || 0xee1c4b,
            transparent: true,
            opacity: 0.75
        });
        group.add(new THREE.LineSegments(outlineGeo, outlineMat));

        // Header bar on top of node
        const headerGeo = new THREE.BoxGeometry(w * 0.94, 0.2, 0.03);
        const headerMat = new THREE.MeshStandardMaterial({
            color: cfg.accent || 0xee1c4b,
            emissive: cfg.accent || 0xee1c4b,
            emissiveIntensity: 0.35,
            roughness: 0.3
        });
        const header = new THREE.Mesh(headerGeo, headerMat);
        header.position.set(0, h * 0.34, d * 0.5 + 0.015);
        group.add(header);

        // Simulated parameter lines inside node
        for (let r = 0; r < 2; r++) {
            const lineGeo = new THREE.BoxGeometry(w * (r === 0 ? 0.72 : 0.52), 0.06, 0.02);
            const lineMat = new THREE.MeshBasicMaterial({
                color: 0x9ca3af,
                transparent: true,
                opacity: 0.55
            });
            const paramLine = new THREE.Mesh(lineGeo, lineMat);
            paramLine.position.set(-w * 0.08, 0.02 - r * 0.22, d * 0.5 + 0.012);
            group.add(paramLine);
        }

        // Input port dot (left) & Output port dot (right)
        const portGeo = new THREE.SphereGeometry(0.08, 12, 12);
        const portMat = new THREE.MeshBasicMaterial({ color: cfg.accent || 0xee1c4b });

        if (cfg.hasInput !== false) {
            const inPort = new THREE.Mesh(portGeo, portMat);
            inPort.position.set(-w * 0.5, 0, d * 0.5 + 0.02);
            group.add(inPort);
        }

        if (cfg.hasOutput !== false) {
            const outPort = new THREE.Mesh(portGeo, portMat);
            outPort.position.set(w * 0.5, 0, d * 0.5 + 0.02);
            group.add(outPort);
        }

        group.position.set(cfg.x, cfg.y, cfg.z);
        group.userData = {
            baseX: cfg.x,
            baseY: cfg.y,
            baseZ: cfg.z,
            phase: cfg.phase || 0,
            bodyMat,
            outlineMat
        };

        return group;
    };

    // Node layout positioned mostly toward the right/mid-right so left text stays super clean
    const nodeConfigs = [
        { x: -0.6, y: 1.25, z: -0.8, w: 1.85, h: 1.15, accent: 0xee1c4b, phase: 0.0, hasInput: true, hasOutput: true },
        { x: 1.75, y: 0.55, z: -0.2, w: 1.95, h: 1.25, accent: 0xe5a93c, phase: 1.2, hasInput: true, hasOutput: true },
        { x: 3.95, y: 1.15, z: -0.9, w: 1.85, h: 1.15, accent: 0x38bdf8, phase: 2.1, hasInput: true, hasOutput: true },
        { x: 1.55, y: -1.25, z: -0.5, w: 1.9, h: 1.2, accent: 0xee1c4b, phase: 3.0, hasInput: true, hasOutput: true },
        { x: 4.05, y: -0.95, z: -0.1, w: 1.95, h: 1.25, accent: 0x22c55e, phase: 4.1, hasInput: true, hasOutput: false }
    ];

    const nodes = nodeConfigs.map((cfg) => {
        const n = createNodeMesh(cfg);
        graphGroup.add(n);
        return n;
    });

    // Connect nodes with curved Bezier wires
    const wirePairs = [
        [0, 1],
        [1, 2],
        [1, 3],
        [3, 4],
        [2, 4]
    ];

    const wireCurves = [];
    const wireLines = [];

    const rebuildWires = () => {
        wireCurves.length = 0;
        wireLines.forEach((line) => graphGroup.remove(line));
        wireLines.length = 0;

        wirePairs.forEach(([fromIdx, toIdx], i) => {
            const a = nodes[fromIdx].position;
            const b = nodes[toIdx].position;
            const p0 = new THREE.Vector3(a.x + 0.92, a.y, a.z + 0.06);
            const p3 = new THREE.Vector3(b.x - 0.92, b.y, b.z + 0.06);
            const dx = (p3.x - p0.x) * 0.5;
            const p1 = new THREE.Vector3(p0.x + dx, p0.y + (i % 2 === 0 ? 0.35 : -0.35), p0.z);
            const p2 = new THREE.Vector3(p3.x - dx, p3.y + (i % 2 === 0 ? -0.35 : 0.35), p3.z);

            const curve = new THREE.CubicBezierCurve3(p0, p1, p2, p3);
            wireCurves.push(curve);

            const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(36));
            const mat = new THREE.LineBasicMaterial({
                color: isLightMode() ? 0x64748b : 0x9ca3af,
                transparent: true,
                opacity: isLightMode() ? 0.55 : 0.38
            });
            const line = new THREE.Line(geo, mat);
            graphGroup.add(line);
            wireLines.push(line);
        });
    };

    rebuildWires();

    // Signal packets moving along Bezier wires
    const packets = wireCurves.map((curve, idx) => {
        const pGeo = new THREE.SphereGeometry(0.055, 10, 10);
        const pMat = new THREE.MeshBasicMaterial({
            color: idx % 2 === 0 ? 0xee1c4b : 0xe5a93c
        });
        const mesh = new THREE.Mesh(pGeo, pMat);
        graphGroup.add(mesh);
        return { mesh, curve, offset: idx * 0.22, speed: 0.18 + (idx % 3) * 0.04 };
    });

    // Theme sync
    const applyThemeToNodes = () => {
        const light = isLightMode();
        gridHelper.material.color.setHex(light ? 0xcbd5e1 : 0x262b36);
        gridHelper.material.opacity = light ? 0.45 : 0.2;

        nodes.forEach((n) => {
            n.userData.bodyMat.color.setHex(light ? 0xffffff : 0x151821);
            n.userData.bodyMat.opacity = light ? 0.82 : 0.88;
        });

        wireLines.forEach((line) => {
            line.material.color.setHex(light ? 0x64748b : 0x9ca3af);
            line.material.opacity = light ? 0.55 : 0.38;
        });
    };

    applyThemeToNodes();

    const themeObserver = new MutationObserver(applyThemeToNodes);
    themeObserver.observe(document.body, { attributes: true, attributeFilter: ["class"] });

    // Subtle pointer parallax over the section
    let pointerX = 0;
    let pointerY = 0;

    section.addEventListener("pointermove", (e) => {
        const rect = section.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        pointerX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerY = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    }, { passive: true });

    section.addEventListener("pointerleave", () => {
        pointerX = 0;
        pointerY = 0;
    });

    const onResize = () => {
        if (!container.clientWidth || !container.clientHeight) return;
        camera.aspect = container.clientWidth / container.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener("resize", onResize);

    let isVisible = true;
    let rafId = null;

    if ("IntersectionObserver" in window) {
        const io = new IntersectionObserver((entries) => {
            isVisible = entries[0]?.isIntersecting ?? true;
            if (isVisible && !rafId) {
                rafId = requestAnimationFrame(animate);
            }
        }, { threshold: 0.05 });
        io.observe(section);
    }

    const clock = new THREE.Clock();

    function animate() {
        rafId = null;
        if (!isVisible) return;

        const t = clock.getElapsedTime();

        // Smooth camera / graph drift + subtle parallax
        const targetRotY = (prefersReducedMotion ? 0 : Math.sin(t * 0.25) * 0.06) + pointerX * 0.08;
        const targetRotX = (prefersReducedMotion ? 0 : Math.cos(t * 0.2) * 0.03) - pointerY * 0.05;

        graphGroup.rotation.y += (targetRotY - graphGroup.rotation.y) * 0.05;
        graphGroup.rotation.x += (targetRotX - graphGroup.rotation.x) * 0.05;

        // Floating node animation
        nodes.forEach((n) => {
            const { baseX, baseY, baseZ, phase } = n.userData;
            if (!prefersReducedMotion) {
                n.position.x = baseX + Math.cos(t * 0.7 + phase) * 0.07;
                n.position.y = baseY + Math.sin(t * 0.95 + phase) * 0.11;
                n.position.z = baseZ + Math.sin(t * 0.6 + phase) * 0.08;
                n.rotation.y = Math.sin(t * 0.5 + phase) * 0.06;
            }
        });

        // Update curved wires & moving packets
        rebuildWires();

        if (!prefersReducedMotion) {
            packets.forEach((pkt, idx) => {
                const curve = wireCurves[idx];
                if (!curve) return;
                const u = (t * pkt.speed + pkt.offset) % 1;
                pkt.mesh.position.copy(curve.getPointAt(u));
            });
        }

        renderer.render(scene, camera);
        rafId = requestAnimationFrame(animate);
    }

    rafId = requestAnimationFrame(animate);
});
