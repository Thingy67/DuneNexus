// World archive and backup writes share a single queue. Only the active GM
// may persist this archive; captured rolls survive transient write failures.
import {ID,PC,mergeEvents,parseDifficulty,normalizeSessions} from "./model.mjs";
import {makeStatsBackup,parseStatsBackup,mergeStatsBackup,MAX_BACKUP_BYTES} from "./backup.mjs";
import {messageAuthor} from "./chat.mjs";
let queue=Promise.resolve();
const defaultState=()=>({since:0,events:[]});
function state(){
  const raw=game.settings.get(ID,"history");
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return defaultState();
  // A missing archive is a legitimate restore target; never require an old
  // history object to exist before accepting a backup.
  return {...raw,since:Number.isFinite(raw.since)&&raw.since>=0?raw.since:0,events:Array.isArray(raw.events)?raw.events:[]};
}
function isLeader(){
  if(!game.user.isGM)return false;
  const leader=game.users.activeGM??game.users.filter(u=>u.isGM&&u.active).sort((a,b)=>a.id.localeCompare(b.id))[0];
  return leader?.id===game.user.id||!leader;
}
function eventFromMessage(m){
  const meta=m.getFlag(ID,"driveUse");
  if(!meta?.actorId||meta.actorType!==PC||typeof meta.drive!=="string"||!meta.drive||meta.drive.length>120)return null;
  if(!m.speaker?.actor||m.speaker.actor!==meta.actorId)return null;
  const user=messageAuthor(m);
  const a=game.actors.get(meta.actorId);
  return {id:m.id,time:Number(m.timestamp),userId:user?.id??"unknown",userName:user?.name??"Inconnu",
    actorId:meta.actorId,actorName:String(a?.name??meta.actorName??"Personnage"),drive:meta.drive,skill:String(meta.skill??""),source:meta.source==="natif"?"natif":meta.source==="demande"?"demande":"atelier",
    difficulty:parseDifficulty(meta.difficulty),successes:Number.isInteger(meta.successes)?meta.successes:null,
    outcome:meta.outcome==="success"?"Réussite":meta.outcome==="failure"?"Échec":"",requestId:meta.requestId??null};
}
// The authoritative writer is the active GM. Capture new/deleted chat messages
// synchronously before entering the write queue; even an immediate chat clear
// cannot remove a roll already observed by this client. Retain unsaved records
// on a transient database failure and retry on the next sync.
const pendingHistory=new Map();
function enqueueHistory(task){
  const job=queue.then(task);
  queue=job.catch(()=>{}); // a failed write must not poison later writes
  return job;
}
function syncHistory(message=null){
  if(!isLeader())return Promise.resolve();
  if(message){
    const event=eventFromMessage(message);
    if(event)pendingHistory.set(event.id,event);
  }
  return enqueueHistory(async()=>{
    if(!isLeader())return;
    const before=state(),captured=[...pendingHistory.values()];
    // Recorded IDs are immutable in the archive. Skip rebuilding their event
    // projections (actor lookups, metadata and string normalization) during
    // every replay. The pending copy still wins over a duplicate live message.
    const knownIds=new Set(before.events.map(event=>event.id));
    const live=[];
    for(const message of game.messages.contents){
      if(knownIds.has(message.id))continue;
      const event=eventFromMessage(message);
      if(event)live.push(event);
    }
    const after=normalizeSessions(mergeEvents(before,[...captured,...live]));
    if(after.events.length!==before.events.length||Object.hasOwn(before,"sessionStarts"))await game.settings.set(ID,"history",after);
    // Only delete the entries included in this successful write. Any events
    // observed while awaiting the database stay pending for the next job.
    for(const e of captured)if(pendingHistory.get(e.id)===e)pendingHistory.delete(e.id);
  });
}
function requireBackupGM(){
  if(!game.user?.isGM||!isLeader())throw new Error("Sauvegarde réservée au MJ actif principal.");
}
async function exportStatsBackup(){
  requireBackupGM();
  await syncHistory();requireBackupGM();
  const backup=makeStatsBackup(state(),{worldId:game.world?.id??"",worldTitle:game.world?.title??"",
    moduleVersion:game.modules?.get(ID)?.version??"",date:new Date()});
  const data=JSON.stringify(backup,null,2);
  // Confirm that the download can be restored by our own parser.
  parseStatsBackup(data);
  if(new TextEncoder().encode(data).length>MAX_BACKUP_BYTES)throw new Error("Sauvegarde trop volumineuse pour être réimportée.");
  const date=backup.createdAt.replace(/[:.]/g,"-");
  const name="Dune_Atelier_Stats_"+date+".json";
  foundry.utils.saveDataToFile(data,"application/json",name);
  return backup.history.events.length;
}
async function importStatsBackup(backup){
  requireBackupGM();
  await syncHistory();
  return enqueueHistory(async()=>{
    requireBackupGM();
    const current=state(),result=mergeStatsBackup(current,backup);
    if(result.added||Object.hasOwn(current,"sessionStarts"))await game.settings.set(ID,"history",result.history);
    return result;
  });
}

export {defaultState,state,isLeader,eventFromMessage,syncHistory,requireBackupGM,exportStatsBackup,importStatsBackup};
