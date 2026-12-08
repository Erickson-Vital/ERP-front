import { Component, Input } from '@angular/core';

/**
 * Ícones de traço (estilo Lucide) desenhados em SVG, no lugar dos emojis.
 * Uso: <app-icone nome="painel" />  — herda a cor do texto (currentColor).
 */
@Component({
  selector: 'app-icone',
  template: `
    <svg [attr.width]="tamanho" [attr.height]="tamanho" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      @switch (nome) {
        @case ('painel') { <rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/> }
        @case ('galpao') { <path d="M3 21V9l9-5 9 5v12"/><path d="M7 21v-8h10v8"/><path d="M7 17h10"/> }
        @case ('clientes') { <circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-7 7-7s7 3 7 7"/><path d="M16 4a4 4 0 0 1 0 8M22 21c0-3-2-5.5-5-6.5"/> }
        @case ('fornecedores') { <path d="M1 4h13v12H1z"/><path d="M14 9h4l4 4v3h-8z"/><circle cx="6" cy="18.5" r="2"/><circle cx="18" cy="18.5" r="2"/> }
        @case ('produtos') { <path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/> }
        @case ('roteiro') { <circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.5 6H15a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h6.5"/> }
        @case ('recurso') { <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/> }
        @case ('bom') { <rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><path d="M6.5 10v4a3 3 0 0 0 3 3H14"/><path d="M14 6.5h3.5"/> }
        @case ('gestao-estoque') { <path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/> }
        @case ('estoque') { <path d="M2 20V8l10-5 10 5v12"/><path d="M6 20v-6h5v6M13 20v-9h5v9"/> }
        @case ('pedidos-venda') { <circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6"/> }
        @case ('pedidos-compra') { <path d="M6 2l-2 4v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6l-2-4z"/><path d="M4 6h16"/><path d="M16 10a4 4 0 0 1-8 0"/> }
        @case ('ordens-producao') { <rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h6M7 17h4"/><circle cx="17" cy="15" r="2"/> }
        @case ('aps') { <rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="M7 14h4M13 17h4"/> }
        @case ('financeiro') { <rect x="2" y="6" width="20" height="14" rx="2"/><path d="M2 10h20"/><path d="M16 15h2"/> }
        @case ('usuarios') { <rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/> }
        @case ('auditoria') { <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/> }
        @case ('busca') { <circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/> }
        @case ('sair') { <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/> }
        @case ('sol') { <circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/> }
        @case ('lua') { <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/> }
        @case ('seta') { <path d="M5 12h14M13 6l6 6-6 6"/> }
        @case ('chevron') { <path d="M9 6l6 6-6 6"/> }
        @case ('alerta') { <path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/> }
        @case ('relogio') { <circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/> }
        @case ('subir') { <path d="M7 17L17 7M9 7h8v8"/> }
        @default { <circle cx="12" cy="12" r="3"/> }
      }
    </svg>
  `,
  styles: [`:host { display: inline-flex; flex-shrink: 0; }`]
})
export class IconeComponent {
  @Input() nome = '';
  @Input() tamanho = 18;
}
