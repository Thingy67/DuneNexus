import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
let messageSerial=0;
let messages=[], history={since:0,events:[]}, lastActor, warnings=[];
const calls={init:[],ready:[],on:[],register:[],menus:[]};
globalThis.Hooks={once:(name,fn)=>calls[name].push(fn),on:(...args)=>calls.on.push(args)};
class FakeApp {constructor(options={}){this.options=options;this.document=options.document;}render(){this.rendered=true;this.renderCount=(this.renderCount??0)+1;return this;}}
class FakeDialog extends FakeApp {
 constructor(options){
   super(options);
   if(options.content?.hasAttributes())throw Error("config.content element must have no attributes");
 }
 addEventListener(event,fn){(this.events??={})[event]=fn;}
 bringToFront(){this.frontCount=(this.frontCount??0)+1;}
 async close(){this.closed=true;this.rendered=false;this.events?.close?.();}
}
globalThis.foundry={applications:{
  api:{HandlebarsApplicationMixin:b=>b,ApplicationV2:FakeApp,DialogV2:FakeDialog},
  sheets:{ActorSheetV2:FakeApp},apps:{DocumentSheetConfig:{registerSheet:(...a)=>calls.register.push(a)}},
  ux:{TextEditor:{implementation:{enrichHTML:async x=>x}}}
},documents:{Actor:class{}},utils:{randomID:()=>"test-id"}};
globalThis.canvas={tokens:{controlled:[]}};
globalThis.DOMParser=class {parseFromString(s){return {body:{textContent:s}};}};
globalThis.document={createElement:()=>{
  const children=[],ranges={},events={};
  return {className:"",innerHTML:"",children,ranges,events,
    get slider(){return ranges.difficulty?.slider;},get output(){return ranges.difficulty?.output;},
    get listeners(){return ranges.difficulty?.listeners;},get attrs(){return ranges.difficulty?.attrs;},
    hasAttributes(){return Boolean(this.className);},append(child){children.push(child);},
    addEventListener(event,fn){events[event]=fn;},
    querySelector(q){
      if(q===".da-dialog")return children.find(el=>el.className==="da-dialog")??null;
      const input=q.match(/^input\[name="([a-z]+)"\]$/),output=q.match(/^\[data-([a-z]+)-value\]$/);
      const name=(input??output)?.[1];
      if(!name)return null;
      const match=this.innerHTML.match(new RegExp('type="range" name="'+name+'"[^>]*value="([0-9]+)"'));
      if(!match)return null;
      if(!ranges[name]){
        const listeners={},attrs={};
        const slider={value:match[1],addEventListener:(event,fn)=>listeners[event]=fn,setAttribute:(name,value)=>attrs[name]=value};
        ranges[name]={slider,output:{textContent:""},listeners,attrs};
      }
      return ranges[name][input?"slider":"output"];
    }
  };
}};
globalThis.game={system:{id:"dune"},user:{id:"gm",name:"GM",isGM:true},users:{activeGM:{id:"gm"},contents:[],get:id=>({id,name:"Player"})},
  actors:{get:()=>lastActor,contents:[]},messages:{get contents(){return messages;}},
  settings:{get:(scope,key)=>scope==="core"?"public":history,set:async(s,k,v)=>{history=v;},register(){},registerMenu:(...args)=>calls.menus.push(args)},
  keybindings:{register(){}}
};
globalThis.ui={notifications:{error:e=>{throw Error(e)},warn:e=>{warnings.push(e);},info(){}}};
globalThis.ChatMessage={
  getSpeaker:({actor})=>({actor:actor.id}),applyMode:data=>data,
  create:async data=>{const msg={...data,id:"m"+(++messageSerial),timestamp:Date.now(),author:data.flags?.["dune-atelier"]?.rollRequest?{...game.user}:game.user.isGM?{id:"p",name:"Player"}:{...game.user},
    getFlag:(scope,key)=>data.flags?.[scope]?.[key],setFlag:async(scope,key,val)=>data.flags[scope][key]=val};messages.push(msg);return msg;}
};
globalThis.Roll=class {constructor(expr){this.expr=expr;}async evaluate(){this.dice=[{results:Array.from({length:Number(this.expr.split("d")[0])},(_,i)=>({result:i===0?1:18}))}];return this;}};
globalThis.FormData=class {constructor(f){this.fields=f.fields;}get(k){return this.fields[k]??null;}has(k){return Object.hasOwn(this.fields,k);}getAll(k){const v=this.fields[k];return v==null?[]:Array.isArray(v)?v:[v];}};
const {AtelierSheet,NPCSheet,HouseSheet,Dashboard,StatsBackup,exportStatsBackup,importStatsBackup,integrateNativeRoller,openRoll,eventFromMessage,syncHistory,openRequestDialog,openRequestedRoll,requestFromMessage,requestRoster,activeRequests}=await import("../scripts/main.mjs");
const actor=()=> {
 const a={id:"char",name:"Finn",type:"Player Character",isOwner:true,flags:{},system:{Skills:{Battle:{max:7,value:4,focuses:"Lames"}},Drives:{Duty:{value:6},Faith:{value:6}},resources:{determination:{value:1,max:3},xp:{value:0}}},
  items:[],getFlag(scope,key){return this.flags[key]},async setFlag(scope,key,val){this.flags[key]=val;},async update(change){for(const [p,v] of Object.entries(change)){
    if(p.startsWith("flags.dune-atelier.")){const keys=p.split(".").slice(2),leaf=keys.pop(),o=keys.reduce((x,k)=>x[k]??=({}),this.flags);o[leaf]=v;continue;}
    const keys=p.split("."),leaf=keys.pop(),o=keys.reduce((x,k)=>x[k]??=( {} ),this);o[leaf]=v;}}};
  lastActor=a;return a;
};
const dialogBody=d=>d.options.content.querySelector(".da-dialog");
const click=(d,fields)=>d.options.buttons[0].callback(null,{form:{fields,reportValidity:()=>true}},d);
// Mirror ApplicationV2 dispatch: the callback receiver must be the clicked application.
const action=(app,name,dataset={})=>app.constructor.DEFAULT_OPTIONS.actions[name].call(app,{type:"click"},{dataset});

test("register default PJ, NPC and House sheets only; supporting and Asset sheets remain native",()=>{calls.init[0]();assert.equal(calls.register.length,3);assert.deepEqual(calls.register.map(r=>r[3].types),[["Player Character"],["Non-Player Character"],["House"]]);assert.equal(calls.register[1][2],NPCSheet);assert.equal(calls.register[2][2],HouseSheet);});
test("House alone receives the parchment scroll-window class",()=>{
 assert.ok(HouseSheet.DEFAULT_OPTIONS.classes.includes("da-house-window"));
 for(const Sheet of [AtelierSheet,NPCSheet,Dashboard,StatsBackup])assert.ok(!Sheet.DEFAULT_OPTIONS.classes.includes("da-house-window"));
});
test("all custom template actions map to namespaced handlers; no built-in Foundry tab action",()=>{
 for(const [name,Class] of [["character",AtelierSheet],["dashboard",Dashboard],["house",HouseSheet],["backup",StatsBackup]]){
   const source=readFileSync(new URL("../templates/"+name+".hbs",import.meta.url),"utf8");
   const declared=[...new Set([...source.matchAll(/data-action="([^"]+)"/g)].map(m=>m[1]))].sort();
   assert.deepEqual(declared,Object.keys(Class.DEFAULT_OPTIONS.actions).sort());
   assert.ok(declared.every(x=>x.startsWith("da")));
   assert.doesNotMatch(source,/data-action="tab"|data-tab="/);
   if(name==="dashboard")assert.doesNotMatch(source,/CSV|derniers jours|daExport|daReset|daNewSession|Nouvelle session/);
 }
});
test("switch RP and game tabs through ApplicationV2 click dispatch",async()=>{
 const a=actor(),sheet=new AtelierSheet({document:a});
 await action(sheet,"daTab",{daTab:"rp"});
 assert.equal(sheet.activeTab,"rp");
 assert.equal(sheet.renderCount,1);
 let ctx=await sheet._prepareContext({});
 assert.equal(ctx.rpTab,true);assert.equal(ctx.gameTab,false);
 await action(sheet,"daTab",{daTab:"invalid"});assert.equal(sheet.activeTab,"rp");
 await action(sheet,"daTab",{daTab:"game"});
 ctx=await sheet._prepareContext({});
 assert.equal(ctx.rpTab,false);assert.equal(ctx.gameTab,true);assert.equal(sheet.renderCount,2);
});
test("observer sees both tabs read-only; Limited sees narrative only and cannot switch to Jeu",async()=>{
 const a=actor();a.isOwner=false;a.limited=false;a.system.Role="Garde";a.system.House="Al-Rashan";a.system.Faction="Ginaz";a.system.Ambition="Protéger l’héritier";
 a.system.details={biography:{value:"Public bio"}};
 a.flags.rpNotes={appearance:"Barbe",personality:"Franc",history:"Origines",relations:"Héritier",notes:"Notes RP"};
 a.flags.reserves=[{id:"private",name:"Réserve secrète",value:5}];
 a.flags.health={value:7,max:9};
 a.items=[{id:"secret",type:"talent",name:"Talent caché",system:{rule:"Secret"}}];
 const gmUser=game.user;
 game.user={id:"observer",name:"Observateur",isGM:false};
 const texts=[];const previous=foundry.applications.ux.TextEditor.implementation.enrichHTML;
 foundry.applications.ux.TextEditor.implementation.enrichHTML=async (html,options)=>{texts.push(options);return html;};
 try{
   const sheet=new AtelierSheet({document:a});
   let ctx=await sheet._prepareContext({});
   assert.equal(ctx.owner,false);assert.equal(ctx.gameTab,true);assert.equal(ctx.limited,false);
   assert.ok(ctx.skills.length);assert.equal(ctx.resources.determination,1);
   await action(sheet,"daTab",{daTab:"rp"});
   ctx=await sheet._prepareContext({});
   assert.equal(ctx.rpTab,true);assert.equal(ctx.bio,"Public bio");assert.equal(ctx.rpNotes.appearance,"Barbe");
   assert.equal(ctx.edit,false);await action(sheet,"daEdit");assert.ok(!sheet.editing);
   await action(sheet,"daTab",{daTab:"game"});assert.equal(sheet.activeTab,"game");
   a.limited=true;
   // Permission changed while a sheet was open on the Game tab.
   ctx=await sheet._prepareContext({});
   assert.equal(ctx.limited,true);assert.equal(ctx.gameTab,false);assert.equal(ctx.rpTab,true);
   assert.equal(ctx.bio,"Public bio");assert.equal(ctx.role,"Garde");assert.equal(ctx.houseName,"Al-Rashan");assert.equal(ctx.rpNotes.notes,"Notes RP");
   for(const forbidden of ["skills","drives","resources","health","reserves","gameItems","rpItems"])assert.ok(!Object.hasOwn(ctx,forbidden),forbidden);
   const count=sheet.renderCount;await action(sheet,"daTab",{daTab:"game"});assert.equal(sheet.renderCount,count);
   await action(sheet,"daTab",{daTab:"rp"});assert.equal(sheet.activeTab,"rp");
   assert.equal(await action(sheet,"daRoll",{skill:"Battle"}),undefined);
   assert.equal(await action(sheet,"daItemOpen",{id:"secret"}),undefined);
   assert.ok(texts.every(options=>options.secrets===false)); // native secret blocks must not be shown
   a.isOwner=true; // Inconsistent permission state must still fail closed.
   assert.equal((await sheet._prepareContext({})).owner,false);
   await action(sheet,"daEdit");assert.ok(!sheet.editing);
   game.user=gmUser;
   ctx=await sheet._prepareContext({});
   assert.equal(ctx.limited,false);assert.equal(ctx.owner,true);
 }finally{game.user=gmUser;foundry.applications.ux.TextEditor.implementation.enrichHTML=previous;}
});
test("read-only tabs have no link target or disabled native form button; support click and keyboard",async()=>{
 for(const [name,actionName] of [["character","daTab"],["house","daHouseTab"]]){
   const html=readFileSync(new URL("../templates/"+name+".hbs",import.meta.url),"utf8");
   assert.equal([...html.matchAll(new RegExp('<span role="button" tabindex="0" data-action="'+actionName+'"','g'))].length,2);
   assert.doesNotMatch(html,new RegExp('<(?:a|button)[^>]*data-action="'+actionName+'"'));
   assert.doesNotMatch(html,/href="#"/);
 }
 const original=game.user;
 try{
   game.user={id:"observer",name:"Observateur",isGM:false};
   FakeApp.prototype._onRender=function(){};
   for(const [Class,type,actionName,main,selector] of [
     [AtelierSheet,"Player Character","daTab","game",".da-sheet"],
     [NPCSheet,"Supporting Character","daTab","game",".da-sheet"],
     [HouseSheet,"House","daHouseTab","main",".da-house"]
   ]){
     const a=actor();a.type=type;a.isOwner=false;a.limited=false;
     const sheet=new Class({document:a}),root=document.createElement("div");
     sheet.element={querySelector:q=>q===selector?root:null};
     sheet._onRender({},{});
     let prevented=0,stopped=0,clicked=0,promise;
     const key=(value,tab,repeat=false)=>{
       const target={closest:q=>q===".da-nav-tab[role=button][data-da-tab]"?target:null,
         click(){clicked++;promise=action(sheet,actionName,{daTab:tab});}};
       root.events.keydown({key:value,target,repeat,preventDefault(){prevented++;},stopPropagation(){stopped++;}});
     };
     key("Enter","rp");await promise;assert.equal(sheet.activeTab,"rp");
     key(" ",main);await promise;assert.equal(sheet.activeTab,main);
     key("Enter","rp",true);assert.equal(clicked,2);assert.equal(prevented,3);assert.equal(stopped,3);
     a.limited=true;key("Enter","rp");await promise;assert.equal(sheet.activeTab,"rp");
     const count=sheet.renderCount;key(" ",main);await promise;
     assert.equal(sheet.renderCount,count);assert.equal(sheet.activeTab,"rp");
   }
 }finally{game.user=original;}
});
test("PJ and PNJ show only native skill scores and preserve old hidden gauge data",async()=>{
 const template=readFileSync(new URL("../templates/character.hbs",import.meta.url),"utf8");
 assert.doesNotMatch(template,/data-kind="(?:health|skill)"|daHealth|<progress|Vie \/ conflit/);
 for(const [Sheet,type] of [[AtelierSheet,"Player Character"],[NPCSheet,"Non-Player Character"],[NPCSheet,"Supporting Character"]]){
   const doc=actor();doc.type=type;doc.flags.health={value:3,max:8};
   const view=new Sheet({document:doc}),ctx=await view._prepareContext({});
   assert.equal(ctx.skills[0].max,7);
   assert.equal(ctx.skills[0].focuses,"Lames");
   assert.ok(!Object.hasOwn(ctx.skills[0],"value"));
   assert.ok(!Object.hasOwn(ctx,"health"));
   assert.ok(!Object.hasOwn(Sheet.DEFAULT_OPTIONS.actions,"daHealth"));
   await action(view,"daCounter",{kind:"skill",id:"Battle",step:"-1"});
   await action(view,"daCounter",{kind:"health",step:"-1"});
   assert.deepEqual(doc.system.Skills.Battle,{max:7,value:4,focuses:"Lames"});
   assert.deepEqual(doc.flags.health,{value:3,max:8});
 }
 const a=actor(),sheet=new AtelierSheet({document:a});
 await action(sheet,"daCounter",{kind:"det",step:"1"});
 assert.equal(a.system.resources.determination.value,2);
});
test("talent and asset creation, opening, chat and deletion via actual action handlers",async()=>{
 const a=actor(),sheet=new AtelierSheet({document:a});
 a.items.get=id=>a.items.find(i=>i.id===id);
 let next=0;
 a.createEmbeddedDocuments=async(type,data)=>{
   assert.equal(type,"Item");return data.map(raw=>{
     const item={...raw,id:"item"+(++next),system:{quality:1},sheet:new FakeApp()};
     item.delete=async()=>{a.items.splice(a.items.indexOf(item),1);};
     a.items.push(item);return item;
   });
 };
 for(const [kind,name] of [["talent","Maître de la lame"],["asset","Kindjal"],["asset","Bouclier"]]){
   const d=await action(sheet,"daItemAdd",{kind});
   assert.ok(d instanceof FakeDialog);
   await click(d,{name});assert.ok(d.closed);
   const item=a.items.at(-1);assert.equal(item.type,kind);assert.equal(item.name,name);assert.ok(item.sheet.rendered);
 }
 assert.equal(a.items.length,3);
 const asset=a.items[1];await action(sheet,"daItemOpen",{id:asset.id});assert.equal(asset.sheet.renderCount,2);
 messages=[];await action(sheet,"daItemChat",{id:asset.id});assert.equal(messages.length,1);assert.match(messages[0].content,/Kindjal/);
 const removal=await action(sheet,"daItemDelete",{id:asset.id});await click(removal,{});
 assert.equal(a.items.length,2);
 a.isOwner=false;assert.equal(await action(sheet,"daItemAdd",{kind:"talent"}),undefined);
 await action(sheet,"daItemChat",{id:a.items[0].id});assert.equal(messages.length,1);
});
test("sharing an item sends one complete card, omits private notes and never inserts raw HTML",async()=>{
 const a=actor(),sheet=new AtelierSheet({document:a});
 const talent={id:"t",type:"talent",name:"Talent <unique>",system:{description:"Description visible",rule:"Effet A & B\nDeuxième ligne",note:"Note confidentielle",faction:"Ginaz",forSkill:true,skill:"Battle",forDrive:false,drive:"Faith"}};
 const asset={id:"a",type:"asset",name:"Atout de test",system:{quality:3,keywords:"Lame, discret",description:"Description de l’atout",as:"Usage de l’atout",temporary:true}};
 const empty={id:"e",type:"talent",name:"Talent vide",system:{rule:"",description:""}};
 const duplicate={id:"d",type:"talent",name:"Doublon",system:{rule:"Effet identique",description:"Effet identique"}};
 a.items=[talent,asset,empty,duplicate];a.items.get=id=>a.items.find(i=>i.id===id);
 messages=[];
 await action(sheet,"daItemChat",{id:"t"});
 assert.equal(messages.length,1);const t=messages[0].content;
 assert.match(t,/Talent &lt;unique&gt;/);assert.match(t,/Effet A &amp; B\nDeuxième ligne/);
 assert.match(t,/Description visible/);assert.match(t,/Ginaz/);assert.match(t,/Combat/);
 assert.doesNotMatch(t,/Note confidentielle|Foi|<unique>/);
 await action(sheet,"daItemChat",{id:"a"});
 assert.equal(messages.length,2);const v=messages[1].content;
 for(const pattern of [/Qualité :<\/strong> 3/,/Lame, discret/,/Temporaire/,/Description de l’atout/,/Usage de l’atout/])assert.match(v,pattern);
 await action(sheet,"daItemChat",{id:"e"});
 assert.match(messages[2].content,/Aucune description renseignée/);
 await action(sheet,"daItemChat",{id:"d"});
 assert.equal(messages[3].content.match(/Effet identique/g).length,1);
 a.isOwner=false;await action(sheet,"daItemChat",{id:"t"});
 assert.equal(messages.length,4);
});
test("item share strips native secret blocks before escaping the visible text",async()=>{
 const original=globalThis.DOMParser;
 try{
   // Simulate the native DOM API for a private section in a formatted description.
   globalThis.DOMParser=class{
     parseFromString(source){
       let value=source;
       return {body:{get textContent(){return value.replace(/<[^>]*>/g,"");},querySelectorAll(q){
         if(!q.includes(".secret")||!value.includes('class="secret"'))return [];
         return [{remove(){value=value.replace(/<section class="secret">.*?<\/section>/gs,"");}}];
       }}};
     }
   };
   const a=actor(),sheet=new AtelierSheet({document:a});a.items=[{id:"t",type:"talent",name:"Talent",system:{rule:'<p>Effet public</p><section class="secret">SECRET MJ</section>'}}];
   a.items.get=id=>a.items.find(i=>i.id===id);messages=[];
   await action(sheet,"daItemChat",{id:"t"});
   assert.match(messages[0].content,/Effet public/);assert.doesNotMatch(messages[0].content,/SECRET MJ/);
 }finally{globalThis.DOMParser=original;}
});
test("resources, RP editors, roll and dashboard buttons preserve their receiver",async()=>{
 const a=actor(),sheet=new AtelierSheet({document:a});
 await action(sheet,"daEdit");assert.ok(sheet.editing);
 const reserve=await action(sheet,"daReserveNew");await click(reserve,{name:"Talent",value:"2",note:"Combat"});
 assert.equal(a.flags.reserves[0].value,2);
 const edit=await action(sheet,"daReserveEdit",{id:a.flags.reserves[0].id});await click(edit,{name:"Talent",value:"3"});
 assert.equal(a.flags.reserves[0].value,3);
 const narrative=await action(sheet,"daNarrative");await click(narrative,{appearance:"Barbe"});
 assert.equal(a.flags.rpNotes.appearance,"Barbe");
 a.system.details={biography:{value:""}};
 const bio=await action(sheet,"daBiography");await click(bio,{biography:"Origines"});
 assert.equal(a.system.details.biography.value,"Origines");
 const roll=await action(sheet,"daRoll",{skill:"Battle"});assert.ok(roll instanceof FakeDialog);
 const remove=await action(sheet,"daReserveDelete",{id:a.flags.reserves[0].id});await click(remove,{});
 assert.equal(a.flags.reserves.length,0);
 messages=[];history={since:0,events:[]};const dashboard=new Dashboard();
 await action(dashboard,"daRefresh");assert.ok(dashboard.rendered);
 assert.equal(dashboard.session,"all");assert.equal(history.since,0);
});
test("tracked roll counts exact drive and spends personal points separately",async()=>{
 messages=[];history={since:0,events:[]};
 const a=actor();a.flags.reserves=[{id:"r",name:"Maîtrise",value:2,note:"combat"}];
 const d=openRoll(a,"Battle","Faith");
 await click(d,{skill:"Battle",drive:"Faith",dice:"3",comp:"20",focus:"on",det:"on",difficulty:"2",reserve:"r",cost:"1"});
 assert.equal(messages.length,1);assert.equal(a.flags.reserves[0].value,1);assert.equal(a.system.resources.determination.value,0);
 const ev=eventFromMessage(messages[0]);assert.equal(ev.drive,"Faith");assert.equal(ev.skill,"Battle");assert.equal(ev.userId,"p");
 await syncHistory();await syncHistory();assert.equal(history.events.length,1);
 const dash=new Dashboard();const ctx=await dash._prepareContext();assert.equal(ctx.total,1);assert.equal(ctx.top,"Foi");
});
test("insufficient personal points or cancel does not record",async()=>{
 const a=actor();const n=messages.length;
 const d=openRoll(a,"Battle","Faith");await click(d,{skill:"Battle",drive:"Faith",dice:"2",comp:"20",reserve:"x",cost:"1",difficulty:""});
 assert.equal(messages.length,n);assert.ok(!d.closed);
});
test("native roller instrumentation takes choice identity instead of numeric value",async()=>{
 const a=actor();
 class Native {
   async performTest(...args){await this.sendToChat("native content",{dice:[]},args[5]);}
   async sendToChat(){throw Error("expected wrapped native receiver");}
   static async ui(){return new FakeDialog({buttons:[{action:"roll",callback:()=>new Native().performTest(2,13,1,false,20,a)}]});}
 }
 assert.equal(integrateNativeRoller(Native),true);
 const d=await Native.ui(a);
 const b={form:{querySelector:q=>q.includes('skill')?{dataset:{skill:"Battle"}}:{id:"dice-pool-drive-Duty"}}};
 await d.options.buttons[0].callback(null,b,d);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(eventFromMessage(messages.at(-1)).drive,"Duty");
 assert.equal(eventFromMessage(messages.at(-1)).source,"natif");
});

const ID="dune-atelier";
const gm={id:"gm",name:"MJ",isGM:true,active:true};
const player={id:"p",name:"Alice",isGM:false,active:true};
const second={id:"q",name:"Boris",isGM:false,active:false};
const third={id:"z",name:"Chloé",isGM:false,active:true};
function setupRequests(){
  messages=[];history={since:0,events:[]};warnings=[];
  game.user=gm;
  const a=actor(),b=actor();
  a.id="alpha";a.name="Finn";a.testUserPermission=u=>u.id==="p";
  b.id="beta";b.name="Kira";b.testUserPermission=u=>u.id==="q";
  game.users.contents=[gm,player,second,third];game.users.get=id=>game.users.contents.find(u=>u.id===id);
  game.actors.contents=[a,b];game.actors.get=id=>game.actors.contents.find(a=>a.id===id);
  player.character=a;second.character=b;
  return {a,b};
}
const fields=(extra={})=>({skill:"Battle",drive:"Faith",dice:"2",comp:"20",difficulty:"1",cost:"0",...extra});
test("manual jet D0, equality, failure and single message including outcome",async()=>{
 messages=[];const a=actor();
 for(const [difficulty,outcome] of [["0","success"],["2","success"],["3","failure"]]){
   const d=openRoll(a,"Battle","Faith");
   await click(d,fields({difficulty}));
   const m=messages.at(-1),meta=m.getFlag(ID,"driveUse");
   assert.equal(meta.difficulty,Number(difficulty));
   assert.equal(meta.successes,2);assert.equal(meta.outcome,outcome);
   assert.match(m.content,outcome==="success"?/RÉUSSITE/:/ÉCHEC/);
   assert.match(m.content,/da-dice/);assert.match(m.content,/da-chat-outcome/);
 }
 assert.equal(messages.length,3);
 const dialog=openRoll(a);await click(dialog,fields({difficulty:""}));assert.equal(messages.length,3);assert.ok(!dialog.closed);
});
test("GM request difficulty slider updates instantly and has no text fields",async()=>{
 setupRequests();
 const d=await action(new Dashboard(),"daRequest"),root=dialogBody(d);
 assert.match(root.innerHTML,/type="range" name="difficulty" min="0" max="10" step="1" value="1"/);
 assert.doesNotMatch(root.innerHTML,/name="note"|type="text"|<textarea/);
 assert.equal(root.output.textContent,"D1");
 for(const n of ["0","4","10"]){
   root.slider.value=n;root.listeners.input();
   assert.equal(root.output.textContent,"D"+n);assert.equal(root.attrs["aria-valuetext"],"D"+n);
 }
 await click(d,{difficulty:root.slider.value,skill:"Battle",players:["p"],visibility:"public"});
 assert.equal(requestFromMessage(messages[0]).difficulty,10);
 assert.match(root.innerHTML,/Suivi du jet · D10/);
 // Keep compatibility with request messages written by version 0.2.0.
 const old={...messages[0],getFlag:()=>({...messages[0].getFlag(ID,"rollRequest"),note:"Ancienne consigne"})};
 assert.equal(requestFromMessage(old).note,"Ancienne consigne");
});
test("GM request slider binds the actual rendered content if Foundry clones it",async()=>{
 setupRequests();
 const original=foundry.applications.api.DialogV2;
 try{
   foundry.applications.api.DialogV2=class extends FakeDialog{
     async render(){
       super.render();
       const content=document.createElement("div"),copy=document.createElement("div");
       copy.className="da-dialog";copy.innerHTML=dialogBody(this).innerHTML;content.append(copy);
       this.element=content;
       return this;
     }
   };
   const d=await openRequestDialog(),live=d.element.querySelector(".da-dialog");
   assert.notEqual(live,dialogBody(d));
   live.slider.value="5";live.listeners.input();assert.equal(live.output.textContent,"D5");
   await click(d,{difficulty:"5",skill:"Battle",players:["p"],visibility:"public"});
   assert.match(live.innerHTML,/Suivi du jet · D5/);
   assert.doesNotMatch(dialogBody(d).innerHTML,/Suivi du jet/);
 }finally{foundry.applications.api.DialogV2=original;}
});
test("GM request: eligible online/offline players checked, no-PJ disabled; selection and difficulty validated",async()=>{
 setupRequests();
 assert.deepEqual(requestRoster().map(r=>[r.user.id,r.actors.length]),[["p",1],["q",1],["z",0]]);
 const d=openRequestDialog();
 assert.match(dialogBody(d).innerHTML,/value="p" checked/);
 assert.match(dialogBody(d).innerHTML,/value="q" checked/);
 assert.match(dialogBody(d).innerHTML,/value="z" disabled/);
 assert.match(dialogBody(d).innerHTML,/Hors ligne/);
 assert.match(dialogBody(d).innerHTML,/Personnages destinataires/);assert.match(dialogBody(d).innerHTML,/>Finn<small>/);assert.match(dialogBody(d).innerHTML,/>Kira<small>/);assert.doesNotMatch(dialogBody(d).innerHTML,/Alice|Boris|Chloé/);
 assert.doesNotMatch(dialogBody(d).innerHTML,/name="actor-/);
 const params={difficulty:"3",skill:"Battle",note:"Alerte <script>",players:["p"],visibility:"public"};
 await click(d,{...params,players:[]});assert.equal(messages.length,0);
 await click(d,{...params,difficulty:"11"});assert.equal(messages.length,0);
 await click(d,{...params,players:["z"],"actor-z":"alpha"});assert.equal(messages.length,0);
 await click(d,params);assert.equal(messages.length,1);assert.ok(!d.closed);assert.match(dialogBody(d).innerHTML,/Suivi du jet · D3/);assert.match(dialogBody(d).innerHTML,/0 \/ 1 réponse/);
 const request=requestFromMessage(messages[0]);
 assert.deepEqual(request.targets,[{userId:"p",actorId:"alpha"}]);assert.equal(request.difficulty,3);
 assert.deepEqual(messages[0].whisper,["gm","p"]);assert.doesNotMatch(messages[0].content,/Alerte|script/);assert.equal(request.note,"");
 game.user=second;assert.equal(await openRequestedRoll(messages[0]),undefined);
 assert.equal(openRequestDialog(),undefined);
});
test("GM request automatically uses assigned PC, unique fallback and disables ambiguous users",async()=>{
 const {a}=setupRequests();
 const other=actor();other.id="alternate";other.name="Aardvark";other.testUserPermission=u=>u.id==="p";game.actors.contents.push(other);
 player.character=a.id;
 assert.equal(requestRoster().find(r=>r.user.id==="p").actor.id,"alpha");
 let d=openRequestDialog();
 assert.doesNotMatch(dialogBody(d).innerHTML,/name="actor-/);
 await click(d,{difficulty:"2",skill:"Battle",players:["p"],"actor-p":"alternate"});
 assert.deepEqual(requestFromMessage(messages[0]).targets,[{userId:"p",actorId:"alpha"}]);
 player.character=null;
 assert.equal(requestRoster().find(r=>r.user.id==="p").actor,null);
 d=openRequestDialog();assert.match(dialogBody(d).innerHTML,/value="p" disabled/);
 assert.match(dialogBody(d).innerHTML,/Plusieurs PJ : associer un personnage au joueur/);
 await click(d,{difficulty:"2",skill:"Battle",players:["p"]});assert.equal(messages.length,1);
 game.actors.contents=game.actors.contents.filter(a=>a.id!=="alternate");
 assert.equal(requestRoster().find(r=>r.user.id==="p").actor.id,"alpha");
 d=openRequestDialog();await click(d,{difficulty:"2",skill:"",players:["p"]});
 assert.equal(requestFromMessage(messages[1]).targets[0].actorId,"alpha");
});
test("manual and requested rolls have independent live dice and complication sliders",async()=>{
 const {a}=setupRequests();
 const d=openRequestDialog();await click(d,{difficulty:"1",skill:"Battle",players:["p"]});
 const request=messages[0];game.user=player;
 const manual=openRoll(a,"Battle","Faith"),popup=await openRequestedRoll(request);
 for(const instance of [manual,popup]){
   const root=dialogBody(instance);
   assert.match(root.innerHTML,/type="range" name="dice" min="1" max="5" step="1" value="2"/);
   assert.match(root.innerHTML,/type="range" name="comp" min="12" max="20" step="1" value="20"/);
   assert.doesNotMatch(root.innerHTML,/<select name="(?:dice|comp)"/);
   const dice=root.ranges.dice,comp=root.ranges.comp;
   assert.equal(dice.output.textContent,"2d20");assert.equal(comp.output.textContent,"≥ 20");
   dice.slider.value="5";dice.listeners.input();
   assert.equal(dice.output.textContent,"5d20");assert.equal(comp.output.textContent,"≥ 20");
   comp.slider.value="12";comp.listeners.input();
   assert.equal(comp.output.textContent,"≥ 12");assert.equal(comp.attrs["aria-valuetext"],"≥ 12");
   await click(instance,fields({dice:dice.slider.value,comp:comp.slider.value}));
   const result=messages.at(-1);
   assert.equal(result.rolls[0].expr,"5d20");assert.equal(result.getFlag(ID,"driveUse").complications,4);
   assert.match(result.content,/complication ≥ 12/);
 }
 assert.equal(messages.length,3);
});
test("GM can reopen closed request monitor from chat, reuse it and see live and completed results",async()=>{
 setupRequests();
 const d=openRequestDialog();await click(d,{difficulty:"3",skill:"Battle",players:["p","q"]});
 const req=messages[0];
 const renderCard=()=>{const card=document.createElement("div");
   calls.on.find(([name])=>name==="renderChatMessageHTML")[1](req,{querySelector:q=>q===".da-request-card"?card:null});
   return card.children;
 };
 let controls=renderCard(),open=controls.find(b=>b.textContent==="Rouvrir le suivi");
 assert.ok(open);assert.ok(controls.some(b=>b.textContent==="Annuler les réponses restantes"));
 assert.equal(await open.events.click(),d);assert.equal(d.frontCount,1);
 await click(d,{});assert.ok(d.closed);
 game.user=player;const p=await openRequestedRoll(req);await click(p,fields());
 assert.ok(!renderCard().some(b=>b.textContent==="Rouvrir le suivi"));
 game.user=gm;
 controls=renderCard();open=controls.find(b=>b.textContent==="Rouvrir le suivi");
 const [reopened,duplicate]=await Promise.all([open.events.click(),open.events.click()]);
 assert.notEqual(reopened,d);assert.equal(reopened,duplicate);
 assert.equal(reopened.options.modal,false);assert.equal(reopened.options.buttons.length,1);
 assert.equal(reopened.options.buttons[0].label,"Fermer");
 assert.match(dialogBody(reopened).innerHTML,/1 \/ 2 réponse/);assert.match(dialogBody(reopened).innerHTML,/Échec/);
 game.user=second;const q=await openRequestedRoll(req);await click(q,fields());
 game.user=gm;calls.on.find(([name])=>name==="createChatMessage")[1](messages.at(-1));
 assert.match(dialogBody(reopened).innerHTML,/2 \/ 2 réponse/);assert.match(dialogBody(reopened).innerHTML,/Terminé/);
 await click(reopened,{});assert.ok(reopened.closed);
 controls=renderCard();
 assert.ok(!controls.some(b=>b.textContent==="Annuler les réponses restantes"));
 const finished=await controls.find(b=>b.textContent==="Rouvrir le suivi").events.click();
 assert.match(dialogBody(finished).innerHTML,/Terminé/);await finished.close();
 assert.equal(messages.length,3);
 // Cancelled requests also retain a viewable monitor.
 await req.setFlag(ID,"rollRequest",{...req.getFlag(ID,"rollRequest"),cancelled:true});
 controls=renderCard();assert.ok(controls.some(b=>b.textContent==="Demande annulée."));
 const cancelled=await controls.find(b=>b.textContent==="Rouvrir le suivi").events.click();
 assert.match(dialogBody(cancelled).innerHTML,/Demande annulée/);await cancelled.close();
});
test("target popup: skill/difficulty locked, motivation required, private/public roll, duplicate protection and monitoring",async()=>{
 setupRequests();
 const d=openRequestDialog();
 await click(d,{difficulty:"3",skill:"Battle",note:"Épreuve",players:["p","q"],visibility:"gm"});
 const req=messages[0];assert.deepEqual(req.whisper,["gm","p","q"]);
 game.user=third;assert.equal(await openRequestedRoll(req,{auto:true}),undefined);
 game.user=player;
 const popup=await openRequestedRoll(req,{auto:true});
 assert.ok(popup);assert.equal(popup.options.modal,false);
 assert.match(dialogBody(popup).innerHTML,/name="difficulty"[^>]+value="3"[^>]+readonly/);
 assert.match(dialogBody(popup).innerHTML,/name="skill" disabled/);
 assert.equal(await openRequestedRoll(req,{auto:true}),undefined);
 assert.equal(await openRequestedRoll(req),popup);
 await click(popup,fields({drive:""}));assert.equal(messages.length,1);
 // Ignore tampered skill and difficulty for a GM request.
 await Promise.all([click(popup,fields({skill:"fake",difficulty:"0"})),click(popup,fields())]);
 assert.equal(messages.length,2);
 const result=messages[1],meta=result.getFlag(ID,"driveUse");
 assert.equal(meta.difficulty,3);assert.equal(meta.skill,"Battle");assert.equal(meta.source,"demande");
 assert.equal(meta.outcome,"failure");assert.equal(meta.requestId,req.id);
 assert.deepEqual(result.whisper,["p","gm"]);assert.match(result.content,/ÉCHEC/);
 assert.equal(await openRequestedRoll(req),undefined);
 game.user=second;
 const other=await openRequestedRoll(req);
 await click(other,fields({drive:"Duty",det:"on"}));
 assert.equal(messages.length,3);assert.equal(messages[2].getFlag(ID,"driveUse").outcome,"success");
 game.user=gm;await syncHistory();
 assert.equal(history.events.length,2);
 const current=activeRequests()[0];assert.deepEqual(current.players.map(p=>p.status),["Échec","Réussite"]);
 calls.on.find(([name])=>name==="createChatMessage")[1](messages[2]);
 assert.match(dialogBody(d).innerHTML,/2 \/ 2 réponse/);assert.match(dialogBody(d).innerHTML,/Terminé/);assert.match(dialogBody(d).innerHTML,/Réussite/);assert.match(dialogBody(d).innerHTML,/Échec/);
 await click(d,{});assert.ok(d.closed);
 const ctx=await new Dashboard()._prepareContext();
 assert.equal(ctx.total,2);assert.equal(ctx.recent[0].difficultyLabel,"D3");
});
test("closing and reopening pending popup; cancelled request cannot roll; non-GM message cannot create a request",async()=>{
 setupRequests();
 const d=openRequestDialog();await click(d,{difficulty:"0",skill:"",players:["p"],visibility:"public"});
 const req=messages[0];
 game.user=player;
 const first=await openRequestedRoll(req,{auto:true});
 await first.close();
 const reopened=await openRequestedRoll(req);assert.notEqual(first,reopened);
 await req.setFlag(ID,"rollRequest",{...req.getFlag(ID,"rollRequest"),cancelled:true});
 await click(reopened,fields());assert.equal(messages.length,1);
 assert.equal(await openRequestedRoll(req),undefined);
 assert.equal(requestFromMessage({...req,author:player}),null);
});

test("session dashboard automatically detects old and recent history without creating sessions manually",async()=>{
 setupRequests();
 history={since:0,events:[]};
 const old={id:"old",time:new Date(2026,11,16,23,59).getTime(),userId:"p",userName:"Alice",actorId:"alpha",actorName:"Finn",drive:"Duty",skill:"Battle"};
 history.events=[old,{...old,id:"recent",time:old.time+7*86400000,drive:"Faith"}];history.sessionStarts=[0,100,200];
 const dashboard=new Dashboard();
 dashboard.session="1";
 assert.deepEqual(dashboard.filtered().map(e=>e.id),["recent"]);
 dashboard.session="2";assert.equal(dashboard.filtered().length,2);
 const ctx=await dashboard._prepareContext();
 assert.match(ctx.scope,/Dernière session détectée : 2/);assert.equal(ctx.recent[0].sessionLabel,"Session 2");
 assert.equal(ctx.recent[0].date,"23/12/2026");assert.equal(ctx.recent[1].date,"16/12/2026");
 assert.ok(ctx.sessionOptions.some(o=>o.name==="2 dernières sessions"));assert.ok(!ctx.sessionOptions.some(o=>o.name.includes("jours")));
 await syncHistory();assert.equal(history.events.length,2);assert.ok(!Object.hasOwn(history,"sessionStarts"));
 assert.equal(dashboard.filtered().length,2);
 assert.ok(!Object.hasOwn(Dashboard.DEFAULT_OPTIONS.actions,"daNewSession"));
 dashboard.session="all";assert.equal(dashboard.filtered().length,2);
});
test("Foundry v14 native scene control: MJ only, two buttons, respects existing ordering and opens both dialogs",async()=>{
 setupRequests();
 const hook=calls.on.find(([name])=>name==="getSceneControlButtons")[1];
 const controls={tokens:{order:0},tiles:{order:7}};
 hook(controls);
 const group=controls.duneAtelierGM;
 assert.equal(group.name,"duneAtelierGM");assert.equal(group.title,"MJ Control");assert.equal(group.order,8);
 assert.match(group.icon,/dune-atelier-sandworm/);
 assert.deepEqual(Object.keys(group.tools),["request","stats"]);assert.ok(Object.values(group.tools).every(t=>t.button===true));
 const activations=[];
 ui.controls={activate:async config=>{activations.push(config);}};
 const request=await group.tools.request.onChange();assert.ok(request instanceof FakeDialog);
 assert.equal(request.options.modal,false);
 assert.equal(request.options.content.hasAttributes(),false);
 assert.equal(dialogBody(request).className,"da-dialog");
 const dashboard=await group.tools.stats.onChange();assert.ok(dashboard instanceof Dashboard);
 assert.deepEqual(activations,[{control:"tokens",tool:"select"},{control:"tokens",tool:"select"}]);
 delete ui.controls;
 hook(controls);assert.equal(Object.keys(controls).length,3);assert.equal(controls.duneAtelierGM.order,8);
 game.user=player;assert.equal(await group.tools.request.onChange(),undefined);
 hook(controls);assert.equal(controls.duneAtelierGM,undefined);assert.deepEqual(Object.keys(controls),["tokens","tiles"]);
 game.user=gm;game.system.id="other";hook(controls);assert.equal(controls.duneAtelierGM,undefined);game.system.id="dune";
});
test("native scene control restores tokens even if the request dialog fails",async()=>{
 setupRequests();
 const hook=calls.on.find(([name])=>name==="getSceneControlButtons")[1],controls={tokens:{order:0}};
 hook(controls);
 const activations=[];
 ui.controls={activate:async config=>{activations.push(config);}};
 const original=foundry.applications.api.DialogV2;
 const originalError=console.error;
 try{
   foundry.applications.api.DialogV2=class {constructor(){throw Error("Test: popup refused");}};
   console.error=()=>{};
   await assert.rejects(controls.duneAtelierGM.tools.request.onChange(),/popup refused/);
   assert.deepEqual(activations,[{control:"tokens",tool:"select"}]);
 }finally{
   foundry.applications.api.DialogV2=original;console.error=originalError;delete ui.controls;
 }
});
test("native window chrome not affected by Atelier typography; packaged worm asset exists",()=>{
 const css=readFileSync(new URL("../styles/atelier.css",import.meta.url),"utf8");
 assert.doesNotMatch(css,/\.dune-atelier\s+button\b/);
 assert.match(css,/\.dune-atelier :where\(\.window-content\) button/);
 assert.match(css,/mask:url\("\.\.\/assets\/sandworm\.svg"\)/);
 assert.match(readFileSync(new URL("../assets/sandworm.svg",import.meta.url),"utf8"),/<svg/);
});

function embeddedItems(a){
 a.items.get=id=>a.items.find(i=>i.id===id);
 let serial=0;
 a.createEmbeddedDocuments=async(type,data)=>{
   assert.equal(type,"Item");
   return data.map(raw=>{
     const item={...raw,id:"embedded-"+(++serial),system:{...raw.system},sheet:new FakeApp()};
     item.update=async changes=>{for(const [k,v] of Object.entries(changes)){if(k.startsWith("system."))item.system[k.slice(7)]=v;else item[k]=v;}};
     item.delete=async()=>{a.items.splice(a.items.indexOf(item),1);};
     a.items.push(item);return item;
   });
 };
}
test("NPC and supporting sheets hide absent native PC resources, roll and add skills/resources without polluting PJ statistics",async()=>{
 setupRequests();
 const a=actor();a.type="Non-Player Character";delete a.system.resources;a.system.Role="Garde";embeddedItems(a);
 const sheet=new NPCSheet({document:a});
 const context=await sheet._prepareContext({});
 assert.equal(context.npc,true);assert.equal(context.actorKind,"PNJ");
 assert.equal(context.hasDetermination,false);assert.equal(context.hasXP,false);
 const d=await action(sheet,"daItemAdd",{kind:"asset"});await click(d,{name:"Kindjal"});
 assert.equal(a.items[0].type,"asset");
 const roll=await action(sheet,"daRoll",{skill:"Battle"});
 assert.doesNotMatch(dialogBody(roll).innerHTML,/name="det"/);
 await click(roll,fields({drive:"Duty",difficulty:"2"}));
 assert.equal(messages.length,1);assert.equal(messages[0].getFlag("dune-atelier","driveUse").actorType,"Non-Player Character");
 assert.equal(eventFromMessage(messages[0]),null);
 await action(sheet,"daCounter",{kind:"det",step:"1"});assert.equal(a.system.resources,undefined);
 game.user=player;
 assert.equal((await sheet._prepareContext({})).owner,false);assert.equal(await action(sheet,"daItemAdd",{kind:"talent"}),undefined);
 a.type="Supporting Character";
 const supported=await sheet._prepareContext({});
 assert.equal(supported.actorKind,"Personnage secondaire");assert.equal(supported.owner,true);
 game.user=gm;
});
test("House sheet native fields and roles, creation/editing of primary/secondary domains and enemies, RP and permissions",async()=>{
 setupRequests();
 const a=actor();a.type="House";a.name="Al-Rashan";
 a.system={homeworld:"Caladan",house_type:"Maison mineure",traits:"Loyauté",motto:"Intellegere ut regnemus",Roles:{Ruler:{name:"Al-Rashan"},Heir:{name:"Héritier"},"Chief Physician":{name:""}},domains:[]};
 embeddedItems(a);
 const house=new HouseSheet({document:a});
 let ctx=await house._prepareContext({});
 assert.equal(ctx.houseType,"Maison mineure");assert.equal(ctx.occupiedRoles,2);assert.equal(ctx.roles.length,13);
 await action(house,"daHouseEdit");
 await house.changeField({dataset:{path:"system.motto"},value:"Nouvelle devise"});
 await house.changeField({dataset:{houseRole:"Chief Physician",houseRoleField:"choice"},value:"npc"});
 await house.changeField({dataset:{houseRole:"Chief Physician",houseRoleField:"name"},value:"Dr. U"});
 assert.equal(a.system.motto,"Nouvelle devise");assert.equal(a.system.Roles["Chief Physician"].name,"Dr. U");
 await house.changeField({dataset:{path:"system.invalid"},value:"bad"});assert.equal(a.system.invalid,undefined);
 let d=await action(house,"daHouseDomainAdd",{primary:"true"});
 await click(d,{primary:"true",area:"Industrie",field:"Technologie",details:"Fabrication"});
 assert.equal(a.items[0].system.primary,true);
 d=await action(house,"daHouseDomainAdd",{primary:"false"});
 await click(d,{primary:"false",area:"Commerce",field:"Transport",details:"Réseau"});
 assert.equal(a.items[1].system.primary,false);
 const domain=a.items[0];d=await action(house,"daHouseDomainEdit",{id:domain.id});await click(d,{primary:"false",area:"Industrie",field:"Technologie",details:"Édition"});
 assert.equal(domain.system.primary,false);assert.equal(domain.system.details,"Édition");
 d=await action(house,"daHouseEnemyAdd");await click(d,{name:"Rival",type:"Maison",hatred:"7",reason:"Conflit",notes:"Secret"});
 const enemy=a.items.at(-1);assert.equal(enemy.type,"enemy");assert.equal(enemy.system.hatred,7);
 d=await action(house,"daHouseEnemyEdit",{id:enemy.id});await click(d,{name:"Rival",type:"Maison",hatred:"8",reason:"Rivalité",notes:"Secret"});
 assert.equal(enemy.system.hatred,8);
 await action(house,"daHouseTab",{daTab:"rp"});
 d=await action(house,"daHouseBiography");await click(d,{biography:"Histoire de la Maison"});
 assert.equal(a.system.details.biography.value,"Histoire de la Maison");
 ctx=await house._prepareContext({});assert.equal(ctx.rpTab,true);assert.equal(ctx.secondary.length,2);assert.equal(ctx.enemies[0].notes,"Secret");
 await action(house,"daHouseTab",{daTab:"main"});assert.ok((await house._prepareContext({})).mainTab);
 a.isOwner=false;game.user=player;
 ctx=await house._prepareContext({});assert.equal(ctx.owner,false);assert.equal(ctx.enemies[0].notes,"");
 assert.equal(await action(house,"daHouseEnemyEdit",{id:enemy.id}),undefined);
 await house.changeField({dataset:{path:"system.motto"},value:"Ne pas écrire"});assert.equal(a.system.motto,"Nouvelle devise");
 a.limited=true;ctx=await house._prepareContext({});assert.equal(ctx.limited,true);assert.equal(ctx.enemies,undefined);assert.equal(ctx.roles,undefined);assert.equal(ctx.primary,undefined);assert.equal(ctx.rpTab,true);assert.equal(ctx.mainTab,false);assert.equal(ctx.bio,"Histoire de la Maison");const renders=house.renderCount;await action(house,"daHouseTab",{daTab:"main"});assert.equal(house.renderCount,renders);
 game.user=gm;a.isOwner=true;
 const deletion=await action(house,"daHouseRemove",{id:enemy.id});await click(deletion,{});
 assert.equal(a.items.length,2);
});

test("requests show each player's chosen skill and drive beside the result; dashboard filters only session and character",async()=>{
 setupRequests();
 const d=openRequestDialog();await click(d,{difficulty:"1",skill:"",players:["p","q"]});
 const req=messages[0];
 game.user=player;const p=await openRequestedRoll(req);await click(p,fields({skill:"Battle",drive:"Faith"}));
 game.user=gm;
 let current=activeRequests()[0];assert.equal(current.players[0].resultLabel,"Combat — Foi — Réussite");
 assert.equal(current.players[1].resultLabel,"En attente");
 assert.deepEqual(current.players.map(x=>x.actor),["Finn","Kira"]);assert.ok(current.players.every(x=>!Object.hasOwn(x,"name")));
 assert.match(dialogBody(d).innerHTML,/<strong>Finn<\/strong>/);assert.doesNotMatch(dialogBody(d).innerHTML,/Alice|Boris/);
 game.user=second;const q=await openRequestedRoll(req);await click(q,fields({skill:"Battle",drive:"Duty"}));
 game.user=gm;await syncHistory();
 current=activeRequests()[0];assert.equal(current.players[1].resultLabel,"Combat — Devoir — Réussite");
 const dashboard=new Dashboard();dashboard.character="alpha";
 const ctx=await dashboard._prepareContext();
 assert.equal(ctx.total,1);assert.ok(!Object.hasOwn(ctx,"players"));assert.deepEqual(ctx.characters.map(x=>x.name),["Finn"]);assert.ok(!Object.hasOwn(ctx.recent[0],"userName"));assert.equal(ctx.recent[0].actorName,"Finn");
 assert.ok(!Object.hasOwn(ctx,"playerOptions"));
 let template=readFileSync(new URL("../templates/dashboard.hbs",import.meta.url),"utf8");
 assert.deepEqual([...template.matchAll(/data-filter="([^"]+)"/g)].map(m=>m[1]),["session","character"]);
 assert.match(template,/\{\{resultLabel\}\}/);assert.doesNotMatch(template,/Par joueur|<th>Joueur<\/th>|\{\{userName\}\}|\{\{name\}\} · \{\{actor\}\}/);
 game.user=gm;await d.close();
});

test("drop native compendium Item UUID on Atelier: preserve rules and source, new embedded identity, no write for observer",async()=>{
 const a=actor();a.uuid="Actor.char";
 const received=[];
 a.createEmbeddedDocuments=async(type,data)=>{assert.equal(type,"Item");received.push(...data);};
 const root=document.createElement("div");
 FakeApp.prototype._onRender=function(){};
 const sheet=new AtelierSheet({document:a});
 sheet.element={querySelector:q=>q===".da-sheet"?root:null};
 sheet._onRender({},{});
 for(const type of ["talent","asset"]){
   const uuid="Compendium.dune-atelier-compendium-fr."+type+"s-fr.Item.x";
   const sys=type==="asset"?{quality:2,description:"Objet",as:"Usage"}:{description:"Talent",rule:"Effet"};
   const raw={_id:"x",name:"Exemple",type,system:sys,flags:{"dune-atelier-compendium-fr":{book:"Livre de base"}},ownership:{default:0},folder:null,_stats:{}};
   globalThis.fromUuid=async key=>{assert.equal(key,uuid);return {documentName:"Item",type,toObject:()=>structuredClone(raw)};};
   const evt={dataTransfer:{getData:()=>JSON.stringify({type:"Item",uuid})},preventDefault(){},stopPropagation(){}};
   await root.events.drop(evt);
   assert.deepEqual(received.at(-1).system,sys);assert.deepEqual(received.at(-1).flags,raw.flags);
   for(const k of ["_id","folder","ownership","_stats"])assert.ok(!Object.hasOwn(received.at(-1),k));
 }
 assert.equal(received.length,2);
 a.isOwner=false;
 await root.events.drop({dataTransfer:{getData:()=>{throw Error("Observer must not import");}},preventDefault(){},stopPropagation(){}});
 assert.equal(received.length,2);
 delete globalThis.fromUuid;
});

test("reserve panel derives only real personal pools from talents, hides when empty, and never writes when opening",async()=>{
 const a=actor(),sheet=new AtelierSheet({document:a});
 const template=readFileSync(new URL("../templates/character.hbs",import.meta.url),"utf8");
 assert.match(template,/\{\{#if hasReserves\}\}\s*<section class="da-panel da-reserve-panel">/);
 assert.doesNotMatch(template,/personalTotal|da-momentum|Aucune réserve personnelle/);
 let ctx=await sheet._prepareContext({});
 assert.equal(ctx.hasReserves,false);assert.equal(ctx.canAddReserve,false);
 assert.doesNotMatch(dialogBody(openRoll(a,"Battle","Duty")).innerHTML,/name="reserve"|name="cost"/);
 await action(sheet,"daEdit");ctx=await sheet._prepareContext({});
 assert.equal(ctx.canAddReserve,true);assert.equal(ctx.hasReserves,false);
 a.items=[
   {id:"asset",type:"asset",name:"Maître de bataille",system:{}},
   {id:"ded",type:"talent",name:"Dévouement",system:{rule:"Ajoutez 1 Impulsion à la réserve commune."}},
   {id:"mentat",type:"talent",name:"Mentat tordu",system:{rule:"Impulsion bonus"}}
 ];
 assert.equal((await sheet._prepareContext({})).hasReserves,false);
 a.items.push({id:"battle",type:"talent",name:"MAITRE DE BATAILLE",system:{}});
 ctx=await sheet._prepareContext({});
 assert.equal(ctx.hasReserves,true);assert.equal(ctx.canAddReserve,false);assert.equal(ctx.reserves.length,1);
 assert.equal(ctx.reserves[0].automatic,true);assert.equal(ctx.reserves[0].value,0);
 assert.equal(a.flags.reserves,undefined);
 const gmUser=game.user;
 try{
   game.user={id:"observer",isGM:false};a.isOwner=false;
   ctx=await sheet._prepareContext({});assert.equal(ctx.hasReserves,true);assert.equal(ctx.owner,false);assert.equal(a.flags.reserves,undefined);
   assert.equal(await action(sheet,"daReserveGrant",{id:ctx.reserves[0].id}),undefined);
   a.limited=true;ctx=await sheet._prepareContext({});assert.ok(!Object.hasOwn(ctx,"reserves"));
 }finally{game.user=gmUser;a.isOwner=true;a.limited=false;}
 const id=(await sheet._prepareContext({})).reserves[0].id;
 await action(sheet,"daCounter",{kind:"reserve",id,step:"1"});
 assert.equal(a.flags.reserves[0].value,1);assert.equal(a.flags.reserves[0].talentId,"battle");
 // Removing the talent makes its points unavailable immediately; a fresh copy starts at zero.
 a.items.pop();assert.equal((await sheet._prepareContext({})).hasReserves,false);
 assert.doesNotMatch(dialogBody(openRoll(a,"Battle","Duty")).innerHTML,/name="reserve"/);
 a.items.push({id:"newbattle",type:"talent",name:"Maître de bataille",system:{}});
 assert.equal((await sheet._prepareContext({})).reserves[0].value,0);
});

test("matching old manual reserve is reused instead of duplicated; named or renamed compendium talents are recognized",async()=>{
 const a=actor(),sheet=new AtelierSheet({document:a});
 a.flags.reserves=[{id:"old",name:"Maître de bataille",value:3,note:"Note existante"},{id:"home",name:"Autre réserve",value:2,note:""}];
 a.items=[{id:"b",type:"talent",name:"Battle Master",system:{}},{id:"duplicate",type:"talent",name:"Maître de bataille",system:{}}];
 let ctx=await sheet._prepareContext({});
 assert.equal(ctx.reserves.length,2);const r=ctx.reserves.find(r=>r.automatic);
 assert.equal(r.id,"old");assert.equal(r.value,3);assert.equal(r.note,"Note existante");
 assert.equal(await action(sheet,"daReserveDelete",{id:"old"}),undefined);
 await action(sheet,"daCounter",{kind:"reserve",id:"old",step:"-1"});
 assert.equal(a.flags.reserves[0].talentId,"b");
 assert.equal(a.flags.reserves[0].value,2);
 a.items=[{id:"renamed",type:"talent",name:"Préparation tactique",system:{},_stats:{compendiumSource:"Compendium.dune-atelier-compendium-fr.talents-supplements-fr.Item.20ceaa88d4b780f7"}}];
 ctx=await sheet._prepareContext({});assert.equal(ctx.reserves.length,2);assert.equal(ctx.reserves[0].name,"Préparation tactique");
 assert.equal(ctx.reserves[0].value,0);assert.equal(ctx.reserves[1].value,2);
});

test("explicit preparation test locks Combat D1, credits only the new surplus and displays it in the same roll card",async()=>{
 messages=[];
 const a=actor(),sheet=new AtelierSheet({document:a});a.items=[{id:"battle",type:"talent",name:"Maître de bataille",system:{}}];
 const id=(await sheet._prepareContext({})).reserves[0].id;
 // The mock roll gives a critical 1 and a failure 18 => 2 successes, 1 surplus.
 const prep=await action(sheet,"daReserveGrant",{id});const html=dialogBody(prep).innerHTML;
 assert.match(html,/name="skill" disabled/);assert.match(html,/name="difficulty"[^>]+value="1"[^>]+readonly/);assert.doesNotMatch(html,/name="reserve"/);
 await click(prep,{skill:"Discipline",drive:"Faith",dice:"2",comp:"20",difficulty:"8"});
 assert.equal(messages.length,1);assert.equal(a.flags.reserves[0].value,1);
 assert.match(messages[0].content,/Maître de bataille : 1 Impulsion personnelle/);
 assert.equal(messages[0].getFlag("dune-atelier","driveUse").difficulty,1);
 assert.equal(messages[0].getFlag("dune-atelier","driveUse").skill,"Battle");
 const again=await action(sheet,"daReserveGrant",{id});await click(again,{drive:"Faith",dice:"2",comp:"20"});
 assert.equal(a.flags.reserves[0].value,1); // replacement, never accumulation across conflicts
 const ordinary=openRoll(a,"Battle","Faith");
 assert.match(dialogBody(ordinary).innerHTML,/name="reserve"/);
 await click(ordinary,{skill:"Battle",drive:"Faith",dice:"2",comp:"20",difficulty:"1"});
 assert.equal(a.flags.reserves[0].value,1); // unrelated combat roll does not credit
 const payment=openRoll(a,"Battle","Faith");await click(payment,{skill:"Battle",drive:"Faith",dice:"2",comp:"20",difficulty:"1",reserve:id,cost:"1"});
 assert.equal(a.flags.reserves[0].value,0);
 await action(sheet,"daCounter",{kind:"reserve",id,step:"1"});
 const reset=await action(sheet,"daReserveReset",{id});await click(reset,{});
 assert.equal(a.flags.reserves[0].value,0);assert.equal((await sheet._prepareContext({})).hasReserves,true);
});

test("preparation result is blocked if the talent is removed before rolling and rolls back if chat creation fails",async()=>{
 messages=[];
 const a=actor(),sheet=new AtelierSheet({document:a});a.items=[{id:"battle",type:"talent",name:"Maître de bataille",system:{}}];
 const id=(await sheet._prepareContext({})).reserves[0].id;
 const prep=await action(sheet,"daReserveGrant",{id});a.items=[];
 await click(prep,{drive:"Faith",dice:"2",comp:"20"});
 assert.equal(messages.length,0);assert.equal(a.flags.reserves,undefined);
 a.items=[{id:"battle",type:"talent",name:"Maître de bataille",system:{}}];
 await action(sheet,"daCounter",{kind:"reserve",id,step:"1"});
 await action(sheet,"daCounter",{kind:"reserve",id,step:"1"});
 const before=a.flags.reserves[0].value,orig=ChatMessage.create,originalError=console.error;
 try{
   ChatMessage.create=async()=>{throw Error("simulated chat failure");};
   console.error=(...args)=>{if(!String(args[1]).includes("simulated chat failure"))originalError(...args);};
   const prep2=await action(sheet,"daReserveGrant",{id});
   // The fake notification handler throws to make unexpected errors fail tests.
   await assert.rejects(click(prep2,{drive:"Faith",dice:"2",comp:"20"}),/simulated chat failure/);
   assert.equal(a.flags.reserves[0].value,before);
 }finally{ChatMessage.create=orig;console.error=originalError;}
});

test("failed preparation grants zero, does not accumulate old points or touch another personal reserve",async()=>{
 messages=[];
 const a=actor(),sheet=new AtelierSheet({document:a});
 a.items=[{id:"b",type:"talent",name:"Maître de bataille",system:{}}];
 a.flags.reserves=[{id:"r",name:"Autre talent",value:2}];
 const id=(await sheet._prepareContext({})).reserves[0].id;
 for(let i=0;i<3;i++)await action(sheet,"daCounter",{kind:"reserve",id,step:"1"});
 const orig=Roll;
 try{
   globalThis.Roll=class {async evaluate(){this.dice=[{results:[{result:19},{result:20}]}];return this;}};
   const prep=await action(sheet,"daReserveGrant",{id});
   await click(prep,{drive:"Faith",dice:"2",comp:"20"});
   assert.equal(messages.length,1);assert.match(messages[0].content,/ÉCHEC/);
   assert.equal(a.flags.reserves.find(r=>r.id===id).value,0);
   assert.equal(a.flags.reserves.find(r=>r.id==="r").value,2);
 }finally{globalThis.Roll=orig;}
});

test("chat underlines only the selected motivation with a nonempty statement and snapshots escaped text",async()=>{
 messages=[];
 const a=actor();
 a.system.Drives.Duty.statement='Mon devoir est de protéger l’héritier. "Jamais" & toujours.';
 a.system.Drives.Faith.statement="Autre conviction";
 const d=openRoll(a,"Battle","Duty");
 await click(d,{skill:"Battle",drive:"Duty",dice:"2",comp:"20",difficulty:"1"});
 assert.equal(messages.length,1);
 const first=messages[0].content;
 assert.match(first,/Combat \+ <span class="da-drive-conviction"[^>]+title="Mon devoir est de protéger l’héritier\. &quot;Jamais&quot; &amp; toujours\."[^>]*>Devoir<\/span>/);
 assert.doesNotMatch(first,/Autre conviction/);
 assert.match(first,/aria-label="Devoir: /);
 a.system.Drives.Duty.statement="Nouvelle conviction";
 assert.equal(messages[0].content,first);
 a.system.Drives.Faith.statement=" \n\t ";
 const empty=openRoll(a,"Battle","Faith");
 await click(empty,{skill:"Battle",drive:"Faith",dice:"2",comp:"20",difficulty:"1"});
 assert.match(messages[1].content,/Combat \+ Foi<\/div>/);
 assert.doesNotMatch(messages[1].content,/da-drive-conviction|Nouvelle conviction/);
 const css=readFileSync(new URL("../styles/atelier.css",import.meta.url),"utf8");
 assert.match(css,/\.da-drive-conviction\{[^}]*text-decoration-style:dotted/);
});

test("a requested roll shows the selected drive conviction in the same card",async()=>{
 setupRequests();
 const a=game.actors.contents.find(a=>a.id==="alpha");
 a.system.Drives.Faith.statement="La foi donne la force.";
 const req=await openRequestDialog();await click(req,{difficulty:"2",skill:"Battle",players:["p"]});
 game.user=player;
 const d=await openRequestedRoll(messages[0]);await click(d,fields({drive:"Faith"}));
 assert.equal(messages.length,2);
 assert.match(messages[1].content,/title="La foi donne la force\."[^>]*>Foi<\/span>/);
 assert.match(messages[1].content,/da-chat-outcome/);
 game.user=gm;
});

test("native tracked rolls retain their content and flavor and show a statement only when available",async()=>{
 messages=[];
 const a=actor();a.system.Drives.Duty.statement="Protéger l’héritier.";
 class Native{
   async performTest(...args){await this.sendToChat("<div>Résultat natif</div>",{dice:[]},args[5],"Titre natif");}
   async sendToChat(){throw Error("expected wrapped native receiver");}
   static async ui(){return new FakeDialog({buttons:[{action:"roll",callback:()=>new Native().performTest(2,13,1,false,20,a)}]});}
 }
 assert.equal(integrateNativeRoller(Native),true);
 const b={form:{querySelector:q=>q.includes('skill')?{dataset:{skill:"Battle"}}:{id:"dice-pool-drive-Duty"}}};
 const d=await Native.ui(a);await d.options.buttons[0].callback(null,b,d);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(messages.length,1);assert.equal(messages[0].flavor,"Titre natif");
 assert.match(messages[0].content,/title="Protéger l’héritier\."[^>]*>Devoir<\/span>/);
 assert.ok(messages[0].content.endsWith("<div>Résultat natif</div>"));
 a.system.Drives.Duty.statement="";
 const empty=await Native.ui(a);await empty.options.buttons[0].callback(null,b,empty);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(messages[1].content,"<div>Résultat natif</div>");
});

test("formatted conviction excludes secret sections from the shared tooltip",async()=>{
 messages=[];
 const original=globalThis.DOMParser;
 try{
   globalThis.DOMParser=class{
     parseFromString(source){
       let value=source;
       return {body:{get textContent(){return value.replace(/<[^>]*>/g,"");},querySelectorAll(q){
         if(!q.includes(".secret")||!value.includes('class="secret"'))return [];
         return [{remove(){value=value.replace(/<section class="secret">.*?<\/section>/gs,"");}}];
       }}};
     }
   };
   const a=actor();a.system.Drives.Duty.statement='<p>Le devoir avant tout.</p><section class="secret">CONFIDENTIEL</section>';
   const d=openRoll(a,"Battle","Duty");await click(d,{skill:"Battle",drive:"Duty",dice:"2",comp:"20",difficulty:"1"});
   assert.match(messages[0].content,/title="Le devoir avant tout\."/);
   assert.doesNotMatch(messages[0].content,/CONFIDENTIEL|<p>Le devoir/);
 }finally{globalThis.DOMParser=original;}
});

test("world history and actor reserves survive a serialized reload and a cleared chat, then a later session",async()=>{
 setupRequests();
 const a=actor(),sheet=new AtelierSheet({document:a});
 a.items=[{id:"b",type:"talent",name:"Maître de bataille",system:{}}];
 const id=(await sheet._prepareContext({})).reserves[0].id;
 await action(sheet,"daCounter",{kind:"reserve",id,step:"1"});
 await action(sheet,"daCounter",{kind:"reserve",id,step:"1"});
 const d=openRoll(a,"Battle","Duty");await click(d,fields({skill:"Battle",drive:"Duty"}));
 const t0=messages[0].timestamp;
 await syncHistory();assert.equal(history.events.length,1);
 // Simulate persistence in the server's world database and an entirely new actor sheet.
 history=JSON.parse(JSON.stringify(history));
 const persistedFlags=JSON.parse(JSON.stringify(a.flags)),persistedItems=JSON.parse(JSON.stringify(a.items));
 messages=[];
 const reloaded=actor();reloaded.flags=persistedFlags;reloaded.items=persistedItems;
 const reopened=new AtelierSheet({document:reloaded});
 assert.equal((await reopened._prepareContext({})).reserves[0].value,2);
 await syncHistory();assert.equal(history.events.length,1);
 const later=openRoll(reloaded,"Battle","Faith");await click(later,fields({skill:"Battle",drive:"Faith"}));
 messages[0].timestamp=t0+7*86400000;
 await syncHistory();assert.equal(history.events.length,2);
 const dashboard=new Dashboard();const ctx=await dashboard._prepareContext();
 assert.equal(ctx.total,2);assert.match(ctx.scope,/2 session\(s\)/);
 assert.equal((await reopened._prepareContext({})).reserves[0].value,2);
});

test("capture a roll before rapid chat deletion, retry failed persistence, and deduplicate on replay",async()=>{
 setupRequests();const a=actor(),roll=openRoll(a,"Battle","Duty");
 await click(roll,fields({skill:"Battle",drive:"Duty"}));
 const m=messages[0],originalSet=game.settings.set;
 let fail=true;
 game.settings.set=async(...args)=>{if(fail){fail=false;throw new Error("temporary database failure");}return originalSet(...args);};
 try{
   const write=syncHistory(m);messages=[];
   await assert.rejects(write,/temporary database failure/);
   assert.equal(history.events.length,0);
   await syncHistory();assert.equal(history.events.length,1);assert.equal(history.events[0].id,m.id);
   await syncHistory(m);assert.equal(history.events.length,1);
 }finally{game.settings.set=originalSet;}
});

test("settings backup menu is restricted to GM and export includes all sessions after refreshing history",async()=>{
 setupRequests();
 const menu=calls.menus.find(([namespace,key])=>namespace==="dune-atelier"&&key==="backup");
 assert.ok(menu);assert.equal(menu[2].restricted,true);assert.equal(menu[2].type,StatsBackup);
 const a=actor(),d=openRoll(a,"Battle","Duty");await click(d,fields({skill:"Battle",drive:"Duty"}));
 const old=messages[0].timestamp-7*86400000;
 history.events=[{...eventFromMessage(messages[0]),id:"old",time:old,drive:"Faith"}];
 const saved=[];
 const originalSave=foundry.utils.saveDataToFile,originalInfo=ui.notifications.info,previousWorld=game.world;
 try{
   game.world={id:"dune-world",title:"Campagne Dune"};
   foundry.utils.saveDataToFile=(data,type,name)=>saved.push({data,type,name});
   ui.notifications.info=()=>{};
   const app=new StatsBackup();await action(app,"daBackupExport");
   assert.equal(saved.length,1);assert.equal(saved[0].type,"application/json");assert.match(saved[0].name,/^Dune_Atelier_Stats_.*\.json$/);
   const backup=JSON.parse(saved[0].data);
   assert.equal(backup.world.id,"dune-world");assert.equal(backup.history.events.length,2);
   assert.equal(backup.history.events[0].time,old);assert.match(app.status,/2 jet/);
   game.user=player;assert.equal((await app._prepareContext()).denied,true);
   await assert.rejects(exportStatsBackup(),/MJ actif principal/);
   assert.equal(saved.length,1);
 }finally{foundry.utils.saveDataToFile=originalSave;ui.notifications.info=originalInfo;game.world=previousWorld;game.user=gm;}
});

test("JSON restore via backup window requires confirmation, keeps current newer data and deduplicates repeat imports",async()=>{
 setupRequests();
 const a=actor(),d=openRoll(a,"Battle","Duty");await click(d,fields({skill:"Battle",drive:"Duty"}));
 await syncHistory();const current=history.events[0];
 const {makeStatsBackup}=await import("../scripts/backup.mjs");
 const earlier={...current,id:"archived",time:current.time-7*86400000,drive:"Faith"};
 const fileText=JSON.stringify(makeStatsBackup({since:0,events:[earlier,{...current,drive:"Truth"}]},{worldId:"dune-world",worldTitle:"Campagne Dune"}));
 const oldRead=foundry.utils.readTextFromFile,oldInfo=ui.notifications.info,oldWorld=game.world;
 try{
   game.world={id:"dune-world",title:"Campagne Dune"};
   foundry.utils.readTextFromFile=async()=>fileText;ui.notifications.info=()=>{};
   const app=new StatsBackup();app.element={querySelector:()=>({files:[{size:fileText.length,name:"backup.json"}]})};
   const confirmation=await action(app,"daBackupImport");
   assert.equal(history.events.length,1);assert.match(dialogBody(confirmation).innerHTML,/1 nouveau/);
   await click(confirmation,{});
   assert.equal(history.events.length,2);assert.equal(history.events[0].id,"archived");
   assert.equal(history.events[1].drive,"Duty");assert.match(app.status,/1 jet\(s\) ajouté/);
   const repeat=await action(app,"daBackupImport");await click(repeat,{});assert.equal(history.events.length,2);
   const {parseStatsBackup}=await import("../scripts/backup.mjs");
   game.user=player;await assert.rejects(importStatsBackup(parseStatsBackup(fileText)),/MJ actif principal/);
 }finally{foundry.utils.readTextFromFile=oldRead;ui.notifications.info=oldInfo;game.world=oldWorld;game.user=gm;}
});

test("restore works into a missing or empty world archive, including old exports without outcome fields",async()=>{
 setupRequests();
 history={};messages=[];
 const {makeStatsBackup,parseStatsBackup}=await import("../scripts/backup.mjs");
 const legacy={id:"old",time:Date.now(),drive:"Duty",actorId:"pc",userId:"p",actorName:"Finn",userName:"Joueur",skill:"Battle",source:"atelier"};
 const backup=parseStatsBackup(JSON.stringify(makeStatsBackup({events:[legacy],since:0})));
 const result=await importStatsBackup(backup);
 assert.equal(result.added,1);
 assert.equal(history.events[0].id,"old");assert.equal(history.events[0].difficulty,null);
 assert.equal(history.events[0].outcome,"");
});

test("NPC classification, private notes and minor principle persist without modifying native data",async()=>{
 setupRequests();
 const a=actor();a.type="Non-Player Character";a.name="Secret Captain";a.img="private.png";
 a.system.Drives.Duty.value=7;a.system.Drives.Faith.value=5;
 a.system.details={biography:{value:"Legacy biography"}};
 a.flags.rpNotes={appearance:"Old appearance",notes:"Old secret"};
 embeddedItems(a);
 const original=structuredClone(a.system),oldRP=structuredClone(a.flags.rpNotes);
 const sheet=new NPCSheet({document:a}),root=document.createElement("div");
 FakeApp.prototype._onRender=function(){};
 sheet.element={querySelector:q=>q===".da-sheet"?root:null};
 sheet._onRender({},{});const change=(field,value)=>root.events.change({target:{dataset:{npcField:field},value}});
 let ctx=await sheet._prepareContext({});
 assert.equal(ctx.npcCategoryOptions.find(x=>x.selected).key,"");
 assert.equal(ctx.gameTab,true);assert.equal(ctx.rpTab,false);assert.equal(ctx.hasXP,false);assert.equal(ctx.hasDetermination,false);
 assert.match(ctx.npcNotes,/Legacy biography/);assert.match(ctx.npcNotes,/Old secret/);
 assert.equal(a.flags.npcNotes,undefined);assert.equal(a.flags.npcProfile,undefined);
 await action(sheet,"daTab",{daTab:"rp"});assert.equal(sheet.activeTab,"game");
 await change("category","minor");ctx=await sheet._prepareContext({});
 assert.equal(ctx.npcMinor,true);assert.equal(ctx.npcPrinciple,4);assert.deepEqual(ctx.drives,[]);
 assert.equal(ctx.gameItems.some(x=>x.key==="talent"),false);
 await change("principle","7");await change("principle","9");await change("principle","");
 await change("notes","New confidential notes");await change("category","bogus");
 ctx=await new NPCSheet({document:a})._prepareContext({});
 assert.equal(ctx.npcPrinciple,7);assert.equal(ctx.npcNotes,"New confidential notes");assert.equal(a.flags.npcProfile.category,"minor");
 assert.deepEqual(a.system,original);assert.deepEqual(a.flags.rpNotes,oldRP);
 const dialog=await action(sheet,"daRoll",{skill:"Battle"});
 assert.match(dialogBody(dialog).innerHTML,/Principe général/);
 assert.doesNotMatch(dialogBody(dialog).innerHTML,/<select name="drive"|name="det"/);
 await click(dialog,fields({drive:"not-a-real-drive",det:"on"}));
 assert.match(messages.at(-1).content,/Combat \+ Principe général/);assert.match(messages.at(-1).content,/Seuil 14/);
 assert.equal(messages.at(-1).getFlag(ID,"driveUse").actorType,"Non-Player Character");
 assert.equal(eventFromMessage(messages.at(-1)),null);assert.deepEqual(a.system,original);
 const stale=await action(sheet,"daRoll",{skill:"Battle"});
 await change("category","notable");
 ctx=await sheet._prepareContext({});
 assert.equal(ctx.npcMinor,false);assert.equal(ctx.drives.length,2);
 assert.equal(ctx.gameItems.some(x=>x.key==="talent"),true);
 const previous=messages.length;await click(stale,fields());assert.equal(messages.length,previous);
 await change("category","major");assert.equal((await sheet._prepareContext({})).npcCategoryOptions.find(x=>x.selected).key,"major");
 await change("category","minor");assert.equal((await sheet._prepareContext({})).npcPrinciple,7);
 assert.deepEqual(a.system,original);assert.equal(a.flags.npcNotes,"New confidential notes");
});

test("minor NPC can roll even when it has no native drives; support characters retain their two tabs",async()=>{
 setupRequests();
 const a=actor();a.type="Non-Player Character";a.system.Drives={};a.flags.npcProfile={category:"minor",principle:6};
 const npc=new NPCSheet({document:a});
 const d=await action(npc,"daRoll",{skill:"Battle"});await click(d,fields({}));
 assert.match(messages.at(-1).content,/Seuil 13/);
 a.type="Supporting Character";a.system.Drives={Duty:{value:6}};
 const support=new NPCSheet({document:a});
 let ctx=await support._prepareContext({});assert.equal(ctx.isNPC,false);assert.equal(ctx.hasXP,true);assert.equal(ctx.drives.length,1);assert.equal(ctx.npcNotes,undefined);
 await action(support,"daTab",{daTab:"rp"});assert.equal((await support._prepareContext({})).rpTab,true);
});

test("NPC Atelier view fails closed for non-GM even with native Owner or Observer permission",async()=>{
 setupRequests();
 const a=actor();a.type="Non-Player Character";a.name="Confidential NPC";a.img="secret.webp";
 a.flags.npcNotes="Hidden";a.flags.npcProfile={category:"minor",principle:7};
 a.system.details={biography:{value:"Secret"}};
 embeddedItems(a);a.items.push({id:"hidden",type:"talent",name:"Hidden talent",sheet:new FakeApp(),system:{}});
 const original=structuredClone(a.flags),sheet=new NPCSheet({document:a}),root=document.createElement("div");
 sheet.element={querySelector:q=>q===".da-sheet"?root:null};
 sheet._onRender({},{});
 game.user=player;
 try{
  for(const [owner,limited] of [[false,true],[false,false],[true,false]]){
   a.isOwner=owner;a.limited=limited;
   const ctx=await sheet._prepareContext({});
   assert.equal(ctx.npcRestricted,true);assert.equal(ctx.owner,false);assert.match(sheet.title,/Réservé au MJ/);
   for(const forbidden of ["name","img","skills","drives","resources","gameItems","rpItems","bio","rpNotes","npcNotes","npcCategoryOptions"])assert.ok(!Object.hasOwn(ctx,forbidden),forbidden);
   assert.equal(await action(sheet,"daItemOpen",{id:"hidden"}),undefined);
   assert.equal(await action(sheet,"daRoll",{skill:"Battle"}),undefined);
   await action(sheet,"daTab",{daTab:"rp"});assert.equal(sheet.activeTab,"game");
   await root.events.change({target:{dataset:{npcField:"notes"},value:"attack"}});
   await root.events.change({target:{dataset:{npcField:"category"},value:"major"}});
   await root.events.change({target:{dataset:{npcField:"principle"},value:"8"}});
   assert.deepEqual(a.flags,original);
  }
  assert.equal(messages.length,0);
 }finally{game.user=gm;}
});

test("bulk request response index reads each message once and preserves the first valid match",async()=>{
  setupRequests();
  const {requestResult,requestResultLookup}=await import("../scripts/request-state.mjs");
  let reads=0;
  const message=(id,requestId,userId,actorId,speakerId=actorId)=>({
    id,author:{id:userId},speaker:{actor:speakerId},
    getFlag(scope,key){reads++;return key==="driveUse"&&requestId?{requestId,actorId}:undefined;}
  });
  const unrelated=Array.from({length:2000},(_,i)=>message("noise"+i,null,"p","alpha"));
  const wrong=message("wrong","req","p","alpha","beta");
  const first=message("first","req","p","alpha");
  const duplicate=message("duplicate","req","p","alpha");
  const another=message("another","req","q","beta");
  const otherRequest=message("otherRequest","req2","p","alpha");
  messages=[...unrelated,wrong,first,duplicate,another,otherRequest];
  const lookup=requestResultLookup();
  for(let i=0;i<100;i++){
    assert.equal(lookup("req","p","alpha"),first);
    assert.equal(lookup("req","q","beta"),another);
    assert.equal(lookup("req2","p","alpha"),otherRequest);
    assert.equal(lookup("req2","q","alpha"),undefined);
  }
  assert.equal(reads,messages.length);
  assert.equal(requestResult("req","p","alpha"),first);
  messages=messages.filter(m=>m!==first);
  assert.equal(requestResultLookup()("req","p","alpha"),duplicate);
});

test("history replay skips previously archived messages and captures a new roll",async()=>{
  const {a}=setupRequests();
  game.user=player;
  await click(openRoll(a,"Battle","Duty"),fields({drive:"Duty"}));
  game.user=gm;
  await syncHistory();
  assert.equal(history.events.length,1);
  const archived=messages[0],getFlag=archived.getFlag;
  let reads=0;
  archived.getFlag=(...args)=>{reads++;return getFlag(...args);};
  game.user=player;
  await click(openRoll(a,"Battle","Faith"),fields({drive:"Faith"}));
  game.user=gm;
  await syncHistory();
  assert.equal(reads,0);
  assert.deepEqual(history.events.map(e=>e.drive),["Duty","Faith"]);
  await syncHistory();
  assert.equal(history.events.length,2);
});

test("GM request offers three visibility modes and routes results without changing public or private recipients",async()=>{
  for(const [visibility,expectedBlind,expectedRecipients] of [
    ["public",false,[]],["gm",false,["p","gm","gm2"]],["blind",true,["gm","gm2"]]
  ]){
    setupRequests();
    game.users.contents.push({id:"gm2",name:"Second MJ",isGM:true,active:true});
    const d=openRequestDialog();
    assert.match(dialogBody(d).innerHTML,/<option value="public">Public — tout le groupe<\/option>/);
    assert.match(dialogBody(d).innerHTML,/<option value="gm">Privé — joueur et MJ<\/option>/);
    assert.match(dialogBody(d).innerHTML,/<option value="blind">Caché — MJ uniquement<\/option>/);
    await click(d,{difficulty:"3",skill:"Battle",players:["p","q"],visibility});
    const req=messages[0];
    assert.equal(requestFromMessage(req).visibility,visibility);
    assert.deepEqual(req.whisper,["gm","gm2","p","q"]);
    game.user=player;
    const popup=await openRequestedRoll(req);
    if(expectedBlind)assert.match(dialogBody(popup).innerHTML,/Caché — MJ uniquement/);
    await click(popup,fields({drive:"Duty"}));
    assert.equal(messages.length,2);
    const result=messages[1];
    assert.equal(result.blind,expectedBlind);
    assert.deepEqual(result.whisper,expectedRecipients);
    assert.equal(result.getFlag(ID,"driveUse").outcome,"failure");
    assert.equal(result.getFlag(ID,"driveUse").requestId,req.id);
    game.user=gm;
    assert.equal(activeRequests()[0].players[0].status,"Échec");
    await d.close();
  }
});

test("hidden request redacts custom chat output for every player but preserves complete GM results even without physical dice",async()=>{
  setupRequests();
  const d=openRequestDialog();
  await click(d,{difficulty:"3",skill:"Battle",players:["p"],visibility:"blind"});
  const req=messages[0];
  game.user=player;
  const popup=await openRequestedRoll(req);
  // One determination die is fixed to 1, so Foundry has no Roll instance to
  // use for its normal blind-roll rendering. Our result must still be hidden.
  await click(popup,fields({dice:"1",det:"on"}));
  const result=messages[1];
  assert.deepEqual(result.rolls,[]);
  assert.equal(result.blind,true);
  assert.deepEqual(result.whisper,["gm"]);
  assert.match(result.content,/ÉCHEC/);
  const hook=calls.on.find(([name])=>name==="renderChatMessageHTML")[1];
  for(const user of [player,second,third,gm]){
    game.user=user;
    const body={textContent:result.content};
    hook(result,{querySelector:q=>q===".message-content"?body:null});
    if(user.isGM)assert.match(body.textContent,/ÉCHEC/);
    else {
      assert.equal(body.textContent,"Jet caché transmis au MJ.");
      assert.deepEqual(activeRequests(),[]);
    }
  }
  game.user=player;
  const body={textContent:result.content};
  hook(result,body); // fail-safe for a renderer with another DOM structure
  assert.equal(body.textContent,"Jet caché transmis au MJ.");
  game.user=gm;
  await syncHistory();assert.equal(history.events.length,1);
  assert.equal(history.events[0].outcome,"Échec");
  assert.equal(activeRequests()[0].players[0].status,"Échec");
  await d.close();
});

test("hidden request receipt contains no verdict and blocks repeat submission after reconnect without result document",async()=>{
  const {a}=setupRequests();
  const d=openRequestDialog();
  await click(d,{difficulty:"2",skill:"Battle",players:["p"],visibility:"blind"});
  const req=messages[0],receipts={};
  player.getFlag=(scope,key)=>key==="hiddenRequestReceipts"?receipts:undefined;
  player.update=async changes=>{
    assert.deepEqual(Object.keys(changes),["flags."+ID+".hiddenRequestReceipts."+req.id]);
    receipts[req.id]=changes["flags."+ID+".hiddenRequestReceipts."+req.id];
  };
  try{
    game.user=player;
    const popup=await openRequestedRoll(req);
    await click(popup,fields());
    assert.deepEqual(receipts,{[req.id]:a.id});
    const {completedRequests,requestKey}=await import("../scripts/request-state.mjs");
    completedRequests.delete(requestKey(req.id,player.id));
    messages=[req]; // simulate client reconnected with no hidden result document
    assert.equal(await openRequestedRoll(req),undefined);
    const card=document.createElement("div");
    calls.on.find(([name])=>name==="renderChatMessageHTML")[1](req,{querySelector:q=>q===".da-request-card"?card:null});
    assert.equal(card.children[0].textContent,"Jet déjà effectué");
    assert.equal(card.children[0].disabled,true);
  }finally{
    delete player.getFlag;delete player.update;
    game.user=gm;await d.close();
  }
});

test("GM NPC quick scores preview during input and save the native score on change, without editing mode",async()=>{
  setupRequests();game.user=gm;
  const {renderTemplate}=await import("./render-template.mjs");
  const template=readFileSync(new URL("../templates/character.hbs",import.meta.url),"utf8");
  for(const [Sheet,type] of [[NPCSheet,"Non-Player Character"]]){
    const a=actor();a.type=type;
    const sheet=new Sheet({document:a}),root=document.createElement("div");
    FakeApp.prototype._onRender=function(){};
    sheet.element={querySelector:q=>q===".da-sheet"?root:null};
    sheet._onRender({},{});
    const ctx=await sheet._prepareContext({});
    assert.equal(ctx.quickScore,true);
    const markup=renderTemplate(template,ctx);
    assert.match(markup,/type="range" min="4" max="8" step="1" value="7" data-da-quick-score data-path="system.Skills.Battle.max"/);
    assert.match(markup,/type="range"[^>]+data-path="system.Drives.Duty.value"/);
    assert.match(markup,/data-action="daRoll"/);
    const output={textContent:"7"},attrs={};
    const slider={
      type:"range",value:"8",dataset:{daQuickScore:"",path:"system.Skills.Battle.max"},
      closest:q=>q===".da-quick-score-head"?{querySelector:()=>output}:null,
      setAttribute:(key,value)=>attrs[key]=value
    };
    let writes=0;const update=a.update.bind(a);a.update=async values=>{writes++;await update(values);};
    root.events.input({target:slider});
    assert.equal(output.textContent,"8");assert.equal(attrs["aria-valuetext"],"8");
    assert.equal(a.system.Skills.Battle.max,7);assert.equal(writes,0);
    await root.events.change({target:slider});
    assert.equal(a.system.Skills.Battle.max,8);assert.equal(a.system.Skills.Battle.value,4);
    assert.equal(writes,1);
    await root.events.change({target:{type:"range",value:"5",dataset:{daQuickScore:"",path:"system.Drives.Duty.value"}}});
    assert.equal(a.system.Drives.Duty.value,5);assert.equal(writes,2);
    const reopened=new Sheet({document:a});
    const reopenedCtx=await reopened._prepareContext({});
    assert.equal(reopenedCtx.skills[0].max,8);assert.equal(reopenedCtx.drives[0].value,5);
    // The full edit mode retains its number inputs; no second quick control.
    sheet.editing=true;
    const editCtx=await sheet._prepareContext({});
    assert.equal(editCtx.quickScore,false);
    assert.match(renderTemplate(template,editCtx),/type="number" class="da-score-edit"/);
    assert.doesNotMatch(renderTemplate(template,editCtx),/data-da-quick-score/);
  }
});

test("quick sliders are GM-only, reject forged fields/ranges and preserve custom native values",async()=>{
  setupRequests();const a=actor();a.type="Non-Player Character";const sheet=new NPCSheet({document:a});
  const quick=(path,value)=>sheet.changeField({type:"range",value:String(value),dataset:{daQuickScore:"",path}});
  game.user=player;
  assert.notEqual((await sheet._prepareContext({})).quickScore,true);
  await quick("system.Skills.Battle.max",8);assert.equal(a.system.Skills.Battle.max,7);
  game.user=gm;
  const original=structuredClone(a.system);
  for(const [path,value] of [
    ["name",8],["system.Skills.MadeUp.max",8],["system.Skills.Battle.focuses",4],
    ["system.Drives.Duty.statement",4],["system.Drives.Duty.value",2],
    ["system.Skills.Battle.max",99],["system.Skills.Battle.max",6.5]
  ])await quick(path,value);
  assert.deepEqual(a.system,original);
  // A pre-existing custom score is shown intact, never silently clamped.
  a.system.Skills.Battle.max=10;
  a.system.Drives.Duty.value=3;
  const context=await sheet._prepareContext({});
  assert.equal(context.skills[0].rangeMax,10);assert.equal(context.skills[0].max,10);
  assert.equal(context.drives[0].rangeMin,3);assert.equal(context.drives[0].value,3);
  assert.equal(a.system.Skills.Battle.max,10);
  a.system.Skills.Battle.value=9;
  await quick("system.Skills.Battle.max",7);
  assert.equal(a.system.Skills.Battle.max,7);assert.equal(a.system.Skills.Battle.value,7);
  // Minor NPCs use their existing dedicated principle flag, not native drives.
  a.type="Non-Player Character";a.flags.npcProfile={category:"minor",principle:4};
  const npc=new NPCSheet({document:a});
  await npc.changeField({type:"range",value:"7",dataset:{daQuickScore:"",npcField:"principle"}});
  assert.equal(a.flags.npcProfile.principle,7);assert.equal(a.system.Drives.Duty.value,3);
  await npc.changeField({type:"range",value:"8",dataset:{daQuickScore:"",path:"system.Drives.Duty.value"}});
  assert.equal(a.system.Drives.Duty.value,3);
  game.user=player;
  assert.equal((await npc._prepareContext({})).npcRestricted,true);
  await npc.changeField({type:"range",value:"4",dataset:{daQuickScore:"",npcField:"principle"}});
  assert.equal(a.flags.npcProfile.principle,7);
  game.user=gm;
});

test("GM cannot use NPC quick score controls on PCs or legacy supporting actors",async()=>{
  setupRequests();game.user=gm;
  const {renderTemplate}=await import("./render-template.mjs");
  const template=readFileSync(new URL("../templates/character.hbs",import.meta.url),"utf8");
  for(const [Sheet,type] of [[AtelierSheet,"Player Character"],[NPCSheet,"Supporting Character"]]){
    const a=actor();a.type=type;
    const sheet=new Sheet({document:a});
    const ctx=await sheet._prepareContext({});
    assert.equal(ctx.quickScore,false);
    assert.doesNotMatch(renderTemplate(template,ctx),/data-da-quick-score/);
    const original=structuredClone(a.system);
    await sheet.changeField({type:"range",value:"8",dataset:{daQuickScore:"",path:"system.Skills.Battle.max"}});
    await sheet.changeField({type:"range",value:"5",dataset:{daQuickScore:"",path:"system.Drives.Duty.value"}});
    assert.deepEqual(a.system,original);
    sheet.editing=true;
    assert.doesNotMatch(renderTemplate(template,await sheet._prepareContext({})),/data-da-quick-score/);
    await sheet.changeField({type:"number",value:"8",dataset:{path:"system.Skills.Battle.max"}});
    assert.equal(a.system.Skills.Battle.max,8);
  }
});

test("recent tests section starts collapsed, retains toggle state during refresh, and preserves history",async()=>{
  setupRequests();game.user=gm;
  const {renderTemplate}=await import("./render-template.mjs");
  const template=readFileSync(new URL("../templates/dashboard.hbs",import.meta.url),"utf8");
  history={since:0,events:[{id:"sample",time:Date.now(),actorId:"alpha",actorName:"Finn",userId:"p",userName:"Alice",drive:"Duty",skill:"Battle",source:"atelier"}]};
  const dashboard=new Dashboard();
  let ctx=await dashboard._prepareContext({});
  assert.equal(ctx.recentExpanded,false);assert.equal(ctx.recent.length,1);
  assert.doesNotMatch(renderTemplate(template,ctx),/<details class="da-panel da-recent-tests"\s+open/);
  assert.match(renderTemplate(template,ctx),/<details class="da-panel da-recent-tests"/);
  let onToggle;
  const details={open:false,addEventListener:(event,fn)=>{if(event==="toggle")onToggle=fn;}};
  FakeApp.prototype._onRender=function(){};
  dashboard.element={querySelector:q=>q===".da-recent-tests"?details:null,querySelectorAll:()=>[]};
  dashboard._onRender(ctx,{});
  details.open=true;onToggle();
  ctx=await dashboard._prepareContext({});
  assert.equal(ctx.recentExpanded,true);assert.match(renderTemplate(template,ctx),/<details class="da-panel da-recent-tests"\s+open/);
  assert.equal(ctx.recent.length,1);assert.equal(ctx.total,1);
  details.open=false;onToggle();
  assert.equal((await dashboard._prepareContext({})).recentExpanded,false);
});

// Native world settings and authenticated document updates, simulated
// separately from the original history-only Foundry mock.
const Pools=await import("../scripts/pools.mjs");
function enablePools(initial={momentum:5,threat:4}){
  const settings=game.settings,create=ChatMessage.create,balances={...initial},writes=[];
  let ledger={};
  const users=game.users.contents;
  const previous=users.map(u=>({u,getFlag:u.getFlag,update:u.update}));
  for(const u of users){
    const ops={};
    u.getFlag=(scope,key)=>scope===ID&&key==="poolOperations"?ops:undefined;
    u.update=async changes=>{
      for(const [path,value] of Object.entries(changes)){
        if(!path.startsWith("flags."+ID+".poolOperations."))continue;
        ops[path.split(".").at(-1)]=structuredClone(value);
        if(value.status==="requested"&&!game.user.isGM){
          const caller=game.user;
          game.user=gm;
          try{await Pools.processPoolOperations(u,caller.id);}finally{game.user=caller;}
        }
      }
    };
  }
  game.settings={...settings,settings:new Map([["dune.momentum",{}],["dune.threat",{}]]),
    get:(s,k)=>s==="dune"?balances[k]:s===ID&&k==="poolLedger"?ledger:settings.get(s,k),
    set:async(s,k,v)=>{
      if(s==="dune"){balances[k]=v;writes.push([k,v]);}
      else if(s===ID&&k==="poolLedger")ledger=structuredClone(v);
      else return settings.set(s,k,v);
    }};
  ChatMessage.create=async data=>{const author=game.user,m=await create(data);m.author=author;return m;};
  return {balances,writes,ledger:()=>ledger,restore(){
    game.settings=settings;ChatMessage.create=create;game.user=gm;
    for(const {u,getFlag,update} of previous){if(getFlag)u.getFlag=getFlag;else delete u.getFlag;if(update)u.update=update;else delete u.update;}
  }};
}
test("native pool plans use cumulative costs, reserve splits, cap, NPC threat and explicit exceptions",()=>{
  assert.deepEqual([1,2,3,4,5].map(n=>Pools.diceCost(n)),[0,0,1,3,6]);
  assert.equal(Pools.diceCost(5,1,1),2);
  assert.throws(()=>Pools.diceCost(2,1),/gratuits/);
  const balances={momentum:5,threat:4};
  assert.deepEqual(Pools.purchasePlan({count:4,personal:1,shared:1},"Player Character",balances,1),
    {total:3,personal:1,shared:1,threat:1,delta:{momentum:-1,threat:1}});
  assert.throws(()=>Pools.purchasePlan({count:4,personal:2,shared:1},"Player Character",balances,1),/insuffisante/);
  assert.throws(()=>Pools.purchasePlan({count:5},"Non-Player Character",balances),/Menace insuffisante/);
  assert.deepEqual(Pools.settlementPlan(4,1,"Player Character",balances),{spent:1,banked:1,lost:2,delta:{momentum:1,threat:0}});
  assert.deepEqual(Pools.settlementPlan(4,1,"Non-Player Character",balances),{spent:1,banked:3,lost:0,delta:{momentum:0,threat:3}});
  assert.deepEqual(Pools.complicationPlan("Player Character",balances),{momentum:0,threat:2});
  assert.deepEqual(Pools.complicationPlan("Non-Player Character",balances),{momentum:0,threat:-2});
});
test("PJ purchases with personal + common + threat, then banks only unspent surplus in the original message",async()=>{
  const {a}=setupRequests(),env=enablePools();
  a.flags.reserves=[{id:"personal",name:"Impulsion personnelle",value:1,max:4}];
  try{
    game.user=player;
    const d=openRoll(a,"Battle","Faith");
    assert.match(dialogBody(d).innerHTML,/Achat de dés/);
    await click(d,fields({dice:"4",difficulty:"0",reserve:"personal",cost:"1",sharedCost:"1"}));
    assert.deepEqual(env.balances,{momentum:4,threat:5});
    assert.equal(a.flags.reserves[0].value,0);
    assert.equal(messages.length,1);
    const m=messages[0];
    assert.equal(m.getFlag(ID,"poolRoll").bank,true);
    assert.match(m.content,/da-pool-settlement/);
    const root={innerHTML:"",querySelector:()=>null},html={querySelector:q=>q===".da-pool-settlement"?root:null};
    Pools.renderPoolCard(m,html);assert.match(root.innerHTML,/data-da-settle/);
    game.user=third;Pools.renderPoolCard(m,html);assert.doesNotMatch(root.innerHTML,/data-da-settle/);
    await assert.rejects(Pools.submitPoolOperation({kind:"settle",messageId:m.id,spent:0}),/réservée/);
    game.user=player;
    await Pools.submitPoolOperation({kind:"settle",messageId:m.id,spent:1});
    assert.deepEqual(env.balances,{momentum:5,threat:5});
    assert.deepEqual(m.getFlag(ID,"poolSettlement"),{status:"done",spent:1,banked:1,lost:0});
    assert.equal(messages.length,1);
    Pools.renderPoolCard(m,html);assert.match(root.innerHTML,/Surplus traité/);assert.doesNotMatch(root.innerHTML,/data-da-settle/);
    await assert.rejects(Pools.submitPoolOperation({kind:"settle",messageId:m.id,spent:0}),/déjà/);
    assert.equal(env.balances.momentum,5);
  }finally{env.restore();}
});
test("two simultaneous purchases serialize, and invalid refunds or actor permissions cannot change pools",async()=>{
  const {a,b}=setupRequests(),env=enablePools({momentum:1,threat:4});
  try{
    const req=(actor)=>({kind:"purchase",actorId:actor.id,count:3,shared:1});
    await player.update({["flags."+ID+".poolOperations.reqA"]:{status:"requested",expires:Date.now()+25000,request:req(a)}});
    await second.update({["flags."+ID+".poolOperations.reqB"]:{status:"requested",expires:Date.now()+25000,request:req(b)}});
    await Promise.all([Pools.processPoolOperations(player),Pools.processPoolOperations(second)]);
    assert.equal(player.getFlag(ID,"poolOperations").reqA.status,"done");
    assert.equal(second.getFlag(ID,"poolOperations").reqB.status,"rejected");
    assert.equal(env.balances.momentum,0);
    game.user=second;
    await assert.rejects(Pools.submitPoolOperation({...req(a),shared:0}),/non autorisée/);
    await assert.rejects(Pools.submitPoolOperation({kind:"refund",purchaseId:"reqA"}),/absent/);
    assert.deepEqual(env.balances,{momentum:0,threat:4});
  }finally{env.restore();}
});
test("NPC spends threat and banks to threat; GM alone converts each complication at most once",async()=>{
  const {a}=setupRequests(),env=enablePools();
  a.type="Non-Player Character";
  try{
    const d=openRoll(a,"Battle","Faith");
    await click(d,fields({dice:"4",difficulty:"0"}));
    assert.deepEqual(env.balances,{momentum:5,threat:1});
    const m=messages[0];m.getFlag(ID,"driveUse").complications=1;
    await Pools.submitPoolOperation({kind:"settle",messageId:m.id,spent:0});
    assert.equal(env.balances.threat,3);
    await Pools.submitPoolOperation({kind:"complication",messageId:m.id});
    assert.equal(env.balances.threat,1);
    await assert.rejects(Pools.submitPoolOperation({kind:"complication",messageId:m.id}),/Aucune complication/);
    a.type="Player Character";game.user=player;
    await click(openRoll(a,"Battle","Faith"),fields());
    const m2=messages[1];m2.getFlag(ID,"driveUse").complications=1;
    await assert.rejects(Pools.submitPoolOperation({kind:"complication",messageId:m2.id}),/réservée/);
    game.user=gm;await Pools.submitPoolOperation({kind:"complication",messageId:m2.id});
    assert.equal(env.balances.threat,3);
    assert.equal(messages.length,2);
  }finally{env.restore();}
});
test("blind surplus remains GM-only including persistent settlement, and common pool caps at six",async()=>{
  const {a}=setupRequests(),env=enablePools();
  try{
    game.user=player;
    const m=await ChatMessage.create({blind:true,whisper:["gm"],speaker:{actor:a.id},flags:{[ID]:{
      poolRoll:Pools.poolRollData(),driveUse:{source:"atelier",actorId:a.id,actorType:a.type,successes:4,difficulty:1,complications:0}
    }}});
    const root={innerHTML:"",querySelector:()=>null},html={querySelector:()=>root};
    Pools.renderPoolCard(m,html);assert.equal(root.innerHTML,"");
    await assert.rejects(Pools.submitPoolOperation({kind:"settle",messageId:m.id,spent:0}),/inaccessible/);
    game.user=gm;
    Pools.renderPoolCard(m,html);assert.match(root.innerHTML,/Hors plafond : 2/);
    await Pools.submitPoolOperation({kind:"settle",messageId:m.id,spent:0});
    assert.equal(env.balances.momentum,6);
    assert.equal(m.getFlag(ID,"poolSettlement").lost,2);
    assert.equal(env.ledger()["settle-"+m.id],undefined);
    assert.equal(Object.keys(gm.getFlag(ID,"poolOperations")).length,0);
    assert.equal(messages.length,1);
  }finally{env.restore();}
});
test("failed chat publication refunds the native purchase and special tests do not bank ordinary surplus",async()=>{
  const {a}=setupRequests(),env=enablePools(),create=ChatMessage.create;
  try{
    game.user=player;
    ChatMessage.create=async()=>{throw Error("chat unavailable");};
    await assert.rejects(click(openRoll(a,"Battle","Faith"),fields({dice:"4",sharedCost:"2"})),/chat unavailable/);
    assert.deepEqual(env.balances,{momentum:5,threat:4});
    assert.equal(Object.values(env.ledger()).find(r=>r.kind==="purchase")?.status,"refunded");
    ChatMessage.create=create;
    for(const opts of [{dice:"1"},{manualSurplus:"on"},{dice:"4",manualFunding:"on",manualSurplus:"on"}]){
      await click(openRoll(a,"Battle","Faith"),fields({difficulty:"0",...opts}));
      assert.equal(messages.at(-1).getFlag(ID,"poolRoll").bank,false);
      await assert.rejects(Pools.submitPoolOperation({kind:"settle",messageId:messages.at(-1).id,spent:0}),/pas à mettre/);
    }
    assert.deepEqual(env.balances,{momentum:5,threat:4});
  }finally{env.restore();}
});
test("funding preview follows dice sliders, talent adjustments and explicit shared funding",()=>{
  const {a}=setupRequests(),env=enablePools({momentum:2,threat:4});
  try{
    const names=["dice","freeDice","discount","cost","reserve","sharedCost","manualFunding"];
    const inputs=Object.fromEntries(names.map(n=>[n,{value:"0",checked:false}]));
    inputs.dice.value="2";inputs.reserve.value="personal";
    const total={},panel={dataset:{},querySelector:()=>total},listeners={};
    const root={querySelector:q=>q==="[data-da-funding]"?panel:inputs[q.match(/name="(.*)"/)?.[1]],addEventListener:(e,fn)=>listeners[e]=fn};
    Pools.bindFunding(root,a,[{id:"personal",value:1}],env.balances);
    const change=(name,value)=>{inputs[name].value=value;listeners.input({target:inputs[name]});};
    change("dice","4");assert.match(total.textContent,/Coût : 3.*Menace générée : \+1/);
    change("cost","1");assert.match(total.textContent,/Menace générée : \+0/);
    change("sharedCost","1");assert.match(total.textContent,/Menace générée : \+1/);
    change("freeDice","1");assert.match(total.textContent,/Coût : 1/);
    inputs.manualFunding.checked=true;listeners.change({target:inputs.manualFunding});
    assert.match(total.textContent,/Compteurs manuels/);assert.equal(inputs.sharedCost.disabled,true);
  }finally{env.restore();}
});
test("talent preparation keeps its surplus personal, and GM-requested rolls use the same native funding workflow",async()=>{
  const {a}=setupRequests(),env=enablePools();
  a.items=[{id:"battle",type:"talent",name:"Maître de bataille",system:{}}];
  try{
    game.user=player;
    const sheet=new AtelierSheet({document:a}),id=(await sheet._prepareContext({})).reserves[0].id;
    const prep=await action(sheet,"daReserveGrant",{id});
    await click(prep,fields());
    assert.equal(a.flags.reserves[0].value,1);
    assert.equal(messages[0].getFlag(ID,"poolRoll").bank,false);
    assert.deepEqual(env.balances,{momentum:5,threat:4});
    game.user=gm;
    await click(await openRequestDialog(),{difficulty:"1",skill:"Battle",players:["p"]});
    game.user=player;
    await click(await openRequestedRoll(messages[1]),fields({dice:"3",sharedCost:"1"}));
    assert.deepEqual(env.balances,{momentum:4,threat:4});
    assert.equal(messages[2].getFlag(ID,"driveUse").source,"demande");
    await Pools.submitPoolOperation({kind:"settle",messageId:messages[2].id,spent:0});
    assert.equal(env.balances.momentum,5);
    assert.equal(a.flags.reserves[0].value,1);
    assert.equal(messages.length,3);
  }finally{env.restore();}
});

const Conditions=await import("../scripts/conditions.mjs");
const {reviseConditions}=await import("../scripts/condition-chat.mjs");
function conditionActor(a){
  a.effects=[{id:"other",getFlag:()=>null}];
  a.createEmbeddedDocuments=async(type,[data])=>{
    assert.equal(type,"ActiveEffect");assert.deepEqual(data.changes,[]);
    a.effects.push({...data,id:data.name,getFlag:(s,k)=>data.flags[s][k]});
  };
  a.deleteEmbeddedDocuments=async(type,ids)=>{a.effects=a.effects.filter(e=>!ids.includes(e.id));};
  return a;
}
function correctionMock(m){
  const original=document.createElement;
  document.createElement=tag=>{
    if(tag!=="template")return original(tag);
    const t={content:{querySelector:()=>({set outerHTML(value){t.innerHTML=t.innerHTML.replace(/<div class="da-chat-outcome [^>]+>.*?<\/div>/s,value);}})}};
    return t;
  };
  m.update=async changes=>{
    for(const [key,value] of Object.entries(changes)){
      if(key==="content")m.content=value;
      else m.flags[ID][key.split(".").at(-1)]=value;
    }
  };
  return ()=>{document.createElement=original;};
}
test("GM effects are separate from existing effects, PC-only and snapshotted without an empty block",async()=>{
  const {a}=setupRequests();conditionActor(a);
  await click(openRoll(a),fields());
  assert.equal(messages[0].getFlag(ID,"rollConditions"),undefined);
  await Conditions.changeCondition(a,"hurt");await Conditions.changeCondition(a,"daze");
  game.user=player;
  await assert.rejects(Conditions.changeCondition(a,"seen"),/réservée/);
  await click(openRoll(a),fields());
  game.user=gm;await Conditions.changeCondition(a,"hurt");
  assert.deepEqual(Conditions.readConditions(messages[1]).items.map(i=>i.id),["hurt","daze"]);
  assert.deepEqual(Conditions.snapshotConditions(a).map(i=>i.id),["daze"]);
  assert.equal(a.effects[0].id,"other");
  a.type="Non-Player Character";await assert.rejects(Conditions.changeCondition(a,"hurt"),/réservée/);
});
test("request corrections update one message, one archive row, tracker and original D2 without rerolling",async()=>{
  const {a}=setupRequests();conditionActor(a);await Conditions.changeCondition(a,"hurt");await Conditions.changeCondition(a,"daze");
  await click(await openRequestDialog(),{difficulty:"2",skill:"Battle",players:["p"]});
  game.user=player;await click(await openRequestedRoll(messages[0]),fields());
  const m=messages[1],restore=correctionMock(m),rolls=m.rolls;
  try{
    await assert.rejects(reviseConditions(m.id,0,["hurt"]),/MJ principal/);
    game.user=gm;await syncHistory(m);await reviseConditions(m.id,0,["hurt"]);
    assert.equal(history.events[0].difficulty,3);assert.equal(history.events[0].outcome,"Échec");
    assert.match(activeRequests()[0].players[0].resultLabel,/D3 — Échec/);
    assert.match(m.content,/ÉCHEC/);
    await assert.rejects(reviseConditions(m.id,0,[]),/actuel/);
    await reviseConditions(m.id,1,["hurt","daze"]);assert.equal(history.events[0].difficulty,4);
    await reviseConditions(m.id,2,[]);assert.match(m.content,/RÉUSSITE/);
    assert.equal(history.events[0].difficulty,2);assert.equal(history.events.length,1);
    assert.equal(messages.length,2);assert.equal(m.rolls,rolls);
  }finally{restore();game.user=gm;}
});
test("surplus uses the new difficulty, refuses stale settlement and locks after credit",async()=>{
  const {a}=setupRequests(),env=enablePools();conditionActor(a);await Conditions.changeCondition(a,"hurt");
  await click(openRoll(a),fields({difficulty:"0"}));
  const m=messages[0],restore=correctionMock(m);
  try{
    await reviseConditions(m.id,0,["hurt"]);
    await assert.rejects(Pools.submitPoolOperation({kind:"settle",spent:0,revision:0,messageId:m.id}),/modifié/);
    await Pools.submitPoolOperation({kind:"settle",spent:0,revision:1,messageId:m.id});
    assert.deepEqual(m.getFlag(ID,"poolSettlement"),{spent:0,banked:1,lost:0,status:"done"});
    assert.equal(env.balances.momentum,6);
    await assert.rejects(reviseConditions(m.id,1,[]),/déjà/);
    assert.equal(m.getFlag(ID,"driveUse").difficulty,1);
  }finally{restore();env.restore();}
});
test("blind and preparation rolls preserve privacy and personal credit",async()=>{
  const {a}=setupRequests();conditionActor(a);await Conditions.changeCondition(a,"hurt");
  a.items=[{id:"battle",type:"talent",name:"Maître de bataille",system:{}}];
  const sheet=new AtelierSheet({document:a}),id=(await sheet._prepareContext({})).reserves[0].id;
  await click(await action(sheet,"daReserveGrant",{id}),fields());
  assert.equal(a.flags.reserves[0].value,1);
  await assert.rejects(reviseConditions(messages[0].id,0,["hurt"]),/déjà/);
  await click(await openRequestDialog(),{difficulty:"2",visibility:"blind",skill:"Battle",players:["p"]});
  game.user=player;await click(await openRequestedRoll(messages[1]),fields());
  const m=messages[2],restore=correctionMock(m);
  try{
    assert.ok(m.blind);game.user=gm;const recipients=m.whisper;
    await reviseConditions(m.id,0,["hurt"]);assert.equal(m.whisper,recipients);assert.ok(m.blind);
    game.user=player;
    const body={textContent:m.content};
    calls.on.find(([name])=>name==="renderChatMessageHTML")[1](m,{querySelector:()=>body});
    assert.equal(body.textContent,"Jet caché transmis au MJ.");
  }finally{restore();game.user=gm;}
});
test("a missed GM edit is recovered on reconnect and survives clearing the chat",async()=>{
  const {a}=setupRequests();conditionActor(a);await Conditions.changeCondition(a,"hurt");
  await click(openRoll(a),fields({difficulty:"2"}));await syncHistory();
  const m=messages[0];Object.assign(m.getFlag(ID,"driveUse"),{difficulty:3,outcome:"failure"});
  Object.assign(m.getFlag(ID,"rollConditions"),{selected:["hurt"],revision:1});
  await syncHistory(null,true);messages=[];await syncHistory();
  assert.equal(history.events.length,1);assert.equal(history.events[0].difficulty,3);
  assert.equal(history.events[0].outcome,"Échec");
});
test("native Dune card accepts a GM-specified baseline only once and keeps native dice",async()=>{
  const {a}=setupRequests();conditionActor(a);await Conditions.changeCondition(a,"daze");
  const {createRollMessage,rollMeta}=await import("../scripts/chat.mjs");
  const m=await createRollMessage(a,[{dice:[]}],"<div>Native</div>","Combat",rollMeta(a,"Battle","Duty","natif"));
  const restore=correctionMock(m),rolls=m.rolls;
  try{
    await assert.rejects(reviseConditions(m.id,0,[]),/Vérifie/);
    await reviseConditions(m.id,0,[],{base:2,successes:2});
    await reviseConditions(m.id,1,["daze"],{base:1,successes:9});
    assert.equal(m.getFlag(ID,"driveUse").difficulty,3);
    assert.equal(m.getFlag(ID,"driveUse").successes,2);
    assert.equal(m.rolls,rolls);assert.equal(messages.length,1);
  }finally{restore();}
});
