import assert from "node:assert/strict";
import test from "node:test";
import {dividirMensagem} from "../src/ui/mensagem.js";

test("o recorte Markdown separa blocos e deixa HTML como texto",()=>{
  const s=["Veja: <em>literal</em>","```js","console.log('exemplo')","```","| x | y |","| --- | --- |","| 2 | 3 |"].join("\n");
  assert.deepEqual(dividirMensagem(s),[
    {tipo:"texto",texto:"Veja: <em>literal</em>"},{tipo:"codigo",texto:"console.log('exemplo')"},
    {tipo:"tabela",cab:["x","y"],dados:[["2","3"]]},
  ]);
});
