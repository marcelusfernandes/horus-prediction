import { perfis, regioes } from './exemplo';
import type { Estudo, Participante } from './tipos';

// Preferências da demonstração, sem atualizar estado afetivo. Ver geracao.md.
export function prioridadeDoPerfil(perfil: string): 'condicoes' | 'calculo' {
  switch (perfil) {
    case 'Cauteloso': return 'condicoes';
    case 'Prático': return 'calculo';
    default: throw new Error('Perfil indisponível na demonstração.');
  }
}

function selecao(valores: string[], opcoes: string[], campo: string): string[] {
  if (!Array.isArray(valores) || !valores.length) {
    throw new Error(`Selecione pelo menos um item em ${campo}.`);
  }
  const unicos = [...new Set(valores)];
  if (unicos.some(valor => !opcoes.includes(valor))) {
    throw new Error(`Opção inválida em ${campo}.`);
  }
  return unicos;
}

export function gerarParticipantes(estudo: Estudo): Participante[] {
  if (!estudo || !Number.isInteger(estudo.quantidade)
      || estudo.quantidade < 1 || estudo.quantidade > 60) {
    throw new RangeError('Escolha uma quantidade inteira de 1 a 60 participantes.');
  }
  if (estudo.url !== 'demo://loja') throw new Error('Use somente demo://loja.');
  if (typeof estudo.tarefa !== 'string' || !estudo.tarefa.trim()) {
    throw new Error('Informe a tarefa de consulta de frete.');
  }

  const grupos = selecao(estudo.perfis, perfis, 'Perfis');
  const locais = selecao(estudo.regioes, regioes, 'Regiões');
  return Array.from({ length: estudo.quantidade }, (_, i) => {
    const local = i % locais.length;
    const rodada = Math.floor(i / locais.length);
    // A cada volta, cada região recebe o outro perfil, mesmo com nº par de regiões.
    return {
      id: `P${String(i + 1).padStart(2, '0')}`,
      perfil: grupos[(local + rodada) % grupos.length],
      regiao: locais[local],
    };
  });
}
