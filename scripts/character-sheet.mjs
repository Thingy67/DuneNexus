// PC, supporting character and compact GM-only NPC sheets.
import {ID,NPC,SUPPORT,label,integer,esc} from "./model.mjs";
import {PATH,Base,plain,limitedAccess,npcRestricted,owns,run,flag,bindSheetControls,actorSkills,actorDrives,maxSkill,dialog,confirm,HTMLinput,warn} from "./foundry-ui.mjs";
import {NPC_CATEGORIES,npcProfile,npcNotes,changeNPCField} from "./actor-data.mjs";
import {getReserves,reserveData} from "./reserves.mjs";
import {itemChatCard} from "./chat.mjs";
import {openRoll} from "./rolls.mjs";
import {sheetItemImage} from "./sheet-art.mjs";
const ITEM_GROUPS=[
  ["talent","Talents"],
  ["asset","Atouts / Assets"],
  ["trait","Traits"],
  ["enemy","Ennemis"],
  ["domain","Domaines"]
];
const ITEM_TYPES=ITEM_GROUPS.map(([key])=>key);

// Fast editing uses the usual 4–8 interval without silently clamping
// existing custom scores. The ordinary edit mode still supports its full range.
const scoreRange=score=>({rangeMin:Math.min(4,score),rangeMax:Math.max(8,score)});


// Project embedded items in collection order during one traversal. The
// underlying Foundry documents are never mutated just to build a view.
function characterItems(actor){
  const groups=new Map(ITEM_GROUPS.map(([key,title])=>[key,{key,title,items:[]}]));
  for(const item of actor.items){
    const group=groups.get(item.type);
    if(!group)continue;
    const system=item.system;
    group.items.push({
      id:item.id,name:item.name,img:sheetItemImage(item),
      quality:item.type==="asset"?system.quality:null,asset:item.type==="asset",
      temporary:!!system.temporary,keywords:system.keywords??"",type:item.type,
      note:plain(system.note),rule:plain(system.rule),
      description:plain(system.description),usage:plain(system.as)
    });
  }
  return [...groups.values()];
}

class AtelierSheet extends Base {
  static DEFAULT_OPTIONS={
    classes:["dune-atelier","da-window"],position:{width:980,height:790},
    window:{resizable:true},tag:"form",form:{closeOnSubmit:false,submitOnChange:false,handler:async()=>{}},
    actions:{
      daTab:run(function(e,t){e?.preventDefault?.();const tab=t.dataset.daTab;if(this.actor.type===NPC||tab!=="game"&&tab!=="rp"||tab==="game"&&limitedAccess(this.actor))return;this.activeTab=tab;return this.render();}),
      daEdit: function(){if(!owns(this.actor))return;this.editing=!this.editing;this.render();},
      daRoll:run(function(e,t){return openRoll(this.actor,t.dataset.skill,t.dataset.drive);}),
      daCounter:run(async function(e,t){await this.changeCounter(t);}),
      daReserveNew:run(function(){return this.reserveDialog();}),
      daReserveEdit:run(function(e,t){return this.reserveDialog(t.dataset.id);}),
      daReserveDelete:run(function(e,t){
        if(!owns(this.actor)||!getReserves(this.actor).some(r=>r.id===t.dataset.id&&!r.automatic))return;
        return confirm("Supprimer une réserve","Supprimer cette réserve personnelle ?",async()=>{
          if(!owns(this.actor))return;
          await this.actor.setFlag(ID,"reserves",reserveData(getReserves(this.actor).filter(r=>r.id!==t.dataset.id||r.automatic)));
        });
      }),
      daReserveGrant:run(function(e,t){return openRoll(this.actor,null,null,{reserveGrant:t.dataset.id});}),
      daReserveReset:run(function(e,t){
        const id=t.dataset.id;
        if(!owns(this.actor)||!getReserves(this.actor).some(r=>r.id===id&&r.automatic))return;
        return confirm("Fin du conflit","Remettre cette réserve personnelle à zéro ?",async()=>{
          if(!owns(this.actor))return;
          const list=getReserves(this.actor),r=list.find(x=>x.id===id&&x.automatic);
          if(!r)return;
          r.value=0;await this.actor.setFlag(ID,"reserves",reserveData(list));
        });
      }),
      daItemOpen:run(function(e,t){if(limitedAccess(this.actor)||npcRestricted(this.actor))return;return this.actor.items.get(t.dataset.id)?.sheet?.render(true);}),
      daItemChat:run(function(e,t){return this.sendItem(t.dataset.id);}),
      daItemAdd:run(function(e,t){return this.addItem(t.dataset.kind);}),
      daItemDelete:run(function(e,t){const item=this.actor.items.get(t.dataset.id);if(!owns(this.actor)||!item)return;return confirm("Supprimer un élément","Supprimer « "+item.name+" » du personnage ?",async()=>{if(!owns(this.actor))return;await item.delete();this.render();});}),
      daPortrait:run(async function(){if(!owns(this.actor)||!this.editing)return;const Picker=foundry.applications.apps.FilePicker.implementation;return new Picker({type:"image",current:this.actor.img,callback:path=>this.actor.update({img:path})}).browse();}),
      daBiography:run(function(){return this.bioDialog();}),
      daNarrative:run(function(){return this.narrativeDialog();})
    }
  };
  static PARTS={body:{template:PATH+"/templates/character.hbs"}};
  activeTab="game"; editing=false;
  get actor(){return this.document;}
  async _prepareContext(options){
    const a=this.actor,isNPC=a.type===NPC;
    // Do not hand even RP, title, portrait, item names or notes to a player
    // rendering an NPC sheet (even if native ownership was assigned by mistake).
    if(npcRestricted(a))return {npc:true,isNPC:true,npcRestricted:true,owner:false,limited:true,actorKind:"PNJ"};
    const s=a.system,limited=limitedAccess(a),owner=owns(a);
    const edit=owner&&this.editing;
    const quickScore=Boolean(isNPC&&owner&&game.user?.isGM&&!edit);
    const bio=isNPC?"":await foundry.applications.ux.TextEditor.implementation.enrichHTML(s.details?.biography?.value??"",{secrets:owner,relativeTo:a});
    const houseValue=s.House??"";
    let houseName=houseValue;
    if(typeof houseValue==="string"&&houseValue.startsWith("Actor.")){try{houseName=(await fromUuid(houseValue))?.name??houseValue;}catch{}}
    const storedNotes=isNPC?{}:flag(a,"rpNotes",{});
    const rpNotes=Object.fromEntries(["appearance","personality","history","relations","notes"].map(key=>[key,storedNotes?.[key]??""]));
    const narrative={name:a.name,img:a.img,limited,owner,edit,quickScore,npc:isNPC||a.type===SUPPORT,isNPC,actorKind:isNPC?"PNJ":a.type===SUPPORT?"Personnage secondaire":"",
      gameTab:isNPC||(!limited&&this.activeTab==="game"),rpTab:!isNPC&&(limited||this.activeTab==="rp"),
      role:s.Role??"",house:houseValue,houseName,faction:s.Faction??"",ambition:s.Ambition??"",bio,rpNotes};
    // Limited readers receive only the narrative view; no computed mechanics or item lists.
    if(limited)return narrative;
    const skills=actorSkills(a).map(([k,v])=>{
      const max=maxSkill(v);
      return {key:k,label:label(k),max,...scoreRange(max),focuses:v.focuses??"",path:"system.Skills."+k};
    });
    const drives=actorDrives(a).map(([k,v])=>{
      const value=integer(v.value,4,0,99);
      return {key:k,label:label(k),value,...scoreRange(value),statement:v.statement??"",path:"system.Drives."+k};
    });
    const items=characterItems(a);
    const resources=s.resources??{},profile=npcProfile(a);
    const hasDetermination=!isNPC&&resources.determination!=null,hasXP=!isNPC&&resources.xp!=null;
    const reserves=getReserves(a);
    return {...narrative,hasDetermination,hasXP,
      ...(isNPC?{npcMinor:profile.minor,npcCategoryOptions:NPC_CATEGORIES.map(([key,text])=>({key,text,selected:key===profile.category})),npcPrinciple:profile.principle,npcNotes:npcNotes(a)}:{}),
      skills,drives:profile.minor?[]:drives,resources:{determination:integer(resources.determination?.value),determinationMax:integer(resources.determination?.max,3),xp:integer(resources.xp?.value)},
      reserves,hasReserves:reserves.length>0,canAddReserve:edit&&this.activeTab==="game"&&!reserves.length,
      hasNativeResources:hasDetermination||hasXP,
      gameItems:items.filter(i=>["talent","asset","trait"].includes(i.key)&&(!profile.minor||i.key!=="talent"||i.items.length||edit)),
      rpItems:isNPC?[]:items.filter(i=>["enemy","domain"].includes(i.key))};
  }
  _onRender(context,options){
    super._onRender(context,options);
    const root=this.element.querySelector(".da-sheet");
    if(!root)return;
    bindSheetControls(this,root,{
      changeField:el=>this.changeField(el),
      itemTypes:ITEM_TYPES,
      stripMetadata:true,
      renderAfterDrop:true
    });
    // While dragging, update only the visible score. The existing change
    // handler commits once the slider value is released (or changed by keyboard).
    root.addEventListener("input",event=>{
      const el=event.target;
      if(this.actor.type!==NPC||!game.user?.isGM||!owns(this.actor)||el?.type!=="range"||el.dataset?.daQuickScore===undefined)return;
      const output=el.closest?.(".da-quick-score-head")?.querySelector?.("[data-da-quick-value]");
      if(output)output.textContent=el.value;
      el.setAttribute?.("aria-valuetext",el.value);
    });
  }

  // Explicit per-field writes; no whole-sheet submissions or accidental
  // overwrites. Flags specific to NPCs have their own permission check.
  async changeField(el){
    const path=el.dataset.path,quick=el.dataset.daQuickScore!==undefined;
    if(quick&&(this.actor.type!==NPC||!game.user?.isGM||!owns(this.actor)||this.editing||el.type!=="range"))return;
    if(el.dataset.npcField){
      if(quick&&el.dataset.npcField!=="principle")return;
      return changeNPCField(this.actor,el.dataset.npcField,el.value);
    }
    if(!path||!owns(this.actor)||(!this.editing&&!quick))return;
    const actor=this.actor;
    const allowed=/^(name|system\.(House|Role|Faction|Ambition|Skills\.[^.]+\.(max|focuses)|Drives\.[^.]+\.(value|statement)))$/;
    if(!allowed.test(path))return;
    let value;
    if(quick){
      // Do not trust a modified input's min/max or path. Only an existing
      // native skill score or drive score is writable through the quick edit.
      const match=/^system\.(Skills|Drives)\.([^.]+)\.(max|value)$/.exec(path);
      if(!match)return;
      const [,kind,key,field]=match;
      if(kind==="Skills"&&field!=="max"||kind==="Drives"&&(field!=="value"||npcProfile(actor).minor))return;
      const collection=actor.system[kind]??{};
      if(!Object.hasOwn(collection,key))return;
      const current=kind==="Skills"?maxSkill(collection[key]):integer(collection[key].value,4,0,99);
      const {rangeMin,rangeMax}=scoreRange(current);
      value=Number(el.value);
      if(!String(el.value).trim()||!Number.isInteger(value)||value<rangeMin||value>rangeMax||value===current)return;
    }else value=el.type==="number"?integer(el.value,0,Number(el.min||0),Number(el.max||99)):el.value;
    const change={[path]:value};
    if(/^system\.Skills\.[^.]+\.max$/.test(path)){
      const key=path.split(".")[2],old=actor.system.Skills[key];
      if(!old)return;
      // Preserve the native current value; this sheet only exposes the score.
      change["system.Skills."+key+".value"]=Math.min(value,integer(old.value));
    }
    await actor.update(change);
  }
  async changeCounter(t){
    const a=this.actor;if(!owns(a))return;
    if(this._changing)return;this._changing=true;
    try{
      const step=Number(t.dataset.step)===-1?-1:1, kind=t.dataset.kind,key=t.dataset.id;
      if(kind==="reserve"){
        const entries=getReserves(a),r=entries.find(x=>x.id===key);if(!r)return;
        r.value=integer(r.value+step);await a.setFlag(ID,"reserves",reserveData(entries));
      }else if(a.type!==NPC&&(kind==="det"||kind==="xp")){
        const id=kind==="det"?"determination":"xp",res=a.system.resources?.[id];if(!res)return;
        await a.update({["system.resources."+id+".value"]:integer(Number(res.value)+step,0,0,id==="determination"?integer(res.max,3):99999)});
      }
    }finally{this._changing=false;}
  }
  reserveDialog(id){
    if(!owns(this.actor))return;
    const r=id?getReserves(this.actor).find(x=>x.id===id):{id:null,name:"",value:0,note:""};
    if(!r||r.automatic)return;
    return dialog(r.id?"Modifier la réserve":"Nouvelle réserve d’impulsion",
      `<label>Talent / origine${HTMLinput("name",r.name,"text",'required maxlength="120" placeholder="Ex. talent spécifique"')}</label>
      <label>Points${HTMLinput("value",r.value,"number",'required min="0" max="99999"')}</label>
      <label>Conditions d’utilisation / expiration<textarea name="note" rows="3">${esc(r.note)}</textarea></label>`,
      async f=>{
        if(!owns(this.actor))return false;
        const fd=new FormData(f),list=getReserves(this.actor);
        if(r.id&&!list.some(x=>x.id===r.id&&!x.automatic))return false;
        const name=String(fd.get("name")).trim();if(!name)return false;
        if(list.some(x=>x.id!==r.id&&x.name.normalize("NFC").toLocaleLowerCase("fr")===name.normalize("NFC").toLocaleLowerCase("fr"))){warn("Une réserve porte déjà ce nom.");return false;}
        const entry={id:r.id??foundry.utils.randomID(),name,value:integer(fd.get("value")),note:String(fd.get("note")??"")};
        const index=list.findIndex(x=>x.id===entry.id);
        if(index<0)list.push(entry);else list[index]=entry;
        await this.actor.setFlag(ID,"reserves",reserveData(list));
      });
  }
  bioDialog(){
    if(!owns(this.actor))return;
    const bio=this.actor.system.details?.biography?.value??"";
    return dialog("Biographie",
      `<p>Le texte HTML déjà présent est conservé. Vous pouvez également saisir du texte simple.</p>
      <textarea name="biography" rows="14">${esc(bio)}</textarea>`,
      async f=>this.actor.update({"system.details.biography.value":String(new FormData(f).get("biography")??"")}),720);
  }
  narrativeDialog(){
    if(!owns(this.actor))return;
    const rp=flag(this.actor,"rpNotes",{});
    const fields=[["appearance","Apparence"],["personality","Personnalité"],["history","Origines & passé"],["relations","Relations & contacts"],["notes","Notes de RP"]];
    return dialog("Notes de personnage",fields.map(([id,n])=>`<label>${n}<textarea name="${id}" rows="3">${esc(rp[id]??"")}</textarea></label>`).join(""),async f=>{const fd=new FormData(f);await this.actor.setFlag(ID,"rpNotes",Object.fromEntries(fields.map(([id])=>[id,String(fd.get(id)??"")])));},620);
  }
  addItem(kind){
    if(!owns(this.actor)||!ITEM_TYPES.includes(kind))return;
    return dialog("Ajouter un élément",`<label>Nom${HTMLinput("name","","text",'required')}</label>`,async f=>{
      const name=String(new FormData(f).get("name")??"").trim();if(!name)return false;
      const [item]=await this.actor.createEmbeddedDocuments("Item",[{type:kind,name}]);this.render();item.sheet?.render(true);
    });
  }
  async sendItem(id){
    const item=this.actor.items.get(id);if(!item||!owns(this.actor))return;
    await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor:this.actor}),content:itemChatCard(item)});
  }
}

// Registered only for native NPCs; legacy supporting actors are not treated as NPCs.
class NPCSheet extends AtelierSheet {
  static DEFAULT_OPTIONS={...AtelierSheet.DEFAULT_OPTIONS,position:{width:760,height:690}};
  static PARTS=AtelierSheet.PARTS;
  get title(){return npcRestricted(this.actor)?"PNJ — Réservé au MJ":super.title;}
}

export {AtelierSheet,NPCSheet};
