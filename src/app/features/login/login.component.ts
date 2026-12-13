import { Component } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { mensagemErro } from '../../core/error-util';

@Component({
    selector: 'app-login',
    imports: [FormsModule],
    templateUrl: './login.component.html',
    styleUrl: './login.component.css'
})
export class LoginComponent {
  login = '';
  senha = '';
  carregando = false;
  error = '';
  mostrarSenha = false;
  ano = new Date().getFullYear();

  constructor(private api: ApiService, private auth: AuthService, private router: Router, private route: ActivatedRoute) {}

  entrar() {
    this.error = '';
    if (!this.login || !this.senha) {
      this.error = 'Informe login e senha.';
      return;
    }

    this.carregando = true;
    this.api.login(this.login.trim(), this.senha).subscribe({
      next: (s) => {
        this.auth.salvarSessao(s);
        this.carregando = false;
        const redirect = this.redirectSeguro(this.route.snapshot.queryParams['redirect']);
        const destino = redirect ?? '/portal';
        this.router.navigateByUrl(destino);
      },
      error: (e) => {
        this.carregando = false;
        this.error = mensagemErro(e, 'Não foi possível entrar.');
      }
    });
  }

  /**
   * Só aceita caminhos internos do próprio sistema (ex.: "/clientes").
   * Bloqueia URLs externas ("https://...", "//site.com", "/\site.com") e
   * "javascript:", para o link de login não virar ponte para phishing.
   */
  private redirectSeguro(valor: unknown): string | null {
    if (typeof valor !== 'string' || valor.length > 500) return null;
    if (!/^\/[A-Za-z0-9\-_/?=&%.]*$/.test(valor)) return null;
    if (valor.startsWith('//') || valor.startsWith('/login')) return null;
    return valor;
  }

  private rotaInicial(isAdmin: boolean, menus: string[]): string {
    const ordem = ['painel', 'estoque', 'pedidos-venda', 'pedidos-compra', 'ordens-producao', 'clientes', 'fornecedores', 'produtos', 'roteiro', 'bom', 'gestao-estoque', 'financeiro', 'aps', 'usuarios', 'auditoria'];
    for (const m of ordem) {
      const temRoteiroLegado = m === 'roteiro' && menus.indexOf('processos') >= 0;
      if (isAdmin || menus.indexOf(m) >= 0 || temRoteiroLegado) {
        return m === 'aps' ? '/aps/cockpit' : '/' + m;
      }
    }
    return '/painel';
  }
}
