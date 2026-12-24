// Read-only projection of history and current roll requests for the GM.
import {PC,DRIVES,label,tally,group,sessionStarts,sessionNumber,sessionEvents} from "./model.mjs";
import {PATH,api,run,error} from "./foundry-ui.mjs";
import {nativeTracked} from "./chat.mjs";
import {state,syncHistory} from "./history.mjs";
import {openRequestDialog,activeRequests} from "./requests.mjs";
let statsApp;
class Dashboard extends api.HandlebarsApplicationMixin(api.ApplicationV2){
  static DEFAULT_OPTIONS={id:"dune-atelier-dashboard",classes:["dune-atelier","da-window"],position:{width:980,height:730},
    window:{title:"Dune · Observatoire des motivations",resizable:true},
    actions:{
      daRequest:run(function(){return openRequestDialog();}),
      daRefresh:run(async function(){await syncHistory();this.render();}),
    }};
  static PARTS={body:{template:PATH+"/templates/dashboard.hbs"}};
  character="all";session="all";recentExpanded=false;
  filtered(history=null,starts=null){
    if(!game.user.isGM)return [];
    let events=sessionEvents(history??state(),this.session,starts);
    if(this.character!=="all")events=events.filter(e=>e.actorId===this.character);
    return events;
  }
  async _prepareContext(){
    if(!game.user.isGM)return {denied:true};
    // Use one archive snapshot and one set of boundaries throughout this draw.
    const history=state(),starts=sessionStarts(history),all=history.events??[],events=this.filtered(history,starts);
    const playerActors=game.actors.contents.filter(a=>a.type===PC);
    const actors=playerActors.map(a=>({id:a.id,name:a.name}));
    const choices=(rows,selected)=>{
      const map=new Map(rows.map(r=>[r.id,r.name]));
      for(const e of all)map.set(e.actorId,e.actorName);
      return [...map.entries()].sort((a,b)=>a[1].localeCompare(b[1],"fr")).map(([id,name])=>({id,name,selected:id===selected}));
    };
    const keys=[...new Set([...DRIVES,...all.map(e=>e.drive),...playerActors.flatMap(a=>Object.keys(a.system.Drives??{}))])];
    const totals=tally(events,keys);
    const fmt=v=>Math.round(v*10)/10;
    const characterRows=roster=>group(events,"actor",roster).map(r=>({name:r.name,total:r.total,
      cells:keys.map(k=>({count:r.counts[k]??0,leader:r.leaders.includes(k)})),
      top:r.leaders.map(label).join(" / ")||"—"}));
    return {total:totals.total,top:totals.leaders.map(label).join(" / ")||"—",
      scope:starts.length?"Dernière session détectée : "+starts.length+" · "+starts.length+" session(s) enregistrée(s)":"Aucune session détectée",
      nativeTracked,requests:activeRequests(),charts:totals.values.map(v=>({...v,pct:fmt(v.pct),leader:totals.leaders.includes(v.key)})),
      columns:keys.map(label),
      characters:characterRows(this.character==="all"?actors:actors.filter(x=>x.id===this.character)),
      characterOptions:choices(actors,this.character),
      sessionOptions:[["all","Toutes les sessions"],["1","Dernière session"],...Array.from({length:Math.max(0,starts.length-1)},(_,i)=>[String(i+2),(i+2)+" dernières sessions"])].map(([id,name])=>({id,name,selected:this.session===id})),
      allActors:this.character==="all",recentExpanded:this.recentExpanded,
      recent:events.slice(-50).reverse().map(({userId,userName,...e})=>({...e,sessionLabel:"Session "+sessionNumber(history,e.time,starts),date:new Date(e.time).toLocaleDateString("fr-FR",{day:"2-digit",month:"2-digit",year:"numeric"}),driveLabel:label(e.drive),skillLabel:label(e.skill),difficultyLabel:e.difficulty==null?"—":"D"+e.difficulty,successLabel:e.successes==null?"—":e.successes,resultLabel:e.outcome||"—"}))};
  }
  _onRender(context,options){
    super._onRender(context,options);
    if(game.user.isGM)statsApp=this;
    const recentPanel=this.element.querySelector?.(".da-recent-tests");
    recentPanel?.addEventListener("toggle",()=>{this.recentExpanded=recentPanel.open;});
    this.element.querySelectorAll("[data-filter]").forEach(el=>el.addEventListener("change",()=>{
      this[el.dataset.filter]=el.value;this.render();
    }));
  }
}
function openStats(){
  if(!game.user.isGM)return ui.notifications.warn("Réservé au MJ.");
  syncHistory().catch(error);statsApp??=new Dashboard();
  if(!statsApp.rendered)statsApp.recentExpanded=false;
  return statsApp.render(true);
}

export function refreshDashboard(){if(statsApp?.rendered)statsApp.render();}

export {Dashboard,openStats};
