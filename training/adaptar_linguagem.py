"""LoRA no cabeçote do AYNI-LM congelado. Aprendizado de continuação contextual e registro conversacional."""

import argparse
from datetime import datetime, timezone
from hashlib import sha256
import json
import math
from pathlib import Path
import resource
import time

import torch
from torch import nn
from torch.nn import functional as F

from artefato import aplicar_quantizacao, salvar_json
from avaliar_exportar import carregar_treinado
from corpus import PERFIS
from corpus_ascension import CASUAIS
from dados import codificar_dialogo, hash_arquivo
from modelo import Config
from tokenizador import carregar
from treinar import salvar_checkpoint


NARRATIVAS = {
    "treino": [
        ("um relógio parado na sala", "voltou a funcionar quando Marta abriu a janela. O ponteiro avançou até a hora em que o carteiro chegava. Sobre o tapete havia uma carta que ninguém tinha visto cair."),
        ("um carrinho que desce a ladeira", "ganhou velocidade na ladeira e virou na entrada do parque. Tomás soltou o cabo e correu atrás das rodas. O carrinho parou numa poça, deixando os brinquedos secos na caixa."),
        ("uma carroça com a roda frouxa", "chacoalhou na estrada de terra. A roda saiu quando o condutor passava perto de um celeiro. O dono do celeiro emprestou ferramentas e os dois recolocaram a roda antes de anoitecer."),
        ("uma lanterna sem pilhas", "ficou esquecida no bolso do casaco. Quando faltou luz, Lúcia encontrou uma caixa de pilhas na gaveta e iluminou o corredor para os vizinhos saírem."),
        ("uma porta que abre sozinha", "abriu pela primeira vez durante o almoço. Ninguém percebeu que o gato havia mexido no trinco. Ao fim do dia, encontrou-se no corredor uma fila de pegadas pequenas."),
        ("um rio muito estreito", "encheu depressa com a chuva da madrugada. Os pescadores puxaram as canoas para a margem antes de a corrente subir. De manhã passaram o dia recuperando as redes que tinham soltado."),
        ("uma ponte construída com cordas", "balançou quando os viajantes passaram. Celso pousou a mochila e esperou o vento diminuir. Do outro lado, a dona da pousada acendeu uma luz para indicar o caminho."),
        ("uma vela acesa num barco vazio", "iluminava o casco ao longe. As pessoas no cais chamaram o barqueiro e soltaram uma linha. Quando o barco chegou perto, havia apenas um chapéu molhado junto da vela."),
        ("uma bicicleta emprestada", "precisou de reparo antes de atravessar o bairro. A corrente tinha se prendido no portão. Dona Rosa trouxe um pano e ajudou a menina a liberar as rodas."),
        ("um mapa com uma rua que ninguém conhece", "levou os irmãos até um beco escondido atrás de uma feira. Na última casa havia uma placa com o nome da rua. O morador contou que a rua tinha desaparecido dos mapas novos."),
        ("uma caixa pesada na calçada", "bloqueou a passagem dos pedestres. Uma funcionária da padaria trouxe um carrinho para empurrá-la. Dentro da caixa encontraram ferramentas de um marceneiro que voltaria mais tarde."),
        ("um guarda-chuva virado pelo vento", "escapou da mão do rapaz na esquina. A vizinha que viu de longe segurou a ponta antes que ele caísse na rua. De volta à marquise, os dois dobraram o arame com cuidado."),
        ("uma concha esquecida numa janela", "guardou areia suficiente para fazer um pequeno caminho no parapeito. A menina viu o rastro ao acordar. Seguiu os grãos até onde o irmão tinha escondido a outra concha."),
        ("um ônibus que passa na madrugada", "levava pouca gente e parava em todos os pontos. A motorista viu um homem carregar sacos de pão para o abrigo. Adiantou a parada para ele poder atravessar a rua com calma."),
        ("uma chave dentro de um bolo", "apareceu quando Júlia cortou a segunda fatia. Ela lavou a chave e testou a fechadura da caixa de receitas. Lá encontrou o caderno onde a avó anotava seus pães."),
        ("uma câmara de ar furada", "fez o pneu murchar perto do jardim. O rapaz empurrou a bicicleta até um banco, limpou o furo e aplicou um remendo. Antes de voltar, pediu emprestada a bomba de ar do porteiro."),
        ("uma janela que dá para dois jardins", "confundiu a visitante. Pela manhã, via flores amarelas. À noite, aparecia um pomar. Ela decidiu deixar uma cesta no parapeito para descobrir quem cuidava das laranjeiras."),
        ("um pato que acompanha o trem", "corria durante os primeiros metros e parava ao chegar à cerca. A maquinista passou a deixar uma vasilha com água perto do posto. Quando as chuvas voltaram, o pato preferiu nadar no lago."),
        ("uma rua alagada durante a feira", "impediu a chegada da barraca de frutas. O vendedor abriu a carroceria do outro lado da praça e levou as cestas pela passagem seca. Os fregueses seguraram a lona enquanto ele armava a banca."),
        ("um sino antigo na escola", "tocou quando ninguém estava perto do pátio. A diretora subiu até a torre e viu um pássaro puxar o cordão para arrancar uma linha. Ela trouxe folhas secas para ajudar o pássaro com o ninho."),
        ("uma mala perdida na estação", "ficou o dia todo num banco perto da bilheteria. O zelador viu uma etiqueta e avisou o dono pelo balcão de informações. A mala voltou no trem das oito para quem a tinha esquecido."),
        ("um rio que baixa de repente", "deixou as canoas presas na lama. Os moradores estenderam tábuas para puxar os barcos pela margem. No fundo, descobriram os primeiros tijolos de uma antiga passagem de pedra."),
        ("um bloco de gelo no correio", "derreteu antes de ser colocado no caminhão. De dentro da caixa caiu um envelope impermeável. A carteirinha entregou a carta e contou à criança que o gelo tinha protegido um recado durante a viagem."),
        ("uma bússola encontrada no porto", "ficou com a agulha presa depois de cair na água. O marinheiro secou a peça e achou um fio de cobre segurando o ponteiro. Quando o fio soltou, a agulha voltou a mostrar o norte."),
        ("uma prancha escorregadia no quintal", "deslizou para fora da varanda com a garoa. Murilo prendeu uma tira de tecido na madeira para ficar firme. Usaram a prancha como rampa para trazer uma bicicleta para dentro."),
        ("uma máquina de escrever no sótão", "tinha uma folha amarela enrolada no rolo. Sílvia leu a primeira linha e reconheceu a história que o avô contava na hora do jantar. No dia seguinte, começou a escrever a última página."),
        ("um volante que gira sem mexer as rodas", "deixou o carrinho parado na curva. A menina o empurrou até a grama e observou a haste embaixo do banco. Recolocou o pino com uma moeda e levou o carrinho de volta pelo caminho plano."),
        ("uma mochila que se abre na subida", "espalhou folhas pelo caminho. Ícaro desceu alguns degraus para pegar o papel preso numa árvore. Juntou os objetos e amarrou as duas pontas da alça antes de seguir."),
    ],
    "validacao": [
        ("um carrinho atolado no jardim", "parou no meio da lama. O jardineiro arrumou duas placas para as rodas saírem do buraco. Depois cobriu o caminho com pedrinhas para que o carrinho passasse no dia seguinte."),
        ("uma roda solta no galpão", "rolou até a porta e derrubou uma caixa de pregos. Iolanda recolheu os pregos e pôs a roda no suporte. Na manhã seguinte, o dono do galpão encontrou a peça no lugar correto."),
        ("um remo deixado na praça", "parecia fora do lugar junto ao banco. A guarda encontrou o número do clube gravado na madeira. Guardou o remo na sede e avisou o clube para alguém buscar."),
    ],
    "teste": [
        ("uma ampulheta que caiu da estante", "quebrou perto da janela. Os grãos passaram pelas frestas do piso. A artesã recolheu a areia e usou uma garrafa limpa para reconstruir a ampulheta."),
        ("uma canoa extraviada na ilha", "ficou do outro lado da ilha quando a maré mudou. A pescadora fez um sinal com a camiseta para pedir ajuda. Um vizinho puxou a canoa para a margem com uma corda comprida."),
        ("um espelho de feira que escurece sozinho", "escureceu quando o vendedor abriu a barraca. Pela parte de trás, percebeu um pedaço de pano preso ao vidro. Tirou o pano e viu aparecer o reflexo da praça."),
    ],
}

SINAL_CANSACO="O usuário relata cansaço. Responda a esse relato."
MAGIA=b"AYNILOR1"


def inicio(tema):
    a,b=tema.split(" ",1)
    return {"um":"O","uma":"A"}[a]+" "+b


def casos(split):
    acao={"treino":["Escreva uma história sobre ","Crie um conto sobre ","Imagine uma narrativa envolvendo "],
          "validacao":["Conta uma história curta sobre "],"teste":["Invente um conto sobre "]}[split]
    for tema,continuacao in NARRATIVAS[split]:
        for a in acao:
            yield {"turnos":[[a+tema+".",inicio(tema)+" "+continuacao]],"inicio":inicio(tema),"grupo":"narrativa"}
    for e,r in CASUAIS[split]:
        cansaco=any(x in e.lower() for x in ("energia","pique","drenou","plantão","quebrado","acabada","exaust"))
        yield {"turnos":[[e,r]],"inicio":"","contexto":SINAL_CANSACO if cansaco else None,"grupo":"relato"}


def preparar(t,caso):
    bruto=caso["turnos"][0][1]
    com_prefixo = caso["inicio"]
    r={**caso,"turnos":[[caso["turnos"][0][0],com_prefixo]]}
    prefixo,_=codificar_dialogo(t,r)
    ids=t.encode(bruto[len(com_prefixo):]).ids+[2]
    # O BPE do prefixo e da continuação é calculado separadamente, como no Worker.
    x=torch.tensor([*prefixo[:-1],*ids[:-1]],dtype=torch.long)
    y=torch.tensor(ids,dtype=torch.long)
    return x,y


class Adaptador(nn.Module):
    def __init__(self, dim, vocab, rank):
        super().__init__()
        self.a=nn.Linear(dim,rank,bias=False)
        self.b=nn.Linear(rank,vocab,bias=False)
        nn.init.normal_(self.a.weight,std=.03)
        nn.init.zeros_(self.b.weight)

    def forward(self, h):
        return self.b(self.a(h))


@torch.no_grad()
def extrair(modelo,t,registros):
    hs, logits, ys = [],[],[]
    for r in registros:
        x,y=preparar(t,r)
        h=modelo.representar(x.unsqueeze(0))[0,-len(y):]
        hs.append(h)
        logits.append(F.linear(h,modelo.emb.weight))
        ys.append(y)
    return tuple(torch.cat(s) for s in (hs,logits,ys))


@torch.no_grad()
def avaliar(delta,lotes):
    h,base,y=lotes
    original=F.cross_entropy(base,y).item()
    alterado=F.cross_entropy(base+delta(h),y).item()
    return {"posicoes":len(y),"perdaOriginal":original,"perdaAdaptada":alterado,"pplOriginal":math.exp(original),"pplAdaptada":math.exp(alterado)}


def executar(a):
    torch.set_num_threads(1)
    torch.manual_seed(4087)
    c=Config(**PERFIS[a.perfil])
    modelo,tr=carregar_treinado(a.checkpoint,c)
    if hash_arquivo(a.tokenizador.with_name("tokenizador.json"))!=tr["contrato"]["tokenizador"]:
        raise ValueError("Vocabulário incompatível")
    aplicar_quantizacao(modelo)
    t=carregar(a.tokenizador)
    dados={k:[r for r in casos(k) if a.grupo=="misto" or r["grupo"]==a.grupo] for k in ("treino","validacao","teste")}
    treino,val=[extrair(modelo,t,dados[k]) for k in ("treino","validacao")]
    delta=Adaptador(c.dim,c.vocab,a.rank)
    iniciais=[p.detach().clone() for p in delta.parameters()]
    opt=torch.optim.AdamW(delta.parameters(),lr=a.taxa,weight_decay=.07)
    g=torch.Generator().manual_seed(6211)
    curvas=[]
    melhor=math.inf
    a.relatorio.parent.mkdir(parents=True,exist_ok=True)
    inicio_tempo=time.monotonic()
    for passo in range(1,a.passos+1):
        uni=torch.randint(len(treino[-1]),(144,),generator=g)
        h,base,y=(x[uni] for x in treino)
        acrescimo=delta(h)
        loss=F.cross_entropy(base+acrescimo,y)+a.regularizacao*acrescimo.square().mean()
        opt.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(delta.parameters(),1.,error_if_nonfinite=True)
        opt.step()
        if passo%a.avaliar==0 or passo==a.passos:
            v=avaliar(delta,val)
            curvas.append({"passo":passo,"perdaTreino":float(loss.detach()),"validacao":v})
            if v["perdaAdaptada"]<melhor:
                melhor=v["perdaAdaptada"]
                salvar_checkpoint(a.relatorio.with_suffix(".pt"),{"modelo":delta.state_dict(),"opt":opt.state_dict(),"passo":passo,"ordem":g.get_state()})
    ck=torch.load(a.relatorio.with_suffix(".pt"),weights_only=True)
    delta.load_state_dict(ck["modelo"])
    grupos=("narrativa","relato") if a.grupo=="misto" else (a.grupo,)
    medidas={s:{k:avaliar(delta,extrair(modelo,t,[r for r in dados[s] if r["grupo"]==k]))
                for k in grupos} for s in ("validacao","teste")}
    base=a.catalogo/"manifesto.json"
    m=json.loads(base.read_text())
    if hash_arquivo(a.catalogo/"pesos.bin")!=m["weights"]["sha256"]:
        raise ValueError("Catálogo adulterado")
    destino=a.catalogo/"estilo.bin"
    with destino.open("wb") as f:
        f.write(MAGIA)
        for p in delta.parameters(): f.write(p.detach().numpy().astype("<f4").tobytes())
    desc={"version":1,"format":"AYNILOR1","rank":a.rank,"grupo":a.grupo,"baseSha256":m["weights"]["sha256"],
          "parameters":sum(p.numel() for p in delta.parameters()),"weights":{"file":destino.name,"bytes":destino.stat().st_size,"sha256":hash_arquivo(destino)}}
    m["estilo"]=desc
    salvar_json(base,m)
    salvar_json(a.relatorio,{"artefato":desc,"perfil":a.perfil,"seed":4087,"passo":ck["passo"],"parametrosAlterados":sum(int((u!=v).sum()) for u,v in zip(iniciais,delta.parameters())),
                             "posicoesProcessadas":144*ck["passo"],"congelados":sum(p.numel() for p in modelo.parameters()),
                             "medidas":medidas,"curva":curvas,"casos":{k:len(v) for k,v in dados.items()},"tempoS":time.monotonic()-inicio_tempo,
                             "rssPicoKiB":resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,"data":datetime.now(timezone.utc).isoformat()})
    print(json.dumps(medidas),flush=True)


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    for campo in ("checkpoint","tokenizador","catalogo","relatorio"):
        p.add_argument("--"+campo,type=Path,required=True)
    p.add_argument("--perfil",choices=("leve","micro"),required=True)
    p.add_argument("--rank",type=int,choices=(8,12,16,24),default=16)
    p.add_argument("--passos",type=int,default=320)
    p.add_argument("--taxa",type=float,default=.012)
    p.add_argument("--regularizacao",type=float,default=.0012)
    p.add_argument("--avaliar",type=int,default=40)
    p.add_argument("--grupo",choices=("misto","narrativa","relato"),default="misto")
    executar(p.parse_args())
