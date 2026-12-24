// Persistent requests are ChatMessages; these helpers validate their author,
// recipient and response. Only transient in-flight/answered guards live here.
import {ID,PC,parseDifficulty,normalizeRequestVisibility} from "./model.mjs";
import {actorSkills,actorDrives,owns,warn} from "./foundry-ui.mjs";
import {getMessage,messageAuthor} from "./chat.mjs";
const requestBusy=new Set(), completedRequests=new Set();
const requestKey=(id,userId=game.user.id)=>JSON.stringify([id,userId]);
function eligibleActors(user){
  const level=globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OWNER??3;
  const valid=a=>a?.type===PC && actorSkills(a).length>0 && actorDrives(a).length>0 &&
    Boolean(a.testUserPermission?.(user,level));
  return game.actors.contents.filter(valid).sort((a,b)=>a.name.localeCompare(b.name,"fr"));
}
function requestRoster(){
  return game.users.contents.filter(u=>!u.isGM).map(user=>{
    const actors=eligibleActors(user);
    // Prefer Foundry's assigned character. Never silently choose between
    // multiple unassigned owned PCs: this could send the roll to the wrong sheet.
    const assignedId=typeof user.character==="string"?user.character:user.character?.id;
    const actor=actors.find(a=>a.id===assignedId)??(actors.length===1?actors[0]:null);
    const reason=actor?"":actors.length?"Plusieurs PJ : associer un personnage au joueur":"Aucun PJ propriétaire";
    return {user,actors,actor,reason};
  }).sort((a,b)=>Number(!a.actor)-Number(!b.actor)||(a.actor?.name??"").localeCompare(b.actor?.name??"","fr")||a.user.id.localeCompare(b.user.id));
}
function requestFromMessage(message){
  const raw=message?.getFlag?.(ID,"rollRequest"), author=messageAuthor(message);
  const difficulty=parseDifficulty(raw?.difficulty);
  if(!raw||raw.version!==1||!author?.isGM||difficulty===null||!Array.isArray(raw.targets)||!message.id)return null;
  const targets=raw.targets.filter(t=>typeof t?.userId==="string"&&typeof t?.actorId==="string");
  if(!targets.length)return null;
  return {id:message.id,gmId:author.id,difficulty,targets,skill:typeof raw.skill==="string"?raw.skill:"",
    note:String(raw.note??"").slice(0,300),visibility:normalizeRequestVisibility(raw.visibility),cancelled:raw.cancelled===true};
}
// A single direct lookup remains ideal for individual submissions. Bulk
// summaries build a short-lived index instead of scanning the chat for each
// recipient. First matching response wins, just as Array.find did before.
function responseIdentity(message){
  const flags=message.getFlag?.(ID,"driveUse");
  if(typeof flags?.requestId!=="string"||message.speaker?.actor!==flags.actorId)return null;
  return [flags.requestId,messageAuthor(message)?.id,flags.actorId];
}
function requestResult(requestId,userId,actorId){
  return game.messages.contents.find(message=>{
    const flags=message.getFlag?.(ID,"driveUse");
    return flags?.requestId===requestId&&flags.actorId===actorId&&
      messageAuthor(message)?.id===userId&&message.speaker?.actor===actorId;
  });
}
function requestResultLookup(messages=game.messages.contents){
  const byRecipient=new Map();
  for(const message of messages){
    const identity=responseIdentity(message);
    if(!identity||!identity.every(value=>typeof value==="string"))continue;
    const key=JSON.stringify(identity);
    if(!byRecipient.has(key))byRecipient.set(key,message);
  }
  return (requestId,userId,actorId)=>byRecipient.get(JSON.stringify([requestId,userId,actorId]));
}
function requestTarget(message,userId=game.user.id){
  const req=requestFromMessage(message);
  if(!req||req.cancelled||message.visible===false)return null;
  const target=req.targets.find(t=>t.userId===userId);
  return target?{request:req,target}:null;
}
function hasResponded(requestId,userId,actorId){
  if(completedRequests.has(requestKey(requestId,userId))||requestResult(requestId,userId,actorId))return true;
  return userId===game.user.id&&game.user.getFlag?.(ID,"hiddenRequestReceipts")?.[requestId]===actorId;
}
async function rememberHiddenResponse(requestId,actorId){
  // The actual result remains a blind ChatMessage. Store only a receipt on
  // the responding User, never dice, successes or a verdict.
  if(typeof game.user.update==="function"){
    try{await game.user.update({["flags."+ID+".hiddenRequestReceipts."+requestId]:actorId});}
    catch(e){console.warn(ID,"Impossible de mémoriser le reçu du jet caché",e);}
  }
}
function validResponse(requestId,actor,{notify=true}={}){
  const match=requestTarget(getMessage(requestId));
  if(!match||match.target.actorId!==actor.id||!owns(actor)||actor.type!==PC){
    if(notify)warn("Cette demande n’est plus disponible pour ce personnage.");return null;
  }
  if(hasResponded(requestId,game.user.id,actor.id)){
    if(notify)warn("Tu as déjà répondu à cette demande.");return null;
  }
  return match.request;
}

export {requestBusy,completedRequests,requestKey,requestRoster,requestFromMessage,requestResult,requestResultLookup,requestTarget,validResponse,hasResponded,rememberHiddenResponse};
