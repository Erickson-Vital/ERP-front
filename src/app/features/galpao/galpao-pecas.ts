import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Peças básicas usadas para montar os modelos dos itens. */
export type Montador = (g: THREE.Group, cor: THREE.Color) => void;

export const metal = (cor = 0xb4bcc4) => new THREE.MeshStandardMaterial({ color: cor, metalness: 0.9, roughness: 0.28 });
export const fosco = (cor: THREE.ColorRepresentation, roughness = 0.55) => new THREE.MeshStandardMaterial({ color: cor, roughness });

export function peca(g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, rot: [number, number, number] = [0, 0, 0]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(...rot);
  g.add(m);
  return m;
}
export const bloco = (w: number, h: number, d: number, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r);
export const cil = (r: number, h: number, lados = 32, r2 = r) => new THREE.CylinderGeometry(r, r2, h, lados);

const chaveMaterial = (m: THREE.MeshPhysicalMaterial) =>
  [m.type, m.color.getHex(), m.metalness, m.roughness, m.emissive?.getHex(), m.opacity, m.map?.uuid].join('|');

/**
 * Funde as peças de mesmo material em uma malha só: um switch tem mais de cem
 * peças, e desenhar uma a uma derruba os quadros por segundo. Grupos com
 * `rpm` (hélices) continuam separados para poderem girar.
 */
export function fundir(raiz: THREE.Object3D) {
  raiz.updateMatrixWorld(true);
  const inversa = raiz.matrixWorld.clone().invert();
  const lotes = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[] }>();
  const giratorios: THREE.Object3D[] = [];

  const visitar = (o: THREE.Object3D) => {
    if (o !== raiz && o.userData['rpm']) { giratorios.push(o); return; }
    const malha = o as THREE.Mesh;
    if (malha.isMesh) {
      const mat = malha.material as THREE.MeshPhysicalMaterial;
      const geo = malha.geometry.index ? malha.geometry.toNonIndexed() : malha.geometry.clone();
      geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inversa, malha.matrixWorld));
      malha.geometry.dispose();
      const chave = chaveMaterial(mat);
      const lote = lotes.get(chave);
      if (lote) { lote.geos.push(geo); if (lote.mat !== mat) mat.dispose(); } else lotes.set(chave, { mat, geos: [geo] });
    }
    o.children.forEach(visitar);
  };
  visitar(raiz);

  const poses = giratorios.map(o => new THREE.Matrix4().multiplyMatrices(inversa, o.matrixWorld));
  giratorios.forEach(fundir);
  raiz.clear();
  giratorios.forEach((o, i) => {
    // o suporte guarda a pose; o giratório só muda a própria rotação
    const suporte = new THREE.Group();
    poses[i].decompose(suporte.position, suporte.quaternion, suporte.scale);
    o.position.set(0, 0, 0);
    o.rotation.set(0, 0, 0);
    suporte.add(o);
    raiz.add(suporte);
  });
  for (const { mat, geos } of lotes.values()) {
    raiz.add(new THREE.Mesh(mergeGeometries(geos), mat));
    geos.forEach(g => g.dispose());
  }
}
