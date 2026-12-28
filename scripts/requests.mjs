// Request composer, live GM monitor, player popup and chat controls.
// The state/validation layer does not depend on these UI functions.
import {ID,label,esc,parseDifficulty,normalizeRequestVisibility,requestVisibilityLabel} from "./model.mjs";
import {run,warn,dialog,option,rangeSlider,bindRangeSliders,actorSkills} from "./foundry-ui.mjs";
import {getMessage} from "./chat.mjs";
import {requestKey,requestRoster,requestFromMessage,requestResult,requestResultLookup,requestTarget,validResponse,hasResponded} from "./request-state.mjs";
import {openRoll} from "./rolls.mjs";
const shownRequests=new Set(), requestDialogs=new Map(), requestMonitors=new Map(), monitorOpenings=new Map();
function openRequestDialog(){
  if(!game.user.isGM)return warn("Réservé au MJ.");
  const roster=requestRoster();
  if(!roster.some(r=>r.actor))return warn("Aucun joueur ne possède de personnage éligible. Vérifie les droits de propriétaire et les personnages attribués.");
  const skills=[...new Set(roster.flatMap(r=>r.actor?actorSkills(r.actor).map(([k])=>k):[]))];
  const html=`${rangeSlider("difficulty")}
    <div class="da-roll-grid">
      <label>Compétence<select name="skill"><option value="">Au choix du joueur</option>${skills.map(k=>option(k,label(k))).join("")}</select></label>
      <label>Visibilité des résultats<select name="visibility"><option value="public">Public — tout le groupe</option><option value="gm">Privé — joueur et MJ</option><option value="blind">Caché — MJ uniquement</option></select></label>
    </div>
    <fieldset class="da-request-roster"><legend>Personnages destinataires</legend>
      ${roster.map(({user,actor,reason})=>`<div class="da-request-person">
        <label class="da-check"><input type="checkbox" name="players" value="${esc(user.id)}" ${actor?"checked":"disabled"}><span>${esc(actor?.name??"Personnage non disponible")}<small> · ${user.active?"Connecté":"Hors ligne"}${reason?" · "+esc(reason):""}</small></span></label>
      </div>`).join("")}</fieldset>
    <p class="da-hint">Tous les personnages éligibles sont cochés par défaut. La motivation reste au choix du joueur ; la difficulté est verrouillée.</p>`;
  let sending=false,monitorId=null;
  return dialog("Demander un jet aux personnages",html,async (f,d)=>{
    if(!game.user.isGM)return false;
    if(monitorId)return true; // The same window now acts as a live monitor.
    if(sending)return false;
    const fd=new FormData(f),difficulty=parseDifficulty(fd.get("difficulty")),skill=String(fd.get("skill")??"");
    const selected=[...new Set(fd.getAll("players"))];
    if(difficulty===null){warn("Choisis une difficulté de 0 à 10.");return false;}
    if(!selected.length){warn("Sélectionne au moins un personnage.");return false;}
    const current=requestRoster(), targets=[];
    for(const userId of selected){
      const row=current.find(r=>r.user.id===userId);
      const actor=row?.actor;
      if(!actor){warn("Un destinataire n’a plus de PJ éligible ou de personnage attribué. Vérifie sa configuration.");return false;}
      if(skill&&!actor.system.Skills?.[skill]){warn(actor.name+" n’a pas cette compétence.");return false;}
      targets.push({userId,actorId:actor.id});
    }
    const visibility=normalizeRequestVisibility(fd.get("visibility"));
    const content=`<div class="da-chat da-request-card"><div class="da-chat-title">Demande de jet · D${difficulty}</div>
      <div>${skill?esc(label(skill)):"Compétence au choix"} · ${targets.length} personnage(s)</div>
      <div class="da-chat-muted">${requestVisibilityLabel(visibility)}</div>
      <p class="da-chat-muted">Les destinataires peuvent répondre à cette demande depuis leur popup ou le bouton ci-dessous.</p></div>`;
    sending=true;
    try{
      const sent=await ChatMessage.create({speaker:{alias:game.user.name},content,
        whisper:[...new Set([game.user.id,...game.users.contents.filter(u=>u.isGM).map(u=>u.id),...selected])],blind:false,
        flags:{[ID]:{rollRequest:{version:1,difficulty,skill,visibility,targets,cancelled:false}}}});
      monitorId=sent.id;
      registerRequestMonitor(monitorId,d);
      ui.notifications.info("Demande de jet envoyée.");
      return false;
    }finally{sending=false;}
  },560,{modal:false,submitLabel:"Envoyer la demande",classes:["dune-atelier","da-window"],setup:root=>bindRangeSliders(root,"difficulty")});
}
async function openRequestedRoll(message,{auto=false}={}){
  const match=requestTarget(message);
  if(!match||game.user.isGM)return;
  const {request,target}=match,key=requestKey(request.id),actor=game.actors.get(target.actorId);
  if(!actor||!validResponse(request.id,actor,{notify:!auto}))return;
  if(auto&&shownRequests.has(key))return;
  shownRequests.add(key);
  if(requestDialogs.has(key)){
    const existing=await requestDialogs.get(key);
    if(existing?.rendered){existing.bringToFront?.();return existing;}
    requestDialogs.delete(key);
  }
  const promise=Promise.resolve(openRoll(actor,request.skill||undefined,undefined,{requestId:request.id}));
  requestDialogs.set(key,promise);
  try{
    const instance=await promise;
    instance?.addEventListener?.("close",()=>{if(requestDialogs.get(key)===promise)requestDialogs.delete(key);},{once:true});
    return instance;
  }catch(e){if(requestDialogs.get(key)===promise)requestDialogs.delete(key);throw e;}
}
function summarizeRequest(r,lookup=requestResult){
  return {
    id:r.id,difficulty:r.difficulty,skill:r.skill?label(r.skill):"Au choix",note:r.note,cancelled:r.cancelled,visibilityLabel:requestVisibilityLabel(r.visibility),
    players:r.targets.map(t=>{
      const result=lookup(r.id,t.userId,t.actorId),meta=result?.getFlag(ID,"driveUse");
      const status=result?(meta?.outcome==="success"?"Réussite":meta?.outcome==="failure"?"Échec":"Répondu"):(r.cancelled?"Annulée":"En attente");
      // The response already stores both choices; use the actual roll, not the requested skill.
      const choices=result?[!r.skill&&meta?.skill?label(meta.skill):"",meta?.drive?label(meta.drive):""].filter(Boolean):[];
      return {actor:game.actors.get(t.actorId)?.name??meta?.actorName??"Personnage",
        answered:!!result,effectiveDifficulty:meta?.difficulty??r.difficulty,success:meta?.outcome==="success",successes:Number.isInteger(meta?.successes)?meta.successes:null,complications:Number.isInteger(meta?.complications)?meta.complications:null,status,
        resultLabel:[...choices,...(Number.isInteger(meta?.difficulty)&&meta.difficulty!==r.difficulty?["D"+meta.difficulty]:[]),status].join(" — ")};
    })
  };
}
function activeRequests(){
  if(!game.user.isGM)return [];
  const messages=game.messages.contents;
  const requests=messages.map(message=>({request:requestFromMessage(message),time:Number(message.timestamp??0)}))
    .filter(row=>row.request)
    .sort((a,b)=>b.time-a.time)
    .slice(0,10);
  if(!requests.length)return [];
  const lookup=requestResultLookup(messages);
  return requests.map(({request})=>summarizeRequest(request,lookup));
}
function registerRequestMonitor(id,d){
  const root=d.element?.querySelector?.(".da-dialog")??d.options.content?.querySelector?.(".da-dialog");
  if(!root)throw Error("La fenêtre de suivi n’a pas de contenu.");
  const monitor={dialog:d,root};
  requestMonitors.set(id,monitor);
  d.addEventListener?.("close",()=>{if(requestMonitors.get(id)===monitor)requestMonitors.delete(id);},{once:true});
  const ok=d.element?.querySelector?.('button[data-action="ok"]')??d.element?.querySelector?.('button[type="submit"]');
  const cancel=d.element?.querySelector?.('button[data-action="cancel"]');
  if(ok)ok.textContent="Fermer";
  if(cancel)cancel.hidden=true;
  refreshRequestMonitors();
}
async function openRequestMonitor(message){
  if(!game.user.isGM||message?.visible===false)return;
  const request=requestFromMessage(getMessage(message?.id));
  if(!request)return warn("Cette demande n’est plus disponible.");
  const id=request.id,existing=requestMonitors.get(id)?.dialog;
  if(existing?.rendered){refreshRequestMonitors();existing.bringToFront?.();return existing;}
  if(monitorOpenings.has(id))return monitorOpenings.get(id);
  const promise=Promise.resolve(dialog("Suivi du jet","<p>Chargement du suivi…</p>",async()=>true,560,{
    modal:false,submitLabel:"Fermer",hideCancel:true,classes:["dune-atelier","da-window"]
  })).then(d=>{registerRequestMonitor(id,d);return d;});
  monitorOpenings.set(id,promise);
  try{return await promise;}
  finally{if(monitorOpenings.get(id)===promise)monitorOpenings.delete(id);}
}
function refreshRequestMonitors(){
  if(!game.user.isGM)return;
  // Build once per refresh, lazily: no chat index if all monitors are closed.
  let lookup;
  for(const [id,{dialog:instance,root}] of requestMonitors){
    if(instance.rendered===false){requestMonitors.delete(id);continue;}
    const message=getMessage(id), req=requestFromMessage(message);
    if(!req){root.innerHTML='<p>La demande a été supprimée du chat.</p>';continue;}
    lookup??=requestResultLookup();
    const r=summarizeRequest(req,lookup),answered=r.players.filter(p=>p.answered).length;
    const finished=answered===r.players.length;
    root.innerHTML=`<div class="da-roll-request"><strong>Suivi du jet · D${r.difficulty} · ${esc(r.skill)}</strong>
      <div>${esc(r.visibilityLabel)}</div>
      ${r.note?`<p>${esc(r.note)}</p>`:""}<p>${answered} / ${r.players.length} réponse(s) · ${req.cancelled?"Demande annulée":finished?"Terminé":"En cours"}</p>
      <progress value="${answered}" max="${r.players.length}"></progress></div>
      <div class="da-monitor-list">${r.players.map(p=>`<div class="da-monitor-row"><div><strong>${esc(p.actor)}</strong></div>
        <div class="da-monitor-verdict ${p.answered?(p.success?"da-pass":"da-fail"):""}"><strong>${esc(p.resultLabel)}</strong>
        ${p.answered?`<small>${p.successes??"—"} / ${esc(p.effectiveDifficulty)} succès · ${p.complications??"—"} complication(s)</small>`:""}</div></div>`).join("")}</div>
      ${!req.cancelled&&!finished?'<button type="button" class="da-monitor-cancel">Annuler les réponses restantes</button>':""}
      <p class="da-hint">Tu peux fermer cette fenêtre puis la rouvrir depuis le message de demande dans le chat.</p>`;
    root.querySelector?.(".da-monitor-cancel")?.addEventListener("click",run(async()=>{
      if(!game.user.isGM)return;
      const latest=getMessage(id);
      if(!requestFromMessage(latest))return;
      await latest.setFlag(ID,"rollRequest",{...latest.getFlag(ID,"rollRequest"),cancelled:true});
      refreshRequestMonitors();
    }));
  }
}
function renderRequestCard(message,html){
  const req=requestFromMessage(message);
  if(!req||message.visible===false)return;
  const card=html.querySelector?.(".da-request-card");if(!card)return;
  if(game.user.isGM){
    const open=document.createElement("button");open.type="button";open.textContent="Rouvrir le suivi";
    open.addEventListener("click",run(()=>openRequestMonitor(message)));card.append(open);
  }
  if(req.cancelled){const status=document.createElement("p");status.textContent="Demande annulée.";card.append(status);return;}
  if(game.user.isGM){
    if(req.targets.every(t=>requestResult(req.id,t.userId,t.actorId)))return;
    const button=document.createElement("button");button.type="button";button.textContent="Annuler les réponses restantes";
    button.addEventListener("click",run(async()=>{
      if(!game.user.isGM)return;
      const latest=getMessage(req.id),r=requestFromMessage(latest);
      if(!r||r.cancelled||r.targets.every(t=>requestResult(r.id,t.userId,t.actorId)))return;
      await latest.setFlag(ID,"rollRequest",{...latest.getFlag(ID,"rollRequest"),cancelled:true});
      refreshRequestMonitors();
    }));card.append(button);
  }else{
    const match=requestTarget(message);if(!match)return;
    const done=hasResponded(req.id,game.user.id,match.target.actorId);
    const button=document.createElement("button");button.type="button";button.textContent=done?"Jet déjà effectué":"Répondre au jet";button.disabled=!!done;
    button.addEventListener("click",run(()=>openRequestedRoll(message)));card.append(button);
  }
}

export {openRequestDialog,openRequestedRoll,openRequestMonitor,activeRequests,refreshRequestMonitors,renderRequestCard};
