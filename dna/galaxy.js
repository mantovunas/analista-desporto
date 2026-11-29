/**
 * dna/galaxy.js — Team DNA Galaxy View (Three.js)
 * Esfera 3D interativa onde cada equipa é uma partícula posicionada por similaridade tática (UMAP 3D).
 * Carregamento lazy via dynamic import quando o separador "Team DNA" é aberto.
 */

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

let scene, camera, renderer, controls, particles, particleData;
let tooltip, raycaster, mouse;
let isMobile = /Mobi|Android/i.test(navigator.userAgent);
let prefersReducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
let dnaData = null;
let selectedTeam = null;
let animationId = null;

// Cores por liga (acessíveis, colorblind-safe)
const LEAGUE_COLORS = {
    "Premier League": 0x3772FF,
    "Championship": 0xE6B800,
    "La Liga": 0xEE252A,
    "La Liga 2": 0xF5A623,
    "Serie A": 0x0098DB,
    "Serie B": 0x6FCF97,
    "Bundesliga": 0xD0091B,
    "Bundesliga 2": 0x0066CC,
    "Ligue 1": 0x0033A0,
    "Ligue 2": 0x86C8FA,
    "Liga Portugal": 0x006847,
    "Eredivisie": 0xFF6C00,
    "Liga Bélgica": 0xFDDA24,
    "Liga Escócia": 0x0065BD,
    "Liga Turquia": 0xE30613,
};

function leagueColor(league) {
    return new THREE.Color(LEAGUE_COLORS[league] || 0x888888);
}

function leagueColorHex(league) {
    return LEAGUE_COLORS[league] || 0x888888;
}

// ===== INIT =====
export async function init() {
    const container = document.getElementById("dna");
    if (!container) {
        console.error("[DNA] Container #dna não encontrado");
        return;
    }

    console.log("[DNA] init() started");

    // Verifica WebGL
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    if (!gl) {
        container.innerHTML = `
            <div class="card">
                <h2>🧬 Team DNA</h2>
                <p class="muted">O seu browser não suporta WebGL — necessário para a visualização 3D.</p>
                <p class="muted">Tente num browser moderno (Chrome, Firefox, Safari, Edge).</p>
            </div>
        `;
        return;
    }

    console.log("[DNA] WebGL OK");

    // UI inicial
    container.innerHTML = `
        <div class="dna-toolbar">
            <div class="dna-filters">
                <label for="dnaLiga">Liga</label>
                <select id="dnaLiga"><option value="">Todas</option></select>
                <label for="dnaEpoca">Época</label>
                <select id="dnaEpoca"><option value="">Todas</option></select>
                <label for="dnaHomeAway">Casa/Fora</label>
                <select id="dnaHomeAway">
                    <option value="overall">Geral</option>
                    <option value="home">Casa</option>
                    <option value="away">Fora</option>
                </select>
                <label for="dnaSearch">Procurar equipa</label>
                <input type="text" id="dnaSearch" placeholder="Ex: Benfica, Bayern, Arsenal…" autocomplete="off">
            </div>
            <div class="dna-legend" id="dnaLegend"></div>
        </div>
        <div class="dna-canvas-wrap" id="dnaCanvasWrap"></div>
        <div class="dna-panel" id="dnaPanel" style="display:none"></div>
    `;

    console.log("[DNA] UI injected");

    // Carrega dados
    container.querySelector("#dnaCanvasWrap").innerHTML =
        '<div style="text-align:center;padding:40px"><div style="font-size:28px">🧬</div><div class="muted" style="margin-top:8px">A carregar dados táticos…</div></div>';

    try {
        console.log("[DNA] Loading data...");
        await loadDNAData();
        console.log("[DNA] Data loaded, setting up scene...");
        await setupScene(container);
        console.log("[DNA] Scene setup done");
        populateFilters();
        bindFilters();
        bindSearch();
        animate();
        console.log("[DNA] init() complete");

        // Expor para debug
        window.__DNA_DEBUG = { particles, particleData, scene, camera, renderer, controls };
    } catch (e) {
        console.error("DNA init error:", e);
        container.innerHTML = `
            <div class="card">
                <h2>🧬 Team DNA</h2>
                <p class="muted" style="color:var(--bad)">Erro: ${e.message}</p>
                <button class="btn sec" onclick="location.reload()">Recarregar</button>
            </div>
        `;
    }
}

async function loadDNAData() {
    const base = /github\.io$/.test(location.hostname)
        ? `https://raw.githubusercontent.com/mantovunas/analista-desporto/main/historico/`
        : "historico/";
    const resp = await fetch(base + "team_dna.json?t=" + Date.now());
    if (!resp.ok) throw new Error("Não foi possível carregar team_dna.json");
    const json = await resp.json();
    dnaData = json;
    console.log(`[DNA] Carregado: ${json.teams.length} equipas, ${json.feature_names.length} features`);
}

async function setupScene(container) {
    console.log("[DNA] setupScene() started");
    const wrap = container.querySelector("#dnaCanvasWrap");
    if (!wrap) {
        console.error("[DNA] #dnaCanvasWrap not found");
        return;
    }
    wrap.innerHTML = "";
    const width = wrap.clientWidth;
    const height = Math.max(500, window.innerHeight * 0.65);
    console.log(`[DNA] Canvas size: ${width}x${height}`);

    if (width === 0 || height === 0) {
        console.error("[DNA] Canvas has zero size!");
        return;
    }

    // Renderer
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    wrap.appendChild(renderer.domElement);
    console.log("[DNA] Renderer created");

    // Scene
    scene = new THREE.Scene();

    // Camera
    camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(0, 0, 3.5);

    // Controls
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.enablePan = true;
    controls.minDistance = 1.5;
    controls.maxDistance = 8;
    controls.autoRotate = !prefersReducedMotion;
    controls.autoRotateSpeed = 0.3;

    // Lights
    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambient);
    const dir1 = new THREE.DirectionalLight(0xffffff, 0.5);
    dir1.position.set(2, 3, 4);
    scene.add(dir1);
    const dir2 = new THREE.DirectionalLight(0xffffff, 0.3);
    dir2.position.set(-2, -1, -3);
    scene.add(dir2);

    // Particles
    await createParticles();
    console.log("[DNA] Particles created, count:", particleData?.length);

    // Raycaster for hover/click
    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2();

    // Tooltip
    tooltip = document.createElement("div");
    tooltip.className = "dna-tooltip";
    document.body.appendChild(tooltip);

    // Events
    renderer.domElement.addEventListener("mousemove", onMouseMove);
    renderer.domElement.addEventListener("click", onClick);
    renderer.domElement.addEventListener("touchstart", onTouchStart, { passive: true });
    renderer.domElement.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("resize", onResize);

    // Legend
    buildLegend();
    console.log("[DNA] setupScene() complete");
}

async function createParticles() {
    console.log("[DNA] createParticles() started");
    if (!dnaData) {
        console.error("[DNA] No dnaData!");
        return;
    }

    // Carrega atlas de texturas (logos das equipas)
    let atlasTexture = null;
    let atlasUVMap = {};
    try {
        const [texResp, uvResp] = await Promise.all([
            fetch("dna/atlas.png"),
            fetch("dna/atlas.json?t=" + Date.now())
        ]);
        if (texResp.ok && uvResp.ok) {
            const blob = await texResp.blob();
            const bitmap = await createImageBitmap(blob);
            atlasTexture = new THREE.CanvasTexture(bitmap);
            atlasTexture.needsUpdate = true;
            atlasUVMap = await uvResp.json();
            console.log("[DNA] Atlas carregado:", Object.keys(atlasUVMap).length, "sprites");
        }
    } catch (e) {
        console.warn("[DNA] Falha a carregar atlas, uso fallback de cor:", e);
    }

    const teams = dnaData.teams;
    const count = teams.length;
    console.log(`[DNA] Creating ${count} particles`);

    // Geometry for Points (single vertex per particle)
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const atlasUVs = new Float32Array(count * 4); // u1, v1, u2, v2

    const color = new THREE.Color();

    particleData = teams.map((t, i) => {
        const c = leagueColor(t.league);
        // Posição inicial (esfera) — será atualizada com coords 3D se existirem
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const r = 1.2 + Math.random() * 0.3;
        const x = r * Math.sin(phi) * Math.cos(theta);
        const y = r * Math.sin(phi) * Math.sin(theta);
        const z = r * Math.cos(phi);

        positions[i * 3] = x;
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = z;

        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;

        // Tamanho baseado no xG médio (para baseSize attribute)
        const baseSize = 0.015 + (t.meta?.avg_xg || 1) * 0.008;
        sizes[i] = 1.0; // size attribute = 1.0 (visible), baseSize controls actual size

        // UV do atlas para esta equipa
        const key = `${t.name}|${t.league}`;
        const uv = atlasUVMap[key] || { u1: 0, v1: 0, u2: 0, v2: 0 };
        atlasUVs[i * 4] = uv.u1;
        atlasUVs[i * 4 + 1] = uv.v1;
        atlasUVs[i * 4 + 2] = uv.u2;
        atlasUVs[i * 4 + 3] = uv.v2;

        return {
            name: t.name,
            league: t.league,
            season: t.season,
            home_away: t.home_away,
            meta: t.meta,
            coords3d: t.coords3d,
            index: i,
            baseSize: baseSize,
            atlasUV: uv,
        };
    });

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('atlasUV', new THREE.BufferAttribute(atlasUVs, 4));
    // Atributo extra: baseSize para o shader escalar
    const baseSizes = new Float32Array(count);
    particleData.forEach((p, i) => { baseSizes[i] = p.baseSize; });
    geo.setAttribute('baseSize', new THREE.BufferAttribute(baseSizes, 1));
    console.log("[DNA] Geometry attributes set");

    // Shader personalizado: partículas com logo do atlas + fallback cor + glow/halo
    const particleVertexShader = `
        attribute float size;
        attribute float baseSize;
        attribute vec3 color;
        attribute vec4 atlasUV; // u1, v1, u2, v2
        varying vec3 vColor;
        varying float vSize;
        varying vec4 vAtlasUV;
        void main() {
            vColor = color;
            vSize = baseSize;
            vAtlasUV = atlasUV;
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = size * (300.0 / -mvPosition.z); // sizeAttenuation manual
            gl_Position = projectionMatrix * mvPosition;
        }
    `;

    const particleFragmentShader = `
        uniform sampler2D atlasTexture;
        uniform bool hasAtlas;
        varying vec3 vColor;
        varying float vSize;
        varying vec4 vAtlasUV;
        void main() {
            // Coordenadas normalizadas do ponto (-1 a 1)
            vec2 uv = gl_PointCoord - 0.5;
            float dist = length(uv) * 2.0; // 0 no centro, 1 na borda

            // Círculo suave com glow
            float circle = 1.0 - smoothstep(0.35, 0.5, dist);
            float glow = 1.0 - smoothstep(0.15, 0.5, dist);

            vec3 color;
            float alpha;

            if (hasAtlas && vAtlasUV.z > 0.0 && vAtlasUV.w > 0.0) {
                // Tem logo no atlas - mapear gl_PointCoord para UV do atlas
                vec2 logoUV = vec2(
                    mix(vAtlasUV.x, vAtlasUV.z, gl_PointCoord.x),
                    mix(vAtlasUV.y, vAtlasUV.w, gl_PointCoord.y)
                );
                vec4 texColor = texture2D(atlasTexture, logoUV);
                // Usa cor da textura se tiver alpha, senão usa cor da liga
                if (texColor.a > 0.1) {
                    color = texColor.rgb * circle;
                    color += texColor.rgb * glow * 0.6;
                    alpha = max(texColor.a * circle, texColor.a * glow * 0.4);
                } else {
                    // Fallback: cor da liga
                    color = vColor * circle;
                    color += vColor * glow * 0.6;
                    alpha = max(circle, glow * 0.4);
                }
            } else {
                // Fallback: cor da liga
                color = vColor * circle;
                color += vColor * glow * 0.6;
                alpha = max(circle, glow * 0.4);
            }

            gl_FragColor = vec4(color, alpha);
        }
    `;

    const mat = new THREE.ShaderMaterial({
        uniforms: {
            atlasTexture: { value: atlasTexture },
            hasAtlas: { value: atlasTexture !== null },
        },
        vertexShader: particleVertexShader,
        fragmentShader: particleFragmentShader,
        transparent: true,
        depthWrite: false,
        vertexColors: true,
        blending: THREE.AdditiveBlending, // brilho aditivo para glow
    });

    particles = new THREE.Points(geo, mat);
    scene.add(particles);
    console.log("[DNA] Points added to scene (custom shader with atlas)");

    // Se temos coords 3D do UMAP, anima para lá
    if (particleData.some(p => p.coords3d)) {
        animateToUmap();
    }
    console.log("[DNA] createParticles() complete");
}

function animateToUmap() {
    const duration = 1500;
    const start = performance.now();
    const posAttr = particles.geometry.attributes.position;

    function animateFrame(now) {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3); // ease-out cubic

        particleData.forEach((p, i) => {
            if (p.coords3d) {
                const targetX = p.coords3d[0] * 1.5;
                const targetY = p.coords3d[1] * 1.5;
                const targetZ = p.coords3d[2] * 1.5;

                // Posição atual
                const currX = posAttr.getX(i);
                const currY = posAttr.getY(i);
                const currZ = posAttr.getZ(i);

                // Interpola
                const nx = currX + (targetX - currX) * eased;
                const ny = currY + (targetY - currY) * eased;
                const nz = currZ + (targetZ - currZ) * eased;

                posAttr.setXYZ(i, nx, ny, nz);
            }
        });
        posAttr.needsUpdate = true;

        if (t < 1) {
            requestAnimationFrame(animateFrame);
        }
    }
    requestAnimationFrame(animateFrame);
}

function populateFilters() {
    if (!dnaData) return;
    const teams = dnaData.teams;

    const ligas = [...new Set(teams.map(t => t.league))].sort();
    const epocas = [...new Set(teams.map(t => t.season))].sort((a, b) => b.localeCompare(a));

    const ligaSel = document.getElementById("dnaLiga");
    const epocaSel = document.getElementById("dnaEpoca");

    ligas.forEach(l => ligaSel.add(new Option(l, l)));
    epocas.forEach(e => epocaSel.add(new Option(e, e)));
}

function bindFilters() {
    const ligaSel = document.getElementById("dnaLiga");
    const epocaSel = document.getElementById("dnaEpoca");
    const haSel = document.getElementById("dnaHomeAway");

    [ligaSel, epocaSel, haSel].forEach(sel => {
        sel.addEventListener("change", filterParticles);
    });
}

function bindSearch() {
    const input = document.getElementById("dnaSearch");
    let debounce;
    input.addEventListener("input", () => {
        clearTimeout(debounce);
        debounce = setTimeout(() => {
            const query = input.value.trim().toLowerCase();
            if (query) {
                // Limpa filtros para garantir que a equipa aparece
                document.getElementById("dnaLiga").value = "";
                document.getElementById("dnaEpoca").value = "";
                document.getElementById("dnaHomeAway").value = "overall";
            }
            filterParticles();
            highlightSearch(query);
            if (query) {
                // Auto-zoom + abre painel na primeira correspondência
                const match = particleData.find(p => p.name.toLowerCase().includes(query));
                if (match) {
                    zoomToParticle(match.index);
                    showTeamPanel(match.index);
                }
            }
        }, 150);
    });
}

function filterParticles() {
    if (!particles || !particleData) return;

    const liga = document.getElementById("dnaLiga").value;
    const epoca = document.getElementById("dnaEpoca").value;
    const ha = document.getElementById("dnaHomeAway").value;

    const posAttr = particles.geometry.attributes.position;
    const colorAttr = particles.geometry.attributes.color;
    const sizeAttr = particles.geometry.attributes.size;
    const baseSizeAttr = particles.geometry.attributes.baseSize;
    const color = new THREE.Color();

    particleData.forEach((p, i) => {
        let show = true;
        if (liga && p.league !== liga) show = false;
        if (epoca && p.season !== epoca) show = false;
        if (ha && p.home_away !== ha) show = false;

        if (show) {
            // Posiciona normalmente
            if (p.coords3d) {
                posAttr.setXYZ(i, p.coords3d[0] * 1.5, p.coords3d[1] * 1.5, p.coords3d[2] * 1.5);
            }
            // baseSize controla o tamanho real no shader
            baseSizeAttr.setX(i, p.baseSize);
            // size = 1 (visível) ou 0 (escondido) - multiplicador no vertex shader
            sizeAttr.setX(i, 1.0);
            color.setHex(leagueColorHex(p.league));
            colorAttr.setXYZ(i, color.r, color.g, color.b);
        } else {
            // Esconde (move para longe + size 0)
            posAttr.setXYZ(i, 999, 999, 999);
            sizeAttr.setX(i, 0.0);
        }
    });
    posAttr.needsUpdate = true;
    colorAttr.needsUpdate = true;
    sizeAttr.needsUpdate = true;
    baseSizeAttr.needsUpdate = true;
}

function zoomToParticle(index) {
    if (!particles || !particleData || index >= particleData.length) {
        console.warn("[DNA] zoomToParticle: invalid index", index);
        return;
    }

    const p = particleData[index];

    // Usa coords3d se existir, senão posição atual do buffer
    let target;
    if (p.coords3d) {
        target = new THREE.Vector3(
            p.coords3d[0] * 1.5,
            p.coords3d[1] * 1.5,
            p.coords3d[2] * 1.5
        );
    } else {
        const posAttr = particles.geometry.attributes.position;
        target = new THREE.Vector3(
            posAttr.getX(index),
            posAttr.getY(index),
            posAttr.getZ(index)
        );
    }

    // Validação de segurança: target deve ser finito e não estar em 999,999,999
    if (!isFinite(target.x) || !isFinite(target.y) || !isFinite(target.z) ||
        Math.abs(target.x) > 100 || Math.abs(target.y) > 100 || Math.abs(target.z) > 100) {
        console.warn("[DNA] zoomToParticle: target inválido", target, "para", p.name);
        return;
    }

    console.log("[DNA] zoomToParticle:", p.name, "target:", target);

    // Anima camera para a partícula
    const distance = 2.5;
    const startPos = camera.position.clone();
    const startTarget = controls.target.clone();
    const duration = 800;
    const startTime = performance.now();

    function animateCamera(now) {
        const t = Math.min(1, (now - startTime) / duration);
        const eased = 1 - Math.pow(1 - t, 3); // ease-out cubic

        camera.position.lerpVectors(startPos, target.clone().add(new THREE.Vector3(0, 0, distance)), eased);
        controls.target.lerpVectors(startTarget, target, eased);
        controls.update();

        if (t < 1) {
            requestAnimationFrame(animateCamera);
        }
    }
    requestAnimationFrame(animateCamera);
}

function highlightSearch(query) {
    if (!particles || !particleData) return;

    const colorAttr = particles.geometry.attributes.color;
    const color = new THREE.Color();

    particleData.forEach((p, i) => {
        const matches = query && p.name.toLowerCase().includes(query);
        if (matches) {
            color.setHex(0xFFD700); // dourado
        } else {
            color.setHex(leagueColorHex(p.league));
        }
        colorAttr.setXYZ(i, color.r, color.g, color.b);
    });
    colorAttr.needsUpdate = true;
}

function buildLegend() {
    if (!dnaData) return;
    const teams = dnaData.teams;
    const ligas = [...new Set(teams.map(t => t.league))].sort();
    const legend = document.getElementById("dnaLegend");
    legend.innerHTML = ligas.map(l =>
        `<span style="--c:#${leagueColorHex(l).toString(16).padStart(6,'0')}">${l}</span>`
    ).join("");
}

// ===== INTERACTION =====
function onMouseMove(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    updateTooltip(event.clientX, event.clientY);
}

function onTouchStart(event) {
    if (event.touches.length === 1) {
        const rect = renderer.domElement.getBoundingClientRect();
        mouse.x = ((event.touches[0].clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((event.touches[0].clientY - rect.top) / rect.height) * 2 + 1;
        updateTooltip(event.touches[0].clientX, event.touches[0].clientY);
    }
}

function onTouchMove(event) {
    if (event.touches.length === 1) {
        event.preventDefault(); // permite orbit controls
        const rect = renderer.domElement.getBoundingClientRect();
        mouse.x = ((event.touches[0].clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((event.touches[0].clientY - rect.top) / rect.height) * 2 + 1;
        updateTooltip(event.touches[0].clientX, event.touches[0].clientY);
    }
}

function onClick(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    pickParticle();
}

function pickParticle() {
    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObject(particles);
    if (intersects.length > 0) {
        const idx = intersects[0].index; // Points usa .index, não .instanceId
        showTeamPanel(idx);
    }
}

function updateTooltip(clientX, clientY) {
    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObject(particles);
    if (intersects.length > 0) {
        const idx = intersects[0].index;
        const p = particleData[idx];
        tooltip.innerHTML = `
            <strong>${p.name}</strong><br>
            <span style="color:#${leagueColorHex(p.league).toString(16).padStart(6,'0')}">${p.league}</span>
            ${p.season !== "current" ? ` · ${p.season}` : ""}
            ${p.home_away !== "overall" ? ` · ${p.home_away}` : ""}
            <br><small>${p.meta?.games || "?"} jogos · xG ${p.meta?.avg_xg?.toFixed(2) || "?"}</small>
        `;
        tooltip.style.left = (clientX + 16) + "px";
        tooltip.style.top = (clientY - 16) + "px";
        tooltip.style.opacity = "1";
    } else {
        tooltip.style.opacity = "0";
    }
}

// ===== TEAM PANEL =====
function showTeamPanel(idx) {
    console.log("[DNA] showTeamPanel:", idx);
    if (!particleData || idx >= particleData.length) {
        console.warn("[DNA] showTeamPanel: invalid index", idx);
        return;
    }
    const p = particleData[idx];
    selectedTeam = p;
    const panel = document.getElementById("dnaPanel");
    if (!panel) {
        console.error("[DNA] dnaPanel element not found!");
        return;
    }

    // Busca similares (via WASM se disponível, senão JS)
    findSimilar(p.name).then(similar => {
        console.log("[DNA] Similares encontrados:", similar.length);
        panel.innerHTML = buildPanelHTML(p, similar);
        panel.style.display = "block";
        panel.classList.add("open"); // para mobile CSS

        // Fecha ao clicar fora
        document.addEventListener("click", closePanelOutside, { once: true });

        // Botão fechar
        panel.querySelector(".dna-panel-close")?.addEventListener("click", () => {
            panel.style.display = "none";
            panel.classList.remove("open");
            selectedTeam = null;
        });
    }).catch(e => {
        console.error("[DNA] showTeamPanel error:", e);
    });
}

function closePanelOutside(e) {
    const panel = document.getElementById("dnaPanel");
    if (panel.style.display !== "none" && !panel.contains(e.target)) {
        panel.style.display = "none";
        selectedTeam = null;
    }
}

async function findSimilar(teamName) {
    // Tenta WASM primeiro
    if (window.dnaWasm && window.dnaWasm.knn_similarity) {
        try {
            const input = { teams: dnaData.teams, query_name: teamName, k: 10 };
            const result = await window.dnaWasm.knn_similarity(input);
            return result.similar;
        } catch (e) {
            console.warn("WASM knn falhou, usando JS:", e);
        }
    }
    // Fallback JS
    return findSimilarJS(teamName);
}

function findSimilarJS(teamName) {
    const teams = dnaData.teams;
    const query = teams.find(t => t.name === teamName);
    if (!query) return [];

    const results = teams
        .filter(t => t.name !== teamName)
        .map(t => ({
            name: t.name,
            league: t.league,
            similarity: cosineSimilarity(query.features, t.features),
        }))
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, 10);
    return results;
}

function cosineSimilarity(a, b) {
    if (a.length !== b.length) return 0;
    let dot = 0, na = 0, nb = 0;
    for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        na += a[i] * a[i];
        nb += b[i] * b[i];
    }
    return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

function buildPanelHTML(p, similar) {
    const top5 = similar.slice(0, 5);
    const badges = styleBadges(p);

    return `
        <div class="dna-panel-header">
            <button class="dna-panel-close" aria-label="Fechar">✕</button>
            <h2>${p.name}</h2>
            <div class="dna-panel-meta">
                <span style="color:#${leagueColorHex(p.league).toString(16).padStart(6,'0')}">${p.league}</span>
                ${p.season !== "current" ? ` · ${p.season}` : ""}
                ${p.home_away !== "overall" ? ` · ${p.home_away === "home" ? "🏠 Casa" : "✈️ Fora"}` : ""}
            </div>
        </div>
        <div class="dna-panel-body">
            <div class="dna-panel-left">
                <h3>Perfil Tático</h3>
                <canvas id="dnaRadar" width="300" height="300"></canvas>
                <div class="dna-badges">${badges.map(b => `<span class="badge">${b}</span>`).join("")}</div>
            </div>
            <div class="dna-panel-right">
                <h3>Gémeos Táticos (outras ligas)</h3>
                <ul class="dna-similar-list">
                    ${top5.map((s, i) => `
                        <li>
                            <span class="sim-rank">${i + 1}</span>
                            <span class="sim-name">${s.name}</span>
                            <span class="sim-league" style="color:#${leagueColorHex(s.league).toString(16).padStart(6,'0')}">${s.league}</span>
                            <span class="sim-score">${(s.similarity * 100).toFixed(0)}%</span>
                        </li>
                    `).join("")}
                </ul>
                <p class="muted" style="font-size:12px;margin-top:8px">
                    Baseado em ${dnaData.feature_names.length} features táticas normalizadas por liga.
                    Similaridade = cosseno entre vetores de features (1.0 = idêntico).
                </p>
            </div>
        </div>
    `;

    // Desenha radar chart
    setTimeout(() => drawRadarChart(p), 0);
}

function styleBadges(p) {
    // Heurísticas simples baseadas nas features (índices conhecidos do FEATURE_NAMES)
    const f = p.meta ? {} : {}; // não temos features brutas aqui facilmente
    // Para já, badges genéricos baseados na liga/força
    const badges = [];
    const xg = p.meta?.avg_xg || 0;
    if (xg > 1.8) badges.push("⚔️ Ataque forte");
    if (xg < 1.0) badges.push("🛡️ Baixo xG");
    badges.push("📊 Perfil tático único");
    return badges;
}

// Expor globalmente para setTimeout/callbacks
window.drawRadarChart = function drawRadarChart(p) {
    const canvas = document.getElementById("dnaRadar");
    if (!canvas) {
        console.warn("[DNA] drawRadarChart: canvas #dnaRadar não encontrado");
        return;
    }
    const ctx = canvas.getContext("2d");
    const w = canvas.width, h = canvas.height;
    const cx = w / 2, cy = h / 2, r = Math.min(w, h) * 0.38;

    // Features para radar (subconjunto legível)
    const radarFeatures = [
        { idx: 0, label: "Posse", max: 3 },      // possession_pct (normalizado ~ -2 a +2)
        { idx: 2, label: "Prog. Passes", max: 3 },
        { idx: 4, label: "Pressing (PPDA)", max: 3, invert: true },
        { idx: 7, label: "Entradas 1/3", max: 3 },
        { idx: 10, label: "xG/Shot", max: 3 },
        { idx: 13, label: "Contra-ataques", max: 3 },
        { idx: 15, label: "Bola Parada", max: 3 },
        { idx: 17, label: "Intercepções", max: 3 },
        { idx: 21, label: "Disciplina", max: 3, invert: true },
    ];

    // Encontra features desta equipa
    const team = dnaData.teams.find(t => t.name === p.name && t.league === p.league && t.season === p.season && t.home_away === p.home_away);
    if (!team) return;
    const feats = team.features;

    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(cx, cy);

    // Grid
    for (let level = 1; level <= 3; level++) {
        ctx.beginPath();
        for (let i = 0; i < radarFeatures.length; i++) {
            const angle = (i / radarFeatures.length) * Math.PI * 2 - Math.PI / 2;
            const rr = (level / 3) * r;
            const x = Math.cos(angle) * rr;
            const y = Math.sin(angle) * rr;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = "var(--line)";
        ctx.lineWidth = 1;
        ctx.stroke();
    }

    // Eixos
    radarFeatures.forEach((rf, i) => {
        const angle = (i / radarFeatures.length) * Math.PI * 2 - Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
        ctx.strokeStyle = "var(--line)";
        ctx.lineWidth = 1;
        ctx.stroke();

        // Label
        const lx = Math.cos(angle) * (r + 20);
        const ly = Math.sin(angle) * (r + 20);
        ctx.fillStyle = "var(--ink)";
        ctx.font = "11px var(--sans)";
        ctx.textAlign = lx > 0 ? "left" : "right";
        ctx.textBaseline = ly > 0 ? "top" : "bottom";
        ctx.fillText(rf.label, lx, ly);
    });

    // Dados da equipa
    ctx.beginPath();
    radarFeatures.forEach((rf, i) => {
        let val = feats[rf.idx] || 0;
        val = Math.max(-rf.max, Math.min(rf.max, val)) / rf.max; // -1 a 1
        if (rf.invert) val = -val;
        const rr = Math.max(0, val) * r; // só positivo para visual
        const angle = (i / radarFeatures.length) * Math.PI * 2 - Math.PI / 2;
        const x = Math.cos(angle) * rr;
        const y = Math.sin(angle) * rr;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = "rgba(228, 55, 44, 0.25)";
    ctx.fill();
    ctx.strokeStyle = "#e4372c";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Média da liga (placeholder: 0)
    ctx.beginPath();
    radarFeatures.forEach((rf, i) => {
        const angle = (i / radarFeatures.length) * Math.PI * 2 - Math.PI / 2;
        const x = 0, y = 0;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = "var(--muted)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
}

// ===== ANIMATION LOOP =====
function animate() {
    try {
        animationId = requestAnimationFrame(animate);
        controls.update();

        // Auto-rotate pause on hover
        if (controls.autoRotate && !renderer.domElement.matches(":hover")) {
            // auto-rotate handled by controls
        }

        renderer.render(scene, camera);
    } catch (e) {
        console.error("[DNA] Render error:", e);
        // Continua o loop mesmo com erro
        animationId = requestAnimationFrame(animate);
    }
}

function onResize() {
    const wrap = document.getElementById("dnaCanvasWrap");
    if (!wrap || !renderer || !camera) return;
    const width = wrap.clientWidth;
    const height = Math.max(500, window.innerHeight * 0.65);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
}

// ===== CLEANUP =====
export function destroy() {
    if (animationId) cancelAnimationFrame(animationId);
    if (renderer) renderer.dispose();
    if (particles) {
        particles.geometry.dispose();
        particles.material.dispose();
    }
    if (tooltip) tooltip.remove();
    window.removeEventListener("resize", onResize);
    const canvas = document.querySelector("#dnaCanvasWrap canvas");
    if (canvas) {
        canvas.removeEventListener("mousemove", onMouseMove);
        canvas.removeEventListener("click", onClick);
        canvas.removeEventListener("touchstart", onTouchStart);
        canvas.removeEventListener("touchmove", onTouchMove);
    }
}

// ===== WASM LOADER =====
export async function loadWasm() {
    if (window.dnaWasm) return window.dnaWasm;
    try {
        const mod = await import("./wasm/dna_wasm.js");
        await mod.default();
        window.dnaWasm = mod;
        console.log("[DNA] WASM carregado");
        return mod;
    } catch (e) {
        console.warn("[DNA] WASM não disponível, usando JS fallback:", e);
        return null;
    }
}

// Auto-load WASM when module loads
loadWasm();