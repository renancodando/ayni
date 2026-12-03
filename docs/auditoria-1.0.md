# Auditoria do Ayni 1.0.0

Baseline: `322b29ce1ac45829f8eb7f8eaaf84688fb0507c5`, conferido com `origin/main`. Node 24.22.3, `npm test`: 65 aprovados, zero falhas, 1,51 s no executor Cloud. Tempo total da suíte, sem valor de benchmark cognitivo.

| Área | Implementação encontrada | Limites e riscos |
| --- | --- | --- |
| Entrada e navegação | `index.html`, `app.js`, `estilo.css`, `interface.css`: página pública, chat em tela inteira, menu e estações de ensino, memória, cognição, investigação, redes e laboratório | Entrada de 300 caracteres. Processamento do chat síncrono. Renderização via nós DOM, validação em navegador ausente no baseline. |
| Dados | `memoria.js`, `app.js`, `cerebro.js`: IndexedDB ayni-local/cerebro, principal, contador de revisão e até cinco cópias. Restauração de modelos e estruturas por adaptadores. | Importação JSON sem verificação de integridade. Limpar recria uma cópia com os dados apagados. UI troca a memória antes de o salvamento confirmar. |
| Linguagem | `linguagem.js`, `dialogo-neural.js`, `sequencia.js`, `dialogo-worker.js`: regras PT-BR, classificador softmax, GRU encoder-decoder com atenção, BPTT, Adam e recorte, aprendizado por confirmação e geração restrita | Léxico e contexto limitados. Geração experimental validada em exemplos locais, sem modelo generativo pré-treinado. |
| Memória e fluxo | `memoria-avancada.js`, `modular.js`, `cognicao.js`, `nucleo.js`: episódios, temas, revisão de definições, sinônimos, preferências, resultado temporal, fluxo e propagação associativa | Busca lexical, escopos de memória heterogêneos, fluxo descritivo. Encadeamento de decisões dentro do módulo de cognição, sem contrato de execução ou cancelamento. |
| Conhecimento e raciocínio | `cerebro.js`, `cognicao.js`, `nucleo.js`: fatos ensinados, grafo, busca em largura, classificação transitiva, conflitos, hipóteses causais, indução limitada, contrafactual de classificação, composição restrita de operações | Evidência baseada no conteúdo ensinado. Sem cálculo geral independente. Composição analisa uma AST binária e depende de operações aprendidas. |
| Aprendizado numérico | `cerebro.js`, `rede.js`, `modular.js`, `treino-worker.js`: ajuste linear/bilinear, quocientes, MLP, LIF com readout treinável, pontes que reutilizam previsões de redes, validação e teste final | Domínio limitado, ausência de retenção independente ampla. Mutação usa validação na seleção; teste final separado. LIF sem STDP. |
| Laboratório | `laboratorio.js`, `laboratorio.css`, `mapa-neural.js`, `observatorio.js`, `graficos.js`, `morfologia.js`, `volume-neural.js`, `visual-neural.js`, `modular-ui.js`, `cognicao-ui.js`: treino, inspeção, ablação, mutação, gráficos e vistas WebGL/Canvas/SVG | A geometria é esquemática. Pesos e impulsos vêm dos modelos. Sem gerenciador de experimentos com seed e exportação CSV. |
| Infraestrutura | ES Modules nativos, HTML/CSS, fontes locais OFL, sem dependências npm nem inferência remota. Configuração Vercel descrita como site estático. | Sem build, CSP de deploy, cache offline versionado ou smoke automatizado. |
| Testes | 11 arquivos Node cobrindo motores, memória, laboratório com DOM simulado e inspeção | Sem cobertura de IndexedDB real, integração da importação/exportação, Workers em navegador, offline ou compatibilidade multiplaforma. |

## Migração e recuperação

Manter a origem do deploy, a versão física do IndexedDB e as chaves existentes. Manter o contrato interno `versao: 1` dos motores, com extensões versionadas para módulos novos. Ele já contém os exemplos, pesos, grafo e preferências usados pelo aplicativo. Versionar a transferência separadamente e aceitar JSON bruto da 1.0. Validar em uma cópia isolada, persistir estado e checkpoint na mesma transação e trocar o estado da interface após o sucesso. Propostas transitórias continuam descartadas na restauração. Preservar a branch main como ponto de retorno. A versão 1.0 consegue ler os dados de núcleo persistidos pela alpha. Para voltar e restaurar um arquivo novo, usar o campo `dados` do envelope na 1.0.

## Sequência

Fundação e validação em navegador antes da troca do motor linguístico. Reutilizar verificadores, redes e ferramentas científicas do Ayni. Integrar geração como fornecedor opcional de texto, com precedência dos resultados próprios verificáveis. Registrar cobertura por etapa e só promover para produção após a aceitação.
