import json,sys,zipfile,re
from pathlib import Path
origem=sys.argv[1]
if not re.fullmatch(r'https://[a-z0-9-]+\.ngrok-free\.app',origem):
    raise ValueError('Origem inválida')
base=Path(__file__).parent/'extensao'
manifesto={'manifest_version':3,'name':'Horus · Exlab','version':'1.1.0',
    'description':'Lê a aba autorizada do Exlab e executa uma decisão visual por tela do protótipo.',
    'action':{'default_title':'Iniciar ou parar o Horus nesta tarefa'},'permissions':['scripting','activeTab','storage'],'host_permissions':['https://exlab.tech/*','https://run.exlab.tech/*'],
    'background':{'service_worker':'fundo.js'},
    'content_scripts':[{'matches':[origem+'/*'],'js':['horus.js'],'run_at':'document_idle'}]}
with zipfile.ZipFile(sys.argv[2],'w',zipfile.ZIP_DEFLATED) as z:
    z.writestr('manifest.json',json.dumps(manifesto,ensure_ascii=False))
    for f in ('horus.js','fundo.js'):
        z.write(base/f,f)
