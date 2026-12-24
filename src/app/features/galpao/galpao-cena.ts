import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CaixaAberta } from './galpao-caixa';
import * as TX from './galpao-texturas';

/** Uma posição de prateleira (um produto em um armazém). */
export interface Baia {
  chave: string;
  codigo: string;
  descricao: string;
  armazem: string;
  quantidade: number;
  minimo: number;
  maximo: number;
  cor: string;
  abaixoMinimo: boolean;
}

export type Camera = 'geral' | 'estoque' | 'docas';

// ---------- Medidas reais (metros) ----------
// Palete PBR 1,00 x 1,20 m; porta-palete com longarina de 2,7 m (2 paletes
// por nível), profundidade 1,10 m e 3 níveis (chão + 2 longarinas).
const BAIAS_POR_FILA = 12;
const LARGURA_BAIA = 2.8;
const PROF = 1.1;
const NIVEIS = 3;
const ALTURA_NIVEL = 1.7;
const ALTURA_MONTANTE = NIVEIS * ALTURA_NIVEL + 0.3;
const X0 = 3;
const FILAS_Z = [3, 7.8, 12.6, 17.4];
const PALETE = { w: 1.0, h: 0.144, d: 1.2 };
const CARGA = { w: 0.96, h: 1.12, d: 1.16 };
const PISO = { w: 54, d: 32 };
/** Aproximação máxima da câmera (com uma caixa aberta ela chega mais perto). */
const DIST_MIN = 6;
export const MAX_BAIAS = BAIAS_POR_FILA * FILAS_Z.length;

const VISTAS: Record<Camera, { pos: [number, number, number]; alvo: [number, number, number] }> = {
  geral: { pos: [78, 50, 84], alvo: [29, 0, 15] },
  estoque: { pos: [30, 11, 30], alvo: [20, 2.5, 10] },
  docas: { pos: [38, 15, 54], alvo: [56, 1, 23] },
};

/** Junta muitas peças estáticas em uma malha por material (desenha muito mais rápido). */
class Lote {
  private pecas = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();

  add(geo: THREE.BufferGeometry, mat: THREE.Material, pos: THREE.Vector3Like, escala: THREE.Vector3Like = { x: 1, y: 1, z: 1 }, rot: [number, number, number] = [0, 0, 0]) {
    const g = geo.clone();
    this.q.setFromEuler(this.e.set(rot[0], rot[1], rot[2]));
    this.m.compose(new THREE.Vector3(pos.x, pos.y, pos.z), this.q, new THREE.Vector3(escala.x, escala.y, escala.z));
    g.applyMatrix4(this.m);
    const lista = this.pecas.get(mat) ?? [];
    lista.push(g);
    this.pecas.set(mat, lista);
  }

  /** Caixa pelo canto mínimo (x, y, z) e tamanho. */
  caixa(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
    this.add(geo, mat, { x: x + w / 2, y: y + h / 2, z: z + d / 2 }, { x: w, y: h, z: d });
  }

  montar(destino: THREE.Object3D, sombra = true) {
    for (const [mat, geos] of this.pecas) {
      const malha = new THREE.Mesh(mergeGeometries(geos), mat);
      malha.castShadow = sombra;
      malha.receiveShadow = true;
      destino.add(malha);
      geos.forEach(g => g.dispose());
    }
    this.pecas.clear();
  }
}

/**
 * Cena 3D do galpão: piso de concreto, porta-paletes, paletes PBR com carga
 * filmada, empilhadeira contrabalançada rodando um trajeto e caminhões na doca.
 * Roda fora do Angular (o componente cuida disso) e avisa cliques e hovers.
 */
export class GalpaoCena {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private relogio = new THREE.Clock();
  private raf = 0;
  private raycaster = new THREE.Raycaster();
  private mouse = new THREE.Vector2();
  private clicaveis: THREE.Object3D[] = [];
  private grupoBaias = new THREE.Group();
  private grupoEstantes = new THREE.Group();
  private alertas: THREE.Mesh[] = [];
  private selecao: THREE.LineSegments;
  private destinoCam?: { pos: THREE.Vector3; alvo: THREE.Vector3 };
  private observador: ResizeObserver;
  private hoverAtual = -1;
  private inicioToque = { x: 0, y: 0 };
  private ambiente?: THREE.Texture;

  // caixa aberta
  private baias: Baia[] = [];
  private paletes: { baia: number; x: number; y: number; z: number }[] = [];
  private caixas?: THREE.InstancedMesh;
  private filme?: THREE.InstancedMesh;
  private etiquetas?: THREE.InstancedMesh;
  private aberta?: { caixa: CaixaAberta; baia: number; restaurar: () => void };
  private proxima?: { baia: number; instancia: number };
  private camAntes?: { pos: THREE.Vector3; alvo: THREE.Vector3 };
  private luzCaixa = new THREE.PointLight(0xffe2b0, 0, 4, 1.6);
  private temSelecao = false;
  private menosMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // empilhadeira
  private empilhadeira = new THREE.Group();
  private garfos = new THREE.Group();
  private giroflex?: THREE.Mesh;
  private trajeto: THREE.CatmullRomCurve3;
  private posTrajeto = 0;

  // geometrias e materiais compartilhados
  private g = {
    caixa: new THREE.BoxGeometry(1, 1, 1),
    cilindro: new THREE.CylinderGeometry(1, 1, 1, 16),
    plano: new THREE.PlaneGeometry(1, 1),
    palete: this.geometriaPalete(),
  };
  private t = {
    concreto: TX.concreto(),
    madeira: TX.madeira(),
    papelao: TX.papelao(),
    montante: TX.montante(),
    deck: TX.tela_aramada(),
    zebrado: TX.zebrado(),
    chapa: TX.chapa_ondulada(),
  };
  private m = {
    montante: new THREE.MeshStandardMaterial({ map: this.t.montante, color: 0xffffff, metalness: 0.45, roughness: 0.45 }),
    diagonal: new THREE.MeshStandardMaterial({ color: 0x1f4fa3, metalness: 0.45, roughness: 0.5 }),
    longarina: new THREE.MeshStandardMaterial({ color: 0xe8661c, metalness: 0.35, roughness: 0.42 }),
    deck: new THREE.MeshStandardMaterial({ map: this.t.deck, alphaTest: 0.4, metalness: 0.7, roughness: 0.35, side: THREE.DoubleSide }),
    zebrado: new THREE.MeshStandardMaterial({ map: this.t.zebrado, roughness: 0.6 }),
    sapata: new THREE.MeshStandardMaterial({ color: 0x8a939c, metalness: 0.6, roughness: 0.4 }),
    madeira: new THREE.MeshStandardMaterial({ map: this.t.madeira, roughness: 0.85 }),
    papelao: new THREE.MeshStandardMaterial({ map: this.t.papelao, roughness: 0.9 }),
    filme: new THREE.MeshPhysicalMaterial({ color: 0xe6eef5, transparent: true, opacity: 0.22, roughness: 0.12, metalness: 0, clearcoat: 1, depthWrite: false }),
    etiqueta: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }),
    amarelo: new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: 0.42, metalness: 0.15 }),
    grafite: new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.55, metalness: 0.3 }),
    preto: new THREE.MeshStandardMaterial({ color: 0x141618, roughness: 0.9 }),
    aco: new THREE.MeshStandardMaterial({ color: 0x9aa3ab, metalness: 0.85, roughness: 0.3 }),
    acoEscuro: new THREE.MeshStandardMaterial({ color: 0x3b4148, metalness: 0.7, roughness: 0.4 }),
    faixa: new THREE.MeshStandardMaterial({ color: 0xf5b915, roughness: 0.5 }),
  };

  onSelecionar?: (indice: number) => void;
  /** Índice da baia cuja caixa abriu, ou -1 quando fechou. */
  onCaixa?: (indice: number) => void;
  onHover?: (indice: number, x: number, y: number) => void;

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setClearColor(0x000000, 0);
    host.appendChild(this.renderer.domElement);

    // Luz de ambiente "de estúdio" para reflexos realistas no metal e no filme
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.ambiente = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.ambiente;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(36, 1, 0.3, 500);
    this.camera.position.set(110, 80, 120);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.46;
    this.controls.minDistance = DIST_MIN;
    this.controls.maxDistance = 160;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.3;
    this.controls.target.set(29, 0, 15);
    this.controls.addEventListener('start', () => { this.controls.autoRotate = false; this.destinoCam = undefined; });

    this.selecao = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(LARGURA_BAIA + 0.2, ALTURA_MONTANTE + 0.2, PROF + 0.4)),
      new THREE.LineBasicMaterial({ color: 0xf5b915 })
    );
    this.selecao.visible = false;

    this.trajeto = new THREE.CatmullRomCurve3([
      new THREE.Vector3(46, 0, 25), new THREE.Vector3(40, 0, 21.4), new THREE.Vector3(24, 0, 21.4),
      new THREE.Vector3(8, 0, 21.2), new THREE.Vector3(5, 0, 18.5), new THREE.Vector3(8, 0, 15.6),
      new THREE.Vector3(24, 0, 15.6), new THREE.Vector3(38.5, 0, 15.6), new THREE.Vector3(42, 0, 19),
    ], true, 'catmullrom', 0.3);

    this.montarAmbiente();
    this.montarEmpilhadeira();
    this.scene.add(this.grupoEstantes, this.grupoBaias, this.selecao, this.luzCaixa);
    this.montarEstantes(BAIAS_POR_FILA * 2);
    this.irPara('geral');

    const el = this.renderer.domElement;
    el.addEventListener('pointermove', this.aoMover);
    el.addEventListener('click', this.aoClicar);
    el.addEventListener('pointerleave', this.aoSair);
    el.addEventListener('pointerdown', this.aoPressionar);

    this.observador = new ResizeObserver(() => this.redimensionar());
    this.observador.observe(host);
    this.redimensionar();
    this.animar();
  }

  // ======================================================================
  // API pública
  // ======================================================================

  /** Redesenha as prateleiras com os dados do estoque. */
  definirBaias(baias: Baia[]) {
    this.encerrarCaixa();
    this.proxima = undefined;
    this.limpar(this.grupoBaias);
    this.caixas = this.filme = this.etiquetas = undefined;
    this.baias = baias;
    this.clicaveis = [];
    this.alertas = [];
    const visiveis = baias.slice(0, MAX_BAIAS);
    this.montarEstantes(visiveis.length);

    // posições ocupadas: cada baia tem 3 níveis x 2 paletes
    const ocupadas: { baia: number; x: number; y: number; z: number; cor: THREE.Color }[] = [];
    visiveis.forEach((b, i) => {
      const { x, z } = this.centroBaia(i);
      const capacidade = b.maximo > 0 ? b.maximo : Math.max(b.minimo * 2, b.quantidade, 1);
      const fracao = Math.max(0, Math.min(1, b.quantidade / capacidade));
      let n = Math.round(fracao * NIVEIS * 2);
      if (b.quantidade > 0 && n === 0) n = 1;
      for (let s = 0; s < n; s++) {
        const nivel = Math.floor(s / 2), lado = s % 2;
        ocupadas.push({ baia: i, x: x + (lado ? 0.66 : -0.66), y: nivel * ALTURA_NIVEL + (nivel ? 0.02 : 0), z, cor: new THREE.Color(b.cor) });
      }

      // área clicável invisível cobrindo a baia inteira (inclusive vazia)
      const alvo = new THREE.Mesh(this.g.caixa, new THREE.MeshBasicMaterial({ visible: false }));
      alvo.scale.set(LARGURA_BAIA, ALTURA_MONTANTE, PROF + 0.2);
      alvo.position.set(x, ALTURA_MONTANTE / 2, z);
      alvo.userData['indice'] = i;
      this.grupoBaias.add(alvo);
      this.clicaveis.push(alvo);

      if (b.abaixoMinimo) {
        const sinal = new THREE.Mesh(
          new THREE.CylinderGeometry(0.13, 0.16, 0.26, 20),
          new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0xff1a1a, emissiveIntensity: 2 })
        );
        sinal.position.set(x - LARGURA_BAIA / 2, ALTURA_MONTANTE + 0.13, z + PROF / 2);
        this.grupoBaias.add(sinal);
        this.alertas.push(sinal);
      }
    });

    this.montarPaletes(ocupadas);
  }

  selecionar(indice: number | null) {
    this.temSelecao = indice !== null && indice >= 0;
    if (indice === null || indice < 0) return;
    const { x, z } = this.centroBaia(indice);
    this.selecao.position.set(x, ALTURA_MONTANTE / 2, z);
  }

  /** Abre uma caixa da baia (a mais fácil de ver, se não vier uma específica). */
  abrirCaixa(baia: number, instancia = -1) {
    if (instancia < 0) {
      // palete mais alto da baia, caixa de cima
      const palete = this.paletes.map(p => p.baia).lastIndexOf(baia);
      if (palete < 0) return;
      instancia = palete * 8 + 2;
    }
    if (this.aberta) {
      this.proxima = { baia, instancia };
      this.aberta.caixa.fechar(this.menosMovimento);
      return;
    }
    const caixas = this.caixas, filme = this.filme, etiquetas = this.etiquetas, dados = this.baias[baia];
    if (!caixas || !filme || !etiquetas || !dados) return;

    // sai sempre pelo lado da câmera, então troca a caixa de trás pela da frente
    const palete = Math.floor(instancia / 8), pos = this.paletes[palete];
    const frente = this.camera.position.z >= pos.z ? 1 : -1;
    instancia = palete * 8 + ((instancia % 8) & ~1) + (frente > 0 ? 1 : 0);

    // esconde a caixa original (e o filme do palete) enquanto a animada está fora
    const guardadas = ([[caixas, instancia], [filme, palete], [etiquetas, palete]] as const).map(([malha, i]) => {
      const m = new THREE.Matrix4();
      malha.getMatrixAt(i, m);
      malha.setMatrixAt(i, m.clone().setPosition(0, -200, 0));
      malha.instanceMatrix.needsUpdate = true;
      return { malha, i, m };
    });
    const restaurar = () => guardadas.forEach(({ malha, i, m }) => {
      malha.setMatrixAt(i, m);
      malha.instanceMatrix.needsUpdate = true;
    });

    const origem = new THREE.Vector3().setFromMatrixPosition(guardadas[0].m);
    const destino = new THREE.Vector3(pos.x, Math.max(origem.y, 1.1), pos.z + frente * 1.5);
    const alvo = destino.clone().add(new THREE.Vector3(0, 0.3, 0));
    const camera = alvo.clone().add(new THREE.Vector3(0.75, 0.95, frente * 2.3));
    const longe = this.camera.position.distanceTo(camera) > 12;
    const caixa = new CaixaAberta(
      dados, { w: CARGA.w / 2 - 0.012, h: CARGA.h / 2 - 0.01, d: CARGA.d / 2 - 0.012 },
      origem, destino, frente, this.m.papelao, this.luzCaixa, longe ? 0.7 : 0.15, this.menosMovimento
    );
    this.scene.add(caixa.grupo);
    this.aberta = { caixa, baia, restaurar };

    this.camAntes ??= this.destinoCam ?? { pos: this.camera.position.clone(), alvo: this.controls.target.clone() };
    this.controls.autoRotate = false;
    this.controls.minDistance = 1.2;
    this.destinoCam = { pos: camera, alvo };
    this.onCaixa?.(baia);
  }

  /** Guarda o item e devolve a caixa ao palete; `voltar` leva a câmera de volta. */
  fecharCaixa(voltar = true) {
    this.proxima = undefined;
    if (!this.aberta) return;
    if (!this.aberta.caixa.fechando) this.aberta.caixa.fechar(this.menosMovimento);
    if (voltar && this.camAntes) this.destinoCam = this.camAntes;
    this.camAntes = undefined;
    this.onCaixa?.(-1);
  }

  /** Tira a caixa animada da cena e põe a original de volta no palete. */
  private encerrarCaixa() {
    if (!this.aberta) return;
    const { caixa, restaurar } = this.aberta;
    this.aberta = undefined;
    restaurar();
    caixa.descartar();
    this.limpar(caixa.grupo);
  }

  focarBaia(indice: number) {
    this.fecharCaixa(false);
    const { x, z } = this.centroBaia(indice);
    this.destinoCam = { pos: new THREE.Vector3(x + 5, 5.5, z + 9), alvo: new THREE.Vector3(x, 2.2, z) };
    this.controls.autoRotate = false;
  }

  irPara(vista: Camera) {
    this.fecharCaixa(false);
    const v = VISTAS[vista];
    this.destinoCam = { pos: new THREE.Vector3(...v.pos), alvo: new THREE.Vector3(...v.alvo) };
  }

  set girar(valor: boolean) { this.controls.autoRotate = valor; }
  get girar(): boolean { return this.controls.autoRotate; }

  destruir() {
    cancelAnimationFrame(this.raf);
    this.observador.disconnect();
    this.encerrarCaixa();
    const el = this.renderer.domElement;
    el.removeEventListener('pointermove', this.aoMover);
    el.removeEventListener('click', this.aoClicar);
    el.removeEventListener('pointerleave', this.aoSair);
    el.removeEventListener('pointerdown', this.aoPressionar);
    this.controls.dispose();
    this.limpar(this.scene);
    Object.values(this.g).forEach(g => g.dispose());
    Object.values(this.m).forEach(m => m.dispose());
    Object.values(this.t).forEach(t => t.dispose());
    this.ambiente?.dispose();
    this.renderer.dispose();
    el.remove();
  }

  // ======================================================================
  // Peças
  // ======================================================================

  /** Palete PBR: 7 tábuas em cima, 3 travessas, 9 tocos e 3 tábuas de base. */
  private geometriaPalete(): THREE.BufferGeometry {
    const base = new THREE.BoxGeometry(1, 1, 1);
    const pecas: THREE.BufferGeometry[] = [];
    const add = (x: number, y: number, z: number, w: number, h: number, d: number) => {
      const g = base.clone();
      g.scale(w, h, d);
      g.translate(x, y, z);
      pecas.push(g);
    };
    const { w, d } = PALETE;
    // base: 3 tábuas no sentido da profundidade
    for (const x of [-w / 2 + 0.05, 0, w / 2 - 0.05]) add(x, 0.011, 0, 0.1, 0.022, d);
    // 9 tocos
    for (const x of [-w / 2 + 0.05, 0, w / 2 - 0.05]) for (const z of [-d / 2 + 0.05, 0, d / 2 - 0.05]) add(x, 0.022 + 0.039, z, 0.1, 0.078, 0.1);
    // 3 travessas
    for (const z of [-d / 2 + 0.05, 0, d / 2 - 0.05]) add(0, 0.1 + 0.011, z, w, 0.022, 0.1);
    // 7 tábuas de cima
    for (let i = 0; i < 7; i++) add(0, 0.122 + 0.011, -d / 2 + 0.05 + i * ((d - 0.1) / 6), w, 0.022, 0.1);
    const g = mergeGeometries(pecas);
    pecas.forEach(p => p.dispose());
    base.dispose();
    return g;
  }

  /** Paletes, caixas, filme e etiquetas usando instâncias (milhares de peças leves). */
  private montarPaletes(posicoes: { baia: number; x: number; y: number; z: number; cor: THREE.Color }[]) {
    this.paletes = posicoes;
    const n = posicoes.length;
    if (!n) return;
    const paletes = new THREE.InstancedMesh(this.g.palete, this.m.madeira, n);
    const caixas = new THREE.InstancedMesh(this.g.caixa, this.m.papelao, n * 8);
    const filme = new THREE.InstancedMesh(this.g.caixa, this.m.filme, n);
    const etiquetas = new THREE.InstancedMesh(this.g.plano, this.m.etiqueta, n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const caixa = { w: CARGA.w / 2, h: CARGA.h / 2, d: CARGA.d / 2 };

    posicoes.forEach((pos, i) => {
      m.compose(p.set(pos.x, pos.y, pos.z), q.identity(), s.set(1, 1, 1));
      paletes.setMatrixAt(i, m);
      const topo = pos.y + PALETE.h;
      let k = 0;
      for (let cx = 0; cx < 2; cx++) for (let cy = 0; cy < 2; cy++) for (let cz = 0; cz < 2; cz++) {
        // pequenas variações para não parecer tudo "copiado e colado"
        const jx = (Math.sin(i * 7.1 + k) * 0.012), jz = (Math.cos(i * 3.3 + k) * 0.012);
        m.compose(
          p.set(pos.x - CARGA.w / 4 + cx * caixa.w + jx, topo + caixa.h / 2 + cy * caixa.h, pos.z - CARGA.d / 4 + cz * caixa.d + jz),
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(i + k) * 0.02),
          s.set(caixa.w - 0.012, caixa.h - 0.01, caixa.d - 0.012)
        );
        caixas.setMatrixAt(i * 8 + k, m);
        k++;
      }
      m.compose(p.set(pos.x, topo + CARGA.h / 2 + 0.005, pos.z), q.identity(), s.set(CARGA.w + 0.03, CARGA.h + 0.02, CARGA.d + 0.03));
      filme.setMatrixAt(i, m);
      m.compose(p.set(pos.x, topo + CARGA.h * 0.72, pos.z + CARGA.d / 2 + 0.02), q.identity(), s.set(0.42, 0.26, 1));
      etiquetas.setMatrixAt(i, m);
      etiquetas.setColorAt(i, pos.cor);
    });

    for (const im of [paletes, caixas]) { im.castShadow = true; im.receiveShadow = true; }
    etiquetas.instanceColor!.needsUpdate = true;
    Object.assign(this, { caixas, filme, etiquetas });
    this.grupoBaias.add(paletes, caixas, filme, etiquetas);
  }

  /** Porta-paletes: montantes perfurados, contraventamento, longarinas, decks e protetores. */
  private montarEstantes(total: number) {
    this.limpar(this.grupoEstantes);
    const lote = new Lote();
    const { caixa, cilindro, plano } = this.g;
    const filas = Math.min(FILAS_Z.length, Math.max(2, Math.ceil(total / BAIAS_POR_FILA)));

    for (let f = 0; f < filas; f++) {
      const z = FILAS_Z[f];
      const restante = total - f * BAIAS_POR_FILA;
      const colunas = Math.min(BAIAS_POR_FILA, Math.max(4, restante));

      for (let c = 0; c <= colunas; c++) {
        const x = X0 + c * LARGURA_BAIA;
        // dois montantes (frente e fundo) com sapata
        for (const zz of [z, z + PROF]) {
          lote.add(caixa, this.m.montante, { x, y: ALTURA_MONTANTE / 2, z: zz }, { x: 0.09, y: ALTURA_MONTANTE, z: 0.075 });
          lote.caixa(caixa, this.m.sapata, x - 0.08, 0, zz - 0.07, 0.16, 0.012, 0.14);
        }
        // contraventamento em zigue-zague entre frente e fundo
        const passos = 6;
        for (let k = 0; k < passos; k++) {
          const y0 = 0.15 + k * ((ALTURA_MONTANTE - 0.3) / passos), y1 = y0 + (ALTURA_MONTANTE - 0.3) / passos;
          const comp = Math.hypot(PROF, y1 - y0);
          const ang = Math.atan2(PROF, y1 - y0) * (k % 2 ? 1 : -1);
          lote.add(cilindro, this.m.diagonal, { x, y: (y0 + y1) / 2, z: z + PROF / 2 }, { x: 0.018, y: comp, z: 0.018 }, [ang, 0, 0]);
          lote.add(cilindro, this.m.diagonal, { x, y: y0, z: z + PROF / 2 }, { x: 0.018, y: PROF, z: 0.018 }, [Math.PI / 2, 0, 0]);
        }
        // protetor de coluna zebrado no montante da frente (lado do corredor)
        lote.caixa(caixa, this.m.zebrado, x - 0.09, 0, z + PROF + 0.04, 0.18, 0.45, 0.06);
      }

      // longarinas e decks aramados nos níveis 1 e 2
      const comp = colunas * LARGURA_BAIA;
      for (let n = 1; n < NIVEIS; n++) {
        const y = n * ALTURA_NIVEL - 0.12;
        for (let c = 0; c < colunas; c++) {
          const x = X0 + c * LARGURA_BAIA + 0.045;
          const larg = LARGURA_BAIA - 0.09;
          lote.caixa(caixa, this.m.longarina, x, y, z - 0.02, larg, 0.12, 0.05);
          lote.caixa(caixa, this.m.longarina, x, y, z + PROF - 0.03, larg, 0.12, 0.05);
          lote.add(plano, this.m.deck, { x: x + larg / 2, y: y + 0.125, z: z + PROF / 2 }, { x: larg, y: PROF, z: 1 }, [-Math.PI / 2, 0, 0]);
        }
      }
      // longarina de topo (amarração)
      lote.caixa(caixa, this.m.longarina, X0, ALTURA_MONTANTE - 0.1, z - 0.02, comp, 0.08, 0.04);
      lote.caixa(caixa, this.m.longarina, X0, ALTURA_MONTANTE - 0.1, z + PROF - 0.02, comp, 0.08, 0.04);
      // protetor de fim de rua
      lote.caixa(caixa, this.m.zebrado, X0 - 0.45, 0, z - 0.1, 0.12, 0.4, PROF + 0.2);
    }
    this.m.montante.map!.repeat.set(1, 40);
    lote.montar(this.grupoEstantes);
  }

  // ======================================================================
  // Ambiente
  // ======================================================================

  private montarAmbiente() {
    const s = this.scene;
    const { caixa } = this.g;

    // Luz: sol entrando pelas telhas translúcidas + luz de preenchimento
    s.add(new THREE.HemisphereLight(0xdfe8f2, 0x2a2f36, 0.55));
    const sol = new THREE.DirectionalLight(0xfff4e2, 2.4);
    sol.position.set(48, 70, 40);
    sol.castShadow = true;
    sol.shadow.mapSize.set(4096, 4096);
    sol.shadow.bias = -0.0004;
    sol.shadow.normalBias = 0.03;
    sol.shadow.radius = 4;
    Object.assign(sol.shadow.camera, { left: -48, right: 48, top: 40, bottom: -40, near: 1, far: 200 });
    sol.target.position.set(28, 0, 15);
    s.add(sol, sol.target);

    // Piso de concreto
    this.t.concreto.repeat.set(PISO.w / 4, PISO.d / 4);
    const matPiso = new THREE.MeshStandardMaterial({ map: this.t.concreto, roughness: 0.62, metalness: 0.05 });
    const piso = new THREE.Mesh(new THREE.BoxGeometry(PISO.w, 0.3, PISO.d), matPiso);
    piso.position.set(PISO.w / 2, -0.15, PISO.d / 2);
    piso.receiveShadow = true;
    s.add(piso);

    // Pátio externo de asfalto
    const asfalto = new THREE.Mesh(new THREE.BoxGeometry(30, 0.2, 46), new THREE.MeshStandardMaterial({ color: 0x24282d, roughness: 0.95 }));
    asfalto.position.set(PISO.w + 15, -0.25, PISO.d / 2);
    asfalto.receiveShadow = true;
    s.add(asfalto);

    const lote = new Lote();

    // Paredes de telha metálica com mureta de concreto
    this.t.chapa.repeat.set(PISO.w / 2, 1);
    const matChapa = new THREE.MeshStandardMaterial({ map: this.t.chapa, metalness: 0.5, roughness: 0.5 });
    const matMureta = new THREE.MeshStandardMaterial({ color: 0x9a9fa5, roughness: 0.9 });
    const matJanela = new THREE.MeshStandardMaterial({ color: 0xcfe3f5, emissive: 0x8fb3d9, emissiveIntensity: 0.35, roughness: 0.2, transparent: true, opacity: 0.85 });
    lote.caixa(caixa, matMureta, 0, 0, -0.35, PISO.w, 1.2, 0.35);
    lote.caixa(caixa, matChapa, 0, 1.2, -0.25, PISO.w, 7.3, 0.2);
    lote.caixa(caixa, matMureta, -0.35, 0, 0, 0.35, 1.2, PISO.d);
    lote.caixa(caixa, matChapa, -0.25, 1.2, 0, 0.2, 7.3, PISO.d);
    // faixa de telhas translúcidas
    lote.caixa(caixa, matJanela, 0, 6.6, -0.14, PISO.w, 0.9, 0.05);
    lote.caixa(caixa, matJanela, -0.14, 6.6, 0, 0.05, 0.9, PISO.d);
    // pilares de estrutura metálica
    for (let x = 0; x <= PISO.w; x += 9) lote.caixa(caixa, this.m.acoEscuro, x - 0.15, 0, -0.45, 0.3, 8.6, 0.3);
    for (let z = 9; z <= PISO.d; z += 9) lote.caixa(caixa, this.m.acoEscuro, -0.45, 0, z - 0.15, 0.3, 8.6, 0.3);

    // Faixas de segurança no piso
    const faixa = (x: number, z: number, w: number, d: number) => lote.caixa(caixa, this.m.faixa, x, 0.002, z, w, 0.006, d);
    const retangulo = (x: number, z: number, w: number, d: number) => {
      faixa(x, z, w, 0.12); faixa(x, z + d - 0.12, w, 0.12); faixa(x, z, 0.12, d); faixa(x + w - 0.12, z, 0.12, d);
    };
    faixa(1.5, 23.4, 40, 0.12);         // corredor principal
    faixa(1.5, 19.6, 37, 0.12);
    retangulo(2, 24.5, 21, 6.5);         // montagem
    retangulo(42, 18.5, 11, 12.5);       // expedição
    for (let x = 4; x < 40; x += 1.2) faixa(x, 23.55, 0.5, 0.12); // faixa de pedestre tracejada

    // Bancadas de montagem com monitor e luminária
    const matTampo = new THREE.MeshStandardMaterial({ color: 0x6c757d, roughness: 0.5, metalness: 0.2 });
    const matTela = new THREE.MeshStandardMaterial({ color: 0x0e1622, emissive: 0x3a7bd5, emissiveIntensity: 0.6, roughness: 0.2 });
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
      const x = 3.5 + c * 4.8, z = 25.5 + r * 3;
      lote.caixa(caixa, matTampo, x, 0.88, z, 2.4, 0.06, 1.0);
      for (const [lx, lz] of [[0.05, 0.05], [2.3, 0.05], [0.05, 0.9], [2.3, 0.9]]) lote.caixa(caixa, this.m.acoEscuro, x + lx, 0, z + lz, 0.05, 0.88, 0.05);
      lote.caixa(caixa, this.m.acoEscuro, x + 0.1, 0.3, z + 0.1, 0.6, 0.5, 0.8);  // gaveteiro
      lote.caixa(caixa, matTela, x + 1.4, 1.05, z + 0.15, 0.6, 0.38, 0.04);
      lote.caixa(caixa, this.m.acoEscuro, x + 1.68, 0.94, z + 0.17, 0.04, 0.12, 0.04);
      lote.caixa(caixa, this.m.papelao, x + 0.3, 0.94, z + 0.3, 0.5, 0.35, 0.45);
    }

    // Paletes aguardando na expedição
    const paleteSolto = (x: number, z: number, camadas: number) => {
      lote.add(this.g.palete, this.m.madeira, { x, y: 0, z }, { x: 1, y: 1, z: 1 }, [0, Math.PI / 2, 0]);
      for (let k = 0; k < camadas; k++) lote.caixa(caixa, this.m.papelao, x - 0.58, PALETE.h + k * 0.56, z - 0.48, 1.16, 0.55, 0.96);
    };
    paleteSolto(44.5, 21, 2); paleteSolto(44.5, 23, 1); paleteSolto(46.5, 21, 2); paleteSolto(44.8, 27.5, 1);

    // Doca: niveladoras e para-choques de borracha
    for (const z of [20.6, 26.4]) {
      lote.caixa(caixa, this.m.acoEscuro, PISO.w - 2.2, 0, z, 2.2, 0.03, 2.4);
      lote.caixa(caixa, this.m.preto, PISO.w - 0.1, 0.4, z - 0.25, 0.2, 0.5, 0.25);
      lote.caixa(caixa, this.m.preto, PISO.w - 0.1, 0.4, z + 2.4, 0.2, 0.5, 0.25);
    }
    lote.montar(s);

    // Caminhões encostados na doca
    this.caminhao(20.6, 0x2f6fd6);
    this.caminhao(26.4, 0xc7352a);

  }

  private caminhao(z: number, cor: number) {
    const s = this.scene;
    const grupo = new THREE.Group();
    const x0 = PISO.w + 0.3;
    const lote = new Lote();
    const { caixa, cilindro } = this.g;
    const matCabine = new THREE.MeshStandardMaterial({ color: cor, metalness: 0.4, roughness: 0.3 });
    const matVidro = new THREE.MeshStandardMaterial({ color: 0x101820, metalness: 0.9, roughness: 0.08 });

    // chassi
    lote.caixa(caixa, this.m.acoEscuro, x0 + 0.3, 0.55, z + 0.35, 12.2, 0.25, 1.7);
    // rodas (pneu + aro)
    for (const x of [x0 + 1.4, x0 + 2.6, x0 + 9.2, x0 + 11.3]) for (const zz of [z + 0.15, z + 2.25]) {
      lote.add(cilindro, this.m.preto, { x, y: 0.5, z: zz }, { x: 0.5, y: 0.32, z: 0.5 }, [Math.PI / 2, 0, 0]);
      lote.add(cilindro, this.m.aco, { x, y: 0.5, z: zz + (zz > z + 1 ? 0.17 : -0.17) }, { x: 0.28, y: 0.02, z: 0.28 }, [Math.PI / 2, 0, 0]);
    }
    lote.montar(grupo);

    // baú arredondado e cabine
    const bau = new THREE.Mesh(new RoundedBoxGeometry(9.6, 3.0, 2.5, 3, 0.08), new THREE.MeshStandardMaterial({ color: 0xeef1f4, roughness: 0.35, metalness: 0.2 }));
    bau.position.set(x0 + 4.9, 2.3, z + 1.2);
    const cabine = new THREE.Mesh(new RoundedBoxGeometry(2.3, 2.5, 2.4, 4, 0.25), matCabine);
    cabine.position.set(x0 + 11.1, 1.95, z + 1.2);
    const parabrisa = new THREE.Mesh(new RoundedBoxGeometry(0.1, 1.0, 2.1, 2, 0.04), matVidro);
    parabrisa.position.set(x0 + 12.26, 2.55, z + 1.2);
    const janela = new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.8, 2.42, 2, 0.04), matVidro);
    janela.position.set(x0 + 11.3, 2.6, z + 1.2);
    for (const m of [bau, cabine, parabrisa, janela]) { m.castShadow = true; m.receiveShadow = true; grupo.add(m); }

    // nome da empresa na lateral do baú
    const tex = TX.lateral_bau('VÉRTICE');
    const placa = new THREE.Mesh(new THREE.PlaneGeometry(8, 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 }));
    placa.position.set(x0 + 4.9, 2.4, z + 2.46);
    grupo.add(placa);
    s.add(grupo);
  }

  /** Empilhadeira contrabalançada a combustão (amarela), com garfos que sobem. */
  private montarEmpilhadeira() {
    const e = this.empilhadeira;
    const { caixa, cilindro } = this.g;
    const corpo = new Lote();

    // chassi e capô arredondados
    const chassi = new THREE.Mesh(new RoundedBoxGeometry(1.75, 0.62, 1.12, 4, 0.12), this.m.amarelo);
    chassi.position.set(-0.05, 0.62, 0);
    const capo = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.25, 1.02, 4, 0.1), this.m.amarelo);
    capo.position.set(-0.45, 1.02, 0);
    const contrapeso = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.95, 1.16, 5, 0.16), this.m.grafite);
    contrapeso.position.set(-1.02, 0.72, 0);
    for (const m of [chassi, capo, contrapeso]) { m.castShadow = true; m.receiveShadow = true; e.add(m); }

    // banco, volante e painel
    corpo.caixa(caixa, this.m.preto, -0.55, 1.14, -0.24, 0.48, 0.12, 0.48);
    corpo.add(caixa, this.m.preto, { x: -0.76, y: 1.45, z: 0 }, { x: 0.08, y: 0.5, z: 0.46 }, [0, 0, 0.12]);
    corpo.add(cilindro, this.m.preto, { x: 0.22, y: 1.25, z: 0 }, { x: 0.03, y: 0.55, z: 0.03 }, [0, 0, 0.45]);
    const volante = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 24), this.m.preto);
    volante.position.set(0.1, 1.5, 0);
    volante.rotation.set(0, Math.PI / 2, 0.45);
    e.add(volante);

    // protetor do operador (santo antônio): 4 colunas + teto em grade
    for (const x of [-0.72, 0.42]) for (const z of [-0.5, 0.5]) {
      corpo.add(cilindro, this.m.grafite, { x, y: 1.6, z }, { x: 0.035, y: 1.3, z: 0.035 }, [0, 0, x > 0 ? -0.1 : 0]);
    }
    corpo.caixa(caixa, this.m.grafite, -0.78, 2.22, -0.55, 1.33, 0.05, 0.08);
    corpo.caixa(caixa, this.m.grafite, -0.78, 2.22, 0.47, 1.33, 0.05, 0.08);
    for (let k = 0; k < 6; k++) corpo.caixa(caixa, this.m.grafite, -0.78 + k * 0.25, 2.22, -0.5, 0.04, 0.04, 1.0);

    // torre (mastro) com dois perfis e travessas
    for (const z of [-0.36, 0.36]) corpo.caixa(caixa, this.m.acoEscuro, 0.82, 0.25, z - 0.05, 0.1, 2.35, 0.1);
    for (const y of [0.4, 1.5, 2.5]) corpo.caixa(caixa, this.m.acoEscuro, 0.84, y, -0.36, 0.06, 0.08, 0.72);
    corpo.add(cilindro, this.m.aco, { x: 0.78, y: 1.2, z: 0 }, { x: 0.05, y: 1.8, z: 0.05 }); // pistão

    // rodas: tração (frente, maiores) e direção (trás)
    for (const [x, r] of [[0.48, 0.33], [-0.88, 0.26]] as const) for (const z of [-0.5, 0.5]) {
      corpo.add(cilindro, this.m.preto, { x, y: r, z }, { x: r, y: 0.24, z: r }, [Math.PI / 2, 0, 0]);
      corpo.add(cilindro, this.m.aco, { x, y: r, z: z + (z > 0 ? 0.125 : -0.125) }, { x: r * 0.55, y: 0.01, z: r * 0.55 }, [Math.PI / 2, 0, 0]);
    }
    corpo.montar(e);

    // carro porta-garfos + garfos + palete carregado (sobe e desce)
    const g = this.garfos;
    const lg = new Lote();
    lg.caixa(caixa, this.m.preto, 0.9, 0.12, -0.45, 0.06, 0.55, 0.9);
    for (const z of [-0.3, 0.3]) {
      lg.caixa(caixa, this.m.preto, 0.94, 0.06, z - 0.06, 0.05, 0.5, 0.12);   // haste vertical
      lg.caixa(caixa, this.m.preto, 0.94, 0.06, z - 0.06, 1.15, 0.045, 0.12); // lâmina
    }
    lg.add(this.g.palete, this.m.madeira, { x: 1.55, y: 0.11, z: 0 }, { x: 1, y: 1, z: 1 }, [0, Math.PI / 2, 0]);
    lg.caixa(caixa, this.m.papelao, 0.98, 0.26, -0.48, 1.14, 0.5, 0.96);
    lg.caixa(caixa, this.m.papelao, 1.02, 0.77, -0.44, 1.06, 0.45, 0.88);
    lg.montar(g);
    e.add(g);

    // giroflex âmbar no teto e luz azul de segurança no chão
    this.giroflex = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 16),
      new THREE.MeshStandardMaterial({ color: 0xffa000, emissive: 0xff8c00, emissiveIntensity: 2 }));
    this.giroflex.position.set(-0.6, 2.33, 0);
    e.add(this.giroflex);
    const azul = new THREE.Mesh(new THREE.CircleGeometry(0.35, 24),
      new THREE.MeshBasicMaterial({ color: 0x2f8cff, transparent: true, opacity: 0.75, depthWrite: false }));
    azul.rotation.x = -Math.PI / 2;
    azul.position.set(3.4, 0.015, 0);
    e.add(azul);

    this.scene.add(e);
  }

  // ======================================================================
  // Loop e interação
  // ======================================================================

  private centroBaia(i: number) {
    const fila = Math.floor(i / BAIAS_POR_FILA);
    const col = i % BAIAS_POR_FILA;
    return { x: X0 + col * LARGURA_BAIA + LARGURA_BAIA / 2, z: FILAS_Z[fila] + PROF / 2 };
  }

  private limpar(grupo: THREE.Object3D) {
    const compartilhadas = new Set<THREE.BufferGeometry>(Object.values(this.g));
    const materiais = new Set<THREE.Material>(Object.values(this.m));
    grupo.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.geometry && !compartilhadas.has(m.geometry)) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      const lista = Array.isArray(mat) ? mat : mat ? [mat] : [];
      for (const x of lista) {
        if (materiais.has(x)) continue;
        (x as THREE.MeshStandardMaterial).map?.dispose();
        x.dispose();
      }
    });
    if (grupo !== this.scene) grupo.clear();
  }

  private animar = () => {
    this.raf = requestAnimationFrame(this.animar);
    const dt = Math.min(0.05, this.relogio.getDelta());
    const t = this.relogio.elapsedTime;

    // empilhadeira percorre o trajeto a ~2,2 m/s
    // (e espera antes de entrar no trecho onde há uma caixa aberta)
    const seguinte = (this.posTrajeto + (dt * 2.2) / this.trajeto.getLength()) % 1;
    const atual = this.trajeto.getPointAt(this.posTrajeto);
    let p = this.trajeto.getPointAt(seguinte);
    const foco = this.aberta?.caixa.foco;
    const chegando = foco && Math.hypot(p.x - foco.x, p.z - foco.z) < Math.hypot(atual.x - foco.x, atual.z - foco.z);
    if (foco && chegando && Math.hypot(p.x - foco.x, p.z - foco.z) < 6) p = atual;
    else this.posTrajeto = seguinte;
    const tg = this.trajeto.getTangentAt(this.posTrajeto);
    this.empilhadeira.position.copy(p);
    this.empilhadeira.rotation.y = Math.atan2(-tg.z, tg.x);
    // garfos sobem e descem quando passa pelo corredor das estantes
    const noCorredor = p.z < 17 ? 1 : 0;
    const alvoGarfo = noCorredor * (0.8 + Math.sin(t * 0.7) * 0.8 + 0.8);
    this.garfos.position.y += (alvoGarfo - this.garfos.position.y) * Math.min(1, dt * 1.5);

    if (this.giroflex) {
      (this.giroflex.material as THREE.MeshStandardMaterial).emissiveIntensity = Math.sin(t * 9) > 0 ? 3 : 0.3;
    }
    const pisca = 1.2 + Math.sin(t * 6) * 1.2;
    for (const a of this.alertas) (a.material as THREE.MeshStandardMaterial).emissiveIntensity = pisca;

    this.selecao.visible = this.temSelecao && !this.aberta;
    if (this.aberta && !this.aberta.caixa.atualizar(dt, !this.menosMovimento)) {
      this.encerrarCaixa();
      const prox = this.proxima;
      this.proxima = undefined;
      if (prox) this.abrirCaixa(prox.baia, prox.instancia);
    }
    // depois de fechar, o limite de aproximação volta junto com a câmera
    if (!this.camAntes && this.controls.minDistance < DIST_MIN) {
      const dist = this.camera.position.distanceTo(this.controls.target);
      this.controls.minDistance = Math.min(DIST_MIN, Math.max(this.controls.minDistance, dist));
    }

    if (this.destinoCam) {
      this.camera.position.lerp(this.destinoCam.pos, 0.06);
      this.controls.target.lerp(this.destinoCam.alvo, 0.08);
      if (this.camera.position.distanceTo(this.destinoCam.pos) < 0.05) this.destinoCam = undefined;
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  private redimensionar() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private pegar(ev: MouseEvent): number {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.mouse.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.mouse, this.camera);
    const hit = this.raycaster.intersectObjects(this.clicaveis, false)[0];
    return hit ? (hit.object.userData['indice'] as number) : -1;
  }

  private aoMover = (ev: PointerEvent) => {
    // com uma caixa aberta, a dica de estoque só atrapalharia a visão
    const i = this.camAntes ? -1 : this.pegar(ev);
    this.renderer.domElement.style.cursor = i >= 0 ? 'pointer' : 'grab';
    if (i !== this.hoverAtual || i >= 0) {
      this.hoverAtual = i;
      const r = this.host.getBoundingClientRect();
      this.onHover?.(i, ev.clientX - r.left, ev.clientY - r.top);
    }
  };

  private aoSair = () => { this.hoverAtual = -1; this.onHover?.(-1, 0, 0); };

  private aoPressionar = (ev: PointerEvent) => { this.inicioToque = { x: ev.clientX, y: ev.clientY }; };

  private aoClicar = (ev: MouseEvent) => {
    // ignora o "clique" que acontece no fim de um arraste para girar
    if (Math.hypot(ev.clientX - this.inicioToque.x, ev.clientY - this.inicioToque.y) > 6) return;
    const i = this.pegar(ev);
    // `pegar` já apontou o raio: vê se o clique caiu na caixa aberta ou em uma caixa do palete
    if (this.aberta && this.raycaster.intersectObject(this.aberta.caixa.grupo, true).length) {
      if (!this.aberta.caixa.fechando) this.fecharCaixa();
      return;
    }
    if (i < 0) return;
    const hit = this.caixas && this.raycaster.intersectObject(this.caixas, false)[0];
    const naCaixa = hit?.instanceId !== undefined && this.paletes[Math.floor(hit.instanceId / 8)].baia === i;
    if (this.camAntes && !naCaixa) return;
    this.onSelecionar?.(i);
    if (naCaixa) this.abrirCaixa(i, hit!.instanceId);
  };
}
