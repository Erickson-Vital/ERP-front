import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive, Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';

import { AuthService } from './core/auth.service';
import { ApiService } from './core/api.service';
import { AmbienteVertice, MENUS_ADMIN, MENUS_APS, MENUS_ERP, MenuItem } from './core/menus';
import { IconeComponent } from './shared/icone.component';
import { SeletorAmbienteComponent } from './shared/seletor-ambiente.component';

interface ItemBusca {
  label: string;
  grupo: string;
  route: string;
  icone: string;
  ambiente: AmbienteVertice | 'portal';
}

export interface BreadcrumbItem {
  label: string;
  route?: string;
}

const CHAVE_TEMA_ERP = 'vertice_erp_tema_escuro';
const CHAVE_TEMA_APS = 'vertice_aps_tema_claro';
const CHAVE_TEMA_ADMIN = 'vertice_admin_tema_escuro';
const CHAVE_SIDEBAR = 'vertice_sidebar_recolhida';
const CHAVE_ROTA_ERP = 'vertice_ultima_rota_erp';
const CHAVE_ROTA_APS = 'vertice_ultima_rota_aps';
const CHAVE_ROTA_ADMIN = 'vertice_ultima_rota_admin';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconeComponent, SeletorAmbienteComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent implements OnInit, OnDestroy {
  ambiente: AmbienteVertice = 'erp';
  sidebarRecolhida = false;
  ehMobile = false;

  menu: MenuItem[] = [];
  grupos: { nome: string; itens: MenuItem[] }[] = [];
  ehLogin = false;
  ehPortal = false;

  usuarioNome = '';
  usuarioLogin = '';
  empresaNome = '';
  isAdmin = false;
  podeAcessarErp = false;
  podeAcessarAps = false;
  podeAcessarAdmin = false;

  submenusAbertos: Record<string, boolean> = { roteiro: true };

  // Topo & Breadcrumbs
  grupoAtual = '';
  tituloAtual = 'Painel';
  breadcrumbs: BreadcrumbItem[] = [];
  agora = new Date();
  erpTemaEscuro = false;
  apsTemaClaro = false;
  adminTemaEscuro = false;
  private relogio?: ReturnType<typeof setInterval>;

  // Preservação da última rota de cada ambiente
  private ultimaRotaErp = '/painel';
  private ultimaRotaAps = '/aps/cockpit';
  private ultimaRotaAdmin = '/usuarios';

  // Pesquisa global (Ctrl+K)
  buscaAberta = false;
  termo = '';
  selecionado = 0;
  resultados: ItemBusca[] = [];
  @ViewChild('campoBusca') campoBusca?: ElementRef<HTMLInputElement>;

  constructor(private auth: AuthService, private api: ApiService, private router: Router) {}

  ngOnInit() {
    try {
      this.erpTemaEscuro = localStorage.getItem(CHAVE_TEMA_ERP) === '1';
      this.apsTemaClaro = localStorage.getItem(CHAVE_TEMA_APS) === '1';
      this.adminTemaEscuro = localStorage.getItem(CHAVE_TEMA_ADMIN) === '1';
      this.sidebarRecolhida = localStorage.getItem(CHAVE_SIDEBAR) === '1';
      this.ultimaRotaErp = sessionStorage.getItem(CHAVE_ROTA_ERP) || '/painel';
      this.ultimaRotaAps = sessionStorage.getItem(CHAVE_ROTA_APS) || '/aps/cockpit';
      this.ultimaRotaAdmin = sessionStorage.getItem(CHAVE_ROTA_ADMIN) || '/usuarios';
    } catch {}
    this.atualizarViewport();

    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => {
      this.sincronizarComRota();
    });
    this.sincronizarComRota();

    this.relogio = setInterval(() => (this.agora = new Date()), 30000);
  }

  ngOnDestroy() {
    if (this.relogio) clearInterval(this.relogio);
  }

  @HostListener('window:resize')
  atualizarViewport() {
    if (typeof window !== 'undefined') {
      this.ehMobile = window.innerWidth <= 900;
    }
  }

  get ehTelaCheia(): boolean {
    return this.ehLogin || this.ehPortal;
  }

  private sincronizarComRota() {
    const urlCompleta = this.router.url || '/';
    const urlLimpa = urlCompleta.split('?')[0];
    this.ehLogin = urlLimpa.startsWith('/login');
    this.ehPortal = urlLimpa === '/portal' || urlLimpa.startsWith('/portal/');

    if (!this.ehTelaCheia && urlLimpa !== '/') {
      if (urlLimpa === '/aps' || urlLimpa.startsWith('/aps/')) {
        this.ambiente = 'aps';
        this.ultimaRotaAps = urlCompleta;
        try { sessionStorage.setItem(CHAVE_ROTA_APS, urlCompleta); } catch {}
      } else if (urlLimpa.startsWith('/usuarios') || urlLimpa.startsWith('/auditoria')) {
        this.ambiente = 'admin';
        this.ultimaRotaAdmin = urlCompleta;
        try { sessionStorage.setItem(CHAVE_ROTA_ADMIN, urlCompleta); } catch {}
      } else {
        this.ambiente = 'erp';
        this.ultimaRotaErp = urlCompleta;
        try { sessionStorage.setItem(CHAVE_ROTA_ERP, urlCompleta); } catch {}
      }
    }

    this.aplicarIdentidadeVisual();
    this.sincronizarSubmenusPelaRota();
    this.atualizarMenu();
    this.atualizarTituloEBreadcrumbs();
  }

  // ---------- Ambiente & Identidade Visual ----------
  trocarAmbiente(alvo: AmbienteVertice) {
    if (!this.auth.podeAcessarAmbiente(alvo)) return;

    if (alvo === this.ambiente) {
      const home = this.auth.primeiraRotaAmbiente(alvo);
      if ((this.router.url || '').split('?')[0] !== home) {
        this.router.navigateByUrl(home);
      }
      return;
    }

    this.ambiente = alvo;
    this.aplicarIdentidadeVisual();
    this.atualizarMenu();

    if (alvo === 'aps') {
      const destinoAps = this.ultimaRotaAps && this.ultimaRotaAps.startsWith('/aps')
        ? this.ultimaRotaAps
        : this.auth.primeiraRotaAmbiente('aps');
      this.router.navigateByUrl(destinoAps);
    } else if (alvo === 'admin') {
      const destinoAdmin = this.ultimaRotaAdmin && (this.ultimaRotaAdmin.startsWith('/usuarios') || this.ultimaRotaAdmin.startsWith('/auditoria'))
        ? this.ultimaRotaAdmin
        : this.auth.primeiraRotaAmbiente('admin');
      this.router.navigateByUrl(destinoAdmin);
    } else {
      const destinoErp =
        this.ultimaRotaErp &&
        !this.ultimaRotaErp.startsWith('/aps') &&
        !this.ultimaRotaErp.startsWith('/usuarios') &&
        !this.ultimaRotaErp.startsWith('/auditoria') &&
        !this.ultimaRotaErp.startsWith('/login') &&
        !this.ultimaRotaErp.startsWith('/portal')
          ? this.ultimaRotaErp
          : this.auth.primeiraRotaAmbiente('erp');
      this.router.navigateByUrl(destinoErp);
    }
  }

  alternarSidebar() {
    this.sidebarRecolhida = !this.sidebarRecolhida;
    try { localStorage.setItem(CHAVE_SIDEBAR, this.sidebarRecolhida ? '1' : '0'); } catch {}
  }

  get modoEscuroAtivo(): boolean {
    if (this.ambiente === 'aps') return !this.apsTemaClaro;
    if (this.ambiente === 'admin') return this.adminTemaEscuro;
    return this.erpTemaEscuro;
  }

  alternarTemaAmbiente() {
    if (this.ambiente === 'aps') {
      this.apsTemaClaro = !this.apsTemaClaro;
      try { localStorage.setItem(CHAVE_TEMA_APS, this.apsTemaClaro ? '1' : '0'); } catch {}
    } else if (this.ambiente === 'admin') {
      this.adminTemaEscuro = !this.adminTemaEscuro;
      try { localStorage.setItem(CHAVE_TEMA_ADMIN, this.adminTemaEscuro ? '1' : '0'); } catch {}
    } else {
      this.erpTemaEscuro = !this.erpTemaEscuro;
      try { localStorage.setItem(CHAVE_TEMA_ERP, this.erpTemaEscuro ? '1' : '0'); } catch {}
    }
    this.aplicarIdentidadeVisual();
  }

  private aplicarIdentidadeVisual() {
    const raiz = document.documentElement;
    const ambEfetivo: AmbienteVertice = this.ehTelaCheia ? 'erp' : this.ambiente;
    raiz.setAttribute('data-env', ambEfetivo);
    if (this.ehTelaCheia) {
      raiz.removeAttribute('data-theme');
      return;
    }
    if (ambEfetivo === 'erp' && this.erpTemaEscuro) {
      raiz.setAttribute('data-theme', 'escuro');
    } else if (ambEfetivo === 'admin' && this.adminTemaEscuro) {
      raiz.setAttribute('data-theme', 'escuro');
    } else if (ambEfetivo === 'aps' && this.apsTemaClaro) {
      raiz.setAttribute('data-theme', 'claro');
    } else {
      raiz.removeAttribute('data-theme');
    }
  }

  // ---------- Menus da Sidebar ----------
  private sincronizarSubmenusPelaRota() {
    const url = this.router.url || '';
    for (const m of MENUS_ERP) {
      if (m.filhos?.length && url.startsWith(m.route)) {
        this.submenusAbertos[m.codigo] = true;
      }
    }
  }

  alternarSubmenu(codigo: string, event: Event) {
    event.preventDefault();
    event.stopPropagation();
    this.submenusAbertos[codigo] = !this.submenusAbertos[codigo];
  }

  submenuEstaAberto(codigo: string): boolean {
    return !!this.submenusAbertos[codigo];
  }

  itemPaiAtivo(item: MenuItem): boolean {
    const url = (this.router.url || '').split('?')[0];
    if (!item.filhos?.length) {
      return url === item.route || url.startsWith(item.route + '/');
    }
    const emFilho = item.filhos.some(f => url === f.route || url.startsWith(f.route + '/'));
    if (emFilho) return false;
    return url === item.route || url.startsWith(item.route + '/');
  }

  private atualizarMenu() {
    const s = this.auth.sessaoAtual;
    if (!s) {
      this.menu = [];
      this.grupos = [];
      this.podeAcessarErp = false;
      this.podeAcessarAps = false;
      this.podeAcessarAdmin = false;
      return;
    }
    this.usuarioNome = s.nome;
    this.usuarioLogin = s.login;
    this.empresaNome = s.empresaNome || 'Empresa Padrão';
    this.isAdmin = s.isAdmin;

    const erpPermitidos = MENUS_ERP.filter(m => this.auth.temAcesso(m.permissao ?? m.codigo));
    const apsPermitidos = MENUS_APS.filter(m => this.auth.temAcesso(m.permissao ?? m.codigo));
    const adminPermitidos = MENUS_ADMIN.filter(m => this.auth.temAcesso(m.permissao ?? m.codigo));

    this.podeAcessarErp = erpPermitidos.length > 0;
    this.podeAcessarAps = apsPermitidos.length > 0;
    this.podeAcessarAdmin = adminPermitidos.length > 0;

    this.menu =
      this.ambiente === 'aps'
        ? apsPermitidos
        : this.ambiente === 'admin'
          ? adminPermitidos
          : erpPermitidos;

    const nomes: string[] = [];
    for (const m of this.menu) {
      if (nomes.indexOf(m.grupo) < 0) nomes.push(m.grupo);
    }
    this.grupos = nomes.map(n => ({ nome: n, itens: this.menu.filter(m => m.grupo === n) }));
  }

  private localizarMenuPorUrl(url: string, catalogo: MenuItem[]): { item: MenuItem | null; sub: { label: string; route: string } | null } {
    for (const m of catalogo) {
      for (const f of m.filhos ?? []) {
        if (url === f.route || url.startsWith(f.route + '/')) {
          return { item: m, sub: f };
        }
      }
      if (url === m.route || url.startsWith(m.route + '/')) {
        return { item: m, sub: null };
      }
    }
    return { item: null, sub: null };
  }

  private atualizarTituloEBreadcrumbs() {
    const url = (this.router.url || '').split('?')[0];
    const catalogo = this.ambiente === 'aps' ? MENUS_APS : this.ambiente === 'admin' ? MENUS_ADMIN : MENUS_ERP;
    const homeProduto: BreadcrumbItem =
      this.ambiente === 'aps'
        ? { label: 'Vértice APS', route: this.auth.primeiraRotaAmbiente('aps') }
        : this.ambiente === 'admin'
          ? { label: 'Vértice Admin', route: this.auth.primeiraRotaAmbiente('admin') }
          : { label: 'Vértice ERP', route: this.auth.primeiraRotaAmbiente('erp') };

    const localizado = this.localizarMenuPorUrl(url, catalogo);
    const itemBase = localizado.item ?? (this.ambiente === 'aps' ? MENUS_APS[0] : null);
    const subAtivo = localizado.sub;

    const crumbs: BreadcrumbItem[] = [{ label: 'Portal', route: '/portal' }, homeProduto];
    if (itemBase) {
      crumbs.push({ label: itemBase.grupo });
      if (subAtivo) {
        crumbs.push({ label: itemBase.label, route: itemBase.route });
        const sufixo = this.sufixoAcaoRota(url, subAtivo.route);
        if (sufixo) {
          crumbs.push({ label: subAtivo.label, route: subAtivo.route });
          crumbs.push({ label: sufixo });
          this.tituloAtual = `${sufixo} — ${subAtivo.label}`;
        } else {
          crumbs.push({ label: subAtivo.label });
          this.tituloAtual = subAtivo.label;
        }
        this.grupoAtual = itemBase.label;
      } else {
        const sufixo = this.sufixoAcaoRota(url, itemBase.route);
        if (sufixo) {
          crumbs.push({ label: itemBase.label, route: itemBase.route });
          crumbs.push({ label: sufixo });
          this.tituloAtual = `${sufixo} — ${itemBase.label}`;
        } else {
          crumbs.push({ label: itemBase.label });
          this.tituloAtual = itemBase.label;
        }
        this.grupoAtual = itemBase.grupo;
      }
    } else {
      this.grupoAtual = this.ambiente === 'aps' ? 'Visão Geral' : this.ambiente === 'admin' ? 'Segurança' : 'Geral';
      this.tituloAtual = this.ambiente === 'aps' ? 'Cockpit Industrial' : this.ambiente === 'admin' ? 'Vértice Admin' : 'Vértice ERP';
    }

    this.breadcrumbs = crumbs;
  }

  private sufixoAcaoRota(url: string, baseRoute: string): string | null {
    if (url === baseRoute) return null;
    if (url.endsWith('/novo')) return 'Novo Cadastro';
    if (url.endsWith('/editar')) return 'Editar';
    if (url.endsWith('/visualizar')) return 'Visualizar';
    return null;
  }

  get subtituloMarca(): string {
    if (this.ambiente === 'aps') return 'APS · Central Industrial';
    if (this.ambiente === 'admin') return 'ADMIN · Governança';
    return 'ERP · Gestão Industrial';
  }

  get rotaMarca(): string {
    return this.auth.primeiraRotaAmbiente(this.ambiente);
  }

  get temSessaoAtiva(): boolean {
    return !this.ehTelaCheia && this.auth.autenticado && (this.podeAcessarErp || this.podeAcessarAps || this.podeAcessarAdmin);
  }

  // ---------- Pesquisa Global (Ctrl+K) ----------
  @HostListener('document:keydown', ['$event'])
  teclado(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && this.temSessaoAtiva) {
      e.preventDefault();
      this.buscaAberta ? this.fecharBusca() : this.abrirBusca();
      return;
    }
    if (!this.buscaAberta) return;
    if (e.key === 'Escape') { this.fecharBusca(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); this.selecionado = Math.min(this.resultados.length - 1, this.selecionado + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); this.selecionado = Math.max(0, this.selecionado - 1); }
    else if (e.key === 'Enter' && this.resultados[this.selecionado]) { e.preventDefault(); this.irPara(this.resultados[this.selecionado]); }
  }

  abrirBusca() {
    this.buscaAberta = true;
    this.termo = '';
    this.filtrar();
    setTimeout(() => this.campoBusca?.nativeElement.focus());
  }

  fecharBusca() { this.buscaAberta = false; }

  filtrar() {
    const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const t = norm(this.termo.trim());
    const portalItem: ItemBusca = { label: 'Portal de Acesso 3D', grupo: 'Ambientes Vértice', route: '/portal', icone: 'portal', ambiente: 'portal' };
    const erpItens: ItemBusca[] = [];
    const apsItens: ItemBusca[] = [];
    const adminItens: ItemBusca[] = [];

    for (const m of MENUS_ERP) {
      if (!this.auth.temAcesso(m.permissao ?? m.codigo)) continue;
      erpItens.push({ label: m.label, grupo: m.grupo, route: m.route, icone: m.icon, ambiente: 'erp' });
      for (const f of m.filhos ?? []) {
        erpItens.push({ label: f.label, grupo: m.label, route: f.route, icone: f.icon, ambiente: 'erp' });
      }
    }
    for (const m of MENUS_APS) {
      if (!this.auth.temAcesso(m.permissao ?? m.codigo)) continue;
      apsItens.push({ label: m.label, grupo: m.grupo, route: m.route, icone: m.icon, ambiente: 'aps' });
    }
    for (const m of MENUS_ADMIN) {
      if (!this.auth.temAcesso(m.permissao ?? m.codigo)) continue;
      adminItens.push({ label: m.label, grupo: m.grupo, route: m.route, icone: m.icon, ambiente: 'admin' });
    }

    const todos =
      this.ambiente === 'aps'
        ? [portalItem, ...apsItens, ...erpItens, ...adminItens]
        : this.ambiente === 'admin'
          ? [portalItem, ...adminItens, ...erpItens, ...apsItens]
          : [portalItem, ...erpItens, ...apsItens, ...adminItens];

    this.resultados = t ? todos.filter(i => norm(`${i.label} ${i.grupo} ${i.ambiente}`).includes(t)) : todos;
    this.selecionado = 0;
  }

  irPara(item: ItemBusca) {
    this.fecharBusca();
    this.router.navigateByUrl(item.route);
  }

  sair() {
    this.api.logout().subscribe({ next: () => {}, error: () => {} });
    this.auth.limpar();
    this.router.navigate(['/login']);
  }
}
