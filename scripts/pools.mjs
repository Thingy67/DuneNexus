// Dune 14.0.1 registers these two world settings in modules/apps/pools.js.
// Write only the changed native value(s); its onChange refreshes the tracker.
// DuneNexus never maintains a competing balance.
import {ID,PC,NPC,resolveTest,parseDifficulty} from "./model.mjs";
import {getReserves} from "./reserves.mjs";
import {getMessage,messageAuthor} from "./chat.mjs";
import {isLeader} from "./history.mjs";
import {warn,error} from "./foundry-ui.mjs";

const NATIVE="dune", OPS="poolOperations", LEDGER="poolLedger", MAX_MOMENTUM=6;
const keys=["momentum","threat"];
const whole=(v,min=0,max=Number.MAX_SAFE_INTEGER)=> Number.isSafeInteger(v)&&v>=min&&v<=max;
const safeId=s=>typeof s==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(s)&&!["__proto__","constructor","prototype"].includes(s);
const missing=()=>{throw Error("Réserves natives Dune indisponibles. Utilise les compteurs manuels.");};

export function nativePools(){
  try{
    if(!keys.every(k=>game.settings.settings?.has(NATIVE+"."+k)))return null;
    const balances=Object.fromEntries(keys.map(k=>[k,game.settings.get(NATIVE,k)]));
    return whole(balances.momentum,0,MAX_MOMENTUM)&&whole(balances.threat)?balances:null;
  }catch{return null;}
}
const leader=()=>game.users.activeGM??game.users.contents?.filter(u=>u.isGM&&u.active).sort((a,b)=>a.id.localeCompare(b.id))[0];
export const poolAutomationAvailable=()=>Boolean(nativePools()&&(game.user.isGM||leader()));

// Explicit free dice are outside the purchase ladder. A talent discount
// on a purchased die is a separate manual adjustment (e.g. first die free).
export function diceCost(count,free=0,discount=0){
  if(!whole(count,1,5)||!whole(free,0,Math.max(0,count-2)))throw Error("Nombre de dés gratuits invalide.");
  const bought=Math.max(0,count-2-free),base=bought*(bought+1)/2;
  if(!whole(discount,0,base))throw Error("Réduction de coût invalide.");
  return base-discount;
}
export function purchasePlan({count,free=0,discount=0,personal=0,shared=0},actorType,balances,personalBalance=0){
  const total=diceCost(count,free,discount);
  if(!whole(personal,0,total)||!whole(shared,0,total-personal)||personal>personalBalance)throw Error("Financement des dés invalide ou réserve personnelle insuffisante.");
  if(actorType===NPC){
    if(shared||personal)throw Error("Les PNJ utilisent la Menace pour acheter des dés.");
    if(total>balances.threat)throw Error("Menace insuffisante.");
    return {total,personal:0,shared:0,threat:total,delta:{momentum:0,threat:total?-total:0}};
  }
  if(actorType!==PC)throw Error("Type de personnage non pris en charge.");
  if(shared>balances.momentum)throw Error("Impulsion commune insuffisante. Revois le financement.");
  const threat=total-personal-shared;
  return {total,personal,shared,threat,delta:{momentum:shared?-shared:0,threat}};
}
export function settlementPlan(surplus,spent,actorType,balances){
  if(!whole(surplus,0,10)||!whole(spent,0,surplus)||![PC,NPC].includes(actorType))throw Error("Dépense immédiate invalide.");
  const remaining=surplus-spent;
  const banked=actorType===NPC?remaining:Math.min(remaining,MAX_MOMENTUM-balances.momentum);
  return {spent,banked,lost:remaining-banked,delta:{momentum:actorType===PC?banked:0,threat:actorType===NPC?banked:0}};
}
export function complicationPlan(actorType,balances){
  if(actorType===NPC){if(balances.threat<2)throw Error("Menace insuffisante.");return {momentum:0,threat:-2};}
  if(actorType!==PC)throw Error("Type invalide.");
  return {momentum:0,threat:2};
}
function requirePools(){return nativePools()??missing();}

// The leader serializes transfers, so DuneNexus dialogs cannot each spend
// the same points. Native manual tracker edits remain outside this queue.
let queue=Promise.resolve();
function enqueue(fn){
  const next=queue.then(fn);queue=next.catch(()=>{});return next;
}
export const queuePoolChange=enqueue;
export const settlementLocked=m=>Boolean(flag(m,"poolSettlement")||!blinded(m)&&receiptFor("settle-"+m.id));
export async function applyPoolDelta(delta){
  const before=requirePools(),after={momentum:before.momentum+delta.momentum,threat:before.threat+delta.threat};
  if(!whole(after.momentum,0,MAX_MOMENTUM)||!whole(after.threat))throw Error("Solde insuffisant ou plafond dépassé.");
  const written=[];
  try{
    for(const k of keys){
      if(!delta[k])continue;
      if(requirePools()[k]!==before[k])throw Error("Un compteur a changé. Réessaie.");
      await game.settings.set(NATIVE,k,after[k]);written.push(k);
    }
  }catch(e){
    // If a write partially succeeds, restore only our own values; never
    // overwrite a later manual adjustment. Uncertain failures stay blocked.
    for(const k of written.reverse()){
      try{if(requirePools()[k]===after[k])await game.settings.set(NATIVE,k,before[k]);}catch(rollback){console.error(ID,"Restauration du compteur impossible",rollback);}
    }
    throw e;
  }
  return after;
}
// World ledger is GM-writable. A client cannot invent a purchase receipt to
// refund points, or replay a previously processed operation after reconnect.
const ledger=()=>game.settings.get(ID,LEDGER)??{};
const receiptFor=id=>ledger()[id];
async function writeReceipt(id,value){
  await game.settings.set(ID,LEDGER,{...ledger(),[id]:value});
}
const op=(user,id)=>user.getFlag?.(ID,OPS)?.[id];
const putOp=(user,id,value)=>user.update({["flags."+ID+"."+OPS+"."+id]:value});
const poolMeta=m=>m?.getFlag?.(ID,"poolRoll");
const meta=m=>m?.getFlag?.(ID,"driveUse");
const flag=(m,k)=>m?.getFlag?.(ID,k);
const authorId=m=>messageAuthor(m)?.id;
const blinded=m=>m?.blind===true||meta(m)?.requestVisibility==="blind";
function canRead(m,user){
  if(user.isGM)return true;
  if(blinded(m)||m.visible===false)return false;
  return !m.whisper?.length||m.whisper.includes(user.id)||authorId(m)===user.id;
}
async function ownedActor(user,request){
  const actor=request.actorUuid&&typeof globalThis.fromUuid==="function"?await fromUuid(request.actorUuid):game.actors.get(request.actorId);
  if(!actor||actor.id!==request.actorId||![PC,NPC].includes(actor.type)||(!user.isGM&&(actor.type!==PC||!actor.testUserPermission?.(user,globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER??3))))throw Error("Action non autorisée pour ce personnage.");
  return actor;
}
function rollInfo(m){
  const p=poolMeta(m),d=meta(m);
  if(!p||p.version!==1||!d||!["atelier","demande"].includes(d.source)||m.speaker?.actor!==d.actorId||![PC,NPC].includes(d.actorType))return null;
  const difficulty=parseDifficulty(d.difficulty);
  if(difficulty===null||!whole(d.successes,0,10)||!whole(d.complications,0,5))return null;
  const outcome=resolveTest(d.successes,difficulty);
  return {p,d,surplus:outcome.surplus,complications:d.complications};
}
async function execute(user,id,req){
  if(!isLeader())throw Error("MJ principal indisponible.");
  const balances=requirePools();
  if(req.kind==="purchase"){
    const actor=await ownedActor(user,req);
    const personal=req.personal?getReserves(actor).find(r=>r.id===req.reserveId&&r.id!==req.grantId)?.value??0:0;
    const plan=purchasePlan(req,actor.type,balances,personal);
    if(receiptFor(id))throw Error("Achat déjà traité ou à vérifier.");
    const receipt={userId:user.id,kind:"purchase",status:"processing",delta:plan.delta,actorId:actor.id,total:plan.total};
    await writeReceipt(id,receipt);
    try{
      await applyPoolDelta(plan.delta);
      await writeReceipt(id,{...receipt,status:"done"});
    }catch(e){throw new PoolUncertainError("Achat non confirmé. Vérifie les compteurs avec le MJ.");}
    return {kind:"purchase",delta:plan.delta,actorId:actor.id,total:plan.total};
  }
  if(req.kind==="refund"){
    if(!safeId(req.purchaseId))throw Error("Référence invalide.");
    const receipt=receiptFor(req.purchaseId);
    if(receipt?.status!=="done"||receipt.kind!=="purchase"||receipt.userId!==user.id)throw Error("Achat absent ou déjà remboursé.");
    if(game.messages.contents.some(m=>poolMeta(m)?.purchaseId===req.purchaseId&&authorId(m)===user.id))throw Error("Le jet a déjà été publié.");
    const delta=receipt.delta;
    if(!whole(-delta.momentum,0,6)||!whole(Math.abs(delta.threat),0,6))throw Error("Achat invalide.");
    // Refuse to guess how to reconcile a changed native balance.
    const reverse={momentum:-delta.momentum,threat:-delta.threat};
    if(!whole(balances.momentum+reverse.momentum,0,6)||!whole(balances.threat+reverse.threat))throw Error("Remboursement impossible automatiquement : vérifie les compteurs avec le MJ.");
    await writeReceipt(req.purchaseId,{...receipt,status:"refunding"});
    try{
      await applyPoolDelta(reverse);
      await writeReceipt(req.purchaseId,{...receipt,status:"refunded"});
    }catch(e){throw new PoolUncertainError("Remboursement non confirmé. Vérifie les compteurs avec le MJ.");}
    return {kind:"refund"};
  }
  if(!safeId(req.messageId))throw Error("Message invalide.");
  const m=getMessage(req.messageId),info=rollInfo(m);
  if(!info||!canRead(m,user))throw Error("Jet inaccessible.");
  const {p,d,surplus,complications}=info;
  if(req.kind==="settle"){
    if(!user.isGM&&(authorId(m)!==user.id||d.actorType!==PC))throw Error("Validation réservée à l’auteur ou au MJ.");
    if(req.revision!==undefined&&req.revision!==(flag(m,"rollConditions")?.revision??0))throw Error("Le MJ a modifié la difficulté. Vérifie le nouveau surplus.");
    if(!p.bank||!surplus||flag(m,"poolSettlement"))throw Error("Ce surplus n’est pas à mettre en réserve ou a déjà été traité.");
    const plan=settlementPlan(surplus,req.spent,d.actorType,balances);
    // Persist a guard before crediting the native world setting. A crash
    // between documents blocks retry, rather than awarding points twice.
    const lock="settle-"+m.id;
    if(!blinded(m)&&receiptFor(lock))throw Error("Surplus déjà traité ou à vérifier.");
    // Do not put secret results in the publicly readable world ledger.
    if(!blinded(m))await writeReceipt(lock,{kind:"settle",status:"processing"});
    try{
      await m.setFlag(ID,"poolSettlement",{status:"processing"});
      await applyPoolDelta(plan.delta);
      await m.setFlag(ID,"poolSettlement",{status:"done",spent:plan.spent,banked:plan.banked,lost:plan.lost});
      if(!blinded(m))await writeReceipt(lock,{kind:"settle",status:"done"});
    }catch(e){throw new PoolUncertainError("Validation non confirmée. Vérifie les compteurs avec le MJ.");}
    return {kind:"settle"};
  }
  if(req.kind==="complication"){
    if(!user.isGM)throw Error("Conversion des complications réservée au MJ.");
    const current=flag(m,"poolComplications")??{converted:0};
    if(current.status==="processing"||!whole(current.converted,0,complications)||current.converted===complications)throw Error("Aucune complication disponible ou conversion en cours.");
    const delta=complicationPlan(d.actorType,balances);
    try{
      await m.setFlag(ID,"poolComplications",{status:"processing",converted:current.converted});
      await applyPoolDelta(delta);
      await m.setFlag(ID,"poolComplications",{status:"done",converted:current.converted+1});
    }catch(e){throw new PoolUncertainError("Conversion non confirmée. Vérifie les compteurs avec le MJ.");}
    return {kind:"complication"};
  }
  throw Error("Action inconnue.");
}

// User flags are authenticated by Foundry's document ownership, unlike an
// arbitrary client socket payload. No RPC ChatMessage is posted. Receipts
// contain no secret dice or surplus; those stay in their original message.
export function processPoolOperations(user,changedBy){
  if(!isLeader()||!user?.getFlag||!user?.update||changedBy&&changedBy!==user.id&& !game.users.get(changedBy)?.isGM)return Promise.resolve();
  const requests=user.getFlag(ID,OPS)??{};
  return Promise.all(Object.entries(requests).filter(([id,o])=>safeId(id)&&o?.status==="requested").map(([id])=>enqueue(async()=>{
    const record=op(user,id);
    if(record?.status!=="requested"||!isLeader())return;
    if(!whole(record.expires)||record.expires<Date.now()||record.expires>Date.now()+60000){
      await putOp(user,id,{status:"rejected",error:"Demande expirée. Rouvre le jet."});return;
    }
    // A processing receipt is deliberately never replayed after reconnect.
    await putOp(user,id,{...record,status:"processing"});
    let result;
    try{result=await execute(user,id,record.request??{});}
    catch(e){
      await putOp(user,id,{status:e instanceof PoolUncertainError?"uncertain":"rejected",error:String(e?.message??e).slice(0,250)});
      return;
    }
    await putOp(user,id,{status:"done",result});
  })));
}
export function resumePoolOperations(){
  if(!isLeader())return;
  for(const user of game.users.contents??[])processPoolOperations(user).catch(error);
}
const pause=ms=>new Promise(r=>setTimeout(r,ms));
export class PoolUncertainError extends Error{}
export async function submitPoolOperation(request){
  if(!poolAutomationAvailable())throw Error("MJ actif ou réserves natives indisponibles.");
  const user=game.user,id=globalThis.crypto?.randomUUID?.().replaceAll("-","")??foundry.utils.randomID(24);
  if(!safeId(id))throw Error("Identifiant invalide.");
  // GM-only decisions (including blind outcomes) never transit user flags.
  if(user.isGM&&["settle","complication"].includes(request.kind)){
    if(!isLeader())throw Error("Action réservée au MJ principal.");
    return {id,...await enqueue(()=>execute(user,id,request))};
  }
  if(!user.update||!user.getFlag)throw Error("Échange avec le MJ indisponible.");
  try{
    await putOp(user,id,{status:"requested",expires:Date.now()+25000,request});
    if(isLeader())await processPoolOperations(user,user.id);
  }catch{throw new PoolUncertainError("Échange avec le MJ non confirmé. Vérifie les compteurs avant de relancer.");}
  const deadline=Date.now()+27000;
  while(Date.now()<deadline){
    const receipt=op(user,id);
    if(receipt?.status==="done")return {id,...receipt.result};
    if(receipt?.status==="rejected")throw Error(receipt.error);
    if(receipt?.status==="uncertain")throw new PoolUncertainError(receipt.error);
    await pause(125);
  }
  throw new PoolUncertainError("Le MJ n’a pas confirmé le mouvement. Vérifie les compteurs avant de relancer.");
}

export function poolRollData({purchaseId=null,bank=true,automatic=true}={}){
  return {version:1,bank:Boolean(bank),automatic:Boolean(automatic),...(purchaseId?{purchaseId}:{})};
}

// Render the existing message, never publish a second result. The flag is
// the persistent source of truth; rereads and reconnects cannot re-credit.
export function renderPoolCard(message,html){
  const info=rollInfo(message),root=html.querySelector?.(".da-pool-settlement");
  if(!root||!info||!canRead(message,game.user))return;
  const {p,d,surplus,complications}=info;
  const revision=flag(message,"rollConditions")?.revision??0;
  const gm=game.user.isGM,npc=d.actorType===NPC,owner=gm?isLeader():authorId(message)===game.user.id&&!npc;
  const target=npc?"Menace":"Impulsion commune",settlement=flag(message,"poolSettlement"),comp=flag(message,"poolComplications")??{converted:0},converted=whole(comp.converted,0,complications)?comp.converted:0;
  const balances=nativePools(),available=poolAutomationAvailable(),interactive=owner&&available;
  let markup="";
  if(p.bank&&surplus){
    if(settlement?.status==="done"&&[settlement.spent,settlement.banked,settlement.lost].every(v=>whole(v,0,surplus))){
      markup+=`<div class="da-pool-title">Surplus traité</div><div>Utilisé : ${settlement.spent} · ${target} : +${settlement.banked}${settlement.lost?" · Perdu : "+settlement.lost:""}</div>`;
    }else if(settlement||!blinded(message)&&receiptFor("settle-"+message.id)){
      markup+='<div class="da-pool-title">Validation non confirmée — vérifier les compteurs avec le MJ.</div>';
    }else{
      markup+=`<div class="da-pool-title">Impulsion générée : +${surplus}</div>`;
      if(interactive){
        const preview=settlementPlan(surplus,0,d.actorType,balances);
        markup+=`<label class="da-pool-spend">Dépense immédiate <input type="number" min="0" max="${surplus}" step="1" value="0" data-da-spent aria-label="Impulsion dépensée immédiatement"></label>
          <div data-da-bank-preview>${target} : +${preview.banked}${preview.lost?" · Hors plafond : "+preview.lost:""}</div><button type="button" data-da-settle>Valider le surplus</button>`;
      }else markup+='<div>En attente de validation.</div>';
    }
  }else if(!p.bank&&surplus){markup+='<div class="da-chat-muted">Surplus hors réserve commune : gestion spécifique.</div>';}
  if(complications){
    markup+=`<div class="da-pool-comp">Complications : ${complications} · converties : ${converted}</div>`;
    if(comp.status==="processing")markup+='<div>Conversion non confirmée — vérifier les compteurs.</div>';
    else if(gm&&isLeader()&&available&&converted<complications)markup+=`<button type="button" data-da-convert ${npc&&balances.threat<2?"disabled":""}>${npc?"Annuler (−2 Menace)":"Convertir (+2 Menace)"}</button>`;
  }
  root.innerHTML=markup;
  const spent=root.querySelector?.("[data-da-spent]"),preview=root.querySelector?.("[data-da-bank-preview]"),settle=root.querySelector?.("[data-da-settle]"),convert=root.querySelector?.("[data-da-convert]");
  spent?.addEventListener("input",()=>{
    if(!preview)return;
    const value=Number(spent.value),current=nativePools();
    if(!current||!whole(value,0,surplus)){preview.textContent="Dépense invalide.";return;}
    const plan=settlementPlan(surplus,value,d.actorType,current);
    preview.textContent=target+" : +"+plan.banked+(plan.lost?" · Hors plafond : "+plan.lost:"");
  });
  const click=(button,request)=>button?.addEventListener("click",async e=>{
    e.preventDefault();e.stopPropagation();
    if(button.disabled)return;button.disabled=true;
    try{await submitPoolOperation({messageId:message.id,...request()});if(root.isConnected)renderPoolCard(getMessage(message.id)??message,html);}
    catch(e){warn(e.message);if(!(e instanceof PoolUncertainError))button.disabled=false;}
  });
  click(settle,()=>({kind:"settle",revision,spent:Number(spent.value)}));
  click(convert,()=>({kind:"complication"}));
}

// Funding UI: personal reserve and shared amount are explicit, with Threat
// as the displayed remainder only. Revalidate live balances on submission.
export function fundingMarkup(actor,balances){
  const npc=actor.type===NPC;
  return `<fieldset class="da-pool-funding" data-da-funding>
    <legend>Achat de dés</legend>
    <div class="da-pool-total" data-da-funding-total>Coût : 0 · ${npc?"Menace : "+balances.threat:"Impulsion commune : "+balances.momentum+"/6"}</div>
    ${npc?"":'<label>Impulsion commune utilisée <input type="number" name="sharedCost" min="0" max="6" step="1" value="0"></label>'}
    <details><summary>Options de talent / jet spécial</summary>
      <label>Dés gratuits (hors achat) <input type="number" name="freeDice" min="0" max="3" step="1" value="0"></label>
      <label>Réduction du coût (talent) <input type="number" name="discount" min="0" max="6" step="1" value="0"></label>
      <label class="da-check"><input type="checkbox" name="manualFunding"> Financement géré manuellement</label>
      <label class="da-check"><input type="checkbox" name="manualSurplus"> Surplus géré manuellement (défense, assistance, talent…)</label>
    </details>
  </fieldset>`;
}
export function bindFunding(root,actor,spendable,initialBalances){
  const panel=root.querySelector?.("[data-da-funding]");
  if(!panel||panel.dataset.daBound)return;
  panel.dataset.daBound="1";
  const get=n=>root.querySelector?.('[name="'+n+'"]'),total=panel.querySelector("[data-da-funding-total]");
  const dice=get("dice"),free=get("freeDice"),discount=get("discount"),personal=get("cost"),reserve=get("reserve"),shared=get("sharedCost"),manual=get("manualFunding");
  const clamp=(v,max)=>Math.max(0,Math.min(Math.trunc(Number(v)||0),max));
  let sharedEdited=false;
  const update=event=>{
    if(event?.target===shared)sharedEdited=true;
    if(event?.target===dice||event?.target===free||event?.target===discount||event?.target===reserve||event?.target===personal)sharedEdited=false;
    const balances=nativePools()??initialBalances,count=Number(dice.value);
    free.max=String(Math.max(0,count-2));free.value=String(clamp(free.value,Number(free.max)));
    const full=diceCost(count,Number(free.value));discount.max=String(full);discount.value=String(clamp(discount.value,full));
    const cost=diceCost(count,Number(free.value),Number(discount.value));
    if(manual.checked){if(shared)shared.disabled=true;total.textContent="Compteurs manuels — aucune dépense commune automatique.";if(personal){personal.max="999";personal.disabled=false;}return;}
    if(personal){
      personal.disabled=actor.type===NPC;
      personal.max=String(Math.min(cost,spendable.find(r=>r.id===reserve?.value)?.value??0));
      personal.value=String(clamp(personal.value,Number(personal.max)));
    }
    if(shared){shared.disabled=false;shared.max=String(Math.min(balances.momentum,cost-Number(personal?.value??0)));
      shared.value=sharedEdited?String(clamp(shared.value,Number(shared.max))):shared.max;}
    const amount=actor.type===NPC?cost:cost-Number(personal?.value??0)-Number(shared?.value??0);
    total.textContent="Coût : "+cost+" · "+(actor.type===NPC?"Menace dépensée : −"+amount+" / "+balances.threat:"Impulsion commune : −"+Number(shared?.value??0)+" / "+balances.momentum+" · Menace générée : +"+amount);
  };
  root.addEventListener("input",update);root.addEventListener("change",update);update();
}
