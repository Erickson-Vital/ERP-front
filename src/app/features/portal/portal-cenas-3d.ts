import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { AmbienteVertice } from '../../core/menus';

export interface ControladorMaquete3D {
  definirInteracao(ativo: boolean, mx?: number, my?: number): void;
  redimensionar(largura: number, altura: number): void;
  destruir(): void;
}

interface EstadoAnimacao {
  ativo: boolean;
  reduzirMovimento: boolean;
  alvoMx: number;
  alvoMy: number;
  atualMx: number;
  atualMy: number;
  intensidade: number; // 0 em repouso -> 1 em hover
  tempo: number;
}

/**
 * Cria e gerencia uma maquete 3D isométrica leve em Three.js para um card do Portal VÉRTICE.
 * Em repouso renderiza 1 único frame estático (0% uso contínuo de GPU).
 * Ao interagir (hover/foco), inicia o loop suave e retorna suavemente à origem ao sair.
 */
export function montarMaquetePortal3D(
  canvas: HTMLCanvasElement,
  tipo: AmbienteVertice,
  reduzirMovimento: boolean
): ControladorMaquete3D {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'low-power'
  });
  renderer.setPixelRatio(Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 1.8));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = tipo === 'aps' ? 1.15 : 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;

  const frustum = 6.3;
  const camera = new THREE.OrthographicCamera(-frustum, frustum, frustum, -frustum, 0.1, 60);
  camera.position.set(10, 8.6, 10);
  camera.lookAt(0, 0.35, 0);

  // Grupo raiz que recebe a inclinação 3D suave acompanhando o mouse
  const mundo = new THREE.Group();
  scene.add(mundo);

  // Iluminação dedicada por identidade visual
  configurarLuzes(scene, tipo);

  // Constrói a maquete específica e obtém o callback de animação individual dos elementos
  const atualizarElementos =
    tipo === 'erp'
      ? construirMaqueteErp(mundo)
      : tipo === 'aps'
        ? construirMaqueteAps(mundo)
        : construirMaqueteAdmin(mundo);

  const estado: EstadoAnimacao = {
    ativo: false,
    reduzirMovimento,
    alvoMx: 0,
    alvoMy: 0,
    atualMx: 0,
    atualMy: 0,
    intensidade: 0,
    tempo: 0
  };

  let rafId: number | null = null;
  let ultimoTs = 0;
  let destruido = false;

  const aplicarCamera = ( largura: number, altura: number ) => {
    const aspect = Math.max(0.5, largura / Math.max(1, altura));
    camera.left = (-frustum * aspect) / 2;
    camera.right = (frustum * aspect) / 2;
    camera.top = frustum / 2;
    camera.bottom = -frustum / 2;
    camera.updateProjectionMatrix();
    renderer.setSize(largura, altura, false);
  };

  const renderizarFrame = () => {
    renderer.render(scene, camera);
  };

  const loop = (ts: number) => {
    if (destruido) return;
    const dt = ultimoTs ? Math.min(0.05, (ts - ultimoTs) / 1000) : 0.016;
    ultimoTs = ts;

    const metaIntensidade = estado.ativo && !estado.reduzirMovimento ? 1 : 0;
    const vel = estado.ativo ? 5.5 : 4.2;
    estado.intensidade += (metaIntensidade - estado.intensidade) * Math.min(1, dt * vel);

    const mxAlvo = estado.ativo && !estado.reduzirMovimento ? estado.alvoMx : 0;
    const myAlvo = estado.ativo && !estado.reduzirMovimento ? estado.alvoMy : 0;
    estado.atualMx += (mxAlvo - estado.atualMx) * Math.min(1, dt * 6.5);
    estado.atualMy += (myAlvo - estado.atualMy) * Math.min(1, dt * 6.5);

    if (estado.intensidade > 0.002) {
      estado.tempo += dt * (0.4 + 0.6 * estado.intensidade);
    }

    // Inclinação 3D sutil da maquete acompanhando o mouse
    mundo.rotation.y = estado.atualMx * 0.22;
    mundo.rotation.x = estado.atualMy * 0.13;
    mundo.position.y = estado.intensidade * 0.08;

    atualizarElementos(estado.tempo, estado.intensidade);
    renderizarFrame();

    const emRepouso =
      !estado.ativo &&
      estado.intensidade < 0.004 &&
      Math.abs(estado.atualMx) < 0.003 &&
      Math.abs(estado.atualMy) < 0.003;

    if (emRepouso) {
      estado.intensidade = 0;
      estado.atualMx = 0;
      estado.atualMy = 0;
      mundo.rotation.set(0, 0, 0);
      mundo.position.y = 0;
      atualizarElementos(estado.tempo, 0);
      renderizarFrame();
      rafId = null;
      ultimoTs = 0;
      return;
    }

    rafId = requestAnimationFrame(loop);
  };

  const garantirLoop = () => {
    if (rafId === null && !destruido) {
      ultimoTs = 0;
      rafId = requestAnimationFrame(loop);
    }
  };

  // Inicializa tamanho e desenha 1 frame estático nítido
  const rect = canvas.getBoundingClientRect();
  aplicarCamera(Math.max(260, rect.width || 360), Math.max(190, rect.height || 230));
  atualizarElementos(0, 0);
  renderizarFrame();

  return {
    definirInteracao(ativo: boolean, mx = 0, my = 0) {
      estado.ativo = ativo;
      estado.alvoMx = Math.max(-1, Math.min(1, mx));
      estado.alvoMy = Math.max(-1, Math.min(1, my));
      if (estado.reduzirMovimento) {
        renderizarFrame();
        return;
      }
      garantirLoop();
    },
    redimensionar(largura: number, altura: number) {
      if (destruido || largura <= 0 || altura <= 0) return;
      aplicarCamera(largura, altura);
      renderizarFrame();
    },
    destruir() {
      destruido = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      scene.traverse(obj => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach(m => m.dispose());
        }
      });
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
    }
  };
}

// ============================================================================
// ILUMINAÇÃO POR AMBIENTE
// ============================================================================
function configurarLuzes(scene: THREE.Scene, tipo: AmbienteVertice) {
  const amb = new THREE.AmbientLight(
    tipo === 'aps' ? 0x93c5fd : tipo === 'admin' ? 0xdbeafe : 0xffffff,
    tipo === 'aps' ? 0.65 : 0.8
  );
  scene.add(amb);

  const sol = new THREE.DirectionalLight(0xffffff, tipo === 'aps' ? 1.55 : 1.75);
  sol.position.set(7, 12, 6);
  sol.castShadow = true;
  sol.shadow.mapSize.set(512, 512);
  sol.shadow.camera.near = 1;
  sol.shadow.camera.far = 30;
  const d = 5.5;
  sol.shadow.camera.left = -d;
  sol.shadow.camera.right = d;
  sol.shadow.camera.top = d;
  sol.shadow.camera.bottom = -d;
  sol.shadow.bias = -0.0015;
  scene.add(sol);

  const preenchimento = new THREE.DirectionalLight(
    tipo === 'erp' ? 0xfbbf24 : tipo === 'aps' ? 0x22d3ee : 0x60a5fa,
    tipo === 'aps' ? 1.05 : 0.6
  );
  preenchimento.position.set(-7, 5, -5);
  scene.add(preenchimento);
}

function rbox(w: number, h: number, d: number, r = 0.06) {
  return new RoundedBoxGeometry(w, h, d, 2, r);
}

function sombra<T extends THREE.Object3D>(mesh: T, cast = true, receive = true): T {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

// ============================================================================
// 1. MAQUETE VÉRTICE ERP — Galpão, Estoque, Esteira, Caixas e Empilhadeira
// ============================================================================
function construirMaqueteErp(raiz: THREE.Group): (t: number, k: number) => void {
  const matPiso = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.75, metalness: 0.05 });
  const matBordaEscura = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5, metalness: 0.35 });
  const matOuro = new THREE.MeshStandardMaterial({ color: 0xf5b915, roughness: 0.32, metalness: 0.25 });
  const matOuroBrilho = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd99b00,
    emissiveIntensity: 0.18,
    roughness: 0.25,
    metalness: 0.4
  });
  const matGalpao = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.08 });
  const matCinzaMetal = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.55 });
  const matEstrutura = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.5, metalness: 0.5 });
  const matCaixa1 = new THREE.MeshStandardMaterial({ color: 0xd69e5c, roughness: 0.7 });
  const matCaixa2 = new THREE.MeshStandardMaterial({ color: 0xc28542, roughness: 0.72 });
  const matPalete = new THREE.MeshStandardMaterial({ color: 0x9a6b3b, roughness: 0.8 });

  // Ilha isométrica chanfrada
  const baseSub = sombra(new THREE.Mesh(rbox(5.5, 0.26, 5.5, 0.12), matBordaEscura), false, true);
  baseSub.position.y = -0.24;
  raiz.add(baseSub);

  const frisoOuro = new THREE.Mesh(rbox(5.54, 0.07, 5.54, 0.04), matOuro);
  frisoOuro.position.y = -0.1;
  raiz.add(frisoOuro);

  const piso = sombra(new THREE.Mesh(rbox(5.36, 0.18, 5.36, 0.1), matPiso), false, true);
  piso.position.y = -0.02;
  raiz.add(piso);

  // Faixas amarelas de segurança logística no piso
  const faixaFrente = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.015, 0.08), matOuro);
  faixaFrente.position.set(0.3, 0.075, 1.95);
  raiz.add(faixaFrente);
  const faixaLat = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.015, 3.3), matOuro);
  faixaLat.position.set(-1.55, 0.075, 0.35);
  raiz.add(faixaLat);

  // Galpão industrial (fundo-esquerdo)
  const galpao = new THREE.Group();
  galpao.position.set(-1.45, 0.08, -1.25);
  const corpoGalpao = sombra(new THREE.Mesh(rbox(1.95, 1.45, 1.85, 0.08), matGalpao));
  corpoGalpao.position.y = 0.72;
  galpao.add(corpoGalpao);

  const tetoGalpao = sombra(new THREE.Mesh(rbox(1.65, 0.12, 1.55, 0.04), matCinzaMetal));
  tetoGalpao.position.y = 1.48;
  galpao.add(tetoGalpao);

  // Chaminés industriais
  for (const dx of [-0.35, 0.1]) {
    const chamine = sombra(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.42, 14), matCinzaMetal));
    chamine.position.set(dx, 1.72, -0.3);
    galpao.add(chamine);
  }

  // Portal de saída para esteira com moldura dourada
  const moldura = new THREE.Mesh(rbox(0.76, 0.78, 0.12, 0.03), matOuro);
  moldura.position.set(0.95, 0.46, 0.25);
  galpao.add(moldura);
  const vao = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.62, 0.15), matBordaEscura);
  vao.position.set(0.96, 0.44, 0.25);
  galpao.add(vao);
  raiz.add(galpao);

  // Mezanino industrial com guarda-corpo amarelo (fundo-centro)
  const mezanino = sombra(new THREE.Mesh(rbox(1.75, 0.1, 1.15, 0.03), matCinzaMetal));
  mezanino.position.set(0.45, 0.98, -1.78);
  raiz.add(mezanino);
  for (const px of [-0.35, 1.22]) {
    for (const pz of [-2.25, -1.3]) {
      const pilar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.92, 0.08), matEstrutura);
      pilar.position.set(px, 0.52, pz);
      raiz.add(pilar);
    }
  }
  const corrimao = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.05, 0.05), matOuro);
  corrimao.position.set(0.45, 1.28, -1.23);
  raiz.add(corrimao);
  for (const cx of [-0.38, 0.05, 0.45, 0.85, 1.28]) {
    const haste = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.04), matOuro);
    haste.position.set(cx, 1.13, -1.23);
    raiz.add(haste);
  }

  // Prateleiras de estoque (porta-paletes 3 níveis com caixas organizadas - direita)
  const estante = new THREE.Group();
  estante.position.set(1.88, 0.08, -0.45);
  for (const px of [-0.34, 0.34]) {
    for (const pz of [-0.95, -0.32, 0.32, 0.95]) {
      const coluna = sombra(new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.68, 0.06), matEstrutura));
      coluna.position.set(px, 0.84, pz);
      estante.add(coluna);
    }
  }
  const alturasNiveis = [0.16, 0.68, 1.2];
  alturasNiveis.forEach((y, ni) => {
    const longarina1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1.94), matOuro);
    longarina1.position.set(-0.34, y, 0);
    estante.add(longarina1);
    const longarina2 = longarina1.clone();
    longarina2.position.x = 0.34;
    estante.add(longarina2);

    for (const bz of [-0.62, 0, 0.62]) {
      const cx = sombra(
        new THREE.Mesh(rbox(0.46, 0.34, 0.44, 0.03), (ni + Math.round(bz)) % 2 === 0 ? matCaixa1 : matCaixa2)
      );
      cx.position.set(0, y + 0.21, bz);
      estante.add(cx);
    }
  });
  raiz.add(estante);

  // Esteira transportadora central + estação receptora
  const esteiraBase = sombra(new THREE.Mesh(rbox(2.55, 0.14, 0.56, 0.04), matEstrutura));
  esteiraBase.position.set(0.28, 0.38, -0.35);
  raiz.add(esteiraBase);
  for (const sx of [-0.75, 0.25, 1.25]) {
    const pe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.46), matCinzaMetal);
    pe.position.set(sx, 0.2, -0.35);
    raiz.add(pe);
  }
  for (let i = 0; i < 11; i++) {
    const rolete = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.48, 10), matCinzaMetal);
    rolete.rotation.x = Math.PI / 2;
    rolete.position.set(-0.85 + i * 0.22, 0.46, -0.35);
    raiz.add(rolete);
  }

  // Caixas animadas percorrendo a esteira
  const caixasEsteira: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const caixa = sombra(new THREE.Mesh(rbox(0.32, 0.26, 0.32, 0.03), i % 2 === 0 ? matCaixa1 : matOuro));
    caixa.position.set(-0.7 + i * 0.78, 0.6, -0.35);
    raiz.add(caixa);
    caixasEsteira.push(caixa);
  }

  // Pequeno braço classificador amarelo ao lado da esteira
  const bracoLog = new THREE.Group();
  bracoLog.position.set(0.15, 0.08, 0.28);
  const pedBraco = sombra(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.22, 16), matBordaEscura));
  pedBraco.position.y = 0.11;
  bracoLog.add(pedBraco);
  const pivoBraco = new THREE.Group();
  pivoBraco.position.y = 0.22;
  const haste1 = sombra(new THREE.Mesh(rbox(0.12, 0.56, 0.12, 0.03), matOuro));
  haste1.position.set(0, 0.26, -0.06);
  haste1.rotation.x = -0.25;
  pivoBraco.add(haste1);
  const haste2 = sombra(new THREE.Mesh(rbox(0.1, 0.42, 0.1, 0.03), matOuro));
  haste2.position.set(0, 0.52, -0.26);
  haste2.rotation.x = -0.9;
  pivoBraco.add(haste2);
  bracoLog.add(pivoBraco);
  raiz.add(bracoLog);

  // Caixas/paletes organizados na expedição frontal-esquerda
  for (let i = 0; i < 3; i++) {
    const pal = sombra(new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.07, 0.56), matPalete));
    pal.position.set(-1.85 + i * 0.68, 0.11, 1.15);
    raiz.add(pal);
    const bloco = sombra(new THREE.Mesh(rbox(0.48, 0.42, 0.48, 0.04), i === 1 ? matCinzaMetal : matCaixa1));
    bloco.position.set(-1.85 + i * 0.68, 0.35, 1.15);
    raiz.add(bloco);
  }

  // Empilhadeira 3D (amarela e preta com garfos e carga)
  const empilhadeira = new THREE.Group();
  const empBaseX = 0.55;
  const empBaseZ = 1.38;
  empilhadeira.position.set(empBaseX, 0.08, empBaseZ);

  const chassi = sombra(new THREE.Mesh(rbox(0.82, 0.34, 0.54, 0.06), matOuro));
  chassi.position.set(0.1, 0.26, 0);
  empilhadeira.add(chassi);

  const contrapeso = sombra(new THREE.Mesh(rbox(0.24, 0.38, 0.52, 0.06), matBordaEscura));
  contrapeso.position.set(0.44, 0.28, 0);
  empilhadeira.add(contrapeso);

  // Cabine de proteção
  const tetoCab = new THREE.Mesh(rbox(0.52, 0.05, 0.48, 0.02), matBordaEscura);
  tetoCab.position.set(0.12, 0.82, 0);
  empilhadeira.add(tetoCab);
  for (const cx of [-0.1, 0.34]) {
    for (const cz of [-0.21, 0.21]) {
      const colCab = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.04), matBordaEscura);
      colCab.position.set(cx, 0.6, cz);
      empilhadeira.add(colCab);
    }
  }

  // Mastro frontal + garfos + palete elevado
  for (const mz of [-0.16, 0.16]) {
    const mastro = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.88, 0.05), matBordaEscura);
    mastro.position.set(-0.34, 0.52, mz);
    empilhadeira.add(mastro);
  }
  const garfoGrupo = new THREE.Group();
  for (const gz of [-0.14, 0.14]) {
    const garfo = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.03, 0.06), matCinzaMetal);
    garfo.position.set(-0.6, 0.16, gz);
    garfoGrupo.add(garfo);
  }
  const palEmp = sombra(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.48), matPalete));
  palEmp.position.set(-0.62, 0.21, 0);
  garfoGrupo.add(palEmp);
  const cargaEmp = sombra(new THREE.Mesh(rbox(0.42, 0.36, 0.42, 0.03), matCaixa1));
  cargaEmp.position.set(-0.62, 0.42, 0);
  garfoGrupo.add(cargaEmp);
  empilhadeira.add(garfoGrupo);

  // 4 rodas
  for (const rx of [-0.18, 0.34]) {
    for (const rz of [-0.27, 0.27]) {
      const roda = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 14), matBordaEscura);
      roda.rotation.x = Math.PI / 2;
      roda.position.set(rx, 0.11, rz);
      empilhadeira.add(roda);
    }
  }
  raiz.add(empilhadeira);

  // Elementos flutuantes discretos de gestão/KPIs
  const flutuantes: { mesh: THREE.Object3D; baseY: number; fase: number }[] = [];
  const criarTagGestao = (x: number, y: number, z: number, fase: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const card = sombra(new THREE.Mesh(rbox(0.66, 0.38, 0.06, 0.03), matGalpao), true, false);
    g.add(card);
    const barra1 = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.07), matOuroBrilho);
    barra1.position.set(-0.04, 0.08, 0);
    g.add(barra1);
    const barra2 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.07), matBordaEscura);
    barra2.position.set(-0.11, -0.06, 0);
    g.add(barra2);
    g.rotation.y = Math.PI / 4;
    raiz.add(g);
    flutuantes.push({ mesh: g, baseY: y, fase });
  };
  criarTagGestao(-0.95, 2.05, -0.65, 0);
  criarTagGestao(1.75, 2.02, -0.35, 1.8);

  return (t: number, k: number) => {
    // Empilhadeira movimenta-se lentamente pelo corredor e eleva sutilmente o garfo
    empilhadeira.position.x = empBaseX - Math.sin(t * 1.15) * 0.46 * k;
    garfoGrupo.position.y = (0.06 + Math.sin(t * 1.6) * 0.06) * k;

    // Caixas percorrem suavemente a esteira transportadora
    const inicioX = -0.82;
    const faixaX = 2.22;
    caixasEsteira.forEach((cx, idx) => {
      const baseOffset = idx * (faixaX / 3);
      const desloc = ((baseOffset + t * 0.58 * k) % faixaX);
      cx.position.x = inicioX + (k > 0.001 ? desloc : idx * 0.74);
    });

    // Braço logístico acompanha sutilmente o fluxo
    pivoBraco.rotation.y = Math.sin(t * 1.9) * 0.32 * k;

    // Indicadores de gestão flutuam discretamente
    flutuantes.forEach(f => {
      f.mesh.position.y = f.baseY + Math.sin(t * 2.1 + f.fase) * 0.09 * k;
    });
  };
}

// ============================================================================
// 2. MAQUETE VÉRTICE APS — Fábrica Inteligente, CNC, Engrenagens, Robô e Gráficos
// ============================================================================
function construirMaqueteAps(raiz: THREE.Group): (t: number, k: number) => void {
  const matBase = new THREE.MeshStandardMaterial({ color: 0x0b172a, roughness: 0.45, metalness: 0.45 });
  const matPiso = new THREE.MeshStandardMaterial({ color: 0x10213a, roughness: 0.38, metalness: 0.35 });
  const matMetalClaro = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.55 });
  const matMetalAzul = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.35, metalness: 0.6 });
  const matCianoGlow = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.85,
    roughness: 0.2,
    metalness: 0.2
  });
  const matAzulGlow = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.65,
    roughness: 0.25,
    metalness: 0.3
  });
  const matHoloPainel = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x0369a1,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.34,
    roughness: 0.15
  });

  // Plataforma dark-navy tecnológica
  const sub = sombra(new THREE.Mesh(rbox(5.5, 0.26, 5.5, 0.12), matBase), false, true);
  sub.position.y = -0.24;
  raiz.add(sub);

  const anelCiano = new THREE.Mesh(rbox(5.54, 0.05, 5.54, 0.04), matCianoGlow);
  anelCiano.position.y = -0.1;
  raiz.add(anelCiano);

  const piso = sombra(new THREE.Mesh(rbox(5.36, 0.18, 5.36, 0.1), matPiso), false, true);
  piso.position.y = -0.02;
  raiz.add(piso);

  // Linhas luminosas conectando as máquinas no piso + pulsos animados
  const trilhas: { x: number; z: number; w: number; d: number }[] = [
    { x: 0, z: 0.25, w: 3.6, d: 0.05 },
    { x: -1.1, z: -0.4, w: 0.05, d: 2.3 },
    { x: 1.15, z: -0.2, w: 0.05, d: 2.5 },
    { x: 0.1, z: 1.45, w: 2.8, d: 0.05 }
  ];
  for (const tr of trilhas) {
    const linha = new THREE.Mesh(new THREE.BoxGeometry(tr.w, 0.018, tr.d), matAzulGlow);
    linha.position.set(tr.x, 0.076, tr.z);
    raiz.add(linha);
  }

  const pulsos: { mesh: THREE.Mesh; eixo: 'x' | 'z'; fixo: number; ini: number; fim: number; offset: number }[] = [];
  const criarPulso = (eixo: 'x' | 'z', fixo: number, ini: number, fim: number, offset: number) => {
    const p = new THREE.Mesh(rbox(0.22, 0.04, 0.1, 0.02), matCianoGlow);
    if (eixo === 'z') p.rotation.y = Math.PI / 2;
    p.position.y = 0.09;
    raiz.add(p);
    pulsos.push({ mesh: p, eixo, fixo, ini, fim, offset });
  };
  criarPulso('x', 0.25, -1.7, 1.7, 0);
  criarPulso('z', -1.1, -1.4, 0.8, 0.35);
  criarPulso('z', 1.15, -1.3, 1.1, 0.65);
  criarPulso('x', 1.45, -1.2, 1.4, 0.5);

  // Duas Máquinas CNC modernas
  const criarCnc = (x: number, z: number, rotY = 0) => {
    const cnc = new THREE.Group();
    cnc.position.set(x, 0.08, z);
    cnc.rotation.y = rotY;
    const gab = sombra(new THREE.Mesh(rbox(1.38, 1.05, 1.02, 0.07), matMetalClaro));
    gab.position.y = 0.52;
    cnc.add(gab);
    const saia = new THREE.Mesh(rbox(1.4, 0.26, 1.04, 0.04), matMetalAzul);
    saia.position.y = 0.14;
    cnc.add(saia);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.44, 0.06), matHoloPainel);
    visor.position.set(-0.12, 0.64, 0.5);
    cnc.add(visor);
    const led = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 12), matCianoGlow);
    led.position.set(0.5, 1.12, 0.3);
    cnc.add(led);
    raiz.add(cnc);
  };
  criarCnc(-1.25, -1.15, 0);
  criarCnc(1.15, -1.15, -Math.PI / 2);

  // Esteira industrial automatizada (frente-esquerda)
  const esteira = sombra(new THREE.Mesh(rbox(1.9, 0.22, 0.52, 0.04), matMetalAzul));
  esteira.position.set(-0.95, 0.22, 1.15);
  raiz.add(esteira);
  const pecasEsteira: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const peca = sombra(new THREE.Mesh(rbox(0.24, 0.16, 0.24, 0.03), i === 1 ? matCianoGlow : matMetalClaro));
    peca.position.set(-1.55 + i * 0.6, 0.41, 1.15);
    raiz.add(peca);
    pecasEsteira.push(peca);
  }

  // Braço robótico 6 eixos no centro da célula inteligente
  const roboBase = new THREE.Group();
  roboBase.position.set(-0.05, 0.08, 0.18);
  const ped = sombra(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.22, 20), matMetalAzul));
  ped.position.y = 0.11;
  roboBase.add(ped);
  const anelBase = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 20), matCianoGlow);
  anelBase.position.y = 0.23;
  roboBase.add(anelBase);

  const roboTorre = new THREE.Group();
  roboTorre.position.y = 0.25;
  const ombro = sombra(new THREE.Mesh(rbox(0.26, 0.28, 0.26, 0.05), matMetalClaro));
  ombro.position.y = 0.14;
  roboTorre.add(ombro);

  const bracoInf = new THREE.Group();
  bracoInf.position.y = 0.24;
  const hasteInf = sombra(new THREE.Mesh(rbox(0.15, 0.72, 0.15, 0.04), matMetalClaro));
  hasteInf.position.y = 0.34;
  bracoInf.add(hasteInf);
  const junta = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.2, 14), matCianoGlow);
  junta.rotation.z = Math.PI / 2;
  junta.position.y = 0.7;
  bracoInf.add(junta);

  const bracoSup = new THREE.Group();
  bracoSup.position.y = 0.7;
  bracoSup.rotation.x = 0.75;
  const hasteSup = sombra(new THREE.Mesh(rbox(0.12, 0.58, 0.12, 0.03), matMetalAzul));
  hasteSup.position.y = 0.27;
  bracoSup.add(hasteSup);
  const garra = new THREE.Mesh(rbox(0.2, 0.1, 0.14, 0.02), matCianoGlow);
  garra.position.y = 0.58;
  bracoSup.add(garra);

  bracoInf.add(bracoSup);
  roboTorre.add(bracoInf);
  roboBase.add(roboTorre);
  raiz.add(roboBase);

  // Par de engrenagens 3D engrenadas (frente-direita)
  const criarEngrenagem = (raio: number, dentes: number, mat: THREE.Material) => {
    const g = new THREE.Group();
    const disco = sombra(new THREE.Mesh(new THREE.CylinderGeometry(raio, raio, 0.12, 24), mat));
    disco.rotation.x = Math.PI / 2;
    g.add(disco);
    const miolo = new THREE.Mesh(new THREE.CylinderGeometry(raio * 0.38, raio * 0.38, 0.15, 16), matBase);
    miolo.rotation.x = Math.PI / 2;
    g.add(miolo);
    for (let i = 0; i < dentes; i++) {
      const ang = (i / dentes) * Math.PI * 2;
      const dente = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.11), mat);
      dente.position.set(Math.cos(ang) * (raio + 0.04), Math.sin(ang) * (raio + 0.04), 0);
      dente.rotation.z = ang;
      g.add(dente);
    }
    return g;
  };
  const suporteEng = new THREE.Group();
  suporteEng.position.set(1.48, 0.62, 1.05);
  suporteEng.rotation.y = -Math.PI / 5;
  const engMaior = criarEngrenagem(0.38, 10, matCianoGlow);
  engMaior.position.set(-0.22, 0.06, 0);
  const engMenor = criarEngrenagem(0.26, 8, matMetalClaro);
  engMenor.position.set(0.36, -0.14, 0);
  suporteEng.add(engMaior, engMenor);
  raiz.add(suporteEng);

  // Gráficos de produção flutuantes + painel Gantt de programação
  const painelGantt = new THREE.Group();
  painelGantt.position.set(-1.35, 1.98, -0.85);
  painelGantt.rotation.y = Math.PI / 5;
  const telaGantt = new THREE.Mesh(rbox(1.38, 0.78, 0.04, 0.03), matHoloPainel);
  painelGantt.add(telaGantt);
  const barrasGantt: THREE.Mesh[] = [];
  [-0.2, 0.02, 0.22].forEach((py, idx) => {
    const b = new THREE.Mesh(rbox(0.55 + idx * 0.14, 0.1, 0.06, 0.02), idx === 1 ? matCianoGlow : matAzulGlow);
    b.position.set(-0.18 + idx * 0.15, py, 0.02);
    painelGantt.add(b);
    barrasGantt.push(b);
  });
  raiz.add(painelGantt);

  // Gráfico de colunas 3D flutuante (direita-superior)
  const graficoGrupo = new THREE.Group();
  graficoGrupo.position.set(1.35, 1.82, -0.75);
  graficoGrupo.rotation.y = -Math.PI / 5;
  const telaGraf = new THREE.Mesh(rbox(1.25, 0.82, 0.04, 0.03), matHoloPainel);
  telaGraf.position.y = 0.24;
  graficoGrupo.add(telaGraf);
  const colunasGraf: { mesh: THREE.Mesh; altBase: number; fase: number }[] = [];
  const alturas = [0.28, 0.48, 0.36, 0.62, 0.52];
  alturas.forEach((h, i) => {
    const col = new THREE.Mesh(rbox(0.12, 1, 0.06, 0.02), i >= 3 ? matCianoGlow : matAzulGlow);
    col.scale.y = h;
    col.position.set(-0.38 + i * 0.19, -0.06 + h / 2, 0.03);
    graficoGrupo.add(col);
    colunasGraf.push({ mesh: col, altBase: h, fase: i * 0.9 });
  });
  raiz.add(graficoGrupo);

  return (t: number, k: number) => {
    // Engrenagens giram lentamente em sentidos opostos
    engMaior.rotation.z = -t * 1.15 * k;
    engMenor.rotation.z = t * 1.68 * k + 0.22;

    // Braço robótico realiza movimento sutil multi-articular
    roboTorre.rotation.y = Math.sin(t * 1.25) * 0.55 * k;
    bracoInf.rotation.x = -0.18 + Math.sin(t * 1.6) * 0.16 * k;
    bracoSup.rotation.x = 0.75 + Math.cos(t * 1.6) * 0.2 * k;

    // Peças percorrem a esteira inteligente
    pecasEsteira.forEach((p, idx) => {
      const desloc = ((idx * 0.6 + t * 0.55 * k) % 1.8);
      p.position.x = -1.75 + (k > 0.001 ? desloc : idx * 0.6);
    });

    // Fluxo luminoso nas linhas de conexão entre máquinas
    pulsos.forEach(pl => {
      const prog = (pl.offset + t * 0.55 * k) % 1;
      const pos = pl.ini + (pl.fim - pl.ini) * prog;
      if (pl.eixo === 'x') {
        pl.mesh.position.set(pos, 0.09, pl.fixo);
      } else {
        pl.mesh.position.set(pl.fixo, 0.09, pos);
      }
    });

    // Gráficos e cronogramas flutuantes atualizam visualmente
    painelGantt.position.y = 1.98 + Math.sin(t * 1.8) * 0.07 * k;
    barrasGantt.forEach((b, i) => {
      b.position.x = -0.18 + i * 0.15 + Math.sin(t * 1.5 + i) * 0.08 * k;
    });

    graficoGrupo.position.y = 1.82 + Math.cos(t * 1.8) * 0.07 * k;
    colunasGraf.forEach(c => {
      const novaAlt = Math.max(0.16, c.altBase + Math.sin(t * 2.4 + c.fase) * 0.13 * k);
      c.mesh.scale.y = novaAlt;
      c.mesh.position.y = -0.06 + novaAlt / 2;
    });
  };
}

// ============================================================================
// 3. MAQUETE VÉRTICE ADMIN — Segurança, Usuários, Escudo, Cadeado e Acessos
// ============================================================================
function construirMaqueteAdmin(raiz: THREE.Group): (t: number, k: number) => void {
  const matGrafite = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.45 });
  const matGrafiteEscuro = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.5 });
  const matPrata = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.72 });
  const matPrataMed = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.32, metalness: 0.65 });
  const matAzul = new THREE.MeshStandardMaterial({
    color: 0x2563eb,
    emissive: 0x1d4ed8,
    emissiveIntensity: 0.32,
    roughness: 0.28,
    metalness: 0.35
  });
  const matAzulLuz = new THREE.MeshStandardMaterial({
    color: 0x60a5fa,
    emissive: 0x3b82f6,
    emissiveIntensity: 0.75,
    roughness: 0.2
  });
  const matOuro = new THREE.MeshStandardMaterial({
    color: 0xf5b915,
    emissive: 0xb45309,
    emissiveIntensity: 0.22,
    roughness: 0.25,
    metalness: 0.65
  });
  const matCard = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.15 });

  // Plataforma grafite & prata com detalhe dourado sutil
  const sub = sombra(new THREE.Mesh(rbox(5.5, 0.26, 5.5, 0.12), matGrafiteEscuro), false, true);
  sub.position.y = -0.24;
  raiz.add(sub);

  const frisoPrata = new THREE.Mesh(rbox(5.54, 0.05, 5.54, 0.04), matPrataMed);
  frisoPrata.position.y = -0.1;
  raiz.add(frisoPrata);

  const piso = sombra(new THREE.Mesh(rbox(5.36, 0.18, 5.36, 0.1), matGrafite), false, true);
  piso.position.y = -0.02;
  raiz.add(piso);

  // Console central de controle de acessos e auditoria (fundo-centro)
  const consoleGrp = new THREE.Group();
  consoleGrp.position.set(-0.25, 0.08, -0.95);
  const suporte = sombra(new THREE.Mesh(rbox(0.7, 0.45, 0.45, 0.04), matPrataMed));
  suporte.position.y = 0.22;
  consoleGrp.add(suporte);

  const molduraTela = sombra(new THREE.Mesh(rbox(2.15, 1.32, 0.14, 0.06), matGrafiteEscuro));
  molduraTela.position.y = 1.02;
  consoleGrp.add(molduraTela);

  const telaFundo = new THREE.Mesh(rbox(1.96, 1.14, 0.04, 0.03), matCard);
  telaFundo.position.set(0, 1.02, 0.07);
  consoleGrp.add(telaFundo);

  // Linhas de permissões e toggles dentro da tela central
  [-0.3, 0.02, 0.34].forEach((ly, idx) => {
    const toggle = new THREE.Mesh(rbox(0.32, 0.14, 0.05, 0.05), idx === 0 ? matOuro : matAzul);
    toggle.position.set(-0.62, 1.02 + ly, 0.1);
    consoleGrp.add(toggle);
    const barra = new THREE.Mesh(rbox(0.95, 0.1, 0.04, 0.03), idx === 0 ? matGrafite : matPrataMed);
    barra.position.set(0.18, 1.02 + ly, 0.1);
    consoleGrp.add(barra);
  });
  raiz.add(consoleGrp);

  // Torre de auditoria/segurança (fundo-esquerdo)
  const servidor = sombra(new THREE.Mesh(rbox(0.85, 1.38, 0.85, 0.06), matGrafiteEscuro));
  servidor.position.set(-1.82, 0.77, -1.15);
  raiz.add(servidor);
  for (let i = 0; i < 3; i++) {
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.04), i === 0 ? matOuro : matAzulLuz);
    led.position.set(-1.82, 0.48 + i * 0.34, -0.71);
    raiz.add(led);
  }

  // Escudo de Segurança 3D (direita)
  const escudoGrupo = new THREE.Group();
  escudoGrupo.position.set(1.52, 1.05, -0.25);
  escudoGrupo.rotation.y = -Math.PI / 6;

  const shapeEscudo = new THREE.Shape();
  shapeEscudo.moveTo(0, 0.72);
  shapeEscudo.lineTo(0.56, 0.52);
  shapeEscudo.lineTo(0.52, -0.05);
  shapeEscudo.quadraticCurveTo(0.42, -0.52, 0, -0.76);
  shapeEscudo.quadraticCurveTo(-0.42, -0.52, -0.52, -0.05);
  shapeEscudo.lineTo(-0.56, 0.52);
  shapeEscudo.closePath();

  const geoEscudo = new THREE.ExtrudeGeometry(shapeEscudo, {
    depth: 0.14,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.04,
    bevelThickness: 0.04
  });
  const matEscudo = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    emissive: 0x2563eb,
    emissiveIntensity: 0.25,
    roughness: 0.22,
    metalness: 0.55
  });
  const malhaEscudo = sombra(new THREE.Mesh(geoEscudo, matEscudo));
  malhaEscudo.position.z = -0.07;
  escudoGrupo.add(malhaEscudo);

  // Brasão dourado de verificação no centro do escudo
  const check1 = new THREE.Mesh(rbox(0.11, 0.28, 0.08, 0.02), matOuro);
  check1.rotation.z = 0.65;
  check1.position.set(-0.1, -0.08, 0.11);
  const check2 = new THREE.Mesh(rbox(0.11, 0.48, 0.08, 0.02), matOuro);
  check2.rotation.z = -0.62;
  check2.position.set(0.12, 0.03, 0.11);
  escudoGrupo.add(check1, check2);
  raiz.add(escudoGrupo);

  // Cadeado 3D metálico com haste articulada (frente-centro)
  const cadeado = new THREE.Group();
  cadeado.position.set(0.22, 0.08, 0.85);
  cadeado.rotation.y = Math.PI / 7;

  const corpoCad = sombra(new THREE.Mesh(rbox(0.84, 0.72, 0.38, 0.08), matPrata));
  corpoCad.position.y = 0.38;
  cadeado.add(corpoCad);

  const mioloChave = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 14), matOuro);
  mioloChave.rotation.x = Math.PI / 2;
  mioloChave.position.set(0, 0.42, 0.19);
  cadeado.add(mioloChave);
  const rasgoChave = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.06), matGrafiteEscuro);
  rasgoChave.position.set(0, 0.3, 0.19);
  cadeado.add(rasgoChave);

  // Arco / haste do cadeado (pivota e sobe na animação de abertura/fechamento)
  const hastePivo = new THREE.Group();
  hastePivo.position.set(-0.22, 0.72, 0);
  const arco = sombra(new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.065, 12, 24, Math.PI), matOuro));
  arco.position.set(0.22, 0.14, 0);
  hastePivo.add(arco);
  const pernaEsq = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.2, 12), matOuro);
  pernaEsq.position.set(0, 0.05, 0);
  const pernaDir = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.2, 12), matOuro);
  pernaDir.position.set(0.44, 0.05, 0);
  hastePivo.add(pernaEsq, pernaDir);
  cadeado.add(hastePivo);
  raiz.add(cadeado);

  // Três Avatares 3D representando usuários e níveis de acesso (Admin, Gestor, Operador)
  const avatares: { grp: THREE.Group; baseY: number; fase: number }[] = [];
  const configsAvatar = [
    { x: -1.55, z: 0.45, mat: matOuro, fase: 0 },
    { x: -1.05, z: 1.55, mat: matAzul, fase: 1.4 },
    { x: 1.45, z: 1.38, mat: matPrata, fase: 2.7 }
  ];
  for (const cfg of configsAvatar) {
    const av = new THREE.Group();
    const baseY = 0.18;
    av.position.set(cfg.x, baseY, cfg.z);

    const pedAv = sombra(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.1, 18), matGrafiteEscuro));
    av.add(pedAv);
    const anelAv = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.025, 8, 22), cfg.mat);
    anelAv.rotation.x = Math.PI / 2;
    anelAv.position.y = 0.06;
    av.add(anelAv);

    const torso = sombra(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.36, 16), cfg.mat));
    torso.position.y = 0.28;
    av.add(torso);
    const cabeca = sombra(new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 16), matPrata));
    cabeca.position.y = 0.62;
    av.add(cabeca);

    raiz.add(av);
    avatares.push({ grp: av, baseY, fase: cfg.fase });
  }

  // Cartões de identificação flutuantes (ID Cards)
  const cartoes: { grp: THREE.Group; baseY: number; baseZ: number; fase: number }[] = [];
  const criarCartaoId = (x: number, y: number, z: number, rotY: number, matDestaque: THREE.Material, fase: number) => {
    const c = new THREE.Group();
    c.position.set(x, y, z);
    c.rotation.y = rotY;
    const placa = sombra(new THREE.Mesh(rbox(0.88, 0.54, 0.05, 0.04), matCard), true, false);
    c.add(placa);
    const foto = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 14), matDestaque);
    foto.rotation.x = Math.PI / 2;
    foto.position.set(-0.24, 0.04, 0.01);
    c.add(foto);
    const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.06), matGrafite);
    l1.position.set(0.14, 0.1, 0.01);
    const l2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.06), matDestaque);
    l2.position.set(0.1, -0.05, 0.01);
    c.add(l1, l2);
    raiz.add(c);
    cartoes.push({ grp: c, baseY: y, baseZ: z, fase });
  };
  criarCartaoId(-1.42, 1.78, 0.15, Math.PI / 5, matOuro, 0.4);
  criarCartaoId(0.95, 2.02, -0.95, -Math.PI / 6, matAzul, 2.1);

  // Linhas de conexão entre usuários e sistemas que acendem progressivamente
  const nosConexao: { mat: THREE.MeshStandardMaterial; idx: number }[] = [];
  const pontosNo: [number, number][] = [
    [-1.25, 0.1],
    [-0.85, -0.3],
    [-0.65, 1.15],
    [-0.25, 0.95],
    [0.82, 1.1],
    [1.15, 0.55]
  ];
  pontosNo.forEach(([nx, nz], idx) => {
    const m = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x2563eb,
      emissiveIntensity: 0.15,
      roughness: 0.25
    });
    const no = new THREE.Mesh(rbox(0.24, 0.03, 0.09, 0.02), m);
    no.position.set(nx, 0.085, nz);
    no.rotation.y = idx % 2 === 0 ? 0.6 : -0.5;
    raiz.add(no);
    nosConexao.push({ mat: m, idx });
  });

  return (t: number, k: number) => {
    // Avatares flutuam suavemente
    avatares.forEach(a => {
      a.grp.position.y = a.baseY + Math.sin(t * 1.9 + a.fase) * 0.09 * k;
    });

    // Cartões de usuários movimentam-se em profundidade e altura
    cartoes.forEach(c => {
      c.grp.position.y = c.baseY + Math.sin(t * 1.7 + c.fase) * 0.1 * k;
      c.grp.position.z = c.baseZ + Math.cos(t * 1.4 + c.fase) * 0.06 * k;
    });

    // Escudo recebe efeito de iluminação progressiva
    matEscudo.emissiveIntensity = 0.25 + (0.45 + Math.sin(t * 2.6) * 0.25) * k;
    escudoGrupo.position.y = 1.05 + Math.sin(t * 1.8) * 0.07 * k;

    // Cadeado realiza animação suave de abertura e fechamento da haste
    const abertura = Math.max(0, Math.sin(t * 1.55)) * k;
    hastePivo.position.y = 0.72 + abertura * 0.15;
    hastePivo.rotation.y = abertura * 0.38;

    // Conexões entre usuários e sistemas acendem progressivamente
    const onda = (t * 2.2) % nosConexao.length;
    nosConexao.forEach(n => {
      const dist = Math.abs(((onda - n.idx + nosConexao.length) % nosConexao.length));
      const brilho = Math.max(0, 1 - dist * 0.65);
      n.mat.emissiveIntensity = 0.15 + brilho * 1.05 * k;
    });
  };
}
