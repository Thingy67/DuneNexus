// Display-only ActiveEffects. Native effects, actor scores and the default
// right-click interaction belong to Foundry and are never replaced.
import {ID,PC,esc} from "./model.mjs";
const presets=[
  ["hurt","Blessé","Efforts physiques","blood"],
  ["daze","Étourdi","Concentration et réflexes","daze"],
  ["dry","Déshydraté","Endurance physique","water"],
  ["fear","Intimidé","Face à son adversaire","terror"],
  ["seen","Repéré","Discrétion et infiltration","eye"],
  ["tired","Épuisé","Efforts prolongés","sleep"]
].map(([id,name,hint,icon])=>({id,name,hint,icon,mod:1}));
function clean(item){
  if(!item||typeof item.name!=="string"||!item.name.trim()||typeof item.id!=="string"||!/^[a-zA-Z0-9_-]{1,60}$/.test(item.id)||!Number.isInteger(item.mod)||item.mod<1||item.mod>10)return null;
  return {id:item.id,name:item.name.trim().slice(0,60),hint:String(item.hint??"").slice(0,120),mod:item.mod};
}
function active(actor){
  const entries=new Map();
  if(actor?.type===PC)for(const effect of actor.effects??[]){
    const data=clean(effect.getFlag?.(ID,"condition"));
    if(data&&!effect.disabled&&!effect.isSuppressed)entries.set(data.id,{data,effect});
  }
  return entries;
}
export function snapshotConditions(actor){
  return Array.from(active(actor).values(),e=>e.data);
}
export function rollConditions(actor,meta,preparation=false){
  const items=snapshotConditions(actor);
  return items.length?{items,selected:[],base:meta.difficulty??null,revision:0,preparation}:null;
}
export function readConditions(message){
  const d=message?.getFlag?.(ID,"driveUse"),raw=message?.getFlag?.(ID,"rollConditions");
  if(!raw||d?.actorType!==PC||!d.actorId||message.speaker?.actor!==d.actorId||!Array.isArray(raw.items)||!Array.isArray(raw.selected))return null;
  const items=raw.items.map(clean).filter(Boolean);
  return items.length?{...raw,items,selected:items.filter(i=>raw.selected.includes(i.id)).map(i=>i.id)}:null;
}
function catalog(){
  const extra=game.settings.get(ID,"conditionCatalog");
  return [...presets,...(Array.isArray(extra)?extra.map(clean).filter(Boolean):[])];
}
export async function changeCondition(actor,id){
  if(!game.user.isGM||actor?.type!==PC)throw Error("Action réservée au MJ sur un PJ.");
  const found=active(actor).get(id);
  if(found)return actor.deleteEmbeddedDocuments("ActiveEffect",[found.effect.id]);
  const item=catalog().find(c=>c.id===id);
  if(!item)throw Error("État inconnu.");
  return actor.createEmbeddedDocuments("ActiveEffect",[{name:item.name,img:"modules/"+ID+"/assets/conditions/"+(item.icon??"aura")+".svg",
    disabled:false,changes:[],flags:{[ID]:{condition:clean(item)}}}]);
}
let current=null;
function closePanel(){
  if(!current)return;
  current.anchor.setAttribute("aria-expanded","false");
  current.controller.abort();current.panel.remove();current=null;
}
function positionPanel({anchor,panel}){
  const a=anchor.getBoundingClientRect(),width=panel.offsetWidth;
  const left=a.right+width+9<=innerWidth?a.right+8:a.left-width-8;
  panel.style.left=Math.max(6,Math.min(innerWidth-width-6,left))+"px";
  panel.style.top=Math.max(6,Math.min(innerHeight-panel.offsetHeight-6,a.top-40))+"px";
}
function refreshButton(anchor,actor){
  const n=active(actor).size,badge=anchor.querySelector("span");
  badge.hidden=!n;badge.textContent=n?String(n):"";
  anchor.setAttribute("aria-label","DuneNexus — Gérer les états"+(n?" ("+n+")":""));
}
function paint(ctx){
  const {actor,panel,anchor}=ctx;
  refreshButton(anchor,actor);
  const on=active(actor);
  const list=catalog();
  for(const [id,{data}] of on)if(!list.some(s=>s.id===id))list.push(data);
  panel.querySelector(".dn-list").innerHTML=list.map(s=>`<button type="button" data-dn-id="${s.id}" aria-pressed="${on.has(s.id)}"><span>${esc(s.name)}<small>${esc(s.hint)}</small></span><b>+\u2009${s.mod} D</b><i class="fa-solid fa-${on.has(s.id)?"check":"plus"}"></i></button>`).join("");
  positionPanel(ctx);
}
function openPanel(anchor,actor,hud){
  if(!game.user.isGM)return;
  if(current?.anchor===anchor)return closePanel();
  closePanel();
  const panel=document.createElement("section"),controller=new AbortController();
  const ctx=current={panel,anchor,actor,hud,controller};
  panel.className="dn-effect-panel";panel.setAttribute("role","dialog");panel.setAttribute("aria-label","États de "+actor.name);
  panel.innerHTML=`<header><strong>${esc(actor.name)}</strong><button type="button" aria-label="Fermer">×</button></header>
    <div class="dn-list"></div><details><summary>Créer un état</summary>
    <form><label>Nom<input name="name" required maxlength="60"></label><label>Quand s’applique-t-il ?<input name="hint" maxlength="120"></label>
    <label>Malus de difficulté<input name="mod" type="number" min="1" max="10" step="1" required value="1"></label>
    <button type="submit">Créer et attribuer</button></form></details>
    <button type="button" class="dn-clear">Retirer tous les états DuneNexus</button>`;
  document.body.append(panel);anchor.setAttribute("aria-expanded","true");paint(ctx);
  const opts={capture:true,signal:controller.signal};
  document.addEventListener("pointerdown",e=>{if(!panel.contains(e.target)&&!ctx.anchor.contains(e.target))closePanel();},opts);
  document.addEventListener("keydown",e=>{if(e.key==="Escape"){e.stopPropagation();closePanel();ctx.anchor.focus();}},opts);
  window.addEventListener("resize",()=>positionPanel(ctx),opts);
  panel.querySelector("header button").onclick=closePanel;
  panel.querySelector("details").ontoggle=()=>positionPanel(ctx);
  const save=async fn=>{
    if(ctx.busy||!game.user.isGM||current!==ctx)return;
    ctx.busy=true;panel.setAttribute("aria-busy","true");
    try{await fn();}catch(e){ui.notifications.warn(e.message);}
    finally{ctx.busy=false;panel.removeAttribute("aria-busy");if(current===ctx)paint(ctx);}
  };
  panel.querySelector(".dn-list").onclick=e=>{
    const id=e.target.closest("[data-dn-id]")?.dataset.dnId;
    if(id)save(()=>changeCondition(actor,id));
  };
  panel.querySelector(".dn-clear").onclick=()=>save(async()=>{
    const ids=Array.from(active(actor).values(),v=>v.effect.id);
    if(ids.length)await actor.deleteEmbeddedDocuments("ActiveEffect",ids);
  });
  panel.querySelector("form").onsubmit=e=>{
    e.preventDefault();const form=e.currentTarget,fields=new FormData(form);
    save(async()=>{
      const item=clean({id:"custom-"+foundry.utils.randomID(),name:fields.get("name"),hint:fields.get("hint"),mod:Number(fields.get("mod"))});
      if(!item||catalog().some(s=>s.name.toLowerCase()===item.name.toLowerCase()))throw Error("Nom absent ou déjà utilisé.");
      await game.settings.set(ID,"conditionCatalog",[...catalog().slice(presets.length),item]);
      await changeCondition(actor,item.id);form.reset();panel.querySelector("details").open=false;
    });
  };
}
export function mountConditions(hud,html){
  const actor=hud.object?.actor??hud.document?.actor;
  // Foundry can rebuild the HUD after an ActiveEffect change. Keep the
  // open picker (and its form) anchored to the replacement button.
  const reuse=current?.hud===hud&&current.actor===actor&&game.user.isGM;
  if(current?.hud===hud&&!reuse)closePanel();
  const right=html.querySelector?.(".col.right, .right.col, .column.right, [data-column='right']");
  if(!right)return;
  right.querySelector(".dn-hud-conditions")?.remove();
  if(game.system.id!=="dune"||!game.user.isGM||actor?.type!==PC)return;
  const button=document.createElement("button");
  button.type="button";button.className="control-icon dn-hud-conditions";
  button.dataset.tooltip="DuneNexus — Gérer les états";button.setAttribute("aria-expanded","false");
  // Explicit geometry avoids inheriting Foundry's font-icon layout.
  button.innerHTML=`<svg class="dn-cards" aria-hidden="true" focusable="false" width="26" height="26" viewBox="0 0 32 32">
    <g fill="#f8d18b" stroke="#18151a" stroke-width="1.5" stroke-linejoin="round">
      <rect x="3" y="7" width="14" height="21" rx="2.5" transform="rotate(-20 10 17.5)"/>
      <rect x="15" y="7" width="14" height="21" rx="2.5" transform="rotate(20 22 17.5)"/>
      <rect x="8" y="3" width="16" height="23" rx="2.5" fill="#ffe1a3"/>
    </g>
    <path d="M16 7.5 21 14.5 16 21.5 11 14.5Z" fill="#392516"/>
  </svg><span hidden></span>`;
  refreshButton(button,actor);
  button.onclick=e=>{e.preventDefault();e.stopPropagation();openPanel(button,actor,hud);};
  right.append(button);
  if(reuse){current.anchor=button;button.setAttribute("aria-expanded","true");paint(current);}
}
export function initConditions(){
  Hooks.on("renderTokenHUD",mountConditions);
  Hooks.on("closeTokenHUD",hud=>{if(current?.hud===hud)closePanel();});
  Hooks.on("canvasTearDown",closePanel);
  for(const event of ["createActiveEffect","updateActiveEffect","deleteActiveEffect"])Hooks.on(event,e=>{
    if(!game.user.isGM||game.system.id!=="dune")return;
    if(current?.actor===e.parent)paint(current);
    const hud=globalThis.canvas?.hud?.token,btn=hud?.element?.querySelector?.(".dn-hud-conditions");
    if(btn&&hud.object?.actor===e.parent)refreshButton(btn,e.parent);
  });
}
