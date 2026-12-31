import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {renderTemplate} from "./render-template.mjs";

const char=readFileSync(new URL("../templates/character.hbs",import.meta.url),"utf8");
const house=readFileSync(new URL("../templates/house.hbs",import.meta.url),"utf8");
const css=readFileSync(new URL("../styles/atelier.css",import.meta.url),"utf8");
const context={
  name:"Test",img:"portrait.png",houseName:"Maison",role:"Garde",owner:true,edit:false,
  gameTab:true,rpTab:false,isNPC:false,skills:[{key:"Battle",label:"Combat",max:7,focuses:"Lames",path:"system.Skills.Battle"}],
  drives:[{key:"Duty",label:"Devoir",value:8,statement:"Conviction",path:"system.Drives.Duty"}],
  gameItems:[{key:"talent",title:"Talents",items:[{id:"t",name:"Talent",rule:"Effet"}]},{key:"asset",title:"Atouts",items:[]},{key:"trait",title:"Traits",items:[]}],
  rpItems:[],rpNotes:{notes:"RP"},hasDetermination:true,hasXP:true,hasNativeResources:true,resources:{determination:2,determinationMax:3,xp:5},
  hasReserves:true,reserves:[{id:"r",name:"Réserve",value:1,automatic:true}]
};
test("the approved character design preserves two navigable tabs, reserve counters and item share actions",()=>{
  const output=renderTemplate(char,context);
  assert.match(output,/da-character da-pc/);assert.match(output,/da-game-main/);
  assert.match(output,/data-da-tab="game"/);assert.match(output,/data-da-tab="rp"/);
  assert.match(output,/data-action="daReserveGrant"/);assert.match(output,/data-action="daItemChat"/);
  assert.match(output,/data-action="daRoll"/);
  assert.doesNotMatch(output,/data-npc-field/);
  const rp=renderTemplate(char,{...context,gameTab:false,rpTab:true});
  assert.match(rp,/Portrait narratif/);assert.doesNotMatch(rp,/Principe général|Notes du MJ/);
});
test("NPC minor markup is compact, with one editable principle and notes but no RP navigation",()=>{
  const output=renderTemplate(char,{...context,isNPC:true,npcMinor:true,npcPrinciple:6,npcNotes:"Secret <note>",
    hasNativeResources:false,hasDetermination:false,hasXP:false,gameItems:context.gameItems.slice(1),hasReserves:false,
    npcCategoryOptions:[{key:"minor",text:"Mineur",selected:true}]});
  assert.match(output,/da-character da-npc/);assert.doesNotMatch(output,/data-npc-field="category"/);
  assert.match(output,/data-npc-field="principle"/);
  const edit=renderTemplate(char,{...context,isNPC:true,edit:true,npcCategoryOptions:[{key:"minor",text:"Mineur",selected:true}]});
  assert.match(edit,/data-npc-field="category"/);assert.match(edit,/value="minor" selected/);
  assert.match(output,/data-npc-field="notes"[^>]*>Secret &lt;note&gt;/);
  assert.doesNotMatch(output,/data-da-tab=|>Motivations<|>Expérience<|>Détermination<|Portrait narratif|>Talents</);
  const blocked=renderTemplate(char,{isNPC:true,npcRestricted:true,owner:false});
  assert.match(blocked,/Fiche PNJ réservée au MJ/);
  assert.doesNotMatch(blocked,/data-action=|data-path=|data-npc-field=|da-portrait|<h1>/);
});
test("house folio preserves native domains, offices, enemies and limited RP mode",()=>{
  const h={name:"Al-Rashan",img:"crest.png",houseType:"Maison mineure",homeworld:"Caladan",motto:"Intellegere ut regnemus",
    mainTab:true,owner:true,roles:[{label:"Héritier",name:"Personnage",path:"system.Roles.Heir.name"}],
    primary:[{id:"d",title:"Militaire"}],secondary:[],enemies:[{id:"r",name:"Rival",hatred:5}]};
  const output=renderTemplate(house,h);
  for(const item of ["da-house-folio","da-house-facts-panel","da-house-roles-panel","da-house-domains","da-house-enemies-panel","Intellegere ut regnemus","data-action=\"daHouseEnemyEdit\"","data-da-tab=\"rp\""])assert.ok(output.includes(item),item);
  const limited=renderTemplate(house,{...h,owner:false,limited:true,mainTab:false,rpTab:true,bio:"Histoire"});
  assert.match(limited,/Histoire & détails/);
  assert.doesNotMatch(limited,/data-da-tab="main"|da-house-roles-panel|da-house-enemies-panel/);
});
test("sheet palettes and responsive layouts are scoped to sheet types, not global window chrome",()=>{
  assert.match(css,/\.da-character\s*\{[^}]*--da-gold:#dfb06e/);
  assert.match(css,/\.da-character\.da-npc\s*\{[^}]*--da-gold:#e4a68a/);
  assert.match(css,/\.da-house\s*\{[^}]*--da-bg:#e5d7b8/);
  assert.match(css,/grid-template-areas:"facts roles domains" "enemies enemies enemies"/);
  assert.match(css,/@container\(max-width:560px\)/);
});

test("House parchment covers both the scroll viewport and full intrinsic folio height",()=>{
  assert.match(css,/\.da-house-window \.window-content,\s*\.dune-atelier \.da-house\s*\{[^}]*--da-bg:#e5d7b8[^}]*background:var\(--da-bg\)/);
  assert.match(css,/\.da-house\s*\{[^}]*display:flex;flex-direction:column;flex:1 0 auto;[^}]*height:auto;min-height:100%/);
  assert.match(css,/\.da-house \.da-house-folio\s*\{[^}]*flex:1 0 auto;min-height:0/);
});

test("House role controls are editable only in edit mode; linked portraits and generic states are independent",()=>{
  const base={name:"Maison",img:"crest.png",mainTab:true,owner:true,
    roles:[{key:"Ruler",label:"Seigneur",isPC:true,occupied:true,name:"Finn",portrait:"finn.webp",options:[{value:"pc:f",label:"Finn",selected:true}]},
      {key:"Advisor",label:"Conseiller",isNPC:true,occupied:true,name:"Idris",npcName:"Idris",options:[{value:"npc",label:"Personnage non joueur",selected:true}]},
      {key:"Heir",label:"Héritier",isVacant:true,occupied:false,options:[{value:"vacant",label:"Non attribué",selected:true}]}]};
  const read=renderTemplate(house,base);
  assert.match(read,/data-action="daHouseRoleOpen"/);assert.match(read,/finn\.webp/);
  assert.match(read,/da-role-npc/);assert.match(read,/da-role-vacant/);
  assert.doesNotMatch(read,/data-house-role-field/);
  const edit=renderTemplate(house,{...base,edit:true});
  assert.match(edit,/data-house-role-field="choice"/);assert.match(edit,/data-house-role-field="name" value="Idris"/);
});
