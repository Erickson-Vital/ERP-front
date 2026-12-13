/**
 * Catálogo unificado de menus e dos três ambientes da plataforma VÉRTICE:
 *  - VÉRTICE ERP   (Gestão empresarial e operações industriais)
 *  - VÉRTICE APS   (Planejamento, programação e otimização industrial)
 *  - VÉRTICE ADMIN (Gerenciamento de usuários, permissões, segurança e auditoria)
 *
 * Mantém compatibilidade total com códigos legados ('aps', 'processos') e suporta
 * controle granular de acesso por sistema e por menu individual de cada sistema.
 */
export type AmbienteVertice = 'erp' | 'aps' | 'admin';

export interface SubMenuItem {
  label: string;
  route: string;
  icon: string;
}

export interface MenuItem {
  /** Código de navegação e permissão individual no PerfilAcesso.MenuCodigo. */
  codigo: string;
  /** Código alternativo de permissão (padrão = codigo). */
  permissao?: string;
  label: string;
  route: string;
  icon: string;
  grupo: string;
  ambiente?: AmbienteVertice;
  /** Sinaliza módulo previsto em roadmap futuro (sem dados simulados). */
  futuro?: boolean;
  filhos?: SubMenuItem[];
}

export interface SistemaPermissao {
  ambiente: AmbienteVertice;
  nome: string;
  subtitulo: string;
  icone: string;
  menus: MenuItem[];
}

/** Menus exclusivos do ambiente VÉRTICE ERP. */
export const MENUS_ERP: MenuItem[] = [
  // GERAL
  { codigo: 'painel', label: 'Painel', route: '/painel', icon: 'painel', grupo: 'Geral', ambiente: 'erp' },
  { codigo: 'galpao', label: 'Galpão 3D', route: '/galpao', icon: 'galpao', grupo: 'Geral', ambiente: 'erp' },

  // CADASTROS
  { codigo: 'clientes', label: 'Clientes', route: '/clientes', icon: 'clientes', grupo: 'Cadastros', ambiente: 'erp' },
  { codigo: 'fornecedores', label: 'Fornecedores', route: '/fornecedores', icon: 'fornecedores', grupo: 'Cadastros', ambiente: 'erp' },
  { codigo: 'produtos', label: 'Produtos', route: '/produtos', icon: 'produtos', grupo: 'Cadastros', ambiente: 'erp' },
  {
    codigo: 'roteiro',
    label: 'Roteiro',
    route: '/roteiro',
    icon: 'roteiro',
    grupo: 'Cadastros',
    ambiente: 'erp',
    filhos: [
      { label: 'Recurso', route: '/roteiro/recursos', icon: 'recurso' }
    ]
  },
  { codigo: 'bom', label: 'BOM', route: '/bom', icon: 'bom', grupo: 'Cadastros', ambiente: 'erp' },

  // COMERCIAL
  { codigo: 'pedidos-venda', label: 'Pedidos de Venda', route: '/pedidos-venda', icon: 'pedidos-venda', grupo: 'Comercial', ambiente: 'erp' },

  // SUPRIMENTOS
  { codigo: 'pedidos-compra', label: 'Pedidos de Compra', route: '/pedidos-compra', icon: 'pedidos-compra', grupo: 'Suprimentos', ambiente: 'erp' },

  // OPERAÇÃO
  { codigo: 'gestao-estoque', label: 'Gestão do Estoque', route: '/gestao-estoque', icon: 'gestao-estoque', grupo: 'Operação', ambiente: 'erp' },
  { codigo: 'estoque', label: 'Estoque', route: '/estoque', icon: 'estoque', grupo: 'Operação', ambiente: 'erp' },
  { codigo: 'ordens-producao', label: 'Ordens de Produção', route: '/ordens-producao', icon: 'ordens-producao', grupo: 'Operação', ambiente: 'erp' },

  // FINANCEIRO
  { codigo: 'financeiro', label: 'Financeiro', route: '/financeiro', icon: 'financeiro', grupo: 'Financeiro', ambiente: 'erp' }
];

/** Menus exclusivos do ambiente VÉRTICE APS (cada menu possui código granular próprio, compatível com 'aps' legado). */
export const MENUS_APS: MenuItem[] = [
  // VISÃO GERAL
  {
    codigo: 'aps-cockpit',
    label: 'Cockpit Industrial',
    route: '/aps/cockpit',
    icon: 'cockpit',
    grupo: 'Visão Geral',
    ambiente: 'aps'
  },
  {
    codigo: 'aps-producao-3d',
    label: 'Produção 3D',
    route: '/aps/producao-3d',
    icon: 'producao-3d',
    grupo: 'Visão Geral',
    ambiente: 'aps'
  },

  // PLANEJAMENTO
  {
    codigo: 'aps-planejamento-mestre',
    label: 'Planejamento Mestre',
    route: '/aps/planejamento-mestre',
    icon: 'planejamento-mestre',
    grupo: 'Planejamento',
    ambiente: 'aps'
  },
  {
    codigo: 'aps-necessidades',
    label: 'Necessidades de Produção',
    route: '/aps/necessidades',
    icon: 'necessidades',
    grupo: 'Planejamento',
    ambiente: 'aps'
  },

  // PROGRAMAÇÃO
  {
    codigo: 'aps-programacao',
    label: 'Programação da Produção',
    route: '/aps/programacao',
    icon: 'gantt',
    grupo: 'Programação',
    ambiente: 'aps'
  },
  {
    codigo: 'aps-sequenciamento',
    label: 'Sequenciamento',
    route: '/aps/sequenciamento',
    icon: 'sequenciamento',
    grupo: 'Programação',
    ambiente: 'aps'
  },
  {
    codigo: 'aps-quadro-recursos',
    label: 'Quadro de Recursos',
    route: '/aps/quadro-recursos',
    icon: 'quadro-recursos',
    grupo: 'Programação',
    ambiente: 'aps'
  },

  // CAPACIDADE
  {
    codigo: 'aps-capacidade',
    label: 'Capacidade Produtiva',
    route: '/aps/capacidade',
    icon: 'capacidade',
    grupo: 'Capacidade',
    ambiente: 'aps'
  },
  {
    codigo: 'aps-disponibilidade',
    label: 'Disponibilidade de Recursos',
    route: '/aps/disponibilidade',
    icon: 'disponibilidade',
    grupo: 'Capacidade',
    ambiente: 'aps'
  },
  {
    codigo: 'aps-gargalos',
    label: 'Gargalos',
    route: '/aps/gargalos',
    icon: 'gargalos',
    grupo: 'Capacidade',
    ambiente: 'aps'
  },

  // SIMULAÇÃO
  {
    codigo: 'aps-simulacao',
    label: 'Simulação de Cenários',
    route: '/aps/simulacao',
    icon: 'simulacao',
    grupo: 'Simulação',
    ambiente: 'aps'
  },
  {
    codigo: 'aps-comparacao',
    label: 'Comparação de Cenários',
    route: '/aps/comparacao-cenarios',
    icon: 'comparacao',
    grupo: 'Simulação',
    ambiente: 'aps',
    futuro: true
  },

  // MONITORAMENTO
  {
    codigo: 'aps-previsto-realizado',
    label: 'Previsto x Realizado',
    route: '/aps/previsto-realizado',
    icon: 'previsto-realizado',
    grupo: 'Monitoramento',
    ambiente: 'aps'
  },
  {
    codigo: 'aps-alertas',
    label: 'Alertas',
    route: '/aps/alertas',
    icon: 'alerta',
    grupo: 'Monitoramento',
    ambiente: 'aps'
  }
];

/** Menus exclusivos do ambiente VÉRTICE ADMIN. */
export const MENUS_ADMIN: MenuItem[] = [
  {
    codigo: 'usuarios',
    label: 'Usuários e Acessos',
    route: '/usuarios',
    icon: 'usuarios',
    grupo: 'Segurança e Acessos',
    ambiente: 'admin'
  },
  {
    codigo: 'auditoria',
    label: 'Auditoria',
    route: '/auditoria',
    icon: 'auditoria',
    grupo: 'Conformidade e Logs',
    ambiente: 'admin'
  }
];

/** Estrutura hierárquica por Sistema e Menu usada na matriz de permissões do VÉRTICE ADMIN. */
export const SISTEMAS_PERMISSAO: SistemaPermissao[] = [
  {
    ambiente: 'erp',
    nome: 'VÉRTICE ERP',
    subtitulo: 'Gestão empresarial, cadastros, comercial, suprimentos, estoque e operação',
    icone: 'erp-env',
    menus: MENUS_ERP
  },
  {
    ambiente: 'aps',
    nome: 'VÉRTICE APS',
    subtitulo: 'Planejamento mestre, programação finita, capacidade, gêmeo 3D e simulação',
    icone: 'aps-env',
    menus: MENUS_APS
  },
  {
    ambiente: 'admin',
    nome: 'VÉRTICE ADMIN',
    subtitulo: 'Gerenciamento de usuários, controle de permissões e trilha de auditoria',
    icone: 'admin-env',
    menus: MENUS_ADMIN
  }
];

/**
 * Catálogo consolidado para filtros de Auditoria e resolução de rótulos.
 * Inclui também o código legado 'aps' para registros históricos.
 */
export const MENUS: MenuItem[] = [
  ...MENUS_ERP,
  { codigo: 'aps', label: 'Vértice APS (Completo)', route: '/aps/cockpit', icon: 'aps-env', grupo: 'Planejamento Industrial', ambiente: 'aps' },
  ...MENUS_APS,
  ...MENUS_ADMIN
];

export function menuPorCodigo(codigo: string): MenuItem | undefined {
  return MENUS.find(m => m.codigo === codigo);
}

/** Converte o parâmetro :secao da rota /aps/:secao no código de permissão correspondente. */
export function codigoMenuSecaoAps(secao: string): string {
  if (secao === 'comparacao-cenarios') return 'aps-comparacao';
  return `aps-${secao}`;
}
