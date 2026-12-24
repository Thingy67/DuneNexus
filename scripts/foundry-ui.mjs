// Shared Foundry v14 adapter. Keep action receivers, read permissions and
// dialog behavior in one place. This module never registers hooks.
import {ID,NPC,integer,esc} from "./model.mjs";
const PATH="modules/"+ID;
const {api,sheets,apps}=foundry.applications;
const Base=api.HandlebarsApplicationMixin(sheets.ActorSheetV2);
function plain(value){
  const text=String(value??"");
  if(!text)return "";
  return (new DOMParser().parseFromString(text,"text/html").body.textContent??"").trim();
}
const limitedAccess=a=>Boolean(a?.limited&&!game.user?.isGM);
const npcRestricted=a=>a?.type===NPC&&!game.user?.isGM;
const owns=a=>Boolean(a?.isOwner&&!limitedAccess(a)&&!npcRestricted(a));
const error=e=>{console.error(ID,e);ui.notifications.error("Atelier Dune : "+(e?.message??e));};
// ApplicationV2 calls action handlers with the application as their receiver.
const run=fn=>async function(...args){try{return await fn.apply(this,args);}catch(e){error(e);}};
const flag=(a,k,defaultValue)=>a.getFlag(ID,k)??defaultValue;
// Internal tab controls deliberately have neither href nor a native form button.
// They work on read-only sheets too, without triggering Electron's external link handler.
function handleTabKey(e){
  if(e.key!=="Enter"&&e.key!==" ")return false;
  const tab=e.target?.closest?.(".da-nav-tab[role=button][data-da-tab]");
  if(!tab)return false;
  e.preventDefault();
  e.stopPropagation?.();
  if(!e.repeat)tab.click();
  return true;
}
const actorSkills=a=>Object.entries(a.system.Skills??{});
const actorDrives=a=>Object.entries(a.system.Drives??{});
const maxSkill=s=>integer(s.max,integer(s.value,4),0,99);
const dialog=(title,html,callback,width=440,options={})=>{
  // Foundry v14 requires the content root to have no attributes.
  // Keep the styling and listeners on a nested element instead.
  const content=document.createElement("div");
  const div=document.createElement("div");div.className="da-dialog";div.innerHTML=html;
  content.append(div);
  options.setup?.(div);
  const app=new api.DialogV2({window:{title},position:{width},content,modal:options.modal??true,
    ...(options.classes?{classes:options.classes}:{}),
    form:{closeOnSubmit:false},buttons:[
      {action:"ok",label:options.submitLabel??"Valider",default:true,callback:async(e,b,d)=>{
        try{if(!b.form.reportValidity())return false;
          const ok=await callback(b.form,d);if(ok!==false)await d.close();return ok;
        }catch(e){error(e);return false;}
      }},
      ...(options.hideCancel?[]:[{action:"cancel",type:"button",label:"Annuler",callback:(e,b,d)=>d.close()}])
    ]});
  const rendered=app.render(true);
  // Bind the live DOM as well if Foundry copied the supplied content.
  if(!options.setup)return rendered;
  const setupLive=instance=>{
    const live=instance?.element?.querySelector?.(".da-dialog");
    if(live&&live!==div)options.setup(live);
    return instance;
  };
  return typeof rendered?.then==="function"?rendered.then(setupLive):setupLive(rendered);
};
async function confirm(title, message, callback) {
  return dialog(title,"<p>"+esc(message)+"</p>",callback);
}
const HTMLinput=(name,val,type="text",extra="")=>`<input name="${name}" type="${type}" value="${esc(val)}" ${extra}>`;
const option=(key,name,selected=false)=>`<option value="${esc(key)}" ${selected?"selected":""}>${esc(name)}</option>`;
const rangeSpecs={
  difficulty:{title:"Difficulté",aria:"Difficulté du jet",min:0,max:10,value:1,format:n=>"D"+n},
  dice:{title:"Nombre de d20",min:1,max:5,value:2,format:n=>n+"d20"},
  comp:{title:"Complication à partir de",min:12,max:20,value:20,format:n=>"≥ "+n}
};
function rangeSlider(name){
  const {title,aria,min,max,value,format}=rangeSpecs[name];
  return `<label class="da-difficulty-slider">
      <span class="da-difficulty-heading"><span>${esc(title)}</span><output data-${name}-value aria-live="polite">${esc(format(value))}</output></span>
      <input type="range" name="${name}" min="${min}" max="${max}" step="1" value="${value}" aria-label="${esc(aria??title)}" aria-valuetext="${esc(format(value))}">
      <span class="da-difficulty-ticks" aria-hidden="true">${Array.from({length:max-min+1},(_,n)=>`<span>${min+n}</span>`).join("")}</span>
    </label>`;
}
function bindRangeSliders(root,...names){
  for(const name of names){
    const slider=root.querySelector?.(`input[name="${name}"]`),output=root.querySelector?.(`[data-${name}-value]`);
    if(!slider||!output)continue;
    const update=()=>{
      const value=rangeSpecs[name].format(slider.value);
      output.textContent=value;
      slider.setAttribute("aria-valuetext",value);
    };
    slider.addEventListener("input",update);
    update();
  }
}


// Both actor sheets install the same navigation, field and drop listeners.
// Never attach document-level listeners: each sheet owns only its current DOM.
function bindSheetControls(sheet,root,{changeField,itemTypes,stripMetadata=false,renderAfterDrop=false}){
  root.addEventListener("change",run(e=>changeField(e.target)));
  root.addEventListener("keydown",event=>{
    if(handleTabKey(event))return;
    if(event.key==="Enter"&&event.target.matches("input[data-path]")){
      event.preventDefault();
      event.target.blur();
    }
  });
  root.addEventListener("dragover",event=>{
    if(owns(sheet.actor)){
      event.preventDefault();
      event.dataTransfer.dropEffect="copy";
    }
  });
  root.addEventListener("drop",run(async event=>{
    if(!owns(sheet.actor))return;
    event.preventDefault();
    event.stopPropagation();
    let data;
    try{data=JSON.parse(event.dataTransfer.getData("text/plain"));}catch{return;}
    if(data?.type!=="Item"||!data.uuid)return;
    const item=await fromUuid(data.uuid);
    if(item?.documentName!=="Item"||!itemTypes.includes(item.type)||item.parent?.uuid===sheet.actor.uuid)return;
    const raw=item.toObject();
    delete raw._id;
    // Keep the existing per-sheet import policy: PC copies strip collection
    // metadata, House imports preserve the native domain/enemy payload.
    if(stripMetadata){
      delete raw.folder;
      delete raw.ownership;
      delete raw._stats;
    }
    await sheet.actor.createEmbeddedDocuments("Item",[raw]);
    if(renderAfterDrop)sheet.render();
  }));
}

const warn=msg=>ui.notifications.warn(msg);
export {PATH,api,apps,Base,plain,limitedAccess,npcRestricted,owns,error,run,flag,handleTabKey,actorSkills,actorDrives,maxSkill,dialog,confirm,HTMLinput,option,rangeSlider,bindRangeSliders,bindSheetControls,warn};
