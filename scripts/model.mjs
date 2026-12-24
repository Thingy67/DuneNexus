export const ID = "dune-atelier";
export const PC = "Player Character";
export const NPC = "Non-Player Character";
export const SUPPORT = "Supporting Character";
export const HOUSE = "House";
export const HOUSE_ROLES = {
  Ruler:"Seigneur",Consort:"Consort",Heir:"Héritier",Advisor:"Conseiller",
  "Chief Physician":"Premier médecin",Councillor:"Chambellan",Envoy:"Émissaire",
  Marshall:"Connétable",Scholar:"Érudit",Spymaster:"Maître-espion",
  Swordmaster:"Maître d’armes",Treasurer:"Argentier",Warmaster:"Maître de guerre"
};
export const DRIVES = ["Duty","Faith","Justice","Power","Truth"];
export const LABELS = {
  Battle:"Combat", Communicate:"Communication", Discipline:"Discipline",
  Move:"Mouvement", Understand:"Compréhension", Duty:"Devoir", Faith:"Foi",
  Justice:"Justice", Power:"Pouvoir", Truth:"Vérité", Challenge:"Défi",
  Glory:"Gloire", Indulgence:"Indulgence", Hate:"Haine", Honor:"Honneur", Love:"Amour"
};
export const label = key => LABELS[key] ?? String(key);
export function integer(value, fallback=0, min=0, max=99999) {
  const n = Number(value);
  return value == null || value === "" || !Number.isFinite(n) ? fallback :
    Math.max(min, Math.min(max, Math.trunc(n)));
}
export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
export function tally(events, keys=DRIVES) {
  const counts = Object.fromEntries([...new Set([...keys,...events.map(e=>e.drive)])].map(k=>[k,0]));
  for (const e of events) counts[e.drive]++;
  const total = events.length;
  const max = Math.max(0,...Object.values(counts));
  return {total, counts, leaders:Object.keys(counts).filter(k=>max>0 && counts[k]===max),
    values:Object.entries(counts).map(([key,count])=>({key,label:label(key),count,pct:total?100*count/total:0}))};
}
export function group(events, field, roster=[]) {
  const groups = new Map(roster.map(x=>[x.id,{id:x.id,name:x.name,events:[]}]));
  for(const e of events) {
    const id = field==="user" ? e.userId : e.actorId;
    const name=field==="user" ? e.userName : e.actorName;
    if(!groups.has(id)) groups.set(id,{id,name,events:[]});
    groups.get(id).events.push(e);
  }
  // All rows use the same motivation columns. Derive them once, not once per
  // character (or user), including custom motivations and zero-count rows.
  const keys=[...new Set([...DRIVES,...events.map(e=>e.drive)])];
  return [...groups.values()]
    .map(g=>({...g,...tally(g.events,keys)}))
    .sort((a,b)=>a.name.localeCompare(b.name,"fr"));
}
export function mergeEvents(state, entries) {
  const ids=new Set((state.events??[]).map(e=>e.id));
  const events=[...(state.events??[])];
  for(const e of entries) {
    if(!e?.id || !e.drive || !e.actorId || !e.userId || !Number.isFinite(e.time) || e.time < (state.since??0) || ids.has(e.id)) continue;
    ids.add(e.id); events.push(e);
  }
  // Most captured rolls arrive in chronological order. Preserve stable sorting
  // for late imports, legacy archives and equal timestamps.
  const sorted=events.every((e,i)=>Number.isFinite(e.time)&&(i===0||events[i-1].time<=e.time));
  if(!sorted)events.sort((a,b)=>a.time-b.time);
  return {...state,events};
}
export function results(dice,target,focus=1,complication=20) {
  return dice.map(value=>({value,success:value<=focus?2:value<=target?1:0,complication:value>=complication}));
}
// A new session is detected from a strictly greater than 48-hour gap between recorded jets.
export const SESSION_GAP=48*60*60*1000;
export function sessionStarts(state) {
  const times=(state.events??[]).map(e=>e.time).filter(t=>Number.isFinite(t)&&t>=0);
  // A restored or legacy archive may be unordered. The ordinary append path
  // is already sorted, so avoid an unnecessary sort on every dashboard draw.
  if(!times.every((t,i)=>i===0||times[i-1]<=t))times.sort((a,b)=>a-b);
  const starts=[];
  for(let i=0;i<times.length;i++)if(i===0||times[i]-times[i-1]>SESSION_GAP)starts.push(times[i]);
  return starts;
}
export function normalizeSessions(state) {
  // Ignore obsolete manual session boundaries. Jets, cutoff and other fields are kept.
  const {sessionStarts:_legacy,...rest}=state;
  return rest;
}
export function sessionNumber(state,time,starts=sessionStarts(state)) {
  if(!starts.length)return 0;
  // Find the last boundary at or before the timestamp. Like the previous
  // backwards scan, a date earlier than the first boundary remains session 1.
  let low=0,high=starts.length-1;
  while(low<high){
    const mid=Math.ceil((low+high)/2);
    if(time<starts[mid])high=mid-1;
    else low=mid;
  }
  return low+1;
}
export function sessionEvents(state,selection="all",starts=null) {
  const events=state.events??[];
  if(selection==="all")return events;
  const n=Number(selection);
  if(!Number.isInteger(n)||n<1)return events;
  starts??=sessionStarts(state);
  if(n>=starts.length)return events;
  return events.filter(e=>e.time>=starts[starts.length-n]);
}

// D0 is valid. Empty/malformed input is not silently interpreted as D0.
export function parseDifficulty(value) {
  if(value===null||value===undefined||String(value).trim()===""||!/^\d+$/.test(String(value).trim()))return null;
  const n=Number(value);
  return Number.isInteger(n)&&n>=0&&n<=10?n:null;
}
export function resolveTest(successes,difficulty) {
  const d=parseDifficulty(difficulty);
  if(d===null)throw new Error("Difficulté invalide.");
  return {difficulty:d,success:successes>=d,surplus:Math.max(0,successes-d),missing:Math.max(0,d-successes)};
}


// Keep the original internal values ("public" / "gm") for old requests.
// "blind" is the Foundry-style result visible only to GM users.
export function normalizeRequestVisibility(value) {
  return value==="gm"||value==="blind"?value:"public";
}
export function requestVisibilityLabel(value) {
  return {public:"Public — tout le groupe",gm:"Privé — joueur et MJ",blind:"Caché — MJ uniquement"}[normalizeRequestVisibility(value)];
}
