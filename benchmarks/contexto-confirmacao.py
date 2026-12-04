"""Segunda reserva, criada para confirmar a revisão do extrator sem reutilizar redações ou entidades da primeira."""

import argparse
from pathlib import Path

from contextos import LUGARES, NOMES, PREENCHIMENTO, SEM_RESPOSTA, gerar, gravar


FORMAS = {
    "nome": [
        ("O novo {k} daqui de casa responde por {a}.", "O {j} ficou conhecido como {b}.", "De que jeito chamo o {k}?"),
        ("Não troque os dois nomes: faz tempo que o {j} é chamado de {b}.", "Nesta semana batizei o {k} de {a}.", "Você lembra como batizei o {k}?"),
        ("{a} é o nome que coloquei no {k}.", "No {j} deixei {b} como nome.", "Qual nome fiz questão de escolher para o {k}?"),
    ],
    "correcao": [
        ("Pensei em fazer uma reserva em {b}.", "Mudei o roteiro. Agora chego em {a}.", "Qual lugar faz parte do novo destino?"),
        ("{b} era o projeto anterior de viagem.", "Por causa do preço, estarei em {a}.", "Onde se realizará a viagem?"),
        ("Eu originalmente anotara {b} no bilhete.", "Substituí o trecho, o destino é {a}.", "Como ficou o destino depois da alteração?"),
    ],
    "negacao": [
        ("Acabei bebendo {a} porque era o que eu queria.", "Não quis nem provar {b}.", "Qual bebida escolhi beber?"),
        ("Aceito {a} à mesa.", "Daquele {b} não quero, obrigado.", "De que bebida eu gosto?"),
        ("{b} era a preferência do colega.", "Da minha parte, prefiro {a}.", "A bebida que eu prefiro é qual?"),
    ],
    "tempo": [
        ("Na parte matinal está marcado {a}.", "Na parte vespertina colocaram {b}.", "O que está marcado para a manhã?"),
        ("{b} foi a tarefa de ontem.", "Hoje acontecerá {a}.", "Qual atividade fica para hoje?"),
        ("Para a abertura do dia escolheram {b}.", "Para o encerramento organizaram {a}.", "Qual evento termina o dia?"),
    ],
    "posse": [
        ("Na época da mudança eu ainda tinha {b}.", "Agora possuo {a}.", "Qual objeto eu já possuo?"),
        ("Tenho vontade de comprar {b}, só isso.", "O que eu consegui adquirir foi {a}.", "O que ficou sendo meu depois da compra?"),
        ("Comprei {a} em promoção.", "Quanto ao {b}, só olhei o preço.", "Qual objeto comprei de verdade?"),
    ],
    "ligacao": [
        ("{a} chegou pelas mãos de {p}.", "{q} acabou ficando com {b}.", "Que objeto guardou {p}?"),
        ("Deixei {b} sob a guarda de {q}.", "A {p} eu dei {a}.", "Com quem ficou {a}?", "p"),
        ("Quem transportou {b} foi {q}.", "{p} trouxe {a} para mim.", "Qual item trouxe {p}?"),
    ],
}

if __name__ == "__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--saida",type=Path,required=True)
    a=p.parse_args()
    NOMES["teste"]=("Freival", "Gema Azul", "Irilda", "Nazar", "Otavina", "Quireno", "Raul-Norte", "Serena", "Tavil", "Vilana")
    LUGARES["teste"]=("Tiradentes", "Pirenópolis", "Sobral", "Maragogi", "Venda Nova", "Barra Bonita", "Paraty", "Santana de Parnaíba")
    PREENCHIMENTO["teste"]=("A luz caiu no meio do jantar.", "Achei o jornal atrás do balcão.", "Reservei mais espaço na gaveta.", "O recado chegou na hora certa.", "Voltei a pé pela passarela velha.")
    SEM_RESPOSTA["teste"]=("Qual foi o ano dessa construção?", "Quem pagou a conta do almoço?", "Onde larguei os sapatos?", "Que horas o telefone tocou?", "Tem alguma receita de massa?", "Quantas pessoas receberam a carta?")
    gravar(a.saida,{"teste":gerar("teste",FORMAS,42,71923)})
