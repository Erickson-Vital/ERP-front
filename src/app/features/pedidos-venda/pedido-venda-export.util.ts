import { PedidoVenda } from '../../core/models';

function statusTexto(s: number): string {
  const map: Record<number, string> = {
    1: 'Rascunho',
    2: 'Aberto',
    3: 'Faturado',
    4: 'Recebido',
    5: 'Cancelado'
  };
  return map[s] ?? '—';
}

function fmtData(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-BR');
}

function fmtMoeda(valor?: number | null): string {
  return Number(valor ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function escCsv(val: unknown): string {
  const s = String(val ?? '');
  if (s.includes(';') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function escXml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function baixarBlob(conteudo: BlobPart, nomeArquivo: string, mime: string) {
  const blob = new Blob([conteudo], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nomeArquivo;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/** Converte texto UTF-8 com acentos para WinAnsi (ISO-8859-1) aceito por fontes base Type1 do PDF 1.4. */
function pdfTexto(str: string): string {
  const limpo = (str || '')
    .replace(/[—–]/g, '-')
    .replace(/[^\x20-\xFF]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
  return limpo;
}

function gerarPdfSimples(titulo: string, subtitulo: string, linhasTexto: string[], nomeArquivo: string) {
  const linhasPorPag = 44;
  const paginas: string[][] = [];
  for (let i = 0; i < linhasTexto.length; i += linhasPorPag) {
    paginas.push(linhasTexto.slice(i, i + linhasPorPag));
  }
  if (paginas.length === 0) paginas.push(['Nenhum registro.']);

  const objetos: string[] = [];
  // 1: Catalog, 2: Pages, 3: Font Helvetica, 4: Font Helvetica-Bold
  objetos.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj');
  const idsPaginas: number[] = [];
  const inicioObjsPagina = 5;

  paginas.forEach((_, idx) => {
    idsPaginas.push(inicioObjsPagina + idx * 2);
  });

  objetos.push(
    `2 0 obj\n<< /Type /Pages /Kids [${idsPaginas.map(id => `${id} 0 R`).join(' ')}] /Count ${paginas.length} >>\nendobj`
  );
  objetos.push('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj');
  objetos.push('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj');

  paginas.forEach((linhas, idx) => {
    const pageObjId = inicioObjsPagina + idx * 2;
    const contentObjId = pageObjId + 1;

    const cmds: string[] = [];
    cmds.push('BT');
    cmds.push('/F2 13 Tf');
    cmds.push('36 800 Td');
    cmds.push(`(${pdfTexto(titulo)}) Tj`);
    cmds.push('/F1 9 Tf');
    cmds.push('0 -15 Td');
    cmds.push(`(${pdfTexto(`${subtitulo}  |  Pag. ${idx + 1}/${paginas.length}`)}) Tj`);
    cmds.push('0 -18 Td');
    cmds.push('/F1 8.5 Tf');

    for (const l of linhas) {
      const ehDestaque = l.startsWith('===') || l.startsWith('PEDIDO ') || l.startsWith('TOTAL');
      if (ehDestaque) cmds.push('/F2 8.5 Tf');
      else cmds.push('/F1 8.5 Tf');
      cmds.push(`(${pdfTexto(l.substring(0, 118))}) Tj`);
      cmds.push('0 -15 Td');
    }
    cmds.push('ET');

    const stream = cmds.join('\n');
    objetos.push(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj`
    );
    objetos.push(
      `${contentObjId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj`
    );
  });

  // Monta arquivo binário ISO-8859-1 para preservar acentos em WinAnsiEncoding
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objetos) {
    offsets.push(pdf.length);
    pdf += obj + '\n';
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objetos.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  }
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) {
    bytes[i] = pdf.charCodeAt(i) & 0xff;
  }
  baixarBlob(bytes, nomeArquivo, 'application/pdf');
}

function gerarPlanilhaXml(nomeAba: string, cabecalhos: string[], linhas: string[][], nomeArquivo: string) {
  const headerXml = cabecalhos
    .map(h => `<Cell ss:StyleID="sHeader"><Data ss:Type="String">${escXml(h)}</Data></Cell>`)
    .join('');

  const rowsXml = linhas
    .map(
      cols =>
        `<Row>${cols
          .map(c => `<Cell><Data ss:Type="String">${escXml(c)}</Data></Cell>`)
          .join('')}</Row>`
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="sHeader">
   <Font ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#1E3A8A" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="${escXml(nomeAba.substring(0, 28))}">
  <Table>
   <Row>${headerXml}</Row>
   ${rowsXml}
  </Table>
 </Worksheet>
</Workbook>`;

  baixarBlob('\uFEFF' + xml, nomeArquivo, 'application/vnd.ms-excel;charset=utf-8');
}

// =========================================================================
// 1. EXPORTAR LISTA DE PEDIDOS FILTRADOS (CSV, EXCEL, PDF)
// =========================================================================
const CABECALHOS_LISTA = [
  'Empresa',
  'Filial',
  'Nº do Pedido',
  'Pedido do Cliente',
  'Data Emissão',
  'Status',
  'Código Cliente',
  'Nome Cliente',
  'Tipo de Operação',
  'Vendedor',
  'Prazo Pagamento',
  'Forma Pagamento',
  'Modalidade Frete',
  'Endereço Entrega',
  'Cód. Prod. Cliente',
  'Código Produto',
  'Descrição Produto',
  'Unid.',
  'Quantidade',
  'Preço Unit. (R$)',
  'Desconto (%)',
  'Valor Item (R$)',
  'Data Solicitada',
  '1ª Data Confirmada',
  'Data Renegociada',
  'Valor Total Pedido (R$)',
  'Observações'
];

function montarLinhasLista(pedidos: PedidoVenda[]): string[][] {
  const linhas: string[][] = [];
  for (const p of pedidos) {
    if (!p.itens || p.itens.length === 0) {
      linhas.push([
        p.empresaNome || '—',
        p.filialNome || '—',
        p.numero,
        p.pedidoCliente || '—',
        fmtData(p.dataEmissao),
        statusTexto(p.status),
        p.clienteCodigo || '—',
        p.clienteNome || '—',
        p.tipoOperacaoNome || '—',
        p.vendedorNome || '—',
        p.prazoPagamento || '—',
        p.formaPagamento || '—',
        p.modalidadeFreteNome || '—',
        p.enderecoEntregaTexto || '—',
        '—', '—', '—', '—', '0', '0,00', '0', '0,00', '—', '—', '—',
        fmtMoeda(p.totalLiquido),
        p.observacoes || ''
      ]);
      continue;
    }

    for (const item of p.itens) {
      linhas.push([
        p.empresaNome || '—',
        p.filialNome || '—',
        p.numero,
        p.pedidoCliente || '—',
        fmtData(p.dataEmissao),
        statusTexto(p.status),
        p.clienteCodigo || '—',
        p.clienteNome || '—',
        p.tipoOperacaoNome || '—',
        p.vendedorNome || '—',
        p.prazoPagamento || '—',
        p.formaPagamento || '—',
        p.modalidadeFreteNome || '—',
        p.enderecoEntregaTexto || '—',
        item.codigoProdutoNoCliente || '—',
        item.produtoCodigo || '—',
        item.produtoDescricao || '—',
        item.unidadeMedidaSigla || '—',
        String(item.quantidade),
        fmtMoeda(item.precoUnitario),
        fmtMoeda(item.descontoPercentual),
        fmtMoeda(item.total),
        fmtData(item.dataSolicitada),
        fmtData(item.primeiraDataConfirmada),
        fmtData(item.dataRenegociada),
        fmtMoeda(p.totalLiquido),
        p.observacoes || ''
      ]);
    }
  }
  return linhas;
}

export function exportarListaPedidosCsv(pedidos: PedidoVenda[]) {
  const linhas = montarLinhasLista(pedidos);
  const csv = [
    CABECALHOS_LISTA.map(escCsv).join(';'),
    ...linhas.map(cols => cols.map(escCsv).join(';'))
  ].join('\r\n');
  baixarBlob('\uFEFF' + csv, 'pedidos-venda.csv', 'text/csv;charset=utf-8');
}

export function exportarListaPedidosExcel(pedidos: PedidoVenda[]) {
  const linhas = montarLinhasLista(pedidos);
  gerarPlanilhaXml('Pedidos de Venda', CABECALHOS_LISTA, linhas, 'pedidos-venda.xls');
}

export function exportarListaPedidosPdf(pedidos: PedidoVenda[]) {
  const linhas: string[] = [];
  let somaGeral = 0;
  for (const p of pedidos) {
    somaGeral += Number(p.totalLiquido || 0);
    linhas.push(
      `PEDIDO ${p.numero} | Emissao: ${fmtData(p.dataEmissao)} | Status: ${statusTexto(p.status)} | Total: R$ ${fmtMoeda(p.totalLiquido)}`
    );
    linhas.push(
      `   Cliente: ${p.clienteCodigo || ''} - ${p.clienteNome || '—'} | Operacao: ${p.tipoOperacaoNome || '—'} | Pagto: ${p.formaPagamento || '—'}`
    );
    for (const i of p.itens || []) {
      linhas.push(
        `   -> [${i.produtoCodigo}] ${i.produtoDescricao} | Qtd: ${i.quantidade} ${i.unidadeMedidaSigla} | Unit: R$ ${fmtMoeda(i.precoUnitario)} | Desc: ${i.descontoPercentual}% | Total: R$ ${fmtMoeda(i.total)} | Solic.: ${fmtData(i.dataSolicitada)}`
      );
    }
    linhas.push('');
  }
  linhas.push('========================================================================================');
  linhas.push(`TOTAL DE PEDIDOS EXPORTADOS: ${pedidos.length}   |   SOMA GERAL: R$ ${fmtMoeda(somaGeral)}`);

  gerarPdfSimples(
    'Relatorio de Pedidos de Venda',
    `Gerado em ${new Date().toLocaleString('pt-BR')}`,
    linhas,
    'pedidos-venda.pdf'
  );
}

// =========================================================================
// 2. EXPORTAR PEDIDO INDIVIDUAL DETALHADO (CSV, EXCEL, PDF)
// =========================================================================
export function exportarPedidoIndividualCsv(p: PedidoVenda) {
  exportarListaPedidosCsv([p]);
}

export function exportarPedidoIndividualExcel(p: PedidoVenda) {
  const linhas = montarLinhasLista([p]);
  gerarPlanilhaXml(`Pedido ${p.numero}`, CABECALHOS_LISTA, linhas, `pedido-${p.numero}.xls`);
}

export function exportarPedidoIndividualPdf(p: PedidoVenda) {
  const linhas: string[] = [
    '=== DADOS GERAIS DO PEDIDO ===',
    `Empresa: ${p.empresaNome || '—'}   |   Filial: ${p.filialNome || '—'}`,
    `Numero do Pedido: ${p.numero}   |   Pedido do Cliente: ${p.pedidoCliente || '—'}`,
    `Data de Emissao: ${fmtData(p.dataEmissao)}   |   Status: ${statusTexto(p.status)}`,
    `Cliente: ${p.clienteCodigo || '—'} - ${p.clienteNome || '—'}`,
    `Tipo de Operacao: ${p.tipoOperacaoNome || '—'}   |   Vendedor: ${p.vendedorNome || '—'}`,
    `Prazo de Pagamento: ${p.prazoPagamento || '—'}   |   Forma de Pagamento: ${p.formaPagamento || '—'}`,
    `Modalidade de Frete: ${p.modalidadeFreteNome || '—'}`,
    `Endereco de Entrega: ${p.enderecoEntregaTexto || '—'}`,
    `Observacoes: ${p.observacoes || '—'}`,
    '',
    '=== ITENS DO PEDIDO ==='
  ];

  for (const i of p.itens || []) {
    linhas.push(
      `${i.ordem}. [${i.produtoCodigo}] ${i.produtoDescricao} (${i.unidadeMedidaSigla}) | Ref. Cliente: ${i.codigoProdutoNoCliente || '—'}`
    );
    linhas.push(
      `   Qtd: ${i.quantidade} | Unit.: R$ ${fmtMoeda(i.precoUnitario)} | Desc.: ${i.descontoPercentual}% | Subtotal: R$ ${fmtMoeda(i.total)}`
    );
    linhas.push(
      `   Data Solicitada: ${fmtData(i.dataSolicitada)} | 1a Confirmada: ${fmtData(i.primeiraDataConfirmada)} | Renegociada: ${fmtData(i.dataRenegociada)}`
    );
  }

  linhas.push('');
  linhas.push('========================================================================================');
  linhas.push(`TOTAL BRUTO: R$ ${fmtMoeda(p.totalBruto)}   |   VALOR TOTAL LIQUIDO DO PEDIDO: R$ ${fmtMoeda(p.totalLiquido)}`);

  gerarPdfSimples(
    `Espelho do Pedido de Venda - ${p.numero}`,
    `Emissao: ${fmtData(p.dataEmissao)} | Cliente: ${p.clienteNome || '—'}`,
    linhas,
    `pedido-${p.numero}.pdf`
  );
}
