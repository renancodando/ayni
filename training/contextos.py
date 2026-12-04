"""Conversas controladas para apontamento de trechos. As redações de teste ficam em benchmarks/."""

import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import random
import unicodedata

from artefato import salvar_json

DOMINIOS = {
    "nome": ("cachorro", "gato", "coelho", "pássaro", "barco", "robô", "boneco", "cavalo"),
    "negacao": ("chá", "cacau", "suco", "café", "água", "leite", "mate", "limonada"),
    "ligacao": ("pasta", "caderno", "envelope", "relógio", "frasco", "pacote", "quadro", "estojo"),
    "posse": ("carro", "bicicleta", "patinete", "moto", "tablet", "violão", "celular", "rádio"),
    "tempo": ("passeio", "viagem", "encontro", "pesquisa", "aula", "visita", "oficina", "ensaio"),
    "correcao": ("viagem", "férias", "mudança", "bate-volta", "visita", "excursão"),
}

# As duas partições usam estruturas e vocabulários de entidades separados.
TREINO = {
    "nome": [
        ("Meu {k} se chama {a}.", "O nome do meu {j} é {b}.", "Qual é o nome do meu {k}?"),
        ("Chamei de {a} o meu {k}.", "Eu dei o nome {b} pro meu {j}.", "Como se chama o {k}?"),
        ("Pro meu {k} escolhi o nome {a}.", "Meu {j} se chama {b}.", "Vc lembra como chamo o meu {k}?"),
        ("Nome do {k}: {a}.", "Nome do {j}: {b}.", "me fala o nome do {k}"),
        ("O {k} daqui de casa atende por {a}.", "{b} é como chamo o {j}.", "Como eu batizei meu {k}?"),
    ],
    "correcao": [
        ("Eu ia fazer a {k} para {b}.", "Mudei de ideia e vou para {a}.", "Para onde vou na {k}?"),
        ("O destino da {k} era {b}.", "Corrigindo: o destino agora é {a}.", "Qual é o destino atualizado?"),
        ("Pensei em ir a {b}.", "Já decidi, vou viajar para {a}.", "Para onde eu vou viajar afinal?"),
        ("A {k} estava marcada para {b}.", "Na verdade, a {k} mudou para {a}.", "Ficou onde a {k} agora?"),
        ("Troquei {b} por {a} na {k}.", "O lugar anterior era {b}.", "Qual lugar vou visitar no final?"),
    ],
    "negacao": [
        ("Eu não gosto de {b}, mas gosto de {a}.", "Às vezes servem {b} por aqui.", "Qual bebida eu prefiro?"),
        ("O que eu gosto de beber é {a}.", "Eu não tomo {b}.", "Qual a minha bebida favorita?"),
        ("Não queria {b}.", "Pra mim pode ser {a}.", "O que pedi pra beber?"),
        ("Prefiro {a}, não {b}.", "Pensaram que eu ia pedir {b}.", "Qual eu escolhi?"),
        ("{b} eu dispenso, {a} eu aceito.", "Me perguntaram sobre {b}.", "Qual dessas bebidas eu aceito?"),
    ],
    "tempo": [
        ("Hoje tem {a}.", "A programação de ontem tinha {b}.", "O que está na programação de hoje?"),
        ("Amanhã será {a}.", "Hoje foi {b}.", "O que vai ter amanhã?"),
        ("Primeiro fiz {a}.", "Depois fui pro {b}.", "Qual atividade veio primeiro?"),
        ("De manhã tive {b}.", "Na parte da tarde teve {a}.", "O que rolou à tarde?"),
        ("No fim do dia fiz {a}.", "A primeira atividade foi {b}.", "Qual atividade aconteceu por último?"),
        ("Pela manhã fui à {a}.", "À tarde foi a vez de {b}.", "O que aconteceu de manhã?"),
    ],
    "posse": [
        ("Queria ter {b}, mas o que eu já tenho é {a}.", "Talvez eu compre {b}.", "O que eu tenho atualmente?"),
        ("Eu tinha {b} quando era criança.", "Hoje tenho {a}.", "O que está comigo agora?"),
        ("Se eu tivesse {b}, seria legal.", "O meu de verdade é {a}.", "Qual item é realmente meu?"),
        ("Não tenho {b}.", "Eu tenho {a} em casa.", "O que tenho em casa?"),
        ("O que eu quero é {b}.", "Já possuo {a}.", "O que eu já possuo?"),
    ],
    "ligacao": [
        ("{p} guardou {a}.", "{q} guardou {b}.", "O que {p} guardou?"),
        ("O {a} está com {p}.", "O {b} está com {q}.", "Com quem ficou {a}?", "p"),
        ("{p} trouxe {a} pra reunião.", "{q} apareceu com {b}.", "O que trouxe {p}?"),
        ("Entreguei {a} para {p}.", "Levei {b} para {q}.", "Qual foi o item entregue a {p}?"),
        ("Pro {p} deixei {a}.", "Pra {q} deixei {b}.", "Qual objeto ficou com {p}?"),
    ],
}

VALIDACAO = {
    "nome": [
        ("O jeito de chamar aqui é {a} quando procuro o {k}.", "Já pro {j} digo {b}.", "Por qual nome eu chamo o {k}?"),
        ("Batizei meu {j} de {b}.", "Já o {k} ganhou o nome {a}.", "Que nome dei ao {k}?"),
    ],
    "correcao": [
        ("Eu tinha planejado {b} como destino.", "Só que a decisão mais recente ficou por {a}.", "Qual destino foi decidido por último?"),
        ("{b} ficou fora dos planos da {k}.", "Para {a} comprei a passagem.", "Pra onde vai ser minha {k}?"),
    ],
    "negacao": [
        ("Quando sugeriram {b}, eu disse que não.", "Quis mesmo {a}.", "Que bebida eu quis de verdade?"),
        ("Se for para escolher, fico com {a}.", "Não sou fã de {b}.", "Com que bebida eu fico?"),
    ],
    "tempo": [
        ("Terminamos {b} ontem à noite.", "O evento de hoje é {a}.", "Qual é a atividade desta data?"),
        ("O {a} abriu a agenda.", "Por último entrou {b}.", "O que aconteceu no começo?"),
    ],
    "posse": [
        ("Cogitei arrumar {b}.", "Em casa mesmo já deixo {a}.", "Qual item eu possuo em casa?"),
        ("Eu vendi meu {b}.", "Hoje o único que tenho é {a}.", "Qual objeto ficou sendo meu?"),
    ],
    "ligacao": [
        ("{a} foi levado por {p}.", "Já {b} quem levou foi {q}.", "Que coisa levou {p}?"),
        ("A posse de {b} é de {q}.", "E de {a} é de {p}.", "Quem tem {a}?", "p"),
    ],
}

NOMES = {
    "treino": ("Aris", "Belona", "Cervi", "Dauro", "Elani", "Fleuri", "Galeno", "Heloá", "Inaê", "Jori", "Kairu", "Leomar"),
    "validacao": ("Mavino", "Néria", "Ophel", "Piraci", "Quena", "Rivanto", "Suel", "Tivara"),
    "teste": ("Vianor", "Xélia", "Zunara", "Ubaldo", "Nico-Luz", "Solano", "Évora", "Yarê", "Alto Sal", "Ana Luz", "Vera Bela", "Rio Sereno"),
}

LUGARES = {
    "treino": ("Curitiba", "Recife", "Aracaju", "Maceió", "Salvador", "Cuiabá", "Boa Vista", "Belo Horizonte", "São Luís"),
    "validacao": ("Florianópolis", "Santos", "Belém", "Natal", "Joinville", "Campo Grande"),
    "teste": ("Ubatuba", "Itacaré", "Veranópolis", "Linha Nova", "Rio Branco", "Ouro Preto", "Juazeiro", "Canela"),
}

PREENCHIMENTO = {
    "treino": ("A janela ficou aberta de manhã.", "Ainda vou organizar minha mesa.", "O vizinho saiu mais cedo.", "Recebi a entrega sem aviso.", "Faltava revisar o calendário.", "Eu li o recado depois do almoço.", "As luzes da rua apagaram.", "A entrada principal ficou lotada."),
    "validacao": ("Já mandei buscar as chaves.", "Toda a equipe chegou a tempo.", "Fiz uma pausa depois da reunião.", "Não anotei a placa.", "O microfone estava na mochila."),
    "teste": ("O casaco molhou no quintal.", "Passei a manhã respondendo cartas.", "O pessoal do térreo já foi embora.", "Ouvi o sino da estação à distância.", "Deixei a luz do corredor acesa.", "A impressora ficou sem tinta.", "A escada do fundo estava disponível."),
}

SEM_RESPOSTA = {
    "treino": ("Qual é o número da rua?", "Em que país nasceu sua avó?", "Você anotou o preço do ingresso?", "Qual era o modelo da câmera?", "Quem emprestou o guarda-chuva?", "Escreve uma história sobre ondas", "Qual é o resultado de 5+12?", "Boa noite, passei pra dar um oi."),
    "validacao": ("Qual foi o número do protocolo?", "Você sabe a marca do ventilador?", "Tem a idade dessa pessoa?", "De que cor era a parede?", "Explica como funciona o arco-íris."),
    "teste": ("Consegue dizer o cep desse local?", "Onde costuma comprar lápis?", "Qual ônibus eu peguei?", "O cachorro pesa quantos quilos?", "Dá uma ideia de sobremesa.", "Voltei exausta da rua hoje."),
}


def norma(texto):
    return " ".join("".join(c for c in unicodedata.normalize("NFKD", texto.lower()) if not unicodedata.combining(c)).split())


def gerar(particao, formas, por_grupo, seed):
    rng = random.Random(seed)
    resultado = []
    amostras = list(formas)
    for grupo in amostras + ["ausencia"]:
        for i in range(por_grupo):
            modo = amostras[i % len(amostras)] if grupo == "ausencia" else grupo
            frases = formas[modo]
            primeira, outra, pergunta, *var = frases[i % len(frases)]
            k, j = rng.sample(DOMINIOS[modo], 2)
            p, q = rng.sample(NOMES[particao], 2)
            if modo == "nome":
                a, b = rng.sample(NOMES[particao], 2)
            elif modo == "correcao":
                a, b = rng.sample(LUGARES[particao], 2)
            else:
                a, b = k, j
            var = var[0] if var else "a"
            valores = dict(k=k, j=j, p=p, q=q, a=a, b=b)
            turnos = [t.format(**valores) for t in (primeira, outra) if t]
            # Correções com sequência temporal explícita mantêm a ordem das afirmações.
            if modo not in {"correcao"} and rng.random() < .50:
                turnos.reverse()
            qtd = [0, 1, 3, 7, 12][i % 5]
            fontes = PREENCHIMENTO[particao]
            for texto in (rng.choice(fontes) for _ in range(qtd)):
                turnos.insert(rng.randrange(len(turnos)+1), texto)
            if grupo == "ausencia":
                pergunta = SEM_RESPOSTA[particao][i % len(SEM_RESPOSTA[particao])]
                if i % 2 == 0 and modo == "nome":
                    sem = rng.choice([x for x in DOMINIOS[modo] if x not in {k, j}])
                    pergunta = pergunta_ausente(particao, "nome", sem)
                elif i % 2 == 0 and modo == "ligacao":
                    sem = rng.choice([x for x in NOMES[particao] if x not in {p, q}])
                    pergunta = pergunta_ausente(particao, "ligacao", sem)
                resposta = None
            else:
                resposta = valores[var]
                pergunta = pergunta.format(**valores)
            if i % 7 == 2:
                pergunta = norma(pergunta)
            resultado.append({"id": f"{particao}-{grupo}-{i}", "grupo": grupo,
                              "turnos": turnos, "pergunta": pergunta, "resposta": resposta})
    rng.shuffle(resultado)
    return resultado


def pergunta_ausente(particao, modo, dado):
    formas = {"treino": ("Como meu {} se chama?", "O que trouxe {}?"),
              "validacao": ("Qual nome foi dado ao {}?", "Que item foi levado por {}?"),
              "teste": ("Recorda o nome que eu escolhi para o {}?", "Qual retirada estava nas mãos de {}?")}
    return formas[particao][int(modo == "ligacao")].format(dado)


def gravar(pasta, conjuntos):
    pasta.mkdir(parents=True, exist_ok=True)
    rel = {"versao": 1, "origem": "roteiros originais e entidades procedurais do Ayni", "particoes": {}}
    for nome, dados in conjuntos.items():
        dados = list({json.dumps([r["turnos"],r["pergunta"],r["resposta"]],ensure_ascii=False):r for r in dados}.values())
        payload = "".join(json.dumps(r, ensure_ascii=False)+"\n" for r in dados).encode()
        (pasta/(nome+".jsonl")).write_bytes(payload)
        rel["particoes"][nome] = {"registros": len(dados), "sha256": sha256(payload).hexdigest(),
                                  "grupos": dict(Counter(r["grupo"] for r in dados))}
    salvar_json(pasta/"proveniencia.json", rel)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--saida", type=Path, required=True)
    a = p.parse_args()
    gravar(a.saida, {"treino": gerar("treino", TREINO, 950, 9301),
                    "validacao": gerar("validacao", VALIDACAO, 74, 9812)})
