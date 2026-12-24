import test from "node:test";
import assert from "node:assert/strict";
import {makeStatsBackup,parseStatsBackup,mergeStatsBackup} from "../scripts/backup.mjs";
import {sessionStarts} from "../scripts/model.mjs";
const event=(id,time,drive="Duty")=>({id,time,drive,actorId:"pc",userId:"p",actorName:"Finn",userName:"Joueur",skill:"Battle",source:"atelier",difficulty:2,successes:3,outcome:"Réussite",requestId:null});
const t=Date.UTC(2026,11,1);
const backup=(events, since=0)=>makeStatsBackup({events,since},{worldId:"dune-world",worldTitle:"Maison",moduleVersion:"0.4.11",date:new Date(t)});

test("complete backup round trip retains all roll metadata and automatic sessions",()=>{
 const events=[event("a",t),event("b",t+7*86400000,"Faith")];
 const imported=parseStatsBackup("\uFEFF"+JSON.stringify(backup(events)));
 assert.deepEqual(imported.history.events,events);
 const restored=mergeStatsBackup({since:0,events:[]},imported);
 assert.deepEqual(restored.history.events,events);
 assert.equal(restored.added,2);assert.equal(restored.duplicates,0);
 assert.equal(sessionStarts(restored.history).length,2);
});

test("non-destructive merge preserves current rows and legacy replay cutoff while restoring older backup events",()=>{
 const old=event("old",t),newer=event("new",t+7*86400000,"Truth"),current={since:t+1,events:[newer],untouched:true};
 const imported=parseStatsBackup(JSON.stringify(backup([old,{...newer,drive:"Faith"},old])));
 const result=mergeStatsBackup(current,imported);
 assert.deepEqual(result.history.events,[old,newer]);
 assert.equal(result.history.since,t+1);assert.equal(result.history.untouched,true);
 assert.equal(result.added,1);assert.equal(result.duplicates,2);
 const repeat=mergeStatsBackup(result.history,imported);assert.equal(repeat.added,0);assert.equal(repeat.duplicates,3);
 assert.deepEqual(current.events,[newer]); // pure; no in-place change
});

test("invalid or wrong-version JSON is rejected in full before any merge",()=>{
 assert.throws(()=>parseStatsBackup("not JSON"),/JSON valide/);
 assert.throws(()=>parseStatsBackup("{}"),/incompatible/);
 assert.throws(()=>parseStatsBackup(JSON.stringify({...backup([]),version:999})),/incompatible/);
 for(const invalid of [{...event("bad",t),time:"when"}, {...event("bad",t),actorId:""}, {...event("bad",t),difficulty:22}, {...event("bad",t),outcome:"other"}]){
   assert.throws(()=>parseStatsBackup(JSON.stringify(backup([event("good",t),invalid]))),/entrée 2/);
 }
});

test("restore ignores unrecognized properties rather than applying arbitrary data paths",()=>{
 const raw=JSON.stringify(backup([{...event("a",t),flags:{"dune-atelier":{reserves:[{value:999}]}},invented:"bad"}]));
 const data=parseStatsBackup(raw);
 assert.deepEqual(data.history.events,[event("a",t)]);
});
