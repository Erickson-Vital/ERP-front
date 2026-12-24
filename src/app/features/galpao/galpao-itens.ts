import * as THREE from 'three';
import {
  chapa, exaustor, fixadores, gabineteMetal, gabinetePlastico, nobreak, patchPanel, perfil, rackServidor, switchRede,
} from './galpao-equipamentos';
import { Montador, bloco, cil, fosco, fundir, metal, peca } from './galpao-pecas';
import * as TX from './galpao-texturas';

/**
 * Modelos ilustrativos do item que sai da caixa. O cadastro não tem foto nem
 * modelo 3D do produto, então a forma é escolhida pelas palavras da descrição;
 * sem correspondência, aparece uma embalagem com o código do produto.
 */

const parafuso: Montador = (g, cor) => {
  const aco = metal();
  peca(g, cil(0.3, 0.2, 6), aco, 0, 0.9);
  peca(g, cil(0.36, 0.04), aco, 0, 0.78);
  peca(g, cil(0.14, 1.4), aco, 0, 0.1);
  for (let i = 0; i < 16; i++) peca(g, new THREE.TorusGeometry(0.145, 0.018, 6, 24), aco, 0, -0.55 + i * 0.055, 0, [Math.PI / 2 + 0.06, 0, 0]);
  // porca na cor do produto
  const furo = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    if (i) furo.lineTo(Math.cos(a) * 0.29, Math.sin(a) * 0.29); else furo.moveTo(0.29, 0);
  }
  furo.closePath();
  furo.holes.push(new THREE.Path().absarc(0, 0, 0.15, 0, Math.PI * 2, true));
  const porca = new THREE.ExtrudeGeometry(furo, { depth: 0.18, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 });
  peca(g, porca, new THREE.MeshStandardMaterial({ color: cor, metalness: 0.75, roughness: 0.3 }), 0, -0.2, 0, [Math.PI / 2, 0, 0]);
};

const cadeira: Montador = (g, cor) => {
  const tecido = fosco(cor, 0.8), pe = metal(0x3b4148);
  peca(g, bloco(0.9, 0.14, 0.85, 0.06), tecido, 0, 0, 0);
  peca(g, bloco(0.84, 0.8, 0.12, 0.05), tecido, 0, 0.68, -0.42, [-0.12, 0, 0]);
  for (const x of [-0.38, 0.38]) {
    for (const z of [-0.36, 0.36]) peca(g, cil(0.035, 0.85, 16, 0.025), pe, x, -0.47, z);
    peca(g, cil(0.03, 0.5, 16), pe, x, 0.22, -0.4);
  }
};

const mesa: Montador = (g, cor) => {
  const tampo = new THREE.MeshStandardMaterial({ map: TX.madeira(), roughness: 0.6 }), pe = fosco(cor);
  peca(g, bloco(1.6, 0.09, 0.95, 0.03), tampo, 0, 0.45);
  for (const x of [-0.7, 0.7]) for (const z of [-0.38, 0.38]) peca(g, bloco(0.09, 0.85, 0.09), pe, x, 0, z);
  for (const z of [-0.38, 0.38]) peca(g, bloco(1.35, 0.1, 0.05), pe, 0, 0.36, z);
};

const garrafa: Montador = (g, cor) => {
  const perfil = [[0, 0], [0.28, 0], [0.31, 0.04], [0.31, 0.85], [0.26, 1.02], [0.12, 1.16], [0.11, 1.3], [0, 1.3]].map(([x, y]) => new THREE.Vector2(x, y));
  peca(g, new THREE.LatheGeometry(perfil, 40), new THREE.MeshPhysicalMaterial({ color: cor, roughness: 0.15, clearcoat: 1 }));
  peca(g, cil(0.14, 0.16, 24), fosco(0x20242a), 0, 1.36);
  peca(g, new THREE.CylinderGeometry(0.316, 0.316, 0.42, 40, 1, true), fosco(0xf6f4ee), 0, 0.48);
};

const lata: Montador = (g, cor) => {
  const aco = metal();
  peca(g, cil(0.5, 1, 48), aco);
  peca(g, new THREE.CylinderGeometry(0.506, 0.506, 0.74, 48, 1, true), fosco(cor, 0.4));
  for (const y of [-0.5, 0.5]) peca(g, new THREE.TorusGeometry(0.5, 0.03, 10, 48), aco, 0, y, 0, [Math.PI / 2, 0, 0]);
  peca(g, cil(0.4, 0.03, 48), aco, 0, 0.52);
  peca(g, new THREE.TorusGeometry(0.53, 0.014, 8, 40, Math.PI), aco, 0, 0.32);
};

const monitor: Montador = (g, cor) => {
  const preto = fosco(0x1b1e22, 0.4);
  peca(g, bloco(1.6, 0.95, 0.08, 0.03), preto, 0, 0.55);
  peca(g, new THREE.PlaneGeometry(1.5, 0.85), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: cor, emissiveIntensity: 0.75, roughness: 0.2 }), 0, 0.55, 0.043);
  peca(g, bloco(0.12, 0.45, 0.08), preto, 0, -0.05, -0.04);
  peca(g, bloco(0.62, 0.05, 0.38, 0.02), preto, 0, -0.27);
};

const motor: Montador = (g, cor) => {
  const corpo = new THREE.MeshStandardMaterial({ color: cor, metalness: 0.4, roughness: 0.4 }), aco = metal();
  const deitado: [number, number, number] = [0, 0, Math.PI / 2];
  peca(g, cil(0.4, 1), corpo, 0, 0, 0, deitado);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    peca(g, new THREE.BoxGeometry(0.9, 0.09, 0.025), corpo, 0, Math.sin(a) * 0.43, Math.cos(a) * 0.43, [-a + Math.PI / 2, 0, 0]);
  }
  for (const x of [-0.53, 0.53]) peca(g, cil(0.45, 0.1), fosco(0x2a2e33), x, 0, 0, deitado);
  peca(g, cil(0.08, 0.45), aco, 0.78, 0, 0, deitado);
  peca(g, bloco(0.4, 0.2, 0.32), fosco(0x2a2e33), 0, 0.52);
  for (const z of [-0.28, 0.28]) peca(g, bloco(0.75, 0.12, 0.14), fosco(0x2a2e33), 0, -0.48, z);
};

const cabo: Montador = (g, cor) => {
  const fio = fosco(cor, 0.4);
  for (let c = 0; c < 3; c++) for (let i = 0; i < 6; i++) {
    peca(g, new THREE.TorusGeometry(0.42 + c * 0.08, 0.045, 10, 48), fio, 0, (i - 2.5) * 0.085, 0, [Math.PI / 2, 0, 0]);
  }
  for (const a of [0, 1, 2]) {
    const r = a * (Math.PI * 2 / 3);
    peca(g, bloco(0.3, 0.6, 0.08), fosco(0x20242a), Math.cos(r) * 0.5, 0, Math.sin(r) * 0.5, [0, -r, 0]);
  }
};

const camiseta: Montador = (g, cor) => {
  const s = new THREE.Shape();
  const pts = [[-0.42, -0.75], [0.42, -0.75], [0.42, 0.25], [0.62, 0.05], [0.85, 0.3], [0.45, 0.72], [0.2, 0.78]];
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.quadraticCurveTo(0, 0.55, -0.2, 0.78);
  for (const [x, y] of [[-0.45, 0.72], [-0.85, 0.3], [-0.62, 0.05], [-0.42, 0.25]]) s.lineTo(x, y);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.05, bevelSegments: 4 });
  peca(g, geo, fosco(cor, 0.9), 0, 0, -0.05);
};

/** O número é a inclinação (rad) das peças baixas e largas: > 0 mostra o topo, < 0 mostra a frente. */
const MODELOS: [RegExp, Montador, number?][] = [
  [/\bchapas?\b/, chapa, 0.4],
  [/\b(perfil|perfis)\b/, perfil],
  [/\bfixador(es)?\b/, fixadores],
  [/\b(exaustor(es)?|cooler(s)?|ventilador(es)?|ventoinhas?)\b/, exaustor],
  [/\bswitch(es)?\b/, switchRede, -0.3],
  [/\bpatch panels?\b/, patchPanel, -0.3],
  [/\b(nobreaks?|no-breaks?|ups)\b/, nobreak, -0.2],
  [/\bracks?\b/, rackServidor],
  [/\bgabinetes? (de )?plasticos?\b/, gabinetePlastico],
  [/\bgabinetes?\b/, gabineteMetal],
  [/\b(parafusos?|porcas?|arruelas?|rebites?|buchas?|pregos?)\b/, parafuso],
  [/\b(cadeiras?|poltronas?|banquetas?|assentos?)\b/, cadeira],
  [/\b(mesas?|escrivaninhas?|bancadas?)\b/, mesa],
  [/\b(monitor(es)?|tv|televisor(es)?|televisao|notebooks?|computador(es)?|telas?)\b/, monitor],
  [/\b(motor(es)?|bombas?|compressor(es)?|geradore?s?|redutor(es)?)\b/, motor],
  [/\b(cabos?|fios?|mangueiras?|cordas?)\b/, cabo],
  [/\b(camisas?|camisetas?|uniformes?|blusas?|jaquetas?)\b/, camiseta],
  [/\b(tintas?|vernizes|verniz|latas?|baldes?|massa|solventes?|esmaltes?)\b/, lata],
  [/\b(garrafas?|oleos?|agua|sucos?|detergentes?|frascos?|shampoos?|alcool|desinfetantes?|bebidas?)\b/, garrafa],
];

/** Devolve o item centrado na origem, com a maior medida igual a `tamanho` (metros). */
export function criarItem(codigo: string, descricao: string, corHex: string, tamanho: number): THREE.Group {
  const texto = descricao.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  // vence a palavra que aparece primeiro: "Mesa com parafusos" é uma mesa
  let montar: Montador | undefined, inclinacao = 0, melhor = Infinity;
  for (const [re, m, pose] of MODELOS) {
    const pos = texto.search(re);
    if (pos >= 0 && pos < melhor) { melhor = pos; montar = m; inclinacao = pose ?? 0; }
  }

  const modelo = new THREE.Group();
  if (montar) {
    montar(modelo, new THREE.Color(corHex));
    fundir(modelo);
  } else {
    const lisa = fosco(corHex, 0.45);
    const frente = new THREE.MeshStandardMaterial({ map: TX.embalagem(codigo, descricao, corHex), roughness: 0.45 });
    // faces: +x, -x, +y, -y, +z, -z
    modelo.add(new THREE.Mesh(new THREE.BoxGeometry(0.8, 1, 0.5), [lisa, lisa, lisa, lisa, frente, frente]));
  }

  if (inclinacao) {
    modelo.rotation.x = inclinacao;
    tamanho *= 1.25;
  }
  const caixa = new THREE.Box3().setFromObject(modelo);
  const medida = caixa.getSize(new THREE.Vector3());
  const centro = caixa.getCenter(new THREE.Vector3());
  const escala = tamanho / Math.max(medida.x, medida.y, medida.z);
  modelo.scale.setScalar(escala);
  modelo.position.copy(centro).multiplyScalar(-escala);
  modelo.traverse(o => { o.castShadow = true; o.receiveShadow = true; });

  const item = new THREE.Group();
  item.add(modelo);
  return item;
}
