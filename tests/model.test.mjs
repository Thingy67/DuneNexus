import test from "node:test";
import assert from "node:assert/strict";
import {tally,group,mergeEvents,results,integer,esc,parseDifficulty,resolveTest,sessionStarts,normalizeSessions,sessionNumber,sessionEvents,SESSION_GAP} from "../scripts/model.mjs";
const event=(id,drive,userId="u",actorId="a",time=100)=>({id,drive,userId,userName:userId,actorId,actorName:actorId,time,skill:"Battle",source:"atelier"});
test("drives remain independent, including identical counts and custom drives",()=>{
  const r=tally([event("1","Duty"),event("2","Faith"),event("3","Honor")]);
  assert.equal(r.total,3); assert.equal(r.counts.Duty,1); assert.equal(r.counts.Faith,1);assert.equal(r.counts.Honor,1);
  assert.deepEqual(r.leaders,["Duty","Faith","Honor"]);assert.equal(r.counts.Power,0);
});
test("no leader if empty",()=>assert.deepEqual(tally([]).leaders,[]));
test("group by users and characters separately, keep zero rows",()=>{
  const events=[event("1","Duty","p","a"),event("2","Duty","q","a"),event("3","Truth","p","b")];
  const users=group(events,"user",[{id:"z",name:"z"}]);
  assert.equal(users.find(x=>x.id==="p").total,2);
  assert.equal(users.find(x=>x.id==="q").total,1);
  assert.equal(users.find(x=>x.id==="z").total,0);
  assert.equal(group(events,"actor").find(x=>x.id==="a").total,2);
});
test("history replay is idempotent and reset cutoff applies",()=>{
  let h=mergeEvents({since:100,events:[]},[event("1","Duty"),event("1","Duty"),event("old","Faith","u","a",99)]);
  assert.equal(h.events.length,1);
  h=mergeEvents(h,[event("1","Duty"),event("2","Truth","u","a",101)]);
  assert.equal(h.events.length,2);
  assert.deepEqual(mergeEvents({since:102,events:[]},h.events).events,[]);
});
test("d20: critical, success, failure and simultaneous complication",()=>{
  assert.deepEqual(results([1,4,10,12,16,20],16,4,16).map(r=>[r.success,r.complication]),
    [[2,false],[2,false],[1,false],[1,false],[1,true],[0,true]]);
});
test("automatic sessions use strictly more than 48 hours between consecutive rolls",()=>{
  const gap=SESSION_GAP;
  const h={since:0,sessionStarts:[0,1,2],events:[
    event("a","Duty","p","a",100),event("b","Faith","p","a",100+gap),
    event("c","Power","p","a",100+gap*2+1),event("d","Truth","p","a",100+gap*2+1+60*60*1000)
  ]};
  assert.deepEqual(sessionStarts(h),[100,100+gap*2+1]);
  assert.equal(sessionNumber(h,100+gap),1);
  assert.equal(sessionNumber(h,100+gap*2+1),2);
  assert.deepEqual(sessionEvents(h,"1").map(e=>e.id),["c","d"]);
  assert.deepEqual(sessionEvents(h,"2").map(e=>e.id),["a","b","c","d"]);
  assert.deepEqual(normalizeSessions(h).events,h.events);assert.ok(!("sessionStarts" in normalizeSessions(h)));
  assert.deepEqual(sessionStarts({events:[]}),[]);
});
test("weekly sessions, midnight, out-of-order late messages and reload preserve real groups",()=>{
  const day=86400000,t0=Date.UTC(2026,0,1,23,55);
  let h={since:0,events:[event("third","Power","p","a",t0+14*day),event("first","Duty","p","a",t0),event("second","Faith","p","a",t0+7*day)]};
  h=mergeEvents(h,[event("midnight","Justice","p","a",t0+600000),event("second-late","Truth","p","a",t0+7*day+30000)]);
  assert.deepEqual(sessionStarts(h),[t0,t0+7*day,t0+14*day]);
  assert.equal(sessionEvents(h,"1").length,1);assert.equal(sessionEvents(h,"2").length,3);assert.equal(sessionEvents(h,"3").length,5);
  assert.deepEqual(sessionStarts(JSON.parse(JSON.stringify(h))),sessionStarts(h));
  let bridge={since:0,events:[event("before","Duty","p","a",100),event("after","Faith","p","a",100+3*day)]};
  assert.equal(sessionStarts(bridge).length,2);
  bridge=mergeEvents(bridge,[event("late","Power","p","a",100+1.5*day)]);
  assert.equal(sessionStarts(bridge).length,1);
});
test("bounded counters and HTML escaping",()=>{
  assert.equal(integer(-1),0);assert.equal(integer(100,0,0,8),8);assert.equal(integer("abc",4),4);
  assert.equal(esc('<script>"&'),"&lt;script&gt;&quot;&amp;");
});

test("difficulty parser and resolution: D0, D10, equality, surplus, deficit, malformed values",()=>{
  for(const [v,n] of [[0,0],["0",0],["10",10],[" 2 ",2],[undefined,null],[null,null],["",null],[" ",null],["-1",null],["3.5",null],["11",null],["1e0",null],[true,null]])assert.equal(parseDifficulty(v),n);
  assert.deepEqual(resolveTest(0,0),{difficulty:0,success:true,surplus:0,missing:0});
  assert.deepEqual(resolveTest(3,3),{difficulty:3,success:true,surplus:0,missing:0});
  assert.deepEqual(resolveTest(4,2),{difficulty:2,success:true,surplus:2,missing:0});
  assert.deepEqual(resolveTest(1,3),{difficulty:3,success:false,surplus:0,missing:2});
  assert.throws(()=>resolveTest(2,null),/Difficulté/);
});

test("session lookup agrees with the previous backwards scan across a long archive",()=>{
  const h={events:Array.from({length:400},(_,i)=>event(String(i),"Duty","p","a",100+i*(SESSION_GAP+1)))};
  const starts=sessionStarts(h);
  const oldNumber=time=>{
    let index=starts.length-1;
    while(index>0&&time<starts[index])index--;
    return index+1;
  };
  for(const time of [0,NaN,Infinity,...starts.flatMap(t=>[t-1,t,t+1])]){
    assert.equal(sessionNumber(h,time,starts),oldNumber(time));
  }
  for(const selection of ["all","1","2","200","400","401","invalid"]){
    assert.deepEqual(sessionEvents(h,selection,starts),sessionEvents(h,selection));
  }
  assert.equal(sessionNumber({events:[]},123),0);
});

test("chronological append and fallback sort preserve stable ordering and custom motivation columns",()=>{
  const h={since:0,events:[event("a","Duty","p","a",100),event("b","Honor","p","a",100)]};
  const next=mergeEvents(h,[event("c","Faith","q","b",101),event("d","Honor","q","b",100),event("e","Truth","p","a",50)]);
  assert.deepEqual(next.events.map(e=>e.id),["e","a","b","d","c"]);
  assert.deepEqual(mergeEvents(next,[event("f","Duty","p","a",102)]).events.map(e=>e.id),["e","a","b","d","c","f"]);
  const rows=group(next.events,"actor",[{id:"z",name:"z"}]);
  assert.equal(rows.find(r=>r.id==="a").counts.Honor,1);
  assert.equal(rows.find(r=>r.id==="b").counts.Honor,1);
  assert.equal(rows.find(r=>r.id==="z").counts.Honor,0);
});
