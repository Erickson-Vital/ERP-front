import { Injectable } from '@angular/core';
import { CanActivate, Router, ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { AuthService } from './auth.service';
import { codigoMenuSecaoAps } from './menus';

/** Bloqueia rotas para quem não está logado ou não tem acesso ao sistema/menu da rota. */
@Injectable({ providedIn: 'root' })
export class AuthGuard implements CanActivate {
  constructor(private auth: AuthService, private router: Router) {}

  canActivate(route: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean {
    if (!this.auth.autenticado) {
      const queryParams = state.url && state.url !== '/portal' && state.url !== '/'
        ? { redirect: state.url }
        : undefined;
      this.router.navigate(['/login'], { queryParams });
      return false;
    }

    let menu = route.data?.['menu'] as string | undefined;
    const secaoAps = route.params?.['secao'] as string | undefined;
    if (menu === 'aps-dinamico' && secaoAps) {
      menu = codigoMenuSecaoAps(secaoAps);
    }

    if (menu && !this.auth.temAcesso(menu)) {
      this.router.navigate(['/portal']);
      return false;
    }

    return true;
  }
}
