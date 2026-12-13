import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ApiService } from '../../core/api.service';
import { ApsItemProgramado, ApsPlano, OrdemProducao, ParadaCalendario, Recurso } from '../../core/models';
import { IconeComponent } from '../../shared/icone.component';
import {
  CameraProducao,
  CelulaProducao3D,
  EstiloMaquina3D,
  MAX_CELULAS_3D,
  OperacaoCelula3D,
  Producao3dCena,
  StatusCelula3D
} from './producao-3d-cena';

@Component({
  selector: 'app-producao-3d',
  standalone: true,
  imports: [CommonModule, RouterLink, IconeComponent],
  templateUrl: './producao-3d.component.html',
  styleUrl: './producao-3d.component.css'
})
export class Producao3dComponent implements AfterViewInit, OnDestroy {
  @ViewChild('palco', { static: true }) palco!: ElementRef<HTMLDivElement>;

  carregando = true;
  erro = '';
  semWebgl = false;

  celulas: CelulaProducao3D[] = [];
  itensProgramados: ApsItemProgramado[] = [];
  ocupacaoGlobal = 0;
  totalGargalos = 0;
  totalOrdens = 0;
  foraDoMapa = 0;

  selecionada: CelulaProducao3D | null = null;
  indiceSelecionado = -1;
  hover: { celula: CelulaProducao3D; x: number; y: number } | null = null;
  vista: CameraProducao = 'geral';
  girando = true;

  private cena?: Producao3dCena;

  constructor(private api: ApiService, private zone: NgZone) {}

  ngAfterViewInit() {
    try {
      this.zone.runOutsideAngular(() => (this.cena = new Producao3dCena(this.palco.nativeElement)));
    } catch {
      this.semWebgl = true;
    }

    if (this.cena) {
      this.cena.onSelecionar = i => this.zone.run(() => this.selecionar(i, false));
      this.cena.onHover = (i, x, y) => {
        const novo = i >= 0 && this.celulas[i] ? { celula: this.celulas[i], x, y } : null;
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
    this.erro = '';

    forkJoin({
      recursos: this.api.getRecursos(),
      plano: this.api.simularAps('edd', 30).pipe(catchError(() => of(null as ApsPlano | null))),
      paradas: this.api.getParadasAps().pipe(catchError(() => of([] as ParadaCalendario[]))),
      ops: this.api.getOrdensProducao().pipe(catchError(() => of([] as OrdemProducao[])))
    }).subscribe({
      next: ({ recursos, plano, paradas, ops }) => {
        const ativos = (recursos || []).filter(r => r.ativo);
        this.montarPlanta(ativos, plano, paradas || [], ops || []);
        this.carregando = false;
      },
      error: () => {
        this.erro = 'Não foi possível carregar os recursos e a programação 3D do APS.';
        this.carregando = false;
      }
    });
  }

  private montarPlanta(
    recursos: Recurso[],
    plano: ApsPlano | null,
    paradas: ParadaCalendario[],
    ops: OrdemProducao[]
  ) {
    const hoje = new Date();
    const hojeIso = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;
    const dow = hoje.getDay();

    const cargasMap = new Map((plano?.cargaRecursos ?? []).map(c => [c.recursoId, c]));
    this.itensProgramados = (plano?.itensProgramados ?? []).slice(0, 8);

    this.celulas = recursos.map((r, idx) => {
      const carga = cargasMap.get(r.id);
      const operacoes: OperacaoCelula3D[] = [];

      for (const item of plano?.itensProgramados ?? []) {
        const ref = item.origemTipo === 'OrdemProducao'
          ? (item.ordemProducaoNumero || 'OP')
          : (item.pedidoVendaNumero || 'Pedido');
        for (const et of item.etapas ?? []) {
          if (et.recursoId !== r.id) continue;
          operacoes.push({
            referencia: ref,
            clienteNome: item.clienteNome || 'Interno',
            produtoCodigo: item.produtoCodigo,
            produtoDescricao: item.produtoDescricao,
            sequencia: et.sequencia,
            horasTotais: et.horasTotais,
            dataInicio: et.dataInicio,
            dataFim: et.dataFim,
            noPrazo: item.noPrazo
          });
        }
      }
      operacoes.sort((a, b) => a.dataInicio.localeCompare(b.dataInicio));

      const paradaAtiva = paradas.find(p => {
        if (p.recursoId && p.recursoId !== r.id) return false;
        const ini = (p.dataInicio || '').substring(0, 10);
        const fim = (p.dataFim || '').substring(0, 10);
        return hojeIso >= ini && hojeIso <= fim;
      });
      const folgaFimSemana = (dow === 6 && !r.trabalhaSabado) || (dow === 0 && !r.trabalhaDomingo);

      const ocupacao = carga?.percentualOcupacao ?? 0;
      const horasAlocadas = carga?.horasTotaisAlocadas ?? 0;
      const possuiAtraso = operacoes.some(o => !o.noPrazo);

      let status: StatusCelula3D = 'operando';
      if (paradaAtiva || folgaFimSemana || horasAlocadas <= 0) {
        status = 'parado';
      } else if (carga?.ehGargalo || ocupacao >= 85 || possuiAtraso) {
        status = 'gargalo';
      } else if (ocupacao >= 65) {
        status = 'alta';
      }

      const estilo = this.inferirEstiloMaquina(r, idx);
      const primeiraOp = operacoes[0];

      return {
        id: r.id,
        codigo: r.codigo,
        nome: r.nome,
        tipoNome: r.tipoRecursoNome || 'Recurso',
        estilo,
        status,
        ocupacao,
        capacidadeDia: carga?.capacidadeDiariaEfetiva ?? r.capacidadeHorasDia ?? 8,
        capacidadeHorizonte: carga?.capacidadeHorizonteHoras ?? 0,
        horasAlocadas,
        horasChaoFabrica: carga?.horasEmChaoDeFabrica ?? 0,
        horasNovas: carga?.horasNovasPlanejadas ?? 0,
        postos: r.quantidadeDisponivel || 1,
        eficiencia: r.eficienciaPercentual || 100,
        emParadaHoje: !!paradaAtiva || folgaFimSemana,
        motivoParada: paradaAtiva?.descricao ?? (folgaFimSemana ? 'Descanso semanal do turno' : undefined),
        ordemAtual: primeiraOp?.referencia,
        produtoAtual: primeiraOp ? `${primeiraOp.produtoCodigo} — ${primeiraOp.produtoDescricao}` : undefined,
        operacoes
      };
    });

    const capTot = this.celulas.reduce((s, c) => s + c.capacidadeHorizonte, 0);
    const alocTot = this.celulas.reduce((s, c) => s + c.horasAlocadas, 0);
    this.ocupacaoGlobal = capTot > 0 ? Math.min(999, Math.round((alocTot / capTot) * 100)) : 0;
    this.totalGargalos = this.celulas.filter(c => c.status === 'gargalo').length;
    this.totalOrdens = plano
      ? plano.resumo.ordensJaEmAndamento + plano.resumo.novasOrdensSugeridas
      : ops.filter(o => o.status < 4).length;
    this.foraDoMapa = Math.max(0, this.celulas.length - MAX_CELULAS_3D);

    if (this.indiceSelecionado >= 0 && this.celulas[this.indiceSelecionado]) {
      this.selecionada = this.celulas[this.indiceSelecionado];
    }

    this.zone.runOutsideAngular(() => this.cena?.definirCelulas(this.celulas));
  }

  private inferirEstiloMaquina(r: Recurso, idx: number): EstiloMaquina3D {
    const txt = `${r.tipoRecursoNome || ''} ${r.nome || ''}`.toLowerCase();
    if (txt.includes('montag') || txt.includes('bancad') || txt.includes('solda') || txt.includes('manual') || txt.includes('obra') || txt.includes('acabam') || txt.includes('embal')) {
      return 'montagem';
    }
    if (txt.includes('cnc') || txt.includes('serra') || txt.includes('usin') || txt.includes('torno') || txt.includes('corte') || txt.includes('fresa') || txt.includes('prensa') || txt.includes('laser')) {
      return 'cnc';
    }
    return idx % 2 === 0 ? 'cnc' : 'montagem';
  }

  get listaLateral(): { c: CelulaProducao3D; i: number }[] {
    const peso = (s: StatusCelula3D) => (s === 'gargalo' ? 3 : s === 'alta' ? 2 : s === 'operando' ? 1 : 0);
    return this.celulas
      .map((c, i) => ({ c, i }))
      .sort((a, b) => peso(b.c.status) - peso(a.c.status) || b.c.ocupacao - a.c.ocupacao);
  }

  selecionar(i: number, focar = true) {
    this.indiceSelecionado = i;
    this.selecionada = this.celulas[i] ?? null;
    this.zone.runOutsideAngular(() => {
      this.cena?.selecionar(i < MAX_CELULAS_3D ? i : null);
      if (focar && i < MAX_CELULAS_3D) this.cena?.focarCelula(i);
    });
    if (focar) this.girando = false;
  }

  fecharDetalhe() {
    this.selecionada = null;
    this.indiceSelecionado = -1;
    this.zone.runOutsideAngular(() => this.cena?.selecionar(null));
  }

  irPara(v: CameraProducao) {
    this.vista = v;
    this.zone.runOutsideAngular(() => this.cena?.irPara(v));
  }

  alternarGiro() {
    this.girando = !this.girando;
    const g = this.girando;
    this.zone.runOutsideAngular(() => {
      if (this.cena) this.cena.girar = g;
    });
  }

  corStatus(s: StatusCelula3D): string {
    if (s === 'gargalo') return 'var(--bad)';
    if (s === 'alta') return 'var(--warn)';
    if (s === 'operando') return 'var(--acc)';
    return 'var(--muted)';
  }

  badgeStatus(s: StatusCelula3D): string {
    if (s === 'gargalo') return 'badge-red';
    if (s === 'alta') return 'badge-orange';
    if (s === 'operando') return 'badge-green';
    return 'badge-gray';
  }

  textoStatus(c: CelulaProducao3D): string {
    if (c.status === 'gargalo') return 'Gargalo / Crítico';
    if (c.status === 'alta') return 'Alta Carga';
    if (c.status === 'operando') return 'Em Operação';
    return c.emParadaHoje ? 'Parada / Folga' : 'Ocioso';
  }
}
