import test from "node:test";
import assert from "node:assert/strict";
import {houseRoles,roleUpdate,readablePCs,ROLE_FLAG,NPC_NAME} from "../scripts/house-roles.mjs";
import {sheetItemImage} from "../scripts/sheet-art.mjs";
const pc=(id,name,img="portrait.png",visible=true)=>({id,name,img,type:"Player Character",testUserPermission:()=>visible});
const actor=(roles={},flags={})=>({system:{Roles:Object.fromEntries(Object.entries(roles).map(([k,name])=>[k,{name}]))},getFlag:()=>flags});
const get=(a,pcs,key="Heir")=>houseRoles(a,pcs).find(r=>r.key===key);
function apply(a,update){
  const [[native,value],[flag,assignment]]=Object.entries(update);
  const key=native.split(".")[2];a.system.Roles[key]={name:value};
  a.getFlag()[flag.split(".").at(-1)]=assignment;
}
test("legacy roles preserve all thirteen entries and custom names without writes",()=>{
  const flags={};const a=actor({Heir:"Finn",Ruler:"Old Count",Custom:"Extra"},flags);
  const list=houseRoles(a,[pc("f","Finn")]);
  assert.equal(list.length,14);
  assert.equal(get(a,[pc("f","Finn")]).actorId,"f");
  assert.equal(get(a,[],"Ruler").npcName,"Old Count");
  assert.deepEqual(flags,{});
  assert.equal(get(a,[pc("f","Finn"),pc("g","Finn")]).isNPC,true);
});
test("PJ links are stable across renames and profile images; native name remains compatible",()=>{
  const flags={},a=actor({},flags),f=pc("a","Finn","old.webp"),pcs=[f];
  apply(a,roleUpdate(a,"Heir","choice","pc:a",pcs));
  assert.equal(a.system.Roles.Heir.name,"Finn");
  assert.equal(flags.Heir.actorId,"a");
  f.name="Renamed";f.img="new.webp";
  const role=get(a,pcs);assert.equal(role.name,"Renamed");assert.equal(role.portrait,"new.webp");
  assert.equal(get(a,[]).unavailable,true);assert.equal(get(a,[]).name,"Finn");
  assert.equal(get(a,[]).portrait,"");
  a.system.Roles.Heir.name="Stable edit";assert.equal(get(a,pcs).npcName,"Stable edit");
});
test("unnamed NPC, named NPC and vacant are distinct; unknown role and actor are refused",()=>{
  const a=actor({},{}),pcs=[pc("a","Finn")];
  apply(a,roleUpdate(a,"Heir","choice","npc",pcs));assert.equal(get(a,pcs).name,NPC_NAME);assert.equal(get(a,pcs).npcName,"");
  apply(a,roleUpdate(a,"Heir","name","  Idris  ",pcs));assert.equal(get(a,pcs).name,"Idris");
  apply(a,roleUpdate(a,"Heir","choice","vacant",pcs));assert.equal(get(a,pcs).occupied,false);assert.equal(a.system.Roles.Heir.name,"");
  assert.equal(roleUpdate(a,"Heir","name","bad",pcs),null);
  assert.equal(roleUpdate(a,"Heir","choice","pc:invalid",pcs),null);
  assert.equal(roleUpdate(a,"__proto__","choice","npc",pcs),null);
});
test("roster includes readable player characters only; GM sees all PJs",()=>{
  const a=pc("a","Finn"),b=pc("b","Hidden","secret.webp",false),n={...a,type:"Non-Player Character"};
  assert.deepEqual(readablePCs([n,a,b],{}).map(x=>x.id),["a"]);
  assert.deepEqual(readablePCs([n,a,b],{isGM:true}).map(x=>x.id),["a","b"]);
});
test("original portraits win; default talents/assets obtain specific generated thematic illustrations",()=>{
  const generic="icons/svg/item-bag.svg";
  assert.match(sheetItemImage({type:"talent",img:generic,name:"Maître de la lame"}),/talent-blade\.webp$/);
  assert.match(sheetItemImage({type:"asset",img:generic,name:"Pistolet Maula"}),/asset-sidearm\.webp$/);
  assert.match(sheetItemImage({type:"talent",name:"Inconnu",system:{keywords:"espionnage"}}),/talent-spy\.webp$/);
  assert.equal(sheetItemImage({type:"asset",img:"worlds/campaign/myasset.png",name:"Pistolet Maula"}),"worlds/campaign/myasset.png");
  assert.match(sheetItemImage({type:"talent",name:"Nom inconnu"}),/talent\.webp$/);
});
