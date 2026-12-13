import { Injectable } from '@angular/core';
import { Sessao } from './models';
import { AmbienteVertice, MENUS_ADMIN, MENUS_APS, MENUS_ERP, MenuItem } from './menus';

const CHAVE = 'erp_sessao';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private sessao: Sessao | null = null;

  constructor() {
    this.restaurar();
  }

  /** Salva a sessão no localStorage (persiste ao recarregar a página). */
  salvarSessao(s: Sessao) {
    this.sessao = s;
    try { localStorage.setItem(CHAVE, JSON.stringify(s)); } catch {}
  }

  restaurar() {
    try {
      const raw = localStorage.getItem(CHAVE);
      const s = raw ? JSON.parse(raw) : null;
      const valida = s && typeof s.token === 'string' && s.token.length > 0
        && Array.isArray(s.menus) && typeof s.isAdmin === 'boolean';
      this.sessao = valida ? s : null;
      if (!valida && raw) localStorage.removeItem(CHAVE);
    } catch { this.sessao = null; }
  }

  limpar() {
    this.sessao = null;
    try { localStorage.removeItem(CHAVE); } catch {}
  }

  get token(): string | null { return this.sessao?.token ?? null; }
  get sessaoAtual(): Sessao | null { return this.sessao; }
  get autenticado(): boolean { return !!this.sessao?.token; }
  get isAdmin(): boolean { return !!this.sessao?.isAdmin; }

  /**
   * Verifica se o usuário logado possui permissão para um menu específico.
   * Mantém retrocompatibilidade com códigos legados ('aps', 'processos', 'estoque'->'galpao').
   */
  temAcesso(menu: string): boolean {
    if (!this.sessao) return false;
    if (this.sessao.isAdmin) return true;

    const lista = this.sessao.menus || [];
    if (lista.indexOf(menu) >= 0) return true;

    // Compatibilidade legada: 'processos' equivale a 'roteiro'
    if (menu === 'roteiro' && lista.indexOf('processos') >= 0) return true;

    // Compatibilidade legada: perfis antigos sem códigos granulares liberavam 'galpao' via 'estoque'
    const usaPermissaoGranularErp = lista.indexOf('galpao') >= 0;
    if (menu === 'galpao' && !usaPermissaoGranularErp && lista.indexOf('estoque') >= 0 && !lista.some(m => m.startsWith('aps-'))) {
      return true;
    }

    // Compatibilidade APS: 'aps' legado libera todos os menus 'aps-*', e qualquer 'aps-*' habilita o ambiente 'aps'
    if (menu === 'aps') {
      return lista.some(m => m === 'aps' || m.startsWith('aps-'));
    }
    if (menu.startsWith('aps-') && lista.indexOf('aps') >= 0) {
      return true;
    }

    return false;
  }

  /** Verifica se o usuário tem acesso a pelo menos um menu do ambiente informado. */
  podeAcessarAmbiente(ambiente: AmbienteVertice): boolean {
    if (!this.sessao) return false;
    if (this.sessao.isAdmin) return true;
    return this.catalogoAmbiente(ambiente).some(m => this.temAcesso(m.permissao ?? m.codigo));
  }

  /** Retorna a primeira rota permitida dentro do ambiente informado. */
  primeiraRotaAmbiente(ambiente: AmbienteVertice): string {
    const catalogo = this.catalogoAmbiente(ambiente);
    const primeiro = catalogo.find(m => this.temAcesso(m.permissao ?? m.codigo));
    if (primeiro) return primeiro.route;
    if (ambiente === 'aps') return '/aps/cockpit';
    if (ambiente === 'admin') return '/usuarios';
    return '/painel';
  }

  private catalogoAmbiente(ambiente: AmbienteVertice): MenuItem[] {
    if (ambiente === 'aps') return MENUS_APS;
    if (ambiente === 'admin') return MENUS_ADMIN;
    return MENUS_ERP;
  }
}
