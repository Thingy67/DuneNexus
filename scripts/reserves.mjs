import {ID,integer} from "./model.mjs";

// A curated catalogue of talents that actually hold points outside the group
// pool. Ordinary bonus Momentum (spent on the current test) is not a reserve.
const COMPENDIUM="dune-atelier-compendium-fr";
const RULES=[
  {key:"battle-master",names:["Maître de bataille","Battle Master","Battlemaster","Master of Battle"],
    sourceId:"20ceaa88d4b780f7",name:"Maître de bataille",
    note:"Impulsion personnelle du conflit en cours. Remettre à zéro à la fin du conflit.",
    skill:"Battle",difficulty:1}
];
const normalize=s=>String(s??"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
// The catalogue is static; normalize aliases and construct compendium IDs
// once, not every time a character renders or makes a roll.
const indexedRules=RULES.map(rule=>({
  rule,
  names:new Set(rule.names.map(normalize)),
  sources:new Set([
    `Compendium.${COMPENDIUM}.talents-supplements-fr.Item.${rule.sourceId}`,
    `Compendium.${COMPENDIUM}.talents-supplements-fr.${rule.sourceId}`
  ])
}));
const ruleAliases=new Map(indexedRules.map(({rule,names})=>[rule,names]));
const matchesName=(rule,name)=>ruleAliases.get(rule).has(normalize(name));
function matchTalent(item){
  if(item?.type!=="talent"||!item.id)return null;
  const source=item._stats?.compendiumSource??item.flags?.core?.sourceId??"";
  const names=[item.name,item.system?.name,item.flags?.[COMPENDIUM]?.originalName].map(normalize);
  return indexedRules.find(entry=>names.some(name=>entry.names.has(name))||entry.sources.has(source))?.rule??null;
}

// A reserve is projected from the actor's current embedded talents on *every*
// read. Zero-balance rows need no database write; observer views never mutate
// the actor. A changed point balance is stored in the existing reserves flag.
// An automatic entry is bound to an embedded item: deleting it hides the
// entry immediately, and importing a fresh copy does not resurrect old points.
export function getReserves(actor){
  const raw=actor.getFlag(ID,"reserves");
  const stored=Array.isArray(raw)?raw.filter(r=>r?.id&&typeof r.name==="string").map(r=>({
    id:String(r.id),name:r.name,value:integer(r.value),note:String(r.note??""),
    ...(typeof r.talentId==="string"&&r.talentId?{talentId:r.talentId}:{})
  })):[];
  const manual=stored.filter(r=>!r.talentId), auto=[];
  // Preserve the first stored entry for each talent (including legacy data),
  // rather than searching the complete list repeatedly.
  const linkedByTalent=new Map();
  for(const reserve of stored){
    if(reserve.talentId&&!linkedByTalent.has(reserve.talentId))linkedByTalent.set(reserve.talentId,reserve);
  }
  // One reserve per talent rule even if it has been imported twice.
  const detected=new Map();
  for(const item of actor.items??[]){
    const rule=matchTalent(item);if(!rule)continue;
    const existing=detected.get(rule.key);
    if(!existing||(!linkedByTalent.has(existing.item.id)&&linkedByTalent.has(item.id)))detected.set(rule.key,{item,rule});
  }
  for(const {item,rule} of detected.values()){
    const linked=linkedByTalent.get(item.id);
    // Reuse a single existing manual reserve with the same unambiguous name
    // instead of displaying a duplicate. Preserve its balance and note.
    const candidates=manual.filter(r=>matchesName(rule,r.name));
    const legacy=!linked&&candidates.length===1?candidates[0]:null;
    const base=linked??legacy;
    if(legacy)manual.splice(manual.indexOf(legacy),1);
    auto.push({id:base?.id??"talent-"+item.id,name:item.name||rule.name,value:base?.value??0,
      note:base?.note||rule.note,talentId:item.id,automatic:true,
      grantSkill:rule.skill,grantDifficulty:rule.difficulty});
  }
  return [...auto,...manual];
}

// Strip computed properties from persisted objects. Keep orphaned, previously
// linked entries out of the list: they cannot be spent after the talent is lost.
export function reserveData(entries){
  return entries.map(({id,name,value,note,talentId})=>({id,name,value:integer(value),note:String(note??""),...(talentId?{talentId}:{})}));
}
