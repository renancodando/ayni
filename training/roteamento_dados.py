"""Famílias autorais de intenções. A avaliação reserva formulações completas."""

import argparse
from hashlib import sha256
import json
from pathlib import Path

from artefato import salvar_json
from dialogos import ASSUNTOS, COTIDIANO

# As barras verticais separam exemplos. Cada linha é uma partição.
ETIQUETAS = {
    "memoria": ("Você recorda o nome que mencionei?|Me diga qual objeto citei antes.|O que falei sobre minha irmã?|Vc lembra o lugar que escolhi ontem?|Recupere o horário que combinei.|Tem como retomar a última conversa?|Qual foi o primeiro plano que expliquei?",
                "Consulte o que eu tinha dito sobre isso.|Puxa da conversa o nome da pessoa que comentei.",
                "c lembra daql parada q falei antes?|Qual argumento eu tinha usado no começo desse papo?"),
    "matematica": ("Calcule quinze por cento de trinta.|Quanto dá 7 vezes 23?|Resolva x mais 2 igual a 9.|Some estas frações.|Pode calcular a mediana?|Encontre a probabilidade de sair cara.|Determine a área do retângulo.",
                   "Obtenha a média aritmética da amostra.|Calcule as raízes de uma equação.",
                   "Quanto fica um terço de uma dúzia?|Qual valor satisfaz as duas equações?"),
    "codigo": ("Como escrever uma função em JavaScript?|Implemente uma busca em Python.|Ajuda com este erro do meu código.|Como faço um loop no Rust?|Reveja esse trecho Lua.|Escreva um script para organizar textos.|Por que a compilação falhou?",
               "O código retorna um erro de tipo, como investigar?|Me ajuda a escolher a estrutura desse programa.",
               "Minha função quebrou quando recebeu uma lista vazia.|Como eu passo argumentos pra esse script?"),
    "comparacao": ("Qual a diferença entre os materiais?|Compare energia e potência.|Em que os métodos são parecidos?|Liste as semelhanças das opções.|Quais critérios distinguem essas propostas?|Faça um paralelo entre as teorias.|Em que um plano difere do outro?",
                   "Quero entender o que os conceitos têm em comum.|Como diferenciar as duas estratégias?",
                   "onde q os dois jeitos se parecem?|Coloque lado a lado a abordagem curta e a longa."),
    "conceito": ("O que significa capilaridade?|Defina entropia.|O que é um número primo?|Qual é o significado de equinócio?|O que caracteriza um mamífero?|Qual é a definição de empirismo?|O que são cadeias alimentares?",
                 "Que nome damos ao movimento da Terra em torno do Sol?|Você poderia definir reserva natural?",
                 "oq significa capacidade térmica?|Em que consiste uma relação de homonímia?"),
    "explicacao": ("Explique como a geada se forma.|Por que a areia esquenta rápido?|Como acontece a fotossíntese?|Quero entender por que o ferro oxida.|Me explica o funcionamento do motor elétrico.|Como a maré varia?|Por que esse procedimento funciona?",
                   "Qual é o processo que transforma leite em iogurte?|Explica como a memória depende da atenção.",
                   "Por que o vidro embaça perto do vapor?|cm q espalha a luz no nevoeiro?"),
    "conselho": ("Que conselho você me dá para estudar melhor?|O que faria no meu lugar?|Vale a pena aceitar esse convite?|Sugeriria algum caminho para pedir ajuda?|Como você recomenda lidar com o atraso?|Me dá uma dica para praticar desenho.|Como posso conversar melhor com o grupo?",
                 "O que você recomendaria para treinar uma habilidade nova?|Preciso de sua opinião sobre o que fazer numa reunião.",
                 "oq c faria no meu canto nessa situação?|Tem alguma orientação pra eu escolher uma solução?"),
    "exemplo": ("Dê um exemplo de algoritmo simples.|Mostre dois exemplos de metáfora.|Pode ilustrar isso com um caso?|Me dá um exemplo com números.|Sugira um exemplo prático da técnica.|Pode exemplificar a ideia de contraste?|Invente uma situação que sirva de exemplo.",
                "Queria ver um caso concreto disso.|Mostra uma instância em que isso acontece.",
                "Tem como dar um exemplo do dia a dia?|ilustra c um caso curto, pfv"),
    "ensino": ("Posso te ensinar o que é uma tangente.|Vou explicar uma coisa que aprendi.|Quero te ensinar a dobrar o papel.|Tenho um fato para acrescentar à memória.|Aprenda que baleia é mamífero.|Vou passar a definição de bússola.|Guarde este conceito que vou explicar.",
               "Descobri uma relação que posso te ensinar.|Vou te mostrar como funciona o processo.",
               "qro te ensinar um negócio q descobri|posso acrescentar uma coisa ao que c já sabe?"),
    "hipotese": ("E se a praça ficasse fechada?|Suponha que as hipóteses mudem.|O que aconteceria se tivesse chovido?|Na hipótese de o valor dobrar, o que muda?|Considere um mundo em que a regra falhe.|Se o elefante fosse menor, caberia?|O que mudaria em um cenário contrário?",
                 "Se fosse em outro mês, qual seria o efeito?|Considere uma situação em que nada se mova.",
                 "e se fosse diferente do jeito q a gente pensou?|Supondo que o material seja mais leve, o resultado muda?"),
    "relato": ("Arrumei meus livros no fim de semana.|Hoje encontrei um amigo que não via há meses.|A apresentação terminou agora.|Consegui entregar no prazo.|Voltei da feira com maçãs.|Fui à praia com minha irmã.|Passei a tarde consertando a janela.",
               "Ontem fiz um passeio diferente com a turma.|Finalmente cheguei em casa, já está escurecendo.",
               "mano, passei a tarde toda na biblioteca|hj atravessei a cidade pra encontrar minha prima"),
    "desconhecida": ("Bzc xel 0?|aq ef fz|oxola vraq|talvez aquilo|hm|14 zz|...|glup glap", "sqd nhs|q k fz", "blah tks i|nrr lps x"),
}


def gerar(destino):
    destino.mkdir(parents=True,exist_ok=True)
    classes = {classe:[treino,val,teste] for classe,treino,val,teste,_ in COTIDIANO}
    classes.update(ASSUNTOS)
    classes.update({c:[p.split("|") for p in partes] for c,partes in ETIQUETAS.items()})
    treino,val,teste = classes["cansaco"]
    classes["cansaco"] = [treino+[
        "O plantão foi intenso, tô exausto.","Cheguei acabada de tanto trabalhar.","Hoje o serviço acabou com minha energia.",
        "Tô quebrado depois da mudança.","Eu fiquei sem força de tanto carregar caixa.","Tô esgotada pós serviço.",
        "Dia pesado no trabalho, só quero deitar.","to morto depois do plantao"],val,teste]
    saida = {}
    vistos = set()
    for i,k in enumerate(("treino","validacao","teste")):
        dados = [{"classe":classe,"texto":texto} for classe,partes in classes.items() for texto in partes[i]]
        for e in dados:
            t=e["texto"].casefold()
            if t in vistos:
                raise ValueError("Formulação repetida entre categorias ou conjuntos")
            vistos.add(t)
        payload="".join(json.dumps(e,ensure_ascii=False)+"\n" for e in dados).encode()
        (destino/("semantica-"+k+".jsonl")).write_bytes(payload)
        saida[k]={"registros":len(dados),"sha256":sha256(payload).hexdigest()}
    salvar_json(destino/"proveniencia.json",{"versao":1,"classes":sorted(classes),"particoes":saida})


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--saida",type=Path,required=True)
    gerar(p.parse_args().saida)
