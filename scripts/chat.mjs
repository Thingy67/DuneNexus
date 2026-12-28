// Construction of safe chat cards and the optional native Dune roller bridge.
import {ID,PC,label,integer,esc} from "./model.mjs";
import {rollConditions} from "./conditions.mjs";
import {error} from "./foundry-ui.mjs";
// A shared item card is public, even when sent by a GM. Never include secret
// sections, private notes, live HTML, or executable content from the item.
function sharedText(value){
  const text=String(value??"");
  if(!text)return "";
  const body=new DOMParser().parseFromString(text,"text/html").body;
  for(const node of body.querySelectorAll?.(".secret, [hidden], script, style, template")??[])node.remove();
  for(const node of body.querySelectorAll?.("p, div, li, br, h1, h2, h3, h4, blockquote, tr")??[])node.after("\n");
  return (body.textContent??"").replace(/\r\n?/g,"\n").replace(/[^\S\n]+/g," ").replace(/ *\n */g,"\n").replace(/\n{3,}/g,"\n\n").trim();
}
// Snapshot the chosen drive's public statement in the roll message itself.
// Native HTML title is plain text (not an HTML tooltip) and survives reloading
// the chat without requiring access to the actor sheet on another client.
function driveChatLabel(actor,drive){
  const name=label(drive),statement=sharedText(actor?.system?.Drives?.[drive]?.statement);
  if(!statement)return {html:esc(name),hasStatement:false};
  return {html:`<span class="da-drive-conviction" tabindex="0" title="${esc(statement)}" aria-label="${esc(name+": "+statement)}">${esc(name)}</span>`,hasStatement:true};
}
function itemChatCard(item){
  const s=item.system??{},kind={talent:"Talent",asset:"Atout",trait:"Trait",enemy:"Ennemi",domain:"Domaine"}[item.type]??"Élément";
  const meta=[],details=[];
  const addMeta=(title,value)=>{const txt=sharedText(value);if(txt)meta.push(`<div><strong>${title} :</strong> ${esc(txt)}</div>`);};
  // Details are sanitized exactly once, then compared as public plain text.
  const addDetail=(title,txt)=>{if(txt)details.push(`<section class="da-chat-item-section"><strong>${title}</strong><p>${esc(txt)}</p></section>`);};
  if(item.type==="talent"){
    addMeta("Faction",s.faction);
    if(s.forSkill&&s.skill)addMeta("Compétence",label(s.skill));
    if(s.forDrive&&s.drive)addMeta("Motivation",label(s.drive));
    const rule=sharedText(s.rule),description=sharedText(s.description);
    addDetail("Effet",rule);
    if(description!==rule)addDetail("Description",description);
  }else if(item.type==="asset"){
    addMeta("Qualité",integer(s.quality));
    if(s.temporary)meta.push("<div>Temporaire</div>");
    addMeta("Mots-clés",s.keywords);
    const description=sharedText(s.description),usage=sharedText(s.as);
    addDetail("Description",description);
    if(usage!==description)addDetail("Utilisation",usage);
  }
  if(!details.length&&["talent","asset"].includes(item.type))details.push('<p class="da-chat-muted da-chat-item-empty">Aucune description renseignée.</p>');
  return `<div class="da-chat da-chat-item"><div class="da-chat-muted">${kind}</div><div class="da-chat-title">${esc(item.name)}</div>${meta.length?`<div class="da-chat-item-meta">${meta.join("")}</div>`:""}${details.join("")}</div>`;
}

function rollMeta(actor,skill,drive,source) {
  return {actorId:actor.id,actorName:actor.name,actorType:actor.type,skill,drive,source};
}
async function createRollMessage(actor,rolls,content,flavor,meta,request=null,poolRoll=null,conditions=rollConditions(actor,meta)) {
  let data={speaker:ChatMessage.getSpeaker({actor}),content,flavor,rolls,sound:"sounds/dice.wav",
    flags:{[ID]:{driveUse:meta,...(conditions?{rollConditions:conditions}:{}),...(poolRoll?{poolRoll}:{})}}};
  if(request){
    // Native Foundry v14 blind visibility also applies to a message with
    // custom result HTML (including a determination-only roll).
    data.blind=request.visibility==="blind";
    const gms=[...new Set([request.gmId,...game.users.contents.filter(u=>u.isGM).map(u=>u.id)])];
    data.whisper=data.blind?gms:request.visibility==="gm"?[...new Set([game.user.id,...gms])]:[];
    if(data.blind)data.flags[ID].driveUse={...meta,requestVisibility:"blind"};
  }else{
    const mode=game.settings.get("core","messageMode");
    if(mode && mode!=="public")data=ChatMessage.applyMode(data,mode)??data;
  }
  return ChatMessage.create(data);
}
// Defense in depth: never display the custom result card to a non-GM,
// even if a chat renderer does not automatically redact our HTML. This does
// not change the stored message or the GM's result.
function redactHiddenRequestResult(message,html){
  const meta=message.getFlag?.(ID,"driveUse");
  if(game.user.isGM||(!meta?.requestId&&!message.getFlag?.(ID,"poolRoll")&&!message.getFlag?.(ID,"rollConditions"))||!(meta?.requestVisibility==="blind"||message.blind===true))return false;
  const body=html.querySelector?.(".message-content")??html;
  body.textContent="Jet caché transmis au MJ.";
  return true;
}
// A separate native receiver is used for each roll, so concurrent dice do not share metadata.
function integrateNativeRoller(Roller) {
  if(typeof Roller?.ui!=="function" || typeof Roller?.prototype?.performTest!=="function")return false;
  const uiOriginal=Roller.ui, testOriginal=Roller.prototype.performTest;
  let active=null;
  Roller.prototype.performTest=function(...args){
    const actor=args[5], context=active;
    if(!context||actor?.id!==context.actorId||actor?.type!==PC)return testOriginal.apply(this,args);
    const receiver=Object.create(this);
    receiver.sendToChat=(content,roll,a,flavor)=>{
      const drive=driveChatLabel(a,context.drive);
      // The native renderer is system-owned. Keep its HTML and original flavor
      // intact and include a compact motivation label only when it has a statement.
      const nativeContent=drive.hasStatement?`<div class="da-native-drive">Motivation : ${drive.html}</div>${content}`:content;
      return createRollMessage(a,[roll],nativeContent,flavor||esc(label(context.skill)+" · "+label(context.drive)),context).catch(error);
    };
    return testOriginal.apply(receiver,args);
  };
  Roller.ui=async function(forActor,...rest) {
    const d=await uiOriginal.call(this,forActor,...rest);
    const btn=d?.options?.buttons?.find?.(b=>b.action==="roll");
    if(!btn||typeof btn.callback!=="function")return d;
    const original=btn.callback;
    const actor=forActor??canvas?.tokens?.controlled?.[0]?.actor??game.user.character;
    btn.callback=function(event,button,dialogInstance){
      const f=button.form;
      const skill=f?.querySelector('input[name="skill"]:checked')?.dataset.skill;
      const drive=f?.querySelector('input[name="drive"]:checked')?.id?.replace(/^dice-pool-drive-/,"");
      const previous=active;
      active=actor?.type===PC && actor.system.Skills?.[skill] && actor.system.Drives?.[drive] ?
        rollMeta(actor,skill,drive,"natif"):null;
      try{return original.call(this,event,button,dialogInstance);}finally{active=previous;}
    };
    return d;
  };
  return true;
}
const getMessage=id=>game.messages.get?.(id)??game.messages.contents.find(m=>m.id===id);
const messageAuthor=m=>m?.author??(typeof m?.user==="string"?game.users.get(m.user):m?.user);

// Live status shared by the public API and observatory.
export let nativeTracked=false;
export async function initializeNativeTracking(){
  try{
    const mod=await import(new URL("../../../systems/dune/modules/dice/roll.js",import.meta.url).href);
    nativeTracked=integrateNativeRoller(mod.DuneRoll);
  }catch(e){console.warn(ID,"Intégration du lanceur natif indisponible ; les jets Atelier restent suivis.",e);}
}

export {driveChatLabel,itemChatCard,rollMeta,createRollMessage,redactHiddenRequestResult,integrateNativeRoller,getMessage,messageAuthor};
