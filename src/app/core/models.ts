export interface OpcaoCategoria {
  id: string;
  nome: string;
}

export interface EnderecoCliente {
  id?: string;
  cep?: string;
  pais?: string;
  uf?: string;
  cidade?: string;
  codigoIbge?: string;
  logradouro?: string;
  numero?: string;
  bairro?: string;
  complemento?: string;
  categoria?: string;
  principal?: boolean;
}

export interface Cliente {
  id: string;
  nome: string;
  cpfCnpj: string;
  inscricaoEstadual?: string;
  emailPrincipal?: string;
  telefonePrincipal?: string;
  celular?: string;
  isentoIE: boolean;
  status: number;
  /** 0 = Ativo, 1 = Desativado */
  desativado?: number;
  codigoCliente: string;
  limiteCredito: number;
  scoreCredito: number;
  categoria?: string;
  observacoes?: string;

  // Lista de Endereços (1:N)
  enderecos?: EnderecoCliente[];

  // Endereço
  cep?: string;
  pais?: string;
  uf?: string;
  cidade?: string;
  codigoIbge?: string;
  logradouro?: string;
  numero?: string;
  bairro?: string;
  complemento?: string;
  categoriaEndereco?: string;
  enderecoPrincipal?: boolean;

  // Fiscal
  inscricaoEstadualProdutorRural?: string;
  informacoesZonaFranca?: string;
  regimeFiscal?: string;

  // Pagamentos
  condicaoPagamentoPadrao?: string;
  prazoMaximoDias?: number;
  formasPagamentoAceitas?: string;
  observacoesPagamento?: string;

  dataUltimaCompra?: string | null;
  totalPedidos?: number;
  dataCadastro: string;
}

export interface ClienteCreate {
  nome: string;
  cpfCnpj: string;
  inscricaoEstadual?: string;
  emailPrincipal?: string;
  telefonePrincipal?: string;
  celular?: string;
  isentoIE: boolean;
  status?: number;
  /** 0 = Ativo, 1 = Desativado */
  desativado?: number;
  codigoCliente: string;
  limiteCredito: number;
  categoria?: string;
  observacoes?: string;

  // Lista de Endereços (1:N)
  enderecos?: EnderecoCliente[];

  // Endereço
  cep?: string;
  pais?: string;
  uf?: string;
  cidade?: string;
  codigoIbge?: string;
  logradouro?: string;
  numero?: string;
  bairro?: string;
  complemento?: string;
  categoriaEndereco?: string;
  enderecoPrincipal?: boolean;

  // Fiscal
  inscricaoEstadualProdutorRural?: string;
  informacoesZonaFranca?: string;
  regimeFiscal?: string;

  // Pagamentos
  condicaoPagamentoPadrao?: string;
  prazoMaximoDias?: number;
  formasPagamentoAceitas?: string;
  observacoesPagamento?: string;
}

export interface Fornecedor {
  id: string;
  nome: string;
  cpfCnpj: string;
  inscricaoEstadual?: string;
  emailPrincipal?: string;
  telefonePrincipal?: string;
  celular?: string;
  isentoIE: boolean;
  status: number;
  /** 0 = Ativo, 1 = Desativado */
  desativado?: number;
  codigoFornecedor: string;
  prazoEntregaPadrao?: string;
  categoria?: string;
  observacoes?: string;

  // Lista de Endereços (1:N)
  enderecos?: EnderecoCliente[];

  // Endereço principal resumido
  cep?: string;
  pais?: string;
  uf?: string;
  cidade?: string;
  codigoIbge?: string;
  logradouro?: string;
  numero?: string;
  bairro?: string;
  complemento?: string;
  categoriaEndereco?: string;
  enderecoPrincipal?: boolean;

  // 03 — Fiscal
  inscricaoMunicipal?: string;
  regimeTributario?: string;
  indicadorIE?: string;
  configuracoesRetencao?: string;

  // 04 — Pagamentos
  condicoesAcordadas?: string;
  formasPagamentoFornecedor?: string;
  contasBancariasTexto?: string;
  chavePixFornecedor?: string;

  // 05 — Compras
  pedidoMinimo?: number;
  frete?: string;
  contatosComerciais?: string;

  dataCadastro: string;
}

export interface FornecedorCreate {
  nome: string;
  cpfCnpj: string;
  inscricaoEstadual?: string;
  emailPrincipal?: string;
  telefonePrincipal?: string;
  celular?: string;
  isentoIE: boolean;
  status?: number;
  /** 0 = Ativo, 1 = Desativado */
  desativado?: number;
  codigoFornecedor: string;
  prazoEntregaPadrao?: string;
  categoria?: string;
  observacoes?: string;

  // Lista de Endereços (1:N)
  enderecos?: EnderecoCliente[];

  // Endereço principal resumido
  cep?: string;
  pais?: string;
  uf?: string;
  cidade?: string;
  codigoIbge?: string;
  logradouro?: string;
  numero?: string;
  bairro?: string;
  complemento?: string;
  categoriaEndereco?: string;
  enderecoPrincipal?: boolean;

  // 03 — Fiscal
  inscricaoMunicipal?: string;
  regimeTributario?: string;
  indicadorIE?: string;
  configuracoesRetencao?: string;

  // 04 — Pagamentos
  condicoesAcordadas?: string;
  formasPagamentoFornecedor?: string;
  contasBancariasTexto?: string;
  chavePixFornecedor?: string;

  // 05 — Compras
  pedidoMinimo?: number;
  frete?: string;
  contatosComerciais?: string;
}

export interface Produto {
  id: string;
  codigo: string;
  codigoBarras?: string;
  descricao: string;
  descricaoComplementar?: string;
  tipo: number;
  tipoProdutoId?: string;
  tipoProdutoNome?: string;
  ncm?: string;
  cest?: string;
  cfop?: string;
  origemMercadoria: number;
  unidadeTributavelId?: string;
  unidadeTributavelSigla?: string;
  precoVendaPadrao: number;
  precoCustoMedio: number;
  margem: number;
  precoMinimo: number;
  loteMinimo: number;
  moq: number;
  unidadeVendaId?: string;
  unidadeVendaNome?: string;
  origemAbastecimentoId?: string;
  origemAbastecimentoNome?: string;
  percentualPerda: number;
  leadTimeDias: number;
  ativo: boolean;
  unidadeMedidaId: string;
  unidadeMedidaSigla?: string;
  familiaProdutoId: string;
  familiaProdutoNome?: string;
  ehKit: boolean;
  custoMateriais: number;
  custoProcessos: number;
  custoCalculado: number;
  qtdComponentes: number;
  qtdProcessos: number;
  margemPercentual?: number | null;
}

export interface ProdutoCreate {
  codigo: string;
  codigoBarras?: string;
  descricao: string;
  descricaoComplementar?: string;
  tipo: number;
  tipoProdutoId?: string | null;
  ncm?: string;
  cest?: string;
  cfop?: string;
  origemMercadoria: number;
  unidadeTributavelId?: string | null;
  precoVendaPadrao: number;
  precoCustoMedio: number;
  margem: number;
  precoMinimo: number;
  loteMinimo: number;
  moq: number;
  unidadeVendaId?: string | null;
  origemAbastecimentoId?: string | null;
  percentualPerda: number;
  leadTimeDias: number;
  ativo: boolean;
  unidadeMedidaId: string | null;
  familiaProdutoId: string | null;
}

export interface UnidadeMedida {
  id: string;
  sigla: string;
  descricao: string;
  fatorPadrao: number;
}

export interface FamiliaProduto {
  id: string;
  nome: string;
}

export interface Armazem {
  id: string;
  nome: string;
  endereco?: string;
  responsavel?: string;
  ativo: boolean;
  materiaisEmEmergencia: number;
  totalItens: number;
}

export interface ArmazemCreate {
  nome: string;
  endereco?: string;
  responsavel?: string;
  ativo: boolean;
}

export interface EstoqueProduto {
  id: string;
  produtoId: string;
  produtoCodigo?: string;
  produtoDescricao?: string;
  armazemId: string;
  armazemNome?: string;
  quantidadeAtual: number;
  quantidadeMinima: number;
  quantidadeMaxima: number;
  quantidadeEmergencia: number;
  emEmergencia: boolean;
  negativo: boolean;
}

/** Quantidade de emergência por material/armazém. */
export interface DefinirEmergencia {
  produtoId: string;
  armazemId: string;
  quantidadeEmergencia: number;
}

/** Item da tabela de materiais em estado de emergência. */
export interface EstoqueEmergencia {
  estoqueProdutoId: string;
  produtoId: string;
  produtoCodigo?: string;
  produtoDescricao?: string;
  armazemNome?: string;
  quantidadeAtual: number;
  quantidadeEmergencia: number;
  faltaParaSair: number;
  percentualEmergencia: number;
}

/** Resultado paginado genérico devolvido pelo backend. */
export interface PaginaResult<T> {
  itens: T[];
  pagina: number;
  tamanhoPagina: number;
  totalItens: number;
  totalPaginas: number;
  temAnterior: boolean;
  temProxima: boolean;
}

/** Estrutura BOM cadastrada (cabeçalho + itens filhos). */
export interface Bom {
  id: string;
  produtoPaiId: string;
  produtoPaiCodigo: string;
  produtoPaiDescricao: string;
  unidadeMedidaBomId: string;
  unidadeMedidaBomNome: string;
  ativo: boolean;
  qtdFilhos: number;
  precoTotalBom: number;
  dataCadastro: string;
  itens: BomItem[];
}

export interface BomItem {
  id?: string;
  produtoFilhoId: string;
  produtoFilhoCodigo: string;
  produtoFilhoDescricao: string;
  produtoFilhoUnidade?: string;
  quantidade: number;
  precoUnitario: number;
  precoTotal: number;
  percentualPerda: number;
  quantidadePerda: number;
}

export interface BomItemInput {
  produtoFilhoId: string;
  quantidade: number;
}

export interface BomCreate {
  produtoPaiId: string | null;
  unidadeMedidaBomId: string | null;
  ativo: boolean;
  itens: BomItemInput[];
}

/** Recurso produtivo (sub-menu de Roteiro) com capacidade e turno. */
export interface Recurso {
  id: string;
  codigo: string;
  nome: string;
  valorHora: number;
  tipoRecursoId: string;
  tipoRecursoNome: string;
  quantidadeDisponivel: number;
  horasPorDia: number;
  eficienciaPercentual: number;
  trabalhaSabado: boolean;
  trabalhaDomingo: boolean;
  capacidadeHorasDia: number;
  ativo: boolean;
  dataCadastro: string;
}

export interface RecursoCreate {
  codigo: string;
  nome: string;
  valorHora: number;
  tipoRecursoId: string | null;
  quantidadeDisponivel: number;
  horasPorDia: number;
  eficienciaPercentual: number;
  trabalhaSabado: boolean;
  trabalhaDomingo: boolean;
  ativo: boolean;
}

/** Roteiro de produção. */
export interface Roteiro {
  id: string;
  produtoId: string;
  produtoCodigo: string;
  produtoDescricao: string;
  unidadeMedidaRoteiroId: string;
  unidadeMedidaRoteiroNome: string;
  ativo: boolean;
  qtdRecursos: number;
  totalHorasSetup?: number;
  totalHoras: number;
  totalMaoDeObra: number;
  custoTotal: number;
  dataCadastro: string;
  itens: RoteiroItem[];
}

export interface RoteiroItem {
  id?: string;
  ordem: number;
  recursoId: string;
  recursoCodigo: string;
  recursoNome: string;
  tipoRecursoNome?: string;
  valorHora: number;
  horasSetup?: number;
  horas: number;
  /** 1 = Por Unidade, 2 = Fixo por Lote */
  tipoTempoOperacao?: number;
  quantidadeMaoDeObra: number;
  custoTotal: number;
}

export interface RoteiroItemInput {
  recursoId: string;
  horasSetup: number;
  horas: number;
  tipoTempoOperacao: number;
  quantidadeMaoDeObra: number;
}

export interface RoteiroCreate {
  produtoId: string | null;
  unidadeMedidaRoteiroId: string | null;
  ativo: boolean;
  itens: RoteiroItemInput[];
}

export interface MovimentacaoCreate {
  produtoId: string;
  armazemId: string;
  tipo: number;
  quantidade: number;
  observacao?: string;
}

export interface ItemPedido {
  produtoId: string;
  unidadeMedidaId: string;
  quantidade: number;
  precoUnitario: number;
  desconto: number;
  dataEntregaPrevista?: string | null;
}

export interface ItemPedidoResponse {
  id: string;
  produtoId: string;
  produtoCodigo?: string;
  produtoDescricao?: string;
  quantidade: number;
  precoUnitario: number;
  desconto: number;
  total: number;
  dataEntregaPrevista?: string | null;
}

export interface ItemPedidoVendaInput {
  produtoId: string;
  unidadeMedidaId: string;
  codigoProdutoNoCliente?: string;
  quantidade: number;
  precoUnitario: number;
  possuiDesconto: boolean;
  descontoPercentual: number;
  dataSolicitada: string | null;
  primeiraDataConfirmada?: string | null;
  dataRenegociada?: string | null;
}

export interface ItemPedidoVendaResponse {
  id: string;
  ordem: number;
  produtoId: string;
  produtoCodigo: string;
  produtoDescricao: string;
  unidadeMedidaId: string;
  unidadeMedidaSigla: string;
  codigoProdutoNoCliente?: string;
  quantidade: number;
  precoUnitario: number;
  possuiDesconto: boolean;
  descontoPercentual: number;
  desconto: number;
  total: number;
  dataSolicitada?: string | null;
  primeiraDataConfirmada?: string | null;
  dataRenegociada?: string | null;
  loteMinimo: number;
  moq: number;
  leadTimeDias: number;
}

export interface PedidoVendaHistorico {
  id: string;
  dataAlteracao: string;
  usuarioNome?: string;
  acao: string;
  detalhes: string;
}

export interface PedidoVenda {
  id: string;
  numero: string;
  dataEmissao: string;
  status: number;
  totalBruto: number;
  totalLiquido: number;

  empresaId?: string | null;
  empresaNome?: string;
  filialId?: string | null;
  filialNome?: string;
  pedidoCliente?: string;

  clienteId: string;
  clienteCodigo?: string;
  clienteNome?: string;

  prazoPagamento?: string;
  formaPagamento?: string;

  vendedorId?: string | null;
  vendedorNome?: string;
  tipoOperacaoId?: string | null;
  tipoOperacaoNome?: string;
  modalidadeFreteId?: string | null;
  modalidadeFreteNome?: string;

  enderecoEntregaId?: string | null;
  enderecoEntregaTexto?: string;
  observacoes?: string;
  prioridade?: number;

  itens: ItemPedidoVendaResponse[];
  historicos?: PedidoVendaHistorico[];
}

export interface PedidoVendaCreate {
  filialId?: string | null;
  pedidoCliente?: string;
  clienteId: string;
  prazoPagamento?: string;
  formaPagamento: string;
  vendedorId?: string | null;
  tipoOperacaoId: string | null;
  modalidadeFreteId?: string | null;
  enderecoEntregaId?: string | null;
  enderecoEntregaTexto?: string;
  observacoes?: string;
  prioridade?: number;
  itens: ItemPedidoVendaInput[];
}

export interface PedidoCompra {
  id: string;
  numero: string;
  dataEmissao: string;
  dataEntregaPrevista?: string | null;
  status: number;
  totalBruto: number;
  totalLiquido: number;
  fornecedorId: string;
  fornecedorNome?: string;
  itens: ItemPedidoResponse[];
}

export interface PedidoCompraCreate {
  fornecedorId: string;
  dataEntregaPrevista?: string | null;
  itens: ItemPedido[];
}

// ---------- Ordens de Produção e APS ----------
export interface ParadaCalendario {
  id: string;
  descricao: string;
  dataInicio: string;
  dataFim: string;
  recursoId?: string | null;
  recursoCodigo?: string;
  recursoNome?: string;
}

export interface ParadaCalendarioCreate {
  descricao: string;
  dataInicio: string;
  dataFim: string;
  recursoId?: string | null;
}

export interface OrdemProducaoOperacao {
  id: string;
  sequencia: number;
  recursoId: string;
  recursoCodigo: string;
  recursoNome: string;
  tipoRecursoNome?: string;
  horasSetup: number;
  horasOperacaoUnitaria: number;
  tipoTempoOperacao: number;
  horasPlanejadas: number;
  horasApontadas: number;
  horasRestantes: number;
  quantidadeMaoDeObra: number;
  status: number;
  dataInicioAgendada?: string | null;
  dataFimAgendada?: string | null;
}

export interface OrdemProducao {
  id: string;
  numero: string;
  produtoId: string;
  produtoCodigo: string;
  produtoDescricao: string;
  unidadeMedidaSigla?: string;
  quantidade: number;
  status: number;
  prioridade: number;
  pedidoVendaId?: string | null;
  pedidoVendaNumero?: string;
  clienteNome?: string;
  itemPedidoVendaId?: string | null;
  dataNecessidade?: string | null;
  dataInicioPrevista?: string | null;
  dataFimPrevista?: string | null;
  dataInicioReal?: string | null;
  dataConclusaoReal?: string | null;
  totalHorasPlanejadas: number;
  totalHorasApontadas: number;
  observacoes?: string;
  dataCadastro: string;
  operacoes: OrdemProducaoOperacao[];
}

export interface OrdemProducaoCreate {
  produtoId: string;
  quantidade: number;
  prioridade: number;
  pedidoVendaId?: string | null;
  itemPedidoVendaId?: string | null;
  dataNecessidade?: string | null;
  observacoes?: string;
  liberarImediatamente: boolean;
}

export interface ApontarOperacaoOp {
  horasApontadas: number;
  status: number;
}

export interface EstoqueProjetadoItem {
  produtoId: string;
  produtoCodigo: string;
  produtoDescricao: string;
  unidadeSigla: string;
  saldoFisico: number;
  quantidadeReservada: number;
  quantidadeEntradaPrevista: number;
  proximaDataChegadaCompra?: string | null;
  saldoDisponivelLivre: number;
  saldoProjetadoFinal: number;
}

export interface ApsResumo {
  totalEntregasAnalisadas: number;
  entregasNoPrazo: number;
  entregasComAtraso: number;
  ordensJaEmAndamento: number;
  novasOrdensSugeridas: number;
  materiaisComFaltaCompra: number;
  recursoGargaloNome?: string | null;
  maiorOcupacaoPercentual: number;
}

export interface ApsEtapaProgramada {
  sequencia: number;
  recursoId: string;
  recursoCodigo: string;
  recursoNome: string;
  horasSetup: number;
  horasExecucao: number;
  horasTotais: number;
  dataInicio: string;
  dataFim: string;
}

export interface ApsItemProgramado {
  origemTipo: string;
  ordemProducaoId?: string | null;
  ordemProducaoNumero?: string;
  ordemProducaoStatus?: number;
  pedidoVendaId?: string | null;
  pedidoVendaNumero?: string;
  itemPedidoVendaId?: string | null;
  clienteNome?: string;
  prioridade: number;
  produtoId: string;
  produtoCodigo: string;
  produtoDescricao: string;
  unidadeSigla: string;
  quantidadeSolicitada: number;
  quantidadeAtendidaEstoque: number;
  quantidadeProduzir: number;
  possuiRoteiro: boolean;
  possuiBom: boolean;
  dataDisponibilidadeMaterial?: string | null;
  restricaoMaterial?: string | null;
  dataSolicitada?: string | null;
  dataInicioPrevista?: string | null;
  dataConclusaoPrevista?: string | null;
  diasAtraso: number;
  noPrazo: boolean;
  totalHorasProducao: number;
  etapas: ApsEtapaProgramada[];
}

export interface ApsCargaRecurso {
  recursoId: string;
  recursoCodigo: string;
  recursoNome: string;
  tipoRecursoNome: string;
  quantidadeDisponivel: number;
  horasPorDia: number;
  capacidadeDiariaEfetiva: number;
  diasUteisHorizonte: number;
  capacidadeHorizonteHoras: number;
  horasEmChaoDeFabrica: number;
  horasNovasPlanejadas: number;
  horasTotaisAlocadas: number;
  percentualOcupacao: number;
  ehGargalo: boolean;
}

export interface ApsMaterialNecessario {
  produtoId: string;
  produtoCodigo: string;
  produtoDescricao: string;
  unidadeSigla: string;
  quantidadeBrutaNecessaria: number;
  saldoFisico: number;
  quantidadeEntradaCompras: number;
  proximaChegadaCompra?: string | null;
  faltaLiquidaComprar: number;
  leadTimeDias: number;
  dataPrevisaoSeComprarHoje?: string | null;
}

export interface ApsAlocacaoDiaria {
  recursoId: string;
  recursoCodigo: string;
  recursoNome: string;
  data: string;
  referencia: string;
  produtoCodigo: string;
  produtoDescricao: string;
  sequenciaEtapa: number;
  horasAlocadas: number;
}

export interface ApsPlano {
  regraPrioridade: string;
  dataGeracao: string;
  horizonteDias: number;
  resumo: ApsResumo;
  itensProgramados: ApsItemProgramado[];
  cargaRecursos: ApsCargaRecurso[];
  materiaisNecessarios: ApsMaterialNecessario[];
  filaPorRecurso: ApsAlocacaoDiaria[];
}

export interface ApsAplicarPlano {
  regraPrioridade: string;
  gerarOrdensProducao: boolean;
  atualizarDatasPedidosVenda: boolean;
}

export interface ApsAplicarResultado {
  ordensProducaoCriadas: number;
  ordensProducaoAtualizadas: number;
  itensPedidoDataConfirmada: number;
  itensPedidoDataRenegociada: number;
  mensagem: string;
}

// ---------- Segurança ----------
export interface Sessao {
  token: string;
  usuarioId: string;
  nome: string;
  login: string;
  isAdmin: boolean;
  empresaId?: string | null;
  empresaNome?: string;
  menus: string[];
}

export interface Usuario {
  id: string;
  nome: string;
  login: string;
  ativo: boolean;
  isAdmin: boolean;
  empresaId?: string | null;
  empresaNome?: string;
  ultimoAcesso?: string;
  menus: string[];
  dataCadastro: string;
}

export interface UsuarioCreate {
  nome: string;
  login: string;
  senha: string;
  ativo: boolean;
  isAdmin: boolean;
  empresaId?: string | null;
  menus: string[];
}

export interface UsuarioUpdate {
  nome: string;
  login: string;
  senha?: string | null;
  ativo: boolean;
  isAdmin: boolean;
  empresaId?: string | null;
  menus: string[];
}

export interface Auditoria {
  id: string;
  usuarioNome?: string;
  usuarioLogin?: string;
  acao: string;
  menu?: string;
  entidade?: string;
  entidadeId?: string;
  detalhes?: string;
  ip?: string;
  data: string;
}

export interface ComponenteFalta {
  componenteId: string;
  descricao?: string;
  quantidadeNecessaria: number;
  quantidadeDisponivel: number;
  suficiente: boolean;
}

export interface VerificacaoEstoque {
  produtoId: string;
  produtoDescricao?: string;
  quantidadeSolicitada: number;
  quantidadeDisponivel: number;
  suficiente: boolean;
  ehKit: boolean;
  componentes: ComponenteFalta[];
}

// ---------- Produção: Processos e Composição de Kit ----------
export interface Processo {
  id: string;
  nome: string;
  descricao?: string;
  valorHora: number;
  ativo: boolean;
}

export interface ProcessoCreate {
  nome: string;
  descricao?: string;
  valorHora: number;
  ativo: boolean;
}

export interface ProdutoComposicao {
  id: string;
  produtoId: string;
  componenteId: string;
  componenteDescricao?: string;
  componenteCodigo?: string;
  componenteUnidade?: string;
  quantidade: number;
  custoUnitario: number;
  custoTotal: number;
  estoqueDisponivel: number;
  kitsPossiveis?: number | null;
}

export interface ProdutoProcesso {
  id: string;
  produtoId: string;
  processoId: string;
  processoNome?: string;
  valorHora: number;
  horas: number;
  custoTotal: number;
}

export interface ComposicaoKit {
  produtoId: string;
  produtoDescricao?: string;
  precoVenda: number;
  componentes: ProdutoComposicao[];
  processos: ProdutoProcesso[];
  custoMateriais: number;
  custoProcessos: number;
  custoTotal: number;
  margemPercentual?: number | null;
  kitsPossiveis?: number | null;
}

export interface MovimentacaoEstoque {
  id: string;
  tipo: number;
  quantidade: number;
  dataMovimentacao: string;
  observacao?: string;
  produtoDescricao?: string;
  armazemNome?: string;
}

// ---------- Financeiro ----------
export interface ContaBancaria {
  id: string;
  nome: string;
  banco: string;
  agencia: string;
  conta: string;
  digito?: string;
  chavePix?: string;
  tipo: number;
  saldoInicial: number;
  saldoAtual: number;
  ativa: boolean;
}

export interface ContaBancariaCreate {
  nome: string;
  banco: string;
  agencia: string;
  conta: string;
  digito?: string;
  chavePix?: string;
  tipo: number;
  saldoInicial: number;
}

export interface BaixaFinanceira {
  id: string;
  contaFinanceiraId: string;
  valor: number;
  desconto: number;
  juros: number;
  dataBaixa: string;
  formaPagamento: number;
  observacao?: string;
  contaBancariaId?: string;
  contaBancariaNome?: string;
}

export interface ContaFinanceira {
  id: string;
  tipo: number;         // 1 = Pagar, 2 = Receber
  status: number;       // 1 = EmAberto, 2 = Baixada, 3 = Cancelada
  descricao: string;
  documento?: string;
  valor: number;
  valorPago: number;
  valorAberto: number;
  dataEmissao: string;
  vencimento: string;
  dataPagamento?: string;
  formaPagamento: number;
  observacao?: string;
  pessoaId?: string;
  pessoaNome?: string;
  pedidoId?: string;
  contaBancariaId?: string;
  contaBancariaNome?: string;
  vencida: boolean;
  baixas: BaixaFinanceira[];
}

export interface ContaFinanceiraCreate {
  tipo: number;
  descricao: string;
  documento?: string;
  valor: number;
  dataEmissao?: string;
  vencimento: string;
  formaPagamento: number;
  observacao?: string;
  pessoaId?: string | null;
  pedidoId?: string | null;
  contaBancariaId?: string | null;
}

export interface BaixaCreate {
  valor: number;
  desconto: number;
  juros: number;
  dataBaixa?: string;
  formaPagamento: number;
  observacao?: string;
  contaBancariaId?: string | null;
}

export interface Cobranca {
  id: string;
  contaFinanceiraId: string;
  tipo: number;         // 1 = Boleto, 2 = PIX
  nossoNumero?: string;
  linhaDigitavel?: string;
  codigoBarras?: string;
  pixCopiaECola?: string;
  vencimento?: string;
  valor: number;
  pago: boolean;
  dataPagamento?: string;
  dataCadastro: string;
}

export interface CobrancaCreate {
  contaFinanceiraId: string;
  tipo: number;
  nossoNumero?: string;
  valor?: number;
  observacao?: string;
}

export interface Conciliacao {
  id: string;
  contaBancariaId: string;
  contaBancariaNome?: string;
  dataInicio: string;
  dataFim: string;
  saldoExtratoInicial: number;
  saldoExtratoFinal: number;
  saldoSistema: number;
  diferenca: number;
  fechada: boolean;
  dataFechamento?: string;
  observacao?: string;
  totalItens: number;
  itensConferidos: number;
}

export interface ConciliacaoCreate {
  contaBancariaId: string;
  dataInicio: string;
  dataFim: string;
  saldoExtratoInicial: number;
  saldoExtratoFinal: number;
  observacao?: string;
}

// ---------- Dashboard ----------
export interface Dashboard {
  financeiro: FinanceiroResumo;
  vendas: VendasResumo;
  estoque: EstoqueResumo;
  vendasPorMes: SerieMensal[];
  comprasPorMes: SerieMensal[];
  produtosAbaixoMinimo: ProdutoAlerta[];
  proximosVencimentos: ContaFinanceira[];
}

export interface FinanceiroResumo {
  aReceberAberto: number;
  aPagarAberto: number;
  aReceberVencido: number;
  aPagarVencido: number;
  recebidoNoMes: number;
  pagoNoMes: number;
  saldoContas: number;
  saldoPrevisto: number;
}

export interface VendasResumo {
  pedidosAbertos: number;
  pedidosFaturados: number;
  totalFaturadoMes: number;
  ticketMedio: number;
  totalPedidos: number;
}

export interface EstoqueResumo {
  totalProdutos: number;
  valorTotalEstoque: number;
  itensAbaixoMinimo: number;
  movimentacoesHoje: number;
}

export interface SerieMensal {
  mes: string;
  valor: number;
}

export interface ProdutoAlerta {
  produtoId: string;
  produtoDescricao?: string;
  armazemNome?: string;
  quantidadeAtual: number;
  quantidadeMinima: number;
}
