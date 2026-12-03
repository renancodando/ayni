// Revisões dos artefatos MLC consultadas em 2026-12-03.
const binarios="https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/5b7251f3bdce957be2a7bf73a6f6c560d9874df4/web-llm-models/v0_2_87/base/";

export const modelos=Object.freeze([
  ["Econômico","0.5","8e6ec5f417c7d0e1414703ef619b8a24686e3ab0",296,1061,128],
  ["Equilibrado","1.5","a822ee410075710c9673005eafa017b90136b85d",887,1889,192],
  ["Avançado","7","5ffb315a39c758bb5698753e4d68542d1de9c574",4303,5901,256],
].map(([perfil,tamanho,revisao,downloadMB,vramMB,tokens])=>{
  const id="Qwen2.5-"+tamanho+"B-Instruct-q4f32_1-MLC";
  const origem="https://huggingface.co/mlc-ai/"+id;
  return Object.freeze({
    id,perfil,tamanho,downloadMB,vramMB,tokens,origem,
    licenca:"https://huggingface.co/Qwen/Qwen2.5-"+tamanho+"B-Instruct/blob/main/LICENSE",
    modelo:origem+"/resolve/"+revisao+"/",
    wasm:binarios+"Qwen2-"+tamanho+"B-Instruct-q4f32_1_cs1k-webgpu.wasm",
  });
}));
