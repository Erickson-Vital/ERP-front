import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive, Router, NavigationEnd } from '@angular/router';

import { AuthService } from './core/auth.service';
import { ApiService } from './core/api.service';
import { MENUS, MenuItem } from './core/menus';
import { IconeComponent } from './shared/icone.component';
import { filter } from 'rxjs/operators';

interface ItemBusca { label: string; grupo: string; route: string; icone: string; }

const CHAVE_TEMA = 'erp_tema';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconeComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent implements OnInit, OnDestroy {
  title = 'ERP';
  menu: MenuItem[] = [];
  grupos: { nome: string; itens: MenuItem[] }[] = [];
  ehLogin = false;
  usuarioNome = '';
  usuarioLogin = '';
  isAdmin = false;
  submenusAbertos: Record<string, boolean> = { roteiro: true };

  // Topo
  grupoAtual = '';
  tituloAtual = 'Painel';
  agora = new Date();
  temaClaro = false;
  private relogio?: ReturnType<typeof setInterval>;

  // Busca rápida (Ctrl+K)
  buscaAberta = false;
  termo = '';
  selecionado = 0;
  resultados: ItemBusca[] = [];
  @ViewChild('campoBusca') campoBusca?: ElementRef<HTMLInputElement>;

  constructor(private auth: AuthService, private api: ApiService, private router: Router) {}

  ngOnInit() {
    // Neste tema o padrão é o claro; o botão do topo liga o escuro.
    this.temaClaro = true;
    try { this.temaClaro = localStorage.getItem(CHAVE_TEMA) !== 'escuro'; } catch {}
    this.aplicarTema();

    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => {
      this.ehLogin = this.router.url.startsWith('/login');
      this.sincronizarSubmenusPelaRota();
      this.atualizarMenu();
      this.atualizarTitulo();
    });
    this.ehLogin = this.router.url.startsWith('/login');
    this.sincronizarSubmenusPelaRota();
    this.atualizarMenu();
    this.atualizarTitulo();

    this.relogio = setInterval(() => (this.agora = new Date()), 30000);
  }

  ngOnDestroy() {
    if (this.relogio) clearInterval(this.relogio);
  }

  // ---------- Tema ----------
  alternarTema() {
    this.temaClaro = !this.temaClaro;
    try { localStorage.setItem(CHAVE_TEMA, this.temaClaro ? 'claro' : 'escuro'); } catch {}
    this.aplicarTema();
  }

  private aplicarTema() {
    const raiz = document.documentElement;
    if (this.temaClaro) raiz.removeAttribute('data-theme');
    else raiz.setAttribute('data-theme', 'escuro');
  }

  // ---------- Menu ----------
  private sincronizarSubmenusPelaRota() {
    const url = this.router.url || '';
    for (const m of MENUS) {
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

  /** Nome do ícone SVG de um sub-item, pela rota. */
  iconeSub(route: string): string {
    return route.split('/').pop() === 'recursos' ? 'recurso' : 'chevron';
  }

  private atualizarMenu() {
    const s = this.auth.sessaoAtual;
    if (!s) {
      this.menu = [];
      this.grupos = [];
      return;
    }
    this.usuarioNome = s.nome;
    this.usuarioLogin = s.login;
    this.isAdmin = s.isAdmin;

    // Só exibe os menus que o usuário tem acesso (ADMIN vê todos; aceita 'processos' legado como 'roteiro')
    this.menu = MENUS.filter(m => this.auth.temAcesso(m.codigo));

    const nomes: string[] = [];
    for (const m of this.menu) {
      if (nomes.indexOf(m.grupo) < 0) nomes.push(m.grupo);
    }
    this.grupos = nomes.map(n => ({ nome: n, itens: this.menu.filter(m => m.grupo === n) }));
  }

  private atualizarTitulo() {
    const url = (this.router.url || '').split('?')[0];
    let achou: { grupo: string; titulo: string } | null = null;
    for (const m of MENUS) {
      for (const f of m.filhos ?? []) {
        if (url.startsWith(f.route)) achou = { grupo: m.label, titulo: f.label };
      }
      if (!achou && (url === m.route || url.startsWith(m.route + '/'))) achou = { grupo: m.grupo, titulo: m.label };
    }
    this.grupoAtual = achou?.grupo ?? '';
    this.tituloAtual = achou?.titulo ?? 'Vértice';
  }

  get saudacao(): string {
    const h = this.agora.getHours();
    return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  }

  get primeiroNome(): string {
    return (this.usuarioNome || '').split(' ')[0];
  }

  // ---------- Busca rápida ----------
  @HostListener('document:keydown', ['$event'])
  teclado(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !this.ehLogin && this.menu.length) {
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
    const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const t = norm(this.termo.trim());
    const todos: ItemBusca[] = [];
    for (const m of this.menu) {
      todos.push({ label: m.label, grupo: m.grupo, route: m.route, icone: m.codigo });
      for (const f of m.filhos ?? []) todos.push({ label: f.label, grupo: m.label, route: f.route, icone: this.iconeSub(f.route) });
    }
    this.resultados = t ? todos.filter(i => norm(i.label + ' ' + i.grupo).includes(t)) : todos;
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
