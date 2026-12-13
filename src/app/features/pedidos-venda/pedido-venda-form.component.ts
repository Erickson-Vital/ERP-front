import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { mensagemErro } from '../../core/error-util';
import {
  Cliente,
  EnderecoCliente,
  OpcaoCategoria,
  PedidoVenda,
  PedidoVendaCreate,
  PedidoVendaHistorico,
  Produto,
  VerificacaoEstoque
} from '../../core/models';
import {
  exportarPedidoIndividualCsv,
  exportarPedidoIndividualExcel,
  exportarPedidoIndividualPdf
} from './pedido-venda-export.util';
import { IconeComponent } from '../../shared/icone.component';

export interface ItemFormPv {
  produtoId: string;
  buscaProduto: string;
  produtoCodigo: string;
  produtoDescricao: string;
  unidadeMedidaId: string;
  unidadeMedidaSigla: string;
  codigoProdutoNoCliente: string;
  quantidade: number;
  precoUnitario: number;
  possuiDesconto: boolean;
  descontoPercentual: number;
  dataSolicitada: string;
  primeiraDataConfirmada: string;
  dataRenegociada: string;
  loteMinimo: number;
  moq: number;
  leadTimeDias: number;
}

export interface EnderecoOpcao {
  id: string | null;
  texto: string;
  principal: boolean;
}

@Component({
  selector: 'app-pedido-venda-form',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, IconeComponent],
  templateUrl: './pedido-venda-form.component.html',
  styleUrls: ['./pedido-venda-form.component.css']
})
export class PedidoVendaFormComponent implements OnInit {
  pedidoId: string | null = null;
  somenteLeitura = false;
  carregando = false;
  salvando = false;
  erro = '';
  msg = '';

  pedidoCarregado: PedidoVenda | null = null;

  // Catálogos carregados
  clientes: Cliente[] = [];
  produtos: Produto[] = [];
  filiais: OpcaoCategoria[] = [];
  vendedores: OpcaoCategoria[] = [];
  tiposOperacao: OpcaoCategoria[] = [];
  modalidadesFrete: OpcaoCategoria[] = [];
  formasPagamentoOpcoes: OpcaoCategoria[] = [];
  enderecosCliente: EnderecoOpcao[] = [];

  // Campos de cabeçalho e condições comerciais
  empresaNome = '';
  numeroPedido = '';
  dataEmissaoIso = '';
  pedidoCliente = '';

  filialId: string | null = null;
  buscaFilial = '';

  clienteId = '';
  buscaCliente = '';
  clienteCodigo = '';
  clienteNome = '';
  clienteLimiteCredito = 0;

  prazoPagamento = '';
  formaPagamento = '';

  vendedorId: string | null = null;
  buscaVendedor = '';

  tipoOperacaoId: string | null = null;
  buscaTipoOperacao = '';

  modalidadeFreteId: string | null = null;
  buscaModalidadeFrete = '';

  enderecoEntregaId: string | null = null;
  enderecoEntregaTexto = '';
  buscaEndereco = '';

  observacoes = '';
  prioridade = 2;

  // Linhas de Itens / Entregas
  itens: ItemFormPv[] = [];

  // Alertas de estoque (endpoint verificar-estoque)
  alertasEstoque: Record<string, VerificacaoEstoque> = {};

  // Controle de dropdown pesquisável aberto
  dropdownAberto: string | null = null;
  private blurTimer: ReturnType<typeof setTimeout> | null = null;

  // Modal de engrenagem (cadastros auxiliares)
  modalGearAberto = false;
  gearRota = '';
  gearTitulo = '';
  gearItens: OpcaoCategoria[] = [];
  gearNovoNome = '';
  gearEditId: string | null = null;
  gearEditNome = '';
  gearErro = '';

  // Modal de histórico de alterações
  modalHistoricoAberto = false;
  historicos: PedidoVendaHistorico[] = [];
  carregandoHistorico = false;

  constructor(
    private api: ApiService,
    private auth: AuthService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit() {
    this.pedidoId = this.route.snapshot.paramMap.get('id');
    this.somenteLeitura = !!this.route.snapshot.data['visualizar'];
    this.dataEmissaoIso = this.hojeIso();
    this.empresaNome = this.auth.sessaoAtual?.empresaNome || 'Carregando empresa...';

    this.carregarCatalogos();

    if (this.pedidoId) {
      this.carregarPedidoExistente(this.pedidoId);
    } else {
      this.itens = [this.criarItemVazio()];
      this.api.getMinhaEmpresaVenda().subscribe({
        next: emp => {
          this.empresaNome = emp?.nome || this.auth.sessaoAtual?.empresaNome || 'Empresa Padrão';
        },
        error: () => {
          this.empresaNome = this.auth.sessaoAtual?.empresaNome || 'Empresa Padrão';
        }
      });
    }
  }

  private hojeIso(): string {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  private isoParaInputDate(valor?: string | null): string {
    if (!valor) return '';
    return valor.length >= 10 ? valor.substring(0, 10) : valor;
  }

  carregarCatalogos() {
    this.api.getClientes().subscribe({
      next: r => (this.clientes = (r || []).filter(c => !c.desativado)),
      error: () => {}
    });
    this.api.getProdutos().subscribe({
      next: r => {
        this.produtos = (r || []).filter(p => p.ativo);
        this.sincronizarParametrosProdutosNosItens();
      },
      error: () => {}
    });
    this.recarregarOpcoesAuxiliares();
  }

  recarregarOpcoesAuxiliares() {
    this.api.getOpcoesCategoria('filiais').subscribe({
      next: r => {
        this.filiais = r || [];
        if (this.filialId && !this.buscaFilial) {
          this.buscaFilial = this.filiais.find(x => x.id === this.filialId)?.nome || '';
        }
      },
      error: () => {}
    });
    this.api.getOpcoesCategoria('vendedores').subscribe({
      next: r => {
        this.vendedores = r || [];
        if (this.vendedorId && !this.buscaVendedor) {
          this.buscaVendedor = this.vendedores.find(x => x.id === this.vendedorId)?.nome || '';
        }
      },
      error: () => {}
    });
    this.api.getOpcoesCategoria('tipos-operacao-venda').subscribe({
      next: r => {
        this.tiposOperacao = r || [];
        if (this.tipoOperacaoId && !this.buscaTipoOperacao) {
          this.buscaTipoOperacao = this.tiposOperacao.find(x => x.id === this.tipoOperacaoId)?.nome || '';
        } else if (!this.pedidoId && !this.tipoOperacaoId && this.tiposOperacao.length > 0) {
          const padrao = this.tiposOperacao.find(t => t.nome.toLowerCase() === 'venda') || this.tiposOperacao[0];
          this.selecionarTipoOperacao(padrao);
        }
      },
      error: () => {}
    });
    this.api.getOpcoesCategoria('modalidades-frete').subscribe({
      next: r => {
        this.modalidadesFrete = r || [];
        if (this.modalidadeFreteId && !this.buscaModalidadeFrete) {
          this.buscaModalidadeFrete = this.modalidadesFrete.find(x => x.id === this.modalidadeFreteId)?.nome || '';
        }
      },
      error: () => {}
    });
    this.api.getOpcoesCategoria('formas-pagamento').subscribe({
      next: r => (this.formasPagamentoOpcoes = r || []),
      error: () => {}
    });
  }

  carregarPedidoExistente(id: string) {
    this.carregando = true;
    this.api.getPedidoVenda(id).subscribe({
      next: p => {
        this.carregando = false;
        this.pedidoCarregado = p;
        // Se pedido estiver Faturado (3) ou Cancelado (5), bloqueia edição automaticamente
        if (p.status === 3 || p.status === 5) {
          this.somenteLeitura = true;
        }

        this.empresaNome = p.empresaNome || this.auth.sessaoAtual?.empresaNome || '—';
        this.numeroPedido = p.numero;
        this.dataEmissaoIso = this.isoParaInputDate(p.dataEmissao) || this.hojeIso();
        this.pedidoCliente = p.pedidoCliente || '';

        this.filialId = p.filialId || null;
        this.buscaFilial = p.filialNome || '';

        this.clienteId = p.clienteId;
        this.clienteCodigo = p.clienteCodigo || '';
        this.clienteNome = p.clienteNome || '';
        this.buscaCliente = p.clienteCodigo ? `${p.clienteCodigo} - ${p.clienteNome || ''}` : (p.clienteNome || '');

        this.prazoPagamento = p.prazoPagamento || '';
        this.formaPagamento = p.formaPagamento || '';

        this.vendedorId = p.vendedorId || null;
        this.buscaVendedor = p.vendedorNome || '';

        this.tipoOperacaoId = p.tipoOperacaoId || null;
        this.buscaTipoOperacao = p.tipoOperacaoNome || '';

        this.modalidadeFreteId = p.modalidadeFreteId || null;
        this.buscaModalidadeFrete = p.modalidadeFreteNome || '';

        this.enderecoEntregaId = p.enderecoEntregaId || null;
        this.enderecoEntregaTexto = p.enderecoEntregaTexto || '';
        this.buscaEndereco = p.enderecoEntregaTexto || '';

        this.observacoes = p.observacoes || '';
        this.prioridade = p.prioridade || 2;

        this.itens = (p.itens || []).map(i => ({
          produtoId: i.produtoId,
          buscaProduto: i.produtoCodigo ? `${i.produtoCodigo} - ${i.produtoDescricao}` : i.produtoDescricao,
          produtoCodigo: i.produtoCodigo || '',
          produtoDescricao: i.produtoDescricao || '',
          unidadeMedidaId: i.unidadeMedidaId,
          unidadeMedidaSigla: i.unidadeMedidaSigla || 'UN',
          codigoProdutoNoCliente: i.codigoProdutoNoCliente || '',
          quantidade: Number(i.quantidade || 1),
          precoUnitario: Number(i.precoUnitario || 0),
          possuiDesconto: !!i.possuiDesconto || Number(i.descontoPercentual || 0) > 0,
          descontoPercentual: Number(i.descontoPercentual || 0),
          dataSolicitada: this.isoParaInputDate(i.dataSolicitada),
          primeiraDataConfirmada: this.isoParaInputDate(i.primeiraDataConfirmada),
          dataRenegociada: this.isoParaInputDate(i.dataRenegociada),
          loteMinimo: Number(i.loteMinimo || 0),
          moq: Number(i.moq || 0),
          leadTimeDias: Number(i.leadTimeDias || 0)
        }));

        if (this.itens.length === 0) {
          this.itens = [this.criarItemVazio()];
        }

        if (p.clienteId) {
          this.carregarEnderecosDoCliente(p.clienteId, false);
        }
        this.sincronizarParametrosProdutosNosItens();
        this.checarEstoqueItens();
      },
      error: e => {
        this.carregando = false;
        this.definirErro(mensagemErro(e, 'Não foi possível carregar o pedido de venda.'));
      }
    });
  }

  criarItemVazio(): ItemFormPv {
    return {
      produtoId: '',
      buscaProduto: '',
      produtoCodigo: '',
      produtoDescricao: '',
      unidadeMedidaId: '',
      unidadeMedidaSigla: '',
      codigoProdutoNoCliente: '',
      quantidade: 1,
      precoUnitario: 0,
      possuiDesconto: false,
      descontoPercentual: 0,
      dataSolicitada: this.hojeIso(),
      primeiraDataConfirmada: '',
      dataRenegociada: '',
      loteMinimo: 0,
      moq: 0,
      leadTimeDias: 0
    };
  }

  sincronizarParametrosProdutosNosItens() {
    if (!this.produtos.length || !this.itens.length) return;
    for (const item of this.itens) {
      if (!item.produtoId) continue;
      const prod = this.produtos.find(x => x.id === item.produtoId);
      if (prod) {
        item.loteMinimo = Number(prod.loteMinimo || 0);
        item.moq = Number(prod.moq || 0);
        item.leadTimeDias = Number(prod.leadTimeDias || 0);
      }
    }
  }

  // =========================================================================
  // CONTROLE DE DROPDOWNS PESQUISÁVEIS
  // =========================================================================
  abrirDropdown(chave: string) {
    if (this.somenteLeitura) return;
    if (this.blurTimer) clearTimeout(this.blurTimer);
    this.dropdownAberto = chave;
  }

  fecharDropdownComAtraso() {
    if (this.blurTimer) clearTimeout(this.blurTimer);
    this.blurTimer = setTimeout(() => {
      this.dropdownAberto = null;
    }, 180);
  }

  get filiaisFiltradas(): OpcaoCategoria[] {
    const t = (this.buscaFilial || '').trim().toLowerCase();
    if (!t) return this.filiais;
    return this.filiais.filter(f => f.nome.toLowerCase().includes(t));
  }

  selecionarFilial(f: OpcaoCategoria) {
    this.filialId = f.id;
    this.buscaFilial = f.nome;
    this.dropdownAberto = null;
  }

  limparFilialAoDigitar() {
    this.abrirDropdown('filial');
    const exato = this.filiais.find(f => f.nome.toLowerCase() === (this.buscaFilial || '').trim().toLowerCase());
    this.filialId = exato ? exato.id : null;
  }

  get clientesFiltrados(): Cliente[] {
    const t = (this.buscaCliente || '').trim().toLowerCase();
    const base = this.clientes;
    if (!t) return base.slice(0, 30);
    return base
      .filter(
        c =>
          (c.codigoCliente || '').toLowerCase().includes(t) ||
          (c.nome || '').toLowerCase().includes(t) ||
          (c.cpfCnpj || '').toLowerCase().includes(t)
      )
      .slice(0, 30);
  }

  aoDigitarCliente() {
    this.abrirDropdown('cliente');
    if (!this.buscaCliente.trim()) {
      this.clienteId = '';
      this.clienteCodigo = '';
      this.clienteNome = '';
      this.clienteLimiteCredito = 0;
      this.prazoPagamento = '';
      this.enderecosCliente = [];
    }
  }

  selecionarCliente(c: Cliente) {
    this.clienteId = c.id;
    this.clienteCodigo = c.codigoCliente || '';
    this.clienteNome = c.nome || '';
    this.clienteLimiteCredito = Number(c.limiteCredito || 0);
    this.buscaCliente = c.codigoCliente ? `${c.codigoCliente} - ${c.nome}` : c.nome;
    this.prazoPagamento = c.condicaoPagamentoPadrao || '';
    if (!this.formaPagamento && c.formasPagamentoAceitas) {
      this.formaPagamento = c.formasPagamentoAceitas.split(',')[0].trim();
    }
    this.dropdownAberto = null;
    this.carregarEnderecosDoCliente(c.id, true);
  }

  carregarEnderecosDoCliente(clienteId: string, selecionarPadrao: boolean) {
    this.api.getCliente(clienteId).subscribe({
      next: cli => {
        this.clienteLimiteCredito = Number(cli.limiteCredito || 0);
        this.prazoPagamento = cli.condicaoPagamentoPadrao || this.prazoPagamento || '';
        if (!this.formaPagamento && cli.formasPagamentoAceitas) {
          this.formaPagamento = cli.formasPagamentoAceitas.split(',')[0].trim();
        }
        const lista: EnderecoOpcao[] = [];
        for (const e of cli.enderecos || []) {
          const txt = this.formatarEndereco(e);
          if (txt) {
            lista.push({ id: e.id || null, texto: txt, principal: !!e.principal });
          }
        }
        if (lista.length === 0 && (cli.logradouro || cli.cidade)) {
          const txtResumo = this.formatarEndereco({
            logradouro: cli.logradouro,
            numero: cli.numero,
            bairro: cli.bairro,
            cidade: cli.cidade,
            uf: cli.uf,
            cep: cli.cep,
            categoria: cli.categoriaEndereco,
            principal: true
          });
          if (txtResumo) {
            lista.push({ id: null, texto: txtResumo, principal: true });
          }
        }
        this.enderecosCliente = lista;

        if (selecionarPadrao) {
          const princ = lista.find(x => x.principal) || lista[0];
          if (princ) {
            this.selecionarEndereco(princ);
          } else {
            this.enderecoEntregaId = null;
            this.enderecoEntregaTexto = '';
            this.buscaEndereco = '';
          }
        }
      },
      error: () => {}
    });
  }

  formatarEndereco(e: EnderecoCliente): string {
    const partes: string[] = [];
    if (e.categoria) partes.push(`[${e.categoria}]`);
    const rua = [e.logradouro, e.numero].filter(Boolean).join(', ');
    if (rua) partes.push(rua);
    if (e.complemento) partes.push(e.complemento);
    if (e.bairro) partes.push(e.bairro);
    const cidUf = [e.cidade, e.uf].filter(Boolean).join('/');
    if (cidUf) partes.push(cidUf);
    if (e.cep) partes.push(`CEP ${e.cep}`);
    return partes.join(' - ');
  }

  get enderecosFiltrados(): EnderecoOpcao[] {
    const t = (this.buscaEndereco || '').trim().toLowerCase();
    if (!t) return this.enderecosCliente;
    return this.enderecosCliente.filter(e => e.texto.toLowerCase().includes(t));
  }

  aoDigitarEndereco() {
    this.abrirDropdown('endereco');
    this.enderecoEntregaId = null;
    this.enderecoEntregaTexto = this.buscaEndereco;
  }

  selecionarEndereco(e: EnderecoOpcao) {
    this.enderecoEntregaId = e.id;
    this.enderecoEntregaTexto = e.texto;
    this.buscaEndereco = e.texto;
    this.dropdownAberto = null;
  }

  get vendedoresFiltrados(): OpcaoCategoria[] {
    const t = (this.buscaVendedor || '').trim().toLowerCase();
    if (!t) return this.vendedores;
    return this.vendedores.filter(v => v.nome.toLowerCase().includes(t));
  }

  limparVendedorAoDigitar() {
    this.abrirDropdown('vendedor');
    const exato = this.vendedores.find(v => v.nome.toLowerCase() === (this.buscaVendedor || '').trim().toLowerCase());
    this.vendedorId = exato ? exato.id : null;
  }

  selecionarVendedor(v: OpcaoCategoria) {
    this.vendedorId = v.id;
    this.buscaVendedor = v.nome;
    this.dropdownAberto = null;
  }

  get tiposOperacaoFiltrados(): OpcaoCategoria[] {
    const t = (this.buscaTipoOperacao || '').trim().toLowerCase();
    if (!t) return this.tiposOperacao;
    return this.tiposOperacao.filter(o => o.nome.toLowerCase().includes(t));
  }

  limparTipoOperacaoAoDigitar() {
    this.abrirDropdown('tipoOperacao');
    const exato = this.tiposOperacao.find(
      o => o.nome.toLowerCase() === (this.buscaTipoOperacao || '').trim().toLowerCase()
    );
    this.tipoOperacaoId = exato ? exato.id : null;
  }

  selecionarTipoOperacao(o: OpcaoCategoria) {
    this.tipoOperacaoId = o.id;
    this.buscaTipoOperacao = o.nome;
    this.dropdownAberto = null;
  }

  get modalidadesFreteFiltradas(): OpcaoCategoria[] {
    const t = (this.buscaModalidadeFrete || '').trim().toLowerCase();
    if (!t) return this.modalidadesFrete;
    return this.modalidadesFrete.filter(m => m.nome.toLowerCase().includes(t));
  }

  limparFreteAoDigitar() {
    this.abrirDropdown('frete');
    const exato = this.modalidadesFrete.find(
      m => m.nome.toLowerCase() === (this.buscaModalidadeFrete || '').trim().toLowerCase()
    );
    this.modalidadeFreteId = exato ? exato.id : null;
  }

  selecionarModalidadeFrete(m: OpcaoCategoria) {
    this.modalidadeFreteId = m.id;
    this.buscaModalidadeFrete = m.nome;
    this.dropdownAberto = null;
  }

  // =========================================================================
  // ITENS DO PEDIDO (PRODUTOS, ENTREGAS, CÁLCULOS E ALERTAS)
  // =========================================================================
  produtosFiltradosItem(item: ItemFormPv): Produto[] {
    const t = (item.buscaProduto || '').trim().toLowerCase();
    if (!t) return this.produtos.slice(0, 30);
    return this.produtos
      .filter(
        p =>
          (p.codigo || '').toLowerCase().includes(t) ||
          (p.descricao || '').toLowerCase().includes(t) ||
          (p.codigoBarras || '').toLowerCase().includes(t)
      )
      .slice(0, 30);
  }

  aoDigitarProdutoItem(item: ItemFormPv, idx: number) {
    this.abrirDropdown('prod-' + idx);
    if (!item.buscaProduto.trim()) {
      item.produtoId = '';
      item.produtoCodigo = '';
      item.produtoDescricao = '';
      item.unidadeMedidaId = '';
      item.unidadeMedidaSigla = '';
      item.precoUnitario = 0;
      item.loteMinimo = 0;
      item.moq = 0;
      item.leadTimeDias = 0;
    }
  }

  selecionarProdutoItem(item: ItemFormPv, p: Produto) {
    item.produtoId = p.id;
    item.produtoCodigo = p.codigo;
    item.produtoDescricao = p.descricao;
    item.buscaProduto = p.codigo;
    item.unidadeMedidaId = p.unidadeMedidaId;
    item.unidadeMedidaSigla = p.unidadeMedidaSigla || 'UN';
    item.precoUnitario = Number(p.precoVendaPadrao || 0);
    item.loteMinimo = Number(p.loteMinimo || 0);
    item.moq = Number(p.moq || 0);
    item.leadTimeDias = Number(p.leadTimeDias || 0);
    this.dropdownAberto = null;
    this.checarEstoqueItens();
  }

  aoAlternarDesconto(item: ItemFormPv) {
    if (!item.possuiDesconto) {
      item.descontoPercentual = 0;
    }
  }

  adicionarItem() {
    if (this.somenteLeitura) return;
    this.itens.push(this.criarItemVazio());
  }

  duplicarItemOutraData(idx: number) {
    if (this.somenteLeitura) return;
    const orig = this.itens[idx];
    const copia: ItemFormPv = {
      ...orig,
      primeiraDataConfirmada: '',
      dataRenegociada: ''
    };
    this.itens.splice(idx + 1, 0, copia);
    this.checarEstoqueItens();
  }

  removerItem(idx: number) {
    if (this.somenteLeitura || this.itens.length <= 1) return;
    this.itens.splice(idx, 1);
    this.checarEstoqueItens();
  }

  calcularBrutoItem(item: ItemFormPv): number {
    const q = Math.max(0, Number(item.quantidade || 0));
    const u = Math.max(0, Number(item.precoUnitario || 0));
    return Math.round(q * u * 100) / 100;
  }

  calcularDescontoValorItem(item: ItemFormPv): number {
    if (!item.possuiDesconto) return 0;
    const pct = Math.min(100, Math.max(0, Number(item.descontoPercentual || 0)));
    return Math.round(this.calcularBrutoItem(item) * (pct / 100) * 100) / 100;
  }

  calcularTotalItem(item: ItemFormPv): number {
    return Math.max(0, Math.round((this.calcularBrutoItem(item) - this.calcularDescontoValorItem(item)) * 100) / 100);
  }

  get totalBrutoPedido(): number {
    return this.itens.reduce((acc, i) => acc + this.calcularBrutoItem(i), 0);
  }

  get totalDescontosPedido(): number {
    return this.itens.reduce((acc, i) => acc + this.calcularDescontoValorItem(i), 0);
  }

  get totalLiquidoPedido(): number {
    return this.itens.reduce((acc, i) => acc + this.calcularTotalItem(i), 0);
  }

  get limiteCreditoExcedido(): boolean {
    return !!this.clienteId && this.clienteLimiteCredito > 0 && this.totalLiquidoPedido > this.clienteLimiteCredito;
  }

  definirErro(mensagem: string) {
    this.erro = mensagem;
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {}
  }

  /** Confronta Quantidade com Lote Mínimo e MOQ, Data Solicitada com Lead Time e saldo em Estoque. */
  obterAlertasItem(item: ItemFormPv): string[] {
    const avisos: string[] = [];
    if (!item.produtoId) return avisos;

    const qtd = Number(item.quantidade || 0);
    if (item.moq > 0 && qtd < item.moq) {
      avisos.push(
        `MOQ não atingido: quantidade solicitada (${qtd}) é inferior à quantidade mínima de pedido MOQ (${item.moq} ${item.unidadeMedidaSigla || 'UN'}).`
      );
    }

    if (item.loteMinimo > 0) {
      if (qtd < item.loteMinimo) {
        avisos.push(
          `Lote Mínimo (L.mín) não atingido: quantidade solicitada (${qtd}) é inferior ao lote mínimo (${item.loteMinimo} ${item.unidadeMedidaSigla || 'UN'}).`
        );
      } else {
        const quociente = qtd / item.loteMinimo;
        const resto = Math.abs(quociente - Math.round(quociente));
        if (resto > 0.0001) {
          avisos.push(
            `Múltiplo de Lote Mínimo (L.mín): quantidade solicitada (${qtd}) não é múltipla do lote mínimo (${item.loteMinimo} ${item.unidadeMedidaSigla || 'UN'}).`
          );
        }
      }
    }

    if (item.leadTimeDias > 0 && item.dataSolicitada) {
      const baseStr = this.dataEmissaoIso || this.hojeIso();
      const baseDate = new Date(baseStr + 'T00:00:00');
      const solicDate = new Date(item.dataSolicitada + 'T00:00:00');
      if (!isNaN(baseDate.getTime()) && !isNaN(solicDate.getTime())) {
        const minDate = new Date(baseDate);
        minDate.setDate(minDate.getDate() + item.leadTimeDias);
        if (solicDate.getTime() < minDate.getTime()) {
          avisos.push(
            `Lead Time (LT = ${item.leadTimeDias} dia(s)): a data solicitada (${solicDate.toLocaleDateString('pt-BR')}) é anterior à previsão mínima de entrega (${minDate.toLocaleDateString('pt-BR')}).`
          );
        }
      }
    }

    const est = this.alertasEstoque[item.produtoId];
    if (est && !est.suficiente) {
      const falta = Math.max(0, Number((est.quantidadeSolicitada - est.quantidadeDisponivel).toFixed(4)));
      avisos.push(
        `Estoque atual insuficiente: saldo disponível (${est.quantidadeDisponivel}) para ${est.quantidadeSolicitada} solicitado(s) no pedido (faltam ${falta}).`
      );
    }

    return avisos;
  }

  checarEstoqueItens() {
    const validos = this.itens.filter(i => i.produtoId && Number(i.quantidade) > 0);
    if (validos.length === 0) {
      this.alertasEstoque = {};
      return;
    }

    const payload = validos.map(i => ({
      produtoId: i.produtoId,
      unidadeMedidaId: i.unidadeMedidaId,
      quantidade: Number(i.quantidade),
      precoUnitario: Number(i.precoUnitario),
      desconto: this.calcularDescontoValorItem(i)
    }));

    this.api.verificarEstoque(payload).subscribe({
      next: res => {
        const mapa: Record<string, VerificacaoEstoque> = {};
        for (const v of res || []) {
          mapa[v.produtoId] = v;
        }
        this.alertasEstoque = mapa;
      },
      error: () => {}
    });
  }

  // =========================================================================
  // SALVAR (CRIAR OU ALTERAR)
  // =========================================================================
  salvar() {
    if (this.somenteLeitura || this.salvando) return;
    this.erro = '';
    this.msg = '';

    if (!this.clienteId) {
      this.definirErro('Campo obrigatório: selecione um Cliente válido na lista de Código do Cliente.');
      return;
    }
    if (!this.tipoOperacaoId) {
      this.definirErro('Campo obrigatório: selecione um Tipo de Operação válido na lista.');
      return;
    }
    if (!this.formaPagamento || !this.formaPagamento.trim()) {
      this.definirErro('Campo obrigatório: informe a Forma de Pagamento do pedido.');
      return;
    }
    if (this.itens.length === 0) {
      this.definirErro('Adicione ao menos um item ao pedido de venda.');
      return;
    }

    for (let idx = 0; idx < this.itens.length; idx++) {
      const i = this.itens[idx];
      const pos = idx + 1;
      if (!i.produtoId) {
        this.definirErro(`Item #${pos}: selecione um produto válido na lista de Código do Produto.`);
        return;
      }
      if (!i.quantidade || Number(i.quantidade) <= 0) {
        this.definirErro(`Item #${pos} (${i.produtoCodigo}): informe uma Quantidade Pedido maior que zero.`);
        return;
      }
      if (!i.dataSolicitada) {
        this.definirErro(`Item #${pos} (${i.produtoCodigo}): informe a Data Solicitada de entrega.`);
        return;
      }
    }

    // Reúne todos os alertas não bloqueantes (L.mín, MOQ, Lead Time, Estoque)
    const resumoAlertas: string[] = [];
    this.itens.forEach((item, idx) => {
      const avs = this.obterAlertasItem(item);
      for (const a of avs) {
        resumoAlertas.push(`• Item #${idx + 1} [${item.produtoCodigo}]: ${a}`);
      }
    });

    if (resumoAlertas.length > 0) {
      const confirmar = confirm(
        `ATENÇÃO — As seguintes condições comerciais/produtivas poderão não ser cumpridas:\n\n` +
          resumoAlertas.join('\n') +
          `\n\nDeseja prosseguir e salvar o Pedido de Venda mesmo assim?`
      );
      if (!confirmar) return;
    }

    const dto: PedidoVendaCreate = {
      filialId: this.filialId || null,
      pedidoCliente: this.pedidoCliente?.trim() || '',
      clienteId: this.clienteId,
      prazoPagamento: this.prazoPagamento?.trim() || '',
      formaPagamento: this.formaPagamento.trim(),
      vendedorId: this.vendedorId || null,
      tipoOperacaoId: this.tipoOperacaoId,
      modalidadeFreteId: this.modalidadeFreteId || null,
      enderecoEntregaId: this.enderecoEntregaId || null,
      enderecoEntregaTexto: this.enderecoEntregaTexto?.trim() || this.buscaEndereco?.trim() || '',
      observacoes: this.observacoes?.trim() || '',
      prioridade: Number(this.prioridade) || 2,
      itens: this.itens.map(i => ({
        produtoId: i.produtoId,
        unidadeMedidaId: i.unidadeMedidaId,
        codigoProdutoNoCliente: i.codigoProdutoNoCliente?.trim() || '',
        quantidade: Number(i.quantidade),
        precoUnitario: Number(i.precoUnitario),
        possuiDesconto: !!i.possuiDesconto,
        descontoPercentual: i.possuiDesconto ? Number(i.descontoPercentual || 0) : 0,
        dataSolicitada: i.dataSolicitada || null,
        primeiraDataConfirmada: i.primeiraDataConfirmada || null,
        dataRenegociada: i.dataRenegociada || null
      }))
    };

    this.salvando = true;
    const req$ = this.pedidoId
      ? this.api.updatePedidoVenda(this.pedidoId, dto)
      : this.api.createPedidoVenda(dto);

    req$.subscribe({
      next: salvo => {
        this.salvando = false;
        this.router.navigate(['/pedidos-venda'], {
          queryParams: { salvo: salvo.numero }
        });
      },
      error: e => {
        this.salvando = false;
        this.definirErro(mensagemErro(e, 'Erro ao salvar o pedido de venda.'));
      }
    });
  }

  // =========================================================================
  // AÇÕES EXTRAS NA VISUALIZAÇÃO / EDIÇÃO (DUPLICAR, HISTÓRICO, EXPORTAR)
  // =========================================================================
  irParaEdicao() {
    if (!this.pedidoId) return;
    this.router.navigate(['/pedidos-venda', this.pedidoId, 'editar']);
  }

  podeAlterarAtual(): boolean {
    if (!this.pedidoCarregado) return false;
    return this.pedidoCarregado.status !== 3 && this.pedidoCarregado.status !== 5;
  }

  duplicarAtual() {
    if (!this.pedidoCarregado) return;
    if (!confirm(`Deseja duplicar o pedido ${this.pedidoCarregado.numero}?`)) return;
    this.api.duplicarPedidoVenda(this.pedidoCarregado.id).subscribe({
      next: novo => {
        this.router.navigate(['/pedidos-venda', novo.id, 'editar']);
      },
      error: e => this.definirErro(mensagemErro(e, 'Erro ao duplicar pedido.'))
    });
  }

  abrirHistorico() {
    if (!this.pedidoId) return;
    this.modalHistoricoAberto = true;
    this.carregandoHistorico = true;
    this.historicos = [];
    this.api.getHistoricoPedidoVenda(this.pedidoId).subscribe({
      next: h => {
        this.historicos = h || [];
        this.carregandoHistorico = false;
      },
      error: () => {
        this.carregandoHistorico = false;
      }
    });
  }

  exportarAtual(formato: 'excel' | 'csv' | 'pdf') {
    if (!this.pedidoCarregado) return;
    if (formato === 'excel') exportarPedidoIndividualExcel(this.pedidoCarregado);
    else if (formato === 'csv') exportarPedidoIndividualCsv(this.pedidoCarregado);
    else exportarPedidoIndividualPdf(this.pedidoCarregado);
  }

  statusLabel(s?: number): string {
    const map: Record<number, string> = {
      1: 'Rascunho',
      2: 'Aberto',
      3: 'Faturado',
      4: 'Recebido',
      5: 'Cancelado'
    };
    return s ? map[s] ?? '—' : 'Novo';
  }

  statusBadge(s?: number): string {
    if (s === 3) return 'badge-green';
    if (s === 5) return 'badge-red';
    if (s === 2) return 'badge-blue';
    return 'badge-gray';
  }

  get dataEmissaoFormatada(): string {
    if (!this.dataEmissaoIso) return '—';
    const [ano, mes, dia] = this.dataEmissaoIso.split('-');
    if (!ano || !mes || !dia) return this.dataEmissaoIso;
    return `${dia}/${mes}/${ano}`;
  }

  // =========================================================================
  // MODAL DE ENGRENAGEM (FILIAIS, VENDEDORES, TIPOS DE OPERAÇÃO, FRETES, PAGTO)
  // =========================================================================
  abrirGear(rota: string, titulo: string) {
    if (this.somenteLeitura) return;
    this.gearRota = rota;
    this.gearTitulo = titulo;
    this.gearNovoNome = '';
    this.gearEditId = null;
    this.gearEditNome = '';
    this.gearErro = '';
    this.modalGearAberto = true;
    this.carregarItensGear();
  }

  fecharGear() {
    this.modalGearAberto = false;
    this.recarregarOpcoesAuxiliares();
  }

  carregarItensGear() {
    this.api.getOpcoesCategoria(this.gearRota).subscribe({
      next: r => (this.gearItens = r || []),
      error: () => (this.gearErro = 'Erro ao carregar opções.')
    });
  }

  adicionarItemGear() {
    const nome = (this.gearNovoNome || '').trim();
    if (!nome) return;
    this.gearErro = '';
    this.api.addOpcaoCategoria(this.gearRota, nome).subscribe({
      next: criado => {
        this.gearNovoNome = '';
        this.carregarItensGear();
        this.recarregarOpcoesAuxiliares();
        if (this.gearRota === 'filiais') this.selecionarFilial(criado);
        else if (this.gearRota === 'vendedores') this.selecionarVendedor(criado);
        else if (this.gearRota === 'tipos-operacao-venda') this.selecionarTipoOperacao(criado);
        else if (this.gearRota === 'modalidades-frete') this.selecionarModalidadeFrete(criado);
        else if (this.gearRota === 'formas-pagamento') this.formaPagamento = criado.nome;
      },
      error: e => (this.gearErro = mensagemErro(e, 'Erro ao adicionar opção.'))
    });
  }

  iniciarEdicaoGear(op: OpcaoCategoria) {
    this.gearEditId = op.id;
    this.gearEditNome = op.nome;
    this.gearErro = '';
  }

  salvarEdicaoGear(op: OpcaoCategoria) {
    const nome = (this.gearEditNome || '').trim();
    if (!nome) return;
    this.api.updateOpcaoCategoria(this.gearRota, op.id, nome).subscribe({
      next: () => {
        this.gearEditId = null;
        this.carregarItensGear();
        this.recarregarOpcoesAuxiliares();
      },
      error: e => (this.gearErro = mensagemErro(e, 'Erro ao renomear opção.'))
    });
  }

  excluirItemGear(op: OpcaoCategoria) {
    if (!confirm(`Excluir "${op.nome}"?`)) return;
    this.api.deleteOpcaoCategoria(this.gearRota, op.id).subscribe({
      next: () => {
        this.carregarItensGear();
        this.recarregarOpcoesAuxiliares();
      },
      error: e => (this.gearErro = mensagemErro(e, 'Não foi possível excluir (pode estar em uso).'))
    });
  }
}
