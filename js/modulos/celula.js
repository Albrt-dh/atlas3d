// Módulo procedural: célula eucariota animal en corte (un cuarto abierto hacia la cámara).
// v0.13: formas realistas. Cada organelo se modela con su arquitectura de libro de texto:
// membranas con espesor y bicapa visible en el corte, envoltura nuclear doble con poros,
// cisternas aplanadas (RER y Golgi), mitocondrias abiertas con crestas, centriolos de 9 tripletes,
// ribosomas de dos subunidades y REL como red de túbulos.
// Coordenadas locales: el corte abierto queda en x<0, z<0. El grupo se gira 180° para que
// ese corte mire a la cámara inicial (+x, +z).
import { crearAzar, crearRuido, tono, unir, transformar, organico, lamina, perfil,
  esferaCortada, capsulaCortada, tubo, dirEsfera, mirarHacia } from '../formas.js';

const moduloCelula = {
  id: 'celula',
  ambito: 'celular',
  titulo: 'Organelos celulares',
  tipo: 'procedural',
  archivoDatos: './datos/celula.json',
  camaraInicial: { pos: [2.35, 1.2, 2.35], objetivo: [0, 0, 0] },
  acabados: {
    membrana: 'membrana', nucleo: 'membrana', poros_nucleares: 'rugoso', nucleolo: 'granular',
    cromatina: 'granular', rer: 'humedo', ribosomas: 'rugoso', rel: 'humedo', golgi: 'humedo',
    vesiculas: 'cristal', mitocondrias: 'humedo', lisosomas: 'rugoso', peroxisomas: 'liso', centriolos: 'fibroso',
  },

  async cargar(ctx) {
    const { THREE } = ctx;
    const azar = crearAzar(7);
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const celula = new THREE.Group();
    celula.rotation.y = Math.PI;
    ctx.raiz.add(celula);

    const CORTE = Math.PI * 1.5; // 3/4 de esfera: el cuarto faltante es el corte
    const N = V(0.1, 0.02, 0.1);  // centro del núcleo
    const RN = 0.34;              // radio del núcleo
    const ABERTURA = V(-1, 0.15, -1).normalize(); // hacia dónde mira el corte (local)
    const enCorte = (p) => p.x < 0.05 && p.z < 0.05;
    const colocados = [];
    function puntoLibre(radio, distNucleo, separacion) {
      for (let i = 0; i < 600; i++) {
        const p = V(azar() * 2 - 1, azar() * 2 - 1, azar() * 2 - 1).multiplyScalar(0.9);
        if (p.length() > 0.86 - radio || enCorte(p) || p.distanceTo(N) < distNucleo) continue;
        if (colocados.some((q) => q.p.distanceTo(p) < q.r + radio + separacion)) continue;
        colocados.push({ p, r: radio });
        return p;
      }
      return null;
    }
    const matriz = (p, q = new THREE.Quaternion(), s = 1) => new THREE.Matrix4().compose(p, q, typeof s === 'number' ? V(s, s, s) : s);
    // Organelos abiertos: su cara cortada (+z local) mira hacia la abertura de la célula.
    const haciaAbertura = () => mirarHacia(ABERTURA.clone().add(V(azar() - 0.5, azar() - 0.5, azar() - 0.5).multiplyScalar(0.7)), azar() * Math.PI * 2);

    // ---------------- Membrana plasmática ----------------
    const ondaMembrana = crearRuido(3);
    const geoMembrana = esferaCortada({
      radio: (d) => 1 + ondaMembrana(d.x * 2.2, d.y * 2.2, d.z * 2.2, 3) * 0.022,
      phiLen: CORTE, nT: 56, nPhi: 84, grosor: 0.018, tonoExt: 1, tonoInt: 0.78,
    });
    ctx.malla(geoMembrana, 'membrana', celula);

    // ---------------- Núcleo: envoltura doble, poros, nucléolo, cromatina ----------------
    const ondaNucleo = crearRuido(11);
    const rN = (d, k) => (RN + ondaNucleo(d.x * 3, d.y * 3, d.z * 3) * 0.012) * k;
    const membranaNuclear = (k, t) => esferaCortada({ radio: (d) => rN(d, k), phiLen: CORTE, nT: 40, nPhi: 60, grosor: 0.007, tonoExt: t, tonoInt: t * 0.8 });
    const envoltura = ctx.malla(unir([membranaNuclear(1, 1), membranaNuclear(0.93, 0.82)]), 'nucleo', celula);
    envoltura.position.copy(N);

    const geoPoro = unir([
      tono(new THREE.TorusGeometry(0.013, 0.0055, 6, 14), 1),
      tono(transformar(new THREE.CylinderGeometry(0.004, 0.004, 0.026, 6), { rotar: [Math.PI / 2, 0, 0] }), 0.55),
    ]);
    const poros = [];
    for (let i = 0; i < 90; i++) {
      const d = dirEsfera(azar() * CORTE, 0.25 + azar() * (Math.PI - 0.5));
      const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d);
      poros.push(matriz(N.clone().addScaledVector(d, rN(d, 0.965)), q));
    }
    ctx.instancias(geoPoro, 'poros_nucleares', poros, celula);

    const nucleolo = ctx.malla(organico(new THREE.IcosahedronGeometry(0.11, 4), { amp: 0.018, freq: 22, semilla: 5, octavas: 3 }), 'nucleolo', celula);
    nucleolo.position.copy(N).add(V(-0.07, 0.04, -0.07));

    // Heterocromatina: grumos pegados a la cara interna de la envoltura; eucromatina: hebras finas.
    const piezasCromatina = [];
    for (let i = 0; i < 16; i++) {
      const d = dirEsfera(azar() * CORTE, 0.4 + azar() * (Math.PI - 0.8));
      const grumo = organico(new THREE.IcosahedronGeometry(0.035 + azar() * 0.025, 2), { amp: 0.012, freq: 40, semilla: 20 + i });
      const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d);
      transformar(grumo, { quat: q, escala: [1, 0.38, 1], pos: d.clone().multiplyScalar(RN * 0.86).toArray() });
      piezasCromatina.push(tono(grumo, 0.7));
    }
    for (let i = 0; i < 14; i++) {
      let p = V(azar() - 0.5, azar() - 0.5, azar() - 0.5).multiplyScalar(0.36);
      const puntos = [];
      for (let k = 0; k < 9; k++) {
        const sig = p.clone().add(V(azar() - 0.5, azar() - 0.5, azar() - 0.5).multiplyScalar(0.11));
        if (sig.length() < RN * 0.82 && sig.distanceTo(nucleolo.position.clone().sub(N)) > 0.13) p = sig;
        puntos.push(p.clone());
      }
      piezasCromatina.push(tubo(puntos, { radio: 0.0065, segmentos: 40, lados: 5, tono: 1, radioVar: (s) => 0.7 + 0.6 * Math.abs(Math.sin(s * 19)) }));
    }
    ctx.malla(unir(piezasCromatina), 'cromatina', celula).position.copy(N);

    // ---------------- Retículo endoplásmico rugoso: cisternas aplanadas y onduladas ----------------
    const ribosomasRER = [];
    const ondaRER = crearRuido(31);
    [0.42, 0.475, 0.53, 0.585].forEach((r, i) => {
      const phi0 = Math.PI * (0.26 + i * 0.03), largo = Math.PI * (0.92 - i * 0.04);
      const th0 = 0.5 + i * 0.05, thL = 2.1 - i * 0.12;
      const sup = (u, v) => {
        const borde = ondaRER(u * 4 + i, 3.3, i) * 0.07; // contorno irregular
        const phi = phi0 + u * largo, th = th0 + (v * (1 - 2 * Math.abs(borde)) + Math.max(0, borde)) * thL;
        const d = dirEsfera(phi, th);
        const rr = r + ondaRER(d.x * 5, d.y * 5, d.z * 5 + i * 3) * 0.018;
        return { p: d.clone().multiplyScalar(rr), n: d };
      };
      const g = (u, v) => 0.0085 * perfil(u, 0.05) * perfil(v, 0.08) * (0.75 + 0.25 * Math.sin(u * 23 + v * 7));
      const geo = lamina({ superficie: sup, grosor: g, nu: 64, nv: 22, tonoCara: 1, tonoBorde: 0.7 });
      ctx.malla(geo, 'rer', celula).position.copy(N);
      for (let k = 0; k < 120; k++) {
        const u = 0.03 + azar() * 0.94, v = 0.05 + azar() * 0.9, s = sup(u, v), lado = azar() < 0.5 ? 1 : -1;
        const p = N.clone().add(s.p).addScaledVector(s.n, lado * (g(u, v) + 0.007));
        ribosomasRER.push(matriz(p, new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), s.n.clone().multiplyScalar(lado))));
      }
    });
    // Ribosoma: subunidad mayor + menor (dos lóbulos)
    const geoRibosoma = unir([
      tono(transformar(new THREE.IcosahedronGeometry(0.0072, 1), { escala: [1, 0.78, 1] }), 1),
      tono(transformar(new THREE.IcosahedronGeometry(0.0052, 0), { pos: [0.0012, 0.0068, 0], escala: [1.2, 0.7, 0.9] }), 0.78),
    ]);
    ctx.instancias(geoRibosoma, 'ribosomas', ribosomasRER, celula);

    // ---------------- Aparato de Golgi: cisternas curvas con bordes dilatados ----------------
    const G = V(0.5, 0.08, -0.42);
    colocados.push({ p: G, r: 0.26 });
    const eje = N.clone().sub(G).normalize();
    const giroGolgi = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), eje);
    const RC = 0.3, ondaGolgi = crearRuido(41);
    const piezasGolgi = [], vesiculas = [];
    for (let i = 0; i < 6; i++) {
      const thMax = 0.5 - 0.045 * Math.abs(i - 2.5), alt = (i - 2.5) * 0.033;
      const sup = (u, v) => {
        const ang = v * Math.PI * 2;
        const th = u * thMax * (1 + ondaGolgi(Math.cos(ang) * 2, Math.sin(ang) * 2, i) * 0.16);
        const d = V(Math.sin(th) * Math.cos(ang) * 1.3, Math.cos(th), Math.sin(th) * Math.sin(ang));
        return { p: d.clone().multiplyScalar(RC).add(V(0, -RC + alt, 0)), n: V(Math.sin(th) * Math.cos(ang), Math.cos(th), Math.sin(th) * Math.sin(ang)) };
      };
      const g = (u) => { const e = 1 - u; return 0.0065 * (0.42 + 1.25 * Math.exp(-(((e - 0.09) / 0.06) ** 2))) * Math.sqrt(Math.min(1, e / 0.025)); };
      piezasGolgi.push(lamina({ superficie: sup, grosor: g, nu: 18, nv: 44, cerradaV: true, tonoCara: 1 - Math.abs(i - 2.5) * 0.05 }));
      for (let k = 0; k < 4; k++) { // vesículas que brotan de los bordes
        const s = sup(1.04, azar());
        vesiculas.push({ p: s.p.clone(), local: true, s: 0.8 + azar() * 0.4 });
      }
    }
    const golgi = ctx.malla(unir(piezasGolgi), 'golgi', celula);
    golgi.quaternion.copy(giroGolgi); golgi.position.copy(G);
    golgi.updateMatrix();
    const matVesiculas = vesiculas.map((v) => matriz(v.p.applyMatrix4(golgi.matrix), undefined, v.s));
    for (let i = 0; i < 12; i++) { // transporte entre RER (cara cis) y secreción (cara trans)
      const lado = i < 6 ? 1 : -1;
      const p = G.clone().addScaledVector(eje, lado * (0.07 + azar() * 0.08) - 0.04)
        .add(V(azar() - 0.5, azar() - 0.5, azar() - 0.5).multiplyScalar(0.28));
      matVesiculas.push(matriz(p, undefined, 0.7 + azar() * 0.6));
    }
    ctx.instancias(unir([tono(new THREE.SphereGeometry(0.019, 14, 10), 1)]), 'vesiculas', matVesiculas, celula);

    // ---------------- Retículo endoplásmico liso: red de túbulos anastomosados ----------------
    const centroREL = V(-0.4, -0.28, 0.38);
    colocados.push({ p: centroREL, r: 0.22 });
    const nodos = [];
    for (let i = 0; i < 16; i++) nodos.push(centroREL.clone().add(V(azar() - 0.5, (azar() - 0.5) * 0.7, azar() - 0.5).multiplyScalar(0.36)));
    const piezasREL = [], hechos = new Set();
    nodos.forEach((a, i) => {
      nodos.map((b, j) => ({ j, d: a.distanceTo(b) })).filter((x) => x.j !== i).sort((x, y) => x.d - y.d).slice(0, 3).forEach(({ j }) => {
        const clave = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (hechos.has(clave)) return; hechos.add(clave);
        const b = nodos[j], m = a.clone().lerp(b, 0.5).add(V(azar() - 0.5, azar() - 0.5, azar() - 0.5).multiplyScalar(0.06));
        piezasREL.push(tubo([a, m, b], { radio: 0.0105, segmentos: 14, lados: 7, radioVar: (s) => 1 + 0.35 * Math.sin(s * Math.PI * 3) ** 2 }));
      });
      piezasREL.push(transformar(new THREE.SphereGeometry(0.016, 10, 8), { pos: a.toArray() }));
    });
    ctx.malla(unir(piezasREL), 'rel', celula);

    // ---------------- Centriolos: 9 tripletes de microtúbulos, perpendiculares entre sí ----------------
    const C = V(-0.32, 0.43, 0.28);
    colocados.push({ p: C, r: 0.11 });
    const piezasCentriolo = (giro) => {
      const piezas = [];
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2;
        for (let m = 0; m < 3; m++) { // triplete inclinado (molinete) como en el corte transversal
          const r = 0.024 - m * 0.0035, a2 = a + m * 0.16;
          piezas.push(tono(transformar(new THREE.CylinderGeometry(0.0034, 0.0034, 0.11, 7, 1), { pos: [Math.cos(a2) * r, 0, Math.sin(a2) * r] }), 1 - m * 0.12));
        }
      }
      piezas.push(tono(new THREE.CylinderGeometry(0.0045, 0.0045, 0.03, 8), 0.6)); // eje del "carrete" central
      return transformar(unir(piezas), { rotar: giro });
    };
    const geoCentriolos = unir([
      transformar(piezasCentriolo([0, 0, 0]), { pos: [0, 0, 0] }),
      transformar(piezasCentriolo([0, 0, Math.PI / 2]), { pos: [0.075, -0.03, 0] }),
    ]);
    ctx.malla(geoCentriolos, 'centriolos', celula).position.copy(C);

    // ---------------- Mitocondrias abiertas: membrana externa, interna y crestas ----------------
    const geoMito = (() => {
      const R = 0.05, L = 0.26, gap = 0.0075;
      const piezas = [
        capsulaCortada({ largo: L, radio: R, curva: 0.25, grosor: 0.0045, tonoExt: 0.92, tonoInt: 0.8, nT: 30, nPhi: 14 }),
        capsulaCortada({ largo: L - 2 * gap, radio: R - gap, curva: 0.25, grosor: 0.0045, tonoExt: 0.9, tonoInt: 0.66, nT: 30, nPhi: 14 }),
      ];
      const rIn = R - gap - 0.0045, semi = L / 2 - gap;
      for (let k = 0; k < 8; k++) { // crestas: repliegues de la membrana interna, alternando lados
        const y = -semi + 0.045 + (k / 7) * (2 * semi - 0.09), lado = k % 2 ? 1 : -1, alcance = 0.55 + (k % 3) * 0.12;
        const desvio = 0.25 * (1 - (y / (L / 2)) ** 2) * R;
        piezas.push(lamina({
          superficie: (u, v) => {
            const x = lado * rIn * (1 - u * alcance * 2), zMax = Math.sqrt(Math.max(0, rIn * rIn - x * x)) * 0.97;
            return { p: V(x + desvio, y + Math.sin(u * 5 + k) * 0.004, -v * zMax), n: V(0, 1, 0) };
          },
          grosor: (u, v) => 0.0042 * perfil(u * 0.5 + 0.5, 0.06) * (0.7 + 0.3 * perfil(v, 0.2)),
          nu: 9, nv: 7, tonoCara: 1, tonoBorde: 0.8,
        }));
      }
      return unir(piezas);
    })();
    const mitos = [];
    for (let i = 0; i < 10; i++) { const p = puntoLibre(0.13, 0.6, 0.035); if (p) mitos.push(matriz(p, haciaAbertura(), 0.9 + azar() * 0.25)); }
    ctx.instancias(geoMito, 'mitocondrias', mitos, celula);

    // ---------------- Lisosomas: membrana simple con contenido denso heterogéneo ----------------
    const geoLisosoma = (() => {
      // medio casquete (z ≤ 0): la cara abierta mira a +z
      const piezas = [esferaCortada({ radio: () => 0.042, phiLen: Math.PI, phi0: Math.PI, nT: 14, nPhi: 14, grosor: 0.004, tonoExt: 1, tonoInt: 0.75 })];
      const az = crearAzar(77);
      for (let k = 0; k < 7; k++) {
        const p = V(az() - 0.5, az() - 0.5, -az() * 0.5).multiplyScalar(0.045);
        piezas.push(tono(transformar(organico(new THREE.IcosahedronGeometry(0.008 + az() * 0.008, 1), { amp: 0.003, freq: 90, semilla: k }), { pos: p.toArray() }), 0.55));
      }
      return unir(piezas);
    })();
    const lisos = [];
    for (let i = 0; i < 7; i++) { const p = puntoLibre(0.045, 0.58, 0.04); if (p) lisos.push(matriz(p, haciaAbertura(), 0.85 + azar() * 0.35)); }
    ctx.instancias(geoLisosoma, 'lisosomas', lisos, celula);

    // ---------------- Peroxisomas: membrana simple con matriz homogénea ----------------
    const geoPeroxisoma = (() => {
      const capa = esferaCortada({ radio: () => 0.03, phiLen: Math.PI, phi0: Math.PI, nT: 12, nPhi: 12, grosor: 0.0035, tonoExt: 1, tonoInt: 0.85 });
      const matrizP = tono(new THREE.SphereGeometry(0.025, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0.78);
      const cara = tono(new THREE.CircleGeometry(0.025, 16), 0.72);
      transformar(matrizP, { rotar: [Math.PI / 2, 0, 0] });
      return unir([capa, matrizP, cara]);
    })();
    const perox = [];
    for (let i = 0; i < 6; i++) { const p = puntoLibre(0.032, 0.58, 0.04); if (p) perox.push(matriz(p, haciaAbertura(), 0.85 + azar() * 0.3)); }
    ctx.instancias(geoPeroxisoma, 'peroxisomas', perox, celula);

    // ---------------- Ribosomas libres ----------------
    const libres = [];
    for (let i = 0; i < 2500 && libres.length < 260; i++) {
      const p = V(azar() * 2 - 1, azar() * 2 - 1, azar() * 2 - 1).multiplyScalar(0.9);
      if (p.length() < 0.9 && !enCorte(p) && p.distanceTo(N) > RN + 0.03 && !colocados.some((q) => q.p.distanceTo(p) < q.r)) {
        libres.push(matriz(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(azar() * 6.3, azar() * 6.3, 0))));
      }
    }
    ctx.instancias(geoRibosoma.clone(), 'ribosomas', libres, celula);
  },

  liberar() { /* el motor libera la geometría de ctx.raiz */ },
};

export default moduloCelula;
