// Módulo procedural: célula eucariota animal en corte (un cuarto abierto hacia la cámara).
// v0.14: acomodo realista tipo lámina de libro de texto. El núcleo queda hacia el fondo y los
// organelos se distribuyen hacia el frente (la abertura mira a la cámara), así todos se ven.
// Formas: RER como PILA de cisternas junto al núcleo (no capas concéntricas); REL como red de
// túbulos conectada al RER; mitocondrias con crestas; centriolos 9x3 con microtúbulos que irradian.
// Coordenadas locales: la abertura del corte queda en x<0, z<0. El grupo se gira 180° para que
// esa abertura mire a la cámara inicial (+x, +z). Ver DOCUMENTACION D16–D17.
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
    vesiculas: 'cristal', mitocondrias: 'humedo', lisosomas: 'rugoso', peroxisomas: 'liso',
    centriolos: 'fibroso', microtubulos: 'fibroso',
  },

  async cargar(ctx) {
    const { THREE } = ctx;
    const azar = crearAzar(7);
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const celula = new THREE.Group();
    celula.rotation.y = Math.PI;
    ctx.raiz.add(celula);

    const CORTE = Math.PI * 1.5;          // 3/4 de esfera: el cuarto faltante (x<0,z<0) es la abertura
    const N = V(0.3, 0.07, 0.3);          // núcleo hacia el fondo (+x,+z): deja el frente libre y visible
    const RN = 0.34;                       // radio del núcleo
    // La abertura mira a (-x,-z); los organelos se ven bien cuando están en el frente (p.x+p.z pequeño).
    const DELANTE = 0.5;                   // tope de p.x+p.z para que un organelo quede del lado visible
    const colocados = [{ p: N, r: RN }];
    function puntoLibre(radio, distNucleo, separacion) {
      for (let i = 0; i < 800; i++) {
        const p = V(azar() * 2 - 1, azar() * 2 - 1, azar() * 2 - 1).multiplyScalar(0.82);
        const L = p.length();
        if (L > 0.8 - radio || L < 0.28 || p.x + p.z > DELANTE || p.distanceTo(N) < distNucleo) continue;
        if (colocados.some((q) => q.p.distanceTo(p) < q.r + radio + separacion)) continue;
        colocados.push({ p, r: radio });
        return p;
      }
      return null;
    }
    const matriz = (p, q = new THREE.Quaternion(), s = 1) => new THREE.Matrix4().compose(p, q, typeof s === 'number' ? V(s, s, s) : s);
    const giroAzar = () => new THREE.Quaternion().setFromEuler(new THREE.Euler(azar() * 6.28, azar() * 6.28, azar() * 6.28));

    // Ribosoma: subunidad mayor + menor (dos lóbulos). Se usa suelto y sobre el RER.
    const geoRibosoma = unir([
      tono(transformar(new THREE.IcosahedronGeometry(0.0072, 1), { escala: [1, 0.78, 1] }), 1),
      tono(transformar(new THREE.IcosahedronGeometry(0.0052, 0), { pos: [0.0012, 0.0068, 0], escala: [1.2, 0.7, 0.9] }), 0.78),
    ]);

    // ---------------- Membrana plasmática ----------------
    const ondaMembrana = crearRuido(3);
    ctx.malla(esferaCortada({
      radio: (d) => 1 + ondaMembrana(d.x * 2.2, d.y * 2.2, d.z * 2.2, 3) * 0.02,
      phiLen: CORTE, nT: 56, nPhi: 84, grosor: 0.018, tonoExt: 1, tonoInt: 0.78,
    }), 'membrana', celula);

    // ---------------- Núcleo: envoltura doble, poros, nucléolo, cromatina ----------------
    const ondaNucleo = crearRuido(11);
    const rN = (d, k) => (RN + ondaNucleo(d.x * 3, d.y * 3, d.z * 3) * 0.012) * k;
    const membranaNuclear = (k, t) => esferaCortada({ radio: (d) => rN(d, k), phiLen: CORTE, nT: 40, nPhi: 60, grosor: 0.007, tonoExt: t, tonoInt: t * 0.8 });
    ctx.malla(unir([membranaNuclear(1, 1), membranaNuclear(0.93, 0.82)]), 'nucleo', celula).position.copy(N);

    const geoPoro = unir([
      tono(new THREE.TorusGeometry(0.013, 0.0055, 6, 14), 1),
      tono(transformar(new THREE.CylinderGeometry(0.004, 0.004, 0.026, 6), { rotar: [Math.PI / 2, 0, 0] }), 0.55),
    ]);
    const poros = [];
    for (let i = 0; i < 90; i++) {
      const d = dirEsfera(azar() * CORTE, 0.25 + azar() * (Math.PI - 0.5));
      poros.push(matriz(N.clone().addScaledVector(d, rN(d, 0.965)), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d)));
    }
    ctx.instancias(geoPoro, 'poros_nucleares', poros, celula);

    const nucleolo = ctx.malla(organico(new THREE.IcosahedronGeometry(0.1, 4), { amp: 0.016, freq: 22, semilla: 5, octavas: 3 }), 'nucleolo', celula);
    nucleolo.position.copy(N).add(V(-0.05, 0.03, -0.05));

    // Heterocromatina: grumos contra la cara interna de la envoltura. Eucromatina: hebras finas.
    const piezasCromatina = [];
    for (let i = 0; i < 14; i++) {
      const d = dirEsfera(azar() * CORTE, 0.4 + azar() * (Math.PI - 0.8));
      const grumo = organico(new THREE.IcosahedronGeometry(0.03 + azar() * 0.022, 2), { amp: 0.01, freq: 40, semilla: 20 + i });
      transformar(grumo, { quat: new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d), escala: [1, 0.36, 1], pos: d.clone().multiplyScalar(RN * 0.85).toArray() });
      piezasCromatina.push(tono(grumo, 0.82));
    }
    for (let i = 0; i < 18; i++) { // hebras finas de eucromatina
      let p = V(azar() - 0.5, azar() - 0.5, azar() - 0.5).multiplyScalar(0.34);
      const puntos = [];
      for (let k = 0; k < 10; k++) {
        const sig = p.clone().add(V(azar() - 0.5, azar() - 0.5, azar() - 0.5).multiplyScalar(0.1));
        if (sig.length() < RN * 0.8 && sig.distanceTo(nucleolo.position.clone().sub(N)) > 0.12) p = sig;
        puntos.push(p.clone());
      }
      piezasCromatina.push(tubo(puntos, { radio: 0.004, segmentos: 44, lados: 5, tono: 0.95, radioVar: (s) => 0.7 + 0.5 * Math.abs(Math.sin(s * 21)) }));
    }
    ctx.malla(unir(piezasCromatina), 'cromatina', celula).position.copy(N);

    // ---------------- Retículo endoplásmico rugoso: PILA de cisternas junto al núcleo ----------------
    // Cada cisterna es una lámina ovalada curva (cóncava hacia el núcleo), apiladas junto a él,
    // con ribosomas en sus caras. Más chicas que el núcleo y a un lado, para no encimarse.
    const outRER = V(-1, -0.05, -0.5).normalize();          // del núcleo hacia el frente-lado visible
    const quatRER = mirarHacia(outRER);                     // +z local -> outRER
    const baseRER = N.clone().addScaledVector(outRER, RN + 0.1);
    const piezasRER = [], ribosomasRER = [];
    const nCis = 4, W = 0.34, H = 0.3, gap = 0.055;
    for (let i = 0; i < nCis; i++) {
      const onda = crearRuido(50 + i);
      const sup = (u, v) => {
        const a = (u - 0.5) * 2, b = (v - 0.5) * 2;                                // silueta ovalada
        const X = a * (W / 2) * Math.sqrt(Math.max(0, 1 - 0.55 * b * b));
        const Y = b * (H / 2) * Math.sqrt(Math.max(0, 1 - 0.55 * a * a));
        const Z = -1.0 * (X * X + Y * Y) + onda(u * 4, v * 4, i, 2) * 0.01;         // cóncava hacia el núcleo
        return { p: V(X, Y, Z), n: V(0, 0, 1) };
      };
      const g = (u, v) => 0.0072 * perfil(u, 0.16) * perfil(v, 0.16) * (0.8 + 0.2 * Math.sin(u * 20 + v * 5));
      const geo = lamina({ superficie: sup, grosor: g, nu: 30, nv: 26, tonoCara: 1, tonoBorde: 0.72 });
      const m = matriz(baseRER.clone().addScaledVector(outRER, i * gap), quatRER);
      geo.applyMatrix4(m);
      piezasRER.push(geo);
      const caras = i >= nCis - 2 ? [1, -1] : [1];           // ribosomas sobre todo en las cisternas externas
      for (let k = 0; k < 20; k++) {
        const u = 0.14 + azar() * 0.72, vv = 0.14 + azar() * 0.72, s = sup(u, vv), lado = caras[k % caras.length];
        const lp = s.p.clone().addScaledVector(V(0, 0, 1), lado * (g(u, vv) + 0.006));
        ribosomasRER.push(matriz(lp.applyMatrix4(m)));
      }
    }
    ctx.malla(unir(piezasRER), 'rer', celula);
    ctx.instancias(geoRibosoma, 'ribosomas', ribosomasRER, celula);
    colocados.push({ p: baseRER.clone().addScaledVector(outRER, (nCis * gap) / 2), r: 0.24 }); // reserva su volumen

    // ---------------- Retículo endoplásmico liso: red de túbulos pegada al RER ----------------
    const C_rel = baseRER.clone().addScaledVector(outRER, 0.14).add(V(0.12, -0.34, 0.12));
    colocados.push({ p: C_rel, r: 0.2 });
    const azR = crearAzar(91);
    const nodos = [C_rel.clone()];
    for (let i = 0; i < 6; i++) nodos.push(C_rel.clone().add(V(azR() - 0.5, (azR() - 0.5) * 0.7, azR() - 0.5).multiplyScalar(0.32)));
    const piezasREL = [];
    for (let i = 1; i < nodos.length; i++) {
      const a = nodos[Math.floor(azR() * i)], b = nodos[i];
      const m = a.clone().lerp(b, 0.5).add(V(azR() - 0.5, azR() - 0.5, azR() - 0.5).multiplyScalar(0.05));
      piezasREL.push(tubo([a, m, b], { radio: 0.0125, segmentos: 16, lados: 8, radioVar: (s) => 1 + 0.3 * Math.sin(s * Math.PI * 3) ** 2 }));
      for (let k = 0; k < 2; k++) { // ramas ciegas
        const base = a.clone().lerp(b, 0.3 + azR() * 0.4);
        piezasREL.push(tubo([base, base.clone().add(V(azR() - 0.5, azR() - 0.5, azR() - 0.5).multiplyScalar(0.18))], { radio: 0.0095, segmentos: 8, lados: 7 }));
      }
    }
    for (const n of nodos) piezasREL.push(transformar(new THREE.SphereGeometry(0.015, 10, 8), { pos: n.toArray() }));
    ctx.malla(unir(piezasREL), 'rel', celula);

    // ---------------- Aparato de Golgi: cisternas curvas con bordes dilatados ----------------
    const G = V(0.1, -0.44, -0.2);
    colocados.push({ p: G, r: 0.26 });
    const eje = N.clone().sub(G).normalize();
    const giroGolgi = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), eje);
    const RC = 0.28, ondaGolgi = crearRuido(41);
    const piezasGolgi = [], matVesiculas = [];
    for (let i = 0; i < 6; i++) {
      const thMax = 0.48 - 0.04 * Math.abs(i - 2.5), alt = (i - 2.5) * 0.032;
      const sup = (u, v) => {
        const ang = v * Math.PI * 2;
        const th = u * thMax * (1 + ondaGolgi(Math.cos(ang) * 2, Math.sin(ang) * 2, i) * 0.16);
        const d = V(Math.sin(th) * Math.cos(ang) * 1.3, Math.cos(th), Math.sin(th) * Math.sin(ang));
        return { p: d.clone().multiplyScalar(RC).add(V(0, -RC + alt, 0)), n: V(Math.sin(th) * Math.cos(ang), Math.cos(th), Math.sin(th) * Math.sin(ang)) };
      };
      const g = (u) => { const e = 1 - u; return 0.0062 * (0.42 + 1.25 * Math.exp(-(((e - 0.09) / 0.06) ** 2))) * Math.sqrt(Math.min(1, e / 0.025)); };
      piezasGolgi.push(lamina({ superficie: sup, grosor: g, nu: 18, nv: 44, cerradaV: true, tonoCara: 1 - Math.abs(i - 2.5) * 0.05 }));
    }
    const golgi = ctx.malla(unir(piezasGolgi), 'golgi', celula);
    golgi.quaternion.copy(giroGolgi); golgi.position.copy(G); golgi.updateMatrix();
    for (let i = 0; i < 16; i++) {
      const lado = i < 8 ? 1 : -1;
      const p = G.clone().addScaledVector(eje, lado * (0.07 + azar() * 0.09) - 0.02)
        .add(V(azar() - 0.5, azar() - 0.5, azar() - 0.5).multiplyScalar(0.26));
      matVesiculas.push(matriz(p, undefined, 0.7 + azar() * 0.6));
    }
    ctx.instancias(tono(new THREE.SphereGeometry(0.019, 14, 10), 1), 'vesiculas', matVesiculas, celula);

    // ---------------- Centriolos (9 tripletes, perpendiculares) + microtúbulos ----------------
    const C = V(-0.05, 0.4, 0.05);
    colocados.push({ p: C, r: 0.12 });
    const piezasCentriolo = (giro) => {
      const piezas = [];
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2;
        for (let m = 0; m < 3; m++) {
          const r = 0.024 - m * 0.0035, a2 = a + m * 0.16;
          piezas.push(tono(transformar(new THREE.CylinderGeometry(0.0034, 0.0034, 0.11, 7, 1), { pos: [Math.cos(a2) * r, 0, Math.sin(a2) * r] }), 1 - m * 0.12));
        }
      }
      piezas.push(tono(new THREE.CylinderGeometry(0.0045, 0.0045, 0.03, 8), 0.6));
      return transformar(unir(piezas), { rotar: giro });
    };
    ctx.malla(unir([
      transformar(piezasCentriolo([0, 0, 0]), { pos: [0, 0, 0] }),
      transformar(piezasCentriolo([0, 0, Math.PI / 2]), { pos: [0.075, -0.03, 0] }),
    ]), 'centriolos', celula).position.copy(C);

    const piezasMT = []; // microtúbulos que irradian del centrosoma hacia el citoplasma
    for (let i = 0; i < 16; i++) {
      let dir = V(azar() - 0.5, azar() - 0.5, azar() - 0.5).normalize();
      if (C.clone().addScaledVector(dir, 0.1).distanceTo(N) < RN + 0.04) dir.multiplyScalar(-1); // no hacia el núcleo
      const L = 0.28 + azar() * 0.34, pts = [C.clone()];
      for (let k = 1; k <= 4; k++) {
        const q = C.clone().addScaledVector(dir, (L * k) / 4).add(V(azar() - 0.5, azar() - 0.5, azar() - 0.5).multiplyScalar(0.03));
        if (q.length() > 0.8) q.setLength(0.8);
        pts.push(q);
      }
      piezasMT.push(tubo(pts, { radio: 0.0038, segmentos: 22, lados: 5 }));
    }
    ctx.malla(unir(piezasMT), 'microtubulos', celula);

    // ---------------- Mitocondrias abiertas: externa, interna y crestas ----------------
    const geoMito = (() => {
      const R = 0.05, L = 0.26, sep = 0.0075;
      const piezas = [
        capsulaCortada({ largo: L, radio: R, curva: 0.25, grosor: 0.0045, tonoExt: 0.92, tonoInt: 0.8, nT: 30, nPhi: 14 }),
        capsulaCortada({ largo: L - 2 * sep, radio: R - sep, curva: 0.25, grosor: 0.0045, tonoExt: 0.9, tonoInt: 0.66, nT: 30, nPhi: 14 }),
      ];
      const rIn = R - sep - 0.0045, semi = L / 2 - sep;
      for (let k = 0; k < 8; k++) {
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
    for (let i = 0; i < 8; i++) { const p = puntoLibre(0.13, 0.5, 0.045); if (p) mitos.push(matriz(p, giroAzar(), 0.92 + azar() * 0.22)); }
    ctx.instancias(geoMito, 'mitocondrias', mitos, celula);

    // ---------------- Lisosomas: membrana simple con contenido denso heterogéneo ----------------
    const geoLisosoma = (() => {
      const piezas = [esferaCortada({ radio: () => 0.042, phiLen: Math.PI, phi0: Math.PI, nT: 14, nPhi: 14, grosor: 0.004, tonoExt: 1, tonoInt: 0.75 })];
      const az = crearAzar(77);
      for (let k = 0; k < 8; k++) {
        const p = V(az() - 0.5, az() - 0.5, -az() * 0.5).multiplyScalar(0.045);
        piezas.push(tono(transformar(organico(new THREE.IcosahedronGeometry(0.007 + az() * 0.009, 1), { amp: 0.003, freq: 90, semilla: k }), { pos: p.toArray() }), 0.52));
      }
      return unir(piezas);
    })();
    const lisos = [];
    for (let i = 0; i < 6; i++) { const p = puntoLibre(0.045, 0.5, 0.04); if (p) lisos.push(matriz(p, giroAzar(), 0.85 + azar() * 0.35)); }
    ctx.instancias(geoLisosoma, 'lisosomas', lisos, celula);

    // ---------------- Peroxisomas: membrana simple con núcleo cristaloide ----------------
    const geoPeroxisoma = (() => {
      const capa = esferaCortada({ radio: () => 0.03, phiLen: Math.PI, phi0: Math.PI, nT: 12, nPhi: 12, grosor: 0.0035, tonoExt: 1, tonoInt: 0.85 });
      const matrizP = transformar(new THREE.SphereGeometry(0.025, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), { rotar: [Math.PI / 2, 0, 0] });
      const nucleoCrist = transformar(new THREE.BoxGeometry(0.02, 0.02, 0.012), { rotar: [0.3, 0.5, 0], pos: [0, 0, -0.004] }); // cristaloide
      return unir([capa, tono(matrizP, 0.82), tono(nucleoCrist, 0.5)]);
    })();
    const perox = [];
    for (let i = 0; i < 6; i++) { const p = puntoLibre(0.032, 0.5, 0.04); if (p) perox.push(matriz(p, giroAzar(), 0.85 + azar() * 0.3)); }
    ctx.instancias(geoPeroxisoma, 'peroxisomas', perox, celula);

    // ---------------- Ribosomas libres (pocos, repartidos, lejos de la membrana) ----------------
    const libres = [];
    for (let i = 0; i < 3000 && libres.length < 150; i++) {
      const p = V(azar() * 2 - 1, azar() * 2 - 1, azar() * 2 - 1).multiplyScalar(0.78);
      const L = p.length();
      if (L > 0.74 || L < 0.3 || p.x + p.z > DELANTE + 0.1 || p.distanceTo(N) < RN + 0.04) continue;
      if (colocados.some((q) => q.p.distanceTo(p) < q.r + 0.01)) continue;
      libres.push(matriz(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(azar() * 6.3, azar() * 6.3, 0))));
    }
    ctx.instancias(geoRibosoma.clone(), 'ribosomas', libres, celula);
  },

  liberar() { /* el motor libera la geometría de ctx.raiz */ },
};

export default moduloCelula;
