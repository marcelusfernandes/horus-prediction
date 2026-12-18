"""Adaptador isolado de usabilidade. Cada processo reproduz uma única sessão."""
import json
import sys
from pathlib import Path

pasta = Path(__file__).resolve().parent
sys.path.insert(0, str(pasta / "phb" if (pasta / "phb").is_dir() else pasta.parents[2] / "phb"))
from run_turn import cfg_ideal, novo_estado, snapshot, step
from engine_v3 import EVENTS, MAPA_MODULACAO, clamp

# Hipóteses de simulação, não coeficientes medidos em usuários reais.
# O motor v3 aplica intensidade, ganhos, limites, retorno e sedimentação.
def evento(axes, ocean, valencia=-1):
    return dict(axes=axes, ocean=ocean, valencia=valencia)

EVENTS.update({
    "rotulo_confuso": evento(dict(vigilancia=.20, confianca=-.08), dict(neuroticismo=.35, abertura=-.12)),
    "sobrecarga": evento(dict(irritacao=.32, vigilancia=.24), dict(neuroticismo=.65, abertura=-.25)),
    "controle_oculto": evento(dict(irritacao=.25, confianca=-.12), dict(neuroticismo=.4, abertura=-.15)),
    "erro_visivel": evento(dict(irritacao=.38, confianca=-.28), dict(neuroticismo=.6, abertura=-.22)),
    "orientacao_clara": evento(dict(confianca=.28, irritacao=-.22), dict(neuroticismo=-.32, abertura=.18), 1),
    "progresso_visivel": evento(dict(confianca=.22, vigilancia=-.16), dict(neuroticismo=-.24, conscienciosidade=.1), 1),
})
# A identidade padrão é de Mariana. Seus atributos de influenciadora não
# descrevem as pessoas do estudo. O mapa é privado deste processo descartável.
for mapa in MAPA_MODULACAO.values():
    mapa.clear()

dados = json.load(sys.stdin)
estado = novo_estado(ocean_base=dados["base"], identidade={})
cfg = cfg_ideal()
base = dados.get("digital")
atual = base
pesos = dict(abertura=.3, conscienciosidade=.2, neuroticismo=-.4)

def ler():
    s = snapshot(estado, "interface")
    s["base"] = {k: round(v, 6) for k, v in estado.ocean_base.items()}
    s["identidade"] = {} if atual is None else {"digitalizacao": atual}
    return s

for ev in dados["eventos"]:
    antes = ler()
    log = step(estado, cfg, "interface", [ev])
    if base is not None:
        # Propagação v1 sobre a diferença efetiva do turno, inclusive retorno.
        ocean = snapshot(estado, "interface")["ocean"]
        parcelas = {k: round(.2 * w * (ocean[k] - antes["ocean"][k]), 6) for k, w in pesos.items()}
        faixa = [max(0, base-2), min(10, base+2)]
        atual = round(clamp(atual + sum(parcelas.values()), *faixa), 6)
        log["propagacao"] = dict(base=base, faixa=faixa, parcelas=parcelas, pesos=pesos, fator=.2)
        if atual != antes["identidade"]["digitalizacao"]:
            log["identidade_aplicada"]["digitalizacao"] = round(atual - antes["identidade"]["digitalizacao"], 6)
    depois = ler()

mudancas = {}
for grupo in ("ocean", "rel", "identidade", "base"):
    mudancas[grupo] = {k: round(v - antes[grupo][k], 6) for k, v in depois[grupo].items()}
estado_extra = {}
for chave in ("goodwill", "cicatrizes", "prior_confianca", "exposicao_intima", "ruptura"):
    a, b = antes.get(chave), depois.get(chave)
    if a is None or b is None or a == b:
        continue
    estado_extra[chave] = {"antes": a, "depois": b}
    if not isinstance(a, bool):
        estado_extra[chave]["delta"] = round(b - a, 6)
print(json.dumps(dict(antes=antes, snapshot=depois, variacao=mudancas, mudancasEstado=estado_extra, log=log)))
