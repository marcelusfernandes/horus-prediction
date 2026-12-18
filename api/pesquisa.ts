import { randomUUID, createHash } from 'node:crypto';
import { join } from 'node:path';
import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { consolidar } from '../shared/dados.mjs';
export type Membro = { nome: string; papel: 'leitura' | 'pesquisa' | 'revisao' };
type Entrada = Record<string, unknown>;
function texto(v: unknown, max: number, obrigatorio = false) {
  if (v === undefined && !obrigatorio) return '';
  if (
    typeof v !== 'string' ||
    (obrigatorio && !v.trim()) ||
    v.length > max ||
    /https?:|exlab\.tech|\/t\/|\S+@\S+\.|[\w-]{32,}/i.test(v)
  )
    throw Error('Campo inválido');
  return v.trim();
}
export function plano(d: Entrada) {
  return {
    projeto: texto(d.projeto, 64),
    versao: texto(d.versao, 40),
    pergunta: texto(d.pergunta, 280),
    criterio: texto(d.criterio, 280),
  };
}
function rascunho(d: Entrada) {
  const quantidade = d.quantidade,
    turnos = d.turnos,
    min = d.min,
    max = d.max;
  if (
    typeof quantidade !== 'number' ||
    !Number.isInteger(quantidade) ||
    quantidade < 1 ||
    quantidade > 10 ||
    typeof turnos !== 'number' ||
    !Number.isInteger(turnos) ||
    turnos < 2 ||
    turnos > 10 ||
    typeof min !== 'number' ||
    typeof max !== 'number' ||
    !Number.isInteger(min) ||
    !Number.isInteger(max) ||
    min < 0 ||
    max > 4 ||
    max < min ||
    (d.semente !== undefined &&
      d.semente !== '' &&
      (typeof d.semente !== 'string' || !/^[a-f0-9]{16}$/.test(d.semente)))
  )
    throw Error();
  return {
    ...plano(d),
    nomeEstudo: texto(d.nomeEstudo, 80, true),
    tarefa: texto(d.tarefa, 240),
    perfis: texto(d.perfis, 1509),
    regioes: texto(d.regioes, 459),
    quantidade,
    turnos,
    min,
    max,
    manual: d.manual === true,
    semente: texto(d.semente, 16),
    editou: true,
  };
}
type Documento = ReturnType<typeof consolidar>;
const assinatura = (turno: unknown) => createHash('sha256').update(JSON.stringify(turno)).digest('hex');
function nota(d: Entrada, doc: Documento) {
  const p = doc.participantes.find((p) => p.id === d.pessoa);
  const t = p?.turnos.find((t) => t.numero === d.turno);
  const prioridade = texto(d.prioridade, 12),
    estado = texto(d.estado, 25);
  if (
    !t ||
    !['Alta', 'Média', 'Baixa'].includes(prioridade) ||
    !['Em revisão', 'Validado', 'Descartado', 'Resolvido'].includes(estado)
  )
    throw Error();
  // Após fim, consolidar ignora novos eventos desta persona, inclusive em rodadas parciais.
  if (!p?.fim) return 409 as const;
  return {
    pessoa: p.id,
    turno: t.numero,
    assinatura: assinatura(t),
    titulo: texto(d.titulo, 140, true),
    acao: texto(d.acao, 320, true),
    responsavel: texto(d.responsavel, 64),
    prioridade,
    estado,
  };
}
type Registro = {
  id: string;
  autor: string;
  quando: string;
  revisao: number;
  estudo?: string;
  dados: Exclude<ReturnType<typeof nota>, 409> | ReturnType<typeof rascunho>;
};
export function pesquisa(pasta: string, ler: (id: string) => unknown[]) {
  mkdirSync(pasta, { recursive: true, mode: 0o700 });
  // Um processo escritor. Uma nova revisão por arquivo. Nenhuma escrita nos estudos.
  const nomes = () =>
    readdirSync(pasta)
      .filter((n) => /^\d{10}\.json$/.test(n))
      .sort();
  const diario = nomes().map((n) => JSON.parse(readFileSync(join(pasta, n), 'utf8')) as Registro);
  const atuais = new Map(diario.map((r) => [r.id, r]));
  // Não altera o diário. Reutiliza cada documento apenas durante esta consulta.
  function conferir(registros: Registro[]) {
    const docs = new Map<string, Documento | null>();
    return registros.map((r) => {
      const a = r.dados;
      if (!r.estudo || !('assinatura' in a)) return r;
      if (!docs.has(r.estudo)) {
        try {
          docs.set(r.estudo, consolidar(ler(r.estudo)));
        } catch {
          docs.set(r.estudo, null);
        }
      }
      const p = docs.get(r.estudo)?.participantes.find((p) => p.id === a.pessoa);
      const t = p?.turnos.find((t) => t.numero === a.turno);
      if (p?.fim && t && assinatura(t) === a.assinatura) return r;
      const alerta = p?.fim && t ? 'Evidência alterada' : 'Evidência indisponível';
      return {
        ...r,
        dados: {
          ...a,
          estadoOriginal: a.estado,
          estado: a.estado === 'Descartado' ? a.estado : alerta,
          alerta,
        },
      };
    });
  }
  function gravar(d: Entrada, m: Membro, estudo?: string) {
    const anterior = typeof d.registro === 'string' ? atuais.get(d.registro) : undefined;
    if (
      d.registro !== undefined &&
      (!anterior || anterior.estudo !== estudo || anterior.revisao !== d.revisao)
    )
      return 409;
    // O descarte preserva o vínculo original mesmo quando a fonte já mudou ou não existe mais.
    const descartar =
      estudo &&
      anterior &&
      'assinatura' in anterior.dados &&
      d.estado === 'Descartado' &&
      anterior.dados.turno === d.turno &&
      anterior.dados.pessoa === d.pessoa &&
      'alerta' in conferir([anterior])[0]!.dados
        ? anterior.dados
        : null;
    const dados = descartar
      ? { ...descartar, estado: 'Descartado', acao: texto(d.acao, 320, true) }
      : estudo
        ? nota(d, consolidar(ler(estudo)))
        : rascunho(d);
    if (dados === 409) return 409;
    if ('estado' in dados) {
      if (
        anterior &&
        (!('assinatura' in anterior.dados) ||
          anterior.dados.assinatura !== dados.assinatura ||
          anterior.dados.pessoa !== dados.pessoa ||
          anterior.dados.turno !== dados.turno)
      )
        return 409;
      if (
        m.papel !== 'revisao' &&
        (dados.estado !== 'Em revisão' ||
          (anterior && 'estado' in anterior.dados && anterior.dados.estado !== 'Em revisão'))
      )
        return 403;
    }
    const r = {
      id: anterior?.id ?? randomUUID(),
      autor: m.nome,
      quando: new Date().toISOString(),
      revisao: (anterior?.revisao ?? 0) + 1,
      estudo,
      dados,
    };
    const arquivo = join(pasta, String(diario.length + 1).padStart(10, '0') + '.json');
    writeFileSync(arquivo + '.tmp', JSON.stringify(r), { mode: 0o600 });
    renameSync(arquivo + '.tmp', arquivo);
    diario.push(r);
    atuais.set(r.id, r);
    // A resposta imediata deve ter as mesmas restrições da consulta seguinte.
    return conferir([r])[0]!;
  }
  return {
    gravar,
    listar: () => conferir([...atuais.values()]).sort((a, b) => b.quando.localeCompare(a.quando)),
    historico: (id: string) => conferir(diario.filter((r) => r.estudo === id)),
  };
}
