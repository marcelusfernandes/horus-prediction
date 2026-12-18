import {validar,preparar} from './estudo.mjs';

// O convite fica na aba do operador. Nenhuma URL é carregada nesta rota.
const convite='https://exlab.tech/t/oculto';
export function prepararTela(d){
  if(d?.aceite!==true || d.quantidade!==1 || !Array.isArray(d.opcoes) || d.opcoes.length>24 ||
     !Array.isArray(d.anteriores) || d.anteriores.length>=d.turnos)
    throw Error('Confirme o aceite e use um participante por sessão, com até 24 opções por tela.');
  const {tarefa,pessoas}=validar({...d,url:convite});
  const texto=(s,max)=>{
    if(typeof s!=='string'||!s.trim()||s.length>max||
       /https?:\/\/|(?:run\.)?exlab\.tech\/|\S+@\S+\.|(?:^|\s)[\w-]{22,}(?=\s|$)/i.test(s))
      throw Error('Revise os limites e retire links, identificadores e dados pessoais.');
    return s.trim().replace(/\s+/g,' ');
  };
  const p=pessoas[0];
  [p.perfil,p.regiao,tarefa].forEach(s=>texto(s,240));
  const tela={titulo:'Exlab · Protótipo',texto:texto(d.texto,1150),
    links:d.opcoes.map(s=>({texto:texto(s,75)}))};
  if(/confirme que (?:você )?é humano|aceito e quero começar|verifique se (?:você )?é humano|obrigad[oa] pela sua participação|captcha/i.test([tela.texto,...d.opcoes].join(' ')))
    throw Error('Verificação, consentimento e encerramento ficam fora da simulação. Use a tela da tarefa.');
  if(!tela.links.length&&!d.semOpcoes)throw Error('Inclua os controles visíveis ou confirme que não há opções.');
  if(/quão fácil foi\s*\?|muito difícil\s+muito fácil/i.test(tela.texto))
    throw Error('O questionário não confirma a tarefa. Registre o resultado observado no protótipo e encerre a sessão assistida.');
  const nomes=tela.links.map(l=>l.texto.toLocaleLowerCase('pt-BR'));
  if(new Set(nomes).size!==nomes.length)
    throw Error('Há opções repetidas. Indique a linha ou seção de cada botão antes de pedir a decisão.');
  const pedido=preparar(p,tarefa,tela,d.anteriores.map(s=>texto(s,75)),true);
  if(Object.keys(pedido.dados.links).length!==tela.links.length||pedido.dados.texto!==tela.texto)
    throw Error('Reduza o texto da tela ou o número de opções para caber em uma decisão.');
  return pedido;
}
