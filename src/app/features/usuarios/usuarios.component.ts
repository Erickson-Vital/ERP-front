import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { mensagemErro } from '../../core/error-util';
import { Usuario, UsuarioCreate, UsuarioUpdate, OpcaoCategoria } from '../../core/models';
import {
  AmbienteVertice,
  MENUS_ADMIN,
  MENUS_APS,
  MENUS_ERP,
  MenuItem,
  SISTEMAS_PERMISSAO,
  SistemaPermissao,
  menuPorCodigo
} from '../../core/menus';
import { filtrarPor, paginar, totalPaginas } from '../../core/paginacao';
import { IconeComponent } from '../../shared/icone.component';

interface ResumoSistemaUsuario {
  ambiente: AmbienteVertice;
  sigla: string;
  classeBadge: string;
  qtd: number;
  total: number;
  dica: string;
}

@Component({
  selector: 'app-usuarios',
  imports: [CommonModule, FormsModule, IconeComponent],
  templateUrl: './usuarios.component.html',
  styleUrl: './usuarios.component.css'
})
export class UsuariosComponent implements OnInit {
  usuarios: Usuario[] = [];
  empresas: OpcaoCategoria[] = [];
  loading = false;
  error = '';
  sucesso = '';
  editando: Usuario | null = null;
  formNovo = false;

  // Modal da Engrenagem (Empresas)
  modalEmpresaAberto = false;
  novaEmpresaTexto = '';
  editandoEmpresaIndex: number | null = null;
  editandoEmpresaTexto = '';

  // Catálogo hierárquico por Sistema (VÉRTICE ERP, VÉRTICE APS, VÉRTICE ADMIN) e seus Menus
  sistemasPermissao: SistemaPermissao[] = SISTEMAS_PERMISSAO;
  abaSistemaAtiva: AmbienteVertice | 'todos' = 'todos';

  form: UsuarioCreate = this.blank();
  menusSelecionados: string[] = [];
  senhaAtual = '';

  // Filtro e paginação
  filtro = '';
  pagina = 1;
  tamanho = 10;
  get filtrados(): Usuario[] {
    return filtrarPor(this.usuarios, this.filtro, [u => u.nome, u => u.login, u => u.empresaNome ?? '']);
  }
  get paginados(): Usuario[] { return paginar(this.filtrados, this.pagina, this.tamanho); }
  get totalPaginas(): number { return totalPaginas(this.filtrados.length, this.tamanho); }

  constructor(private api: ApiService) {}

  ngOnInit() {
    this.load();
    this.carregarEmpresas();
  }

  carregarEmpresas() {
    this.api.getOpcoesCategoria('empresas').subscribe({
      next: d => { this.empresas = d; }
    });
  }

  onFiltro() { this.pagina = 1; }
  irPagina(p: number) { if (p >= 1 && p <= this.totalPaginas) this.pagina = p; }

  load() {
    this.loading = true;
    this.api.getUsuarios().subscribe({
      next: (d) => { this.usuarios = d; this.loading = false; },
      error: (e) => { this.error = mensagemErro(e, 'Erro ao carregar usuários.'); this.loading = false; }
    });
  }

  blank(): UsuarioCreate {
    return { nome: '', login: '', senha: '', ativo: true, isAdmin: false, empresaId: this.empresas[0]?.id ?? null, menus: [] };
  }

  novo() {
    this.formNovo = true;
    this.editando = null;
    this.form = this.blank();
    this.menusSelecionados = [];
    this.abaSistemaAtiva = 'todos';
    this.senhaAtual = '';
    this.error = '';
    this.sucesso = '';
  }

  editar(u: Usuario) {
    this.editando = u;
    this.formNovo = false;
    this.error = '';
    this.sucesso = '';
    this.senhaAtual = '';
    this.abaSistemaAtiva = 'todos';
    this.menusSelecionados = this.normalizarMenusParaEdicao(u.menus || []);
    this.form = {
      nome: u.nome,
      login: u.login,
      senha: '',
      ativo: u.ativo,
      isAdmin: u.isAdmin,
      empresaId: u.empresaId ?? null,
      menus: [...this.menusSelecionados]
    };
  }

  /** Expande códigos legados ('aps', 'processos') para os menus individuais equivalentes na edição. */
  private normalizarMenusParaEdicao(originais: string[]): string[] {
    const set = new Set<string>();
    const usaGranularAps = originais.some(m => m.startsWith('aps-'));
    for (const m of originais) {
      if (m === 'processos') {
        set.add('roteiro');
      } else if (m === 'aps') {
        for (const item of MENUS_APS) set.add(item.codigo);
      } else {
        set.add(m);
      }
    }
    // Se perfil antigo tinha 'estoque' e ainda não usava permissões granulares novas, preserva Galpão 3D marcado
    if (originais.includes('estoque') && !originais.includes('galpao') && !usaGranularAps) {
      set.add('galpao');
    }
    return Array.from(set);
  }

  salvar() {
    this.error = '';
    this.sucesso = '';
    if (!this.form.nome || !this.form.login) {
      this.error = 'Informe nome e login.';
      return;
    }
    if (!this.form.isAdmin && this.menusSelecionados.length === 0) {
      this.error = 'Selecione ao menos um sistema/menu de acesso (ou marque como Administrador Global).';
      return;
    }

    const menusLimpos = Array.from(new Set(this.menusSelecionados));

    if (this.editando) {
      const dto: UsuarioUpdate = {
        nome: this.form.nome,
        login: this.form.login,
        senha: this.senhaAtual || null,
        ativo: this.form.ativo,
        isAdmin: this.form.isAdmin,
        empresaId: this.form.empresaId ?? null,
        menus: menusLimpos
      };
      this.api.updateUsuario(this.editando.id, dto).subscribe({
        next: () => {
          this.sucesso = 'Permissões e dados do usuário atualizados com sucesso.';
          this.editando = null;
          this.load();
        },
        error: (e) => { this.error = mensagemErro(e, 'Erro ao atualizar usuário.'); }
      });
    } else {
      if (!this.form.senha || this.form.senha.length < 4) {
        this.error = 'A senha deve ter ao menos 4 caracteres.';
        return;
      }
      const dto: UsuarioCreate = {
        nome: this.form.nome,
        login: this.form.login,
        senha: this.form.senha,
        ativo: this.form.ativo,
        isAdmin: this.form.isAdmin,
        empresaId: this.form.empresaId ?? null,
        menus: menusLimpos
      };
      this.api.createUsuario(dto).subscribe({
        next: (criado) => {
          this.sucesso = `Usuário "${criado.nome}" criado com sucesso.`;
          this.formNovo = false;
          this.form = this.blank();
          this.menusSelecionados = [];
          this.load();
        },
        error: (e) => { this.error = mensagemErro(e, 'Erro ao criar usuário.'); }
      });
    }
  }

  excluir(u: Usuario) {
    if (!confirm(`Excluir o usuário "${u.nome}"?`)) return;
    this.api.deleteUsuario(u.id).subscribe({
      next: () => { this.sucesso = 'Usuário removido.'; this.load(); },
      error: (e) => { this.error = mensagemErro(e, 'Erro ao excluir usuário.'); }
    });
  }

  // ===== Controle por Sistema e por Menu =====
  sistemasVisiveis(): SistemaPermissao[] {
    if (this.abaSistemaAtiva === 'todos') return this.sistemasPermissao;
    return this.sistemasPermissao.filter(s => s.ambiente === this.abaSistemaAtiva);
  }

  gruposDoSistema(s: SistemaPermissao): { nome: string; itens: MenuItem[] }[] {
    const nomes: string[] = [];
    for (const m of s.menus) {
      if (nomes.indexOf(m.grupo) < 0) nomes.push(m.grupo);
    }
    return nomes.map(nome => ({ nome, itens: s.menus.filter(m => m.grupo === nome) }));
  }

  qtdMenusMarcadosSistema(s: SistemaPermissao): number {
    return s.menus.filter(m => this.temMenu(m.codigo)).length;
  }

  sistemaTotalmenteMarcado(s: SistemaPermissao): boolean {
    return s.menus.length > 0 && this.qtdMenusMarcadosSistema(s) === s.menus.length;
  }

  sistemaParcialmenteMarcado(s: SistemaPermissao): boolean {
    const qtd = this.qtdMenusMarcadosSistema(s);
    return qtd > 0 && qtd < s.menus.length;
  }

  alternarSistemaInteiro(s: SistemaPermissao) {
    if (this.sistemaTotalmenteMarcado(s)) {
      const codigosSistema = new Set(s.menus.map(m => m.codigo));
      this.menusSelecionados = this.menusSelecionados.filter(c => !codigosSistema.has(c));
    } else {
      const set = new Set(this.menusSelecionados);
      for (const m of s.menus) set.add(m.codigo);
      this.menusSelecionados = Array.from(set);
    }
  }

  marcarTodosSistemas() {
    const set = new Set<string>();
    for (const s of this.sistemasPermissao) {
      for (const m of s.menus) set.add(m.codigo);
    }
    this.menusSelecionados = Array.from(set);
  }

  limparTodosSistemas() {
    this.menusSelecionados = [];
  }

  toggleMenu(codigo: string) {
    const i = this.menusSelecionados.indexOf(codigo);
    if (i >= 0) this.menusSelecionados.splice(i, 1);
    else this.menusSelecionados.push(codigo);
  }

  temMenu(codigo: string): boolean {
    return this.menusSelecionados.indexOf(codigo) >= 0;
  }

  menuLabel(codigo: string): string {
    return menuPorCodigo(codigo)?.label ?? codigo;
  }

  resumoSistemasUsuario(u: Usuario): ResumoSistemaUsuario[] {
    if (u.isAdmin) {
      return [
        { ambiente: 'erp', sigla: 'ERP · Total', classeBadge: 'badge-yellow', qtd: MENUS_ERP.length, total: MENUS_ERP.length, dica: 'Acesso completo a todos os menus do Vértice ERP' },
        { ambiente: 'aps', sigla: 'APS · Total', classeBadge: 'badge-blue', qtd: MENUS_APS.length, total: MENUS_APS.length, dica: 'Acesso completo a todos os menus do Vértice APS' },
        { ambiente: 'admin', sigla: 'ADMIN · Total', classeBadge: 'badge-purple', qtd: MENUS_ADMIN.length, total: MENUS_ADMIN.length, dica: 'Acesso completo ao Vértice Admin' }
      ];
    }
    const expandidos = this.normalizarMenusParaEdicao(u.menus || []);
    const set = new Set(expandidos);
    const res: ResumoSistemaUsuario[] = [];

    const erpLiberados = MENUS_ERP.filter(m => set.has(m.codigo));
    if (erpLiberados.length > 0) {
      res.push({
        ambiente: 'erp',
        sigla: `ERP (${erpLiberados.length}/${MENUS_ERP.length})`,
        classeBadge: 'badge-yellow',
        qtd: erpLiberados.length,
        total: MENUS_ERP.length,
        dica: 'Vértice ERP: ' + erpLiberados.map(m => m.label).join(', ')
      });
    }

    const apsLiberados = MENUS_APS.filter(m => set.has(m.codigo));
    if (apsLiberados.length > 0) {
      res.push({
        ambiente: 'aps',
        sigla: `APS (${apsLiberados.length}/${MENUS_APS.length})`,
        classeBadge: 'badge-blue',
        qtd: apsLiberados.length,
        total: MENUS_APS.length,
        dica: 'Vértice APS: ' + apsLiberados.map(m => m.label).join(', ')
      });
    }

    const adminLiberados = MENUS_ADMIN.filter(m => set.has(m.codigo));
    if (adminLiberados.length > 0) {
      res.push({
        ambiente: 'admin',
        sigla: `ADMIN (${adminLiberados.length}/${MENUS_ADMIN.length})`,
        classeBadge: 'badge-purple',
        qtd: adminLiberados.length,
        total: MENUS_ADMIN.length,
        dica: 'Vértice Admin: ' + adminLiberados.map(m => m.label).join(', ')
      });
    }

    return res;
  }

  cancelar() {
    this.formNovo = false;
    this.editando = null;
    this.error = '';
  }

  // ===== Modal da Engrenagem: Empresas =====
  abrirModalEmpresas() {
    this.novaEmpresaTexto = '';
    this.editandoEmpresaIndex = null;
    this.editandoEmpresaTexto = '';
    this.modalEmpresaAberto = true;
  }

  fecharModalEmpresas() {
    this.modalEmpresaAberto = false;
  }

  adicionarEmpresa() {
    const nome = (this.novaEmpresaTexto || '').trim();
    if (!nome) return;
    this.api.addOpcaoCategoria('empresas', nome).subscribe({
      next: nova => {
        this.empresas = [...this.empresas, nova];
        this.form.empresaId = nova.id;
        this.novaEmpresaTexto = '';
      },
      error: e => { this.error = mensagemErro(e, 'Erro ao adicionar empresa.'); }
    });
  }

  iniciarEdicaoEmpresa(i: number) {
    this.editandoEmpresaIndex = i;
    this.editandoEmpresaTexto = this.empresas[i].nome;
  }

  cancelarEdicaoEmpresa() {
    this.editandoEmpresaIndex = null;
    this.editandoEmpresaTexto = '';
  }

  salvarEdicaoEmpresa(i: number) {
    const nome = (this.editandoEmpresaTexto || '').trim();
    if (!nome) { this.cancelarEdicaoEmpresa(); return; }
    const atual = this.empresas[i];
    this.api.updateOpcaoCategoria('empresas', atual.id, nome).subscribe({
      next: upd => {
        this.empresas[i] = upd;
        this.empresas = [...this.empresas];
        this.editandoEmpresaIndex = null;
        this.load();
      },
      error: e => { this.error = mensagemErro(e, 'Erro ao editar empresa.'); }
    });
  }

  removerEmpresa(i: number) {
    const atual = this.empresas[i];
    this.api.deleteOpcaoCategoria('empresas', atual.id).subscribe({
      next: () => {
        this.empresas = this.empresas.filter(x => x.id !== atual.id);
        if (this.form.empresaId === atual.id) {
          this.form.empresaId = null;
        }
        this.load();
      },
      error: e => { this.error = mensagemErro(e, 'Erro ao excluir empresa.'); }
    });
  }
}
