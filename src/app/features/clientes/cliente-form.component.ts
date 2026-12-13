import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { mensagemErro } from '../../core/error-util';
import { ClienteCreate, EnderecoCliente, OpcaoCategoria } from '../../core/models';
import { IconeComponent } from '../../shared/icone.component';

export type TipoListaOpcoes = 'categoriaCliente' | 'categoriaEndereco' | 'condicaoPagamento' | 'formaPagamento';
export type AbaCliente = 'geral' | 'endereco' | 'fiscal' | 'pagamentos';

@Component({
  selector: 'app-cliente-form',
  standalone: true,
  imports: [CommonModule, FormsModule, IconeComponent],
  templateUrl: './cliente-form.component.html',
  styleUrl: './cliente-form.component.css'
})
export class ClienteFormComponent implements OnInit {
  abaAtiva: AbaCliente = 'geral';
  clienteId: string | null = null;
  loading = false;
  salvando = false;
  error = '';
  sucesso = '';

  errosPorAba: Record<AbaCliente, boolean> = {
    geral: false,
    endereco: false,
    fiscal: false,
    pagamentos: false
  };

  form: ClienteCreate = this.blankForm();
  formasSelecionadas: string[] = [];

  // Lista de múltiplos endereços do cliente e formulário de endereço atual
  enderecos: EnderecoCliente[] = [];
  enderecoForm: EnderecoCliente = this.blankEndereco();
  editandoEnderecoIndex: number | null = null;
  erroEndereco = '';

  // Listas de seleção carregadas das tabelas dedicadas
  categoriasClienteObjs: OpcaoCategoria[] = [];
  categoriasEnderecoObjs: OpcaoCategoria[] = [];
  condicoesPagamentoObjs: OpcaoCategoria[] = [];
  formasPagamentoObjs: OpcaoCategoria[] = [];

  categoriasCliente: string[] = [];
  categoriasEndereco: string[] = [];
  condicoesPagamento: string[] = [];
  formasPagamento: string[] = [];

  // Estado do Modal da Engrenagem
  modalAberto = false;
  modalTipo: TipoListaOpcoes = 'categoriaCliente';
  modalTitulo = '';
  modalItens: string[] = [];
  modalObjs: OpcaoCategoria[] = [];
  novoItemTexto = '';
  editandoIndex: number | null = null;
  editandoTexto = '';

  readonly ufs = [
    'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
    'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
    'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
  ];

  constructor(
    private api: ApiService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit() {
    this.carregarListasOpcoes();
    this.clienteId = this.route.snapshot.paramMap.get('id');
    if (this.clienteId) {
      this.carregarCliente(this.clienteId);
    }
  }

  blankForm(): ClienteCreate {
    return {
      nome: '',
      cpfCnpj: '',
      codigoCliente: '',
      inscricaoEstadual: '',
      emailPrincipal: '',
      telefonePrincipal: '',
      celular: '',
      isentoIE: false,
      status: 1,
      desativado: 0,
      categoria: '',
      observacoes: '',
      enderecos: [],

      inscricaoEstadualProdutorRural: '',
      informacoesZonaFranca: '',
      regimeFiscal: '',

      condicaoPagamentoPadrao: '',
      limiteCredito: 0,
      prazoMaximoDias: 30,
      formasPagamentoAceitas: '',
      observacoesPagamento: ''
    };
  }

  blankEndereco(): EnderecoCliente {
    return {
      cep: '',
      pais: 'Brasil',
      uf: '',
      cidade: '',
      codigoIbge: '',
      logradouro: '',
      numero: '',
      bairro: '',
      complemento: '',
      categoria: 'Comercial',
      principal: this.enderecos ? this.enderecos.length === 0 : true
    };
  }

  limparErroAba(aba: AbaCliente) {
    this.errosPorAba[aba] = false;
  }

  aoAlternarIsentoIE() {
    if (this.form.isentoIE) {
      this.form.inscricaoEstadual = '';
    }
    this.limparErroAba('fiscal');
  }

  aoMudarStatusDiscreto(novoDesativado: number) {
    this.error = '';
    this.sucesso = '';
    const anterior = this.form.desativado ?? 0;
    const valor = Number(novoDesativado) === 1 ? 1 : 0;
    this.form.desativado = valor;
    this.form.status = valor === 1 ? 2 : 1;

    if (this.clienteId) {
      this.api.alterarStatusCliente(this.clienteId, valor).subscribe({
        next: c => {
          this.form.desativado = c.desativado ?? valor;
          this.form.status = c.status ?? (valor === 1 ? 2 : 1);
          this.sucesso = valor === 1 ? 'Status alterado para Desativado.' : 'Status alterado para Ativo.';
        },
        error: e => {
          this.form.desativado = anterior;
          this.form.status = anterior === 1 ? 2 : 1;
          this.error = mensagemErro(e, 'Erro ao atualizar o status do cliente.');
        }
      });
    }
  }

  // ---------- Seleção Múltipla de Formas de Pagamento ----------
  private interpretarFormasSalvas(bruto?: string): string[] {
    if (!bruto || !bruto.trim()) return [];
    const partes: string[] = [];
    for (const pedaco of bruto.split(',')) {
      const item = pedaco.trim();
      if (!item) continue;
      if (item.toLowerCase() === 'pix e boleto') {
        partes.push('PIX', 'Boleto Bancario');
      } else {
        partes.push(item);
      }
    }
    return Array.from(new Set(partes));
  }

  formaEstaSelecionada(fp: string): boolean {
    return this.formasSelecionadas.some(x => x.toLowerCase() === fp.toLowerCase());
  }

  alternarFormaPagamento(fp: string) {
    const idx = this.formasSelecionadas.findIndex(x => x.toLowerCase() === fp.toLowerCase());
    if (idx >= 0) {
      this.formasSelecionadas.splice(idx, 1);
    } else {
      this.formasSelecionadas.push(fp);
    }
    this.form.formasPagamentoAceitas = this.formasSelecionadas.join(', ');
    this.limparErroAba('pagamentos');
  }

  carregarCliente(id: string) {
    this.loading = true;
    this.api.getCliente(id).subscribe({
      next: c => {
        const regimeLimpo = c.regimeFiscal === 'Isento / Imune' ? '' : (c.regimeFiscal ?? '');
        this.form = {
          nome: c.nome ?? '',
          cpfCnpj: c.cpfCnpj ?? '',
          codigoCliente: c.codigoCliente ?? '',
          inscricaoEstadual: c.inscricaoEstadual ?? '',
          emailPrincipal: c.emailPrincipal ?? '',
          telefonePrincipal: c.telefonePrincipal ?? '',
          celular: c.celular ?? '',
          isentoIE: !!c.isentoIE,
          desativado: c.desativado ?? (c.status === 2 ? 1 : 0),
          status: c.desativado === 1 || c.status === 2 ? 2 : 1,
          categoria: c.categoria ?? '',
          observacoes: c.observacoes ?? '',

          inscricaoEstadualProdutorRural: c.inscricaoEstadualProdutorRural ?? '',
          informacoesZonaFranca: c.informacoesZonaFranca ?? '',
          regimeFiscal: regimeLimpo,

          condicaoPagamentoPadrao: c.condicaoPagamentoPadrao ?? '',
          limiteCredito: c.limiteCredito ?? 0,
          prazoMaximoDias: c.prazoMaximoDias ?? 0,
          formasPagamentoAceitas: c.formasPagamentoAceitas ?? '',
          observacoesPagamento: c.observacoesPagamento ?? ''
        };

        this.formasSelecionadas = this.interpretarFormasSalvas(this.form.formasPagamentoAceitas);
        this.form.formasPagamentoAceitas = this.formasSelecionadas.join(', ');

        if (c.enderecos && c.enderecos.length > 0) {
          this.enderecos = c.enderecos.map(e => ({
            id: e.id,
            cep: e.cep ?? '',
            pais: e.pais || 'Brasil',
            uf: e.uf ?? '',
            cidade: e.cidade ?? '',
            codigoIbge: e.codigoIbge ?? '',
            logradouro: e.logradouro ?? '',
            numero: e.numero ?? '',
            bairro: e.bairro ?? '',
            complemento: e.complemento ?? '',
            categoria: e.categoria || 'Comercial',
            principal: !!e.principal
          }));
        } else if (c.logradouro || c.cidade) {
          this.enderecos = [
            {
              cep: c.cep ?? '',
              pais: c.pais || 'Brasil',
              uf: c.uf ?? '',
              cidade: c.cidade ?? '',
              codigoIbge: c.codigoIbge ?? '',
              logradouro: c.logradouro ?? '',
              numero: c.numero ?? '',
              bairro: c.bairro ?? '',
              complemento: c.complemento ?? '',
              categoria: c.categoriaEndereco || 'Comercial',
              principal: c.enderecoPrincipal ?? true
            }
          ];
        } else {
          this.enderecos = [];
        }

        this.enderecoForm = this.blankEndereco();

        this.garantirValorNaLista(this.categoriasCliente, this.form.categoria);
        for (const e of this.enderecos) {
          this.garantirValorNaLista(this.categoriasEndereco, e.categoria);
        }
        this.garantirValorNaLista(this.condicoesPagamento, this.form.condicaoPagamentoPadrao);
        for (const fp of this.formasSelecionadas) {
          this.garantirValorNaLista(this.formasPagamento, fp);
        }
        this.loading = false;
      },
      error: e => {
        this.error = mensagemErro(e, 'Erro ao carregar os dados do cliente.');
        this.loading = false;
      }
    });
  }

  // ---------- Gestão de Múltiplos Endereços ----------
  possuiRascunhoEnderecoIncompleto(): boolean {
    const f = this.enderecoForm;
    const digitouAlgo = !!(
      f.cep?.trim() ||
      f.logradouro?.trim() ||
      f.numero?.trim() ||
      f.bairro?.trim() ||
      f.cidade?.trim() ||
      f.uf?.trim() ||
      f.complemento?.trim()
    );
    if (!digitouAlgo) return false;
    return !(f.logradouro?.trim() && f.cidade?.trim() && f.uf?.trim());
  }

  salvarEnderecoNaLista() {
    this.erroEndereco = '';
    const log = (this.enderecoForm.logradouro || '').trim();
    const cid = (this.enderecoForm.cidade || '').trim();
    const uf = (this.enderecoForm.uf || '').trim();

    if (!log || !cid || !uf) {
      this.erroEndereco = 'Informe Rua / Logradouro, Cidade e Estado (UF) para adicionar o endereço.';
      this.errosPorAba.endereco = true;
      return;
    }

    this.errosPorAba.endereco = false;
    const item: EnderecoCliente = {
      ...this.enderecoForm,
      logradouro: log,
      cidade: cid,
      uf: uf,
      pais: (this.enderecoForm.pais || 'Brasil').trim(),
      categoria: this.enderecoForm.categoria || 'Comercial',
      principal: !!this.enderecoForm.principal
    };

    if (item.principal) {
      this.enderecos.forEach(e => (e.principal = false));
    } else if (this.enderecos.length === 0) {
      item.principal = true;
    }

    if (this.editandoEnderecoIndex !== null) {
      this.enderecos[this.editandoEnderecoIndex] = item;
      this.editandoEnderecoIndex = null;
    } else {
      this.enderecos.push(item);
    }

    this.enderecoForm = this.blankEndereco();
  }

  editarEnderecoDaLista(idx: number) {
    this.erroEndereco = '';
    this.editandoEnderecoIndex = idx;
    this.enderecoForm = { ...this.enderecos[idx] };
  }

  cancelarEdicaoEndereco() {
    this.erroEndereco = '';
    this.errosPorAba.endereco = false;
    this.editandoEnderecoIndex = null;
    this.enderecoForm = this.blankEndereco();
  }

  excluirEnderecoDaLista(idx: number) {
    const eraPrincipal = this.enderecos[idx]?.principal;
    this.enderecos.splice(idx, 1);
    if (this.editandoEnderecoIndex === idx) {
      this.cancelarEdicaoEndereco();
    } else if (this.editandoEnderecoIndex !== null && this.editandoEnderecoIndex > idx) {
      this.editandoEnderecoIndex--;
    }
    if (eraPrincipal && this.enderecos.length > 0) {
      this.enderecos[0].principal = true;
    }
  }

  formatarResumoEndereco(e: EnderecoCliente): string {
    const log = [e.logradouro, e.numero].filter(Boolean).join(', ');
    const cidUf = [e.cidade, e.uf].filter(Boolean).join('/');
    return [log, cidUf].filter(Boolean).join(' — ');
  }

  private rotaPorTipo(tipo: TipoListaOpcoes): string {
    switch (tipo) {
      case 'categoriaCliente':
        return 'clientes';
      case 'categoriaEndereco':
        return 'enderecos';
      case 'condicaoPagamento':
        return 'condicoes-pagamento';
      case 'formaPagamento':
        return 'formas-pagamento';
    }
  }

  private garantirValorNaLista(lista: string[], valor: string | undefined) {
    if (valor && valor.toLowerCase() !== 'pix e boleto' && !lista.includes(valor)) {
      lista.push(valor);
    }
  }

  carregarListasOpcoes() {
    this.api.getOpcoesCategoria('clientes').subscribe({
      next: d => {
        this.categoriasClienteObjs = d;
        this.categoriasCliente = d.map(x => x.nome);
      },
      error: () => {
        this.categoriasCliente = ['Varejo', 'Atacado', 'Corporativo', 'Enterprise', 'Distribuidor', 'Governo'];
      }
    });

    this.api.getOpcoesCategoria('enderecos').subscribe({
      next: d => {
        this.categoriasEnderecoObjs = d;
        this.categoriasEndereco = d.map(x => x.nome);
      },
      error: () => {
        this.categoriasEndereco = ['Comercial', 'Entrega', 'Cobranca', 'Residencial', 'Filial / Deposito'];
      }
    });

    this.api.getOpcoesCategoria('condicoes-pagamento').subscribe({
      next: d => {
        this.condicoesPagamentoObjs = d;
        this.condicoesPagamento = d.map(x => x.nome);
      },
      error: () => {
        this.condicoesPagamento = ['A Vista', '7 Dias', '14 Dias', '28 Dias', '30 Dias', '30 / 60 Dias', '30 / 60 / 90 Dias'];
      }
    });

    this.api.getOpcoesCategoria('formas-pagamento').subscribe({
      next: d => {
        this.formasPagamentoObjs = (d || []).filter(x => x.nome.toLowerCase() !== 'pix e boleto');
        this.formasPagamento = this.formasPagamentoObjs.map(x => x.nome);
      },
      error: () => {
        this.formasPagamento = ['PIX', 'Boleto Bancario', 'Transferencia / TED', 'Cartao de Credito', 'Cartao de Debito', 'Dinheiro'];
      }
    });
  }

  // ---------- Modal da Engrenagem ----------
  abrirModalOpcoes(tipo: TipoListaOpcoes) {
    this.modalTipo = tipo;
    this.novoItemTexto = '';
    this.editandoIndex = null;
    this.editandoTexto = '';

    if (tipo === 'categoriaCliente') {
      this.modalTitulo = 'Categorias de Cliente';
      this.modalObjs = [...this.categoriasClienteObjs];
    } else if (tipo === 'categoriaEndereco') {
      this.modalTitulo = 'Categorias de Endereço';
      this.modalObjs = [...this.categoriasEnderecoObjs];
    } else if (tipo === 'condicaoPagamento') {
      this.modalTitulo = 'Condições de Pagamento';
      this.modalObjs = [...this.condicoesPagamentoObjs];
    } else {
      this.modalTitulo = 'Formas de Pagamento Aceitas';
      this.modalObjs = [...this.formasPagamentoObjs];
    }
    this.modalItens = this.modalObjs.map(x => x.nome);
    this.modalAberto = true;
  }

  fecharModalOpcoes() {
    this.modalAberto = false;
    this.editandoIndex = null;
  }

  adicionarOpcaoModal() {
    const val = (this.novoItemTexto || '').trim();
    if (!val) return;
    if (this.modalItens.some(x => x.toLowerCase() === val.toLowerCase())) {
      this.novoItemTexto = '';
      return;
    }

    const rota = this.rotaPorTipo(this.modalTipo);
    this.api.addOpcaoCategoria(rota, val).subscribe({
      next: criado => {
        this.modalObjs.push(criado);
        this.modalItens = this.modalObjs.map(x => x.nome);
        this.sincronizarModalComLista(criado.nome);
        this.novoItemTexto = '';
      }
    });
  }

  iniciarEdicaoOpcao(idx: number) {
    this.editandoIndex = idx;
    this.editandoTexto = this.modalItens[idx];
  }

  salvarEdicaoOpcao(idx: number) {
    const novoVal = (this.editandoTexto || '').trim();
    if (!novoVal) return;
    const antigoVal = this.modalItens[idx];
    const obj = this.modalObjs[idx];
    const rota = this.rotaPorTipo(this.modalTipo);

    if (obj?.id) {
      this.api.updateOpcaoCategoria(rota, obj.id, novoVal).subscribe({
        next: atualizado => {
          this.modalObjs[idx] = atualizado;
          this.modalItens[idx] = atualizado.nome;
          this.editandoIndex = null;
          this.atualizarValorSelecionadoSeEditado(antigoVal, atualizado.nome);
          this.sincronizarModalComLista();
        }
      });
    }
  }

  cancelarEdicaoOpcao() {
    this.editandoIndex = null;
    this.editandoTexto = '';
  }

  removerOpcaoModal(idx: number) {
    const removido = this.modalItens[idx];
    const obj = this.modalObjs[idx];
    const rota = this.rotaPorTipo(this.modalTipo);

    if (obj?.id) {
      this.api.deleteOpcaoCategoria(rota, obj.id).subscribe({
        next: () => {
          this.modalObjs.splice(idx, 1);
          this.modalItens.splice(idx, 1);
          this.atualizarValorSelecionadoSeEditado(removido, '');
          this.sincronizarModalComLista();
        }
      });
    }
  }

  private atualizarValorSelecionadoSeEditado(antigo: string, novo: string) {
    if (this.modalTipo === 'categoriaCliente' && this.form.categoria === antigo) {
      this.form.categoria = novo;
    } else if (this.modalTipo === 'categoriaEndereco') {
      if (this.enderecoForm.categoria === antigo) this.enderecoForm.categoria = novo;
      this.enderecos.forEach(e => {
        if (e.categoria === antigo) e.categoria = novo;
      });
    } else if (this.modalTipo === 'condicaoPagamento' && this.form.condicaoPagamentoPadrao === antigo) {
      this.form.condicaoPagamentoPadrao = novo;
    } else if (this.modalTipo === 'formaPagamento') {
      this.formasSelecionadas = this.formasSelecionadas
        .map(x => (x === antigo ? novo : x))
        .filter(Boolean);
      this.form.formasPagamentoAceitas = this.formasSelecionadas.join(', ');
    }
  }

  private sincronizarModalComLista(selecionarNovo?: string) {
    if (this.modalTipo === 'categoriaCliente') {
      this.categoriasClienteObjs = [...this.modalObjs];
      this.categoriasCliente = [...this.modalItens];
      if (selecionarNovo) this.form.categoria = selecionarNovo;
    } else if (this.modalTipo === 'categoriaEndereco') {
      this.categoriasEnderecoObjs = [...this.modalObjs];
      this.categoriasEndereco = [...this.modalItens];
      if (selecionarNovo) this.enderecoForm.categoria = selecionarNovo;
    } else if (this.modalTipo === 'condicaoPagamento') {
      this.condicoesPagamentoObjs = [...this.modalObjs];
      this.condicoesPagamento = [...this.modalItens];
      if (selecionarNovo) this.form.condicaoPagamentoPadrao = selecionarNovo;
    } else {
      this.formasPagamentoObjs = [...this.modalObjs];
      this.formasPagamento = [...this.modalItens];
      if (selecionarNovo && !this.formaEstaSelecionada(selecionarNovo)) {
        this.formasSelecionadas.push(selecionarNovo);
        this.form.formasPagamentoAceitas = this.formasSelecionadas.join(', ');
      }
    }
  }

  buscarCep() {
    const cepLimpo = (this.enderecoForm.cep || '').replace(/\D/g, '');
    if (cepLimpo.length !== 8) return;
    fetch(`https://viacep.com.br/ws/${cepLimpo}/json/`)
      .then(r => r.json())
      .then(d => {
        if (!d.erro) {
          this.enderecoForm.logradouro = d.logradouro || this.enderecoForm.logradouro;
          this.enderecoForm.bairro = d.bairro || this.enderecoForm.bairro;
          this.enderecoForm.cidade = d.localidade || this.enderecoForm.cidade;
          this.enderecoForm.uf = d.uf || this.enderecoForm.uf;
          this.enderecoForm.codigoIbge = d.ibge || this.enderecoForm.codigoIbge;
        }
      })
      .catch(() => {});
  }

  voltar() {
    this.router.navigate(['/clientes']);
  }

  salvar() {
    this.error = '';
    this.sucesso = '';
    this.erroEndereco = '';
    this.errosPorAba = { geral: false, endereco: false, fiscal: false, pagamentos: false };

    const detalhesErro: string[] = [];
    let primeiraAbaComErro: AbaCliente | null = null;
    const marcarErro = (aba: AbaCliente, msg: string) => {
      this.errosPorAba[aba] = true;
      if (!primeiraAbaComErro) primeiraAbaComErro = aba;
      detalhesErro.push(msg);
    };

    // Validação Aba Geral
    if (!this.form.nome?.trim()) {
      marcarErro('geral', 'Geral: informe o Nome / Razão Social.');
    }
    if (!this.form.cpfCnpj?.trim()) {
      marcarErro('geral', 'Geral: informe o CPF / CNPJ.');
    }
    const email = (this.form.emailPrincipal || '').trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      marcarErro('geral', 'Geral: o E-mail informado é inválido.');
    }

    // Validação Aba Endereços
    if (this.enderecoForm.logradouro?.trim() && this.enderecoForm.cidade?.trim() && this.enderecoForm.uf?.trim()) {
      this.salvarEnderecoNaLista();
    } else if (this.possuiRascunhoEnderecoIncompleto()) {
      this.erroEndereco = 'Complete Rua / Logradouro, Cidade e UF ou limpe os campos do endereço em edição antes de salvar.';
      marcarErro('endereco', 'Endereços: há um endereço preenchido parcialmente.');
    }

    // Validação Aba Fiscal
    if (!this.form.isentoIE && this.form.inscricaoEstadual?.trim() && this.form.inscricaoEstadual.trim().length < 4) {
      marcarErro('fiscal', 'Fiscal: a Inscrição Estadual informada é muito curta (ou marque Isento de IE).');
    }

    // Validação Aba Pagamentos
    if (Number(this.form.limiteCredito) < 0) {
      marcarErro('pagamentos', 'Pagamentos: o Limite de Crédito não pode ser negativo.');
    }
    if (Number(this.form.prazoMaximoDias ?? 0) < 0) {
      marcarErro('pagamentos', 'Pagamentos: o Prazo Máximo não pode ser negativo.');
    }

    if (primeiraAbaComErro) {
      this.abaAtiva = primeiraAbaComErro;
      this.error = detalhesErro.join(' | ');
      return;
    }

    this.form.formasPagamentoAceitas = this.formasSelecionadas.join(', ');
    this.form.enderecos = [...this.enderecos];

    this.salvando = true;
    const aoSucesso = () => {
      this.salvando = false;
      this.router.navigate(['/clientes']);
    };
    const aoErro = (err: unknown) => {
      this.salvando = false;
      this.error = mensagemErro(err, 'Erro ao salvar o cliente.');
    };

    if (this.clienteId) {
      this.api.updateCliente(this.clienteId, this.form).subscribe({ next: aoSucesso, error: aoErro });
    } else {
      this.api.createCliente(this.form).subscribe({ next: aoSucesso, error: aoErro });
    }
  }
}
