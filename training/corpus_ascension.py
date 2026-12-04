"""Prepara frases contemporâneas e diálogos com snapshots verificados. Nenhuma rede em execução."""

import argparse
import bz2
from collections import Counter
import gzip
from hashlib import sha256
import json
from pathlib import Path
import random
import re
import shutil
import unicodedata

import numpy as np

from artefato import salvar_json
from corpus import Deduplicador
from dados import codificar_dialogo, hash_arquivo, validar_dialogo
from tokenizador import BOS, EOS, carregar


FONTES = json.loads(Path(__file__).with_name("fontes.json").read_text())
PARTICOES = ("teste", "validacao", "treino")
PRIVADO = re.compile(r"https?://|\b[^\s@]+@[^\s@]+\.[a-z]{2,}\b|(?:\d[. ()+-]*){9,}|\[redacted\]|\b(?:senha|password|token)\s*[:=]\s*\S", re.I)


def verificar(arquivo, nome, limite):
    if arquivo.stat().st_size > limite or hash_arquivo(arquivo) != FONTES[nome]["sha256"]:
        raise ValueError("Snapshot incompatível de "+nome)


def texto_limpo(texto, minimo=5, maximo=1800):
    if not isinstance(texto, str) or not minimo <= len(texto) <= maximo or PRIVADO.search(texto):
        return None
    t = unicodedata.normalize("NFC", texto.strip())
    t = "\n".join(" ".join(linha.split()) for linha in t.splitlines())
    if "\ufffd" in t or any(unicodedata.category(c) in ("Cc","Cs") and c!="\n" for c in t):
        return None
    if sum(c.isalpha() for c in t) < max(3,.48*len(t)) or len(set(t.casefold().split())) < 2:
        return None
    return t


def separar(grupo):
    n = int.from_bytes(sha256(grupo.encode()).digest()[:4],"little")%100
    return "teste" if n < 5 else "validacao" if n < 12 else "treino"


def preparar_texto(arquivo, base, destino):
    verificar(arquivo,"tatoeba",40_000_000)
    destino.mkdir(parents=True,exist_ok=True)
    info = json.loads((base/"corpus.json").read_text())
    for n in ("tokenizador.json","tokenizers.json"):
        shutil.copyfile(base/n,destino/n)
    t = carregar(destino/"tokenizers.json")
    corpus = {k:[] for k in PARTICOES}
    descartes = Counter()
    with bz2.open(arquivo,"rt",encoding="utf-8",errors="strict") as f:
        for linha in f:
            campos = linha.rstrip("\n").split("\t")
            if len(campos)!=6 or campos[1]!="por" or not campos[0].isdigit() or not campos[3] or campos[3]=="\\N":
                descartes["semAtribuicaoOuIdioma"] += 1
                continue
            limpo = texto_limpo(campos[2],minimo=12,maximo=460)
            if not limpo:
                descartes["textoFiltrado"] += 1
                continue
            k = separar("tatoeba:"+campos[3])
            corpus[k].append((campos[0],limpo))
    dedup = Deduplicador()
    particoes, atribuicoes = {}, {}
    for k,dados in corpus.items():
        rng = random.Random(7451)
        rng.shuffle(dados)
        unicos = [(ident,frase) for ident,frase in dados if dedup.adicionar(frase)]
        caminho = destino/(k+".u16")
        tokens = set()
        posicoes = 0
        with caminho.open("wb") as f:
            for inicio in range(0,len(unicos),1024):
                lote = [s for _,s in unicos[inicio:inicio+1024]]
                ids = [x for item in t.encode_batch(lote) for x in (BOS,*item.ids,EOS)]
                f.write(np.asarray(ids,dtype="<u2").tobytes())
                tokens.update(ids)
                posicoes += len(ids)
        particoes[k] = {"arquivo":caminho.name,"tokens":posicoes,"idsDistintos":len(tokens),"obras":len(unicos),"sha256":hash_arquivo(caminho)}
        id_file = destino/(k+"-tatoeba-ids.txt")
        id_file.write_text("\n".join(i for i,_ in unicos)+"\n",encoding="utf-8")
        atribuicoes[k] = {"arquivo":id_file.name,"sha256":hash_arquivo(id_file)}
    meta = {"versao":1,"corpus":"ayni-tatoeba-pt/1","perfil":info["perfil"],"fonte":FONTES["tatoeba"],
            "vocabulario":t.get_vocab_size(),"descartes":{**descartes,**dedup.contagem},"particoes":particoes,
            "atribuicao":atribuicoes,"tokenizadorSha256":hash_arquivo(destino/"tokenizador.json")}
    salvar_json(destino/"corpus.json",meta)
    print(json.dumps(particoes,ensure_ascii=False),flush=True)


def dialogos_oasst(arquivo):
    verificar(arquivo,"oasst1",100_000_000)
    mensagens = {}
    with gzip.open(arquivo,"rt",encoding="utf-8",errors="strict") as f:
        for linha in f:
            obj = json.loads(linha)
            if obj.get("lang")!="pt-BR" or obj.get("synthetic") is not False or obj.get("model_name") or obj.get("deleted") or obj.get("review_result") is not True:
                continue
            labels = obj.get("labels") or {}
            valor = lambda k,default=0: labels.get(k,{}).get("value",default)
            if any(valor(k)>.15 for k in ("spam","lang_mismatch","pii","hate_speech","sexual_content","toxicity","violence","not_appropriate","fails_task")) or valor("quality")<.50:
                continue
            t = texto_limpo(obj.get("text"),maximo=1024)
            if t:
                mensagens[obj["message_id"]] = (obj.get("parent_id"),obj["message_tree_id"],obj["role"],obj.get("rank"),t)
    melhores = {}
    for identificador, (pai,_,papel,rank,texto) in mensagens.items():
        if papel!="assistant" or not pai or pai not in mensagens:
            continue
        com = (rank if type(rank) is int else 99, -len(texto), identificador)
        if pai not in melhores or com < melhores[pai]:
            melhores[pai] = com
    for pai,(_,__,identificador) in melhores.items():
        atual = identificador
        turnos = []
        arvore = mensagens[atual][1]
        while atual in mensagens and len(turnos)<4:
            prom,_,papel,_,resposta = mensagens[atual]
            item = mensagens.get(prom)
            if not item or papel!="assistant" or item[2]!="prompter" or item[1]!=arvore:
                break
            turnos.insert(0,[item[4],resposta])
            atual = item[0]
        if turnos:
            yield separar("oasst:"+arvore), {"turnos":turnos,"categoria":"oasst-humano-pt-br","origem":identificador}


CASUAIS = {
    "treino": [
        ("Acordei sem energia depois de arrumar a casa toda.","Arrumar a casa toda cansa mesmo. Dá para deixar o que falta para depois e fazer uma pausa agora."),
        ("Mal parei no serviço e cheguei acabada.","Foi um dia puxado. Se você puder, começa descansando um pouco. O que ficou para amanhã pode esperar."),
        ("O plantão foi intenso. Parece que corri o dia todo.","Depois de um plantão assim, faz sentido estar cansado. Torço para que você tenha um tempo de sossego hoje."),
        ("n peguei a ideia daquela parte", "Qual parte ficou confusa? Posso começar pelo exemplo e voltar aos detalhes depois."),
        ("Dá pra explicar de um jeito mais pé no chão?", "Claro. Vou partir de um exemplo concreto. Qual era a ideia que você queria entender?"),
        ("Valeu pela ajuda, tava travado nisso.","Que bom que você conseguiu sair do impasse."),
        ("Acabei de voltar da caminhada, bateu uma fome.","Uma caminhada pode abrir o apetite. Vai preparar algo agora ou quer pensar numa refeição rápida?"),
        ("Mudou o horário e agora nem sei por onde começo.","Olha primeiro para o que tem horário fixo. Em seguida, reorganiza as atividades que podem esperar."),
        ("Comecei a leitura ontem e fiquei perdida com os termos.","Marca os termos que aparecem várias vezes. Podemos ver o significado deles com as frases do texto."),
        ("A semana tá corrida e minha cabeça não desliga.","Parece que tem muita coisa competindo pela sua atenção. Escrever o que ficou pendente pode facilitar escolher o próximo passo."),
        ("Deu branco quando tentei explicar.","Volta para uma ideia central e apresenta um exemplo. Depois você pode acrescentar as partes que ficaram de fora."),
        ("Passei a tarde no sol e agora tô quebrado.","Uma tarde longa no sol pode cansar bastante. Que tal procurar um lugar mais fresco e descansar um pouco?"),
        ("Queria escrever alguma coisa mas só aparece abertura batida.","Começa por um detalhe que mude a situação. Um som estranho no meio de uma cena normal já dá ao leitor algo para investigar."),
        ("Fiquei feliz que a apresentação deu certo.","Que boa notícia. Dá para guardar o que funcionou na apresentação para quando precisar repetir a experiência."),
        ("Não concordei com a conclusão, mas curti os exemplos.","Podemos separar as duas coisas. Qual parte da conclusão entra em conflito com o que os exemplos mostram?"),
    ],
    "validacao": [
        ("Tô sem pique depois de um turno longo.","Você passou por um turno longo. Se tiver como, descansa antes de assumir outra tarefa."),
        ("Tem como refazer a explicação usando um exemplo concreto?","Posso. Diga qual foi o tema para eu escolher um exemplo que tenha relação."),
        ("Meu dia virou um monte de coisa ao mesmo tempo.","Começa pelo compromisso com horário mais próximo e deixa as tarefas flexíveis para depois."),
    ],
    "teste": [
        ("Parece que a mudança de apartamento drenou minha bateria.","Uma mudança exige bastante. Deixa as caixas que você não precisa hoje para outra hora e faz uma pausa."),
        ("Essa ideia ainda ficou embaralhada na minha cabeça.","Pode dizer qual relação entre as ideias ficou confusa? Assim eu explico exatamente esse ponto."),
        ("O plano de sábado furou e não pensei em possibilidade nenhuma.","Pode começar pelo que ainda está disponível no sábado e montar uma alternativa a partir disso."),
    ],
}

HISTORIAS = {
    "treino": [
        ("um relógio que adianta sozinho", "O relógio da sala pulava um minuto sempre que alguém escondia um segredo. A família só percebeu quando o jantar começou antes de a comida ficar pronta. Naquela noite, ninguém conseguiu chegar atrasado."),
        ("um trem que para numa estação vazia", "O trem parou numa estação sem placas. Uma única mala esperava no banco. A maquinista abriu a janela e ouviu o dono da mala chamando do outro lado dos trilhos."),
        ("uma lanterna embaixo da água", "A lanterna continuou acesa no fundo da piscina. Pela luz, Marina encontrou o brinco que tinha perdido. Quando voltou à superfície, viu um segundo brilho vindo de um ralo antigo."),
        ("uma árvore que bate à janela", "A árvore batia à janela nas noites de vento. Um dia o menino abriu o vidro e achou uma fita presa ao galho. Nela havia o endereço de alguém que morara na casa muitos anos antes."),
        ("um barco perdido entre neblina", "O barco perdeu de vista a margem quando a neblina fechou. A tripulação ouviu água batendo numa boia e seguiu o som. Encontrou um pequeno cais onde alguém acendia uma lâmpada para guiar quem precisasse."),
        ("um mapa feito de papel molhado", "O mapa de papel molhado perdeu quase todo o desenho. Só ficou um círculo que não aparecia na cópia seca. A trilha do círculo terminava onde o rio tinha mudado de curso."),
        ("uma roda que se soltou na estrada", "A roda saiu da carroça e desceu a estrada. Parou no quintal de uma oficina. O mecânico avisou o viajante e aproveitou para trocar a peça que ria de tão frouxa."),
        ("um patinete numa descida íngreme", "O patinete ganhou velocidade na descida. Joana desviou para um campo de grama e conseguiu parar. Na volta, subiu a rua devagar com o patinete debaixo do braço."),
        ("uma ponte que só aparece à noite", "A ponte aparecia depois que o sol sumia atrás do morro. Os moradores levavam lanternas para marcar o caminho de volta. Na noite mais escura, foi uma criança que encontrou o primeiro degrau."),
        ("um guarda-chuva esquecido no mercado", "O guarda-chuva passou a tarde no mercado. Deu sombra para uma caixa de tomates e protegeu um cachorro da chuva. Quando o dono voltou, o vendedor contou que só faltava ele cobrar aluguel."),
        ("um pássaro que aprende a assobiar", "O pássaro aprendeu o assobio usado para chamar o elevador. Em poucos dias todos os moradores paravam no andar de cima. A síndica teve de negociar com o pássaro para que a viagem voltasse ao normal."),
        ("uma biblioteca em um ônibus", "O ônibus da biblioteca estacionou perto do campo. Enquanto os outros escolhiam livros, Lia ouviu um passageiro pedir para devolver uma história que ainda não tinha terminado. Ela marcou a página e combinou de voltar na semana seguinte."),
    ],
    "validacao": [
        ("uma mochila que troca os objetos de lugar", "A mochila trocava lápis por sementes durante a noite. Alice guardou um apontador e encontrou uma muda no dia seguinte. Chamou os vizinhos para plantar as mudas na praça."),
        ("um carrinho abandonado na horta", "O carrinho ficou esquecido na horta e encheu de chuva. Uma família de sapos tomou conta dele. O menino construiu uma rampa para os animais entrarem e saírem."),
    ],
    "teste": [
        ("uma bicicleta que perde os freios", "A bicicleta perdeu os freios no meio da ladeira. A ciclista desviou para uma entrada de terra e deixou a subida desacelerar as rodas. Pediu ajuda ao padeiro e seguiu a pé até a oficina."),
        ("uma bússola que aponta para a última casa visitada", "A bússola puxou o ponteiro para o lugar de onde ela tinha saído. Em cada visita o norte mudava. No fim do dia, Sara usou a bússola para voltar à casa da amiga."),
        ("um sino que toca quando é esquecido", "O sino tocava sempre que a cidade parava de lembrar dele. Na reforma da praça o silêncio durou um mês. O dia em que a cidade inteira foi ver a praça pronta terminou com um único toque."),
    ],
}


def dialogos_fundamentados(registros):
    for caso in registros:
        if len(caso["turnos"])>9:
            continue
        fim = caso["resposta"]
        respostas = [f"{fim}.", f"Pelo que você disse, {fim}."] if fim else ["Você ainda não me contou isso.", "Não encontrei essa informação na conversa."]
        yield {"categoria":"contexto-"+caso["grupo"],"contexto":"\n".join(caso["turnos"]),
               "turnos":[[caso["pergunta"],respostas[int(sha256(caso["id"].encode()).hexdigest()[:2],16)%2]]]}


def ler_linhas(p):
    return [json.loads(l) for l in p.read_text(encoding="utf-8").splitlines() if l.strip()]


def preparar_dialogos(oasst, base, legados, contexto, reserva, destino, seq):
    destino.mkdir(parents=True,exist_ok=True)
    tok = carregar(base/"tokenizers.json")
    grupos = {k:[] for k in PARTICOES}
    for k,r in dialogos_oasst(oasst):
        grupos[k].append(r)
    for grupo in PARTICOES:
        conversas = grupos[grupo]
        conversas.extend({"categoria":"dialogo-cotidiano","turnos":[list(par)]} for par in CASUAIS[grupo])
        aberturas = {"treino":("Escreva uma história sobre ","Imagine um conto sobre ","Crie uma narrativa sobre "),
                     "validacao":("Conta uma história curta sobre ",),"teste":("Invente uma história envolvendo ",)}[grupo]
        conversas.extend({"categoria":"narrativa","turnos":[[pre+tema+".",r]]} for tema,r in HISTORIAS[grupo] for pre in aberturas)
        conversas.extend(ler_linhas(legados/(grupo+".jsonl")))
        # A reserva do ponteiro permanece isolada da seleção do Transformer.
        origem = reserva if grupo=="teste" else contexto
        itens = ler_linhas(origem/(grupo+".jsonl")) if origem else []
        rng = random.Random(9515)
        rng.shuffle(itens)
        conversas.extend(dialogos_fundamentados(itens[:1300 if grupo=="treino" else 260]))
    duplicatas = Deduplicador()
    vistos = {}
    particoes = {}
    for k,grupo in grupos.items():
        dados = []
        longos = cruzados = 0
        total = 0
        alvos = 0
        ids_distintos = set()
        por_grupo = Counter()
        for r in grupo:
            while len(r["turnos"])>1 and len(codificar_dialogo(tok,r)[0])>seq:
                r = {**r,"turnos":r["turnos"][1:]}
            validar_dialogo(r)
            ids,loss = codificar_dialogo(tok,r)
            if len(ids)>seq+1:
                longos += 1
                continue
            q = " ".join(re.findall(r"\w+",r["turnos"][-1][0].casefold()))
            if vistos.setdefault(q,k)!=k:
                cruzados += 1
                continue
            if not duplicatas.adicionar(r.get("contexto","")+" "+" ".join(x for par in r["turnos"] for x in par)):
                continue
            dados.append(r)
            por_grupo[r["categoria"]] += 1
            total += len(ids)-1
            alvos += int(loss.sum())
            ids_distintos.update(ids.tolist())
        random.Random(9517).shuffle(dados)
        p = destino/(k+".jsonl")
        p.write_text("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in dados),encoding="utf-8")
        particoes[k] = {"registros":len(dados),"posicoes":total,"alvos":alvos,"idsDistintos":len(ids_distintos),"sha256":hash_arquivo(p),
                        "categorias":dict(por_grupo),"longosDescartados":longos,"perguntasCruzadasDescartadas":cruzados}
    salvar_json(destino/"proveniencia.json",{"versao":1,"fonte":FONTES["oasst1"],"particoes":particoes,"deduplicacao":dict(duplicatas.contagem)})
    print(json.dumps(particoes,ensure_ascii=False),flush=True)


if __name__=="__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--base",type=Path,required=True)
    p.add_argument("--saida",type=Path,required=True)
    sub = p.add_subparsers(dest="tipo",required=True)
    t = sub.add_parser("texto")
    t.add_argument("--arquivo",type=Path,required=True)
    d = sub.add_parser("dialogos")
    for nome in ("oasst","legados","contexto"):
        d.add_argument("--"+nome,type=Path,required=True)
    d.add_argument("--reserva",type=Path)
    d.add_argument("--sequencia",type=int,default=256)
    a = p.parse_args()
    if a.tipo=="texto":
        preparar_texto(a.arquivo,a.base,a.saida)
    else:
        preparar_dialogos(a.oasst,a.base,a.legados,a.contexto,a.reserva,a.saida,a.sequencia)
