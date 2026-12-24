// The 3D scenes on three event pages. Each page calls startHero('earth' | 'engine' | 'builds').
//   earth  - Earth cut open to its core, with a satellite, a belt of rocks and gems, and the Moon
//   engine - a Stirling heat engine turning a generator that lights a bulb
//   builds - all six build events running on one platform
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const TAU = Math.PI * 2;
const glossy = (color, extra = {}) => new THREE.MeshPhysicalMaterial({
    color, metalness: 0.2, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, ...extra });
const add = (parent, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m;
};
const tube = (parent, points, r, mat) =>
    add(parent, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), Math.max(8, points.length * 3), r, 10), mat);

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
const rod = (parent, a, b, r, mat, sides = 12) => {        // straight bar from a to b
    const m = add(parent, new THREE.CylinderGeometry(r, r, a.distanceTo(b), sides), mat);
    m.position.copy(a).lerp(b, 0.5); m.quaternion.setFromUnitVectors(V(0, 1), b.clone().sub(a).normalize()); return m;
};
const axisZ = m => { m.rotation.x = Math.PI / 2; return m; };
const axisX = m => { m.rotation.z = Math.PI / 2; return m; };

// soft round glow, used for light bulbs, flames and the Earth's core
let glowMap;
function glow(parent, color, size, opacity, x = 0, y = 0, z = 0) {
    if (!glowMap) {
        const c = document.createElement('canvas'); c.width = c.height = 128;
        const ctx = c.getContext('2d'), g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
        g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128); glowMap = new THREE.CanvasTexture(c);
    }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.scale.setScalar(size); s.position.set(x, y, z); parent.add(s); return s;
}

// ---------- Earth, cut open to its core ----------
const NOISE = `
    float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float noise(vec3 x) {
        vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
    }
    float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }`;
const VERT = `varying vec3 vPos; varying vec3 vN;
    void main() { vPos = position; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const END = `
    #include <tonemapping_fragment>
    #include <colorspace_fragment>`;

function earth() {
    const g = new THREE.Group(), globe = new THREE.Group(), time = { value: 0 };
    const start = 55 / 360 * TAU, len = 0.75 * TAU;      // the cut is out of the Pacific
    const map = new THREE.TextureLoader().load('/static/images/earth-map.webp');
    map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping; map.anisotropy = 8;
    map.repeat.x = 0.75; map.offset.x = 55 / 360;
    add(globe, new THREE.SphereGeometry(1, 96, 64, start, len),
        new THREE.MeshPhysicalMaterial({ map, roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.3 }));

    // drifting clouds
    add(globe, new THREE.SphereGeometry(1.014, 96, 64, start, len), new THREE.ShaderMaterial({
        uniforms: { time }, transparent: true, depthWrite: false, vertexShader: VERT, fragmentShader: `varying vec3 vPos; varying vec3 vN; uniform float time; ${NOISE}
        void main() {
            vec3 p = vPos * vec3(2.3, 4.2, 2.3) + vec3(time * 0.02, 0.0, time * 0.012);
            float c = smoothstep(0.5, 0.74, fbm(p + 1.6 * fbm(p * 0.9 + 4.0)) );
            float sun = 0.35 + 0.75 * max(0.0, dot(vN, normalize(vec3(-0.5, 0.55, 0.65))));
            gl_FragColor = vec4(vec3(sun), c * 0.88); ${END} }` }));

    // the cut faces: crust, moving mantle, swirling outer core (crust drawn thicker than real life)
    const molten = new THREE.ShaderMaterial({ uniforms: { time }, side: THREE.DoubleSide, vertexShader: VERT, fragmentShader: `varying vec3 vPos; uniform float time; ${NOISE}
        void main() {
            float r = length(vPos.xy), a = atan(vPos.y, vPos.x);
            vec3 q = vec3(vPos.xy * 5.0, time * 0.16);
            float n = fbm(q + 1.8 * fbm(q * 0.7 + vec3(0.0, time * 0.08, 3.0)));
            float veins = pow(1.0 - abs(2.0 * n - 1.0), 7.0);
            vec3 upper = mix(vec3(0.16, 0.012, 0.004), vec3(0.75, 0.08, 0.01), n) + veins * vec3(1.1, 0.28, 0.03);
            vec3 lower = mix(vec3(0.32, 0.015, 0.003), vec3(0.95, 0.14, 0.008), n) + veins * vec3(1.2, 0.5, 0.06);
            float s = fbm(vec3(cos(a + r * 5.0 - time * 0.25), sin(a + r * 5.0 - time * 0.25), r * 3.0) * 3.0);
            vec3 core = mix(vec3(0.95, 0.2, 0.005), vec3(1.7, 0.72, 0.05), smoothstep(0.25, 0.7, s));
            vec3 col = mix(core, lower, smoothstep(0.535, 0.555, r));
            col = mix(col, upper, smoothstep(0.785, 0.815, r));
            col = mix(col, vec3(0.13, 0.065, 0.035) * (0.6 + n), smoothstep(0.95, 0.958, r));
            gl_FragColor = vec4(col, 1.0); ${END} }` });
    for (const phi of [start, start + len]) {
        const face = add(globe, new THREE.CircleGeometry(1, 96, -Math.PI / 2, Math.PI), molten); face.rotation.y = phi + Math.PI;
    }
    const core = add(globe, new THREE.SphereGeometry(0.21, 48, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.7, 0.7) }));
    const heat = glow(globe, 0xff8a1f, 0.8, 0.4);

    // blue air around the edge
    add(g, new THREE.SphereGeometry(1.14, 64, 48), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: VERT, fragmentShader: `varying vec3 vN; void main() { float k = smoothstep(0.0, 0.5, -vN.z); gl_FragColor = vec4(0.16, 0.5, 1.0, 1.0) * k * k * 0.9; }` }));

    const tilt = new THREE.Group(); tilt.rotation.z = -23.4 * Math.PI / 180; tilt.add(globe); g.add(tilt);

    // belt of rocks and gems
    const belt = new THREE.Group(); belt.rotation.set(0.1, 0, 0.3); g.add(belt);
    const rockGeo = new THREE.IcosahedronGeometry(1, 1), rp = rockGeo.attributes.position;
    for (let i = 0; i < rp.count; i++) {
        const v = V(rp.getX(i), rp.getY(i), rp.getZ(i)), k = 0.8 + 0.3 * Math.sin(v.x * 5 + v.y * 3) * Math.cos(v.z * 4 + v.y);
        rp.setXYZ(i, v.x * k, v.y * k * 0.8, v.z * k);
    }
    rockGeo.computeVertexNormals();
    const gemGeo = new THREE.LatheGeometry([[0, -1.5], [0.55, -0.9], [0.55, 0.8], [0, 1.6]].map(q => new THREE.Vector2(...q)), 6).toNonIndexed(); gemGeo.computeVertexNormals();
    const sets = [
        [rockGeo, new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true }), 44, [0x8b7a6b, 0x6b7280, 0x9a6b4a, 0x57534e], 0.018, 0.034],
        [gemGeo, new THREE.MeshPhysicalMaterial({ roughness: 0.06, clearcoat: 1, metalness: 0.15, flatShading: true, envMapIntensity: 2 }), 20, [0xa855f7, 0x10b981, 0x22d3ee, 0xf43f5e, 0xfbbf24], 0.026, 0.044]
    ].map(([geo, mat, n, colors, lo, hi]) => {
        const mesh = new THREE.InstancedMesh(geo, mat, n); mesh.frustumCulled = false; belt.add(mesh);
        const items = Array.from({ length: n }, (_, i) => {
            mesh.setColorAt(i, new THREE.Color(colors[i % colors.length]));
            return { a: (i + Math.random() * 0.8) / n * TAU, r: 1.4 + Math.random() * 0.22, y: (Math.random() - 0.5) * 0.09, s: lo + Math.random() * (hi - lo), w: 0.3 + Math.random() };
        });
        return { mesh, items };
    });
    const dummy = new THREE.Object3D();

    // satellite scanning the surface
    const orbit = new THREE.Group(), sat = new THREE.Group(), tip = new THREE.Group(); tip.rotation.set(0.5, 0, -0.75); tip.add(orbit); g.add(tip); orbit.add(sat); sat.position.x = 1.36;
    add(sat, new RoundedBoxGeometry(0.1, 0.09, 0.09, 3, 0.012), glossy(0xf5c451, { metalness: 0.85 }));
    const panel = glossy(0x1d4ed8, { metalness: 0.5, emissive: 0x1e40af, emissiveIntensity: 0.4 }), silver = glossy(0xe5e7eb, { metalness: 0.8 });
    for (const s of [-1, 1]) {
        for (const k of [0, 1]) add(sat, new THREE.BoxGeometry(0.012, 0.1, 0.105), panel, 0, 0, s * (0.13 + k * 0.115));
        rod(sat, V(0, 0, 0), V(0, 0, s * 0.3), 0.006, silver);
    }
    add(sat, new THREE.ConeGeometry(0.045, 0.04, 24, 1, true), glossy(0xf8fafc, { side: THREE.DoubleSide }), -0.07).rotation.z = -Math.PI / 2;
    const beam = add(sat, new THREE.ConeGeometry(0.13, 0.32, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }), -0.23);
    beam.rotation.z = -Math.PI / 2;

    const moon = add(g, rockyMoon(), new THREE.MeshStandardMaterial({ color: 0xcfd4dc, roughness: 0.95, envMapIntensity: 0.5 }));
    return { group: g, radius: 1.42, tiltX: 0.18, update(t) {
        time.value = t;
        globe.rotation.y = 0.35 + t * 0.14;
        core.scale.setScalar(1 + 0.03 * Math.sin(t * 2.2)); heat.material.opacity = 0.36 + 0.08 * Math.sin(t * 2.2);
        orbit.rotation.y = t * 0.55; beam.material.opacity = 0.2 + 0.12 * Math.sin(t * 5);
        for (const { mesh, items } of sets) {
            items.forEach((o, i) => {
                const a = o.a + t * 0.09; dummy.position.set(Math.cos(a) * o.r, o.y, Math.sin(a) * o.r);
                dummy.rotation.set(t * o.w, o.a * 5 + t * o.w * 0.7, 0); dummy.scale.setScalar(o.s); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
            });
            mesh.instanceMatrix.needsUpdate = true;
        }
        const m = t * 0.16 + 5.4; moon.position.set(Math.cos(m) * 1.95, 0.75 * Math.sin(m + 0.9), Math.sin(m) * 1.95); moon.rotation.y = -m;
    } };
}

function rockyMoon() {                                    // sphere with craters pressed in
    const geo = new THREE.SphereGeometry(0.15, 72, 48), pos = geo.attributes.position;
    const pits = Array.from({ length: 26 }, (_, i) => {   // evenly spread, fixed sizes
        const y = 1 - 2 * (i + 0.5) / 26, a = i * 2.4, r = Math.sqrt(1 - y * y);
        return [V(Math.cos(a) * r, y, Math.sin(a) * r), 0.13 + 0.17 * ((i * 7) % 5) / 5];
    });
    for (let i = 0; i < pos.count; i++) {
        const n = V(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize(); let h = 1;
        for (const [c, w] of pits) { const d = n.distanceTo(c) / w; if (d < 1.25) h += d < 1 ? -0.28 * w * (1 - d * d) : 0.1 * w * (1.25 - d); }
        n.multiplyScalar(0.15 * h); pos.setXYZ(i, n.x, n.y, n.z);
    }
    geo.computeVertexNormals(); return geo;
}

// ---------- Stirling engine: a flame turns the wheel, the wheel turns a generator, the generator lights the bulb ----------
function engine() {
    const g = new THREE.Group();
    const brass = glossy(0xe0a63a, { metalness: 0.95, roughness: 0.18 }), steel = glossy(0xe8edf3, { metalness: 0.9, roughness: 0.14 });
    const orange = glossy(0xf97316, { metalness: 0.4 }), copper = glossy(0xd9713c, { metalness: 0.95, roughness: 0.25 }), dark = glossy(0x1f2937, { metalness: 0.5 });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.22, roughness: 0.02, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 2 });
    const BASE = -0.95, C = V(0.2, 0.02), R = 0.19, L = 0.78, Z = 0.3;
    add(g, new RoundedBoxGeometry(3.2, 0.14, 1.5, 5, 0.06), glossy(0x5b2a12, { roughness: 0.4 }), 0, BASE - 0.07, 0);
    add(g, new RoundedBoxGeometry(3.02, 0.03, 1.32, 3, 0.012), dark, 0, BASE + 0.01, 0);

    // flywheel and crankshaft
    const wheel = new THREE.Group(); wheel.position.copy(C); g.add(wheel);
    add(wheel, new THREE.TorusGeometry(0.68, 0.065, 20, 96), orange); add(wheel, new THREE.TorusGeometry(0.61, 0.018, 12, 96), brass);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; rod(wheel, V(0, 0), V(Math.cos(a) * 0.62, Math.sin(a) * 0.62), 0.024, brass); }
    axisZ(add(wheel, new THREE.CylinderGeometry(0.1, 0.1, 0.14, 32), brass)); axisZ(add(wheel, new THREE.CylinderGeometry(0.035, 0.035, 1.26, 20), steel));
    axisZ(add(wheel, new THREE.CylinderGeometry(0.15, 0.15, 0.05, 40), brass, 0, 0, 0.6));
    for (const s of [-1, 1]) {                            // posts holding the shaft
        rod(g, V(C.x - 0.16, BASE, s * 0.47), V(C.x, C.y, s * 0.47), 0.032, steel); rod(g, V(C.x + 0.16, BASE, s * 0.47), V(C.x, C.y, s * 0.47), 0.032, steel);
        axisZ(add(g, new THREE.CylinderGeometry(0.075, 0.075, 0.07, 28), brass, C.x, C.y, s * 0.47));
    }

    // two cylinders: hot glass in front, finned cold one behind; cranks a quarter turn apart
    const lines = [[Z, 0], [-Z, Math.PI / 2]].map(([z, phase]) => {
        const web = add(wheel, new RoundedBoxGeometry(R + 0.12, 0.1, 0.04, 3, 0.015), steel, Math.cos(phase) * R / 2, Math.sin(phase) * R / 2, z * 0.8); web.rotation.z = phase;
        axisZ(add(wheel, new THREE.CylinderGeometry(0.034, 0.034, 0.12, 16), brass, Math.cos(phase) * R, Math.sin(phase) * R, z));
        const link = new THREE.Group(), slide = new THREE.Group(); link.position.z = slide.position.z = z; g.add(link, slide);
        rod(link, V(0, 0), V(L, 0), 0.022, steel); axisZ(add(link, new THREE.CylinderGeometry(0.045, 0.045, 0.05, 20), brass));
        axisX(add(slide, new THREE.CylinderGeometry(0.018, 0.018, 0.4, 12), steel, -0.2));
        axisX(add(slide, new THREE.CylinderGeometry(0.135, 0.135, 0.34, 36), z > 0 ? copper : steel, -0.52));
        for (const x of [-1.36, -0.78]) { rod(g, V(x, BASE, z), V(x, C.y - 0.15, z), 0.028, steel); axisX(add(g, new THREE.TorusGeometry(0.175, 0.022, 12, 40), brass, x, C.y, z)).rotation.set(0, Math.PI / 2, 0); }
        axisX(add(g, new THREE.CylinderGeometry(0.165, 0.165, 0.86, 40, 1, true), z > 0 ? glass : new THREE.MeshPhysicalMaterial({ color: 0x93c5fd, metalness: 0.6, roughness: 0.2, transparent: true, opacity: 0.55 }), -1.06, C.y, z));
        if (z > 0) { const cap = add(g, new THREE.SphereGeometry(0.165, 32, 16, 0, TAU, 0, Math.PI / 2), glass, -1.49, C.y, z); cap.rotation.z = Math.PI / 2; }
        else for (let i = 0; i < 8; i++) axisX(add(g, new THREE.CylinderGeometry(0.25, 0.25, 0.016, 40), steel, -1.44 + i * 0.1, C.y, z));
        return { phase, link, slide };
    });

    // burner and flame
    const fx = -1.3, fz = Z;
    add(g, new THREE.SphereGeometry(0.19, 36, 24), glass, fx, BASE + 0.17, fz).scale.y = 0.85;
    add(g, new THREE.SphereGeometry(0.17, 36, 24, 0, TAU, Math.PI * 0.5, Math.PI * 0.5), glossy(0x7c3aed, { emissive: 0x5b21b6, emissiveIntensity: 0.4 }), fx, BASE + 0.17, fz).scale.y = 0.8;
    add(g, new THREE.CylinderGeometry(0.06, 0.08, 0.1, 24), brass, fx, BASE + 0.36, fz);
    const flame = new THREE.Group(); flame.position.set(fx, BASE + 0.41, fz); g.add(flame);
    const drop = (w, h) => new THREE.LatheGeometry(Array.from({ length: 25 }, (_, i) => { const u = i / 24; return new THREE.Vector2(w * Math.sin(Math.PI * Math.pow(u, 0.62)) * (1 - u * 0.35), h * u); }), 28);
    const tongues = [[0.105, 0.46, 0xff5a0a, 0.5], [0.075, 0.36, 0xffb020, 0.75], [0.042, 0.23, 0xfff3c4, 1], [0.062, 0.11, 0x3b82f6, 0.6]].map(([w, h, color, opacity]) =>
        add(flame, drop(w, h), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending })));
    const flameGlow = glow(flame, 0xff7a1a, 1.1, 0.5, 0, 0.2, 0), flameLight = new THREE.PointLight(0xff8a2a, 2, 3); flameLight.position.set(0, 0.25, 0.25); flame.add(flameLight);

    // generator, driven by a belt off the crankshaft
    const D = V(1.12, -0.62), pulley = new THREE.Group(); pulley.position.set(D.x, D.y, 0.6); g.add(pulley);
    axisZ(add(pulley, new THREE.CylinderGeometry(0.075, 0.075, 0.06, 28), brass)); rod(pulley, V(-0.05, 0, 0.035), V(0.05, 0, 0.035), 0.012, dark);
    axisZ(add(g, new THREE.CylinderGeometry(0.02, 0.02, 0.3, 12), steel, D.x, D.y, 0.45));
    axisZ(add(g, new THREE.CylinderGeometry(0.2, 0.2, 0.5, 40), orange, D.x, D.y, 0.12));
    for (let i = 0; i < 9; i++) add(g, new THREE.TorusGeometry(0.205, 0.02, 10, 44), copper, D.x, D.y, -0.04 + i * 0.04);
    add(g, new RoundedBoxGeometry(0.34, 0.16, 0.42, 3, 0.03), dark, D.x, BASE + 0.08, 0.12);
    const ab = Math.atan2(D.y - C.y, D.x - C.x), spread = Math.acos((0.155 - 0.08) / Math.hypot(D.x - C.x, D.y - C.y)), loop = [];
    for (let i = 0; i <= 20; i++) { const a = ab + spread + (TAU - 2 * spread) * i / 20; loop.push(V(C.x + Math.cos(a) * 0.155, C.y + Math.sin(a) * 0.155, 0.6)); }
    for (let i = 0; i <= 12; i++) { const a = ab - spread + 2 * spread * i / 12; loop.push(V(D.x + Math.cos(a) * 0.08, D.y + Math.sin(a) * 0.08, 0.6)); }
    const belt = new THREE.CurvePath(); loop.forEach((p, i) => belt.add(new THREE.LineCurve3(p, loop[(i + 1) % loop.length])));
    add(g, new THREE.TubeGeometry(belt, 260, 0.016, 8, true), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7 }));

    // light bulb
    const B = V(1.2, 0.62, -0.32);
    rod(g, V(B.x, BASE, B.z), V(B.x, B.y - 0.36, B.z), 0.035, brass); add(g, new THREE.CylinderGeometry(0.16, 0.2, 0.05, 32), brass, B.x, BASE + 0.04, B.z);
    add(g, new THREE.CylinderGeometry(0.11, 0.09, 0.2, 32), brass, B.x, B.y - 0.29, B.z);
    add(g, new THREE.LatheGeometry(Array.from({ length: 33 }, (_, i) => { const u = i / 32 * 2.62, r = 0.28; return new THREE.Vector2(Math.max(0.001, r * Math.sin(u)), r * Math.cos(u) - (u > 2.2 ? (u - 2.2) * 0.12 : 0)); }), 44), glass, B.x, B.y + 0.05, B.z);
    const hot = new THREE.MeshBasicMaterial({ color: 0xffd27a });
    tube(g, Array.from({ length: 60 }, (_, i) => { const u = i / 59; return V(B.x - 0.1 + 0.2 * u, B.y + 0.03 + 0.05 * Math.sin(Math.PI * u) + 0.022 * Math.sin(u * 50), B.z + 0.022 * Math.cos(u * 50)); }), 0.008, hot);
    for (const s of [-1, 1]) rod(g, V(B.x + s * 0.03, B.y - 0.2, B.z), V(B.x + s * 0.1, B.y + 0.03, B.z), 0.007, steel);
    const bulbGlow = glow(g, 0xffc45a, 1.9, 0.7, B.x, B.y + 0.04, B.z), bulbLight = new THREE.PointLight(0xffc56b, 3, 4); bulbLight.position.copy(B); g.add(bulbLight);

    // wires, with charge moving around the loop
    const wire = new THREE.CatmullRomCurve3([V(D.x, D.y, -0.12), V(D.x + 0.32, D.y - 0.02, -0.2), V(1.62, -0.25, -0.12), V(1.6, 0.2, -0.22), V(B.x + 0.1, B.y - 0.3, B.z)]);
    const back = new THREE.CatmullRomCurve3([V(B.x - 0.1, B.y - 0.3, B.z), V(0.98, 0.1, -0.5), V(0.92, -0.45, -0.58), V(1.0, -0.7, -0.35), V(D.x, D.y - 0.05, -0.12)]);
    const paths = [wire, back].map((curve, k) => { add(g, new THREE.TubeGeometry(curve, 90, 0.018, 10), glossy(k ? 0x2563eb : 0xdc2626)); return curve; });
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xa5f3fc });
    const charges = paths.flatMap(curve => Array.from({ length: 8 }, (_, i) => {
        const m = add(g, new THREE.SphereGeometry(0.03, 14, 10), sparkMat); glow(m, 0x38bdf8, 0.2, 0.9); return { m, curve, u: i / 8 }; }));

    return { group: g, radius: 1.62, tiltX: 0.2, shadows: true, y: -0.02, update(t) {
        const a = -t * 4.2; wheel.rotation.z = a; pulley.rotation.z = a * 2;
        for (const { phase, link, slide } of lines) {
            const px = R * Math.cos(a + phase), py = R * Math.sin(a + phase), x = C.x + px - Math.sqrt(L * L - py * py);
            slide.position.x = x; slide.position.y = C.y; link.position.x = x; link.position.y = C.y; link.rotation.z = Math.asin(py / L);
        }
        const f = Math.sin(t * 17) * 0.5 + Math.sin(t * 29 + 1) * 0.3 + Math.sin(t * 7) * 0.2;
        tongues.forEach((m, i) => { m.scale.set(1 - f * 0.05, 1 + f * (0.12 - i * 0.02), 1 - f * 0.05); m.rotation.z = Math.sin(t * 6 + i) * 0.05; });
        flameGlow.material.opacity = 0.45 + f * 0.1; flameLight.intensity = 2 + f * 0.6;
        const p = 0.88 + 0.12 * Math.sin(t * 8.4); bulbGlow.material.opacity = 0.72 * p; bulbLight.intensity = 3 * p; hot.color.setRGB(3 * p, 2.2 * p, 1.1 * p);
        for (const c of charges) c.m.position.copy(c.curve.getPointAt((c.u + t * 0.22) % 1));
        g.rotation.y = -0.32 + Math.sin(t * 0.28) * 0.42;
    } };
}

// ---------- The builds ----------
function wrightStuff() {                                  // rubber-band balsa plane
    const g = new THREE.Group(), plane = new THREE.Group(); g.add(plane);
    const wood = new THREE.MeshPhysicalMaterial({ color: 0xe2b877, roughness: 0.55, clearcoat: 0.35 });
    const film = new THREE.MeshPhysicalMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.62, roughness: 0.18, clearcoat: 1,
        side: THREE.DoubleSide, emissive: 0x6d28d9, emissiveIntensity: 0.25, depthWrite: false });
    const violet = glossy(0x7c3aed, { side: THREE.DoubleSide });

    // a rounded, slightly curved wing: film stretched over ribs
    function wing(half, chord, camber, dihedral, ribs) {
        const w = new THREE.Group();
        const at = (s, c) => {                            // s: -1..1 along the span, c: 0 front .. 1 back
            const local = chord * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(s), 5)));
            return new THREE.Vector3(local * (0.4 - c), camber * Math.sin(Math.PI * c) * local / chord + dihedral * Math.pow(Math.abs(s), 1.6), s * half);
        };
        const geo = new THREE.PlaneGeometry(1, 1, 64, 10), pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) { const p = at(pos.getX(i) * 2, 0.5 - pos.getY(i)); pos.setXYZ(i, p.x, p.y, p.z); }
        geo.computeVertexNormals(); add(w, geo, film);
        const line = f => Array.from({ length: 41 }, (_, i) => f(i / 40));
        tube(w, line(u => at(u * 2 - 1, 0)), 0.018, wood); tube(w, line(u => at(u * 2 - 1, 1)), 0.014, wood);
        for (let i = 1; i < ribs; i++) tube(w, line(u => at(i / ribs * 2 - 1, u)), 0.012, wood);
        plane.add(w); return w;
    }
    add(plane, new RoundedBoxGeometry(2.7, 0.075, 0.06, 3, 0.02), wood);
    wing(1.55, 0.72, 0.07, 0.28, 8).position.set(0.3, 0.24, 0);
    for (const x of [0.12, 0.5]) add(plane, new THREE.CylinderGeometry(0.016, 0.016, 0.28, 8), wood, x, 0.14, 0);
    wing(0.62, 0.4, 0.02, 0, 4).position.set(-1.15, 0.05, 0);
    const fin = wing(0.3, 0.34, 0, 0, 2); fin.rotation.x = Math.PI / 2; fin.position.set(-1.2, 0.33, 0);

    // rubber band under the stick, then the propeller
    const band = new THREE.MeshStandardMaterial({ color: 0xf5d0a9, roughness: 0.7 });
    for (const k of [0, Math.PI]) tube(plane, Array.from({ length: 90 }, (_, i) => {
        const u = i / 89, a = u * TAU * 7 + k, r = 0.022 * Math.sin(Math.PI * u);
        return new THREE.Vector3(1.32 - u * 1.95, -0.13 + r * Math.cos(a), r * Math.sin(a)); }), 0.013, band);
    for (const x of [1.32, -0.63]) add(plane, new THREE.CylinderGeometry(0.016, 0.016, 0.16, 8), wood, x, -0.08, 0);
    const prop = new THREE.Group(); prop.position.set(1.42, -0.1, 0); plane.add(prop);
    add(prop, new THREE.SphereGeometry(0.05, 20, 16), glossy(0xf4f4f5, { metalness: 0.8 }));
    for (const s of [-1, 1]) {
        const blade = add(prop, new THREE.SphereGeometry(1, 28, 16), violet, 0, s * 0.27, 0);
        blade.scale.set(0.014, 0.26, 0.075); blade.rotation.y = s * 0.55;
    }
    return { group: plane, spin: t => { prop.rotation.x = t * 14; } };
}

function gear(parent, r, teeth, mat, x, y, z) {
    const s = new THREE.Shape(), n = teeth * 4;
    for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU, k = i % 4 < 2 ? r + 0.035 : r - 0.025; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * k, Math.sin(a) * k); }
    s.closePath();
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, h = new THREE.Path(); h.absarc(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.17, 0, TAU, true); s.holes.push(h); }
    return add(parent, new THREE.ExtrudeGeometry(s, { depth: 0.045, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }), mat, x, y, z);
}

function builds() {
    const g = new THREE.Group(), FLOOR = -0.78, LANE = 1.32;
    const wood = new THREE.MeshPhysicalMaterial({ color: 0xe2b877, roughness: 0.5, clearcoat: 0.4 }), dark = glossy(0x3b3480, { metalness: 0.15, roughness: 0.45, emissive: 0x2a2266, emissiveIntensity: 0.35 });
    const violet = glossy(0x7c3aed), steel = glossy(0xe8edf3, { metalness: 0.9, roughness: 0.15 }), brass = glossy(0xeab14a, { metalness: 0.9 }), black = glossy(0x18181b, { roughness: 0.5 });
    const teal = glossy(0x14b8a6), red = glossy(0xf43f5e), white = glossy(0xf8fafc);
    const neon = new THREE.MeshBasicMaterial({ color: 0xa78bfa });

    // platform with a track around the edge
    add(g, new THREE.CylinderGeometry(1.66, 1.58, 0.14, 96), dark, 0, FLOOR - 0.07, 0);
    for (const r of [1.08, 1.56]) { const m = add(g, new THREE.TorusGeometry(r, 0.012, 10, 128), neon, 0, FLOOR + 0.004, 0); m.rotation.x = Math.PI / 2; }
    for (let i = 0; i < 28; i++) { const a = i / 28 * TAU, m = add(g, new THREE.BoxGeometry(0.02, 0.006, 0.13), white, Math.cos(a) * LANE, FLOOR + 0.004, Math.sin(a) * LANE); m.rotation.y = -a; }

    // testing wall, shared by the boomilever (front) and the Mission Possible machine (back)
    const WX = -0.3; add(g, new THREE.BoxGeometry(0.03, 1.36, 0.94), new THREE.MeshPhysicalMaterial({ color: 0xc4b5fd, transparent: true, opacity: 0.16, roughness: 0.03, clearcoat: 1, depthWrite: false }), WX, FLOOR + 0.71, 0);
    for (const z of [-0.49, 0.49]) add(g, new RoundedBoxGeometry(0.08, 1.42, 0.06, 3, 0.015), violet, WX, FLOOR + 0.71, z);
    for (const y of [0.03, 1.39]) add(g, new RoundedBoxGeometry(0.08, 0.06, 1.0, 3, 0.015), violet, WX, FLOOR + y, 0);
    for (const y of [-0.12, 0.42]) add(g, new RoundedBoxGeometry(0.07, 0.05, 0.96, 3, 0.012), wood, WX, y, 0);

    // Boomilever: level ties on top, long braced struts pushing back into the wall below
    const boom = new THREE.Group(); boom.position.set(WX + 0.045, 0, 0); g.add(boom);
    const topY = 0.42, lowY = -0.12, tipX = 1.0;
    for (const s of [-1, 1]) {
        const top = V(0, topY, s * 0.2), low = V(0, lowY, s * 0.2), tip = V(tipX, topY, s * 0.05);
        rod(boom, top, tip, 0.017, wood, 6); rod(boom, low, tip, 0.024, wood, 6);
        for (let i = 1; i < 6; i++) { const a = low.clone().lerp(tip, i / 6), b = top.clone().lerp(tip, i / 6); rod(boom, a, b, 0.01, wood, 6); if (i < 5) rod(boom, a, top.clone().lerp(tip, (i + 1) / 6), 0.008, wood, 6); }
    }
    for (let i = 0; i < 6; i++) { const w = u => 0.2 - 0.15 * u, u = i / 6, n = (i + 1) / 6, y = k => lowY + (topY - lowY) * k;
        rod(boom, V(tipX * u, y(u), -w(u)), V(tipX * u, y(u), w(u)), 0.01, wood, 6); rod(boom, V(tipX * u, y(u), -w(u)), V(tipX * n, y(n), w(n)), 0.008, wood, 6); }
    axisZ(add(boom, new THREE.CylinderGeometry(0.03, 0.03, 0.2, 16), steel, tipX - 0.02, topY + 0.02, 0));
    const bucket = new THREE.Group(); bucket.position.set(tipX - 0.02, topY, 0); boom.add(bucket);
    for (let i = 0; i < 9; i++) { const m = add(bucket, new THREE.TorusGeometry(0.02, 0.006, 8, 16), steel, 0, -0.03 - i * 0.034, 0); m.rotation.y = i % 2 * Math.PI / 2; }
    tube(bucket, Array.from({ length: 13 }, (_, i) => { const a = i / 12 * Math.PI; return V(Math.cos(a) * 0.19, -0.5 + Math.sin(a) * 0.17, 0); }), 0.008, steel);
    add(bucket, new THREE.CylinderGeometry(0.2, 0.15, 0.32, 40, 1, true), glossy(0xf97316, { side: THREE.DoubleSide }), 0, -0.66, 0); add(bucket, new THREE.CylinderGeometry(0.15, 0.15, 0.01, 32), glossy(0xf97316), 0, -0.82, 0);
    add(bucket, new THREE.SphereGeometry(0.185, 32, 12, 0, TAU, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe7c98f, roughness: 1 }), 0, -0.545, 0).scale.y = 0.45;

    // Mission Possible: meshed gears and a marble run on the back of the wall
    const machine = new THREE.Group(); machine.position.x = WX - 0.05; machine.rotation.y = -Math.PI / 2; g.add(machine);
    const gears = [[0.17, 12, brass, -0.22, 0.42, 1, 0], [0.115, 8, teal, 0.066, 0.42, -1.5, 0.39], [0.115, 8, red, 0.29, 0.36, 1.5, 0]].map(([r, n, mat, x, y, k, o]) => {
        axisZ(add(machine, new THREE.CylinderGeometry(0.025, 0.025, 0.12, 16), steel, x, y, 0.05)); return [gear(machine, r, n, mat, x, y, 0.03), k, o]; });
    const ramps = [V(-0.4, 0.2), V(0.32, 0.06), V(0.42, -0.1), V(-0.32, -0.25), V(-0.42, -0.4), V(0.36, -0.55)];
    for (let i = 0; i < 6; i += 2) for (const z of [0.05, 0.12]) rod(machine, V(ramps[i].x, ramps[i].y, z), V(ramps[i + 1].x, ramps[i + 1].y, z), 0.011, steel);
    const run = new THREE.CurvePath(); for (let i = 0; i < 5; i++) run.add(new THREE.LineCurve3(V(ramps[i].x, ramps[i].y + 0.045, 0.085), V(ramps[i + 1].x, ramps[i + 1].y + 0.045, 0.085)));
    const marbles = [0, 0.33, 0.66].map(u => [add(machine, new THREE.SphereGeometry(0.042, 24, 16), glossy(0x22d3ee, { emissive: 0x0891b2, emissiveIntensity: 0.5 })), u]);

    // Electric Vehicle
    const car = new THREE.Group(); car.scale.setScalar(1.5); g.add(car);
    add(car, new RoundedBoxGeometry(0.52, 0.035, 0.2, 3, 0.012), wood, 0, 0.085, 0);
    const cell = glossy(0x22c55e); for (const z of [-0.045, 0.045]) { axisX(add(car, new THREE.CylinderGeometry(0.036, 0.036, 0.2, 20), cell, -0.05, 0.14, z)); axisX(add(car, new THREE.CylinderGeometry(0.014, 0.014, 0.22, 12), brass, -0.05, 0.14, z)); }
    axisZ(add(car, new THREE.CylinderGeometry(0.045, 0.045, 0.13, 24), steel, -0.2, 0.14, 0)); add(car, new RoundedBoxGeometry(0.1, 0.03, 0.12, 2, 0.008), teal, 0.13, 0.12, 0);
    const wheels = [[-0.19, 0.13], [-0.19, -0.13], [0.19, 0.13], [0.19, -0.13]].map(([x, z]) => {
        const w = new THREE.Group(); w.position.set(x, 0.085, z); car.add(w);
        add(w, new THREE.TorusGeometry(0.07, 0.016, 12, 36), black); axisZ(add(w, new THREE.CylinderGeometry(0.06, 0.06, 0.012, 32), violet));
        for (let i = 0; i < 3; i++) { const b = add(w, new THREE.BoxGeometry(0.11, 0.014, 0.02), white); b.rotation.z = i * Math.PI / 3; } return w; });
    for (const z of [-0.06, 0.06]) { add(car, new THREE.SphereGeometry(0.016, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfff7d6 }), 0.265, 0.1, z); glow(car, 0xffe9a8, 0.2, 0.8, 0.28, 0.1, z); }

    // Hovercraft
    const hover = new THREE.Group(); hover.scale.setScalar(1.4); g.add(hover);
    const skirt = add(hover, new THREE.TorusGeometry(0.17, 0.05, 16, 48), black, 0, 0.07, 0); skirt.rotation.x = Math.PI / 2; skirt.scale.set(1.35, 0.85, 1);
    add(hover, new RoundedBoxGeometry(0.48, 0.05, 0.27, 4, 0.024), red, 0, 0.12, 0); add(hover, new THREE.SphereGeometry(0.085, 28, 16, 0, TAU, 0, Math.PI / 2), glossy(0x7dd3fc, { transparent: true, opacity: 0.7 }), 0.1, 0.14, 0);
    const duct = add(hover, new THREE.TorusGeometry(0.1, 0.015, 12, 40), white, -0.17, 0.25, 0); duct.rotation.y = Math.PI / 2;
    const fan = new THREE.Group(); fan.position.set(-0.17, 0.25, 0); hover.add(fan); for (let i = 0; i < 3; i++) { const b = add(fan, new THREE.BoxGeometry(0.008, 0.18, 0.026), steel); b.rotation.x = i * Math.PI / 3; }
    const air = glow(hover, 0x38bdf8, 0.75, 0.5, 0, 0.02, 0);

    // Wright Stuff plane circling overhead
    const plane = wrightStuff(), flight = new THREE.Group(); flight.add(plane.group); g.add(flight); plane.group.scale.setScalar(0.46);

    // Ping Pong Parachute: bottle rocket goes up, ball drifts down
    const pad = V(0.42, FLOOR, 0.72);
    add(g, new THREE.CylinderGeometry(0.12, 0.14, 0.04, 32), steel, pad.x, pad.y + 0.02, pad.z);
    const rocket = new THREE.Group(); g.add(rocket);
    add(rocket, new THREE.LatheGeometry([[0.028, 0], [0.03, 0.05], [0.075, 0.11], [0.078, 0.34], [0.06, 0.4], [0, 0.47]].map(q => new THREE.Vector2(...q)), 32), glossy(0x7dd3fc, { transparent: true, opacity: 0.75 }));
    for (let i = 0; i < 3; i++) { const f = add(rocket, new THREE.BoxGeometry(0.1, 0.11, 0.01), red); const a = i / 3 * TAU; f.position.set(Math.cos(a) * 0.09, 0.12, Math.sin(a) * 0.09); f.rotation.y = -a; }
    const jet = add(rocket, new THREE.ConeGeometry(0.05, 0.35, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }), 0, -0.17, 0); jet.rotation.x = Math.PI;
    const chute = new THREE.Group(); g.add(chute);
    const colors = [0xf43f5e, 0xf8fafc]; for (let i = 0; i < 8; i++) add(chute, new THREE.SphereGeometry(0.24, 8, 14, i / 8 * TAU, TAU / 8, 0, Math.PI * 0.42), glossy(colors[i % 2], { side: THREE.DoubleSide }), 0, 0.12, 0);
    const cord = new THREE.MeshBasicMaterial({ color: 0xe5e7eb }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; rod(chute, V(Math.cos(a) * 0.232, 0.18, Math.sin(a) * 0.232), V(0, -0.14), 0.004, cord, 5); }
    add(chute, new THREE.SphereGeometry(0.055, 28, 20), glossy(0xffffff, { emissive: 0xffa94d, emissiveIntensity: 0.12 }), 0, -0.18, 0);

    const smooth = u => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
    return { group: g, radius: 1.66, tiltX: 0.4, shadows: true, y: -0.22, update(t) {
        g.rotation.y = -0.45 + t * 0.16;
        const lap = (o, a, y) => { o.position.set(Math.cos(a) * LANE, y, -Math.sin(a) * LANE); o.rotation.y = a + Math.PI / 2; };
        const a = t * 0.55; lap(car, a, FLOOR); for (const w of wheels) w.rotation.z = -a * LANE / (0.086 * 1.5);
        lap(hover, a + Math.PI, FLOOR + 0.05 + Math.sin(t * 5) * 0.012); hover.rotation.x = Math.sin(t * 2.3) * 0.05; fan.rotation.x = t * 22; air.material.opacity = 0.42 + 0.1 * Math.sin(t * 9);
        bucket.rotation.z = Math.sin(t * 1.9) * 0.07; bucket.rotation.x = Math.sin(t * 1.5) * 0.04;
        for (const [m, k, o] of gears) m.rotation.z = t * 0.8 * k + o;
        for (const [m, u] of marbles) m.position.copy(run.getPointAt((u + t * 0.11) % 1));
        const b = -t * 0.75; flight.position.set(Math.cos(b) * 1.12, 1.16 + Math.sin(t * 0.9) * 0.05, -Math.sin(b) * 1.12); flight.rotation.y = b - Math.PI / 2;
        plane.group.rotation.set(0.3, 0, 0.05 + Math.sin(t * 0.9 + 1) * 0.06); plane.spin(t);

        const c = t % 9, up = smooth(c / 1.3), topH = 0.9;                       // 9 second launch cycle
        const wait = c > 7.8;
        rocket.position.set(pad.x, pad.y + 0.05 + (c < 1.3 ? up * topH : wait ? 0 : topH), pad.z);
        rocket.scale.setScalar(1.35 * (c < 1.3 ? 1 : wait ? Math.max(0.001, smooth((c - 7.8) / 0.6)) : Math.max(0.001, 1 - smooth((c - 1.3) / 0.35))));
        jet.visible = c > 0.03 && c < 1.0;
        const d = (c - 1.3) / 6.3, open = smooth((c - 1.3) / 0.5) * (1 - smooth((c - 7.5) / 0.3));
        chute.visible = d > 0 && open > 0.001; chute.scale.setScalar(1.25 * Math.max(0.001, open));
        chute.position.set(pad.x + Math.sin(c * 1.5) * 0.08, pad.y + 0.24 + topH * (1 - Math.min(1, Math.max(0, d))) + 0.05, pad.z); chute.rotation.z = Math.cos(c * 1.5) * 0.14;
    } };
}

const MODELS = { earth: [earth, 0x38bdf8], engine: [engine, 0xfb923c], builds: [builds, 0xa78bfa] };

export function startHero(name) {
    const hero = document.getElementById('heroSection'), canvas = hero.querySelector('canvas');
    const [make, accent] = MODELS[name];
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); }
    catch (e) { return; }                                 // no WebGL: the page still works without the model
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2;
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.z = 9;
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; pmrem.dispose();
    const light = (color, power, x, y, z) => { const l = new THREE.DirectionalLight(color, power); l.position.set(x, y, z); scene.add(l); return l; };
    const sun = light(0xfff5e6, 2.0, -5, 5, 5); light(0xe6f0ff, 0.8, 5, -2, 4); light(accent, 1.6, 0, 2, -6);

    const model = make(), rig = new THREE.Group(); rig.add(model.group); scene.add(rig);
    model.group.position.y = model.y || 0;
    if (model.shadows) {
        renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.02; sun.position.set(-3, 7, 5);
        scene.add(sun.target);
        model.group.traverse(o => { if (o.isMesh && !o.material.isMeshBasicMaterial) { o.receiveShadow = true; o.castShadow = !o.material.transparent; } });
    }
    const dots = Array.from({ length: 40 }, () => {       // same drifting dots as the biology and chemistry pages
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.012 + Math.random() * 0.03, 12, 12),
            new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.4, transparent: true, opacity: 0.25 + Math.random() * 0.3 }));
        m.userData = { a: Math.random() * TAU, r: model.radius * (1.05 + Math.random() * 0.7), h: (Math.random() - 0.5) * model.radius * 2.6, s: 0.05 + Math.random() * 0.2 };
        rig.add(m); return m;
    });

    let scale = 1;
    function layout() {
        const w = hero.offsetWidth, h = Math.max(1, hero.offsetHeight), phone = w < 768;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); renderer.setSize(w, h, false);
        camera.aspect = w / h; camera.updateProjectionMatrix();
        const unit = 2 * Math.tan(16 * Math.PI / 180) * 9 / h;   // world units per pixel
        const px = phone ? Math.min(w * 0.42, 165) : Math.min(h * 0.42, w * 0.21);
        const x = phone ? w / 2 : w * 0.74, y = phone ? h - 225 : h * 0.47;
        rig.position.set((x - w / 2) * unit, (h / 2 - y) * unit, 0);
        scale = px * unit / model.radius;
        if (model.shadows) {                              // keep the shadow area snug around the model
            const r = model.radius * scale * 1.35, c = sun.shadow.camera;
            sun.target.position.copy(rig.position); sun.position.set(rig.position.x - 3, 7, 5);
            c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 16; c.updateProjectionMatrix();
        }
    }
    layout(); new ResizeObserver(layout).observe(hero);

    // visitors who ask for less motion get a slower model instead of a frozen one
    const speed = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.5 : 1;
    let mx = 0, my = 0, sx = 0, sy = 0, visible = true, t = 0, last = performance.now();
    addEventListener('mousemove', e => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; }, { passive: true });
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(hero);
    const t0 = last;
    renderer.setAnimationLoop(now => {
        const dt = Math.min(0.05, Math.max(0, now - last) / 1000); last = now;
        if (!visible) return;
        t += dt * speed;
        const intro = 1 - Math.pow(1 - Math.min(1, Math.max(0, now - t0) / 1400), 3);
        rig.scale.setScalar(Math.max(0.001, scale * intro));
        sx += (mx * 0.18 - sx) * 0.04; sy += (my * 0.1 - sy) * 0.04;
        rig.rotation.set(model.tiltX + sy, sx, 0);
        model.update(t);
        for (const d of dots) { const u = d.userData, a = u.a + t * u.s; d.position.set(Math.cos(a) * u.r, u.h + Math.sin(t * u.s * 3 + u.a) * 0.12, Math.sin(a) * u.r); }
        renderer.render(scene, camera);
    });
}
