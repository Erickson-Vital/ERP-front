import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { mensagemErro } from '../../core/error-util';
import {
  ApsAlocacaoDiaria,
  ApsCargaRecurso,
  ApsItemProgramado,
  ApsPlano,
  EstoqueProjetadoItem,
  OrdemProducao,
  ParadaCalendario,
  Recurso
} from '../../core/models';
import { IconeComponent } from '../../shared/icone.component';

export type SecaoAps =
  | 'cockpit'
  | 'planejamento-mestre'
  | 'necessidades'
  | 'programacao'
  | 'sequenciamento'
  | 'quadro-recursos'
  | 'capacidade'
  | 'disponibilidade'
  | 'gargalos'
  | 'simulacao'
  | 'comparacao-cenarios'
  | 'previsto-realizado'
  | 'alertas';

export interface AlertaApsView {
  severidade: 'critico' | 'atencao' | 'info';
  categoria: string;
  titulo: string;
  detalhe: string;
  rotaAcao: string;
  labelAcao: string;
}

export interface GanttDia {
  iso: string;
  data: Date;
  diaMes: string;
  diaSemana: string;
  fimDeSemana: boolean;
  feriadoGeral: boolean;
  hoje: boolean;
}

export interface GanttBarra {
  id: string;
  titulo: string;
  subtitulo: string;
  referencia: string;
  clienteNome: string;
  produtoCodigo: string;
  produtoDescricao: string;
  recursoCodigo: string;
  recursoNome: string;
  sequencia: number;
  horasTotais: number;
  horasSetup: number;
  dataInicioIso: string;
  dataFimIso: string;
  dataSolicitadaIso: string | null;
  noPrazo: boolean;
  diasAtraso: number;
  ehChaoFabrica: boolean;
  prioridade: number;
  inicioIdx: number;
  fimIdx: number;
  faixa: number;
  leftPx: number;
  widthPx: number;
  corClasse: string;
}

export interface GanttLinha {
  id: string;
  titulo: string;
  subtitulo: string;
  badgeTexto?: string;
  badgeClasse?: string;
  alturaPx: number;
  prazoIdx: number | null;
  prazoLeftPx: number | null;
  diasBloqueados: Set<number>;
  barras: GanttBarra[];
}

const SECOES_VALIDAS: SecaoAps[] = [
  'cockpit',
  'planejamento-mestre',
  'necessidades',
  'programacao',
  'sequenciamento',
  'quadro-recursos',
  'capacidade',
  'disponibilidade',
  'gargalos',
  'simulacao',
  'comparacao-cenarios',
  'previsto-realizado',
  'alertas'
];

@Component({
  selector: 'app-aps',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, IconeComponent],
  templateUrl: './aps.component.html',
  styleUrl: './aps.component.css'
})
export class ApsComponent implements OnInit {
  secaoAtiva: SecaoAps = 'cockpit';
  regraPrioridade = 'edd';
  horizonteDias = 30;

  // Controles do Gráfico de Gantt
  modoGantt: 'recursos' | 'pedidos' = 'recursos';
  zoomColunaPx = 54;
  filtroRecursoGantt = '';
  ganttDias: GanttDia[] = [];
  ganttLinhas: GanttLinha[] = [];
  barraSelecionada: GanttBarra | null = null;

  carregando = false;
  aplicando = false;
  erro = '';
  sucesso = '';

  plano: ApsPlano | null = null;
  estoqueProjetado: EstoqueProjetadoItem[] = [];
  recursos: Recurso[] = [];
  ordensProducao: OrdemProducao[] = [];
  paradas: ParadaCalendario[] = [];

  filtroRecursoFila = '';
  filtroSeveridadeAlerta: 'todos' | 'critico' | 'atencao' = 'todos';
  itemEtapasAbertoIdx: number | null = null;

  // Formulário de Paradas / Feriados (Disponibilidade de Recursos + Modal rápido)
  modalParadasAberto = false;
  novaParadaDescricao = '';
  novaParadaInicio = '';
  novaParadaFim = '';
  novaParadaRecursoId = '';
  salvandoParada = false;

  constructor(
    private api: ApiService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit() {
    const hoje = this.formatarIsoLocal(new Date());
    this.novaParadaInicio = hoje;
    this.novaParadaFim = hoje;

    this.route.paramMap.subscribe(params => {
      const p = (params.get('secao') || 'cockpit') as SecaoAps;
      if (SECOES_VALIDAS.includes(p)) {
        this.secaoAtiva = p;
      } else {
        this.router.navigate(['/aps/cockpit'], { replaceUrl: true });
      }
    });

    this.carregarDadosApoio();
    this.simular();
  }

  carregarDadosApoio() {
    this.api.getRecursos().subscribe({
      next: r => {
        this.recursos = (r || []).filter(x => x.ativo);
        this.reconstruirGantt();
      },
      error: () => {}
    });

    this.api.getParadasAps().subscribe({
      next: p => {
        this.paradas = p || [];
        this.reconstruirGantt();
      },
      error: () => {}
    });

    this.api.getOrdensProducao().subscribe({
      next: ops => (this.ordensProducao = ops || []),
      error: () => {}
    });
  }

  irParaSecao(secao: SecaoAps, recursoIdFiltro?: string) {
    if (recursoIdFiltro !== undefined) {
      this.filtroRecursoGantt = recursoIdFiltro;
      this.filtroRecursoFila = recursoIdFiltro;
      this.reconstruirGantt();
    }
    this.router.navigate(['/aps', secao]);
  }

  simular() {
    this.carregando = true;
    this.erro = '';
    this.itemEtapasAbertoIdx = null;
    this.barraSelecionada = null;

    this.api.simularAps(this.regraPrioridade, Number(this.horizonteDias) || 30).subscribe({
      next: p => {
        this.plano = p;
        this.carregando = false;
        this.reconstruirGantt();
      },
      error: e => {
        this.erro = mensagemErro(e, 'Não foi possível executar o cálculo do APS.');
        this.carregando = false;
      }
    });

    this.api.getEstoqueProjetado().subscribe({
      next: est => (this.estoqueProjetado = est || []),
      error: () => {}
    });

    this.api.getOrdensProducao().subscribe({
      next: ops => (this.ordensProducao = ops || []),
      error: () => {}
    });
  }

  // =========================================================================
  // INDICADORES REAIS DO COCKPIT INDUSTRIAL, CAPACIDADE, GARGALOS E ALERTAS
  // =========================================================================
  get totalOrdensProgramadas(): number {
    if (!this.plano) return 0;
    return this.plano.resumo.ordensJaEmAndamento + this.plano.resumo.novasOrdensSugeridas;
  }

  get capacidadeMediaUtilizada(): number {
    if (!this.plano || !this.plano.cargaRecursos.length) return 0;
    const capTotal = this.plano.cargaRecursos.reduce((s, r) => s + (r.capacidadeHorizonteHoras || 0), 0);
    const alocTotal = this.plano.cargaRecursos.reduce((s, r) => s + (r.horasTotaisAlocadas || 0), 0);
    if (capTotal <= 0) return 0;
    return Math.min(999, Math.round((alocTotal / capTotal) * 1000) / 10);
  }

  get totalHorasAlocadasHorizonte(): number {
    if (!this.plano) return 0;
    return Math.round(this.plano.cargaRecursos.reduce((s, r) => s + (r.horasTotaisAlocadas || 0), 0) * 10) / 10;
  }

  get totalCapacidadeHorizonte(): number {
    if (!this.plano) return 0;
    return Math.round(this.plano.cargaRecursos.reduce((s, r) => s + (r.capacidadeHorizonteHoras || 0), 0) * 10) / 10;
  }

  get recursosOperandoHoje(): number {
    if (!this.recursos.length) return 0;
    const hojeIso = this.formatarIsoLocal(new Date());
    const dow = new Date().getDay();
    return this.recursos.filter(r => {
      if (dow === 6 && !r.trabalhaSabado) return false;
      if (dow === 0 && !r.trabalhaDomingo) return false;
      const parado = this.paradas.some(p => {
        if (p.recursoId && p.recursoId !== r.id) return false;
        const ini = (p.dataInicio || '').substring(0, 10);
        const fim = (p.dataFim || '').substring(0, 10);
        return hojeIso >= ini && hojeIso <= fim;
      });
      return !parado;
    }).length;
  }

  get recursosOrdenadosPorCarga(): ApsCargaRecurso[] {
    if (!this.plano) return [];
    return [...this.plano.cargaRecursos].sort((a, b) => b.percentualOcupacao - a.percentualOcupacao);
  }

  get recursosGargalo(): ApsCargaRecurso[] {
    return this.recursosOrdenadosPorCarga.filter(r => r.ehGargalo || r.percentualOcupacao >= 75);
  }

  cargaDoRecurso(recursoId: string): ApsCargaRecurso | undefined {
    return this.plano?.cargaRecursos.find(c => c.recursoId === recursoId);
  }

  get alertasProducao(): AlertaApsView[] {
    if (!this.plano) return [];
    const lista: AlertaApsView[] = [];

    for (const item of this.plano.itensProgramados) {
      const ref = item.origemTipo === 'OrdemProducao'
        ? (item.ordemProducaoNumero || 'OP')
        : (item.pedidoVendaNumero || 'Pedido');

      if (!item.noPrazo && item.diasAtraso > 0) {
        lista.push({
          severidade: 'critico',
          categoria: 'Prazo de Entrega',
          titulo: `${ref} — ${item.produtoCodigo} com atraso projetado de ${item.diasAtraso} dia(s)`,
          detalhe: `Cliente: ${item.clienteNome || 'Interno'} · Conclusão prevista em ${this.formatarBr(item.dataConclusaoPrevista)} para necessidade em ${this.formatarBr(item.dataSolicitada)}.`,
          rotaAcao: 'programacao',
          labelAcao: 'Ver no Gantt'
        });
      }

      if (item.restricaoMaterial) {
        lista.push({
          severidade: 'atencao',
          categoria: 'Restrição de Insumo',
          titulo: `${ref} (${item.produtoCodigo}) condicionado a abastecimento`,
          detalhe: item.restricaoMaterial,
          rotaAcao: 'necessidades',
          labelAcao: 'Ver Necessidades'
        });
      }

      if (item.quantidadeProduzir > 0 && !item.possuiRoteiro) {
        lista.push({
          severidade: 'info',
          categoria: 'Engenharia / Roteiro',
          titulo: `Produto ${item.produtoCodigo} programado via Lead Time padrão`,
          detalhe: 'Este item possui demanda de produção mas ainda não tem Roteiro ativo vinculado a recursos.',
          rotaAcao: 'planejamento-mestre',
          labelAcao: 'Ver Planejamento'
        });
      }
    }

    for (const mat of this.plano.materiaisNecessarios) {
      if (mat.faltaLiquidaComprar > 0) {
        lista.push({
          severidade: 'critico',
          categoria: 'Falta de Matéria-Prima',
          titulo: `Comprar ${mat.faltaLiquidaComprar} ${mat.unidadeSigla} de ${mat.produtoCodigo} — ${mat.produtoDescricao}`,
          detalhe: `Necessidade bruta: ${mat.quantidadeBrutaNecessaria} ${mat.unidadeSigla} · Saldo físico: ${mat.saldoFisico} ${mat.unidadeSigla} · Lead time compra: ${mat.leadTimeDias}d.`,
          rotaAcao: 'necessidades',
          labelAcao: 'Explosão BOM'
        });
      }
    }

    for (const rec of this.plano.cargaRecursos) {
      if (rec.ehGargalo && rec.horasTotaisAlocadas > 0) {
        lista.push({
          severidade: rec.percentualOcupacao >= 85 ? 'critico' : 'atencao',
          categoria: 'Recurso Gargalo',
          titulo: `${rec.recursoCodigo} — ${rec.recursoNome} com ${rec.percentualOcupacao}% de ocupação`,
          detalhe: `${rec.horasTotaisAlocadas}h alocadas de ${rec.capacidadeHorizonteHoras}h disponíveis nos próximos ${this.plano.horizonteDias} dias.`,
          rotaAcao: 'gargalos',
          labelAcao: 'Analisar Gargalo'
        });
      }
    }

    return lista;
  }

  get alertasFiltrados(): AlertaApsView[] {
    if (this.filtroSeveridadeAlerta === 'todos') return this.alertasProducao;
    return this.alertasProducao.filter(a => a.severidade === this.filtroSeveridadeAlerta);
  }

  get ordensMonitoradas(): OrdemProducao[] {
    return this.ordensProducao.filter(o => o.status !== 5);
  }

  percentualExecucaoOp(op: OrdemProducao): number {
    if (op.status === 4) return 100;
    if (!op.totalHorasPlanejadas || op.totalHorasPlanejadas <= 0) return 0;
    return Math.min(100, Math.round((op.totalHorasApontadas / op.totalHorasPlanejadas) * 100));
  }

  statusOpTexto(s: number): string {
    const m: Record<number, string> = { 1: 'Planejada', 2: 'Liberada', 3: 'Em Produção', 4: 'Concluída', 5: 'Cancelada' };
    return m[s] || '—';
  }

  statusOpBadge(s: number): string {
    if (s === 4) return 'badge-green';
    if (s === 3) return 'badge-yellow';
    if (s === 2) return 'badge-blue';
    return 'badge-gray';
  }

  private formatarBr(iso?: string | null): string {
    if (!iso || iso.length < 10) return '—';
    const [a, m, d] = iso.substring(0, 10).split('-');
    return `${d}/${m}/${a}`;
  }

  // =========================================================================
  // CONSTRUÇÃO DO GRÁFICO DE GANTT (POR RECURSO OU POR PEDIDO / OP)
  // =========================================================================
  private parseIsoLocal(iso?: string | null): Date | null {
    if (!iso || iso.length < 10) return null;
    const [a, m, d] = iso.substring(0, 10).split('-').map(Number);
    if (!a || !m || !d) return null;
    return new Date(a, m - 1, d);
  }

  private formatarIsoLocal(d: Date): string {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  private diffDias(inicio: Date, alvo: Date): number {
    const utc1 = Date.UTC(inicio.getFullYear(), inicio.getMonth(), inicio.getDate());
    const utc2 = Date.UTC(alvo.getFullYear(), alvo.getMonth(), alvo.getDate());
    return Math.round((utc2 - utc1) / 86400000);
  }

  get larguraTimelinePx(): number {
    return this.ganttDias.length * this.zoomColunaPx;
  }

  reconstruirGantt() {
    if (!this.plano) {
      this.ganttDias = [];
      this.ganttLinhas = [];
      return;
    }

    const hoje = this.parseIsoLocal(this.formatarIsoLocal(new Date()))!;
    let menorData = new Date(hoje);
    let maiorData = new Date(hoje);
    maiorData.setDate(maiorData.getDate() + Math.max(14, Math.min(Number(this.horizonteDias) || 30, 45) - 1));

    for (const item of this.plano.itensProgramados) {
      for (const et of item.etapas || []) {
        const ini = this.parseIsoLocal(et.dataInicio);
        const fim = this.parseIsoLocal(et.dataFim);
        if (ini && ini < menorData) menorData = new Date(ini);
        if (fim && fim > maiorData) maiorData = new Date(fim);
      }
      const dtSolic = this.parseIsoLocal(item.dataSolicitada);
      if (dtSolic && dtSolic >= menorData && dtSolic > maiorData) {
        const cap = new Date(hoje);
        cap.setDate(cap.getDate() + 75);
        if (dtSolic <= cap) maiorData = new Date(dtSolic);
      }
    }

    const totalDias = Math.min(90, Math.max(14, this.diffDias(menorData, maiorData) + 2));
    const nomesSemana = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const hojeIso = this.formatarIsoLocal(hoje);

    const dias: GanttDia[] = [];
    for (let i = 0; i < totalDias; i++) {
      const dt = new Date(menorData);
      dt.setDate(dt.getDate() + i);
      const iso = this.formatarIsoLocal(dt);
      const dow = dt.getDay();
      const feriadoGeral = this.paradas.some(p => {
        if (p.recursoId) return false;
        const pIni = (p.dataInicio || '').substring(0, 10);
        const pFim = (p.dataFim || '').substring(0, 10);
        return iso >= pIni && iso <= pFim;
      });

      dias.push({
        iso,
        data: dt,
        diaMes: `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`,
        diaSemana: nomesSemana[dow],
        fimDeSemana: dow === 0 || dow === 6,
        feriadoGeral,
        hoje: iso === hojeIso
      });
    }
    this.ganttDias = dias;

    if (this.modoGantt === 'recursos') {
      this.montarLinhasPorRecurso(menorData, totalDias);
    } else {
      this.montarLinhasPorPedido(menorData, totalDias);
    }
  }

  private classeCorBarra(item: ApsItemProgramado): string {
    if (!item.noPrazo) return 'barra-atraso';
    if (item.origemTipo === 'OrdemProducao') return 'barra-op';
    if (item.prioridade === 1) return 'barra-urgente';
    return 'barra-ok';
  }

  private empilharFaixas(barras: GanttBarra[]): number {
    barras.sort((a, b) => a.inicioIdx - b.inicioIdx || a.sequencia - b.sequencia);
    const fimPorFaixa: number[] = [];

    for (const b of barras) {
      let alocada = -1;
      for (let f = 0; f < fimPorFaixa.length; f++) {
        if (fimPorFaixa[f] < b.inicioIdx) {
          alocada = f;
          fimPorFaixa[f] = b.fimIdx;
          break;
        }
      }
      if (alocada < 0) {
        alocada = fimPorFaixa.length;
        fimPorFaixa.push(b.fimIdx);
      }
      b.faixa = alocada;
      b.leftPx = b.inicioIdx * this.zoomColunaPx + 3;
      b.widthPx = Math.max(this.zoomColunaPx - 6, (b.fimIdx - b.inicioIdx + 1) * this.zoomColunaPx - 6);
    }

    return Math.max(1, fimPorFaixa.length);
  }

  private montarLinhasPorRecurso(dataBase: Date, totalDias: number) {
    if (!this.plano) return;
    const linhas: GanttLinha[] = [];
    const recursosCarga = this.plano.cargaRecursos.filter(
      c => !this.filtroRecursoGantt || c.recursoId === this.filtroRecursoGantt
    );

    for (const c of recursosCarga) {
      const recCadastro = this.recursos.find(r => r.id === c.recursoId);
      const bloqueados = new Set<number>();

      this.ganttDias.forEach((d, idx) => {
        const dow = d.data.getDay();
        const sabBloq = dow === 6 && !recCadastro?.trabalhaSabado;
        const domBloq = dow === 0 && !recCadastro?.trabalhaDomingo;
        const paradaRec = this.paradas.some(p => {
          if (p.recursoId && p.recursoId !== c.recursoId) return false;
          const pIni = (p.dataInicio || '').substring(0, 10);
          const pFim = (p.dataFim || '').substring(0, 10);
          return d.iso >= pIni && d.iso <= pFim;
        });
        if (sabBloq || domBloq || paradaRec) bloqueados.add(idx);
      });

      const barras: GanttBarra[] = [];
      for (const item of this.plano.itensProgramados) {
        const ref = item.origemTipo === 'OrdemProducao'
          ? (item.ordemProducaoNumero || 'OP')
          : (item.pedidoVendaNumero || 'Pedido');

        for (const et of item.etapas || []) {
          if (et.recursoId !== c.recursoId) continue;
          const ini = this.parseIsoLocal(et.dataInicio);
          const fim = this.parseIsoLocal(et.dataFim);
          if (!ini || !fim) continue;

          const inicioIdx = Math.max(0, Math.min(totalDias - 1, this.diffDias(dataBase, ini)));
          const fimIdx = Math.max(inicioIdx, Math.min(totalDias - 1, this.diffDias(dataBase, fim)));

          barras.push({
            id: `${ref}_${item.itemPedidoVendaId || item.ordemProducaoId}_${et.sequencia}`,
            titulo: `${ref} · ${item.produtoCodigo}`,
            subtitulo: `Etapa #${et.sequencia} (${et.horasTotais}h)`,
            referencia: ref,
            clienteNome: item.clienteNome || '—',
            produtoCodigo: item.produtoCodigo,
            produtoDescricao: item.produtoDescricao,
            recursoCodigo: et.recursoCodigo,
            recursoNome: et.recursoNome,
            sequencia: et.sequencia,
            horasTotais: et.horasTotais,
            horasSetup: et.horasSetup,
            dataInicioIso: et.dataInicio.substring(0, 10),
            dataFimIso: et.dataFim.substring(0, 10),
            dataSolicitadaIso: item.dataSolicitada ? item.dataSolicitada.substring(0, 10) : null,
            noPrazo: item.noPrazo,
            diasAtraso: item.diasAtraso,
            ehChaoFabrica: item.origemTipo === 'OrdemProducao',
            prioridade: item.prioridade,
            inicioIdx,
            fimIdx,
            faixa: 0,
            leftPx: 0,
            widthPx: 0,
            corClasse: this.classeCorBarra(item)
          });
        }
      }

      const qtdFaixas = this.empilharFaixas(barras);
      linhas.push({
        id: c.recursoId,
        titulo: `${c.recursoCodigo} — ${c.recursoNome}`,
        subtitulo: `${c.capacidadeDiariaEfetiva}h/dia · ${c.horasTotaisAlocadas}h alocadas`,
        badgeTexto: `${c.percentualOcupacao}%`,
        badgeClasse: c.ehGargalo ? 'badge-red' : c.percentualOcupacao >= 60 ? 'badge-yellow' : 'badge-green',
        alturaPx: Math.max(52, qtdFaixas * 34 + 14),
        prazoIdx: null,
        prazoLeftPx: null,
        diasBloqueados: bloqueados,
        barras
      });
    }

    this.ganttLinhas = linhas;
  }

  private montarLinhasPorPedido(dataBase: Date, totalDias: number) {
    if (!this.plano) return;
    const linhas: GanttLinha[] = [];

    for (const item of this.plano.itensProgramados) {
      if (this.filtroRecursoGantt && !(item.etapas || []).some(e => e.recursoId === this.filtroRecursoGantt)) {
        continue;
      }

      const ref = item.origemTipo === 'OrdemProducao'
        ? (item.ordemProducaoNumero || 'OP')
        : (item.pedidoVendaNumero || 'Pedido');

      const barras: GanttBarra[] = [];
      if ((item.etapas || []).length > 0) {
        for (const et of item.etapas) {
          const ini = this.parseIsoLocal(et.dataInicio);
          const fim = this.parseIsoLocal(et.dataFim);
          if (!ini || !fim) continue;
          const inicioIdx = Math.max(0, Math.min(totalDias - 1, this.diffDias(dataBase, ini)));
          const fimIdx = Math.max(inicioIdx, Math.min(totalDias - 1, this.diffDias(dataBase, fim)));

          barras.push({
            id: `${ref}_${item.itemPedidoVendaId || item.ordemProducaoId}_${et.sequencia}`,
            titulo: `#${et.sequencia} ${et.recursoCodigo}`,
            subtitulo: `${et.horasTotais}h`,
            referencia: ref,
            clienteNome: item.clienteNome || '—',
            produtoCodigo: item.produtoCodigo,
            produtoDescricao: item.produtoDescricao,
            recursoCodigo: et.recursoCodigo,
            recursoNome: et.recursoNome,
            sequencia: et.sequencia,
            horasTotais: et.horasTotais,
            horasSetup: et.horasSetup,
            dataInicioIso: et.dataInicio.substring(0, 10),
            dataFimIso: et.dataFim.substring(0, 10),
            dataSolicitadaIso: item.dataSolicitada ? item.dataSolicitada.substring(0, 10) : null,
            noPrazo: item.noPrazo,
            diasAtraso: item.diasAtraso,
            ehChaoFabrica: item.origemTipo === 'OrdemProducao',
            prioridade: item.prioridade,
            inicioIdx,
            fimIdx,
            faixa: 0,
            leftPx: 0,
            widthPx: 0,
            corClasse: this.classeCorBarra(item)
          });
        }
      } else if (item.dataInicioPrevista && item.dataConclusaoPrevista) {
        const ini = this.parseIsoLocal(item.dataInicioPrevista);
        const fim = this.parseIsoLocal(item.dataConclusaoPrevista);
        if (ini && fim) {
          const inicioIdx = Math.max(0, Math.min(totalDias - 1, this.diffDias(dataBase, ini)));
          const fimIdx = Math.max(inicioIdx, Math.min(totalDias - 1, this.diffDias(dataBase, fim)));
          barras.push({
            id: `${ref}_${item.itemPedidoVendaId || item.ordemProducaoId}_est`,
            titulo: item.quantidadeProduzir === 0 ? 'Estoque Imediato' : 'Lead Time Padrão',
            subtitulo: `${item.quantidadeSolicitada} ${item.unidadeSigla}`,
            referencia: ref,
            clienteNome: item.clienteNome || '—',
            produtoCodigo: item.produtoCodigo,
            produtoDescricao: item.produtoDescricao,
            recursoCodigo: '—',
            recursoNome: item.quantidadeProduzir === 0 ? 'Atendido pelo Estoque' : 'Sem Roteiro (Lead Time)',
            sequencia: 1,
            horasTotais: 0,
            horasSetup: 0,
            dataInicioIso: item.dataInicioPrevista.substring(0, 10),
            dataFimIso: item.dataConclusaoPrevista.substring(0, 10),
            dataSolicitadaIso: item.dataSolicitada ? item.dataSolicitada.substring(0, 10) : null,
            noPrazo: item.noPrazo,
            diasAtraso: item.diasAtraso,
            ehChaoFabrica: item.origemTipo === 'OrdemProducao',
            prioridade: item.prioridade,
            inicioIdx,
            fimIdx,
            faixa: 0,
            leftPx: 0,
            widthPx: 0,
            corClasse: this.classeCorBarra(item)
          });
        }
      }

      const qtdFaixas = this.empilharFaixas(barras);
      let prazoIdx: number | null = null;
      let prazoLeftPx: number | null = null;
      const dtSolic = this.parseIsoLocal(item.dataSolicitada);
      if (dtSolic) {
        const idx = this.diffDias(dataBase, dtSolic);
        if (idx >= 0 && idx < totalDias) {
          prazoIdx = idx;
          prazoLeftPx = (idx + 1) * this.zoomColunaPx - 2;
        }
      }

      const bloqueados = new Set<number>();
      this.ganttDias.forEach((d, idx) => {
        if (d.fimDeSemana || d.feriadoGeral) bloqueados.add(idx);
      });

      linhas.push({
        id: `${ref}_${item.itemPedidoVendaId || item.ordemProducaoId || item.produtoId}`,
        titulo: `${ref} — ${item.produtoCodigo}`,
        subtitulo: `${item.clienteNome || ''} · ${item.quantidadeSolicitada} ${item.unidadeSigla}`,
        badgeTexto: item.noPrazo ? 'No Prazo' : `+${item.diasAtraso}d`,
        badgeClasse: item.noPrazo ? 'badge-green' : 'badge-red',
        alturaPx: Math.max(52, qtdFaixas * 34 + 14),
        prazoIdx,
        prazoLeftPx,
        diasBloqueados: bloqueados,
        barras
      });
    }

    this.ganttLinhas = linhas;
  }

  selecionarBarra(b: GanttBarra) {
    this.barraSelecionada = this.barraSelecionada?.id === b.id ? null : b;
  }

  aplicarPlano() {
    if (!this.plano || this.aplicando) return;
    const confirmar = confirm(
      'Deseja aplicar este plano do APS?\n\n' +
        '• Serão geradas automaticamente as Ordens de Produção necessárias para os Pedidos de Venda sem OP;\n' +
        '• As datas agendadas das OPs em aberto serão atualizadas;\n' +
        '• A 1ª Data Confirmada (ou Data Renegociada) será gravada nos itens dos Pedidos de Venda.'
    );
    if (!confirmar) return;

    this.aplicando = true;
    this.erro = '';
    this.sucesso = '';

    this.api
      .aplicarPlanoAps({
        regraPrioridade: this.regraPrioridade,
        gerarOrdensProducao: true,
        atualizarDatasPedidosVenda: true
      })
      .subscribe({
        next: res => {
          this.aplicando = false;
          this.sucesso = res.mensagem;
          this.simular();
        },
        error: e => {
          this.aplicando = false;
          this.erro = mensagemErro(e, 'Erro ao aplicar o plano do APS.');
        }
      });
  }

  alternarEtapas(idx: number) {
    this.itemEtapasAbertoIdx = this.itemEtapasAbertoIdx === idx ? null : idx;
  }

  get filaFiltrada(): ApsAlocacaoDiaria[] {
    if (!this.plano) return [];
    if (!this.filtroRecursoFila) return this.plano.filaPorRecurso;
    return this.plano.filaPorRecurso.filter(f => f.recursoId === this.filtroRecursoFila);
  }

  get estoqueComMovimento(): EstoqueProjetadoItem[] {
    return this.estoqueProjetado.filter(
      e => e.saldoFisico !== 0 || e.quantidadeReservada > 0 || e.quantidadeEntradaPrevista > 0
    );
  }

  prioridadeTexto(p: number): string {
    if (p === 1) return 'Alta';
    if (p === 3) return 'Baixa';
    return 'Normal';
  }

  prioridadeBadge(p: number): string {
    if (p === 1) return 'badge-red';
    if (p === 3) return 'badge-gray';
    return 'badge-blue';
  }

  larguraBarra(pct: number): string {
    return Math.min(100, Math.max(0, Number(pct) || 0)) + '%';
  }

  corBarra(pct: number): string {
    if (pct >= 85) return 'var(--bad)';
    if (pct >= 60) return 'var(--warn)';
    return 'var(--acc)';
  }

  // ===== Calendário de Feriados e Paradas Programadas =====
  abrirModalParadas() {
    this.modalParadasAberto = true;
    this.carregarParadas();
  }

  carregarParadas() {
    this.api.getParadasAps().subscribe({
      next: r => {
        this.paradas = r || [];
        this.reconstruirGantt();
      },
      error: () => {}
    });
  }

  adicionarParada() {
    const desc = (this.novaParadaDescricao || '').trim();
    if (!desc) {
      this.erro = 'Informe a descrição do feriado ou parada de recurso.';
      return;
    }
    if (!this.novaParadaInicio || !this.novaParadaFim) {
      this.erro = 'Informe o período inicial e final da parada.';
      return;
    }

    this.salvandoParada = true;
    this.api
      .criarParadaAps({
        descricao: desc,
        dataInicio: this.novaParadaInicio,
        dataFim: this.novaParadaFim,
        recursoId: this.novaParadaRecursoId || null
      })
      .subscribe({
        next: () => {
          this.salvandoParada = false;
          this.novaParadaDescricao = '';
          this.carregarParadas();
          this.simular();
        },
        error: e => {
          this.salvandoParada = false;
          this.erro = mensagemErro(e, 'Erro ao cadastrar parada/feriado.');
        }
      });
  }

  removerParada(p: ParadaCalendario) {
    if (!confirm(`Remover "${p.descricao}" do calendário?`)) return;
    this.api.excluirParadaAps(p.id).subscribe({
      next: () => {
        this.carregarParadas();
        this.simular();
      },
      error: e => (this.erro = mensagemErro(e, 'Erro ao remover parada.'))
    });
  }

  rastrearItem(_: number, item: ApsItemProgramado): string {
    return (item.ordemProducaoId || '') + '_' + (item.itemPedidoVendaId || '') + '_' + item.produtoId;
  }
}
