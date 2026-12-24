import * as THREE from 'three';

/**
 * Texturas desenhadas em <canvas> na hora (sem baixar imagens: a CSP do
 * site só permite arquivos do próprio domínio). Cada função devolve uma
 * textura pronta para usar como `map` de um material.
 */

function tela(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function textura(c: HTMLCanvasElement, repetir = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repetir) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Ruído fino (granulado) por cima do que já foi pintado. */
function granular(ctx: CanvasRenderingContext2D, w: number, h: number, forca: number, n: number) {
  for (let i = 0; i < n; i++) {
    const v = Math.random() < 0.5 ? 0 : 255;
    ctx.fillStyle = `rgba(${v},${v},${v},${Math.random() * forca})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
}

/** Piso de concreto polido com juntas de dilatação. */
export function concreto(): THREE.CanvasTexture {
  const [c, ctx] = tela(1024, 1024);
  ctx.fillStyle = '#8d939a';
  ctx.fillRect(0, 0, 1024, 1024);
  // manchas suaves
  for (let i = 0; i < 70; i++) {
    const x = Math.random() * 1024, y = Math.random() * 1024, r = 60 + Math.random() * 180;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const claro = Math.random() < 0.5;
    g.addColorStop(0, claro ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  granular(ctx, 1024, 1024, 0.12, 60000);
  // marcas de pneu
  ctx.strokeStyle = 'rgba(30,30,30,0.025)';
  ctx.lineWidth = 14;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(Math.random() * 1024, 0);
    ctx.bezierCurveTo(Math.random() * 1024, 340, Math.random() * 1024, 680, Math.random() * 1024, 1024);
    ctx.stroke();
  }
  // juntas (a textura cobre 4 m x 4 m)
  ctx.strokeStyle = 'rgba(40,40,40,0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, 1024, 1024);
  return textura(c, true);
}

/** Madeira de palete: tábuas claras com veios. */
export function madeira(): THREE.CanvasTexture {
  const [c, ctx] = tela(256, 256);
  ctx.fillStyle = '#c49a63';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 70; i++) {
    ctx.strokeStyle = `rgba(${90 + Math.random() * 40},${60 + Math.random() * 25},${30},${0.12 + Math.random() * 0.2})`;
    ctx.lineWidth = 0.6 + Math.random() * 1.6;
    const y = Math.random() * 256;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(80, y + Math.random() * 8 - 4, 170, y + Math.random() * 8 - 4, 256, y + Math.random() * 6 - 3);
    ctx.stroke();
  }
  // nós da madeira
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = 'rgba(95,60,30,0.45)';
    ctx.beginPath();
    ctx.ellipse(Math.random() * 256, Math.random() * 256, 5 + Math.random() * 4, 2 + Math.random() * 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  granular(ctx, 256, 256, 0.1, 4000);
  return textura(c, true);
}

/** Caixa de papelão ondulado com fita adesiva e etiqueta de código de barras. */
export function papelao(): THREE.CanvasTexture {
  const [c, ctx] = tela(256, 256);
  ctx.fillStyle = '#b8895a';
  ctx.fillRect(0, 0, 256, 256);
  granular(ctx, 256, 256, 0.12, 5000);
  // bordas um pouco mais escuras
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0, 'rgba(60,35,10,0.22)');
  g.addColorStop(0.08, 'rgba(0,0,0,0)');
  g.addColorStop(0.92, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(60,35,10,0.22)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  // fita no meio
  ctx.fillStyle = 'rgba(214,180,130,0.85)';
  ctx.fillRect(108, 0, 40, 256);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(112, 0, 6, 256);
  // etiqueta branca com código de barras
  ctx.fillStyle = '#f4f1ea';
  ctx.fillRect(170, 168, 70, 50);
  ctx.fillStyle = '#222';
  for (let x = 176; x < 234; x += 2 + Math.floor(Math.random() * 3)) ctx.fillRect(x, 176, Math.random() < 0.5 ? 1 : 2, 26);
  ctx.fillRect(176, 206, 40, 3);
  return textura(c);
}

/** Montante de porta-palete: perfil azul com furação em gota. */
export function montante(): THREE.CanvasTexture {
  const [c, ctx] = tela(64, 64);
  ctx.fillStyle = '#1f4fa3';
  ctx.fillRect(0, 0, 64, 64);
  const g = ctx.createLinearGradient(0, 0, 64, 0);
  g.addColorStop(0, 'rgba(0,0,0,0.25)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.08)');
  g.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#0b1830';
  for (const x of [18, 46]) {
    ctx.beginPath();
    ctx.ellipse(x, 22, 4, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  return textura(c, true);
}

/** Deck aramado (tela galvanizada) com transparência. */
export function tela_aramada(): THREE.CanvasTexture {
  const [c, ctx] = tela(128, 128);
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = '#c9d0d6';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 128; i += 16) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 128); ctx.stroke();
  }
  ctx.lineWidth = 2;
  for (let i = 0; i <= 128; i += 32) {
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(128, i); ctx.stroke();
  }
  return textura(c, true);
}

/** Faixa zebrada amarela e preta (protetores de coluna). */
export function zebrado(): THREE.CanvasTexture {
  const [c, ctx] = tela(64, 64);
  ctx.fillStyle = '#f2b705';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#151515';
  for (let i = -64; i < 128; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 0); ctx.lineTo(i + 12, 0); ctx.lineTo(i + 12 + 64, 64); ctx.lineTo(i + 64, 64);
    ctx.fill();
  }
  return textura(c, true);
}

/** Telha metálica ondulada das paredes. */
export function chapa_ondulada(): THREE.CanvasTexture {
  const [c, ctx] = tela(256, 64);
  for (let x = 0; x < 256; x++) {
    const v = 150 + Math.sin((x / 256) * Math.PI * 16) * 22;
    ctx.fillStyle = `rgb(${v},${v + 6},${v + 12})`;
    ctx.fillRect(x, 0, 1, 64);
  }
  granular(ctx, 256, 64, 0.06, 1200);
  return textura(c, true);
}

/** Lateral do baú do caminhão com o nome da empresa. */
export function lateral_bau(nome: string): THREE.CanvasTexture {
  const [c, ctx] = tela(1024, 256);
  ctx.fillStyle = '#eef1f4';
  ctx.fillRect(0, 0, 1024, 256);
  for (let x = 0; x < 1024; x += 64) {
    ctx.fillStyle = 'rgba(0,0,0,0.05)';
    ctx.fillRect(x, 0, 2, 256);
  }
  ctx.fillStyle = '#141414';
  ctx.font = '800 110px Archivo, Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(nome, 60, 118);
  ctx.fillStyle = '#f5b915';
  ctx.fillRect(60, 196, 900, 18);
  return textura(c);
}

/** Interior da caixa: papelão liso com as ondas marcadas de leve. */
export function papelao_liso(): THREE.CanvasTexture {
  const [c, ctx] = tela(256, 256);
  ctx.fillStyle = '#c79a69';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(90,55,20,0.08)';
  for (let x = 0; x < 256; x += 8) ctx.fillRect(x, 0, 3, 256);
  granular(ctx, 256, 256, 0.1, 4000);
  return textura(c);
}

/** Escreve em até `linhas` linhas, com reticências quando não cabe. */
function escrever(ctx: CanvasRenderingContext2D, texto: string, x: number, y: number, largura: number, alturaLinha: number, linhas: number) {
  const palavras = texto.split(/\s+/);
  const saida: string[] = [];
  let atual = '';
  for (const p of palavras) {
    const tentativa = atual ? `${atual} ${p}` : p;
    if (atual && ctx.measureText(tentativa).width > largura) { saida.push(atual); atual = p; } else atual = tentativa;
  }
  saida.push(atual);
  if (saida.length > linhas) { saida.length = linhas; saida[linhas - 1] += '…'; }
  saida.forEach((l, i) => ctx.fillText(l, x, y + i * alturaLinha, largura));
}

/** Etiqueta de endereçamento colada na frente da caixa aberta. */
export function etiqueta_caixa(codigo: string, descricao: string, cor: string): THREE.CanvasTexture {
  const [c, ctx] = tela(512, 320);
  ctx.fillStyle = '#f8f6f0';
  ctx.fillRect(0, 0, 512, 320);
  ctx.fillStyle = cor;
  ctx.fillRect(0, 0, 512, 26);
  ctx.fillStyle = '#16181b';
  ctx.textBaseline = 'top';
  ctx.font = '800 62px Archivo, Arial, sans-serif';
  ctx.fillText(codigo, 28, 48, 456);
  ctx.font = '500 32px Archivo, Arial, sans-serif';
  escrever(ctx, descricao, 28, 124, 456, 38, 2);
  for (let x = 28; x < 480; x += 5 + Math.floor(Math.random() * 6)) ctx.fillRect(x, 222, 2 + Math.floor(Math.random() * 4), 70);
  return textura(c);
}

/** Frente da embalagem genérica (produto sem modelo próprio). */
export function embalagem(codigo: string, descricao: string, cor: string): THREE.CanvasTexture {
  const [c, ctx] = tela(512, 640);
  ctx.fillStyle = cor;
  ctx.fillRect(0, 0, 512, 640);
  ctx.fillStyle = '#fbfaf6';
  ctx.fillRect(36, 200, 440, 320);
  ctx.fillStyle = '#16181b';
  ctx.textBaseline = 'top';
  ctx.font = '800 76px Archivo, Arial, sans-serif';
  ctx.fillText(codigo, 64, 232, 384);
  ctx.font = '500 40px Archivo, Arial, sans-serif';
  escrever(ctx, descricao, 64, 330, 384, 48, 3);
  return textura(c);
}

/** Painel de equipamento: fundo liso com o desenho feito por quem chama. */
export function painel(w: number, h: number, fundo: string, desenhar: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const [c, ctx] = tela(w, h);
  ctx.fillStyle = fundo;
  ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = 'middle';
  desenhar(ctx);
  return textura(c);
}
