import { mkdirSync, readdirSync, writeFileSync, readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
// Campos gerados pelo servidor, pelo motor determinístico ou selecionados de enumerações.
// O texto livre, inclusive em listas, e as URLs são protegidos por padrão.
const estruturais = new Set([
  'tipo',
  'execucao',
  'semente',
  'versaoMotor',
  'fase',
  'etapa',
  'telaId',
  'telaApos',
  'evento',
  'clareza',
  'esforco',
  'intensidade',
  'digitalizacao',
  'origemDigital',
  'modoDigital',
]);
export function serializar(evento, privado, espacos) {
  return JSON.stringify(
    evento,
    function (campo, valor) {
      if (!privado || typeof valor !== 'string') return valor;
      if (
        estruturais.has(campo) ||
        (campo === 'resultado' && ['success', 'wrong', 'gave_up'].includes(valor)) ||
        (campo === 'acao' && /^(?:L[0-9]+|FIM|AJUDA|PARAR|SAIR|SUBIR|DESCER)$/.test(valor)) ||
        (campo === 'imagem' && this.tipo === 'captura') ||
        (campo === 'url' && this.tipo === 'configuracao' && this.exlab)
      )
        return valor;
      return valor.replaceAll(privado, '[convite oculto]');
    },
    espacos,
  );
}
const valido = /^\d{13}-[a-f0-9]{16}$/;
export function arquivos(pasta) {
  mkdirSync(pasta, { recursive: true, mode: 0o700 });
  const caminho = (id) => join(pasta, id + '.json');
  return {
    listar: () =>
      readdirSync(pasta)
        .filter((f) => f.endsWith('.json'))
        .map((f) => f.slice(0, -5))
        .filter((id) => valido.test(id))
        .sort()
        .reverse(),
    ler(id) {
      if (typeof id !== 'string' || !valido.test(id)) throw Error();
      return JSON.parse(readFileSync(caminho(id), 'utf8'));
    },
    documento(id, d) {
      if (!valido.test(id)) throw Error();
      const privado = d.exlab ? new URL(d.url).pathname.split('/')[2] : null;
      const linhas = [
        {
          tipo: 'configuracao',
          projeto: d.projeto,
          versao: d.versao,
          pergunta: d.pergunta,
          criterio: d.criterio,
          nomeEstudo: d.nomeEstudo?.trim() || undefined,
          url: d.exlab ? 'https://exlab.tech/t/[convite oculto]' : new URL(d.url).origin,
          tarefa: d.tarefa,
          quantidade: d.quantidade,
          turnos: d.turnos,
          perfis: d.perfis,
          regioes: d.regioes,
          modoDigital: d.faixaDigitalizacao ? 'manual' : 'auto',
          faixaDigitalizacao: d.faixaDigitalizacao,
          exlab: d.exlab === true,
          janela: d.janela === true,
        },
      ];
      return (e) => {
        if (['andamento', 'captura'].includes(e.tipo)) return;
        linhas.push(e);
        const texto = serializar(linhas, privado, 2);
        const destino = caminho(id);
        writeFileSync(destino + '.tmp', texto, { mode: 0o600 });
        renameSync(destino + '.tmp', destino);
      };
    },
  };
}
