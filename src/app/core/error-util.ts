import { HttpErrorResponse } from '@angular/common/http';

/**
 * Extrai uma mensagem de erro legível e específica de uma resposta HTTP.
 * Suporta: string pura, { erro }, { message }, ProblemDetails ({ detail, title }),
 * ValidationProblemDetails ({ errors }) e falha de rede (status 0).
 */
export function mensagemErro(e: any, padrao: string = 'Ocorreu um erro. Tente novamente.'): string {
  if (!e) return padrao;

  if (e instanceof HttpErrorResponse || e.error !== undefined || e.status !== undefined) {
    if (e.status === 0) {
      return 'Sem conexão com o servidor da API. Verifique se o backend está em execução.';
    }

    const body = e.error;
    if (typeof body === 'string' && body.trim()) return body.trim();

    if (body && typeof body === 'object') {
      if (typeof body.erro === 'string' && body.erro.trim()) return body.erro.trim();
      if (typeof body.message === 'string' && body.message.trim()) return body.message.trim();
      if (typeof body.detail === 'string' && body.detail.trim()) return body.detail.trim();

      if (body.errors && typeof body.errors === 'object') {
        const mensagens: string[] = [];
        for (const [campo, valor] of Object.entries(body.errors)) {
          if (Array.isArray(valor) && valor.length) {
            mensagens.push(`${campo}: ${valor.join(', ')}`);
          } else if (typeof valor === 'string' && valor.trim()) {
            mensagens.push(`${campo}: ${valor}`);
          }
        }
        if (mensagens.length > 0) {
          return `Dados inválidos — ${mensagens.join(' | ')}`;
        }
      }

      if (typeof body.title === 'string' && body.title.trim()) return body.title.trim();
    }

    if (typeof e.status === 'number' && e.status >= 400) {
      return `${padrao} (Código HTTP ${e.status}${e.statusText ? ' - ' + e.statusText : ''})`;
    }

    if (e.message) return e.message;
  }

  if (typeof e === 'string' && e.trim()) return e.trim();
  return padrao;
}
