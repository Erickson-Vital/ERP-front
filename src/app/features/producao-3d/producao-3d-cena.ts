import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as TX from '../galpao/galpao-texturas';

export type StatusCelula3D = 'operando' | 'alta' | 'gargalo' | 'parado';
export type EstiloMaquina3D = 'cnc' | 'montagem';
export type CameraProducao = 'geral' | 'linha' | 'corredor';

export interface OperacaoCelula3D {
  referencia: string;
  clienteNome: string;
  produtoCodigo: string;
  produtoDescricao: string;
  sequencia: number;
  horasTotais: number;
  dataInicio: string;
  dataFim: string;
  noPrazo: boolean;
}

export interface CelulaProducao3D {
  id: string;
  codigo: string;
  nome: string;
  tipoNome: string;
  estilo: EstiloMaquina3D;
  status: StatusCelula3D;
  ocupacao: number;
  capacidadeDia: number;
  capacidadeHorizonte: number;
  horasAlocadas: number;
  horasChaoFabrica: number;
  horasNovas: number;
  postos: number;
  eficiencia: number;
  emParadaHoje: boolean;
  motivoParada?: string;
  ordemAtual?: string;
  produtoAtual?: string;
  operacoes: OperacaoCelula3D[];
}

export const MAX_CELULAS_3D = 16;
const COLS_POR_LINHA = 8;
const ESPACO_X = 5.1;
const X_INICIAL = 4.6;
const LINHAS_Z = [6.8, 20.2];
const CORREDOR_Z = 13.5;
const PISO = { w: 46, d: 27 };

const VISTAS: Record<CameraProducao, { pos: [number, number, number]; alvo: [number, number, number] }> = {
  geral: { pos: [55, 34, 54], alvo: [22.5, 1.4, 13.5] },
  linha: { pos: [21, 10.5, 31], alvo: [19, 2.0, 10.5] },
  corredor: { pos: [2.5, 6.2, 13.5], alvo: [28, 1.6, 13.5] }
};

class LoteMalha {
  private pecas = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();

  add(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: THREE.Vector3Like,
    escala: THREE.Vector3Like = { x: 1, y: 1, z: 1 },
    rot: [number, number, number] = [0, 0, 0]
  ) {
    const g = geo.clone();
    this.q.setFromEuler(this.e.set(rot[0], rot[1], rot[2]));
    this.m.compose(new THREE.Vector3(pos.x, pos.y, pos.z), this.q, new THREE.Vector3(escala.x, escala.y, escala.z));
    g.applyMatrix4(this.m);
    const lista = this.pecas.get(mat) ?? [];
    lista.push(g);
    this.pecas.set(mat, lista);
  }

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

interface AnimacaoCelula {
  tipo: EstiloMaquina3D;
  ativa: boolean;
  critica: boolean;
  pecaMovel: THREE.Object3D;
  bracoSup?: THREE.Object3D;
  andonLuz: THREE.Mesh;
  fase: number;
}

/**
 * Gêmeo Digital 3D da Produção (VÉRTICE APS):
 * Renderiza centros de usinagem CNC, células robóticas de montagem, colunas Andon,
 * placas suspensas de ocupação, lotes WIP, ponte rolante e AGVs autônomos.
 */
export class Producao3dCena {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private relogio = new THREE.Clock();
  private raf = 0;
  private raycaster = new THREE.Raycaster();
  private mouse = new THREE.Vector2();
  private observador: ResizeObserver;
  private ambienteTex?: THREE.Texture;

  private grupoCelulas = new THREE.Group();
  private clicaveis: THREE.Object3D[] = [];
  private animacoes: AnimacaoCelula[] = [];
  private texturasDinamicas: THREE.Texture[] = [];
  private selecao: THREE.LineSegments;
  private destinoCam?: { pos: THREE.Vector3; alvo: THREE.Vector3 };
  private hoverAtual = -1;
  private inicioToque = { x: 0, y: 0 };

  // Logística autônoma (2 AGVs + Ponte Rolante)
  private agv1 = new THREE.Group();
  private agv2 = new THREE.Group();
  private ponteRolante = new THREE.Group();
  private carroPonte = new THREE.Group();
  private trajetoAgv: THREE.CatmullRomCurve3;
  private posAgv = 0;

  private g = {
    caixa: new THREE.BoxGeometry(1, 1, 1),
    cilindro: new THREE.CylinderGeometry(1, 1, 1, 20),
    plano: new THREE.PlaneGeometry(1, 1)
  };

  private t = {
    concreto: TX.concreto(),
    madeira: TX.madeira(),
    papelao: TX.papelao(),
    chapa: TX.chapa_ondulada(),
    zebrado: TX.zebrado()
  };

  private m = {
    acoEscuro: new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.36 }),
    acoClaro: new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.26 }),
    carenagem: new THREE.MeshStandardMaterial({ color: 0xdbe4ee, metalness: 0.35, roughness: 0.38 }),
    carenagemAzul: new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.45, roughness: 0.32 }),
    bracoRobo: new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.5, roughness: 0.28 }),
    vidro: new THREE.MeshPhysicalMaterial({ color: 0x0f172a, transparent: true, opacity: 0.46, roughness: 0.1, metalness: 0.1, clearcoat: 1 }),
    baseCelula: new THREE.MeshStandardMaterial({ color: 0x263244, roughness: 0.68, metalness: 0.18 }),
    faixaCiano: new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0891b2, emissiveIntensity: 0.45, roughness: 0.4 }),
    faixaAmarela: new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 }),
    telaIhm: new THREE.MeshStandardMaterial({ color: 0x061325, emissive: 0x22d3ee, emissiveIntensity: 0.75, roughness: 0.2 }),
    madeira: new THREE.MeshStandardMaterial({ map: this.t.madeira, roughness: 0.85 }),
    pecaMetal: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.88, roughness: 0.22 }),
    caixaWip: new THREE.MeshStandardMaterial({ map: this.t.papelao, roughness: 0.88 }),
    preto: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 }),
    zebrado: new THREE.MeshStandardMaterial({ map: this.t.zebrado, roughness: 0.6 }),
    vigaPonte: new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.4, roughness: 0.38 })
  };

  onSelecionar?: (indice: number) => void;
  onHover?: (indice: number, x: number, y: number) => void;

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setClearColor(0x000000, 0);
    host.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.ambienteTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.ambienteTex;
    this.scene.environmentIntensity = 0.6;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(36, 1, 0.3, 450);
    this.camera.position.set(55, 34, 54);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.46;
    this.controls.minDistance = 5.5;
    this.controls.maxDistance = 135;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.28;
    this.controls.target.set(22.5, 1.4, 13.5);
    this.controls.addEventListener('start', () => {
      this.controls.autoRotate = false;
      this.destinoCam = undefined;
    });

    this.selecao = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(4.5, 4.1, 4.2)),
      new THREE.LineBasicMaterial({ color: 0x22d3ee })
    );
    this.selecao.visible = false;

    this.trajetoAgv = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(4.0, 0, CORREDOR_Z - 1.15),
        new THREE.Vector3(22.5, 0, CORREDOR_Z - 1.15),
        new THREE.Vector3(41.5, 0, CORREDOR_Z - 1.15),
        new THREE.Vector3(43.2, 0, CORREDOR_Z),
        new THREE.Vector3(41.5, 0, CORREDOR_Z + 1.15),
        new THREE.Vector3(22.5, 0, CORREDOR_Z + 1.15),
        new THREE.Vector3(4.0, 0, CORREDOR_Z + 1.15),
        new THREE.Vector3(2.3, 0, CORREDOR_Z)
      ],
      true,
      'catmullrom',
      0.25
    );

    this.montarPlantaFabrica();
    this.montarAgv(this.agv1, 0x0ea5e9);
    this.montarAgv(this.agv2, 0x14b8a6);
    this.montarPonteRolante();
    this.scene.add(this.grupoCelulas, this.selecao, this.agv1, this.agv2, this.ponteRolante);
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
  // API Pública
  // ======================================================================
  definirCelulas(celulas: CelulaProducao3D[]) {
    this.limparGrupoDinamico();
    const visiveis = celulas.slice(0, MAX_CELULAS_3D);

    visiveis.forEach((cel, idx) => {
      const { x, z, linha } = this.posicaoCelula(idx, visiveis.length);
      const grupo = new THREE.Group();
      grupo.position.set(x, 0, z);
      // Linha de fundo olha para o corredor central (+Z), linha da frente olha para o corredor (-Z)
      const orientacao = linha === 0 ? 0 : Math.PI;
      grupo.rotation.y = orientacao;

      this.construirBaseEIhm(grupo, cel);
      const anim = cel.estilo === 'cnc'
        ? this.construirCentroCnc(grupo, cel, idx)
        : this.construirCelulaRobotica(grupo, cel, idx);
      this.animacoes.push(anim);

      // Placa suspensa com código e % de ocupação (sempre voltada para a frente da cena)
      const placa = this.criarPlacaSuspensa(cel);
      placa.position.set(0, 3.65, 0);
      if (linha === 1) placa.rotation.y = Math.PI;
      grupo.add(placa);

      // Lotes WIP na entrada da célula proporcionais às operações agendadas
      const lotes = Math.min(3, Math.max(cel.horasAlocadas > 0 ? 1 : 0, Math.ceil(cel.operacoes.length / 2)));
      if (lotes > 0) {
        const wip = new LoteMalha();
        for (let k = 0; k < lotes; k++) {
          wip.caixa(this.g.caixa, this.m.madeira, -1.85, k * 0.42 + 0.06, 1.05, 0.72, 0.08, 0.72);
          wip.caixa(this.g.caixa, cel.estilo === 'cnc' ? this.m.pecaMetal : this.m.caixaWip, -1.77, k * 0.42 + 0.14, 1.13, 0.56, 0.26, 0.56);
        }
        wip.montar(grupo);
      }

      // Hitbox invisível para clique e hover
      const alvo = new THREE.Mesh(this.g.caixa, new THREE.MeshBasicMaterial({ visible: false }));
      alvo.scale.set(4.3, 4.0, 4.0);
      alvo.position.set(x, 2.0, z);
      alvo.userData['indice'] = idx;
      this.grupoCelulas.add(grupo, alvo);
      this.clicaveis.push(alvo);
    });
  }

  selecionar(indice: number | null) {
    if (indice === null || indice < 0 || indice >= this.clicaveis.length) {
      this.selecao.visible = false;
      return;
    }
    const alvo = this.clicaveis[indice];
    this.selecao.position.set(alvo.position.x, 2.05, alvo.position.z);
    this.selecao.visible = true;
  }

  focarCelula(indice: number) {
    if (indice < 0 || indice >= this.clicaveis.length) return;
    const { x, z } = this.clicaveis[indice].position;
    this.destinoCam = {
      pos: new THREE.Vector3(x + 5.8, 5.6, z + 8.5),
      alvo: new THREE.Vector3(x, 1.8, z)
    };
    this.controls.autoRotate = false;
  }

  irPara(vista: CameraProducao) {
    const v = VISTAS[vista];
    this.destinoCam = { pos: new THREE.Vector3(...v.pos), alvo: new THREE.Vector3(...v.alvo) };
  }

  set girar(valor: boolean) {
    this.controls.autoRotate = valor;
  }
  get girar(): boolean {
    return this.controls.autoRotate;
  }

  destruir() {
    cancelAnimationFrame(this.raf);
    this.observador.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener('pointermove', this.aoMover);
    el.removeEventListener('click', this.aoClicar);
    el.removeEventListener('pointerleave', this.aoSair);
    el.removeEventListener('pointerdown', this.aoPressionar);
    this.controls.dispose();
    this.limparGrupoDinamico();
    Object.values(this.g).forEach(g => g.dispose());
    Object.values(this.m).forEach(m => m.dispose());
    Object.values(this.t).forEach(t => t.dispose());
    this.ambienteTex?.dispose();
    this.renderer.dispose();
    el.remove();
  }

  // ======================================================================
  // Construção das Células Industriais (CNC e Robótica) + Andon
  // ======================================================================
  private construirBaseEIhm(grupo: THREE.Group, cel: CelulaProducao3D) {
    const lote = new LoteMalha();
    const { caixa, cilindro } = this.g;

    // Plataforma industrial da célula + borda luminosa
    lote.caixa(caixa, this.m.baseCelula, -2.0, 0, -1.8, 4.0, 0.06, 3.6);
    const matBorda = cel.status === 'gargalo' ? this.m.faixaAmarela : this.m.faixaCiano;
    lote.caixa(caixa, matBorda, -2.02, 0.005, 1.74, 4.04, 0.02, 0.08);
    lote.caixa(caixa, matBorda, -2.02, 0.005, -1.82, 4.04, 0.02, 0.08);

    // Pedestal IHM (Terminal Touchscreen do Operador)
    lote.add(cilindro, this.m.acoEscuro, { x: 1.55, y: 0.62, z: 1.15 }, { x: 0.045, y: 1.15, z: 0.045 });
    lote.caixa(caixa, this.m.acoEscuro, 1.4, 0.06, 1.0, 0.3, 0.03, 0.3);
    lote.add(caixa, this.m.acoEscuro, { x: 1.55, y: 1.24, z: 1.15 }, { x: 0.52, y: 0.36, z: 0.05 }, [-0.28, -0.25, 0]);
    lote.add(caixa, this.m.telaIhm, { x: 1.54, y: 1.25, z: 1.18 }, { x: 0.45, y: 0.29, z: 0.02 }, [-0.28, -0.25, 0]);

    lote.montar(grupo);
  }

  private construirCentroCnc(grupo: THREE.Group, cel: CelulaProducao3D, idx: number): AnimacaoCelula {
    const corpo = new THREE.Mesh(new RoundedBoxGeometry(2.65, 2.25, 1.95, 3, 0.08), this.m.carenagem);
    corpo.position.set(-0.2, 1.18, -0.15);
    corpo.castShadow = true;
    corpo.receiveShadow = true;

    const faixaAzul = new THREE.Mesh(new RoundedBoxGeometry(2.69, 0.34, 1.99, 2, 0.04), this.m.carenagemAzul);
    faixaAzul.position.set(-0.2, 2.1, -0.15);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.05, 0.06), this.m.vidro);
    visor.position.set(-0.2, 1.32, 0.82);

    // Cabeçote / Spindle interno visível pelo visor
    const cabecote = new THREE.Group();
    cabecote.position.set(-0.2, 1.48, 0.15);
    const lCab = new LoteMalha();
    lCab.caixa(this.g.caixa, this.m.acoEscuro, -0.16, 0, -0.16, 0.32, 0.42, 0.32);
    lCab.add(this.g.cilindro, this.m.acoClaro, { x: 0, y: -0.18, z: 0 }, { x: 0.06, y: 0.36, z: 0.06 });
    lCab.montar(cabecote, false);

    // Mesa interna + peça sendo usinada + transportador de cavacos lateral
    const extra = new LoteMalha();
    extra.caixa(this.g.caixa, this.m.acoClaro, -0.85, 0.78, -0.35, 1.3, 0.08, 0.8);
    extra.caixa(this.g.caixa, this.m.pecaMetal, -0.5, 0.86, -0.15, 0.6, 0.18, 0.42);
    extra.caixa(this.g.caixa, this.m.acoEscuro, 1.12, 0.25, -0.45, 0.55, 0.55, 0.75);
    extra.montar(grupo);

    const andonLuz = this.criarTorreAndon(grupo, cel.status, -1.25, 2.31, 0.65);
    grupo.add(corpo, faixaAzul, visor, cabecote);

    return {
      tipo: 'cnc',
      ativa: cel.status !== 'parado' && cel.horasAlocadas > 0,
      critica: cel.status === 'gargalo',
      pecaMovel: cabecote,
      andonLuz,
      fase: idx * 1.15
    };
  }

  private construirCelulaRobotica(grupo: THREE.Group, cel: CelulaProducao3D, idx: number): AnimacaoCelula {
    const fixo = new LoteMalha();
    const { caixa, cilindro } = this.g;

    // Bancada industrial metálica com peça em montagem
    fixo.caixa(caixa, this.m.acoClaro, -1.45, 0.88, -0.95, 2.2, 0.08, 1.1);
    for (const [lx, lz] of [[-1.38, -0.88], [0.62, -0.88], [-1.38, 0.04], [0.62, 0.04]]) {
      fixo.caixa(caixa, this.m.acoEscuro, lx, 0.06, lz, 0.08, 0.82, 0.08);
    }
    fixo.caixa(caixa, this.m.pecaMetal, -0.75, 0.96, -0.6, 0.85, 0.22, 0.52);

    // Pedestal do braço robótico
    fixo.add(cilindro, this.m.acoEscuro, { x: -0.35, y: 0.36, z: 0.55 }, { x: 0.34, y: 0.6, z: 0.34 });
    // Coluna para torre Andon
    fixo.add(cilindro, this.m.acoEscuro, { x: -1.55, y: 1.15, z: -1.1 }, { x: 0.045, y: 2.2, z: 0.045 });
    fixo.montar(grupo);

    // Braço robótico articulado (torre giratória + braço superior)
    const baseGiratoria = new THREE.Group();
    baseGiratoria.position.set(-0.35, 0.68, 0.55);

    const lBase = new LoteMalha();
    lBase.add(cilindro, this.m.bracoRobo, { x: 0, y: 0.12, z: 0 }, { x: 0.26, y: 0.24, z: 0.26 });
    lBase.add(caixa, this.m.bracoRobo, { x: 0, y: 0.62, z: -0.16 }, { x: 0.16, y: 0.86, z: 0.16 }, [-0.36, 0, 0]);
    lBase.montar(baseGiratoria);

    const bracoSup = new THREE.Group();
    bracoSup.position.set(0, 1.0, -0.32);
    const lSup = new LoteMalha();
    lSup.add(cilindro, this.m.acoEscuro, { x: 0, y: 0, z: 0 }, { x: 0.13, y: 0.24, z: 0.13 }, [0, 0, Math.PI / 2]);
    lSup.add(caixa, this.m.bracoRobo, { x: 0, y: 0.12, z: -0.42 }, { x: 0.13, y: 0.14, z: 0.88 }, [0.22, 0, 0]);
    lSup.add(cilindro, this.m.acoClaro, { x: 0, y: -0.02, z: -0.84 }, { x: 0.05, y: 0.28, z: 0.05 });
    lSup.montar(bracoSup);

    baseGiratoria.add(bracoSup);
    const andonLuz = this.criarTorreAndon(grupo, cel.status, -1.55, 2.25, -1.1);
    grupo.add(baseGiratoria);

    return {
      tipo: 'montagem',
      ativa: cel.status !== 'parado' && cel.horasAlocadas > 0,
      critica: cel.status === 'gargalo',
      pecaMovel: baseGiratoria,
      bracoSup,
      andonLuz,
      fase: idx * 0.95
    };
  }

  private criarTorreAndon(grupo: THREE.Group, status: StatusCelula3D, x: number, y: number, z: number): THREE.Mesh {
    const haste = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.32, 12), this.m.acoEscuro);
    haste.position.set(x, y + 0.16, z);

    const corMap: Record<StatusCelula3D, number> = {
      operando: 0x10b981,
      alta: 0xf59e0b,
      gargalo: 0xf43f5e,
      parado: 0x64748b
    };
    const cor = corMap[status];
    const matLuz = new THREE.MeshStandardMaterial({
      color: cor,
      emissive: cor,
      emissiveIntensity: status === 'parado' ? 0.5 : 2.1,
      roughness: 0.2
    });
    const luz = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.24, 18), matLuz);
    luz.position.set(x, y + 0.42, z);
    grupo.add(haste, luz);
    return luz;
  }

  private criarPlacaSuspensa(cel: CelulaProducao3D): THREE.Mesh {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 176;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = 'rgba(11, 20, 36, 0.94)';
    ctx.fillRect(0, 0, 512, 176);

    const corBarra =
      cel.status === 'gargalo' ? '#fb7185' :
      cel.status === 'alta' ? '#fbbf24' :
      cel.status === 'operando' ? '#22d3ee' : '#64748b';

    ctx.strokeStyle = corBarra;
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 504, 168);

    ctx.fillStyle = '#e6f0ff';
    ctx.font = '800 44px Archivo, Arial, sans-serif';
    ctx.fillText(cel.codigo.slice(0, 11), 24, 58);

    ctx.fillStyle = corBarra;
    ctx.font = '800 42px monospace';
    const txtPct = `${Math.round(cel.ocupacao)}%`;
    ctx.fillText(txtPct, 512 - ctx.measureText(txtPct).width - 24, 58);

    ctx.fillStyle = '#94a8c4';
    ctx.font = '600 25px Archivo, Arial, sans-serif';
    const nomeCurto = cel.nome.length > 24 ? cel.nome.slice(0, 23) + '…' : cel.nome;
    ctx.fillText(nomeCurto, 24, 102);

    // Barra de ocupação na base da placa
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(24, 126, 464, 22);
    const larg = Math.max(0, Math.min(464, Math.round((cel.ocupacao / 100) * 464)));
    ctx.fillStyle = corBarra;
    ctx.fillRect(24, 126, larg, 22);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.texturasDinamicas.push(tex);

    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    return new THREE.Mesh(new THREE.PlaneGeometry(2.35, 0.8), mat);
  }

  // ======================================================================
  // Planta Industrial, AGVs Autônomos e Ponte Rolante
  // ======================================================================
  private montarPlantaFabrica() {
    const s = this.scene;
    const { caixa } = this.g;

    s.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.65));
    const sol = new THREE.DirectionalLight(0xf0f9ff, 2.35);
    sol.position.set(38, 60, 36);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    sol.shadow.bias = -0.0004;
    sol.shadow.normalBias = 0.03;
    Object.assign(sol.shadow.camera, { left: -38, right: 38, top: 32, bottom: -32, near: 1, far: 160 });
    sol.target.position.set(23, 0, 13.5);
    s.add(sol, sol.target);

    // Piso industrial de concreto polido
    this.t.concreto.repeat.set(PISO.w / 4, PISO.d / 4);
    const piso = new THREE.Mesh(
      new THREE.BoxGeometry(PISO.w, 0.3, PISO.d),
      new THREE.MeshStandardMaterial({ map: this.t.concreto, roughness: 0.58, metalness: 0.08 })
    );
    piso.position.set(PISO.w / 2, -0.15, PISO.d / 2);
    piso.receiveShadow = true;
    s.add(piso);

    const lote = new LoteMalha();
    this.t.chapa.repeat.set(PISO.w / 2, 1);
    const matChapa = new THREE.MeshStandardMaterial({ map: this.t.chapa, metalness: 0.55, roughness: 0.45 });
    const matMureta = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
    const matJanela = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.85
    });

    // Paredes de fundo e lateral esquerda + faixa iluminada
    lote.caixa(caixa, matMureta, 0, 0, -0.3, PISO.w, 1.3, 0.3);
    lote.caixa(caixa, matChapa, 0, 1.3, -0.22, PISO.w, 6.7, 0.18);
    lote.caixa(caixa, matMureta, -0.3, 0, 0, 0.3, 1.3, PISO.d);
    lote.caixa(caixa, matChapa, -0.22, 1.3, 0, 0.18, 6.7, PISO.d);
    lote.caixa(caixa, matJanela, 0, 6.3, -0.1, PISO.w, 0.85, 0.05);
    lote.caixa(caixa, matJanela, -0.1, 6.3, 0, 0.05, 0.85, PISO.d);

    // Colunas metálicas e trilhos longitudinais da Ponte Rolante
    for (let x = 0; x <= PISO.w; x += 9.2) {
      lote.caixa(caixa, this.m.acoEscuro, x - 0.16, 0, -0.4, 0.32, 8.1, 0.32);
      lote.caixa(caixa, this.m.acoEscuro, x - 0.16, 0, PISO.d - 0.1, 0.32, 7.2, 0.32);
    }
    lote.caixa(caixa, this.m.acoEscuro, 0, 6.85, 0.05, PISO.w, 0.28, 0.22);
    lote.caixa(caixa, this.m.acoEscuro, 0, 6.85, PISO.d - 0.22, PISO.w, 0.28, 0.22);

    // Demarcações do corredor logístico central de AGVs
    lote.caixa(caixa, this.m.faixaCiano, 1.6, 0.004, CORREDOR_Z - 2.3, PISO.w - 3.2, 0.008, 0.12);
    lote.caixa(caixa, this.m.faixaCiano, 1.6, 0.004, CORREDOR_Z + 2.18, PISO.w - 3.2, 0.008, 0.12);
    for (let x = 3; x < PISO.w - 3; x += 2.2) {
      lote.caixa(caixa, this.m.faixaAmarela, x, 0.004, CORREDOR_Z - 0.05, 0.9, 0.008, 0.1);
    }

    lote.montar(s);
  }

  private montarAgv(agv: THREE.Group, corLed: number) {
    const chassi = new THREE.Mesh(new RoundedBoxGeometry(1.45, 0.32, 0.96, 4, 0.08), this.m.acoEscuro);
    chassi.position.set(0, 0.22, 0);
    chassi.castShadow = true;

    const faixaLed = new THREE.Mesh(
      new RoundedBoxGeometry(1.49, 0.07, 1.0, 2, 0.03),
      new THREE.MeshStandardMaterial({ color: corLed, emissive: corLed, emissiveIntensity: 1.8 })
    );
    faixaLed.position.set(0, 0.24, 0);

    const carga = new LoteMalha();
    carga.caixa(this.g.caixa, this.m.madeira, -0.48, 0.39, -0.38, 0.96, 0.08, 0.76);
    carga.caixa(this.g.caixa, this.m.pecaMetal, -0.38, 0.47, -0.3, 0.76, 0.34, 0.6);
    carga.montar(agv);

    const halo = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 24),
      new THREE.MeshBasicMaterial({ color: corLed, transparent: true, opacity: 0.45, depthWrite: false })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(1.25, 0.015, 0);

    agv.add(chassi, faixaLed, halo);
  }

  private montarPonteRolante() {
    const lViga = new LoteMalha();
    lViga.caixa(this.g.caixa, this.m.vigaPonte, -0.25, 7.12, 0, 0.5, 0.38, PISO.d);
    lViga.caixa(this.g.caixa, this.m.zebrado, -0.45, 6.98, -0.05, 0.9, 0.2, 0.35);
    lViga.caixa(this.g.caixa, this.m.zebrado, -0.45, 6.98, PISO.d - 0.3, 0.9, 0.2, 0.35);
    lViga.montar(this.ponteRolante);

    const lCarro = new LoteMalha();
    lCarro.caixa(this.g.caixa, this.m.acoEscuro, -0.4, 6.72, -0.45, 0.8, 0.36, 0.9);
    lCarro.add(this.g.cilindro, this.m.acoClaro, { x: 0, y: 5.7, z: 0 }, { x: 0.025, y: 2.0, z: 0.025 });
    lCarro.caixa(this.g.caixa, this.m.vigaPonte, -0.18, 4.55, -0.18, 0.36, 0.24, 0.36);
    lCarro.montar(this.carroPonte);

    this.carroPonte.position.z = CORREDOR_Z;
    this.ponteRolante.add(this.carroPonte);
    this.ponteRolante.position.x = 20;
  }

  // ======================================================================
  // Posicionamento, Loop de Animação e Raycasting
  // ======================================================================
  private posicaoCelula(idx: number, total: number): { x: number; z: number; linha: number } {
    const porLinha = Math.min(COLS_POR_LINHA, Math.max(3, Math.ceil(total / 2)));
    const linha = idx < porLinha ? 0 : 1;
    const col = linha === 0 ? idx : idx - porLinha;
    return {
      x: X_INICIAL + col * ESPACO_X,
      z: LINHAS_Z[linha],
      linha
    };
  }

  private limparGrupoDinamico() {
    const compartilhadas = new Set<THREE.BufferGeometry>(Object.values(this.g));
    const materiaisFixos = new Set<THREE.Material>(Object.values(this.m));
    this.grupoCelulas.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry && !compartilhadas.has(mesh.geometry)) mesh.geometry.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      const lista = Array.isArray(mat) ? mat : mat ? [mat] : [];
      for (const x of lista) {
        if (!materiaisFixos.has(x)) x.dispose();
      }
    });
    this.grupoCelulas.clear();
    this.texturasDinamicas.forEach(t => t.dispose());
    this.texturasDinamicas = [];
    this.clicaveis = [];
    this.animacoes = [];
  }

  private animar = () => {
    this.raf = requestAnimationFrame(this.animar);
    const dt = Math.min(0.05, this.relogio.getDelta());
    const t = this.relogio.elapsedTime;

    // Movimento dos 2 AGVs autônomos defasados em 50% do circuito
    this.posAgv = (this.posAgv + (dt * 2.5) / this.trajetoAgv.getLength()) % 1;
    this.atualizarPosicaoAgv(this.agv1, this.posAgv);
    this.atualizarPosicaoAgv(this.agv2, (this.posAgv + 0.5) % 1);

    // Movimento suave da ponte rolante aérea
    this.ponteRolante.position.x = 23 + Math.sin(t * 0.18) * 14;
    this.carroPonte.position.z = CORREDOR_Z + Math.cos(t * 0.27) * 6.5;

    // Animação individual de cada máquina e torre Andon
    for (const a of this.animacoes) {
      if (a.ativa) {
        if (a.tipo === 'cnc') {
          a.pecaMovel.position.x = -0.2 + Math.sin(t * 2.4 + a.fase) * 0.42;
          a.pecaMovel.position.y = 1.44 + Math.abs(Math.cos(t * 3.6 + a.fase)) * 0.14;
        } else {
          a.pecaMovel.rotation.y = Math.sin(t * 1.15 + a.fase) * 0.85;
          if (a.bracoSup) {
            a.bracoSup.rotation.x = Math.sin(t * 2.1 + a.fase) * 0.32;
          }
        }
      }
      if (a.critica) {
        (a.andonLuz.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.8 + (Math.sin(t * 7.5 + a.fase) + 1) * 1.3;
      }
    }

    if (this.destinoCam) {
      this.camera.position.lerp(this.destinoCam.pos, 0.06);
      this.controls.target.lerp(this.destinoCam.alvo, 0.08);
      if (this.camera.position.distanceTo(this.destinoCam.pos) < 0.06) this.destinoCam = undefined;
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  private atualizarPosicaoAgv(agv: THREE.Group, u: number) {
    const p = this.trajetoAgv.getPointAt(u);
    const tg = this.trajetoAgv.getTangentAt(u);
    agv.position.copy(p);
    agv.rotation.y = Math.atan2(-tg.z, tg.x);
  }

  private redimensionar() {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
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

  private aoSair = () => {
    this.hoverAtual = -1;
    this.onHover?.(-1, 0, 0);
  };

  private aoPressionar = (ev: PointerEvent) => {
    this.inicioToque = { x: ev.clientX, y: ev.clientY };
  };

  private aoClicar = (ev: MouseEvent) => {
    if (Math.hypot(ev.clientX - this.inicioToque.x, ev.clientY - this.inicioToque.y) > 6) return;
    const i = this.pegar(ev);
    if (i >= 0) this.onSelecionar?.(i);
  };
}
