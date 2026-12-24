import { AfterViewInit, Component, ElementRef, HostListener, NgZone, OnDestroy, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ApiService } from '../../core/api.service';
import { EstoqueProduto, PedidoVenda } from '../../core/models';
import { IconeComponent } from '../../shared/icone.component';
import { Baia, Camera, GalpaoCena, MAX_BAIAS } from './galpao-cena';

const CORES = ['#6aa8ff', '#3fcf8e', '#e879c9', '#b6e04a', '#ffa94d', '#b39dff', '#4dd4e6', '#ff8fa3', '#f5d76e', '#9be7c4'];
const STATUS_ABERTO = 2;

@Component({
  selector: 'app-galpao',
  imports: [CommonModule, RouterLink, IconeComponent],
  templateUrl: './galpao.component.html',
  styleUrl: './galpao.component.css'
})
export class GalpaoComponent implements AfterViewInit, OnDestroy {
  @ViewChild('palco', { static: true }) palco!: ElementRef<HTMLDivElement>;

  carregando = true;
  erro = '';
  semWebgl = false;

  baias: Baia[] = [];
  fila: PedidoVenda[] = [];
  totalUnidades = 0;
  ocupacao = 0;
  abaixoMinimo = 0;
  foraDoMapa = 0;

  selecionada: Baia | null = null;
  indiceSelecionado = -1;
  /** Baia da caixa que está aberta na cena. */
  caixaAberta: Baia | null = null;
  hover: { baia: Baia; x: number; y: number } | null = null;
  vista: Camera = 'geral';
  girando = true;

  private cena?: GalpaoCena;

  constructor(private api: ApiService, private zone: NgZone) {}

  ngAfterViewInit() {
    try {
      // a cena anima a 60 quadros por segundo: fica fora do Angular
      this.zone.runOutsideAngular(() => (this.cena = new GalpaoCena(this.palco.nativeElement)));
    } catch {
      this.semWebgl = true;
    }
    if (this.cena) {
      this.cena.onSelecionar = (i) => this.zone.run(() => this.selecionar(i, false));
      this.cena.onCaixa = (i) => this.zone.run(() => {
        this.caixaAberta = this.baias[i] ?? null;
        this.hover = null;
        if (this.caixaAberta) this.girando = false;
      });
      this.cena.onHover = (i, x, y) => {
        const novo = i >= 0 ? { baia: this.baias[i], x, y } : null;
        if (novo || this.hover) this.zone.run(() => (this.hover = novo));
      };
    }
    this.carregar();
  }

  ngOnDestroy() {
    this.cena?.destruir();
  }

  carregar() {
    this.carregando = true;
    forkJoin({
      estoques: this.api.getEstoques(),
      pedidos: this.api.getPedidosVenda().pipe(catchError(() => of([] as PedidoVenda[]))),
    }).subscribe({
      next: ({ estoques, pedidos }) => {
        this.montar(estoques);
        this.fila = pedidos
          .filter(p => p.status === STATUS_ABERTO)
          .sort((a, b) => a.dataEmissao.localeCompare(b.dataEmissao))
          .slice(0, 8);
        this.carregando = false;
      },
      error: () => { this.erro = 'Não foi possível carregar o estoque.'; this.carregando = false; }
    });
  }

  private montar(estoques: EstoqueProduto[]) {
    const corDe = new Map<string, string>();
    this.baias = [...estoques]
      .sort((a, b) => (a.produtoCodigo ?? '').localeCompare(b.produtoCodigo ?? '') || (a.armazemNome ?? '').localeCompare(b.armazemNome ?? ''))
      .map(e => {
        if (!corDe.has(e.produtoId)) corDe.set(e.produtoId, CORES[corDe.size % CORES.length]);
        return {
          chave: e.id,
          codigo: e.produtoCodigo || '—',
          descricao: e.produtoDescricao || 'Produto',
          armazem: e.armazemNome || 'Sem armazém',
          quantidade: e.quantidadeAtual,
          minimo: e.quantidadeMinima,
          maximo: e.quantidadeMaxima,
          cor: corDe.get(e.produtoId)!,
          abaixoMinimo: e.quantidadeMinima > 0 && e.quantidadeAtual < e.quantidadeMinima,
        };
      });

    this.totalUnidades = this.baias.reduce((s, b) => s + Math.max(0, b.quantidade), 0);
    this.abaixoMinimo = this.baias.filter(b => b.abaixoMinimo).length;
    this.foraDoMapa = Math.max(0, this.baias.length - MAX_BAIAS);
    const comCapacidade = this.baias.filter(b => b.maximo > 0);
    const cap = comCapacidade.reduce((s, b) => s + b.maximo, 0);
    this.ocupacao = cap > 0 ? Math.round((comCapacidade.reduce((s, b) => s + Math.max(0, b.quantidade), 0) / cap) * 100) : 0;

    this.zone.runOutsideAngular(() => this.cena?.definirBaias(this.baias));
  }

  /** Lista lateral: alertas primeiro, depois maior quantidade. */
  get listaLateral(): { b: Baia; i: number }[] {
    return this.baias
      .map((b, i) => ({ b, i }))
      .sort((x, y) => Number(y.b.abaixoMinimo) - Number(x.b.abaixoMinimo) || y.b.quantidade - x.b.quantidade)
      .slice(0, 8);
  }

  selecionar(i: number, focar = true) {
    this.indiceSelecionado = i;
    this.selecionada = this.baias[i] ?? null;
    this.zone.runOutsideAngular(() => {
      this.cena?.selecionar(i < MAX_BAIAS ? i : null);
      if (focar && i < MAX_BAIAS) this.cena?.focarBaia(i);
    });
    if (focar) this.girando = false;
  }

  abrirCaixa() {
    const i = this.indiceSelecionado;
    this.zone.runOutsideAngular(() => this.cena?.abrirCaixa(i));
  }

  @HostListener('document:keydown.escape')
  fecharCaixa() {
    if (this.caixaAberta) this.zone.runOutsideAngular(() => this.cena?.fecharCaixa());
  }

  /** Só dá para abrir caixa de posição que está no mapa e tem estoque. */
  get podeAbrir(): boolean {
    return !!this.cena && !!this.selecionada && this.selecionada.quantidade > 0 && this.indiceSelecionado < MAX_BAIAS;
  }

  fecharDetalhe() {
    this.fecharCaixa();
    this.selecionada = null;
    this.indiceSelecionado = -1;
    this.zone.runOutsideAngular(() => this.cena?.selecionar(null));
  }

  irPara(v: Camera) {
    this.vista = v;
    this.zone.runOutsideAngular(() => this.cena?.irPara(v));
  }

  alternarGiro() {
    this.fecharCaixa();
    this.girando = !this.girando;
    const g = this.girando;
    this.zone.runOutsideAngular(() => { if (this.cena) this.cena.girar = g; });
  }

  /** % de preenchimento da barra (em relação ao máximo, ou 2× o mínimo). */
  nivel(b: Baia): number {
    const cap = b.maximo > 0 ? b.maximo : Math.max(b.minimo * 2, b.quantidade, 1);
    return Math.max(0, Math.min(100, (b.quantidade / cap) * 100));
  }

  marcaMinimo(b: Baia): number {
    const cap = b.maximo > 0 ? b.maximo : Math.max(b.minimo * 2, b.quantidade, 1);
    return Math.min(100, (b.minimo / cap) * 100);
  }

  itensPedido(p: PedidoVenda): number {
    return (p.itens ?? []).reduce((s, i) => s + i.quantidade, 0);
  }
}
