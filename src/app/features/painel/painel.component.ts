import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Dashboard, SerieMensal } from '../../core/models';
import { IconeComponent } from '../../shared/icone.component';

@Component({
  selector: 'app-painel',
  imports: [CommonModule, RouterLink, IconeComponent],
  templateUrl: './painel.component.html',
  styleUrl: './painel.component.css'
})
export class PainelComponent implements OnInit, OnDestroy {
  d: Dashboard | null = null;
  loading = true;
  error = '';

  /** 0 → 1 durante a contagem animada dos números. */
  progresso = 0;
  serie: 'vendas' | 'compras' = 'vendas';
  private raf = 0;

  constructor(private api: ApiService, private auth: AuthService) {}

  ngOnInit() { this.load(); }

  ngOnDestroy() { cancelAnimationFrame(this.raf); }

  load() {
    this.loading = true;
    this.api.getDashboard().subscribe({
      next: (d) => { this.d = d; this.loading = false; this.animarNumeros(); },
      error: () => { this.error = 'Erro ao carregar indicadores.'; this.loading = false; }
    });
  }

  private animarNumeros() {
    const reduzir = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduzir) { this.progresso = 1; return; }
    const inicio = performance.now();
    const passo = (agora: number) => {
      const t = Math.min(1, (agora - inicio) / 1300);
      this.progresso = 1 - Math.pow(1 - t, 3);
      if (t < 1) this.raf = requestAnimationFrame(passo);
    };
    this.raf = requestAnimationFrame(passo);
  }

  /** Valor em contagem (sobe de 0 até o valor real). */
  n(valor: number | undefined | null): number {
    return (valor ?? 0) * this.progresso;
  }

  get saudacao(): string {
    const h = new Date().getHours();
    return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  }

  get primeiroNome(): string {
    return (this.auth.sessaoAtual?.nome || '').split(' ')[0];
  }

  get pontos(): SerieMensal[] {
    return (this.serie === 'vendas' ? this.d?.vendasPorMes : this.d?.comprasPorMes) ?? [];
  }

  get totalSerie(): number {
    return this.pontos.reduce((s, p) => s + p.valor, 0);
  }

  altura(valor: number): number {
    const max = Math.max(1, ...this.pontos.map(p => p.valor));
    return valor <= 0 ? 0 : Math.max(3, (valor / max) * 100);
  }

  /** Valor curto para cima das barras: 12,4 mil / 1,2 mi. */
  curto(v: number): string {
    if (v >= 1_000_000) return (v / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi';
    if (v >= 1_000) return (v / 1_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
    return v.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
  }

  pct(parte: number, total: number): number {
    return total > 0 ? Math.min(100, (parte / total) * 100) : 0;
  }
}
