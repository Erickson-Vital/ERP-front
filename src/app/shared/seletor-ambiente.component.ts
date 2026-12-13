import { Component, EventEmitter, Input, Output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AmbienteVertice } from '../core/menus';
import { IconeComponent } from './icone.component';

@Component({
  selector: 'app-seletor-ambiente',
  standalone: true,
  imports: [IconeComponent, RouterLink],
  template: `
    <div class="env-wrap" [class.recolhido]="recolhido" [class.compacto]="compacto" role="navigation" aria-label="Seletor de ambiente Vértice">
      @if (!recolhido && !compacto) {
        <div class="env-topo-row">
          <span class="env-rotulo eyebrow">AMBIENTES</span>
          <a routerLink="/portal" class="env-link-portal" title="Voltar ao Portal de Acesso 3D Vértice">
            <app-icone nome="portal" [tamanho]="12" dica="Portal 3D" />
            <span>Portal 3D</span>
          </a>
        </div>
      } @else if (recolhido) {
        <a routerLink="/portal" class="env-card env-portal-mini" title="Voltar ao Portal de Acesso 3D Vértice">
          <span class="env-icone"><app-icone nome="portal" [tamanho]="17" dica="Portal 3D" /></span>
        </a>
      }

      <div class="env-lista">
        <!-- VÉRTICE ERP -->
        <button
          type="button"
          class="env-card env-erp"
          [class.ativo]="ambienteAtivo === 'erp'"
          [class.bloqueado]="!podeAcessarErp"
          [disabled]="!podeAcessarErp"
          [title]="podeAcessarErp ? 'Alternar para Vértice ERP — Gestão empresarial e operacional' : 'Seu perfil não possui menus liberados no Vértice ERP'"
          (click)="selecionar('erp')"
        >
          <span class="env-icone">
            <app-icone nome="erp-env" [tamanho]="recolhido ? 18 : 16" dica="Vértice ERP" />
          </span>
          @if (!recolhido) {
            <span class="env-texto">
              <span class="env-linha-titulo">
                <strong>VÉRTICE ERP</strong>
                @if (!podeAcessarErp) {
                  <app-icone nome="cadeado" [tamanho]="12" dica="Sem permissão" />
                } @else if (ambienteAtivo === 'erp') {
                  <span class="env-status"><i class="env-ponto"></i>Ativo</span>
                }
              </span>
              @if (!compacto) {
                <small>Gestão e operações</small>
              }
            </span>
          }
        </button>

        <!-- VÉRTICE APS -->
        <button
          type="button"
          class="env-card env-aps"
          [class.ativo]="ambienteAtivo === 'aps'"
          [class.bloqueado]="!podeAcessarAps"
          [disabled]="!podeAcessarAps"
          [title]="podeAcessarAps ? 'Alternar para Vértice APS — Planejamento e programação da produção' : 'Seu perfil não possui permissão de acesso ao Vértice APS'"
          (click)="selecionar('aps')"
        >
          <span class="env-icone">
            <app-icone nome="aps-env" [tamanho]="recolhido ? 18 : 16" dica="Vértice APS" />
          </span>
          @if (!recolhido) {
            <span class="env-texto">
              <span class="env-linha-titulo">
                <strong>VÉRTICE APS</strong>
                @if (!podeAcessarAps) {
                  <app-icone nome="cadeado" [tamanho]="12" dica="Sem permissão" />
                } @else if (ambienteAtivo === 'aps') {
                  <span class="env-status"><i class="env-ponto"></i>Ativo</span>
                }
              </span>
              @if (!compacto) {
                <small>Planejamento industrial</small>
              }
            </span>
          }
        </button>

        <!-- VÉRTICE ADMIN -->
        <button
          type="button"
          class="env-card env-admin"
          [class.ativo]="ambienteAtivo === 'admin'"
          [class.bloqueado]="!podeAcessarAdmin"
          [disabled]="!podeAcessarAdmin"
          [title]="podeAcessarAdmin ? 'Alternar para Vértice Admin — Usuários, permissões e segurança' : 'Acesso restrito a perfis administrativos'"
          (click)="selecionar('admin')"
        >
          <span class="env-icone">
            <app-icone nome="admin-env" [tamanho]="recolhido ? 18 : 16" dica="Vértice Admin" />
          </span>
          @if (!recolhido) {
            <span class="env-texto">
              <span class="env-linha-titulo">
                <strong>VÉRTICE ADMIN</strong>
                @if (!podeAcessarAdmin) {
                  <app-icone nome="cadeado" [tamanho]="12" dica="Sem permissão" />
                } @else if (ambienteAtivo === 'admin') {
                  <span class="env-status"><i class="env-ponto"></i>Ativo</span>
                }
              </span>
              @if (!compacto) {
                <small>Usuários e segurança</small>
              }
            </span>
          }
        </button>
      </div>
    </div>
  `,
  styles: [`
    .env-wrap { padding: 2px 12px 10px; border-bottom: 1px solid var(--line); }
    .env-topo-row { display: flex; align-items: center; justify-content: space-between; padding: 0 4px 6px; }
    .env-rotulo { font-size: 9.5px; opacity: 0.85; }
    .env-link-portal { display: inline-flex; align-items: center; gap: 4px; font: 600 10.5px var(--font); color: var(--acc); text-decoration: none; padding: 2px 7px; border-radius: 999px; background: var(--acc-soft); }
    .env-link-portal:hover { filter: brightness(1.08); }
    .env-portal-mini { margin-bottom: 6px; text-decoration: none; }
    .env-lista { display: flex; flex-direction: column; gap: 5px; }
    .env-card { position: relative; display: flex; align-items: center; gap: 9px; width: 100%; padding: 7px 9px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface-2); color: var(--text); text-align: left; font-family: inherit; cursor: pointer; transition: border-color 0.2s, background 0.2s, transform 0.16s, box-shadow 0.2s; }
    .env-card:hover:not(:disabled) { border-color: var(--line-2); background: var(--surface-3); transform: translateY(-1px); }
    .env-card.bloqueado { opacity: 0.45; cursor: not-allowed; }
    .env-icone { width: 30px; height: 30px; border-radius: 8px; display: grid; place-items: center; flex-shrink: 0; background: var(--surface-3); color: var(--muted); transition: background 0.2s, color 0.2s; }
    .env-erp.ativo { border-color: rgba(245, 185, 21, 0.65); background: linear-gradient(135deg, rgba(245, 185, 21, 0.16), var(--surface)); }
    .env-erp.ativo .env-icone { background: #f5b915; color: #141414; }
    .env-aps.ativo { border-color: rgba(14, 165, 233, 0.6); background: linear-gradient(135deg, rgba(14, 165, 233, 0.2), var(--surface)); }
    .env-aps.ativo .env-icone { background: #22d3ee; color: #041220; }
    .env-admin.ativo { border-color: rgba(59, 130, 246, 0.6); background: linear-gradient(135deg, rgba(59, 130, 246, 0.18), var(--surface)); }
    .env-admin.ativo .env-icone { background: #1e293b; color: #f5b915; }
    .env-texto { display: flex; flex-direction: column; gap: 1px; min-width: 0; flex: 1; }
    .env-linha-titulo { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
    .env-linha-titulo strong { font-size: 11.5px; letter-spacing: 0.04em; }
    .env-texto small { font-size: 10.5px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .env-status { display: inline-flex; align-items: center; gap: 4px; font: 700 9px var(--mono); text-transform: uppercase; padding: 2px 6px; border-radius: 999px; background: var(--acc-soft); color: var(--acc); }
    .env-ponto { width: 5px; height: 5px; border-radius: 50%; background: currentColor; display: inline-block; }
    .env-wrap.recolhido { padding: 4px 10px 10px; }
    .env-wrap.recolhido .env-card { justify-content: center; padding: 6px; }
    .env-wrap.compacto { padding: 8px 14px; border-bottom: 1px solid var(--line); }
    .env-wrap.compacto .env-lista { flex-direction: row; flex-wrap: wrap; }
    .env-wrap.compacto .env-card { padding: 6px 9px; flex: 1; min-width: 120px; }
  `]
})
export class SeletorAmbienteComponent {
  @Input() ambienteAtivo: AmbienteVertice = 'erp';
  @Input() recolhido = false;
  @Input() compacto = false;
  @Input() podeAcessarErp = true;
  @Input() podeAcessarAps = true;
  @Input() podeAcessarAdmin = false;
  @Output() trocar = new EventEmitter<AmbienteVertice>();

  selecionar(alvo: AmbienteVertice) {
    if (alvo === 'aps' && !this.podeAcessarAps) return;
    if (alvo === 'erp' && !this.podeAcessarErp) return;
    if (alvo === 'admin' && !this.podeAcessarAdmin) return;
    this.trocar.emit(alvo);
  }
}
