// The native role name remains the interoperable fallback. The optional module
// flag records the stable identity of a PJ, or that a role is an ad-hoc NPC.
// Merely opening a legacy sheet never changes its data.
import {ID,PC,HOUSE_ROLES} from "./model.mjs";

export const ROLE_FLAG="houseRoleAssignments";
export const NPC_NAME="Personnage non joueur";
export const roleSafe=k=>typeof k==="string"&&k!==""&&!k.includes(".")&&!["__proto__","prototype","constructor"].includes(k);
const clean=value=>String(value??"").trim();
const nameKey=value=>clean(value).normalize("NFC").toLocaleLowerCase("fr");
export function readablePCs(actors,user){
  return Array.from(actors??[]).filter(a=>a?.type===PC&&a.id&&
    (user?.isGM||a.testUserPermission?.(user,"LIMITED")===true))
    .sort((a,b)=>a.name.localeCompare(b.name,"fr")||a.id.localeCompare(b.id));
}
export function houseRoles(house,pcs=[]){
  const flags=house.getFlag?.(ID,ROLE_FLAG)??{};
  const native=house.system.Roles??{};
  const byID=new Map(pcs.map(a=>[a.id,a]));
  return [...new Set([...Object.keys(HOUSE_ROLES),...Object.keys(native)])].filter(roleSafe).map(key=>{
    const legacy=clean(native[key]?.name);
    const candidate=Object.hasOwn(flags,key)?flags[key]:null;
    const saved=candidate&&clean(candidate.nativeName)===legacy?candidate:null;
    let actor=null,mode="vacant",npcName="",unavailable=false;
    if(saved?.kind==="pc"){
      actor=byID.get(saved.actorId);
      mode=actor?"pc":"npc";
      unavailable=!actor;
      npcName=actor?"":legacy;
    }else if(saved?.kind==="npc"){
      mode="npc";
      npcName=legacy===NPC_NAME?"":legacy;
    }else if(saved?.kind!=="vacant"&&legacy){
      // A unique existing name is a safe legacy match; ambiguous or unmatched
      // names remain literal NPC names, including custom and deleted characters.
      const matches=pcs.filter(a=>nameKey(a.name)===nameKey(legacy));
      if(matches.length===1){mode="pc";actor=matches[0];}
      else {mode="npc";npcName=legacy===NPC_NAME?"":legacy;}
    }
    const selected=actor?"pc:"+actor.id:mode;
    const name=actor?.name??(mode==="npc"?npcName||NPC_NAME:"");
    return {key,label:HOUSE_ROLES[key]??key,path:"system.Roles."+key+".name",
      name,npcName,occupied:mode!=="vacant",isNPC:mode==="npc",isPC:mode==="pc",
      isVacant:mode==="vacant",unavailable,actorId:actor?.id??"",portrait:actor?.img??"",
      options:[{value:"vacant",label:"Non attribué"},{value:"npc",label:NPC_NAME},
        ...pcs.map(a=>({value:"pc:"+a.id,label:a.name}))].map(o=>({...o,selected:o.value===selected}))};
  });
}
export function roleUpdate(house,key,field,value,pcs){
  if(!roleSafe(key))return null;
  const current=houseRoles(house,pcs).find(r=>r.key===key);
  if(!current)return null;
  let assignment,name;
  if(field==="name"){
    if(!current.isNPC)return null;
    assignment={kind:"npc"};name=clean(value)||NPC_NAME;
  }else if(field==="choice"){
    if(value==="vacant"){assignment={kind:"vacant"};name="";}
    else if(value==="npc"){assignment={kind:"npc"};name=current.isNPC?current.npcName||NPC_NAME:NPC_NAME;}
    else if(typeof value==="string"&&value.startsWith("pc:")){
      const actor=pcs.find(a=>a.id===value.slice(3));
      if(!actor)return null;
      assignment={kind:"pc",actorId:actor.id};name=actor.name;
    }else return null;
  }else return null;
  // Single document update: native fallback and link cannot drift apart on
  // explicit edits. Each role has its own flag path for independent edits.
  return {[current.path]:name,["flags."+ID+"."+ROLE_FLAG+"."+key]:{...assignment,nativeName:clean(name)}};
}
