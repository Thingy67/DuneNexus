import {mergeEvents,normalizeSessions} from "./model.mjs";

export const BACKUP_FORMAT="dune-atelier-statistiques";
export const BACKUP_VERSION=1;
export const MAX_BACKUP_BYTES=64*1024*1024;
const obj=o=>o&&typeof o==="object"&&!Array.isArray(o);
const validString=(v,max=512)=>typeof v==="string"&&v.trim().length>0&&v.length<=max;
const optString=(v,fallback,max=512)=>v==null||v===""?fallback:validString(v,max)?v:null;
const validTime=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=8.64e15;
const validInteger=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;

function backupEvent(e,index){
  const fail=()=>{throw new Error("Jet invalide dans la sauvegarde (entrée "+(index+1)+").");};
  if(!obj(e)||!validString(e.id,256)||!validString(e.actorId,256)||!validString(e.userId,256)||
     !validString(e.drive,120)||!validTime(e.time))fail();
  const actorName=optString(e.actorName,"Personnage",1024),userName=optString(e.userName,"Inconnu",1024),skill=optString(e.skill,"",120);
  if(actorName===null||userName===null||skill===null)fail();
  const source=e.source??"atelier",outcome=e.outcome??"",difficulty=e.difficulty??null,successes=e.successes??null,requestId=e.requestId??null;
  if(!["atelier","demande","natif"].includes(source)||!["","Réussite","Échec"].includes(outcome)||
     (difficulty!==null&&!validInteger(difficulty,0,10))||(successes!==null&&!validInteger(successes,0,99999))||
     (requestId!==null&&!validString(requestId,256)))fail();
  // Copy only the statistics fields; no document update paths or arbitrary flags.
  return {id:e.id,time:e.time,userId:e.userId,userName,actorId:e.actorId,actorName,drive:e.drive,skill,source,difficulty,successes,outcome,requestId};
}

export function makeStatsBackup(history,{worldId="",worldTitle="",moduleVersion="",date=new Date()}={}){
  return {
    format:BACKUP_FORMAT,version:BACKUP_VERSION,createdAt:date.toISOString(),
    world:{id:String(worldId),title:String(worldTitle)},moduleVersion:String(moduleVersion),
    history:{since:history.since??0,events:history.events??[]}
  };
}

export function parseStatsBackup(text){
  if(typeof text!=="string"||text.length>MAX_BACKUP_BYTES)throw new Error("Fichier de sauvegarde trop volumineux.");
  let data;
  try{data=JSON.parse(text.replace(/^\uFEFF/,""));}catch{throw new Error("Le fichier n’est pas un JSON valide.");}
  if(!obj(data)||data.format!==BACKUP_FORMAT||data.version!==BACKUP_VERSION)throw new Error("Format de sauvegarde Atelier Dune incompatible.");
  if(!obj(data.history)||!Array.isArray(data.history.events)||!validTime(data.history.since??0))
    throw new Error("Historique de sauvegarde invalide.");
  if(!obj(data.world)||typeof data.world.id!=="string"||data.world.id.length>256||
     typeof data.world.title!=="string"||data.world.title.length>1024)throw new Error("Identité du monde invalide.");
  if(typeof data.createdAt!=="string"||!Number.isFinite(Date.parse(data.createdAt)))throw new Error("Date de sauvegarde invalide.");
  const events=data.history.events.map(backupEvent);
  return {format:BACKUP_FORMAT,version:BACKUP_VERSION,createdAt:data.createdAt,
    world:{id:data.world.id,title:data.world.title},history:{since:data.history.since??0,events}};
}

export function mergeStatsBackup(current,backup){
  const before=current.events??[];
  // A deliberate restore may contain older rows than the old automatic chat
  // replay cutoff. Restore them explicitly, but leave that cutoff unchanged.
  // Existing IDs win; importing an older backup never overwrites newer data.
  const combined=mergeEvents({...current,since:0},backup.history.events);
  const history=normalizeSessions({...combined,since:current.since??0});
  return {history,added:history.events.length-before.length,duplicates:backup.history.events.length-(history.events.length-before.length)};
}
