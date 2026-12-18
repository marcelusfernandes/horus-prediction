// Mesmo fluxo no navegador e no jsdom. Interage só com a interface da prévia.
// Captura a loja antes das ações e após as mutações, sem ler o estado do React.
export async function executar(w, registrar) {
  const d = w.document;
  const um = (s, raiz = d) => raiz.querySelector(s);
  const todos = (s, raiz = d) => Array.from(raiz.querySelectorAll(s));
  const texto = el => (el?.textContent || '').replace(/\s+/g, ' ').trim();
  const exigir = (ok, msg) => { if (!ok) throw Error(msg); };
  const pausa = ms => new Promise(resolve => setTimeout(resolve, ms));
  const esperar = async (condicao, msg, limite = 3000) => {
    const ate = Date.now() + limite;
    while (!condicao()) {
      exigir(Date.now() < ate, msg + ' | ' + texto(um('.horus-progresso')) + ' ' + texto(um('[role=alert]')));
      await pausa(20);
    }
  };
  const dados = { erros: [], bloqueios: [], rodadas: [] };
  function etapa(nome) { dados.etapa = nome; registrar(dados); }
  const inicio = () => um('.horus-formulario button[type=submit]');
  const sessoes = () => todos('.horus-sessoes button');
  const lojas = () => todos('.horus-sessao > div > div');
  const andamento = () => texto(um('.horus-progresso'));
  const editar = async (campo, valor) => {
    const el = um('#horus-' + campo);
    exigir(!el.matches(':disabled') && !el.readOnly, campo + ' bloqueado');
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, valor);
    el.dispatchEvent(new w.Event('input', {bubbles:true}));
    await pausa(0);
    exigir(el.value === String(valor), campo + ' não editável');
  };
  w.addEventListener('error', e => dados.erros.push(e.message));
  w.addEventListener('unhandledrejection', e => dados.erros.push(String(e.reason)));
  d.addEventListener('securitypolicyviolation', e => dados.erros.push(e.violatedDirective));
  let rastros = new Map();
  const rastro = raiz => {
    if (!rastros.has(raiz)) rastros.set(raiz, {eventos:[], telas:[]});
    return rastros.get(raiz);
  };
  for (const evento of ['click','change']) d.addEventListener(evento, e => {
    const raiz = lojas().find(el => el.contains(e.target));
    if (!raiz) return;
    const visivel = !e.target.closest('[hidden]') && (!e.target.checkVisibility || e.target.checkVisibility());
    rastro(raiz).eventos.push({evento, alvo: evento === 'change' ? e.target.value : texto(e.target), visivel});
  }, true);
  const observar = new w.MutationObserver(() => {
    for (const raiz of lojas()) {
      const atual = texto(raiz);
      if (!atual || raiz.closest('[hidden]')) continue;
      const telas = rastro(raiz).telas;
      if (telas.at(-1) !== atual) telas.push(atual);
    }
  });
  observar.observe(d.body, {subtree:true, childList:true, characterData:true, attributes:true});

  async function iniciar(n) {
    const antigas = lojas();
    rastros = new Map();
    inicio().click();
    await esperar(() => sessoes().length === n && lojas().length === n && !um('.horus-relatorio')
      && antigas.every(el => !el.isConnected), 'Novas sessões não substituíram as anteriores');
    exigir(new Set(lojas()).size === n, 'Raiz compartilhada');
  }

  async function concluir(n) {
    const rodada = {quantidade:n, participantes:[], links:0};
    dados.rodadas.push(rodada);
    await iniciar(n);
    await esperar(() => um('progress')?.value === n && um('.horus-acoes .horus-primario'), 'Estudo incompleto', 90000);
    rodada.progresso = andamento();
    for (const [i, botao] of sessoes().entries()) {
      const raiz = lojas()[i];
      const perfil = texto(um('strong', botao)).replace(/^\d+\.\s*/, '');
      const regiao = texto(um('span', botao));
      const pessoa = {perfil, regiao, status:texto(um('.horus-situacao', botao)), ...rastro(raiz)};
      rodada.participantes.push(pessoa);
      exigir(pessoa.status === 'Sucesso', 'Sessão ' + (i+1) + ': ' + pessoa.status);
      exigir(pessoa.eventos.length && pessoa.eventos.every(e => e.visivel) && pessoa.telas.length >= 2,
        'Faltam ações visíveis ou mudanças na loja ' + (i+1));
      botao.click();
      await esperar(() => botao.getAttribute('aria-pressed') === 'true' && !raiz.closest('[hidden]'), 'Seleção ' + (i+1));
      exigir(lojas().filter(el => !el.closest('[hidden]')).length === 1, 'Mais de uma loja visível');
      const resumo = um('.horus-sessao details summary');
      pessoa.id = texto(resumo).match(/^Passos de (.+) \(\d+\)$/)?.[1];
      exigir(pessoa.id, 'Identificador ausente na sessão');
      resumo.click();
      pessoa.passos = todos('.horus-sessao details li').map(texto);
      exigir(pessoa.passos.length > 0, 'Sessão sem passos');
      pessoa.frete = pessoa.passos.at(-1).match(/R\$\s*[\d.]+,\d{2}/)?.[0];
      exigir(pessoa.frete && pessoa.telas.some(t => t.includes(regiao) && t.includes(pessoa.frete)),
        'Frete sem correspondência na loja de ' + pessoa.id);
    }
    const p = rodada.participantes;
    exigir(new Set(p.map(x => x.id)).size === n, 'Identificador repetido');
    if (n === 6) {
      for (const nome of ['Cauteloso','Prático','Sudeste','Nordeste']) {
        exigir(p.filter(x => x.perfil === nome || x.regiao === nome).length === 3, 'Cota de ' + nome);
      }
      exigir(new Set(p.map(x => x.perfil + x.regiao)).size === 4, 'Cruzamento incompleto');
    }
    um('.horus-acoes .horus-primario').click();
    await esperar(() => um('.rel-frete'), 'Relatório ausente');
    rodada.resumo = texto(um('.rel-geral'));
    exigir(texto(um('.rel-frete h3')).includes('simuladas') && rodada.resumo.includes(n + ' de ' + n + ' sem erro'),
      'Relatório inconsistente');
    exigir(todos('.rel-registro').length === n, 'Total de registros incorreto');
    for (const campo of ['perfil','regiao']) {
      for (const pessoa of p) {
        const grupo = todos('.rel-grupo').find(g => texto(um('h4', g)) === pessoa[campo]);
        const link = grupo && todos('.rel-links a', grupo).find(a => texto(a).split(' · ')[0] === pessoa.id);
        exigir(link && link.getAttribute('href').startsWith('#'), 'Falta link ' + campo + ' de ' + pessoa.id);
        const registro = d.getElementById(link.hash.slice(1));
        exigir(registro && texto(um('summary strong', registro)) === pessoa.id, 'Destino trocado');
        registro.open = false;
        link.click();
        exigir(registro.open && d.activeElement === um('summary', registro), 'Registro não abriu com foco');
        const passos = todos('li', registro).map(texto);
        exigir(passos.length === pessoa.passos.length && passos.every((x,i) => x === pessoa.passos[i]),
          'Passos divergentes para ' + pessoa.id);
        exigir(texto(um('li:last-child p', registro)).includes(pessoa.frete), 'Frete ausente no registro');
        um('a', registro).click();
        exigir(d.activeElement === um('.rel-frete h3'), 'Retorno ao relatório');
        rodada.links++;
      }
    }
    exigir(todos('.rel-links a').length === 2 * n, 'Links excedentes');
    return p;
  }

  try {
    etapa('abertura');
    await esperar(inicio, 'Build não abriu');
    dados.exemplo = {
      url:um('#horus-url').value, tarefa:um('#horus-tarefa').value, quantidade:um('#horus-quantidade').valueAsNumber,
      opcoes:todos('.horus-opcoes input:checked').map(el => texto(el.closest('label'))).sort(),
    };
    const ex = dados.exemplo;
    exigir(ex.url === 'demo://loja' && ex.quantidade === 6 && /frete/i.test(ex.tarefa)
      && ex.opcoes.join() === 'Cauteloso,Nordeste,Prático,Sudeste', 'Exemplo inicial incorreto');
    await editar('tarefa', ex.tarefa + ' ');
    await editar('tarefa', ex.tarefa);
    etapa('seis sessões');
    await concluir(6);
    etapa('fluxo principal validado');
    for (const [campo, valor, padrao] of [
      ['url','https://exemplo.invalid/loja',/demo:\/\/loja/],
      ['url','demo://loja.exemplo.invalid',/demo:\/\/loja/],
      ['quantidade',0,/participantes/],['quantidade',61,/participantes/],['quantidade',1.5,/participantes/],
    ]) {
      await editar(campo, valor);
      const antigas = lojas();
      inicio().click();
      await pausa(30);
      exigir(padrao.test(texto(um('[role=alert]'))) && antigas.every(el => el.isConnected)
        && !um('.horus-formulario').disabled, 'Não bloqueou ' + valor);
      dados.bloqueios.push({valor, alerta:texto(um('[role=alert]'))});
      await editar(campo, ex[campo]);
    }
    etapa('interrupção');
    await editar('quantidade', 3);
    await iniciar(3);
    await esperar(() => um('progress')?.value === 1 && rastro(lojas()[1]).eventos.length, 'Segunda sessão não iniciou', 30000);
    um('.horus-acoes button').click();
    await esperar(() => /interrompido/i.test(andamento()) && !um('.horus-formulario').disabled, 'Interrupção não reconhecida');
    dados.interrupcao = andamento();
    const eventos = () => lojas().map(el => rastro(el).eventos.length).join();
    const antes = eventos();
    await pausa(900);
    exigir(antes === eventos() && um('progress').value === 1 && !rastro(lojas()[2]).eventos.length, 'Sessão avançou após interrupção');
    etapa('reexecução');
    const repeticao = await concluir(3);
    exigir(new Set(repeticao.map(x => x.regiao)).size === 2 && new Set(repeticao.map(x => x.perfil)).size === 2, 'Cotas na reexecução');
    dados.recursos = w.performance.getEntriesByType?.('resource').map(r => r.name);
    exigir(!dados.erros.length && !dados.recursos?.length, 'Erros ou carregamentos adicionais');
    etapa('concluído');
  } catch (erro) {
    dados.falha = {etapa:dados.etapa, motivo:String(erro), local:erro.stack};
    etapa('falhou');
  } finally { observar.disconnect(); }
  return dados;
}
