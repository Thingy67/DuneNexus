import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";

const root=new URL("../scripts/",import.meta.url);

test("runtime is self-contained, every module is reachable and there are no circular imports",()=>{
  const files=readdirSync(root).filter(name=>name.endsWith(".mjs"));
  const dependencies=new Map(files.map(name=>{
    const source=readFileSync(new URL(name,root),"utf8");
    // All runtime imports are static sibling imports, except the optional
    // native Dune bridge, which is loaded dynamically at Foundry startup.
    const imports=[...source.matchAll(/^import\s+.*?\s+from\s+["'](.+?)["'];/gm)].map(match=>match[1]);
    for(const specifier of imports){
      assert.match(specifier,/^\.\/[\w-]+\.mjs$/);
      assert.ok(files.includes(specifier.slice(2)),specifier);
    }
    return [name,imports.map(specifier=>specifier.slice(2))];
  }));
  const visiting=new Set(),visited=new Set();
  function visit(name){
    assert.ok(!visiting.has(name),"Circular import: "+[...visiting,name].join(" -> "));
    if(visited.has(name))return;
    visiting.add(name);
    for(const dependency of dependencies.get(name))visit(dependency);
    visiting.delete(name);
    visited.add(name);
  }
  visit("main.mjs");
  assert.deepEqual([...visited].sort(),files.sort());
});
