import * as THREE from 'three';
import { criarItem } from './galpao-itens';
import * as TX from './galpao-texturas';

export interface DadosCaixa { codigo: string; descricao: string; cor: string; }

const PAREDE = 0.012;
const FLOCOS = 46;
/** Segundos de animação para abrir por completo. */
const DURACAO = 3.1;
const INICIO_ITEM = 1.85;
const FIM_ITEM = 2.95;
/** Giro do item (rad/s) e ângulo em que ele aparece. */
const GIRO = 0.55;
const FRENTE = 0.1;

const trecho = (t: number, a: number, b: number) => THREE.MathUtils.clamp((t - a) / (b - a), 0, 1);
const suave = (x: number) => x * x * (3 - 2 * x);
/** Passa um pouco do alvo e volta (dá "peso" às abas e ao item). */
const mola = (x: number) => 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2);

/**
 * A caixa que sai do palete, abre as abas e mostra o item.
 * Toda a pose depende só de `tempo`: fechar é a mesma animação de trás para
 * frente, e dá para inverter no meio sem saltos.
 */
export class CaixaAberta {
  readonly grupo = new THREE.Group();
  /** Centro da cena da caixa aberta (para onde a câmera olha). */
  readonly foco: THREE.Vector3;
  private tempo: number;
  private sentido: 1 | -1 = 1;
  private giro: number;
  /** Hélices e afins: giram sozinhas enquanto a caixa está aberta. */
  private rotores: THREE.Object3D[] = [];
  private abasLado: { eixo: THREE.Group; s: number }[] = [];
  private abasPonta: { eixo: THREE.Group; s: number }[] = [];
  private fita: THREE.Mesh;
  private item: THREE.Group;
  private flocos: THREE.InstancedMesh;
  private particulas: { p: THREE.Vector3; v: THREE.Vector3; r: number }[] = [];
  private vidaFlocos = -1;
  private aux = new THREE.Object3D();

  constructor(
    dados: DadosCaixa,
    private tam: { w: number; h: number; d: number },
    private origem: THREE.Vector3,
    private destino: THREE.Vector3,
    frente: 1 | -1,
    papelao: THREE.Material,
    private luz: THREE.PointLight,
    atraso: number,
    semAnimacao: boolean,
  ) {
    this.tempo = semAnimacao ? DURACAO : -atraso;
    // o item termina de subir mostrando a frente para a câmera
    this.giro = FRENTE - GIRO * (FIM_ITEM - Math.min(this.tempo, FIM_ITEM));
    this.foco = destino.clone().add(new THREE.Vector3(0, 0.3, 0));
    this.grupo.rotation.y = frente > 0 ? 0 : Math.PI;

    const { w, h, d } = tam;
    const dentro = new THREE.MeshStandardMaterial({ map: TX.papelao_liso(), roughness: 0.95 });
    const painel = (pw: number, ph: number, pd: number, face: number, x: number, y: number, z: number) => {
      // só a face externa leva o papelão com fita; o resto é o interior liso
      const mats: THREE.Material[] = Array(6).fill(dentro);
      mats[face] = papelao;
      const m = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), mats);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      this.grupo.add(m);
    };
    painel(PAREDE, h, d, 0, w / 2 - PAREDE / 2, 0, 0);
    painel(PAREDE, h, d, 1, -w / 2 + PAREDE / 2, 0, 0);
    painel(w - PAREDE * 2, PAREDE, d, 3, 0, -h / 2 + PAREDE / 2, 0);
    painel(w - PAREDE * 2, h, PAREDE, 4, 0, 0, d / 2 - PAREDE / 2);
    painel(w - PAREDE * 2, h, PAREDE, 5, 0, 0, -d / 2 + PAREDE / 2);

    const aba = (aw: number, ad: number, eixoX: number, eixoY: number, eixoZ: number, dx: number, dz: number) => {
      const eixo = new THREE.Group();
      eixo.position.set(eixoX, eixoY, eixoZ);
      const m = new THREE.Mesh(new THREE.BoxGeometry(aw, 0.006, ad), dentro);
      m.position.set(dx, 0, dz);
      m.castShadow = m.receiveShadow = true;
      eixo.add(m);
      this.grupo.add(eixo);
      return eixo;
    };
    for (const s of [1, -1]) {
      this.abasLado.push({ s, eixo: aba(w / 2 - 0.001, d, (s * w) / 2, h / 2 + 0.003, 0, (-s * w) / 4, 0) });
      this.abasPonta.push({ s, eixo: aba(w - PAREDE * 2, d * 0.36, 0, h / 2 - 0.005, (s * d) / 2, 0, -s * d * 0.18) });
    }

    const matFita = new THREE.MeshStandardMaterial({ color: 0xe0bd85, roughness: 0.3 });
    this.fita = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.002, d), matFita);
    this.grupo.add(this.fita);

    const etiqueta = new THREE.Mesh(
      new THREE.PlaneGeometry(0.29, 0.181),
      new THREE.MeshStandardMaterial({ map: TX.etiqueta_caixa(dados.codigo, dados.descricao, dados.cor), roughness: 0.6 })
    );
    etiqueta.position.set(0, 0.03, d / 2 + 0.002);
    this.grupo.add(etiqueta);

    this.item = criarItem(dados.codigo, dados.descricao, dados.cor, 0.46);
    this.item.traverse(o => { if (o.userData['rpm']) this.rotores.push(o); });
    this.grupo.add(this.item);

    this.flocos = new THREE.InstancedMesh(
      new THREE.CapsuleGeometry(0.009, 0.018, 3, 8),
      new THREE.MeshStandardMaterial({ color: 0xfaf6ea, roughness: 0.9 }),
      FLOCOS
    );
    this.flocos.frustumCulled = false;
    this.flocos.visible = false;
    this.grupo.add(this.flocos);

    this.luz.color.set(0xffe2b0);
    this.posar();
  }

  get fechando() { return this.sentido < 0; }

  fechar(semAnimacao: boolean) {
    this.sentido = -1;
    this.tempo = semAnimacao ? 0 : Math.min(this.tempo, DURACAO);
  }

  /** Avança a animação. Devolve false quando a caixa voltou ao palete. */
  atualizar(dt: number, girarItem: boolean): boolean {
    const antes = this.tempo;
    this.tempo = Math.min(DURACAO, this.tempo + dt * (this.sentido > 0 ? 1 : -1.9));
    if (this.sentido > 0 && antes < INICIO_ITEM && this.tempo >= INICIO_ITEM) this.soltarFlocos();
    if (girarItem) {
      this.giro += dt * GIRO;
      for (const r of this.rotores) r.rotation.z += dt * r.userData['rpm'];
    }
    this.posar();
    this.moverFlocos(dt);
    return this.sentido > 0 || this.tempo > 0;
  }

  descartar() {
    this.luz.intensity = 0;
    this.flocos.dispose();
    this.grupo.removeFromParent();
  }

  private posar() {
    const t = this.tempo, { h, d } = this.tam;

    // 1) desliza para fora do palete e só depois muda de altura
    const sai = suave(trecho(t, 0, 0.9)), sobe = suave(trecho(t, 0.45, 1.05));
    this.grupo.position.set(
      THREE.MathUtils.lerp(this.origem.x, this.destino.x, sobe),
      THREE.MathUtils.lerp(this.origem.y, this.destino.y, sobe),
      THREE.MathUtils.lerp(this.origem.z, this.destino.z, sai)
    );

    // 2) a fita é puxada
    const fita = 1 - suave(trecho(t, 1.0, 1.35));
    this.fita.visible = fita > 0.001;
    this.fita.scale.z = Math.max(fita, 0.001);
    this.fita.position.set(0, h / 2 + 0.007, (-d / 2) * (1 - fita));

    // 3) abas: primeiro as laterais, depois as das pontas
    const lado = mola(trecho(t, 1.3, 1.9)) * 2.25, ponta = mola(trecho(t, 1.55, 2.1)) * 2.1;
    for (const a of this.abasLado) a.eixo.rotation.z = -a.s * lado;
    for (const a of this.abasPonta) a.eixo.rotation.x = a.s * ponta;

    // 4) o item sobe, cresce e fica flutuando
    const x = trecho(t, INICIO_ITEM, FIM_ITEM), e = x > 0 ? mola(x) : 0;
    this.item.visible = t > 1.3;
    this.item.position.y = THREE.MathUtils.lerp(-h / 2 + 0.17, h / 2 + 0.31, e) + Math.sin(this.giro * 2) * 0.012 * x;
    this.item.scale.setScalar(THREE.MathUtils.lerp(0.62, 1, Math.min(1, e)));
    this.item.rotation.y = this.giro;

    this.luz.intensity = suave(trecho(t, 1.4, 2.2)) * 1.6;
    this.luz.position.copy(this.grupo.position).y += h * 0.35;
  }

  /** Flocos de proteção que saltam quando o item sai. */
  private soltarFlocos() {
    const { w, h, d } = this.tam;
    this.particulas = Array.from({ length: FLOCOS }, () => ({
      p: new THREE.Vector3((Math.random() - 0.5) * w * 0.7, h * 0.4, (Math.random() - 0.5) * d * 0.7),
      v: new THREE.Vector3((Math.random() - 0.5) * 1.3, 1.1 + Math.random() * 1.3, (Math.random() - 0.5) * 1.3),
      r: Math.random() * 6,
    }));
    this.vidaFlocos = 0;
    this.flocos.visible = true;
  }

  private moverFlocos(dt: number) {
    if (this.vidaFlocos < 0) return;
    this.vidaFlocos += dt;
    const escala = 1 - trecho(this.vidaFlocos, 0.8, 1.4);
    this.particulas.forEach((f, i) => {
      f.v.y -= 4.2 * dt;
      f.p.addScaledVector(f.v, dt);
      this.aux.position.copy(f.p);
      this.aux.rotation.set(f.r + this.vidaFlocos * 5, f.r * 2, this.vidaFlocos * 4);
      this.aux.scale.setScalar(Math.max(escala, 0.0001));
      this.aux.updateMatrix();
      this.flocos.setMatrixAt(i, this.aux.matrix);
    });
    this.flocos.instanceMatrix.needsUpdate = true;
    if (escala <= 0) { this.vidaFlocos = -1; this.flocos.visible = false; }
  }
}
