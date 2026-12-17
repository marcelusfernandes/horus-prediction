// node tests/llm-e2e.mjs /diretorio/qa [--modulos]
// Abra as duas URLs locais, autorize o teste e inicie. Enter fecha os servidores.
// --modulos testa apenas as fontes antes de haver build, sem atestar a UI.
import { createServer } from 'node:http';
import { randomBytes, createHash } from 'node:crypto';
import { readFile, readdir, writeFile, realpath } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const raiz = fileURLToPath(new URL('../',import.meta.url));
const pasta = await realpath(process.argv[2]);
if (pasta.startsWith(fileURLToPath(new URL('../../../',import.meta.url)))) throw Error('Use pasta de QA separada');
const modulos = process.argv.includes('--modulos');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const arquivos = new Map();
const adicionar = (url, tipo, bytes) => arquivos.set(url, {tipo,bytes});
const tipos = { mjs:'text/javascript', js:'text/javascript', wasm:'application/wasm', css:'text/css', html:'text/html', json:'application/json' };
async function carregar(dir='') {
  for(const entrada of await readdir(raiz+'dist-llm/'+dir,{withFileTypes:true})) {
    const nome = dir+entrada.name;
    if(entrada.isDirectory()) await carregar(nome+'/');
    const tipo = tipos[nome.split('.').at(-1)];
    if(entrada.isFile() && tipo) adicionar('/'+nome,tipo,await readFile(raiz+'dist-llm/'+nome));
  }
}
if (!modulos) await carregar();
else {
  for(const nome of ['horus/loja','llm/loja','llm/cenario','llm/modelo','llm/execucao']) {
    const texto=await readFile(raiz+'src/'+nome+'.ts','utf8');
    adicionar('/'+nome,tipos.js,stripTypeScriptTypes(texto));
  }
  adicionar('/index.html',tipos.html,'<!doctype html><meta charset=utf-8><title>QA dos módulos</title><div class="llm-loja"></div><div class="llm-loja"></div>');
}
// Mesmos arquivos e rotas do servidor local. A leitura não instala dependências.
for(const nome of ['transformers.min.js','ort-wasm-simd-threaded.jsep.mjs','ort-wasm-simd-threaded.jsep.wasm']){
  const rota='/runtime/'+(nome.startsWith('ort-')?'onnx/':'transformers/')+nome;
  const bytes=await readFile(raiz+'.runtime-llm/3.7.6/'+nome).catch(e=>{if(e.code!=='ENOENT')throw e});
  if(bytes) adicionar(rota,tipos[nome.split('.').at(-1)],bytes);
  else console.warn('Sem arquivo local para '+rota);
}
const html=arquivos.get('/index.html').bytes;
const hashes=Object.fromEntries([...arquivos].map(([k,v])=>[k,digest(v.bytes)]));
const script=await readFile(new URL('llm-e2e-observar.js',import.meta.url));
const manifesto={origem:modulos?'módulos isolados':'dist-llm',hashes,conjunto:digest(JSON.stringify(hashes)),observador:digest(script)};
const servidores=[];
for(const modo of ['indisponivel','ativo']) {
  const token=randomBytes(16).toString('hex');
  const pagina='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>QA Horus</title><p id="estado">Preparando</p>'+
    '<iframe title="Horus" style="width:98%;height:780px" src="/index.html"></iframe>'+
    '<script type="module">const modo="'+modo+'",modulos='+modulos+',destino="/'+token+'";\n'+script+'</script></html>';
  const servidor=createServer(async(req,res)=>{
    const origem='http://127.0.0.1:'+servidor.address().port;
    if ('http://'+req.headers.host!==origem) return res.writeHead(403).end();
    res.setHeader('Cache-Control','no-store');
    if(req.method==='POST' && req.url==='/'+token && req.headers.origin===origem && +req.headers['content-length']<500000){
      try {
        const partes=[];
        for await(const p of req) partes.push(p);
        const dados=JSON.parse(Buffer.concat(partes));
        const arquivo=resolve(pasta,modo+'-'+Date.now()+'.json');
        await writeFile(arquivo,JSON.stringify({...manifesto,modo,dados},null,2),{flag:'wx'});
        console.log(arquivo);
        return res.writeHead(204).end();
      } catch {return res.writeHead(400).end();}
    }
    if(req.method!=='GET') return res.writeHead(405).end();
    const item=req.url==='/qa'?{tipo:tipos.html,bytes:pagina}:arquivos.get(req.url);
    if(!item || (modo==='indisponivel' && req.url.startsWith('/runtime/'))) return res.writeHead(404).end();
    if(modo==='indisponivel' && (req.url==='/index.html' || (modulos && req.url==='/qa'))) {
      // Impede acesso ao modelo sem enviar solicitações externas. Sem alterar os bytes.
      res.setHeader('Content-Security-Policy',"script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; worker-src blob: 'self'; connect-src 'self'");
    }
    res.writeHead(200,{'Content-Type':item.tipo}).end(item.bytes);
  });
  servidor.listen(modo==='ativo' ? Number(process.env.QA_PORTA || 0) : 0,'127.0.0.1',()=>console.log(modo,'http://127.0.0.1:'+servidor.address().port+'/qa'));
  servidores.push(servidor);
}
console.log(manifesto.origem, digest(html), manifesto.conjunto);
function parar(){ for(const s of servidores) s.close(); process.stdin.pause(); }
process.stdin.once('data',parar);
setTimeout(parar,1800000).unref();
