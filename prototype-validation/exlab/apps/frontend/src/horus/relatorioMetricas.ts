import type { Resultado } from './tipos';

export function resumir(resultados: Resultado[]) {
  const sucessos = resultados.filter(r => r.status === 'sucesso');
  const desistencias = resultados.filter(r => r.status === 'desistencia').length;
  const erros = resultados.filter(r => r.status === 'erro').length;
  const base = sucessos.length + desistencias;
  const passos = sucessos.reduce((total, r) => total + r.passos.length, 0);

  return {
    total: resultados.length,
    sucessos: sucessos.length,
    desistencias,
    erros,
    base,
    taxa: base ? sucessos.length / base : null,
    mediaPassos: sucessos.length ? passos / sucessos.length : null,
  };
}

// Mantém a posição original para ligar ambos os recortes ao mesmo registro.
export function agrupar(resultados: Resultado[], campo: 'perfil' | 'regiao') {
  const grupos = new Map<string, number[]>();
  resultados.forEach(({ participante }, indice) => {
    const nome = participante[campo];
    const indices = grupos.get(nome) ?? [];
    indices.push(indice);
    grupos.set(nome, indices);
  });
  return Array.from(grupos, ([nome, indices]) => ({
    nome, indices, resumo: resumir(indices.map(i => resultados[i])),
  }));
}

// Compara somente ação e alvo. Valores de frete distintos não implicam caminhos diferentes.
export function primeiraDiferenca(resultados: Resultado[]) {
  const validos = resultados.filter(r => r.status !== 'erro');
  if (validos.length < 2) return null;
  const maior = Math.max(...validos.map(r => r.passos.length));
  for (let i = 0; i < maior; i++) {
    const ref = validos[0].passos[i];
    if (validos.some(({ passos }) => passos[i]?.acao !== ref?.acao || passos[i]?.alvo !== ref?.alvo)) {
      return i;
    }
  }
  return null;
}

export function caminhos(resultados: Resultado[], indices: number[], posicao: number | null) {
  const grupos = new Map<string, number[]>();
  for (const i of indices) {
    const { status, passos } = resultados[i];
    const passo = posicao === null ? undefined : passos[posicao];
    const rotulo = status === 'erro' ? 'Erros de execução'
      : posicao === null ? ''
      : passo ? `${passo.acao} · ${passo.alvo}` : 'Sem registro neste passo';
    const grupo = grupos.get(rotulo) ?? [];
    grupo.push(i);
    grupos.set(rotulo, grupo);
  }
  return Array.from(grupos);
}
