// Free rolls, requested rolls and explicit talent preparation share this path.
import {rollConditions} from "./conditions.mjs";
import {ID,PC,NPC,label,integer,esc,results,parseDifficulty,resolveTest,requestVisibilityLabel} from "./model.mjs";
import {getReserves,reserveData} from "./reserves.mjs";
import {owns,actorSkills,actorDrives,maxSkill,warn,dialog,option,HTMLinput,rangeSlider,bindRangeSliders} from "./foundry-ui.mjs";
import {npcProfile,MINOR_DRIVE} from "./actor-data.mjs";
import {driveChatLabel,rollMeta,createRollMessage} from "./chat.mjs";
import {nativePools,poolAutomationAvailable,purchasePlan,submitPoolOperation,poolRollData,PoolUncertainError,fundingMarkup,bindFunding} from "./pools.mjs";
import {requestKey,requestBusy,completedRequests,validResponse,rememberHiddenResponse} from "./request-state.mjs";
// Evaluate without writing actor data. The caller checks permission, request
// validity and resource availability again after the asynchronous dice roll.
async function evaluateDice({count,useDet,target,focus,comp,diff}){
  const n=count-(useDet?1:0);
  const roll=n?await new Roll(n+"d20").evaluate():null;
  const dice=roll?roll.dice.flatMap(d=>d.results.map(r=>r.result)):[];
  if(useDet)dice.push(1);
  const parsed=results(dice,target,focus,comp);
  const successes=parsed.reduce((v,r)=>v+r.success,0), complications=parsed.filter(r=>r.complication).length;
  const outcome=resolveTest(successes,diff),stateLabel=outcome.success?"RÉUSSITE":"ÉCHEC";
  return {roll,parsed,successes,complications,outcome,stateLabel};
}

// Build a single actor update and remember the previous balances. Keep the
// in-memory reserve values in sync with the chat card's final figures.
function planResourceUpdate(reserves,{useDet,actualDet,cost,res,gain,outcome}){
  const update={},mutations=[];
  const setBalance=(r,value)=>{const before=r.value;r.value=integer(value);mutations.push({id:r.id,before,after:r.value});};
  if(useDet)update["system.resources.determination.value"]=actualDet-1;
  if(cost)setBalance(res,res.value-cost);
  // The preparation test begins a new conflict; replace the old balance,
  // never add points from an ordinary (unrelated) Combat roll.
  if(gain)setBalance(gain,outcome.surplus);
  if(mutations.length)update["flags."+ID+".reserves"]=reserveData(reserves);
  return {update,mutations};
}

// Restore only balances that still match our own write; do not overwrite
// a more recent change by another action while the chat message was sent.
async function rollbackResourceUpdate(actor,{useDet,actualDet,mutations}){
  const rollback={};if(useDet&&actor.system.resources.determination.value===actualDet-1)rollback["system.resources.determination.value"]=actualDet;
  if(mutations.length){
    const balances=getReserves(actor);let changed=false;
    for(const change of mutations){
      const r=balances.find(r=>r.id===change.id);
      if(r&&r.value===change.after){r.value=change.before;changed=true;}
    }
    if(changed)rollback["flags."+ID+".reserves"]=reserveData(balances);
  }
  if(Object.keys(rollback).length)await actor.update(rollback);
}

const actorRollBusy=new Set();
function openRoll(actor,initialSkill,initialDrive,{requestId=null,reserveGrant=null}={}){
  if(!owns(actor))return;
  const profile=npcProfile(actor),minor=profile.minor,skills=actorSkills(actor),drives=actorDrives(actor);
  if(!skills.length||(!minor&&!drives.length))return;
  const request=requestId?validResponse(requestId,actor):null;
  if(requestId&&!request)return;
  if(request?.skill&&!actor.system.Skills?.[request.skill])return warn("La compétence demandée n’est plus disponible.");
  const availableReserves=getReserves(actor);
  const grant=reserveGrant?availableReserves.find(r=>r.id===reserveGrant&&r.automatic):null;
  if(reserveGrant&&(!grant||requestId||!actor.system.Skills?.[grant.grantSkill]))return warn("Ce talent ne permet plus ce jet.");
  const spendable=availableReserves.filter(r=>r.value>0&&r.id!==reserveGrant);
  const initial=request?.skill||grant?.grantSkill||initialSkill||skills[0][0];
  const hasDet=actor.type!==NPC&&actor.system.resources?.determination!=null,det=integer(actor.system.resources?.determination?.value);
  const initialPools=poolAutomationAvailable()&&[PC,NPC].includes(actor.type)?nativePools():null;
  const header=request?`<div class="da-roll-request"><strong>Demande du MJ · D${request.difficulty}</strong>
      <div>${esc(actor.name)} · ${requestVisibilityLabel(request.visibility)}</div>${request.note?`<p>${esc(request.note)}</p>`:""}</div>`:grant?
      `<div class="da-roll-request"><strong>${esc(grant.name)} · Combat D1</strong><p>Jet de préparation au début du conflit : le surplus alimente cette réserve personnelle. Le solde précédent sera remplacé.</p></div>`:"";
  const html=header+`<div class="da-roll-grid">
    <label>Compétence<select name="skill" ${request?.skill||grant?"disabled":""}>${skills.map(([k,v])=>option(k,label(k)+" ("+maxSkill(v)+")",k===initial)).join("")}</select></label>
    ${minor? `<label>Principe général<input type="text" value="${profile.principle}" readonly aria-label="Principe général"><input type="hidden" name="drive" value="${MINOR_DRIVE}"></label>`:
    `<label>Motivation<select name="drive" required><option value="" disabled ${initialDrive?"":"selected"}>Choisir une motivation</option>${drives.map(([k,v])=>option(k,label(k)+" ("+v.value+")",k===initialDrive)).join("")}</select></label>`}
    ${rangeSlider("dice")}
    ${rangeSlider("comp")}
    <label class="da-check"><input type="checkbox" name="focus"> Focus applicable</label>
    ${hasDet?`<label class="da-check"><input type="checkbox" name="det" ${det?"":"disabled"}> Détermination (${det})</label>`:""}
    <label>Difficulté ${request?"(fixée par le MJ)":grant?"(fixée par le talent)":"(annoncée par le MJ)"}${HTMLinput("difficulty",request?.difficulty??grant?.grantDifficulty??1,"number",'required min="0" max="10" step="1" '+(request||grant?"readonly":""))}</label>
    ${spendable.length?`<label>Impulsion personnelle (facultatif)<select name="reserve"><option value="">Aucune dépense</option>${spendable.map(r=>option(r.id,r.name+" ("+r.value+")")).join("")}</select>
    ${HTMLinput("cost",0,"number",'min="0" max="999"')}</label>`:""}
    </div>${initialPools?fundingMarkup(actor,initialPools):'<p class="da-hint">Compteurs communs manuels (MJ actif ou intégration native indisponible).</p>'}
    <p class="da-hint">Le nombre de dés est explicite. ${spendable.length?"Indique uniquement les points personnels réellement dépensés. ":""}${initialPools?"Le surplus ordinaire reste dans le chat jusqu’à validation.":"La réserve commune n’est pas modifiée."}</p>`;
  let busy=false,uncertain=false;
  return dialog(request?"Demande de jet du MJ":grant?grant.name:"Test de compétence",html,async f=>{
    const key=requestId?requestKey(requestId):null;
    if(uncertain){warn("Un mouvement de réserve reste à vérifier avec le MJ.");return false;}
    const actorKey=actor.uuid??actor.id;
    if(busy||actorRollBusy.has(actorKey)||(key&&requestBusy.has(key)))return false;
    busy=true;actorRollBusy.add(actorKey);if(key)requestBusy.add(key);
    let purchase=null,published=false;
    try{
      const latest=requestId?validResponse(requestId,actor):null;
      if(requestId&&!latest)return false;
      const currentGrant=grant?getReserves(actor).find(r=>r.id===grant.id&&r.automatic&&r.talentId===grant.talentId):null;
      if(grant&&!currentGrant){warn("Ce talent n’est plus disponible.");return false;}
      const data=new FormData(f),skill=latest?.skill||currentGrant?.grantSkill||data.get("skill"),currentProfile=npcProfile(actor),drive=minor?MINOR_DRIVE:data.get("drive");
      if(!owns(actor)||currentProfile.minor!==minor||!actor.system.Skills?.[skill]||(!minor&&!actor.system.Drives?.[drive])){warn("Choisis une compétence et une motivation valides. Si le type de PNJ a changé, rouvre le jet.");return false;}
      const sk=actor.system.Skills[skill], dr=minor?{value:currentProfile.principle}:actor.system.Drives[drive];
      const count=integer(data.get("dice"),2,1,5), comp=integer(data.get("comp"),20,12,20);
      const useDet=actor.type!==NPC&&data.has("det"), focus=data.has("focus")?Math.max(1,maxSkill(sk)):1;
      const target=maxSkill(sk)+integer(dr.value,4,0,20);
      const diff=latest?latest.difficulty:currentGrant?currentGrant.grantDifficulty:parseDifficulty(data.get("difficulty"));
      if(diff===null){warn("Saisis une difficulté entière de 0 à 10.");return false;}
      const detBefore=integer(actor.system.resources?.determination?.value), cost=integer(data.get("cost"));
      const eligible=()=>getReserves(actor).find(r=>r.id===data.get("reserve")&&r.id!==reserveGrant);
      if(useDet&&detBefore<1){warn("Plus de détermination."); return false;}
      if(cost&&(eligible()?.value??0)<cost){warn("Réserve personnelle insuffisante.");return false;}
      let financing=null;
      const automated=Boolean(initialPools&&!data.has("manualFunding"));
      if(automated){
        if(!poolAutomationAvailable()){warn("MJ actif indisponible. Rouvre le jet ou choisis un financement manuel.");return false;}
        const params={count,free:Number(data.get("freeDice")??0),discount:Number(data.get("discount")??0),personal:cost,shared:Number(data.get("sharedCost")??0)};
        try{
          financing=purchasePlan(params,actor.type,nativePools(),eligible()?.value??0);
          if(financing.delta.momentum||financing.delta.threat){
            purchase=await submitPoolOperation({kind:"purchase",actorId:actor.id,actorUuid:actor.uuid??null,
              reserveId:data.get("reserve"),grantId:reserveGrant,...params});
          }
        }catch(e){if(e instanceof PoolUncertainError)uncertain=true;warn(e.message);return false;}
      }
      const states=rollConditions(actor,{difficulty:diff},Boolean(grant));
      const {roll,parsed,successes,complications,outcome,stateLabel}=await evaluateDice({count,useDet,target,focus,comp,diff});
      // Recheck the request after evaluation, before spending any resources.
      if(requestId&&!validResponse(requestId,actor))return false;
      if(!owns(actor))return false;
      const reserves=getReserves(actor);
      const res=reserves.find(r=>r.id===data.get("reserve")&&r.id!==reserveGrant);
      const gain=grant?reserves.find(r=>r.id===grant.id&&r.automatic&&r.talentId===grant.talentId):null;
      if(grant&&!gain){warn("Ce talent n’est plus disponible.");return false;}
      if(cost&&(!res||res.value<cost)){warn("Réserve personnelle insuffisante.");return false;}
      const actualDet=integer(actor.system.resources?.determination?.value);
      if(useDet&&actualDet<1){warn("Plus de détermination.");return false;}
      const {update,mutations}=planResourceUpdate(reserves,{useDet,actualDet,cost,res,gain,outcome});
      if(Object.keys(update).length)await actor.update(update);
      // A one-die assistance test and a dedicated talent preparation never
      // automatically credit the ordinary group pool. Other exceptional
      // tests can explicitly bypass banking, independently of financing.
      const transfer=initialPools?poolRollData({purchaseId:purchase?.id,bank:!gain&&count>1&&!data.has("manualSurplus"),automatic:automated}):null;
      const info=`<div class="da-chat-outcome ${outcome.success?"da-pass":"da-fail"}"><strong>${stateLabel}</strong><span>D${diff} · ${successes} / ${diff} succès</span>
      <small>${outcome.success?`Surplus : ${outcome.surplus}`:`Succès manquants : ${outcome.missing}`}</small></div>`;
      const content=`<div class="da-chat"><div class="da-chat-title">${esc(label(skill))} + ${minor?"Principe général":driveChatLabel(actor,drive).html}</div>
        ${latest?.note?`<div class="da-chat-muted">${esc(latest.note)}</div>`:""}
        <div class="da-chat-muted">Seuil ${target} · critique ≤ ${focus} · complication ≥ ${comp}</div>
        <div class="da-dice">${parsed.map(r=>`<span class="${r.complication?"comp":r.success===2?"crit":r.success?"success":""}">${r.value}</span>`).join("")}</div>
        <strong>${successes} succès · ${complications} complication(s)</strong>${info}
        ${cost?`<div class="da-chat-muted">Impulsion personnelle : −${cost} (${esc(res.name)})</div>`:""}
        ${gain?`<div class="da-chat-muted">${esc(gain.name)} : ${gain.value} Impulsion personnelle pour ce conflit</div>`:""}
        ${useDet?'<div class="da-chat-muted">Détermination : −1</div>':""}
        ${financing?.total?`<div class="da-chat-muted">Dés supplémentaires : ${financing.total} pt(s)${financing.shared?" · Impulsion commune −"+financing.shared:""}${financing.threat?" · Menace "+(actor.type===NPC?"−":"+")+financing.threat:""}</div>`:""}
        ${transfer?'<div class="da-pool-settlement"></div>':""}</div>`;
      try{
        await createRollMessage(actor,roll?[roll]:[],content,esc(actor.name),{...rollMeta(actor,skill,drive,requestId?"demande":"atelier"),
          difficulty:diff,successes,complications,outcome:outcome.success?"success":"failure",...(requestId?{requestId}: {})},latest,transfer,states);
        published=true;
        if(key)completedRequests.add(key);
      }catch(e){
        // Avoid silently consuming counters on a failed message submission.
        await rollbackResourceUpdate(actor,{useDet,actualDet,mutations});
        throw e;
      }
      if(latest?.visibility==="blind"){
        await rememberHiddenResponse(requestId,actor.id);
        ui.notifications.info("Jet caché transmis au MJ.");
      }
    }finally{
      if(purchase&&!published){
        try{await submitPoolOperation({kind:"refund",purchaseId:purchase.id});}
        catch(e){uncertain=true;warn("Achat non remboursé automatiquement : "+e.message);}
      }
      busy=false;actorRollBusy.delete(actorKey);if(key)requestBusy.delete(key);
    }
  },590,{submitLabel:"Lancer le jet",classes:["dune-atelier","da-window"],modal:!request,setup:root=>{
    bindRangeSliders(root,"dice","comp");
    if(initialPools)bindFunding(root,actor,spendable,initialPools);
  }});
}

export {openRoll};
