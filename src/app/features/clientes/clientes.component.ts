import { Component, HostListener, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { mensagemErro } from '../../core/error-util';
import { Cliente } from '../../core/models';
import { normalizar, paginar, totalPaginas } from '../../core/paginacao';
import { IconeComponent } from '../../shared/icone.component';

export type ColunaOrdenacaoCliente =
  | 'nome'
  | 'cpfCnpj'
  | 'codigo'
  | 'cidadeUf'
  | 'telefone'
  | 'limiteCredito'
  | 'ultimaCompra'
  | 'status';

@Component({
  selector: 'app-clientes',
  standalone: true,
  imports: [CommonModule, FormsModule, IconeComponent],
  templateUrl: './clientes.component.html',
  styleUrl: './clientes.component.css'
})
export class ClientesComponent implements OnInit {
  clientes: Cliente[] = [];
  loading = false;
  error = '';
  sucesso = '';

  // Busca instantânea e filtro iniciando em "Ativos" ('0')
  filtroTexto = '';
  filtroCategoria = '';
  filtroStatus: '' | '0' | '1' = '0';

  // Ordenação clicável nas colunas
  colunaOrdem: ColunaOrdenacaoCliente = 'nome';
  direcaoOrdem: 'asc' | 'desc' = 'asc';

  // Menu de ações "⋯" por linha
  menuAbertoId: string | null = null;

  pagina = 1;
  tamanho = 10;

  categoriasBanco: string[] = [];

  constructor(private api: ApiService, private router: Router) {}

  ngOnInit() {
    this.load();
    this.api.getOpcoesCategoria('clientes').subscribe({
      next: d => {
        this.categoriasBanco = d.map(x => x.nome);
      }
    });
  }

  @HostListener('document:click')
  fecharMenuExterno() {
    this.menuAbertoId = null;
  }

  alternarMenuLinha(id: string, event: MouseEvent) {
    event.stopPropagation();
    this.menuAbertoId = this.menuAbertoId === id ? null : id;
  }

  get categoriasDisponiveis(): string[] {
    const doBanco = this.clientes.map(c => c.categoria).filter((c): c is string => !!c);
    return Array.from(new Set([...this.categoriasBanco, ...doBanco]));
  }

  get possuiFiltroAlterado(): boolean {
    return !!(this.filtroTexto.trim() || this.filtroCategoria || this.filtroStatus !== '0');
  }

  ehAtivo(c: Cliente): boolean {
    if (c.desativado !== undefined && c.desativado !== null) {
      return c.desativado === 0;
    }
    return c.status !== 2;
  }

  cidadeUf(c: Cliente): string {
    const endPrinc = c.enderecos?.find(e => e.principal) || c.enderecos?.[0];
    const cid = (endPrinc?.cidade || c.cidade || '').trim();
    const uf = (endPrinc?.uf || c.uf || '').trim();
    if (cid && uf) return `${cid}/${uf}`;
    return cid || uf || '';
  }

  telefoneExibicao(c: Cliente): string {
    return (c.celular || c.telefonePrincipal || '').trim();
  }

  aoMudarFiltro() {
    this.pagina = 1;
  }

  limparFiltro() {
    this.filtroTexto = '';
    this.filtroCategoria = '';
    this.filtroStatus = '0';
    this.pagina = 1;
  }

  ordenarPor(col: ColunaOrdenacaoCliente) {
    if (this.colunaOrdem === col) {
      this.direcaoOrdem = this.direcaoOrdem === 'asc' ? 'desc' : 'asc';
    } else {
      this.colunaOrdem = col;
      this.direcaoOrdem = col === 'ultimaCompra' || col === 'limiteCredito' ? 'desc' : 'asc';
    }
    this.pagina = 1;
  }

  iconeOrdenacao(col: ColunaOrdenacaoCliente): string {
    if (this.colunaOrdem !== col) return 'ordenar';
    return this.direcaoOrdem === 'asc' ? 'ordenar-asc' : 'ordenar-desc';
  }

  get filtrados(): Cliente[] {
    const termo = normalizar(this.filtroTexto);
    const cat = normalizar(this.filtroCategoria);
    const st = this.filtroStatus;

    const lista = this.clientes.filter(c => {
      if (st === '0' && !this.ehAtivo(c)) return false;
      if (st === '1' && this.ehAtivo(c)) return false;

      if (cat && normalizar(c.categoria) !== cat) {
        return false;
      }

      if (termo) {
        const cidUf = this.cidadeUf(c);
        const match =
          normalizar(c.nome).includes(termo) ||
          normalizar(c.cpfCnpj).includes(termo) ||
          normalizar(c.codigoCliente).includes(termo) ||
          normalizar(c.emailPrincipal).includes(termo) ||
          normalizar(c.telefonePrincipal).includes(termo) ||
          normalizar(c.celular).includes(termo) ||
          normalizar(cidUf).includes(termo);
        if (!match) return false;
      }

      return true;
    });

    const fator = this.direcaoOrdem === 'asc' ? 1 : -1;
    return [...lista].sort((a, b) => {
      switch (this.colunaOrdem) {
        case 'nome':
          return (a.nome || '').localeCompare(b.nome || '', 'pt-BR') * fator;
        case 'cpfCnpj':
          return (a.cpfCnpj || '').localeCompare(b.cpfCnpj || '', 'pt-BR') * fator;
        case 'codigo':
          return (a.codigoCliente || '').localeCompare(b.codigoCliente || '', 'pt-BR') * fator;
        case 'cidadeUf':
          return this.cidadeUf(a).localeCompare(this.cidadeUf(b), 'pt-BR') * fator;
        case 'telefone':
          return this.telefoneExibicao(a).localeCompare(this.telefoneExibicao(b), 'pt-BR') * fator;
        case 'limiteCredito':
          return ((a.limiteCredito || 0) - (b.limiteCredito || 0)) * fator;
        case 'ultimaCompra': {
          const da = a.dataUltimaCompra ? new Date(a.dataUltimaCompra).getTime() : 0;
          const db = b.dataUltimaCompra ? new Date(b.dataUltimaCompra).getTime() : 0;
          return (da - db) * fator;
        }
        case 'status': {
          const sa = this.ehAtivo(a) ? 1 : 0;
          const sb = this.ehAtivo(b) ? 1 : 0;
          return (sa - sb) * fator;
        }
      }
    });
  }

  get paginados(): Cliente[] {
    return paginar(this.filtrados, this.pagina, this.tamanho);
  }

  get totalPaginas(): number {
    return totalPaginas(this.filtrados.length, this.tamanho);
  }

  onTamanhoChange() {
    this.pagina = 1;
  }

  irPagina(p: number) {
    if (p >= 1 && p <= this.totalPaginas) this.pagina = p;
  }

  load() {
    this.loading = true;
    this.api.getClientes().subscribe({
      next: d => {
        this.clientes = d || [];
        this.loading = false;
      },
      error: e => {
        this.error = mensagemErro(e, 'Erro ao carregar clientes.');
        this.loading = false;
      }
    });
  }

  novoCliente() {
    this.router.navigate(['/clientes/novo']);
  }

  editar(c: Cliente) {
    this.router.navigate(['/clientes', c.id, 'editar']);
  }

  alternarAtivo(c: Cliente) {
    this.menuAbertoId = null;
    this.error = '';
    this.sucesso = '';
    const novoDesativado = this.ehAtivo(c) ? 1 : 0;
    this.api.alterarStatusCliente(c.id, novoDesativado).subscribe({
      next: atualizado => {
        c.desativado = atualizado?.desativado ?? novoDesativado;
        c.status = atualizado?.status ?? (novoDesativado === 1 ? 2 : 1);
        this.clientes = [...this.clientes];
        this.sucesso = novoDesativado === 1
          ? `Cliente "${c.nome}" desativado.`
          : `Cliente "${c.nome}" reativado.`;
      },
      error: e => {
        this.error = mensagemErro(e, 'Erro ao alterar o status do cliente.');
      }
    });
  }

  podeExcluir(c: Cliente): boolean {
    return (c.totalPedidos ?? 0) === 0;
  }

  excluir(c: Cliente) {
    this.menuAbertoId = null;
    if (!this.podeExcluir(c)) {
      this.error = `O cliente "${c.nome}" possui ${c.totalPedidos} pedido(s) vinculado(s) e não pode ser excluído. Utilize a opção Desativar.`;
      return;
    }
    if (!confirm(`Excluir permanentemente o cliente "${c.nome}"?`)) return;

    this.error = '';
    this.sucesso = '';
    this.api.deleteCliente(c.id).subscribe({
      next: () => {
        this.sucesso = `Cliente "${c.nome}" excluído com sucesso.`;
        this.load();
      },
      error: e => {
        this.error = mensagemErro(e, 'Não foi possível excluir o cliente.');
      }
    });
  }
}
