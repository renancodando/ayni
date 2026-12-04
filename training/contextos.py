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

ENRIQUECIMENTO = {
    "nome": [
        ("Escolhi para {k} o apelido {a}.", "O {j} responde quando digo {b}.", "Qual apelido uso com o {k}?"),
        ("No cadastro do {k} ficou {a}.", "Registrei o {j} como {b}.", "Como ficou registrado o nome do {k}?"),
        ("Quando procuro o {k}, chamo por {a}.", "Em relação ao {j}, chamo por {b}.", "Que nome eu uso ao chamar pelo {k}?"),
        ("{a} foi o nome que dei para um {k}.", "{b} ficou como nome do {j}.", "Você guardou a denominação do {k}?"),
        ("O {k}, aqui conhecido por {a}, veio antes.", "O {j} é chamado de {b}.", "Pode repetir como é chamado o {k}?"),
    ],
    "correcao": [
        ("Não vou mais para {b} nas férias.", "Passarei o feriado em {a}.", "Em qual lugar vou ficar no feriado?"),
        ("Primeiro cogitei visitar {b}.", "A passagem foi comprada para {a}.", "Em que cidade vou chegar?"),
        ("Ainda estava nos planos passar por {b}.", "Substituí o lugar por {a}.", "Qual destino está valendo agora?"),
        ("Segundo o endereço anterior seria {b}.", "A mudança acabou ficando para {a}.", "A mudança será para qual localidade?"),
        ("A escala em {b} foi cancelada.", "A rota agora passa por {a}.", "Qual é a escala prevista atualmente?"),
    ],
    "negacao": [
        ("{a} é a bebida que eu escolheria.", "Não aceitaria {b}.", "O que eu escolheria para beber?"),
        ("Recusei a sugestão de {b}.", "Quero beber {a}.", "Pode lembrar o que eu quis beber?"),
        ("Se oferecerem {b}, vou dispensar.", "Gosto mesmo é de {a}.", "De qual eu gosto de verdade?"),
        ("{b} não me agrada.", "A minha escolha é {a}.", "Qual foi a bebida escolhida?"),
        ("Quando tem {a}, eu sempre aceito.", "{b} eu deixo para os outros.", "Qual opção de bebida eu aceitaria?"),
    ],
    "tempo": [
        ("A agenda começou com {a}.", "Depois aconteceu {b}.", "Antes de tudo teve que atividade?"),
        ("A primeira coisa do dia foi {a}.", "Encerramos com {b}.", "Que evento abriu o dia?"),
        ("A parte matinal ficou para {a}.", "Depois do almoço houve {b}.", "O que eu previ para a manhã?"),
        ("Amanhã farei {b}.", "Para hoje foi previsto {a}.", "O que combinamos para a data de hoje?"),
        ("Teve {b} logo cedo.", "Na última parte da agenda farei {a}.", "Que evento ocorre no encerramento?"),
    ],
    "posse": [
        ("Está em minha posse {a}.", "Talvez eu compre {b} depois.", "Qual coisa é minha de verdade?"),
        ("Eu queria comprar {b} mas não comprei.", "O único que me pertence é {a}.", "O que de fato me pertence?"),
        ("Já comprei {a}.", "Cogito comprar {b} no futuro.", "Que item eu adquiri primeiro?"),
        ("Antigamente o meu era {b}.", "A propriedade que mantenho agora é {a}.", "Que coisa ainda tenho?"),
        ("Na hipótese de ter {b} eu faria outra escolha.", "Neste momento tenho {a}.", "Qual é o pertence atual?"),
    ],
    "ligacao": [
        ("{p} ficou com {a} depois da entrega.", "{q} levou {b}.", "Qual objeto está na posse de {p}?"),
        ("Foi {p} que levou {a} embora.", "{b} quem buscou foi {q}.", "Quem é a pessoa que saiu com {a}?", "p"),
        ("O {a} foi recolhido por {p}.", "O {b} está nas mãos de {q}.", "Qual item a pessoa {p} recolheu?"),
        ("De {q} foi a retirada de {b}.", "{p} ficou responsável por {a}.", "O responsável pelo {a} era quem?", "p"),
        ("Deixei sob custódia de {p} o {a}.", "Entreguei {b} a {q}.", "Que coisa eu deixei com {p}?"),
    ],
}

NOMES = {
    "treino": ("Aris", "Belona", "Cervi", "Dauro", "Elani", "Fleuri", "Galeno", "Heloá", "Inaê", "Jori", "Kairu", "Leomar", "Ciro Neve", "Élia Rosa", "São Nilo", "Bela Flora", "Iraún", "Pérola do Sul"),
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
    p.add_argument("--enriquecido", action="store_true")
    a = p.parse_args()
    formas = {k:v+ENRIQUECIMENTO[k] for k,v in TREINO.items()} if a.enriquecido else TREINO
    if not a.enriquecido:
        NOMES["treino"] = NOMES["treino"][:12]
    gravar(a.saida, {"treino": gerar("treino", formas, 950, 9301),
                    "validacao": gerar("validacao", VALIDACAO, 74, 9812)})
