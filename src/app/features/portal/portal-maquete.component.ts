import {
  AfterViewInit,
  Component,
  ElementRef,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  ViewChild
} from '@angular/core';
import { AmbienteVertice } from '../../core/menus';
import type { ControladorMaquete3D } from './portal-cenas-3d';

@Component({
  selector: 'app-portal-maquete',
  standalone: true,
  styleUrl: './portal-maquete.component.css',
  template: `
    <div class="maquete-palco" [attr.data-tipo]="tipo" [class.ativa]="ativo">
      <div class="maquete-aura" aria-hidden="true"></div>

      @if (!modoFallback) {
        <canvas #canvas3d class="maquete-canvas" [class.pronto]="cenaPronta" aria-hidden="true"></canvas>
      }

      <!-- Fallback 3D em camadas SVG + CSS preserve-3d caso WebGL não esteja disponível -->
      @if (modoFallback || !cenaPronta) {
        <div class="maquete-fallback" [class.oculto]="cenaPronta && !modoFallback" aria-hidden="true">
          @switch (tipo) {
            @case ('erp') {
              <svg viewBox="0 0 320 210" class="fb-svg">
                <polygon points="160,185 38,125 160,68 282,125" fill="#e2e8f0" stroke="#f5b915" stroke-width="3" />
                <g class="fb-camada-fundo">
                  <polygon points="88,122 88,68 142,42 142,96" fill="#ffffff" stroke="#cbd5e1" />
                  <polygon points="142,42 190,65 190,118 142,96" fill="#f1f5f9" stroke="#cbd5e1" />
                  <rect x="202" y="66" width="44" height="54" rx="3" fill="#1e293b" />
                  <rect x="206" y="73" width="15" height="12" fill="#d69e5c" />
                  <rect x="226" y="73" width="15" height="12" fill="#eab308" />
                  <rect x="206" y="92" width="15" height="12" fill="#eab308" />
                  <rect x="226" y="92" width="15" height="12" fill="#d69e5c" />
                </g>
                <g class="fb-esteira">
                  <polygon points="118,122 198,122 210,132 130,132" fill="#27272a" />
                  <rect class="fb-caixa-mov" x="134" y="109" width="16" height="13" rx="2" fill="#f5b915" />
                  <rect class="fb-caixa-mov2" x="168" y="109" width="16" height="13" rx="2" fill="#d69e5c" />
                </g>
                <g class="fb-empilhadeira">
                  <rect x="144" y="142" width="32" height="18" rx="4" fill="#f5b915" stroke="#18181b" stroke-width="1.5" />
                  <rect x="148" y="128" width="18" height="15" rx="2" fill="none" stroke="#18181b" stroke-width="2" />
                  <rect x="131" y="145" width="12" height="11" rx="1.5" fill="#d69e5c" />
                  <circle cx="151" cy="161" r="4.5" fill="#18181b" />
                  <circle cx="169" cy="161" r="4.5" fill="#18181b" />
                </g>
              </svg>
            }
            @case ('aps') {
              <svg viewBox="0 0 320 210" class="fb-svg">
                <polygon points="160,185 38,125 160,68 282,125" fill="#0f213a" stroke="#22d3ee" stroke-width="2.5" />
                <line class="fb-fluxo" x1="88" y1="125" x2="232" y2="125" stroke="#22d3ee" stroke-width="2" stroke-dasharray="6 5" />
                <g class="fb-holo">
                  <rect x="64" y="42" width="68" height="40" rx="5" fill="rgba(14,165,233,0.22)" stroke="#38bdf8" />
                  <rect x="72" y="51" width="34" height="5" rx="2" fill="#22d3ee" />
                  <rect x="82" y="61" width="40" height="5" rx="2" fill="#38bdf8" />
                  <rect x="70" y="71" width="26" height="5" rx="2" fill="#22d3ee" />
                </g>
                <g class="fb-cnc">
                  <rect x="92" y="96" width="46" height="34" rx="4" fill="#e2e8f0" />
                  <rect x="98" y="103" width="24" height="14" rx="2" fill="#0284c7" />
                </g>
                <g class="fb-robo">
                  <circle cx="164" cy="134" r="12" fill="#1e3a5f" stroke="#22d3ee" stroke-width="2" />
                  <path d="M164 130 L164 102 L186 92" fill="none" stroke="#e2e8f0" stroke-width="6" stroke-linecap="round" />
                  <circle cx="164" cy="102" r="4" fill="#22d3ee" />
                </g>
                <g class="fb-engrenagem">
                  <circle cx="222" cy="122" r="16" fill="none" stroke="#22d3ee" stroke-width="5" stroke-dasharray="7 4" />
                  <circle cx="222" cy="122" r="6" fill="#0ea5e9" />
                </g>
              </svg>
            }
            @case ('admin') {
              <svg viewBox="0 0 320 210" class="fb-svg">
                <polygon points="160,185 38,125 160,68 282,125" fill="#1e293b" stroke="#94a3b8" stroke-width="2.5" />
                <line class="fb-fluxo" x1="95" y1="138" x2="215" y2="115" stroke="#60a5fa" stroke-width="2" stroke-dasharray="5 5" />
                <g class="fb-console">
                  <rect x="116" y="54" width="84" height="54" rx="6" fill="#0f172a" stroke="#cbd5e1" stroke-width="2" />
                  <rect x="126" y="66" width="16" height="7" rx="3" fill="#f5b915" />
                  <rect x="148" y="67" width="40" height="5" rx="2" fill="#94a3b8" />
                  <rect x="126" y="81" width="16" height="7" rx="3" fill="#3b82f6" />
                  <rect x="148" y="82" width="34" height="5" rx="2" fill="#94a3b8" />
                </g>
                <g class="fb-escudo">
                  <path d="M226 78 L248 86 L246 112 Q238 128 226 136 Q214 128 206 112 L204 86 Z" fill="#1d4ed8" stroke="#e2e8f0" stroke-width="2" />
                  <polyline points="218,108 224,114 236,100" fill="none" stroke="#f5b915" stroke-width="3.5" stroke-linecap="round" />
                </g>
                <g class="fb-cadeado">
                  <path class="fb-arco-cad" d="M151 132 V122 A9 9 0 0 1 169 122 V132" fill="none" stroke="#f5b915" stroke-width="4" stroke-linecap="round" />
                  <rect x="145" y="132" width="30" height="24" rx="4" fill="#e2e8f0" />
                  <circle cx="160" cy="143" r="3" fill="#0f172a" />
                </g>
                <g class="fb-avatar">
                  <circle cx="92" cy="122" r="8" fill="#e2e8f0" />
                  <path d="M78 144 C78 134 106 134 106 144 Z" fill="#f5b915" />
                </g>
              </svg>
            }
          }
        </div>
      }
    </div>
  `
})
export class PortalMaqueteComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input({ required: true }) tipo!: AmbienteVertice;
  @Input() ativo = false;
  @Input() mx = 0;
  @Input() my = 0;
  @Input() atrasoMs = 0;

  @ViewChild('canvas3d') canvasRef?: ElementRef<HTMLCanvasElement>;

  cenaPronta = false;
  modoFallback = false;

  private controlador?: ControladorMaquete3D;
  private resizeObs?: ResizeObserver;
  private timerInit?: ReturnType<typeof setTimeout>;
  private destruido = false;

  constructor(private zone: NgZone) {}

  ngAfterViewInit() {
    this.timerInit = setTimeout(() => this.inicializar3D(), this.atrasoMs);
  }

  ngOnChanges(changes: SimpleChanges) {
    if (this.controlador && (changes['ativo'] || changes['mx'] || changes['my'])) {
      this.controlador.definirInteracao(this.ativo, this.mx, this.my);
    }
  }

  ngOnDestroy() {
    this.destruido = true;
    if (this.timerInit) clearTimeout(this.timerInit);
    this.resizeObs?.disconnect();
    this.controlador?.destruir();
  }

  private async inicializar3D() {
    if (this.destruido || typeof window === 'undefined') return;
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas || !this.suportaWebGL()) {
      this.modoFallback = true;
      return;
    }

    const reduzirMovimento = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    try {
      const mod = await import('./portal-cenas-3d');
      if (this.destruido) return;

      this.zone.runOutsideAngular(() => {
        this.controlador = mod.montarMaquetePortal3D(canvas, this.tipo, reduzirMovimento);
        if (this.ativo) {
          this.controlador.definirInteracao(true, this.mx, this.my);
        }

        if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
          this.resizeObs = new ResizeObserver(entries => {
            const box = entries[0]?.contentRect;
            if (box && box.width > 0 && box.height > 0) {
              this.controlador?.redimensionar(box.width, box.height);
            }
          });
          this.resizeObs.observe(canvas.parentElement);
        }
      });

      this.cenaPronta = true;
    } catch {
      this.modoFallback = true;
    }
  }

  private suportaWebGL(): boolean {
    try {
      const c = document.createElement('canvas');
      return !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch {
      return false;
    }
  }
}
