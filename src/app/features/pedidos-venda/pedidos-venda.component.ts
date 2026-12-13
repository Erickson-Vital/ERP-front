import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { mensagemErro } from '../../core/error-util';
import { PedidoVenda, PedidoVendaHistorico, OpcaoCategoria } from '../../core/models';
import { paginar, totalPaginas, normalizar } from '../../core/paginacao';
import {
  exportarListaPedidosCsv,
  exportarListaPedidosExcel,
  exportarListaPedidosPdf,
  exportarPedidoIndividualCsv,
  exportarPedidoIndividualExcel,
  exportarPedidoIndividualPdf
} from './pedido-venda-export.util';
import { IconeComponent } from '../../shared/icone.component';

@Component({
  selector: 'app-pedidos-venda',
  imports: [CommonModule, FormsModule, IconeComponent],
  templateUrl: './pedidos-venda.component.html',
  styleUrl: './pedidos-venda.component.css'
})
export class PedidosVendaComponent implements OnInit {
  pedidos: PedidoVenda[] = [];
  vendedores: OpcaoCategoria[] = [];
  tiposOperacao: OpcaoCategoria[] = [];
  loading = false;
  error = '';
  sucesso = '';

  // Campos do 1º Card (Filtros)
  filtroTexto = '';
  filtroStatus = 0;
  filtroTipoOperacao = '';
  filtroVendedor = '';

  filtroAplicadoTexto = '';
  filtroAplicadoStatus = 0;
  filtroAplicadoTipoOperacao = '';
  filtroAplicadoVendedor = '';

  pagina = 1;
  tamanho = 10;

  // Modal de Histórico de Alterações da Venda
  modalHistoricoAberto = false;
  pedidoHistoricoSelecionado: PedidoVenda | null = null;
  historicosModal: PedidoVendaHistorico[] = [];
  carregandoHistorico = false;

  // Menu rápido de Exportação Individual
  pedidoMenuExportId: string | null = null;

  constructor(private api: ApiService, private router: Router, private route: ActivatedRoute) {}

  ngOnInit() {
    const salvo = this.route.snapshot.queryParamMap.get('salvo');
    if (salvo) {
      this.sucesso = `Pedido ${salvo} salvo com sucesso.`;
    }
    this.load();
    this.api.getOpcoesCategoria('vendedores').subscribe({ next: d => { this.vendedores = d; } });
    this.api.getOpcoesCategoria('tipos-operacao-venda').subscribe({ next: d => { this.tiposOperacao = d; } });
  }

  load() {
    this.loading = true;
    this.api.getPedidosVenda().subscribe({
      next: d => {
        this.pedidos = d;
        this.loading = false;
      },
      error: () => {
        this.error = 'Erro ao carregar pedidos de venda.';
        this.loading = false;
      }
    });
  }

  get filtrados(): PedidoVenda[] {
    const termo = normalizar(this.filtroAplicadoTexto);
    const st = Number(this.filtroAplicadoStatus) || 0;
    const op = this.filtroAplicadoTipoOperacao;
    const vend = this.filtroAplicadoVendedor;

    return this.pedidos.filter(p => {
      if (st > 0 && p.status !== st) return false;
      if (op && p.tipoOperacaoId !== op) return false;
      if (vend && p.vendedorId !== vend) return false;

      if (termo) {
        const achouCabecalho =
          normalizar(p.numero).includes(termo) ||
          normalizar(p.pedidoCliente).includes(termo) ||
          normalizar(p.clienteCodigo).includes(termo) ||
          normalizar(p.clienteNome).includes(termo) ||
          normalizar(p.empresaNome).includes(termo) ||
          normalizar(p.filialNome).includes(termo);
        const achouItem = (p.itens || []).some(
          i =>
            normalizar(i.produtoCodigo).includes(termo) ||
            normalizar(i.produtoDescricao).includes(termo) ||
            normalizar(i.codigoProdutoNoCliente).includes(termo)
        );
        if (!achouCabecalho && !achouItem) return false;
      }
      return true;
    });
  }

  get paginados(): PedidoVenda[] { return paginar(this.filtrados, this.pagina, this.tamanho); }
  get totalPaginas(): number { return totalPaginas(this.filtrados.length, this.tamanho); }

  aplicarFiltro() {
    this.filtroAplicadoTexto = this.filtroTexto;
    this.filtroAplicadoStatus = Number(this.filtroStatus) || 0;
    this.filtroAplicadoTipoOperacao = this.filtroTipoOperacao;
    this.filtroAplicadoVendedor = this.filtroVendedor;
    this.pagina = 1;
  }

  limparFiltro() {
    this.filtroTexto = '';
    this.filtroStatus = 0;
    this.filtroTipoOperacao = '';
    this.filtroVendedor = '';
    this.filtroAplicadoTexto = '';
    this.filtroAplicadoStatus = 0;
    this.filtroAplicadoTipoOperacao = '';
    this.filtroAplicadoVendedor = '';
    this.pagina = 1;
  }

  onTamanhoChange() { this.pagina = 1; }
  irPagina(p: number) { if (p >= 1 && p <= this.totalPaginas) this.pagina = p; }

  // ===== Ações Principais =====
  novoPedido() {
    this.router.navigate(['/pedidos-venda/novo']);
  }

  visualizar(p: PedidoVenda) {
    this.router.navigate(['/pedidos-venda', p.id, 'visualizar']);
  }

  alterar(p: PedidoVenda) {
    if (p.status === 3 || p.status === 5) return;
    this.router.navigate(['/pedidos-venda', p.id, 'editar']);
  }

  duplicar(p: PedidoVenda) {
    this.error = '';
    this.sucesso = '';
    if (!confirm(`Deseja duplicar o pedido ${p.numero} (${p.clienteNome})?`)) return;

    this.api.duplicarPedidoVenda(p.id).subscribe({
      next: novo => {
        this.sucesso = `Pedido ${p.numero} duplicado com sucesso! Novo nº: ${novo.numero}.`;
        this.load();
      },
      error: e => { this.error = mensagemErro(e, 'Erro ao duplicar o pedido.'); }
    });
  }

  faturar(p: PedidoVenda) {
    this.error = '';
    this.sucesso = '';
    if (!confirm(`Confirmar faturamento do pedido ${p.numero}? O estoque será baixado.`)) return;

    this.api.faturarPedidoVenda(p.id).subscribe({
      next: () => {
        this.sucesso = `Pedido ${p.numero} faturado com sucesso.`;
        this.load();
      },
      error: e => { this.error = mensagemErro(e, 'Erro ao faturar o pedido.'); }
    });
  }

  cancelar(p: PedidoVenda) {
    this.error = '';
    this.sucesso = '';
    if (!confirm(`Cancelar o pedido ${p.numero}? Esta ação não poderá ser desfeita.`)) return;

    this.api.cancelarPedidoVenda(p.id).subscribe({
      next: () => {
        this.sucesso = `Pedido ${p.numero} cancelado.`;
        this.load();
      },
      error: e => { this.error = mensagemErro(e, 'Erro ao cancelar o pedido.'); }
    });
  }

  // ===== Histórico de Alterações da Venda =====
  abrirHistorico(p: PedidoVenda) {
    this.pedidoHistoricoSelecionado = p;
    this.historicosModal = p.historicos ?? [];
    this.modalHistoricoAberto = true;
    this.carregandoHistorico = true;

    this.api.getHistoricoPedidoVenda(p.id).subscribe({
      next: h => {
        this.historicosModal = h;
        this.carregandoHistorico = false;
      },
      error: () => {
        this.carregandoHistorico = false;
      }
    });
  }

  fecharHistorico() {
    this.modalHistoricoAberto = false;
    this.pedidoHistoricoSelecionado = null;
  }

  // ===== Exportações (Lista Filtrada + Individual) =====
  exportarLista(formato: 'excel' | 'csv' | 'pdf') {
    if (this.filtrados.length === 0) {
      this.error = 'Não há pedidos na lista filtrada para exportar.';
      return;
    }
    if (formato === 'excel') exportarListaPedidosExcel(this.filtrados);
    if (formato === 'csv') exportarListaPedidosCsv(this.filtrados);
    if (formato === 'pdf') exportarListaPedidosPdf(this.filtrados);
  }

  alternarMenuExport(id: string) {
    this.pedidoMenuExportId = this.pedidoMenuExportId === id ? null : id;
  }

  exportarIndividual(p: PedidoVenda, formato: 'excel' | 'csv' | 'pdf') {
    this.pedidoMenuExportId = null;
    if (formato === 'excel') exportarPedidoIndividualExcel(p);
    if (formato === 'csv') exportarPedidoIndividualCsv(p);
    if (formato === 'pdf') exportarPedidoIndividualPdf(p);
  }

  statusLabel(s: number): string {
    const map: Record<number, string> = { 1: 'Rascunho', 2: 'Aberto', 3: 'Faturado', 4: 'Recebido', 5: 'Cancelado' };
    return map[s] ?? '—';
  }

  statusClass(s: number): string {
    const map: Record<number, string> = {
      1: 'badge-gray',
      2: 'badge-blue',
      3: 'badge-green',
      4: 'badge-green',
      5: 'badge-red'
    };
    return map[s] ?? 'badge-gray';
  }
}
