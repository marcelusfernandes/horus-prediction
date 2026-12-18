import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { build } from 'vite';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('.', import.meta.url));
const zip = process.env.AFFECTUI_ZIP;
if (!zip) throw Error('Indique o arquivo de componentes Pro em AFFECTUI_ZIP.');
const aprovado = 'a8d09596c67f0ecec0e28e40a955b46dc294948d8c6eeba8a2d8702abc6980b3';
if (createHash('sha256').update(readFileSync(zip)).digest('hex') !== aprovado)
  throw Error(
    'Arquivo affectUI diferente. Revise as adaptações de estilo e atualize a referência do pacote.',
  );
const fontes = new Map();
for (const lib of ['agent-findings', 'agent-trail', 'agent-timing', 'number-input', 'segmented-control']) {
  const raw = execFileSync('unzip', ['-p', zip, 'affectui-components/' + lib + '-clean.tsx'], {
    encoding: 'utf8',
  });
  // CSS externo para manter a política do servidor sem estilos inline.
  const bloco = raw.match(/const css = \/\* css \*\/ `([\s\S]*?)`;/);
  if (!bloco) throw Error('Versão do componente incompatível: ' + lib);
  let css = bloco[1]
    .replace(
      /\$\{(ROW|SUB|PAD|X|XS|ROW_TOUCH|SUB_TOUCH)\}/g,
      (_, nome) => raw.match(new RegExp('const ' + nome + ' = ([0-9]+);'))[1],
    )
    .replaceAll('${X - 8}', '1')
    .replaceAll('${32 - XS - 2.5 - 12 + 6}', '2.5')
    .replaceAll('${LEVEL.tool + 2}', '15');
  if (css.includes('${')) throw Error('Verifique as variáveis de ' + lib);
  let src = raw
    .replace(bloco[0], '')
    .replace(/<style href="[^"]+" precedence="default">\s*\{css\}\s*<\/style>/g, '');
  if (src.includes('{css}')) throw Error('Verifique estilos de ' + lib);
  for (const [en, pt] of Object.entries({
    Increase: 'Aumentar',
    Decrease: 'Diminuir',
    'All checks done': 'Finalizado',
    Stopped: 'Interrompido',
    'Latest findings': 'Sinais recentes',
    'Nothing found yet': 'Nenhuma dificuldade sinalizada',
    'No agents yet': 'Aguardando personas',
    'Show all agents (now only': 'Todas as personas (filtro atual',
    '"Agents"': '"Personas"',
    '"Participants"': '"Personas"',
    ' critical,': ' pedido(s) de ajuda,',
    '</b> critical': '</b> {crit === 1 ? "pedido" : "pedidos"}',
    '? "warning" : "warnings"': '? "alerta" : "alertas"',
    '"Critical"': '"Ajuda"',
    '"Warning"': '"Alerta"',
    '"Note"': '"Nota"',
    '"check" : "checks"': '"decisão" : "decisões"',
    '} of ${num.format(total)}': '} de ${num.format(total)}',
    '"now"': '"agora"',
    '"Tool call"': '"Navegação"',
    'span(busy)} busy': 'span(busy)}',
    ' – steps and hand-offs': ' – etapas',
    ', from ${clockText': ', a partir de ${clockText',
    ' for ${span(endOf': ' por ${span(endOf',
  }))
    src = src.replaceAll(en, pt);
  if (lib === 'agent-findings')
    src = src.replace('status === "done" ? "Finalizado"', 'status === "done" ? a.step || "Finalizado"');
  fontes.set(lib + '.tsx', 'import "aui/' + lib + '.css";\n' + src);
  fontes.set(lib + '.css', css);
}
await build({
  root,
  configFile: false,
  base: '/',
  plugins: [
    {
      name: 'affectui-licenciado',
      resolveId(id) {
        if (id.startsWith('aui/') && fontes.has(id.slice(4))) return root + id;
      },
      load(id) {
        if (id.startsWith(root + 'aui/')) return fontes.get(id.slice((root + 'aui/').length));
      },
    },
  ],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    sourcemap: false,
    assetsInlineLimit: 0,
    rolldownOptions: { output: { assetFileNames: '[name][extname]', entryFileNames: 'painel.js' } },
  },
});
