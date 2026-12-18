import {sortear,instrumentar} from './personalidade.mjs';
import {arquivos} from './arquivo.mjs';
import {dirname,join} from 'node:path';
import {estudarExlab,validarExlab} from './exlab.mjs';
const chaveExlab=process.env.EXLAB_SINTETICO;
import {prepararVisual} from './visual.mjs';
import {prepararTela} from './assistido.mjs';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {timingSafeEqual,createHash,randomBytes} from 'node:crypto';
import {criarMotor,estudar,validar} from './estudo.mjs';

const {HORUS_PUBLICO:origem,HORUS_ACCESS_CODE:senha,HORUS_ORCAMENTO:diario,OPENROUTER_API_KEY:chave}=process.env;
const porta=Number(process.env.HORUS_PORTA||44851);
if(!origem||!senha||!diario||!chave||new URL(origem).origin!==origem||!origem.startsWith('https://')) throw Error('Configuração do Horus incompleta.');
// Limite acumulado do diário. Não é redefinido por lote ou ao reiniciar.
const legado=process.env.HORUS_LOTE_DEZ==='1'?(process.env.HORUS_COMPARAR==='1'?62:60):20;
const teto=Number(process.env.HORUS_LIMITE_CHAMADAS??legado);
if(!Number.isSafeInteger(teto)||teto<=0)throw Error('Limite de chamadas inválido.');
const motor=criarMotor(diario,chave,fetch,teto);
const documentos=arquivos(join(dirname(diario),'relatorios-horus'));
const hash=s=>createHash('sha256').update(s).digest();
const sessoes=new Map(),falhas=[];
let ocupado=false;
const paginas=new Map(['index.html','app.js','estilo.css','assistido.js','visual.js'].map(f=>['/'+f,readFileSync(new URL('./web/'+f,import.meta.url))]));
if(chaveExlab){
  const html=paginas.get('/index.html').toString().replace('<html lang="pt-BR">','<html lang="pt-BR" data-bots="ativo">')
    .replace(/<!-- assistido -->[\s\S]*?<!-- fim assistido -->/g,'');
  paginas.set('/index.html',Buffer.from(html));
}
if(!chaveExlab&&process.env.HORUS_EXTENSAO)paginas.set('/horus-exlab.zip',readFileSync(process.env.HORUS_EXTENSAO));
paginas.set('/',paginas.get('/index.html'));
const server=createServer(async(req,res)=>{
  const path=req.url.split('?')[0];
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Content-Type-Options','nosniff');
  const json=(status,dados)=>res.writeHead(status,{'content-type':'application/json; charset=utf-8'}).end(JSON.stringify(dados));
  if(req.headers.host!=='127.0.0.1:'+porta) return json(403,{erro:'Origem inválida.'});
  if(req.method==='GET'||req.method==='HEAD'){
    if(!paginas.has(path)) return res.writeHead(404).end();
    if(path==='/horus-exlab.zip')return res.writeHead(200,{'content-type':'application/zip','content-disposition':'attachment; filename="horus-exlab.zip"'}).end(paginas.get(path));
    return res.writeHead(200,{'content-type':(path.endsWith('.css')?'text/css':path.endsWith('.js')?'text/javascript':'text/html')+'; charset=utf-8'}).end(paginas.get(path));
  }
  if(req.method!=='POST'||req.headers.origin!==origem||req.headers['content-type']!=='application/json')
    return json(403,{erro:'Reabra o endereço oficial do estudo.'});
  let d,corpo='';
  try {
    req.setEncoding('utf8');
    for await(const p of req){corpo+=p;if(corpo.length>(path==='/api/visual'?628000:7000))throw Error();}
    d=JSON.parse(corpo);
  }catch{return json(400,{erro:'Dados inválidos.'});}
  const agora=Date.now();
  for(const [k,t] of sessoes) if(t<=agora) sessoes.delete(k);
  while(falhas.length&&falhas[0]<agora-60000) falhas.shift();
  const sid=(req.headers.cookie||'').match(/(?:^|; *)__Host-horus=([a-f0-9]{64})(?:;|$)/)?.[1];
  if(path==='/api/entrar'){
    if(falhas.length>=8) return json(429,{erro:'Muitas tentativas. Aguarde um minuto.'});
    if(typeof d?.senha!=='string'||!timingSafeEqual(hash(d.senha),hash(senha))){
      falhas.push(agora);return json(401,{erro:'Senha do Horus incorreta.'});
    }
    const id=randomBytes(32).toString('hex');
    if(sessoes.size>=15)sessoes.delete(sessoes.keys().next().value);
    sessoes.set(id,agora+7200000);
    res.setHeader('Set-Cookie','__Host-horus='+id+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=7200');
    return json(200,motor.saldo());
  }
  if(!sessoes.has(sid))return json(401,{erro:'Use sua senha do Horus para iniciar o estudo.'});
  if(path==='/api/sair'){sessoes.delete(sid);return json(200,{});}
  if(path==='/api/saldo') return json(200,motor.saldo());
  if(path==='/api/historico')return json(200,documentos.listar());
  if(path==='/api/documento'){
    try{return json(200,documentos.ler(d.id));}catch{return json(404,{erro:'Relatório indisponível.'});}
  }
  if(path==='/api/passo'||path==='/api/visual'){
    if(ocupado)return json(409,{erro:'Aguarde o término da decisão em andamento.'});
    let pedido;
    try {pedido=path==='/api/visual'?prepararVisual(d):prepararTela(d);} catch(e){return json(400,{erro:e.message});}
    if(!motor.saldo().restam)return json(429,{erro:'O limite autorizado foi atingido.'});
    ocupado=true;
    const ac=new AbortController();
    res.on('close',()=>ac.abort());
    try{
      const passo=await motor.decidir(pedido,ac.signal);
      const rotulo=pedido.dados.visual?undefined:pedido.dados.links[passo.acao];
      return json(200,{...passo,rotulo,...motor.saldo()});
    }catch{return json(502,{erro:'Não foi possível obter uma decisão. Confira o consumo antes de repetir.'});}
    finally{ocupado=false;}
  }
  if(path!=='/api/estudo')return json(404,{erro:'Rota desconhecida.'});
  if(ocupado) return json(409,{erro:'Já existe um estudo em andamento.'});
  const bots=d?.exlab===true;
  if(bots&&!chaveExlab)return json(503,{erro:'Acesso sintético indisponível neste servidor.'});
  let estudo;
  try{estudo=bots?validarExlab(d):validar(d);sortear(estudo,d.semente,d.faixaDigitalizacao);}catch(e){return json(400,{erro:e.message});}
  if(!bots&&/^(?:www\.)?exlab\.tech\.?$/i.test(new URL(estudo.url).hostname))
    return json(400,{erro:'Confira o link de convite do Exlab e a autorização do lote.'});
  const reutilizar=bots&&d.reutilizar===true&&motor.saldo().extras>0;
  const autorizado=reutilizar?{saldo:()=>motor.saldo(true),decidir:(p,s)=>motor.decidir(p,s,true)}:motor;
  if(2*estudo.turnos*estudo.pessoas.length>autorizado.saldo().restam) return json(429,{erro:'Cada decisão requer duas chamadas. A reserva supera o limite restante. Reduza a quantidade ou os passos.'});
  ocupado=true;
  const ac=new AbortController();
  res.on('close',()=>ac.abort());
  res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8','X-Accel-Buffering':'no'});
  const execucao=Date.now()+'-'+randomBytes(8).toString('hex');
  let salvar=d.arquivar===true?documentos.documento(execucao,{...d,faixaDigitalizacao:estudo.faixaDigitalizacao,url:estudo.url,tarefa:estudo.tarefa}):null;
  const enviar=e=>{
    if(salvar)try{salvar(e);}catch{salvar=null;}
    if(!res.destroyed)res.write(JSON.stringify({...e,...(e.tipo==='concluido'?{arquivado:!!salvar}:{})})+'\n');
  };
  const motorDoLote=instrumentar(autorizado,estudo.pessoas,enviar);
  try{
    enviar({tipo:'inicio',execucao,reutilizar,faixaDigitalizacao:estudo.faixaDigitalizacao,semente:estudo.semente,phb:'PHB v3 · usabilidade experimental 1 · contrato v1/v2',navegador:bots?(estudo.janela?'Playwright · Chromium com janela':'Playwright · Chromium sem janela'):'HTML',modelo:'google/gemini-4-carbon',...motor.saldo()});
    if(bots)await estudarExlab(estudo,motorDoLote,ac.signal,enviar,chaveExlab);
    else await estudar(estudo,motorDoLote,ac.signal,enviar);
    enviar({tipo:'concluido',...motor.saldo()});
  } catch {enviar({tipo:'erro',texto:'Estudo interrompido.'});}
  finally {ocupado=false;res.end();}
});
server.listen(porta,'127.0.0.1',()=>console.log('Horus disponível na porta '+porta));
