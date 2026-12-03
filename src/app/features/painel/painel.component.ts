import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { Dashboard, SerieMensal } from '../../core/models';
import { IconeComponent } from '../../shared/icone.component';

interface Grafico {
  linhaVendas: string;
  areaVendas: string;
  linhaCompras: string;
  areaCompras: string;
  pontos: { x: number; yv: number; yc: number; mes: string; vendas: number; compras: number }[];
  guias: { y: number; valor: number }[];
}

const L = 640, A = 230, TOPO = 16, BASE = 200;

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
  progresso = 0;
  grafico: Grafico | null = null;
  ponto = -1;
  readonly largura = L;
  readonly altura = A;
  private raf = 0;

  constructor(private api: ApiService, private auth: AuthService) {}

  ngOnInit() { this.load(); }
  ngOnDestroy() { cancelAnimationFrame(this.raf); }

  load() {
    this.loading = true;
    this.api.getDashboard().subscribe({
      next: (d) => {
        this.d = d;
        this.grafico = this.montarGrafico(d.vendasPorMes ?? [], d.comprasPorMes ?? []);
        this.loading = false;
        this.animarNumeros();
      },
      error: () => { this.error = 'Erro ao carregar indicadores.'; this.loading = false; }
    });
  }

  private animarNumeros() {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { this.progresso = 1; return; }
    const inicio = performance.now();
    const passo = (agora: number) => {
      const t = Math.min(1, (agora - inicio) / 1200);
      this.progresso = 1 - Math.pow(1 - t, 3);
      if (t < 1) this.raf = requestAnimationFrame(passo);
    };
    this.raf = requestAnimationFrame(passo);
  }

  n(valor: number | undefined | null): number { return (valor ?? 0) * this.progresso; }

  get saudacao(): string {
    const h = new Date().getHours();
    return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  }

  get primeiroNome(): string { return (this.auth.sessaoAtual?.nome || '').split(' ')[0]; }

  get hoje(): Date { return new Date(); }

  // ---------- Rosca de pedidos ----------
  get totalPedidos(): number { return (this.d?.vendas.pedidosAbertos ?? 0) + (this.d?.vendas.pedidosFaturados ?? 0); }
  get pctFaturados(): number {
    const t = this.totalPedidos;
    return t > 0 ? ((this.d?.vendas.pedidosFaturados ?? 0) / t) * 100 : 0;
  }

  pct(parte: number, total: number): number { return total > 0 ? Math.min(100, (parte / total) * 100) : 0; }

  // ---------- Gráfico de linhas (SVG) ----------
  private montarGrafico(vendas: SerieMensal[], compras: SerieMensal[]): Grafico | null {
    const meses = vendas.length ? vendas.map(v => v.mes) : compras.map(c => c.mes);
    if (!meses.length) return null;
    const valor = (s: SerieMensal[], mes: string) => s.find(x => x.mes === mes)?.valor ?? 0;
    const max = Math.max(1, ...vendas.map(v => v.valor), ...compras.map(c => c.valor)) * 1.1;
    const passo = meses.length > 1 ? L / (meses.length - 1) : 0;
    const y = (v: number) => BASE - (v / max) * (BASE - TOPO);
    const pontos = meses.map((mes, i) => {
      const vv = valor(vendas, mes), vc = valor(compras, mes);
      return { x: meses.length > 1 ? i * passo : L / 2, yv: y(vv), yc: y(vc), mes, vendas: vv, compras: vc };
    });
    const curva = (ys: number[]) => {
      const p = pontos.map((pt, i) => [pt.x, ys[i]]);
      let d = `M${p[0][0]},${p[0][1]}`;
      for (let i = 0; i < p.length - 1; i++) {
        const [x0, y0] = p[Math.max(0, i - 1)], [x1, y1] = p[i], [x2, y2] = p[i + 1], [x3, y3] = p[Math.min(p.length - 1, i + 2)];
        d += ` C${x1 + (x2 - x0) / 6},${y1 + (y2 - y0) / 6} ${x2 - (x3 - x1) / 6},${y2 - (y3 - y1) / 6} ${x2},${y2}`;
      }
      return d;
    };
    const fecha = (linha: string) => `${linha} L${pontos[pontos.length - 1].x},${BASE} L${pontos[0].x},${BASE} Z`;
    const lv = curva(pontos.map(p => p.yv)), lc = curva(pontos.map(p => p.yc));
    const guias = [0.25, 0.5, 0.75, 1].map(f => ({ y: y((max / 1.1) * f), valor: (max / 1.1) * f }));
    return { linhaVendas: lv, areaVendas: fecha(lv), linhaCompras: lc, areaCompras: fecha(lc), pontos, guias };
  }

  curto(v: number): string {
    if (v >= 1_000_000) return (v / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi';
    if (v >= 1_000) return (v / 1_000).toLocaleString('pt-BR', { maximumFractionDigits: 0 }) + ' mil';
    return v.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
  }
}
