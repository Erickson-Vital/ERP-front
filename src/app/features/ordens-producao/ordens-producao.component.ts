import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { mensagemErro } from '../../core/error-util';
import { normalizar, paginar, totalPaginas } from '../../core/paginacao';
import { OrdemProducao, OrdemProducaoCreate, OrdemProducaoOperacao, Produto } from '../../core/models';
import { IconeComponent } from '../../shared/icone.component';

@Component({
  selector: 'app-ordens-producao',
  standalone: true,
  imports: [CommonModule, FormsModule, IconeComponent],
  templateUrl: './ordens-producao.component.html',
  styleUrl: './ordens-producao.component.css'
})
export class OrdensProducaoComponent implements OnInit {
  ordens: OrdemProducao[] = [];
  produtos: Produto[] = [];
  loading = false;
  salvando = false;
  erro = '';
  sucesso = '';

  // Filtros
  filtroTexto = '';
  filtroStatus = 0;
  filtroPrioridade = 0;
  pagina = 1;
  tamanho = 10;

  // Painel Nova OP
  painelNovaAberto = false;
  buscaProduto = '';
  dropdownProdAberto = false;
  novaOp: OrdemProducaoCreate = this.criarFormVazio();

  // Modal de Operações / Apontamento de Chão de Fábrica
  opSelecionada: OrdemProducao | null = null;
  apontandoId: string | null = null;

  constructor(private api: ApiService) {}

  ngOnInit() {
    this.carregar();
    this.api.getProdutos().subscribe({
      next: p => (this.produtos = (p || []).filter(x => x.ativo)),
      error: () => {}
    });
  }

  criarFormVazio(): OrdemProducaoCreate {
    const prev = new Date();
    prev.setDate(prev.getDate() + 7);
    return {
      produtoId: '',
      quantidade: 1,
      prioridade: 2,
      dataNecessidade: prev.toISOString().substring(0, 10),
      observacoes: '',
      liberarImediatamente: true
    };
  }

  carregar() {
    this.loading = true;
    this.api.getOrdensProducao().subscribe({
      next: r => {
        this.ordens = r || [];
        this.loading = false;
        if (this.opSelecionada) {
          this.opSelecionada = this.ordens.find(x => x.id === this.opSelecionada!.id) || null;
        }
      },
      error: e => {
        this.erro = mensagemErro(e, 'Erro ao carregar Ordens de Produção.');
        this.loading = false;
      }
    });
  }

  get filtradas(): OrdemProducao[] {
    const t = normalizar(this.filtroTexto);
    return this.ordens.filter(o => {
      if (this.filtroStatus > 0 && o.status !== this.filtroStatus) return false;
      if (this.filtroPrioridade > 0 && o.prioridade !== this.filtroPrioridade) return false;
      if (t) {
        const match =
          normalizar(o.numero).includes(t) ||
          normalizar(o.produtoCodigo).includes(t) ||
          normalizar(o.produtoDescricao).includes(t) ||
          normalizar(o.pedidoVendaNumero).includes(t) ||
          normalizar(o.clienteNome).includes(t);
        if (!match) return false;
      }
      return true;
    });
  }

  get paginadas(): OrdemProducao[] {
    return paginar(this.filtradas, this.pagina, this.tamanho);
  }

  get totalPag(): number {
    return totalPaginas(this.filtradas.length, this.tamanho);
  }

  irPagina(p: number) {
    if (p >= 1 && p <= this.totalPag) this.pagina = p;
  }

  abrirNovaOp() {
    this.erro = '';
    this.sucesso = '';
    this.novaOp = this.criarFormVazio();
    this.buscaProduto = '';
    this.painelNovaAberto = true;
  }

  get produtosFiltrados(): Produto[] {
    const t = normalizar(this.buscaProduto);
    if (!t) return this.produtos.slice(0, 30);
    return this.produtos
      .filter(p => normalizar(p.codigo).includes(t) || normalizar(p.descricao).includes(t))
      .slice(0, 30);
  }

  selecionarProduto(p: Produto) {
    this.novaOp.produtoId = p.id;
    this.buscaProduto = `${p.codigo} — ${p.descricao}`;
    this.dropdownProdAberto = false;
  }

  fecharDropdownComDelay() {
    setTimeout(() => (this.dropdownProdAberto = false), 180);
  }

  salvarNovaOp() {
    this.erro = '';
    this.sucesso = '';
    if (!this.novaOp.produtoId) {
      this.erro = 'Selecione o Produto para abrir a Ordem de Produção.';
      return;
    }
    if (!this.novaOp.quantidade || Number(this.novaOp.quantidade) <= 0) {
      this.erro = 'Informe uma quantidade maior que zero.';
      return;
    }

    this.salvando = true;
    this.api
      .createOrdemProducao({
        ...this.novaOp,
        quantidade: Number(this.novaOp.quantidade),
        prioridade: Number(this.novaOp.prioridade) || 2,
        dataNecessidade: this.novaOp.dataNecessidade || null
      })
      .subscribe({
        next: criada => {
          this.salvando = false;
          this.painelNovaAberto = false;
          this.sucesso = `Ordem de Produção ${criada.numero} criada com sucesso.`;
          this.carregar();
        },
        error: e => {
          this.salvando = false;
          this.erro = mensagemErro(e, 'Erro ao criar Ordem de Produção.');
        }
      });
  }

  liberar(op: OrdemProducao) {
    this.erro = '';
    this.api.liberarOrdemProducao(op.id).subscribe({
      next: () => {
        this.sucesso = `Ordem ${op.numero} liberada para o chão de fábrica.`;
        this.carregar();
      },
      error: e => (this.erro = mensagemErro(e, 'Erro ao liberar OP.'))
    });
  }

  iniciar(op: OrdemProducao) {
    this.erro = '';
    this.api.iniciarOrdemProducao(op.id).subscribe({
      next: () => {
        this.sucesso = `Produção iniciada na ordem ${op.numero}.`;
        this.carregar();
      },
      error: e => (this.erro = mensagemErro(e, 'Erro ao iniciar produção.'))
    });
  }

  concluir(op: OrdemProducao) {
    if (!confirm(`Concluir a Ordem de Produção ${op.numero} e dar entrada de ${op.quantidade} ${op.unidadeMedidaSigla || 'UN'} no estoque?`)) {
      return;
    }
    this.erro = '';
    this.api.concluirOrdemProducao(op.id).subscribe({
      next: () => {
        this.sucesso = `Ordem ${op.numero} concluída e estoque atualizado.`;
        this.carregar();
      },
      error: e => (this.erro = mensagemErro(e, 'Erro ao concluir OP.'))
    });
  }

  cancelar(op: OrdemProducao) {
    if (!confirm(`Deseja cancelar a Ordem de Produção ${op.numero}?`)) return;
    this.erro = '';
    this.api.cancelarOrdemProducao(op.id).subscribe({
      next: () => {
        this.sucesso = `Ordem ${op.numero} cancelada.`;
        this.carregar();
      },
      error: e => (this.erro = mensagemErro(e, 'Erro ao cancelar OP.'))
    });
  }

  abrirModalOperacoes(op: OrdemProducao) {
    this.opSelecionada = JSON.parse(JSON.stringify(op));
  }

  salvarApontamento(oper: OrdemProducaoOperacao, concluirEtapa = false) {
    if (!this.opSelecionada) return;
    const status = concluirEtapa ? 3 : Number(oper.status) || 2;
    const horas = concluirEtapa && (!oper.horasApontadas || oper.horasApontadas <= 0)
      ? oper.horasPlanejadas
      : Math.max(0, Number(oper.horasApontadas) || 0);

    this.apontandoId = oper.id;
    this.api
      .apontarOperacaoOp(this.opSelecionada.id, oper.id, {
        horasApontadas: horas,
        status
      })
      .subscribe({
        next: atualizada => {
          this.apontandoId = null;
          this.opSelecionada = JSON.parse(JSON.stringify(atualizada));
          this.carregar();
        },
        error: e => {
          this.apontandoId = null;
          this.erro = mensagemErro(e, 'Erro ao apontar operação.');
        }
      });
  }

  statusTexto(s: number): string {
    const m: Record<number, string> = {
      1: 'Planejada',
      2: 'Liberada',
      3: 'Em Produção',
      4: 'Concluída',
      5: 'Cancelada'
    };
    return m[s] || '—';
  }

  statusClasse(s: number): string {
    if (s === 4) return 'badge-green';
    if (s === 3) return 'badge-yellow';
    if (s === 2) return 'badge-blue';
    if (s === 5) return 'badge-red';
    return 'badge-gray';
  }

  prioridadeTexto(p: number): string {
    if (p === 1) return 'Alta';
    if (p === 3) return 'Baixa';
    return 'Normal';
  }

  prioridadeClasse(p: number): string {
    if (p === 1) return 'badge-red';
    if (p === 3) return 'badge-gray';
    return 'badge-blue';
  }

  statusOperTexto(s: number): string {
    if (s === 3) return 'Concluída';
    if (s === 2) return 'Em Andamento';
    return 'Pendente';
  }
}
