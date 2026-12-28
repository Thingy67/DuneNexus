import {ID,esc,parseDifficulty,resolveTest} from "./model.mjs";
import {getMessage} from "./chat.mjs";
import {readConditions} from "./conditions.mjs";
import {isLeader,syncHistory} from "./history.mjs";
import {queuePoolChange,settlementLocked,renderPoolCard} from "./pools.mjs";

function outcomeHTML(successes,diff){
  const r=resolveTest(successes,diff);
  return `<div class="da-chat-outcome ${r.success?"da-pass":"da-fail"}"><strong>${r.success?"RÉUSSITE":"ÉCHEC"}</strong><span>D${diff} · ${successes} / ${diff} succès</span><small>${r.success?"Surplus : "+r.surplus:"Succès manquants : "+r.missing}</small></div>`;
}
// Keep the stored card consistent even if it is later opened without the
// module. Replace only the outcome, never the dice, speaker, roll or audience.
function reviseContent(message,successes,diff){
  const template=document.createElement("template");
  template.innerHTML=message.content;
  const outcome=template.content.querySelector(".da-chat-outcome");
  if(outcome)outcome.outerHTML=outcomeHTML(successes,diff);
  else if(message.getFlag(ID,"driveUse").source==="natif")return message.content+outcomeHTML(successes,diff);
  else throw Error("Résultat du jet introuvable.");
  return template.innerHTML;
}
export function reviseConditions(id,revision,selected,native=null){
  return queuePoolChange(async()=>{
    if(!game.user.isGM||!isLeader())throw Error("Modification réservée au MJ principal.");
    const m=getMessage(id),state=readConditions(m);
    if(!state||state.revision!==revision)throw Error("Cet état du jet n’est plus actuel.");
    if(state.preparation||settlementLocked(m))throw Error("La réserve a déjà été calculée.");
    const meta=m.getFlag(ID,"driveUse");
    const init=state.base===null&&meta.source==="natif";
    const base=parseDifficulty(init?native?.base:state.base);
    const successes=init?native?.successes:meta.successes;
    if(base===null||!Number.isInteger(successes)||successes<0||successes>10)throw Error("Vérifie la difficulté et les succès.");
    if(!Array.isArray(selected)||selected.some(key=>!state.items.some(i=>i.id===key)))throw Error("État invalide.");
    const chosen=state.items.filter(i=>selected.includes(i.id));
    const difficulty=base+chosen.reduce((n,i)=>n+i.mod,0);
    if(difficulty>10)throw Error("Le module gère les difficultés jusqu’à D10.");
    const outcome=resolveTest(successes,difficulty).success?"success":"failure";
    const next={...state,base,selected:chosen.map(i=>i.id),revision:revision+1};
    await m.update({content:reviseContent(m,successes,difficulty),
      ["flags."+ID+".rollConditions"]:next,["flags."+ID+".driveUse"]:{...meta,difficulty,successes,outcome}});
    await syncHistory(m);
  });
}
export function renderConditions(m,html){
  const state=readConditions(m);
  if(!state||m.visible===false)return;
  const meta=m.getFlag(ID,"driveUse");
  if(!game.user.isGM&&(m.blind||meta.requestVisibility==="blind"||m.whisper?.length&&!m.whisper.includes(game.user.id)&&m.author?.id!==game.user.id))return;
  const body=html.querySelector?.(".message-content")??html;
  if(!body.querySelector||!body.append)return;
  body.querySelector(".dn-conditions")?.remove();
  const box=document.createElement("div");box.className="dn-conditions";
  const gm=isLeader(),locked=state.preparation||settlementLocked(m),editable=gm&&!locked;
  const unknown=state.base===null;
  const title=locked?"Réserve traitée":editable?"MJ":"";
  box.innerHTML=`<div class="dn-state-head">États au moment du jet ${title?"<b>"+title+"</b>":""}</div>`+
    state.items.map(i=>{
      const on=state.selected.includes(i.id);
      const tag=editable&&!unknown?"label":"div";
      return `<${tag} class="dn-state-row ${on?"dn-on":""}">${tag==="label"?'<input type="checkbox" value="'+i.id+'" '+(on?"checked":"")+'>':""}
        <span>${esc(i.name)}${i.hint?"<small>"+esc(i.hint)+"</small>":""}</span><b>${on||editable?"+"+i.mod+" D":"—"}</b></${tag}>`;
    }).join("");
  if(unknown&&editable){
    // Native Dune does not give the bridge a difficulty or a reliable
    // structured success count. Never guess either from translated HTML.
    box.insertAdjacentHTML("beforeend",'<details><summary>Évaluer ce jet natif</summary><label>Difficulté initiale <input type="number" min="0" max="10" required data-dn-base></label><label>Succès obtenus <input type="number" min="0" max="10" required data-dn-success></label><button type="button">Valider</button></details>');
  }else if(!unknown){
    const base=parseDifficulty(state.base),diff=parseDifficulty(meta.difficulty);
    if(base!==null&&diff!==null)box.insertAdjacentHTML("beforeend",`<div class="dn-diff">Difficulté initiale D${base} <strong>${diff===base?"D"+base:"+"+(diff-base)+" → D"+diff}</strong></div>`);
  }
  const outcome=body.querySelector(".da-chat-outcome");
  if(outcome)outcome.before(box);else body.append(box);
  if(!editable)return;
  const apply=async native=>{
    if(box.inert)return;
    const ids=Array.from(box.querySelectorAll("input[type=checkbox]:checked"),el=>el.value);
    box.inert=true;
    try{await reviseConditions(m.id,state.revision,ids,native);}
    catch(e){ui.notifications.warn(e.message);}
    finally{
      if(box.isConnected){
        const latest=getMessage(m.id)??m,meta=latest.getFlag(ID,"driveUse");
        const verdict=body.querySelector(".da-chat-outcome");
        if(verdict&&parseDifficulty(meta.difficulty)!==null&&Number.isInteger(meta.successes))verdict.outerHTML=outcomeHTML(meta.successes,meta.difficulty);
        renderConditions(latest,html);renderPoolCard(latest,html);
      }
    }
  };
  if(unknown)box.querySelector("button").onclick=e=>{
    e.preventDefault();e.stopPropagation();
    const base=box.querySelector("[data-dn-base]"),successes=box.querySelector("[data-dn-success]");
    if(base.reportValidity()&&successes.reportValidity())apply({base:base.value,successes:successes.valueAsNumber});
  };
  else box.onchange=e=>{e.stopPropagation();apply();};
}
