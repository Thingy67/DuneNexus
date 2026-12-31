// Composition root: Foundry registrations, event routing and backward-compatible
// public exports. All game logic lives in named modules (see docs/ARCHITECTURE.md).
import {initConditions} from "./conditions.mjs";
import {renderConditions} from "./condition-chat.mjs";
import {ID,PC,NPC,HOUSE} from "./model.mjs";
import {apps,run,error} from "./foundry-ui.mjs";
import {AtelierSheet,NPCSheet} from "./character-sheet.mjs";
import {HouseSheet,refreshHouseRosters} from "./house-sheet.mjs";
import {StatsBackup} from "./backup-window.mjs";
import {Dashboard,openStats,refreshDashboard} from "./dashboard.mjs";
import {openRoll} from "./rolls.mjs";
import {processPoolOperations,resumePoolOperations,renderPoolCard} from "./pools.mjs";
import {nativeTracked,initializeNativeTracking,integrateNativeRoller,redactHiddenRequestResult} from "./chat.mjs";
import {defaultState,isLeader,syncHistory,eventFromMessage,exportStatsBackup,importStatsBackup} from "./history.mjs";
import {requestTarget,requestResult,requestFromMessage,requestRoster,hasResponded} from "./request-state.mjs";
import {openRequestDialog,openRequestedRoll,openRequestMonitor,activeRequests,refreshRequestMonitors,renderRequestCard} from "./requests.mjs";

const GM_CONTROL="duneAtelierGM";
async function restoreTokenControls(){
  // Let the native scene-control click finish before switching its group.
  await new Promise(resolve=>setTimeout(resolve,0));
  try{
    if(typeof ui.controls?.activate==="function")
      await ui.controls.activate({control:"tokens",tool:"select"});
  }catch(e){console.warn(ID,"Retour aux contrôles de tokens impossible",e);}
}
function addGMControls(controls){
  if(!controls||Array.isArray(controls))return; // Foundry v14 uses a keyed record.
  if(game.system?.id!=="dune"||!game.user?.isGM){delete controls[GM_CONTROL];return;}
  const order=Math.max(-1,...Object.entries(controls).filter(([id])=>id!==GM_CONTROL)
    .map(([,control])=>Number(control?.order)).filter(Number.isFinite))+1;
  const restricted=fn=>run(async()=>{
    if(game.system?.id!=="dune"||!game.user?.isGM)return;
    try{return await fn();}
    finally{await restoreTokenControls();}
  });
  controls[GM_CONTROL]={
    name:GM_CONTROL,title:"MJ Control",icon:"fa-solid dune-atelier-sandworm",order,visible:true,
    tools:{
      request:{name:"request",title:"Demande de jet",icon:"fa-solid fa-dice-d20",order:0,button:true,visible:true,onChange:restricted(openRequestDialog)},
      stats:{name:"stats",title:"Stats",icon:"fa-solid fa-chart-bar",order:1,button:true,visible:true,onChange:restricted(openStats)}
    }
  };
}
initConditions();
Hooks.on("getSceneControlButtons",addGMControls);
Hooks.on("createActor",actor=>{if(game.system.id==="dune")refreshHouseRosters(actor);});
Hooks.on("updateActor",(actor,changes)=>{if(game.system.id==="dune")refreshHouseRosters(actor,changes);});
Hooks.on("deleteActor",actor=>{if(game.system.id==="dune")refreshHouseRosters(actor);});
Hooks.once("init",()=>{
  if(game.system.id!=="dune")return;
  game.settings.register(ID,"conditionCatalog",{scope:"world",config:false,type:Array,default:[]});
  game.settings.register(ID,"poolLedger",{scope:"world",config:false,type:Object,default:{}});
  game.settings.register(ID,"history",{scope:"world",config:false,type:Object,default:defaultState(),
    onChange:refreshDashboard});
  game.settings.registerMenu(ID,"backup",{name:"Sauvegarde des statistiques",label:"Exporter / importer",hint:"Copie JSON complète de l’historique des motivations, pour restauration sans doublons.",icon:"fa-solid fa-file-arrow-down",type:StatsBackup,restricted:true});
  game.settings.registerMenu(ID,"dashboard",{name:"Observatoire des motivations",label:"Ouvrir les statistiques",hint:"Répartition des motivations utilisées par les joueurs et les personnages.",icon:"fas fa-chart-bar",type:Dashboard,restricted:true});
  apps.DocumentSheetConfig.registerSheet(foundry.documents.Actor,ID,AtelierSheet,
    {types:[PC],makeDefault:true,label:"Dune — Atelier de jeu"});
  apps.DocumentSheetConfig.registerSheet(foundry.documents.Actor,ID,NPCSheet,
    {types:[NPC],makeDefault:true,label:"Dune — Atelier PNJ"});
  apps.DocumentSheetConfig.registerSheet(foundry.documents.Actor,ID,HouseSheet,
    {types:[HOUSE],makeDefault:true,label:"Dune — Atelier Maison"});
  game.keybindings.register(ID,"request",{name:"Demander un jet de dés aux joueurs",restricted:true,
    editable:[{key:"KeyJ",modifiers:["Control","Shift"]}],onDown:()=>{openRequestDialog();return true;}});
  game.keybindings.register(ID,"dashboard",{name:"Ouvrir l’observatoire des motivations",restricted:true,
    editable:[{key:"KeyM",modifiers:["Control","Shift"]}],onDown:()=>{openStats();return true;}});
});
Hooks.once("ready",async()=>{
  if(game.system.id!=="dune")return;
  game.modules.get(ID).api={openStats,openRoll,openRequestDialog,refresh:syncHistory,get nativeTracked(){return nativeTracked;}};
  resumePoolOperations();
  await initializeNativeTracking();
  if(game.user.isGM)syncHistory(null,true).catch(error);
  else {
    // At reconnect, recover the newest unanswered request. Older requests remain clickable in chat.
    const pending=[...game.messages.contents].reverse().find(m=>{
      const match=requestTarget(m);
      return match&&!hasResponded(match.request.id,game.user.id,match.target.actorId);
    });
    if(pending)openRequestedRoll(pending,{auto:true}).catch(error);
  }
});
Hooks.on("createChatMessage",m=>{
  if(game.system.id!=="dune")return;
  if(m.getFlag(ID,"rollRequest")&&!game.user.isGM)openRequestedRoll(m,{auto:true}).catch(error);
  if(isLeader()&&m.getFlag(ID,"driveUse"))syncHistory(m).catch(error);
  if(game.user.isGM&&(m.getFlag(ID,"rollRequest")||m.getFlag(ID,"driveUse"))){refreshRequestMonitors();refreshDashboard();}
});
Hooks.on("renderChatMessageHTML",(m,html)=>{
  if(game.system.id!=="dune")return;
  if(!redactHiddenRequestResult(m,html)){renderRequestCard(m,html);renderConditions(m,html);renderPoolCard(m,html);}
});
Hooks.on("updateChatMessage",m=>{
  if(game.system.id==="dune"&&isLeader()&&m.getFlag(ID,"rollConditions")?.revision)syncHistory(m).catch(error);
  if(game.system.id==="dune"&&game.user.isGM&&(m.getFlag(ID,"rollRequest")||m.getFlag(ID,"driveUse"))){refreshRequestMonitors();refreshDashboard();}});
Hooks.on("deleteChatMessage",m=>{
  if(game.system.id!=="dune"||!game.user.isGM)return;
  if(isLeader()&&m.getFlag(ID,"driveUse"))syncHistory(m).catch(error);
  refreshRequestMonitors();refreshDashboard();
});
Hooks.on("updateUser",(user,changes,options,userId)=>{
  if(game.system.id!=="dune"||!isLeader())return;
  if(user?.getFlag)processPoolOperations(user,userId).catch(error);
  if(changes?.active!==undefined)resumePoolOperations();
  if(!changes?.flags?.[ID]?.poolOperations)syncHistory(null,changes?.active!==undefined).catch(error);
});

export {AtelierSheet,NPCSheet,HouseSheet,Dashboard,StatsBackup,exportStatsBackup,importStatsBackup,integrateNativeRoller,openRoll,eventFromMessage,syncHistory,openRequestDialog,openRequestedRoll,openRequestMonitor,requestFromMessage,requestRoster,requestResult,activeRequests};
