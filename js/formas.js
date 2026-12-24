// Librería de formas orgánicas para los módulos procedurales.
// Todo es determinista (misma semilla = mismo modelo) y produce BufferGeometry con atributo
// "color" usado como sombreado por vértice (multiplica el color de la estructura): así una sola
// estructura puede tener partes claras y oscuras (p. ej. crestas vs. membrana externa).
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- Azar y ruido ----------
export function crearAzar(semilla) { // mulberry32
  return () => {
    semilla |= 0; semilla = (semilla + 0x6d2b79f5) | 0;
    let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Ruido de valor 3D suave en [-1, 1], con octavas (fbm).
export function crearRuido(semilla = 1) {
  const h = (x, y, z) => {
    let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(semilla, 144269);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const s = (t) => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;
  function base(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const u = s(x - xi), v = s(y - yi), w = s(z - zi);
    return lerp(
      lerp(lerp(h(xi, yi, zi), h(xi + 1, yi, zi), u), lerp(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
      lerp(lerp(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), lerp(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w) * 2 - 1;
  }
  return (x, y, z, octavas = 2) => {
    let suma = 0, amp = 1, f = 1, norma = 0;
    for (let i = 0; i < octavas; i++) { suma += base(x * f + i * 17.1, y * f, z * f) * amp; norma += amp; amp *= 0.5; f *= 2.03; }
    return suma / norma;
  };
}

// ---------- Utilidades de geometría ----------
export function tono(geo, t) { // t: número (gris) o [r, g, b]; valores ≤ 1
  const c = Array.isArray(t) ? t : [t, t, t];
  const n = geo.attributes.position.count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set(c, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function normalizar(geo) { // deja solo posición, normal y color; siempre indexada
  if (geo.attributes.uv) geo.deleteAttribute('uv');
  if (geo.attributes.uv1) geo.deleteAttribute('uv1');
  if (!geo.attributes.color) tono(geo, 1);
  if (!geo.attributes.normal) geo.computeVertexNormals();
  if (!geo.index) {
    const n = geo.attributes.position.count, idx = new Uint32Array(n);
    for (let i = 0; i < n; i++) idx[i] = i;
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  return geo;
}

export function unir(lista) {
  const geo = mergeGeometries(lista.map(normalizar), false);
  lista.forEach((g) => g.dispose());
  geo.computeBoundingSphere();
  return geo;
}

export function transformar(geo, { pos, quat, escala, rotar } = {}) {
  const m = new THREE.Matrix4();
  const q = quat || (rotar ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotar)) : new THREE.Quaternion());
  const s = typeof escala === 'number' ? V(escala, escala, escala) : escala ? V(...escala) : V(1, 1, 1);
  m.compose(pos ? V(...pos) : V(0, 0, 0), q, s);
  geo.applyMatrix4(m);
  return geo;
}

// Deforma una malla cerrada a lo largo de su normal con ruido (forma orgánica, sin "costuras").
export function organico(geo, { amp = 0.05, freq = 3, semilla = 1, octavas = 2, estirar } = {}) {
  geo.deleteAttribute('normal');
  if (geo.attributes.uv) geo.deleteAttribute('uv');
  geo = mergeVertices(geo, 1e-5);
  geo.computeVertexNormals();
  const ruido = crearRuido(semilla), p = geo.attributes.position, n = geo.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const d = ruido(x * freq, y * freq, z * freq, octavas) * amp;
    p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d);
  }
  if (estirar) geo.scale(...estirar);
  geo.computeVertexNormals();
  return geo;
}

// Malla paramétrica a partir de una cuadrícula de puntos [u][v] -> Vector3.
function rejilla(nu, nv, punto, { cerradaV = false, invertir = false } = {}) {
  const pos = [], idx = [];
  const fv = cerradaV ? nv : nv + 1;
  for (let i = 0; i <= nu; i++) for (let j = 0; j < fv; j++) {
    const p = punto(i / nu, j / nv); pos.push(p.x, p.y, p.z);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * fv + j, b = i * fv + ((j + 1) % fv), c = (i + 1) * fv + j, d = (i + 1) * fv + ((j + 1) % fv);
    if (invertir) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Lámina con espesor variable (cisterna, cresta, tilacoide): superficie(u, v) -> { p, n } y
// grosor(u, v) -> medio espesor. Donde el grosor llega a 0 las dos caras se unen solas.
export function lamina({ superficie, grosor, nu = 24, nv = 24, cerradaV = false, tonoCara = 1, tonoBorde = null }) {
  const cache = new Map();
  const muestra = (u, v) => {
    const k = `${u.toFixed(5)},${v.toFixed(5)}`;
    let r = cache.get(k);
    if (!r) { r = superficie(u, v); r.g = grosor(u, v); cache.set(k, r); }
    return r;
  };
  const arriba = rejilla(nu, nv, (u, v) => { const s = muestra(u, v); return s.p.clone().addScaledVector(s.n, s.g); }, { cerradaV });
  const abajo = rejilla(nu, nv, (u, v) => { const s = muestra(u, v); return s.p.clone().addScaledVector(s.n, -s.g); }, { cerradaV, invertir: true });
  if (tonoBorde == null) { tono(arriba, tonoCara); tono(abajo, tonoCara); return unir([arriba, abajo]); }
  // Oscurece cerca del borde (donde la lámina se adelgaza), como en los cortes de microscopía.
  for (const g of [arriba, abajo]) {
    const n = g.attributes.position.count, c = new Float32Array(n * 3), fv = cerradaV ? nv : nv + 1;
    for (let k = 0; k < n; k++) {
      const i = Math.floor(k / fv), j = k % fv, s = muestra(i / nu, j / nv);
      const t = THREE.MathUtils.lerp(tonoBorde, tonoCara, THREE.MathUtils.smoothstep(s.g / (grosor(0.5, 0.5) || 1), 0.15, 0.8));
      c[k * 3] = c[k * 3 + 1] = c[k * 3 + 2] = t;
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  return unir([arriba, abajo]);
}

// Perfil de espesor típico: 0 en los bordes, meseta en el centro.
export const perfil = (x, borde = 0.12) => Math.sqrt(THREE.MathUtils.clamp(Math.min(x, 1 - x) / borde, 0, 1));

// Cáscara con espesor y corte (membrana vista en sección): punto(t, phi) da la cara externa;
// la interna se obtiene hacia "centro". Si phiLen < 2π se agregan los bordes del corte con
// bandas claras y oscuras que imitan la bicapa (oscuro-claro-oscuro).
export function cascara({ punto, nT = 32, nPhi = 48, phiLen = Math.PI * 2, phi0 = 0, grosor = 0.01,
  centro = (t) => V(0, 0, 0), tonoExt = 1, tonoInt = 0.85, bicapa = true }) {
  const cerrada = phiLen >= Math.PI * 2 - 1e-6;
  const ext = (t, f) => punto(t, phi0 + f * phiLen);
  const int = (t, f) => {
    const p = ext(t, f), c = centro(t);
    const dir = p.clone().sub(c);
    const L = dir.length();
    return L < 1e-9 ? p : c.clone().addScaledVector(dir, Math.max(0, (L - grosor) / L));
  };
  const nP = cerrada ? nPhi : nPhi;
  const piezas = [
    tono(rejilla(nT, nP, (t, f) => ext(t, f), { cerradaV: cerrada }), tonoExt),
    tono(rejilla(nT, nP, (t, f) => int(t, f), { cerradaV: cerrada, invertir: true }), tonoInt),
  ];
  if (!cerrada) {
    const bandas = bicapa ? [0.5, 0.95, 0.95, 0.5] : [0.75, 0.75];
    for (const f of [0, 1]) {
      const borde = rejilla(nT, bandas.length - 1, (t, b) => ext(t, f).lerp(int(t, f), b), { invertir: f === 1 });
      const c = new Float32Array(borde.attributes.position.count * 3), fv = bandas.length;
      for (let k = 0; k < borde.attributes.position.count; k++) c.fill(bandas[k % fv], k * 3, k * 3 + 3);
      borde.setAttribute('color', new THREE.BufferAttribute(c, 3));
      piezas.push(borde);
    }
  }
  return unir(piezas);
}

// Dirección en una esfera con la misma convención que THREE.SphereGeometry.
export const dirEsfera = (phi, theta) => V(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta));

// Esfera (o casquete abierto) con relieve: radio(dir) permite deformarla.
export function esferaCortada({ radio = () => 1, phiLen = Math.PI * 2, phi0 = 0, nT = 32, nPhi = 48, grosor = 0.01, ...resto }) {
  return cascara({ punto: (t, phi) => { const d = dirEsfera(phi, t * Math.PI); return d.multiplyScalar(radio(d)); },
    nT, nPhi, phiLen, phi0, grosor, ...resto });
}

// Cápsula (o frijol) a lo largo de Y: perfil de revolución. Abierta hacia +z si phiLen = π.
export function capsulaCortada({ largo = 0.24, radio = 0.05, curva = 0, phiLen = Math.PI, nT = 28, nPhi = 16, grosor = 0.005,
  achatar = 1, ...resto }) {
  const semi = largo / 2;
  const r = (y) => { // radio del perfil a la altura y (extremos redondeados)
    const a = Math.abs(y), recto = semi - radio;
    return a <= recto ? radio : Math.sqrt(Math.max(0, radio * radio - (a - recto) ** 2));
  };
  const y = (t) => -semi + t * largo;
  const desvio = (yy) => curva * (1 - (yy / semi) ** 2) * radio; // frijol: curva el eje en x
  return cascara({
    punto: (t, phi) => { const yy = y(t), rr = r(yy); return V(rr * Math.cos(phi) + desvio(yy), yy, rr * Math.sin(phi) * achatar); },
    centro: (t) => V(desvio(y(t)), y(t), 0),
    nT, nPhi, phiLen, phi0: Math.PI, grosor, ...resto,
  });
}

// Tubo orgánico a lo largo de puntos, con radio variable.
export function tubo(puntos, { radio = 0.01, segmentos = 48, lados = 7, radioVar = null, tono: t = 1 } = {}) {
  const curva = new THREE.CatmullRomCurve3(puntos);
  const geo = new THREE.TubeGeometry(curva, segmentos, radio, lados, false);
  if (radioVar) { // escala el radio a lo largo del tubo: radioVar(s) con s en [0, 1]
    const p = geo.attributes.position, c = V(0, 0, 0), q = V(0, 0, 0);
    for (let i = 0; i <= segmentos; i++) {
      curva.getPointAt(i / segmentos, c);
      const k = radioVar(i / segmentos);
      for (let j = 0; j <= lados; j++) {
        const idx = i * (lados + 1) + j;
        q.fromBufferAttribute(p, idx).sub(c).multiplyScalar(k).add(c);
        p.setXYZ(idx, q.x, q.y, q.z);
      }
    }
    geo.computeVertexNormals();
  }
  return tono(geo, t);
}

// Orientación: lleva +z local hacia "hacia" (con un giro alrededor de ese eje).
export function mirarHacia(hacia, giro = 0) {
  const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), hacia.clone().normalize());
  return q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), giro));
}
