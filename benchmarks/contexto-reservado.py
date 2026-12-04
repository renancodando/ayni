"""Famílias de formas congeladas para o teste final. Execute após congelar o candidato."""

import argparse
from pathlib import Path

from contextos import gerar, gravar


FORMAS = {
    "nome": [
        ("Se eu disser {a}, estou chamando o {k}.", "Para chamar o {j}, uso {b}.", "Lembra como eu costumo chamar o {k}?"),
        ("Aqui o {j} atende pelo nome {b}.", "Dei ao meu {k} o nome de {a}.", "Me diz o nome que dei pro {k}."),
        ("Anota aí: {k} com nome de {a}.", "O meu {j} atende por {b}.", "Qual foi o nome escolhido para o {k}?"),
    ],
    "correcao": [
        ("Cheguei a escolher {b} pra viajar nas férias.", "Desisti de lá. Vou passar as férias em {a}.", "Em que lugar eu vou passar as férias?"),
        ("Risquei o destino {b} do roteiro.", "Enfim, para {a} é que seguirei.", "Que destino ficou valendo?"),
        ("O local que eu tinha dito era {b}.", "Corrijo o que falei: viajei para {a}.", "Cidade da viagem, depois da correção?"),
    ],
    "negacao": [
        ("A bebida da qual eu mais gosto é {a}.", "Do {b} eu não gosto nem um pouco.", "Do que eu gosto de beber?"),
        ("Não é {b} que quero beber.", "Se puder escolher eu quero {a}.", "Qual bebida eu pedi de fato?"),
        ("Eu recusaria {b}.", "A bebida que eu aceitaria seria {a}.", "Dentre as bebidas, qual foi aceita?"),
    ],
    "tempo": [
        ("O período da manhã foi reservado para {a}.", "{b} ficou na agenda da tarde.", "Qual atividade estava prevista pela manhã?"),
        ("Comecei o dia por {a}.", "Só depois aconteceu {b}.", "O que houve antes do resto?"),
        ("Na data anterior já houve {b}.", "Para hoje combinamos {a}.", "O que combinamos fazer hoje?"),
    ],
    "posse": [
        ("Meu sonho é comprar {b}.", "O único item que me pertence hoje é {a}.", "Qual item já é meu na realidade?"),
        ("Desisti de adquirir {b}.", "Comprei {a}, que já está comigo.", "Qual compra aconteceu mesmo?"),
        ("Se eu tivesse {b}, faria a troca.", "Por enquanto, o bem que tenho é {a}.", "Que bem eu tenho por enquanto?"),
    ],
    "ligacao": [
        ("Foram duas entregas distintas: {q} pegou {b}.", "{p} ficou encarregado de levar {a}.", "Qual item ficou a cargo de {p}?"),
        ("Coube a {p} recolher {a}.", "{q} ficou responsável por {b}.", "Quem recolheu {a}?", "p"),
        ("A retirada de {a} foi feita por {p}.", "Quem levou {b} foi {q}.", "Que objeto foi retirado por {p}?"),
    ],
}

if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--saida", type=Path, required=True)
    a = p.parse_args()
    gravar(a.saida, {"teste": gerar("teste", FORMAS, 84, 51847)})
