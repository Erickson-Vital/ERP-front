import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { ApiService } from '../../core/api.service';
import { AmbienteVertice } from '../../core/menus';
import { IconeComponent } from '../../shared/icone.component';
import { PortalMaqueteComponent } from './portal-maquete.component';

export interface CardPortalAmbiente {
  ambiente: AmbienteVertice;
  tag: string;
  titulo: string;
  descricao: string;
  cta: string;
  icone: string;
  destaques: string[];
  atraso3d: number;
}

interface EstadoTiltCard {
  ativo: boolean;
  rx: number;
  ry: number;
  mx: number;
  my: number;
  spotX: number;
  spotY: number;
}

@Component({
  selector: 'app-portal',
  standalone: true,
  imports: [CommonModule, IconeComponent, PortalMaqueteComponent],
  templateUrl: './portal.component.html',
  styleUrl: './portal.component.css'
})
export class PortalComponent implements OnInit, OnDestroy {
  usuarioNome = '';
  empresaNome = '';
  isAdmin = false;

  acessando: AmbienteVertice | null = null;
  avisoPermissao = '';
  ambienteNegado: AmbienteVertice | null = null;

  cards: CardPortalAmbiente[] = [
    {
      ambiente: 'erp',
      tag: 'OPERAÇÃO & GESTÃO',
      titulo: 'VÉRTICE ERP',
      descricao: 'Gestão empresarial e operações industriais.',
      cta: 'ACESSAR ERP',
      icone: 'erp-env',
      destaques: ['Cadastros & BOM', 'Comercial & Compras', 'Estoque, OPs & Galpão 3D'],
      atraso3d: 0
    },
    {
      ambiente: 'aps',
      tag: 'FÁBRICA INTELIGENTE',
      titulo: 'VÉRTICE APS',
      descricao: 'Planejamento, programação e otimização industrial.',
      cta: 'ACESSAR APS',
      icone: 'aps-env',
      destaques: ['Cockpit & Produção 3D', 'Gantt & Sequenciamento', 'Capacidade, Gargalos & Simulação'],
      atraso3d: 90
    },
    {
      ambiente: 'admin',
      tag: 'GOVERNANÇA & SEGURANÇA',
      titulo: 'VÉRTICE ADMIN',
      descricao: 'Gerenciamento de usuários, permissões por sistema/menu e auditoria.',
      cta: 'ACESSAR ADMIN',
      icone: 'admin-env',
      destaques: ['Usuários & Empresas', 'Acessos por Sistema e Menu', 'Auditoria & Rastreabilidade'],
      atraso3d: 180
    }
  ];

  tilts: Record<AmbienteVertice, EstadoTiltCard> = {
    erp: this.tiltInicial(),
    aps: this.tiltInicial(),
    admin: this.tiltInicial()
  };

  private reduzirMovimento = false;
  private timerNavegacao?: ReturnType<typeof setTimeout>;

  constructor(
    private auth: AuthService,
    private api: ApiService,
    private router: Router
  ) {}

  ngOnInit() {
    const s = this.auth.sessaoAtual;
    if (s) {
      this.usuarioNome = s.nome;
      this.empresaNome = s.empresaNome || 'Empresa Padrão';
      this.isAdmin = s.isAdmin;
    }
    if (typeof window !== 'undefined') {
      this.reduzirMovimento = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    }
  }

  ngOnDestroy() {
    if (this.timerNavegacao) clearTimeout(this.timerNavegacao);
  }

  private tiltInicial(): EstadoTiltCard {
    return { ativo: false, rx: 0, ry: 0, mx: 0, my: 0, spotX: 50, spotY: 35 };
  }

  temPermissao(amb: AmbienteVertice): boolean {
    return this.auth.podeAcessarAmbiente(amb);
  }

  onCardEnter(amb: AmbienteVertice) {
    this.tilts[amb].ativo = true;
  }

  onCardMove(amb: AmbienteVertice, ev: MouseEvent) {
    const el = ev.currentTarget as HTMLElement | null;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (ev.clientX - rect.left) / Math.max(1, rect.width)));
    const py = Math.max(0, Math.min(1, (ev.clientY - rect.top) / Math.max(1, rect.height)));

    const nx = (px - 0.5) * 2; // -1 a 1
    const ny = (py - 0.5) * 2; // -1 a 1

    const t = this.tilts[amb];
    t.ativo = true;
    t.spotX = Math.round(px * 100);
    t.spotY = Math.round(py * 100);
    t.mx = nx;
    t.my = ny;

    if (this.reduzirMovimento) {
      t.rx = 0;
      t.ry = 0;
      return;
    }

    t.ry = +(nx * 6.5).toFixed(2);
    t.rx = +(-ny * 5.5).toFixed(2);
  }

  onCardLeave(amb: AmbienteVertice) {
    this.tilts[amb] = this.tiltInicial();
  }

  onCardTouch(amb: AmbienteVertice) {
    const jaAtivo = this.tilts[amb].ativo;
    (Object.keys(this.tilts) as AmbienteVertice[]).forEach(k => {
      this.tilts[k].ativo = k === amb ? !jaAtivo : false;
    });
  }

  estiloCard3D(amb: AmbienteVertice): Record<string, string> {
    const t = this.tilts[amb];
    const elev = t.ativo && !this.reduzirMovimento ? -8 : 0;
    const sombraX = (-t.ry * 1.6).toFixed(1);
    const sombraY = (22 + Math.abs(t.rx) * 1.3).toFixed(1);
    return {
      transform: `perspective(1200px) translateY(${elev}px) rotateX(${t.rx}deg) rotateY(${t.ry}deg)`,
      '--spot-x': `${t.spotX}%`,
      '--spot-y': `${t.spotY}%`,
      '--sh-x': `${sombraX}px`,
      '--sh-y': `${sombraY}px`
    };
  }

  acessarAmbiente(card: CardPortalAmbiente) {
    if (this.acessando) return;
    this.avisoPermissao = '';
    this.ambienteNegado = null;

    if (!this.temPermissao(card.ambiente)) {
      this.ambienteNegado = card.ambiente;
      this.avisoPermissao =
        card.ambiente === 'admin'
          ? 'Acesso restrito: o ambiente VÉRTICE ADMIN exige permissões administrativas (Usuários e Acessos ou Auditoria). Solicite a liberação ao administrador.'
          : `Acesso não autorizado: seu perfil atual não possui menus liberados no ambiente ${card.titulo}. Solicite permissão ao administrador do sistema.`;
      return;
    }

    this.acessando = card.ambiente;
    const destino = this.resolverRotaDestino(card.ambiente);

    this.timerNavegacao = setTimeout(() => {
      this.router.navigateByUrl(destino);
    }, 320);
  }

  private resolverRotaDestino(amb: AmbienteVertice): string {
    try {
      const chave =
        amb === 'aps'
          ? 'vertice_ultima_rota_aps'
          : amb === 'admin'
            ? 'vertice_ultima_rota_admin'
            : 'vertice_ultima_rota_erp';
      const salva = sessionStorage.getItem(chave);
      if (salva && this.rotaPertenceAoAmbiente(salva, amb)) {
        return salva;
      }
    } catch {}
    return this.auth.primeiraRotaAmbiente(amb);
  }

  private rotaPertenceAoAmbiente(url: string, amb: AmbienteVertice): boolean {
    const limpa = url.split('?')[0];
    if (limpa.startsWith('/login') || limpa.startsWith('/portal')) return false;
    if (amb === 'aps') return limpa === '/aps' || limpa.startsWith('/aps/');
    if (amb === 'admin') return limpa.startsWith('/usuarios') || limpa.startsWith('/auditoria');
    return !limpa.startsWith('/aps') && !limpa.startsWith('/usuarios') && !limpa.startsWith('/auditoria');
  }

  fecharAviso() {
    this.avisoPermissao = '';
    this.ambienteNegado = null;
  }

  sair() {
    this.api.logout().subscribe({ next: () => {}, error: () => {} });
    this.auth.limpar();
    this.router.navigate(['/login']);
  }
}
