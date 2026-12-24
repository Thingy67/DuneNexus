// NPC profile and legacy notes are projected from the native actor and
// Atelier flags. Rendering alone never migrates or writes actor data.
import {ID,NPC,integer} from "./model.mjs";
import {flag,actorDrives,plain,owns} from "./foundry-ui.mjs";
// Native Dune documents keep their existing scores. The Atelier classification
// and minor NPC's single principle are separate, non-destructive actor flags.
const NPC_CATEGORIES=[["","Non classé"],["minor","Mineur"],["notable","Notable"],["major","Majeur"]];
const MINOR_DRIVE="AtelierMinorPrinciple";
const npcProfile=a=>{
  if(a.type!==NPC)return {category:"",minor:false,principle:4};
  const stored=flag(a,"npcProfile",{}),category=NPC_CATEGORIES.some(([key])=>key===stored?.category)?stored.category:"";
  const values=actorDrives(a).map(([,d])=>Number(d.value));
  // Preserve a previously consistent native value, otherwise use the minimum
  // legal principle until the GM sets the appropriate value.
  const uniform=values.length&&values.every(v=>Number.isInteger(v)&&v===values[0]&&v>=4&&v<=8)?values[0]:4;
  return {category,minor:category==="minor",principle:integer(stored?.principle,uniform,4,8)};
};
const npcNotes=a=>{
  const current=a.getFlag(ID,"npcNotes");
  if(typeof current==="string")return current;
  // Old RP remains on the original actor. Present it once as a starting point,
  // without writing or deleting anything when the sheet opens.
  const old=flag(a,"rpNotes",{}),bio=plain(a.system.details?.biography?.value);
  return [bio, ...[["appearance","Apparence"],["personality","Personnalité"],["history","Origines & passé"],["relations","Relations & contacts"],["notes","Notes"]].map(([key,title])=>old?.[key]?title+" : "+old[key]:"")].filter(Boolean).join("\n\n");
};
async function changeNPCField(a,field,value){
  if(a.type!==NPC||!game.user?.isGM||!owns(a))return;
  if(field==="notes")return a.setFlag(ID,"npcNotes",String(value??""));
  const profile=npcProfile(a);
  if(field==="category"){
    if(!NPC_CATEGORIES.some(([key])=>key===value))return;
    if(profile.category!==value)await a.setFlag(ID,"npcProfile",{category:value,principle:profile.principle});
  }else if(field==="principle"&&profile.minor){
    const number=Number(value);
    if(!String(value).trim()||!Number.isInteger(number)||number<4||number>8)return;
    if(number!==profile.principle)await a.setFlag(ID,"npcProfile",{category:profile.category,principle:number});
  }
}

export {NPC_CATEGORIES,MINOR_DRIVE,npcProfile,npcNotes,changeNPCField};
