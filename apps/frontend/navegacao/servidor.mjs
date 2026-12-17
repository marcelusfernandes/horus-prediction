import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {timingSafeEqual,createHash,randomBytes} from 'node:crypto';
import {criarMotor,estudar,validar} from './estudo.mjs';

const {HORUS_PUBLICO:origem,HORUS_ACCESS_CODE:senha,HORUS_ORCAMENTO:diario,OPENROUTER_API_KEY:chave}=process.env;
const porta=Number(process.env.HORUS_PORTA||44851);
if(!origem||!senha||!diario||!chave||new URL(origem).origin!==origem||!origem.startsWith('https://')) throw Error('Configuração do Horus incompleta.');
const motor=criarMotor(diario,chave);
const hash=s=>createHash('sha256').update(s).digest();
const sessoes=new Map(),falhas=[];
let ocupado=false;
const paginas=new Map(['index.html','app.js','estilo.css'].map(f=>['/'+f,readFileSync(new URL('./web/'+f,import.meta.url))]));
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
    return res.writeHead(200,{'content-type':(path.endsWith('.css')?'text/css':path.endsWith('.js')?'text/javascript':'text/html')+'; charset=utf-8'}).end(paginas.get(path));
  }
  if(req.method!=='POST'||req.headers.origin!==origem||req.headers['content-type']!=='application/json')
    return json(403,{erro:'Reabra o endereço oficial do estudo.'});
  let d,corpo='';
  try {
    req.setEncoding('utf8');
    for await(const p of req){corpo+=p;if(corpo.length>5000)throw Error();}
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
  if(path!=='/api/estudo')return json(404,{erro:'Rota desconhecida.'});
  if(ocupado) return json(409,{erro:'Já existe um estudo em andamento.'});
  let estudo;
  try{estudo=validar(d);}catch(e){return json(400,{erro:e.message});}
  if(estudo.turnos*estudo.pessoas.length>motor.saldo().restam) return json(429,{erro:'O número máximo de decisões supera o limite restante. Reduza a quantidade ou os passos.'});
  ocupado=true;
  const ac=new AbortController();
  res.on('close',()=>ac.abort());
  res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8','X-Accel-Buffering':'no'});
  const enviar=e=>{if(!res.destroyed)res.write(JSON.stringify(e)+'\n');};
  try{
    enviar({tipo:'inicio',modelo:'google/gemini-4-carbon',...motor.saldo()});
    await estudar(estudo,motor,ac.signal,enviar);
    enviar({tipo:'concluido',...motor.saldo()});
  } catch {enviar({tipo:'erro',texto:'Estudo interrompido.'});}
  finally {ocupado=false;res.end();}
});
server.listen(porta,'127.0.0.1',()=>console.log('Horus disponível na porta '+porta));
