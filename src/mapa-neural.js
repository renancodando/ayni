/** @author RNCWEB — Renan Pereira Fabres */
export const intencoes = {
  saudacao: "Saudação",
  agradecimento: "Agradecimento",
  despedida: "Despedida",
  "bem-estar": "Bem-estar",
};

export function mapaLinguagem(dados) {
  const { classes, pesos, vieses, entradas, pontuacoes } = dados;
  const atributos = pesos[0].map((_, i) => ({
    camada: 0,
    indice: i,
    nome: "Atributo " + (i + 1),
    valor: entradas?.[i],
  }));
  const saidas = classes.map((chave, i) => ({
    camada: 1,
    indice: i,
    nome: intencoes[chave],
    valor: pontuacoes?.[i],
    vies: vieses[i],
  }));
  const ligacoes = pesos.flatMap((linha, j) =>
    linha.map((peso, i) => ({
      origem: i,
      destino: atributos.length + j,
      peso,
      sinal: entradas ? Math.abs(peso * entradas[i]) : 0,
    })),
  );
  return { tipo: "linguagem", camadas: [atributos, saidas], ligacoes };
}

export function mapaExperimento(modelo, frente) {
  const camadas = frente.ativacoes.map((valores, camada) =>
    valores.map((valor, indice) => ({
      camada,
      indice,
      valor,
      nome: "C" + camada + " · N" + (indice + 1),
    })),
  );
  const indices = camadas.map((_, i) =>
    camadas.slice(0, i).reduce((n, c) => n + c.length, 0),
  );
  const disparos = frente.raster?.[0].map((_, j) =>
    frente.raster.flatMap((linha, t) => (linha[j] ? [t] : [])),
  );
  const ligacoes = modelo.camadas.flatMap((c, l) =>
    c.w.flatMap((linha, j) =>
      linha.flatMap((peso, i) =>
        c.ativa?.[j]?.[i] === false
          ? []
          : [
              {
                origem: indices[l] + i,
                destino: indices[l + 1] + j,
                peso,
                sinal: Math.abs(peso * frente.ativacoes[l][i]),
                passos: disparos?.[l === 0 ? i : camadas[0].length + i],
              },
            ],
      ),
    ),
  );
  return { tipo: modelo.tipo, camadas, ligacoes };
}
