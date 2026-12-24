import * as THREE from 'three';
import * as TX from './galpao-texturas';
import { Montador, bloco, cil, fosco, metal, peca } from './galpao-pecas';

/**
 * Modelos dos produtos do catálogo: metalurgia (chapa, perfil, fixadores,
 * gabinetes) e infraestrutura de rede (switch, patch panel, nobreak, rack).
 * Medidas em proporção real; a escala final é dada por `criarItem`.
 */

const LARGURA_RACK = 4.4;   // corpo de 19" sem as abas
const U = 0.44;             // 1U na mesma escala

const pintura = (cor: number) => new THREE.MeshStandardMaterial({ color: cor, metalness: 0.45, roughness: 0.5 });
const led = (cor: number) => new THREE.MeshStandardMaterial({ color: cor, emissive: cor, emissiveIntensity: 1.6 });
const caixaReta = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

/** Abas de fixação do padrão 19" com os furos dos parafusos. */
function abasRack(g: THREE.Group, us: number, z: number, mat: THREE.Material) {
  const furo = fosco(0x050607);
  for (const s of [-1, 1]) {
    peca(g, caixaReta(0.22, us * U - 0.02, 0.05), mat, s * (LARGURA_RACK / 2 + 0.1), 0, z);
    for (const y of [-1, 1]) peca(g, cil(0.045, 0.06, 16), furo, s * (LARGURA_RACK / 2 + 0.12), y * (us * U / 2 - 0.12), z + 0.002, [Math.PI / 2, 0, 0]);
  }
}

/** Porta RJ45: moldura, cavidade escura e contatos dourados. */
function rj45(g: THREE.Group, x: number, y: number, z: number, mats: { moldura: THREE.Material; furo: THREE.Material; ouro: THREE.Material }) {
  peca(g, caixaReta(0.135, 0.13, 0.03), mats.moldura, x, y, z);
  peca(g, caixaReta(0.105, 0.085, 0.01), mats.furo, x, y, z + 0.013);
  peca(g, caixaReta(0.05, 0.03, 0.01), mats.furo, x, y - 0.05, z + 0.013);
  peca(g, caixaReta(0.075, 0.018, 0.004), mats.ouro, x, y + 0.028, z + 0.018);
}
const matsPorta = () => ({ moldura: pintura(0x8f979f), furo: fosco(0x08090a), ouro: metal(0xd9a93a) });

export const chapa: Montador = (g, cor) => {
  const aco = new THREE.MeshStandardMaterial({ color: 0x8b949c, metalness: 0.85, roughness: 0.38 });
  for (let i = 0; i < 6; i++) {
    peca(g, caixaReta(2.4, 0.028, 1.5), aco, Math.sin(i * 2.3) * 0.05, i * 0.05, Math.cos(i * 1.7) * 0.05, [0, Math.sin(i * 3.1) * 0.02, 0]);
  }
  // cintas de aço amarrando o lote e plaqueta com a bitola
  for (const x of [-0.75, 0.75]) {
    peca(g, caixaReta(0.07, 0.012, 1.64), fosco(cor), x, 0.275, 0);
    for (const z of [-0.82, 0.82]) peca(g, caixaReta(0.07, 0.31, 0.012), fosco(cor), x, 0.125, z);
  }
  const tex = TX.painel(512, 256, '#f5f2ea', ctx => {
    ctx.fillStyle = '#16181b';
    ctx.font = '800 74px Archivo, Arial, sans-serif';
    ctx.fillText('AÇO CARBONO', 24, 84, 464);
    ctx.font = '600 66px Archivo, Arial, sans-serif';
    ctx.fillText('1,5 mm', 24, 180, 464);
  });
  peca(g, new THREE.PlaneGeometry(0.8, 0.4), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }), 0, 0.267, 0.3, [-Math.PI / 2, 0, 0]);
};

export const perfil: Montador = (g) => {
  // seção 40x40 com um canal em T em cada face
  const canto: [number, number][] = [[0.5, 0.5], [0.5, 0.1], [0.39, 0.1], [0.39, 0.25], [0.33, 0.25], [0.17, 0.09], [0.17, 0]];
  const s = new THREE.Shape();
  const pontos: [number, number][] = [];
  for (let q = 0; q < 4; q++) {
    const c = Math.round(Math.cos(q * Math.PI / 2)), n = Math.round(Math.sin(q * Math.PI / 2));
    const espelho = canto.slice(1).map(([x, y]) => [y, x] as [number, number]).reverse();
    for (const [x, y] of [...canto.slice().reverse(), ...espelho.reverse()]) pontos.push([x * c - y * n, x * n + y * c]);
  }
  pontos.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  s.holes.push(new THREE.Path().absarc(0, 0, 0.085, 0, Math.PI * 2, true));
  const aluminio = new THREE.MeshStandardMaterial({ color: 0xd3d8dc, metalness: 0.85, roughness: 0.32 });
  const barra = (comp: number) => new THREE.ExtrudeGeometry(s, { depth: comp, bevelEnabled: false });
  // três barras empilhadas, com o corte à mostra
  peca(g, barra(4.2), aluminio, -0.54, 0, -2.1);
  peca(g, barra(4.2), aluminio, 0.54, 0, -2.0);
  peca(g, barra(4.2), aluminio, 0, 1.02, -1.85);
};

export const fixadores: Montador = (g) => {
  const inox = metal(0xc9d0d6), escuro = fosco(0x15181b);
  const parafuso = (x: number, y: number, z: number, rot: [number, number, number]) => {
    const p = new THREE.Group();
    peca(p, new THREE.SphereGeometry(0.2, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), inox, 0, 0.5).scale.y = 0.65;
    for (const r of [0, Math.PI / 2]) peca(p, caixaReta(0.14, 0.05, 0.04), escuro, 0, 0.607, 0, [0, r, 0]);
    peca(p, cil(0.085, 0.95, 20), inox, 0, 0.03);
    for (let i = 0; i < 15; i++) peca(p, new THREE.TorusGeometry(0.086, 0.014, 6, 18), inox, 0, -0.42 + i * 0.056, 0, [Math.PI / 2 + 0.07, 0, 0]);
    p.position.set(x, y, z);
    p.rotation.set(...rot);
    g.add(p);
  };
  // porca gaiola: porca quadrada presa numa gaiola de chapa com duas garras
  const furada = (l: number, r: number, h: number) => {
    const s = new THREE.Shape([[-l, -l], [l, -l], [l, l], [-l, l]].map(([x, y]) => new THREE.Vector2(x, y)));
    s.holes.push(new THREE.Path().absarc(0, 0, r, 0, Math.PI * 2, true));
    return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 });
  };
  const gaiola = (x: number, y: number, z: number, rot: [number, number, number]) => {
    const p = new THREE.Group();
    peca(p, furada(0.17, 0.09, 0.13), inox, 0, 0, 0.03);
    peca(p, furada(0.22, 0.125, 0.015), inox, 0, 0, 0.18);
    for (const s of [-1, 1]) {
      peca(p, caixaReta(0.02, 0.32, 0.2), inox, s * 0.22, 0, 0.09);
      peca(p, caixaReta(0.11, 0.26, 0.02), inox, s * 0.265, 0, -0.01, [0, s * 0.3, 0]);
    }
    p.position.set(x, y, z);
    p.rotation.set(...rot);
    g.add(p);
  };
  parafuso(-0.42, 0.62, 0.05, [0, 0, 0.12]);
  parafuso(0.02, 0.72, -0.12, [0.08, 0, -0.04]);
  parafuso(0.45, 0.6, 0.05, [0, 0, -0.16]);
  gaiola(-0.55, -0.28, 0.12, [-0.25, 0.25, 0.1]);
  gaiola(0.02, -0.22, 0.22, [-0.25, 0, -0.08]);
  gaiola(0.58, -0.3, 0.1, [-0.25, -0.25, 0.06]);
};

export const exaustor: Montador = (g) => {
  const preto = pintura(0x24282c), pas = fosco(0x111315, 0.35), aco = metal();
  // carcaça quadrada com o duto redondo e furos nos cantos
  const s = new THREE.Shape([[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]].map(([x, y]) => new THREE.Vector2(x, y)));
  s.holes.push(new THREE.Path().absarc(0, 0, 0.55, 0, Math.PI * 2, true));
  for (const x of [-0.52, 0.52]) for (const y of [-0.52, 0.52]) s.holes.push(new THREE.Path().absarc(x, y, 0.035, 0, Math.PI * 2, true));
  peca(g, new THREE.ExtrudeGeometry(s, { depth: 0.38, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 40 }), preto, 0, 0, -0.19);

  const rotor = new THREE.Group();
  peca(rotor, cil(0.2, 0.26), pas, 0, 0, 0, [Math.PI / 2, 0, 0]);
  const etiqueta = TX.painel(256, 256, '#e9ecee', ctx => {
    ctx.fillStyle = '#16181b';
    ctx.textAlign = 'center';
    ctx.font = '800 54px Archivo, Arial, sans-serif';
    ctx.fillText('120 mm', 128, 104);
    ctx.font = '600 36px Archivo, Arial, sans-serif';
    ctx.fillText('BIVOLT', 128, 160);
  });
  // a etiqueta fica parada; só as pás giram
  peca(g, new THREE.CircleGeometry(0.17, 32), new THREE.MeshStandardMaterial({ map: etiqueta, roughness: 0.5 }), 0, 0, 0.134);
  for (let i = 0; i < 7; i++) {
    const braco = new THREE.Group();
    braco.rotation.z = (i / 7) * Math.PI * 2;
    peca(braco, bloco(0.34, 0.24, 0.018, 0.008), pas, 0.35, 0, 0, [0.65, 0, 0]);
    rotor.add(braco);
  }
  rotor.userData['rpm'] = 9;
  g.add(rotor);

  // grade de proteção
  for (const r of [0.24, 0.32, 0.4, 0.48]) peca(g, new THREE.TorusGeometry(r, 0.008, 6, 56), aco, 0, 0, 0.225);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2;
    peca(g, cil(0.01, 0.5, 8), aco, Math.cos(a) * 0.48, Math.sin(a) * 0.48, 0.225, [0, 0, a + Math.PI / 2]);
  }
};

export const switchRede: Montador = (g, cor) => {
  const corpo = pintura(0x2b3138), z = 1.1;
  peca(g, caixaReta(LARGURA_RACK, U - 0.03, 2.2), corpo);
  abasRack(g, 1, z - 0.03, corpo);
  const frente = TX.painel(1760, 176, '#20252b', ctx => {
    ctx.fillStyle = `#${cor.getHexString()}`;
    ctx.fillRect(0, 0, 14, 176);
    ctx.fillStyle = '#eef1f4';
    ctx.font = '800 40px Archivo, Arial, sans-serif';
    ctx.fillText('GIGABIT L2+', 40, 58);
    ctx.font = '500 26px Archivo, Arial, sans-serif';
    ctx.fillText('24 portas', 40, 112);
  });
  peca(g, new THREE.PlaneGeometry(LARGURA_RACK, U - 0.03), new THREE.MeshStandardMaterial({ map: frente, roughness: 0.5 }), 0, 0, z + 0.002);
  const mats = matsPorta(), verde = led(0x35e06f), ambar = led(0xffa51f);
  // 24 portas em 2 fileiras, agrupadas de 6 em 6 colunas
  for (let c = 0; c < 12; c++) for (const l of [0, 1]) {
    const x = -1.2 + c * 0.17 + Math.floor(c / 6) * 0.1, y = l ? -0.085 : 0.085;
    rj45(g, x, y, z + 0.012, mats);
    peca(g, caixaReta(0.022, 0.014, 0.01), (c * 5 + l * 3) % 7 < 5 ? verde : ambar, x - 0.045, y + (l ? -0.077 : 0.077), z + 0.012);
  }
  // 4 portas SFP para fibra
  for (let i = 0; i < 4; i++) {
    peca(g, caixaReta(0.2, 0.15, 0.03), mats.moldura, 1.22 + i * 0.235, 0, z + 0.012);
    peca(g, caixaReta(0.165, 0.11, 0.01), mats.furo, 1.22 + i * 0.235, 0, z + 0.026);
  }
};

export const patchPanel: Montador = (g, cor) => {
  const preto = pintura(0x17191c), z = 0.05;
  peca(g, caixaReta(LARGURA_RACK, U - 0.02, 0.07), preto);
  abasRack(g, 1, 0, preto);
  // bandeja traseira de organização dos cabos
  peca(g, caixaReta(LARGURA_RACK - 0.3, 0.03, 0.7), preto, 0, -U / 2 + 0.03, -0.38);
  const frente = TX.painel(1760, 168, '#17191c', ctx => {
    ctx.fillStyle = '#f4f4f0';
    ctx.textAlign = 'center';
    ctx.font = '700 28px Archivo, Arial, sans-serif';
    for (let i = 0; i < 24; i++) {
      const x = 880 + (-1.98 + i * 0.165 + Math.floor(i / 6) * 0.055) * 400;
      ctx.fillText(String(i + 1), x, 30);
    }
    ctx.fillStyle = `#${cor.getHexString()}`;
    ctx.fillRect(0, 158, 1760, 10);
    ctx.fillStyle = '#c9ced3';
    ctx.font = '600 24px Archivo, Arial, sans-serif';
    ctx.fillText('CAT6', 1700, 136);
  });
  peca(g, new THREE.PlaneGeometry(LARGURA_RACK, U - 0.02), new THREE.MeshStandardMaterial({ map: frente, roughness: 0.55 }), 0, 0, z - 0.012);
  const mats = matsPorta(), keystone = fosco(0xe9ebee), traseira = fosco(0x2f6fd6);
  mats.moldura.dispose();
  for (let i = 0; i < 24; i++) {
    const x = -1.98 + i * 0.165 + Math.floor(i / 6) * 0.055;
    rj45(g, x, -0.015, z, { ...mats, moldura: keystone });
    peca(g, caixaReta(0.12, 0.16, 0.2), traseira, x, -0.01, -0.13);
  }
};

export const nobreak: Montador = (g, cor) => {
  const corpo = pintura(0x1c1f23), h = 2 * U - 0.03, z = 1.5;
  peca(g, caixaReta(LARGURA_RACK, h, 3), corpo);
  abasRack(g, 2, z - 0.03, corpo);
  peca(g, bloco(LARGURA_RACK, h, 0.14, 0.04), fosco(0x121417, 0.4), 0, 0, z + 0.05);
  const face = z + 0.122;
  // grelhas de ventilação dos dois lados do visor
  const fenda = fosco(0x2e343a);
  for (const lado of [-1, 1]) for (let i = 0; i < 7; i++) peca(g, caixaReta(1.15, 0.03, 0.02), fenda, lado * 1.45, -0.3 + i * 0.1, face);
  const visor = TX.painel(640, 360, '#0b2742', ctx => {
    ctx.fillStyle = '#9fe0ff';
    ctx.font = '800 84px Archivo, Arial, sans-serif';
    ctx.fillText('220 V', 36, 84);
    ctx.font = '600 46px Archivo, Arial, sans-serif';
    ctx.fillText('ONLINE  60 Hz', 36, 176);
    for (let i = 0; i < 10; i++) {
      ctx.globalAlpha = i < 8 ? 1 : 0.25;
      ctx.fillRect(36 + i * 56, 246, 42, 66);
    }
  });
  peca(g, bloco(1.12, 0.66, 0.03, 0.012), metal(0x59626b), 0, 0.03, face);
  peca(g, new THREE.PlaneGeometry(0.98, 0.52), new THREE.MeshBasicMaterial({ map: visor }), 0, 0.03, face + 0.02);
  // botão liga/desliga e led de estado
  peca(g, cil(0.075, 0.04), metal(), 0.7, 0.12, face, [Math.PI / 2, 0, 0]);
  peca(g, cil(0.03, 0.03, 16), led(0x35e06f), 0.7, -0.12, face, [Math.PI / 2, 0, 0]);
  peca(g, caixaReta(LARGURA_RACK - 0.1, 0.025, 0.02), fosco(cor), 0, -h / 2 + 0.05, face);
};

export const rackServidor: Montador = (g, cor) => {
  const preto = pintura(0x1a1d21), cinza = pintura(0x33393f), aco = metal();
  const L = 1.2, H = 4, P = 1.7;
  // base, teto, laterais e fundo
  for (const y of [-H / 2, H / 2]) peca(g, caixaReta(L, 0.1, P), preto, 0, y);
  for (const x of [-1, 1]) {
    peca(g, caixaReta(0.03, H, P - 0.04), preto, x * (L / 2 - 0.015), 0);
    peca(g, caixaReta(0.05, H - 0.1, 0.05), aco, x * 0.47, 0, P / 2 - 0.2);
  }
  peca(g, caixaReta(L, H, 0.03), cinza, 0, 0, -P / 2 + 0.02);
  // equipamentos montados, para dar vida atrás do vidro
  const frente = fosco(0x4a525b, 0.4), verde = led(0x35e06f), azul = led(0x3f9dff);
  for (let i = 0; i < 13; i++) {
    if (i === 5 || i === 9) continue;
    const y = -1.7 + i * 0.27;
    peca(g, caixaReta(0.88, 0.2, 1), frente, 0, y, 0.08);
    for (let k = 0; k < 4; k++) peca(g, caixaReta(0.03, 0.03, 0.01), (i + k) % 3 ? verde : azul, 0.2 + k * 0.06, y, 0.585);
    peca(g, caixaReta(0.45, 0.03, 0.01), preto, -0.15, y, 0.585);
  }
  // porta de vidro fumê com moldura e fecho
  const z = P / 2;
  for (const x of [-1, 1]) peca(g, caixaReta(0.09, H, 0.04), preto, x * (L / 2 - 0.045), 0, z);
  for (const y of [-1, 1]) peca(g, caixaReta(L, 0.14, 0.04), preto, 0, y * (H / 2 - 0.07), z);
  const vidro = new THREE.MeshPhysicalMaterial({ color: 0x5b6b7a, transparent: true, opacity: 0.22, roughness: 0.05, clearcoat: 1, depthWrite: false });
  peca(g, caixaReta(L - 0.18, H - 0.28, 0.015), vidro, 0, 0, z);
  peca(g, bloco(0.05, 0.32, 0.05, 0.015), aco, L / 2 - 0.05, 0, z + 0.035);
  peca(g, caixaReta(L - 0.2, 0.025, 0.01), fosco(cor), 0, H / 2 - 0.07, z + 0.022);
  // refrigeração dupla no teto
  for (const zz of [-0.4, 0.4]) {
    peca(g, new THREE.TorusGeometry(0.29, 0.03, 8, 36), aco, 0, H / 2 + 0.06, zz, [Math.PI / 2, 0, 0]);
    peca(g, new THREE.CircleGeometry(0.28, 32), fosco(0x07080a), 0, H / 2 + 0.053, zz, [-Math.PI / 2, 0, 0]);
    const helice = new THREE.Group();
    helice.position.set(0, H / 2 + 0.075, zz);
    helice.rotation.x = -Math.PI / 2;
    const rotor = new THREE.Group();
    rotor.userData['rpm'] = 7;
    for (let i = 0; i < 5; i++) {
      const pa = new THREE.Group();
      pa.rotation.z = (i / 5) * Math.PI * 2;
      peca(pa, caixaReta(0.2, 0.11, 0.012), cinza, 0.15, 0, 0, [0.25, 0, 0]);
      rotor.add(pa);
    }
    peca(rotor, cil(0.07, 0.04, 20), cinza, 0, 0, 0, [Math.PI / 2, 0, 0]);
    helice.add(rotor);
    g.add(helice);
  }
  // rodízios
  for (const x of [-0.45, 0.45]) for (const zz of [-0.65, 0.65]) {
    peca(g, cil(0.09, 0.07, 20), fosco(0x0c0d0f), x, -H / 2 - 0.14, zz, [0, 0, Math.PI / 2]);
    peca(g, caixaReta(0.05, 0.1, 0.1), aco, x, -H / 2 - 0.07, zz);
  }
};

/** Gabinete com porta, dobradiças, fecho e venezianas. */
export const gabineteMetal: Montador = (g, cor) => {
  const chapaPintada = pintura(0xb9bfc4), aco = metal(), escuro = fosco(0x1b1e22);
  peca(g, bloco(1.5, 2, 0.8, 0.025), chapaPintada);
  peca(g, bloco(1.4, 1.9, 0.06, 0.02), chapaPintada, 0, 0, 0.42);
  for (const y of [-0.65, 0.65]) peca(g, cil(0.035, 0.24, 16), aco, -0.71, y, 0.44);
  for (const base of [-0.72, 0.5]) for (let i = 0; i < 4; i++) peca(g, caixaReta(0.7, 0.025, 0.012), escuro, 0, base + i * 0.07, 0.452);
  peca(g, cil(0.075, 0.05, 28), aco, 0.55, 0, 0.465, [Math.PI / 2, 0, 0]);
  peca(g, caixaReta(0.02, 0.07, 0.01), escuro, 0.55, 0, 0.492);
  peca(g, caixaReta(0.42, 0.14, 0.01), fosco(cor), -0.3, 0.05, 0.452);
  // abas para fixar na parede
  for (const x of [-0.55, 0.55]) for (const y of [-1.05, 1.05]) peca(g, bloco(0.16, 0.2, 0.03, 0.01), aco, x, y, -0.38);
};

/** Caixa plástica ABS arredondada com tampa transparente e prensa-cabos. */
export const gabinetePlastico: Montador = (g, cor) => {
  const abs = fosco(0xe4e3dc, 0.5), escuro = fosco(0x2a2e33);
  peca(g, bloco(1.5, 1.9, 0.55, 0.12), abs, 0, 0, -0.1);
  peca(g, bloco(1.3, 1.7, 0.02, 0.01), pintura(0xc78f3c), 0, 0, 0.18);     // placa de montagem
  peca(g, caixaReta(1.1, 0.08, 0.05), metal(), 0, 0.3, 0.21);               // trilho DIN
  for (let i = 0; i < 4; i++) {
    peca(g, bloco(0.2, 0.42, 0.14, 0.015), fosco(0xf3f3ef), -0.36 + i * 0.24, 0.3, 0.28);
    peca(g, caixaReta(0.07, 0.1, 0.05), i === 0 ? fosco(cor) : escuro, -0.36 + i * 0.24, 0.32, 0.36);
  }
  for (let i = 0; i < 8; i++) peca(g, caixaReta(0.1, 0.14, 0.1), i % 2 ? fosco(0x2f8f55) : escuro, -0.42 + i * 0.12, -0.35, 0.24);
  const tampa = new THREE.MeshPhysicalMaterial({ color: 0xdfeaf2, transparent: true, opacity: 0.2, roughness: 0.05, clearcoat: 1, depthWrite: false });
  peca(g, bloco(1.46, 1.86, 0.3, 0.1), tampa, 0, 0, 0.32);
  for (const x of [-0.62, 0.62]) for (const y of [-0.82, 0.82]) peca(g, cil(0.055, 0.05, 20), escuro, x, y, 0.47, [Math.PI / 2, 0, 0]);
  for (const x of [-0.4, 0, 0.4]) {
    peca(g, cil(0.11, 0.1, 6), escuro, x, -0.98, -0.1);
    peca(g, cil(0.075, 0.14, 24, 0.09), escuro, x, -1.08, -0.1);
  }
};
