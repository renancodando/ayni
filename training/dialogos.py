"""Dados conversacionais originais e tarefas geradas de contexto, com splits por formulação."""

import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import random
import unicodedata

from artefato import salvar_json
from dados import validar_dialogo

# Em cada grupo, formulações de validação e teste foram reservadas antes do ajuste.
COTIDIANO = [
    ("saudacao", [
        "Olá, Ayni, tudo bem com você?", "Oi! Como você está?", "E aí, tudo certo por aí?",
        "Bom dia! Como vai?", "Opa, beleza?", "Boa tarde, podemos conversar?", "Oi, td bem?", "Tudo tranquilo?",
    ], ["Oie, tudo em ordem por aí?", "Salve, como c tá hoje?"], ["Fala, tudo certim?", "Oi, como andam as coisas aí?"],
     ["Oi! Tudo certo por aqui. Como você está?", "Olá! Como está o seu dia?", "Oi! Bom falar com você. O que está acontecendo hoje?"]),
    ("cansaco", [
        "Tô cansado hoje", "Trabalhei muito o dia inteiro e estou sem energia", "Cheguei esgotada do trabalho",
        "Dia puxado, n tenho energia pra nada", "Acordei mto cansada", "Preciso descansar um pouco",
        "Estudei até tarde e tô bem cansada", "Tô sem pique depois do trabalho",
    ], ["Minha energia acabou depois da aula", "hj foi corrido e fiquei exausta"], ["voltei moído do trampo", "Tô só o pó depois desse dia"],
     ["Parece que foi um dia puxado. Você conseguiu descansar um pouco?", "Dia corrido cansa mesmo. Uma pausa pode ajudar. Quer me contar como foi?", "Você parece sem energia. Tem algo que possa ficar para depois?"]),
    ("confusao", [
        "Não entendi o que você quis dizer", "Explica de novo, por favor", "Não saquei essa parte",
        "Pode repetir com palavras mais simples?", "Fiquei confuso", "Me perdi nessa explicação",
        "N entendi. Dá pra explicar melhor?", "Conta isso dnv, mais devagar",
    ], ["Essa parte ficou meio embaralhada para mim", "Não peguei a ideia inteira"], ["n acompanhei o pedaço do meio", "Dá pra pôr de outro jeito?"],
     ["Posso explicar de outra forma. Qual parte ficou confusa?", "Claro. Me diga onde você se perdeu, e eu tento retomar dali.", "Vamos por partes. O que você quer que eu explique primeiro?"]),
    ("agradecimento", [
        "Muito obrigada pela ajuda", "Valeu pela explicação", "Obrigado, me ajudou bastante",
        "Agradeço de verdade", "Valeu demais!", "Foi de muita ajuda, obrigada", "Brigadão pela força",
        "Deu certo, obrigada por me ajudar",
    ], ["Ajudou muito, valeu mesmo", "Fiquei grata pela explicação"], ["Valeu pela moral", "Te agradeço por ter clareado isso"],
     ["De nada! Se surgir outra dúvida, pode perguntar.", "Que bom que ajudou!", "De nada. Podemos continuar de onde paramos quando você quiser."]),
    ("despedida", [
        "Até amanhã!", "Preciso sair agora. Tchau!", "Até a próxima", "Boa noite, vou dormir",
        "Vou nessa, até mais", "Depois a gente conversa", "Tchau, vou desligar", "Vou embora. Nos vemos!",
    ], ["Vou encerrar por hoje. Até breve!", "Deixo pra continuar outro dia. Tchau!"], ["Fui, depois nóis troca ideia", "Vou indo, boa noite!"],
     ["Até mais! Podemos retomar quando você voltar.", "Tchau! Até a próxima.", "Boa noite! A gente continua depois."]),
    ("planejamento", [
        "Quero aprender uma coisa mas não sei por onde começar", "Vamos montar um plano de estudos?",
        "Preciso organizar minhas tarefas da semana", "Como posso dividir o trabalho em passos menores?",
        "Me ajuda a planejar o que vou fazer amanhã", "Quero organizar meus horários", "Tenho muitas coisas pra fazer",
        "Quero começar a estudar hoje e tô sem plano",
    ], ["Tenho várias tarefas e não sei qual vem primeiro", "Queria pôr meu estudo em ordem"], ["me ajuda a caber com as tarefas na tarde", "Quero sair do zero com um plano de estudo"],
     ["Vamos escolher um objetivo e separar o primeiro passo. O que você precisa terminar primeiro?", "Podemos listar as tarefas e organizar por prazo. Qual delas tem a data mais próxima?", "Comece com algo que caiba no tempo disponível. Quanto tempo você tem agora?"]),
    ("criatividade", [
        "Quero ideias para começar uma história", "Me ajuda a criar um personagem", "Como posso começar uma narrativa?",
        "Quero escrever uma aventura mas não tenho ideia", "Pense num ponto de partida para um conto",
        "Pode sugerir ideias para uma história curta?", "Bora inventar uma história?", "Me dá uma ideia criativa pra escrever",
    ], ["Quero bolar uma história e travei na primeira cena", "Tem uma sugestão para um conto de aventura?"], ["me dá uma faísca pra inventar um conto", "Queria um começo diferente pra uma narrativa"],
     ["Podemos começar com alguém que encontra um objeto fora do lugar. Que tipo de história você quer escrever?", "Imagine uma personagem que recebe um bilhete sem assinatura. O que ela faria primeiro?", "Um começo possível é uma mudança inesperada na rotina. Você prefere algo cotidiano ou fantástico?"]),
    ("clareza", [
        "Esqueci de dizer qual assunto eu queria", "Isso que fiz deu errado, e agora?", "E sobre aquilo de antes?",
        "Como faço isso?", "Você pode resolver aquilo pra mim?", "O que aconteceu com aquela coisa?",
        "Dá pra me ajudar com isso aí?", "Me responde o que eu quero saber",
    ], ["E aí, como eu prossigo com aquilo?", "Tem como resolver sobre a parada que falei?"], ["Me ajuda a destravar aquela parte?", "e o trem que ficou faltando, como faz?"],
     ["Posso ajudar. Do que estamos falando exatamente?", "Preciso de um pouco mais de contexto. Que parte você quer resolver?", "Pode me dizer o assunto ou mostrar um exemplo do que aconteceu?"]),
    ("correcao", [
        "Você entendeu errado o que eu disse", "Sua resposta ficou diferente do que eu perguntei",
        "Não foi isso que eu quis dizer", "Preciso corrigir um detalhe da sua resposta",
        "O sentido era outro", "Achei um erro na explicação", "Não era bem isso", "Vc confundiu as coisas",
    ], ["Acho que você interpretou a pergunta de outro jeito", "Quero acertar uma informação que ficou errada"],
     ["c pegou pelo lado errado", "Tem uma parte da resposta que precisa de ajuste"],
     ["Entendi. Qual parte da resposta deve mudar?", "Vamos revisar. Pode me dizer o que você quis dizer?", "Pode mostrar o ponto que está errado para eu corrigir a interpretação?"]),
    ("assunto", [
        "Vamos conversar sobre outro assunto?", "Quero mudar de assunto", "Deixa isso para depois",
        "Prefiro falar de outra coisa", "Podemos trocar de tema?", "Agora quero falar de uma coisa diferente",
        "Cansei desse assunto", "Bora falar de outra parada",
    ], ["Quero deixar esse tema em pausa", "Podemos sair desse tópico agora?"], ["vamo virar a página desse papo", "Queria puxar um tema diferente"],
     ["Claro. Sobre o que você quer falar agora?", "Tudo bem. Podemos deixar esse assunto para depois. Qual é o próximo?", "Vamos mudar. Tem algum tema em mente?"]),
    ("confirmacao", [
        "Agora entendi o que você explicou", "Ficou claro", "Ah, saquei!", "Isso faz sentido agora",
        "Entendi finalmente", "Parece que agora compreendi", "Peguei a ideia, tudo certo", "Agr fez sentido",
    ], ["Agora consegui acompanhar a ideia", "A explicação encaixou"], ["fechou, consegui sacar", "Agora caiu a ficha de como funciona"],
     ["Ótimo. Quer testar a ideia com um exemplo?", "Que bom que ficou claro. Quer continuar?", "Certo. Podemos avançar quando você quiser."]),
    ("incerteza", [
        "Tenho uma pergunta e não encontrei informação suficiente", "E se a gente não souber a resposta?",
        "Como saber se uma informação é confiável?", "Não tenho certeza de que isso é verdade",
        "O que dá pra responder quando faltam dados?", "Tenho dúvidas sobre a certeza dessa conclusão",
        "Essa ideia precisa de mais provas", "A gente pode verificar antes de afirmar?",
    ], ["Ainda falta evidência para fechar essa conclusão", "Como lidar com uma informação que pode estar errada?"], ["Isso parece chute, dá pra conferir?", "Quais dados faltam para ter clareza?"],
     ["Vale identificar o que já sabemos e o que ainda precisa de evidência. Qual informação está em dúvida?", "Podemos verificar a fonte e procurar evidências independentes antes de concluir.", "Se faltam dados, vale explicitar a dúvida e procurar outra fonte. O que já foi verificado?"]),
]

ASSUNTOS = {
    "animais": [
        ["cachorro mamífero doméstico", "gato felino de estimação", "animais vertebrados", "cuidados com cães e gatos", "um cão brinca com seu filhote", "o felino caça à noite"],
        ["bichos que vivem em casa", "alimentar um gato doméstico"], ["cuide dos filhotes", "o cachorro da vizinhança"],
    ],
    "astronomia": [
        ["planeta que orbita uma estrela", "sistema solar e seus planetas", "corpos celestes", "observar estrelas com um telescópio", "astro rochoso e satélite", "órbita de um planeta"],
        ["o céu estrelado pela lente do telescópio", "os anéis de Saturno"], ["observação do brilho lunar", "trajeto do astro em torno do Sol"],
    ],
    "musica": [
        ["melodia tocada no violão", "instrumentos de uma orquestra", "ritmo de uma canção", "partitura musical", "acordes no piano", "banda tocando ao vivo"],
        ["sons de um concerto no teatro", "ensaiar uma música"], ["tocar acordes na guitarra", "organizar um coral"],
    ],
    "culinaria": [
        ["preparar almoço na cozinha", "cortar legumes para a sopa", "receita de bolo no forno", "ingredientes para assar pão", "cozinhar feijão", "misturar farinha e açúcar"],
        ["temperar os legumes no almoço", "cozinhar uma refeição"], ["fazer o jantar com legumes", "assar massa na cozinha"],
    ],
    "transporte": [
        ["horários de ônibus e trem", "viajar de metrô", "trajeto de carro", "transporte público", "bilhete da estação", "pedalar na ciclovia"],
        ["passagem de ônibus na rodoviária", "viagem de bicicleta"], ["pegar a linha de metrô", "bilhete para viajar de trem"],
    ],
    "plantas": [
        ["regar as plantas no jardim", "semente que vira árvore", "folhas e raízes", "horta com mudas de alface", "plantar uma flor no vaso", "crescimento vegetal"],
        ["cultivar uma árvore frutífera", "mudas na estufa"], ["plantinha do canteiro", "terra para plantar alface"],
    ],
}

PREFIXOS = ["", "Ayni, ", "Me diz uma coisa. ", "Ei, "]
ITENS = {
    "treino": {
        "nomes": ["Lia", "Caio", "Dora", "Teo", "Rita", "Luan", "Nina", "Bia", "Rui", "Ivo", "Zeca", "Leila"],
        "objetos": ["livro", "chave", "lápis", "caderno", "mapa", "estojo", "copo", "lenço", "bilhete", "guardanapo", "sino", "casaco"],
        "lugares": ["armário", "jardim", "balcão", "quarto", "escritório", "corredor", "pátio", "prateleira"],
    },
    "validacao": {"nomes":["Maia","Nara","Iuri","Sofia"], "objetos":["anel","mochila","cordão","agenda"], "lugares":["garagem","vestiário","salão","sótão"]},
    "teste": {"nomes":["Joana","Ravi","Mara","Ciro","Ísis","Leo"], "objetos":["apito","porta-retrato","luva","cartão","envelope","pincel"], "lugares":["biblioteca","varanda","oficina","terraço","depósito","cozinha"]},
}


def resposta(*turnos, **dados):
    return {"turnos": list(turnos), **dados}


def contextual(split, seed):
    itens = ITENS[split]
    rng = random.Random(seed)
    n = {"treino": 768, "validacao": 36, "teste": 48}[split]
    moldes_pergunta = {
        "treino": ("Qual objeto {nome} guardou?", "O que {nome} pegou?", "Me fala qual item ficou com {nome}."),
        "validacao": ("Você lembra o objeto de {nome}?", "Qual foi o item da pessoa chamada {nome}?"),
        "teste": ("Que item estava com {nome}?", "Pode dizer o que ficou com {nome}?", "Me diz o objeto que {nome} levou."),
    }[split]
    for i in range(n):
        a, b = rng.sample(itens["nomes"], 2)
        x, y = rng.sample(itens["objetos"], 2)
        l, m = rng.sample(itens["lugares"], 2)
        q = moldes_pergunta[i%len(moldes_pergunta)].format(nome=a)
        fonte = f"{a} guardou o objeto {x} em {l}. {b} guardou o objeto {y} em {m}."
        if i % 4 == 0:
            yield resposta((fonte, "Entendi a anotação."), (q, f"{a} guardou o objeto {x}."),
                            categoria="multiturno", esperado=x, distrator=y)
        elif i % 4 == 1:
            fonte = f"{b} levou o objeto {y} de {m}. {a} levou o objeto {x} de {l}."
            yield resposta((q, f"O objeto de {a} era {x}."), contexto=fonte,
                            categoria="contexto", esperado=x, distrator=y)
        elif i % 4 == 2:
            fonte = f"{a} não pegou o objeto {y}. {a} pegou o objeto {x}."
            yield resposta((q, f"{a} pegou o objeto {x}."), contexto=fonte,
                            categoria="negacao", esperado=x, distrator=y)
        else:
            yield resposta((q, f"Não há informação sobre o objeto de {a}."),
                            contexto=f"{b} guardou o objeto {y} em {m}.",
                            categoria="abstencao", esperado="não", distrator=y)


def gerar(destino, pares=None):
    destino.mkdir(parents=True, exist_ok=True)
    grupos = {c: [] for c in ("treino", "validacao", "teste")}
    semantica = {c: [] for c in grupos}
    for classe, *partes, respostas in COTIDIANO:
        for i, (split, frases) in enumerate(zip(grupos, partes)):
            for j, frase in enumerate(frases):
                semantica[split].append({"classe": classe, "texto": frase})
                for k, pre in enumerate(PREFIXOS if i == 0 else [""]):
                    pergunta = pre+frase if not pre else pre+frase[0].lower()+frase[1:]
                    grupos[split].append(resposta((pergunta, respostas[(j+k)%len(respostas)]), categoria=classe))
    for classe, partes in ASSUNTOS.items():
        for split, itens in zip(grupos, partes):
            semantica[split].extend({"classe":classe, "texto":a} for a in itens)
    for i, split in enumerate(grupos):
        grupos[split].extend(contextual(split, 4021+i))
    origem_legada = None
    if pares:
        if pares.stat().st_size > 160_000:
            raise ValueError("Arquivo de pares legados grande demais")
        bruto = pares.read_bytes()
        doc = json.loads(bruto)
        if doc.get("formato") != "rncweb.ayni.pares-autorizados" or doc.get("versao") != 1:
            raise ValueError("Formato de pares legados inválido")
        for k, limite in (("treino", 64), ("validacao", 16)):
            if not isinstance(doc.get(k), list) or len(doc[k]) > limite:
                raise ValueError("Conjunto de pares legados inválido")
            grupos[k].extend(resposta((e["entrada"], e["saida"]), categoria="local-autorizado") for e in doc[k])
        origem_legada = {"sha256":sha256(bruto).hexdigest(), "treino":len(doc["treino"]), "validacao":len(doc["validacao"])}
    vistos = {}
    resultados = {}
    for split, lista in grupos.items():
        unicos = {}
        for r in lista:
            r["turnos"] = [list(t) for t in r["turnos"]]
            validar_dialogo(r)
            ultima = unicodedata.normalize("NFC", r["turnos"][-1][0]).casefold().strip()
            if vistos.setdefault(ultima, split) != split:
                raise ValueError(f"Vazamento de pergunta entre partições: {ultima}")
            chave = json.dumps([r.get("contexto"), r["turnos"]], ensure_ascii=False)
            unicos.setdefault(chave, r)
        lista = list(unicos.values())
        blob = "\n".join(json.dumps(r, ensure_ascii=False) for r in lista).encode()+b"\n"
        (destino/(split+".jsonl")).write_bytes(blob)
        resultados[split] = {"registros":len(lista), "sha256":sha256(blob).hexdigest(),
                             "categorias":dict(Counter(r["categoria"] for r in lista))}
        (destino/("semantica-"+split+".jsonl")).write_text(
            "\n".join(json.dumps(s, ensure_ascii=False) for s in semantica[split])+"\n", encoding="utf-8")
    salvar_json(destino/"proveniencia.json", {"versao":1,"corpus":"ayni-dialogos/1",
                "origem":"Amostras originais e gerador determinístico deste projeto",
                "autorizados":origem_legada,"particoes":resultados})
    print(json.dumps({k: v["registros"] for k, v in resultados.items()}), flush=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--saida", type=Path, required=True)
    p.add_argument("--pares-legados", type=Path)
    a = p.parse_args()
    gerar(a.saida, a.pares_legados)
