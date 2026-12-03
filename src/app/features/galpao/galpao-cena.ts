import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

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

const BAIAS_POR_FILA = 12;
const LARGURA_BAIA = 2.4;
const PROF_BAIA = 1.4;
const NIVEIS = 3;
const ALTURA_NIVEL = 1.95;
const FILAS_Z = [4, 8.5, 13, 17.5];
export const MAX_BAIAS = BAIAS_POR_FILA * FILAS_Z.length;

const VISTAS: Record<Camera, { pos: [number, number, number]; alvo: [number, number, number] }> = {
  geral: { pos: [66, 46, 74], alvo: [26, 0, 14] },
  estoque: { pos: [22, 13, 34], alvo: [16, 2, 10] },
  docas: { pos: [64, 14, 38], alvo: [44, 1, 22] },
};

/**
 * Cena 3D do galpão: piso, paredes, prateleiras com um palete por posição
 * ocupada, empilhadeira andando e caminhões na doca.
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
  private empilhadeira = new THREE.Group();
  private selecao: THREE.LineSegments;
  private destinoCam?: { pos: THREE.Vector3; alvo: THREE.Vector3 };
  private observador: ResizeObserver;
  private geoCaixa = new THREE.BoxGeometry(1, 1, 1);
  private mats = new Map<string, THREE.MeshStandardMaterial>();
  private hoverAtual = -1;
  private inicioToque = { x: 0, y: 0 };

  onSelecionar?: (indice: number) => void;
  onHover?: (indice: number, x: number, y: number) => void;

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0x000000, 0);
    host.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.5, 400);
    this.camera.position.set(90, 70, 95);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.45;
    this.controls.minDistance = 10;
    this.controls.maxDistance = 140;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.35;
    this.controls.target.set(22, 0, 15);
    this.controls.addEventListener('start', () => { this.controls.autoRotate = false; this.destinoCam = undefined; });

    this.selecao = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(LARGURA_BAIA + 0.3, NIVEIS * ALTURA_NIVEL + 0.6, PROF_BAIA + 0.3)),
      new THREE.LineBasicMaterial({ color: 0xf5b915 })
    );
    this.selecao.visible = false;

    this.montarAmbiente();
    this.scene.add(this.grupoEstantes, this.grupoBaias, this.selecao);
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

  // ---------- API pública ----------

  /** Redesenha as prateleiras com os dados do estoque. */
  definirBaias(baias: Baia[]) {
    this.grupoBaias.clear();
    this.clicaveis = [];
    this.alertas = [];
    this.montarEstantes(Math.min(baias.length, MAX_BAIAS));

    baias.slice(0, MAX_BAIAS).forEach((b, i) => {
      const { x, z } = this.posicaoBaia(i);
      const capacidade = b.maximo > 0 ? b.maximo : Math.max(b.minimo * 2, b.quantidade, 1);
      const fracao = Math.max(0, Math.min(1, b.quantidade / capacidade));
      let ocupadas = Math.round(fracao * NIVEIS * 2);
      if (b.quantidade > 0 && ocupadas === 0) ocupadas = 1;

      const matPalete = this.material(b.cor, 0.55);
      for (let s = 0; s < ocupadas; s++) {
        const nivel = Math.floor(s / 2);
        const lado = s % 2;
        const caixa = new THREE.Mesh(this.geoCaixa, this.material('#c98c4f', 0.85));
        caixa.scale.set(0.95, 1.1, 1.0);
        caixa.position.set(x - 0.55 + lado * 1.1, nivel * ALTURA_NIVEL + 0.92, z);
        caixa.castShadow = true;
        caixa.userData['indice'] = i;
        // faixa colorida com a cor do produto
        const faixa = new THREE.Mesh(this.geoCaixa, matPalete);
        faixa.scale.set(0.97, 0.22, 1.02);
        faixa.position.copy(caixa.position).add(new THREE.Vector3(0, 0.25, 0));
        faixa.userData['indice'] = i;
        this.grupoBaias.add(caixa, faixa);
        this.clicaveis.push(caixa, faixa);
      }

      // área clicável invisível cobrindo a baia inteira (inclusive vazia)
      const alvo = new THREE.Mesh(this.geoCaixa, new THREE.MeshBasicMaterial({ visible: false }));
      alvo.scale.set(LARGURA_BAIA, NIVEIS * ALTURA_NIVEL, PROF_BAIA);
      alvo.position.set(x, (NIVEIS * ALTURA_NIVEL) / 2, z);
      alvo.userData['indice'] = i;
      this.grupoBaias.add(alvo);
      this.clicaveis.push(alvo);

      if (b.abaixoMinimo) {
        const sinal = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 16, 12),
          new THREE.MeshStandardMaterial({ color: 0xff5a5f, emissive: 0xff2a2f, emissiveIntensity: 1.2 })
        );
        sinal.position.set(x, NIVEIS * ALTURA_NIVEL + 0.55, z);
        this.grupoBaias.add(sinal);
        this.alertas.push(sinal);
      }
    });
  }

  selecionar(indice: number | null) {
    if (indice === null || indice < 0) { this.selecao.visible = false; return; }
    const { x, z } = this.posicaoBaia(indice);
    this.selecao.position.set(x, (NIVEIS * ALTURA_NIVEL) / 2 + 0.2, z);
    this.selecao.visible = true;
  }

  focarBaia(indice: number) {
    const { x, z } = this.posicaoBaia(indice);
    this.destinoCam = { pos: new THREE.Vector3(x + 9, 9, z + 14), alvo: new THREE.Vector3(x, 2.5, z) };
    this.controls.autoRotate = false;
  }

  irPara(vista: Camera) {
    const v = VISTAS[vista];
    this.destinoCam = { pos: new THREE.Vector3(...v.pos), alvo: new THREE.Vector3(...v.alvo) };
  }

  set girar(valor: boolean) { this.controls.autoRotate = valor; }
  get girar(): boolean { return this.controls.autoRotate; }

  destruir() {
    cancelAnimationFrame(this.raf);
    this.observador.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener('pointermove', this.aoMover);
    el.removeEventListener('click', this.aoClicar);
    el.removeEventListener('pointerleave', this.aoSair);
    el.removeEventListener('pointerdown', this.aoPressionar);
    this.controls.dispose();
    this.scene.traverse(o => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach(x => x.dispose()); else mat?.dispose();
    });
    this.renderer.dispose();
    el.remove();
  }

  // ---------- Montagem do ambiente ----------

  private material(cor: string, rugosidade = 0.8): THREE.MeshStandardMaterial {
    const chave = cor + rugosidade;
    let m = this.mats.get(chave);
    if (!m) { m = new THREE.MeshStandardMaterial({ color: cor, roughness: rugosidade }); this.mats.set(chave, m); }
    return m;
  }

  private caixa(w: number, h: number, d: number, x: number, y: number, z: number, cor: string, sombra = true) {
    const m = new THREE.Mesh(this.geoCaixa, this.material(cor));
    m.scale.set(w, h, d);
    m.position.set(x + w / 2, y + h / 2, z + d / 2);
    m.castShadow = sombra;
    m.receiveShadow = true;
    return m;
  }

  /** Estrutura das estantes: só as fileiras/colunas necessárias para as posições. */
  private montarEstantes(total: number) {
    const g = this.grupoEstantes;
    g.clear();
    const filas = Math.min(FILAS_Z.length, Math.max(2, Math.ceil(total / BAIAS_POR_FILA)));
    for (let f = 0; f < filas; f++) {
      const z = FILAS_Z[f];
      const restante = total - f * BAIAS_POR_FILA;
      const colunas = Math.min(BAIAS_POR_FILA, Math.max(f === 0 ? 4 : 0, restante, total > BAIAS_POR_FILA ? 0 : 4));
      if (colunas <= 0) continue;
      for (let c = 0; c <= colunas; c++) {
        const x = 3 + c * LARGURA_BAIA - 0.08;
        g.add(this.caixa(0.16, NIVEIS * ALTURA_NIVEL + 0.3, 0.12, x, 0, z, '#3d7bd9'));
        g.add(this.caixa(0.16, NIVEIS * ALTURA_NIVEL + 0.3, 0.12, x, 0, z + PROF_BAIA - 0.12, '#3d7bd9'));
      }
      for (let n = 0; n < NIVEIS; n++) {
        const y = n * ALTURA_NIVEL + 0.18;
        g.add(this.caixa(colunas * LARGURA_BAIA, 0.14, 0.1, 3, y, z, '#e2702b'));
        g.add(this.caixa(colunas * LARGURA_BAIA, 0.14, 0.1, 3, y, z + PROF_BAIA - 0.1, '#e2702b'));
        g.add(this.caixa(colunas * LARGURA_BAIA, 0.05, PROF_BAIA, 3, y + 0.14, z, '#56616d'));
      }
    }
  }

  private posicaoBaia(i: number) {
    const fila = Math.floor(i / BAIAS_POR_FILA);
    const col = i % BAIAS_POR_FILA;
    return { x: 3 + col * LARGURA_BAIA + LARGURA_BAIA / 2, z: FILAS_Z[fila] + PROF_BAIA / 2 };
  }

  private montarAmbiente() {
    const s = this.scene;

    // Luz
    s.add(new THREE.HemisphereLight(0xdde6f0, 0x1a2129, 1.1));
    const sol = new THREE.DirectionalLight(0xffffff, 1.6);
    sol.position.set(40, 60, 30);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    Object.assign(sol.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 160 });
    sol.target.position.set(24, 0, 15);
    s.add(sol, sol.target);

    // Piso e paredes
    const piso = this.caixa(44, 0.2, 30, 0, -0.2, 0, '#2b3540', false);
    s.add(piso);
    s.add(this.caixa(44, 7, 0.3, 0, 0, -0.3, '#3a4552', false));
    s.add(this.caixa(0.3, 7, 30, -0.3, 0, 0, '#33404c', false));
    // pátio externo
    const patio = this.caixa(26, 0.1, 40, 44, -0.15, -5, '#1d242c', false);
    s.add(patio);

    // Faixas amarelas no chão
    const faixa = (x: number, z: number, w: number, d: number) => s.add(this.caixa(w, 0.02, d, x, 0.001, z, '#f5b915', false));
    faixa(0, 29.6, 44, 0.4);
    const retangulo = (x: number, z: number, w: number, d: number) => {
      faixa(x, z, w, 0.18); faixa(x, z + d - 0.18, w, 0.18); faixa(x, z, 0.18, d); faixa(x + w - 0.18, z, 0.18, d);
    };
    retangulo(2, 21, 14, 7);
    retangulo(34, 18, 9, 11);

    // Bancadas de montagem
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
      s.add(this.caixa(2.4, 0.9, 1.2, 3 + c * 3.3, 0, 22 + r * 3, '#4a5563'));
      s.add(this.caixa(0.9, 0.45, 0.5, 3.7 + c * 3.3, 0.9, 22.3 + r * 3, '#7fb3ff'));
    }

    // Paletes na expedição
    s.add(this.caixa(1.3, 1.1, 1.3, 35.5, 0, 20, '#c98c4f'));
    s.add(this.caixa(1.3, 1.1, 1.3, 37.5, 0, 20.4, '#c98c4f'));
    s.add(this.caixa(1.3, 2.2, 1.3, 36, 0, 25, '#c98c4f'));

    // Caminhões na doca
    this.caminhao(19.5, '#2f6fd6');
    this.caminhao(24.5, '#d6452f');

    // Empilhadeira
    const e = this.empilhadeira;
    e.add(this.caixa(1.6, 1.1, 1.1, -0.8, 0, -0.55, '#f5b915'));
    e.add(this.caixa(0.9, 0.9, 0.9, -0.6, 1.1, -0.45, '#20262e'));
    e.add(this.caixa(0.12, 2.6, 0.9, 0.8, 0, -0.45, '#9aa4ae'));
    e.add(this.caixa(1.0, 0.1, 0.8, 0.9, 0.2, -0.4, '#9aa4ae'));
    e.add(this.caixa(0.9, 0.8, 0.8, 0.95, 0.3, -0.4, '#c98c4f'));
    s.add(e);
  }

  private caminhao(z: number, cor: string) {
    const s = this.scene;
    s.add(this.caixa(10, 3.4, 2.6, 45, 0.6, z, '#eef1f4'));
    s.add(this.caixa(2.4, 2.8, 2.4, 55.3, 0.5, z + 0.1, cor));
    s.add(this.caixa(1.0, 1.0, 2.2, 56.6, 2.0, z + 0.2, '#1b2330'));
    for (const x of [46.5, 48, 53, 56.4]) {
      const roda = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 2.8, 18), this.material('#15191e'));
      roda.rotation.x = Math.PI / 2;
      roda.position.set(x, 0.55, z + 1.3);
      s.add(roda);
    }
    // nome na lateral do baú
    const tela = document.createElement('canvas');
    tela.width = 512; tela.height = 128;
    const ctx = tela.getContext('2d')!;
    ctx.fillStyle = '#eef1f4'; ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#141414'; ctx.font = '800 64px Archivo, sans-serif'; ctx.textBaseline = 'middle';
    ctx.fillText('VÉRTICE', 28, 60);
    ctx.fillStyle = '#f5b915'; ctx.fillRect(28, 100, 456, 10);
    const placa = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.75), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(tela) }));
    placa.position.set(50, 2.4, z + 2.62);
    s.add(placa);
  }

  // ---------- Loop e interação ----------

  private animar = () => {
    this.raf = requestAnimationFrame(this.animar);
    const t = this.relogio.getElapsedTime();

    // empilhadeira faz a volta entre o estoque e a doca
    const ang = t * 0.25;
    this.empilhadeira.position.set(24 + Math.cos(ang) * 9, 0, 20.3 + Math.sin(ang) * 0.9);
    this.empilhadeira.rotation.y = Math.sin(ang) > 0 ? Math.PI : 0;

    const pisca = 0.6 + Math.sin(t * 6) * 0.6;
    for (const a of this.alertas) (a.material as THREE.MeshStandardMaterial).emissiveIntensity = pisca;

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
    const i = this.pegar(ev);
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
    if (i >= 0) this.onSelecionar?.(i);
  };
}
