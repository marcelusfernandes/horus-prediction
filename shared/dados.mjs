export const faixas = ['Baixíssima', 'Baixa', 'Média', 'Alta', 'Muito alta'];
export function faixaValida(faixa) {
  return (
    Array.isArray(faixa) &&
    faixa.length === 2 &&
    faixas.includes(faixa[0]) &&
    faixas.indexOf(faixa[1]) >= faixas.indexOf(faixa[0])
  );
}

// O servidor e a interface interpretam os mesmos eventos. Capturas não entram em arquivos.
export function consolidar(entrada) {
  const config = entrada[0];
  if (!config || !Number.isInteger(config.quantidade) || config.quantidade < 1 || config.quantidade > 10)
    throw Error('Configuração inválida');
  const eventos = [],
    ultimoPasso = new Map(),
    vistos = new Set(),
    fins = new Set();
  for (let e of entrada) {
    if (e.tipo === 'captura' || e.tipo === 'andamento') continue;
    if (e.id != null && (!Number.isInteger(e.id) || e.id < 1 || e.id > config.quantidade || fins.has(e.id)))
      continue;
    if (e.tipo === 'erro' && e.id)
      e = { tipo: 'fim', id: e.id, motivo: 'Interrompido · ' + (e.texto || 'Falha na sessão') };
    if (e.tipo === 'fim') fins.add(e.id);
    if (e.tipo === 'concluido' && fins.size !== config.quantidade) continue;
    // Em arquivos antigos, o intervalo entre decisões da mesma pessoa identifica o turno.
    if (['resultado', 'visita'].includes(e.tipo) && e.numero == null && ultimoPasso.has(e.id))
      e = { ...e, numero: ultimoPasso.get(e.id) };
    if (['passo', 'pessoa', 'consumo', 'leitura', 'inicio', 'resultado', 'visita'].includes(e.tipo)) {
      const k = JSON.stringify([e.tipo, e.id, e.numero, e.etapa, e.tipo === 'resultado' ? e.texto : null]);
      if (vistos.has(k)) continue;
      vistos.add(k);
      if (e.tipo === 'passo') ultimoPasso.set(e.id, e.numero);
    }
    if (e.tipo === 'resultado' && e.efeito && e.texto?.startsWith('Desfecho aceito pelo Exlab'))
      e = { ...e, texto: 'Efeito da ação não verificado' };
    eventos.push(e);
    if (e.tipo === 'concluido') break;
  }
  const inicio = eventos.find((e) => e.tipo === 'inicio');
  const participantes = Array.from({ length: config.quantidade }, (_, i) => {
    const id = i + 1,
      lista = eventos.filter((e) => e.id === id);
    const pessoa = lista.find((e) => e.tipo === 'pessoa'),
      fim = lista.find((e) => e.tipo === 'fim') || null;
    const turnos = lista
      .filter((e) => e.tipo === 'passo')
      .map((e, j, arr) => {
        const efeitos = lista.filter(
          (v) => ['resultado', 'visita'].includes(v.tipo) && v.numero === e.numero,
        );
        const registro = efeitos.find((v) => v.executada);
        const sem = {
          AJUDA: 'Pede ajuda e encerra a tentativa',
          FIM: 'Indica conclusão',
          SAIR: 'Decide sair',
          PARAR: 'Interrompe a leitura',
        }[e.acao];
        const faz = registro
          ? {
              estado: 'executada',
              acao: registro.acao,
              rotulo: registro.rotulo,
              descricao: registro.texto || registro.titulo,
            }
          : sem
            ? { estado: 'decisão sem interação', acao: e.acao, descricao: sem }
            : { estado: 'execução não confirmada' };
        const mudancas = {};
        for (const campo of ['clareza', 'esforco']) {
          const antes = arr[j - 1]?.leitura?.[campo],
            depois = e.leitura?.[campo];
          if (antes && depois && antes !== depois) mudancas[campo] = { antes, depois };
        }
        const obs = efeitos.find((v) => v.efeito && Object.hasOwn(v, 'telaApos'));
        return {
          ...e,
          efeitos,
          faz,
          mudancas,
          proximaTela: obs ? obs.telaApos : registro ? (arr[j + 1]?.telaId ?? null) : null,
        };
      });
    const custo = lista.reduce(
      (s, e) =>
        s +
        (e.tipo === 'passo' || (e.tipo === 'consumo' && !turnos.some((t) => t.numero === e.numero))
          ? e.custo || 0
          : 0),
      0,
    );
    const sucesso = config.exlab
      ? fim?.metricas?.resultado === 'success'
      : fim?.motivo === 'Objetivo indicado com evidência';
    const ajuda =
      turnos.at(-1)?.acao === 'AJUDA' || (fim?.pediuAjuda ?? !!fim?.motivo?.startsWith('Pediu ajuda'));
    const falha = fim?.interrompido ?? !!fim?.motivo?.startsWith('Interrompido');
    return {
      id,
      nome: pessoa?.nome,
      perfil: pessoa?.perfil,
      regiao: pessoa?.regiao,
      digitalizacao: turnos[0]?.digitalizacao ?? pessoa?.digitalizacao,
      faixaDigitalizacao: pessoa?.faixaDigitalizacao,
      origemDigital: turnos[0]?.origemDigital ?? pessoa?.origemDigital,
      digitalBase: turnos[0]?.digitalBase ?? pessoa?.digitalBase,
      digitalFinal: turnos.at(-1)?.digitalAtual,
      tomDeVoz: turnos[0]?.tomDeVoz,
      oceanInicial: pessoa?.ocean,
      turnos,
      custo: +custo.toFixed(6),
      fim,
      sucesso,
      ajuda,
      falha,
    };
  });
  const agrupar = (k) =>
    [...new Set(participantes.map((p) => p[k]).filter(Boolean))].map((valor) => {
      const grupo = participantes.filter((p) => p[k] === valor);
      return { valor, ids: grupo.map((p) => p.id), sucessos: grupo.filter((p) => p.sucesso).length };
    });
  const totais = {
    quantidade: config.quantidade,
    exlab: !!config.exlab,
    concluido: eventos.at(-1)?.tipo === 'concluido',
    sucessos: participantes.filter((p) => p.sucesso).length,
    ajuda: participantes.filter((p) => p.ajuda).length,
    decisoes: participantes.reduce((n, p) => n + p.turnos.length, 0),
    custo: +participantes.reduce((n, p) => n + p.custo, 0).toFixed(6),
  };
  return {
    formato: inicio?.formato ?? (inicio?.phb?.includes('usabilidade experimental') ? 'horus-3' : 'horus-2'),
    configuracao: config,
    inicio,
    simultaneidade: simultaneidade(eventos),
    resumo:
      totais.sucessos +
      ' de ' +
      config.quantidade +
      (config.exlab ? ' com sucesso registrado pelo Exlab' : ' com trecho confirmado') +
      ' · ' +
      totais.decisoes +
      ' decisões',
    totais,
    porPerfil: agrupar('perfil'),
    porRegiao: agrupar('regiao'),
    porDigitalizacao: agrupar('digitalizacao'),
    participantes,
    eventos,
  };
}
function simultaneidade(eventos) {
  const inicios = new Map(),
    intervalos = [];
  for (const e of eventos) {
    if (e.tipo !== 'navegacao' || !Number.isFinite(e.loteMs)) continue;
    if (e.fase === 'inicio') inicios.set(e.id, e.loteMs);
    if (e.fase === 'fim' && inicios.has(e.id)) {
      const inicio = inicios.get(e.id);
      if (e.loteMs > inicio) intervalos.push({ id: e.id, inicio, fim: e.loteMs });
      inicios.delete(e.id);
    }
  }
  if (!intervalos.length) return;
  const pontos = [...new Set(intervalos.flatMap((t) => [t.inicio, t.fim]))].sort((a, b) => a - b);
  let pico = 0,
    duracaoMs = 0;
  for (let i = 1; i < pontos.length; i++) {
    const n = intervalos.filter((t) => t.inicio <= pontos[i - 1] && t.fim >= pontos[i]).length;
    if (n > pico) {
      pico = n;
      duracaoMs = 0;
    }
    if (n === pico) duracaoMs += pontos[i] - pontos[i - 1];
  }
  return { pico, duracaoMs, intervalos };
}
export function resumoEstudo(id, eventos) {
  const d = consolidar(eventos);
  const titulo =
    d.configuracao.nomeEstudo || (d.configuracao.exlab ? 'Exlab' : new URL(d.configuracao.url).hostname);
  return {
    id,
    titulo,
    projeto: d.configuracao.projeto,
    versao: d.configuracao.versao,
    pergunta: d.configuracao.pergunta,
    autor: d.inicio?.autor,
    ...d.totais,
  };
}
