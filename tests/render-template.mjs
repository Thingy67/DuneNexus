import assert from "node:assert/strict";
import {esc} from "../scripts/model.mjs";
// A small static exercise of the Handlebars subset used by these templates.
// Foundry itself supplies the actual Handlebars engine at runtime.
function parseTemplate(source) {
  const root=[],stack=[{kind:"root",target:root}];
  const push=node=>stack.at(-1).target.push(node);
  for(const token of source.split(/(\{\{\{[^}]*\}\}\}|\{\{[^}]*\}\})/g).filter(Boolean)){
    if(!token.startsWith("{{")){push({kind:"text",value:token});continue;}
    const raw=token.startsWith("{{{"),expr=token.slice(raw?3:2,raw?-3:-2).trim();
    if(expr.startsWith("#")){
      const [kind,path]=expr.slice(1).split(/\s+/);
      assert.ok(["if","unless","each"].includes(kind),expr);
      const node={kind,path,yes:[],no:[]};
      push(node);stack.push({kind,target:node.yes,node});
    }else if(expr==="else"){
      assert.ok(stack.length>1);stack.at(-1).target=stack.at(-1).node.no;
    }else if(expr.startsWith("/")){
      assert.equal(stack.pop().kind,expr.slice(1));
    }else push({kind:"var",path:expr,raw});
  }
  assert.equal(stack.length,1,"unclosed template block");
  return root;
}
export function renderTemplate(source,context){
  const read=(path,frames)=>{
    while(path.startsWith("../")){frames=frames.slice(0,-1);path=path.slice(3);}
    return path.split(".").reduce((o,k)=>o?.[k],frames.at(-1));
  };
  const truth=value=>!!value&&(!Array.isArray(value)||value.length>0);
  const render=(nodes,frames)=>nodes.map(node=>{
    if(node.kind==="text")return node.value;
    const value=read(node.path,frames);
    if(node.kind==="var")return node.raw?String(value??""):esc(value);
    if(node.kind==="each")return value?.length?value.map(v=>render(node.yes,[...frames,v])).join(""):render(node.no,frames);
    return render((truth(value)===(node.kind==="if"))?node.yes:node.no,frames);
  }).join("");
  return render(parseTemplate(source),[context]);
}
