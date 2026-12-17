import { Resolver } from 'node:dns/promises';
import { get } from 'node:https';
import { networkInterfaces } from 'node:os';
import { isIP } from 'node:net';
import ipaddr from 'ipaddr.js';
import { parse } from 'parse5';

const proprios = new Set(Object.values(networkInterfaces()).flat().map(i=>ipaddr.parse(i.address).toString()));
export function publico(ip) {
  return isIP(ip) === 4 && ipaddr.parse(ip).range() === 'unicast' && !proprios.has(ip)
    && ip !== '168.63.129.16' && !ip.startsWith('192.88.99.');
}
export function destino(valor, anterior) {
  let u;
  try { u = new URL(valor,anterior); } catch { throw Error('Confira o endereço HTTPS da página.'); }
  const h = u.hostname;
  if (u.protocol !== 'https:' || u.username || u.password || u.port || u.href.length>1500 ||
    !/^[a-z0-9.-]+\.[a-z]{2,63}$/i.test(h) || /\.(local|lan|localhost|internal|home|arpa|onion)$/.test(h)
    || (anterior && u.origin !== anterior.origin) || u.origin === process.env.HORUS_PUBLICO)
    throw Error('Use uma página HTTPS pública, sem credenciais, endereço IP ou porta especial. Links devem permanecer no site.');
  if (/(?:^|[/?&_=.-])(logout|logoff|signout|unsubscribe|delete|remove|checkout|purchase|buy|token|secret|key|password|session|auth|signature|code|access_token)(?:$|[=&./_-])/i.test(decodeURIComponent(u.pathname+u.search)))
    throw Error('Link de ação ou com dados de acesso bloqueado.');
  u.hash='';
  return u;
}
export function selecionarIPv4(v4,v6) {
  // Apenas IPv4 será usado na conexão. Recusar respostas DNS mistas mesmo assim.
  const global=ip=>isIP(ip)===6 && /^[23]/.test(ip) &&
    ipaddr.parse(ip).range()==='unicast' && !proprios.has(ipaddr.parse(ip).toString());
  if (!v4.length || !v4.every(publico) || !v6.every(global))
    throw Error('O domínio não tem IPv4 público ou inclui um endereço não permitido.');
  return v4[0];
}

async function resolver(host,signal) {
  signal.throwIfAborted();
  const dns=new Resolver({timeout:2500,tries:2});
  const cancelar=()=>dns.cancel();
  signal.addEventListener('abort',cancelar,{once:true});
  try {
    const [v4,v6]=await Promise.all([dns.resolve4(host),dns.resolve6(host).catch(e=>{
      if(e.code==='ENODATA') return [];
      throw e;
    })]).catch(()=>{throw Error('Não foi possível validar o DNS do site.');});
    return selecionarIPv4(v4,v6);
  } finally {
    signal.removeEventListener('abort',cancelar);
    cancelar();
  }
}
export async function baixar(u,signal,consultar=resolver,requisitar=get) {
  const ip=await consultar(u.hostname,signal);
  signal.throwIfAborted();
  const res=await new Promise((ok,erro)=>{
    const req=requisitar(u,{agent:false,signal,family:4,autoSelectFamily:false,
      method:'GET',servername:u.hostname,rejectUnauthorized:true,
      lookup:(_host,_opts,cb)=>cb(null,ip,4),
      headers:{Accept:'text/html,application/xhtml+xml','Accept-Encoding':'identity','User-Agent':'HorusPrediction/1.0 (usability study)'}},ok);
    req.on('error',erro);
  });
  try {
    if(res.socket.remoteAddress!==ip) throw Error('O destino da conexão mudou.');
    if ([301,302,303,307,308].includes(res.statusCode) && res.headers.location)
      return { redirecionar:res.headers.location };
    if(res.statusCode!==200) throw Error('O site respondeu HTTP '+res.statusCode+'. Verifique se a página é pública.');
    const tipo=res.headers['content-type']||'';
    if(!/^(text\/html|application\/xhtml\+xml)\b/i.test(tipo) || (res.headers['content-encoding']||'identity')!=='identity')
      throw Error('Este endereço não entregou uma página HTML compatível.');
    let tamanho=0;
    const partes=[];
    for await (const b of res) {
      tamanho+=b.length;
      if(tamanho>2_000_000) throw Error('A página ultrapassa 2 MB de HTML.');
      partes.push(b);
    }
    return {html:new TextDecoder(/iso-8859-1|windows-1252/i.test(tipo)?'windows-1252':'utf-8').decode(Buffer.concat(partes))};
  } finally {res.destroy();}
}

const limpar=s=>s.replace(/[\s\u200b-\u200f\u202a-\u202e]+/g,' ').trim();
const ignorar=new Set(['script','style','noscript','template','iframe','svg','form','object','embed','canvas','textarea','select','input']);
export function extrair(html,url) {
  const doc=parse(html);
  const blocos=[],links=[],vistos=new Set([url.href]);
  let titulo='',total=0;
  function ler(n,prof=0) {
    if (++total>60000 || prof>150) throw Error('Estrutura HTML complexa demais para esta versão.');
    const t=n.tagName;
    if(n.nodeName==='#text') return n.value;
    const a=Object.fromEntries((n.attrs||[]).map(i=>[i.name,i.value]));
    if(ignorar.has(t)||a.hidden!==undefined||a['aria-hidden']==='true'||/display\s*:\s*none|visibility\s*:\s*hidden/i.test(a.style)) return '';
    if(t==='img') return a.alt||'';
    const conteudo=limpar((n.childNodes||[]).map(k=>ler(k,prof+1)).join(' '));
    if(t==='title') {titulo=conteudo.slice(0,110);return '';}
    if(t==='a'&&a.href&&links.length<100) {
      const texto=limpar(conteudo||a['aria-label']||a.title||'').slice(0,75);
      try {
        const proximo=destino(a.href,url);
        if(texto && !a.href.startsWith('#') && a.download===undefined && !vistos.has(proximo.href)) {
          links.push({texto,url:proximo.href});vistos.add(proximo.href);
        }
      } catch { /* Link fora do escopo. */ }
    }
    if(conteudo && /^(h[1-4]|p|blockquote|dt|dd|figcaption|summary|pre|td)$/.test(t)) blocos.push(conteudo.slice(0,500));
    return conteudo.slice(0,5000);
  }
  const corpo=ler(doc);
  const texto=(blocos.length?blocos.join(' '):corpo).slice(0,2200);
  if(texto.length<30&&!links.length) throw Error('Quase não há texto no HTML. A página pode exigir JavaScript ou login.');
  return {url:url.href,titulo:titulo||url.hostname,texto,links};
}
export async function abrir(valor, sinal, ler=baixar, origem) {
  let url=destino(valor);
  const limite=AbortSignal.any([sinal,AbortSignal.timeout(14000)]);
  const vistos=new Set();
  for(let i=0;i<=4;i++){
    limite.throwIfAborted();
    if(origem && url.origin!==origem) throw Error('Link fora da origem inicial.');
    if(vistos.has(url.href)) throw Error('Ciclo de redirecionamentos.');
    vistos.add(url.href);
    let pagina;
    try { pagina=await ler(url,limite); }
    catch(e) {
      if (limite.aborted) throw Error('A leitura foi interrompida ou demorou mais de 14 segundos.');
      if(e.code) throw Error('Falha de conexão segura com o site. Confira o endereço e o certificado HTTPS.');
      throw e;
    }
    if(!pagina.redirecionar) return extrair(pagina.html,url);
    const alvo=new URL(pagina.redirecionar,url);
    if(alvo.hostname!==url.hostname && !(i===0 && !origem && alvo.hostname==='www.'+url.hostname))
      throw Error('O site redirecionou para outro domínio. Informe a URL final diretamente.');
    url=destino(alvo.href,origem ? url : undefined);
  }
  throw Error('O site redirecionou muitas vezes.');
}
