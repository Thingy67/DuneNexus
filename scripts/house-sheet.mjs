// The House sheet writes native Dune fields/items directly, as before.
import {PC,integer,esc} from "./model.mjs";
import {houseRoles,readablePCs,roleUpdate} from "./house-roles.mjs";
import {PATH,Base,plain,limitedAccess,owns,run,bindSheetControls,dialog,confirm,HTMLinput,option} from "./foundry-ui.mjs";
// A house role uses a native name and, optionally, a stable actor link.
const roster=()=>readablePCs(game.actors?.contents??[],game.user);
const openHouses=new Set();
export function refreshHouseRosters(actor,changes){
  if(actor?.type!==PC)return;
  if(changes&&!Object.keys(changes).some(k=>k==="name"||k==="img"||k==="ownership"||k.startsWith("ownership.")))return;
  for(const sheet of openHouses){
    if(!sheet.rendered){openHouses.delete(sheet);continue;}
    // A live edit is intentionally not interrupted. Its next render resolves
    // the currently available roster and latest portrait.
    if(!sheet.editing&&!limitedAccess(sheet.actor))sheet.render();
  }
}
function domainArt(area,field){
  const text=(area+" "+field).normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
  if(/industrie|industry|industrial|manufactur/.test(text))return "industry";
  if(/espionnage|espion|espionage|intelligence|spy/.test(text))return "espionage";
  if(/commerce|trade|merchant|marchand/.test(text))return "commerce";
  return "generic";
}
class HouseSheet extends Base {
  static DEFAULT_OPTIONS={
    classes:["dune-atelier","da-window","da-house-window"],position:{width:1080,height:800},window:{resizable:true},
    tag:"form",form:{closeOnSubmit:false,submitOnChange:false,handler:async()=>{}},
    actions:{
      daHouseTab:run(function(e,t){e?.preventDefault?.();const tab=t.dataset.daTab;if(tab!=="main"&&tab!=="rp"||tab==="main"&&limitedAccess(this.actor))return;this.activeTab=tab;return this.render();}),
      daHouseEdit:run(function(){if(!owns(this.actor))return;this.editing=!this.editing;return this.render();}),
      daHouseRoleOpen:run(function(e,t){
        if(limitedAccess(this.actor))return;
        const role=houseRoles(this.actor,roster()).find(r=>r.key===t.dataset.houseRole);
        if(!role?.isPC)return;
        return roster().find(a=>a.id===role.actorId)?.sheet?.render(true);
      }),
      daHouseCrest:run(function(){
        if(!owns(this.actor)||!this.editing)return;
        const Picker=foundry.applications.apps.FilePicker.implementation;
        return new Picker({type:"image",current:this.actor.img,callback:path=>this.actor.update({img:path})}).browse();
      }),
      daHouseDomainAdd:run(function(e,t){return this.domainDialog(null,t.dataset.primary==="true");}),
      daHouseDomainEdit:run(function(e,t){return this.domainDialog(t.dataset.id);}),
      daHouseEnemyAdd:run(function(){return this.enemyDialog();}),
      daHouseEnemyEdit:run(function(e,t){return this.enemyDialog(t.dataset.id);}),
      daHouseRemove:run(function(e,t){
        if(!owns(this.actor))return;
        const item=this.actor.items.get(t.dataset.id);
        if(!item||!["enemy","domain"].includes(item.type))return;
        return confirm("Supprimer un élément","Supprimer « "+item.name+" » de la Maison ?",async()=>{
          if(owns(this.actor)&&this.actor.items.get(item.id))await item.delete();
        });
      }),
      daHouseBiography:run(function(){return this.biographyDialog();})
    }
  };
  static PARTS={body:{template:PATH+"/templates/house.hbs"}};
  activeTab="main";editing=false;
  get actor(){return this.document;}
  async _prepareContext(){
    const a=this.actor,s=a.system,owner=owns(a),limited=limitedAccess(a);
    const bio=await foundry.applications.ux.TextEditor.implementation.enrichHTML(s.details?.biography?.value??"",{secrets:owner,relativeTo:a});
    const narrative={name:a.name,img:a.img,owner,limited,edit:owner&&this.editing,mainTab:!limited&&this.activeTab==="main",rpTab:limited||this.activeTab==="rp",
      homeworld:s.homeworld??"",houseType:s.house_type??"",traits:s.traits??"",motto:s.motto??"",bio};
    if(limited)return narrative;
    const domains=a.items.filter(i=>i.type==="domain").map(i=>({id:i.id,name:i.name,primary:!!i.system.primary,
      area:i.system.area??"",field:i.system.field??"",art:domainArt(i.system.area??"",i.system.field??""),details:plain(i.system.details),title:[i.system.area,i.system.field].filter(Boolean).join(" · ")||i.name}));
    const enemies=a.items.filter(i=>i.type==="enemy").map(i=>({id:i.id,name:i.name,type:i.system.type??"",hatred:integer(i.system.hatred,1,0,20),
      reason:plain(i.system.reason),notes:owner?plain(i.system.notes):""}));
    const roles=houseRoles(a,roster());
    return {...narrative,roles,primary:domains.filter(i=>i.primary),secondary:domains.filter(i=>!i.primary),enemies,
      domainCount:domains.length,enemyCount:enemies.length,occupiedRoles:roles.filter(r=>r.occupied).length};
  }
  async changeField(el){
    const actor=this.actor,path=el.dataset.path;
    if(!owns(actor)||!this.editing)return;
    if(el.dataset.houseRole!==undefined){
      const update=roleUpdate(actor,el.dataset.houseRole,el.dataset.houseRoleField,el.value,roster());
      if(update)await actor.update(update);
      return;
    }
    if(!path)return;
    const allowed=["name","system.homeworld","system.house_type","system.traits","system.motto"];
    if(!allowed.includes(path))return;
    if(path==="name"&&!String(el.value).trim())return;
    await actor.update({[path]:String(el.value??"")});
  }
  _onRender(context,options){
    super._onRender(context,options);
    const root=this.element.querySelector(".da-house");
    if(!root)return;
    openHouses.add(this);
    bindSheetControls(this,root,{
      changeField:el=>this.changeField(el),
      itemTypes:["domain","enemy"]
    });
  }
  async close(options){
    openHouses.delete(this);
    return super.close(options);
  }
  domainDialog(id,primary=false){
    const a=this.actor;if(!owns(a))return;
    const item=id?a.items.get(id):null;if(id&&item?.type!=="domain")return;
    const s=item?.system??{};
    return dialog(item?"Modifier le domaine":"Ajouter un domaine",
      `<label>Catégorie<select name="primary">${option("true","Principal",item?!!s.primary:primary)}${option("false","Secondaire",item?!s.primary:!primary)}</select></label>
       <label>Domaine d’expertise${HTMLinput("area",s.area??"","text",'required')}</label>
       <label>Champ du domaine${HTMLinput("field",s.field??"")}</label>
       <label>Détails<textarea name="details" rows="5">${esc(s.details??"")}</textarea></label>`,
      async f=>{
        if(!owns(a))return false;
        const fd=new FormData(f),area=String(fd.get("area")??"").trim(),field=String(fd.get("field")??"").trim();
        if(!area)return false;
        const system={primary:fd.get("primary")==="true",area,field,details:String(fd.get("details")??"")};
        if(id){
          const current=a.items.get(id);if(current?.type!=="domain")return false;
          await current.update(Object.fromEntries(Object.entries(system).map(([k,v])=>["system."+k,v])));
        }else await a.createEmbeddedDocuments("Item",[{type:"domain",name:[area,field].filter(Boolean).join(" — "),system}]);
      },520);
  }
  enemyDialog(id){
    const a=this.actor;if(!owns(a))return;
    const item=id?a.items.get(id):null;if(id&&item?.type!=="enemy")return;
    const s=item?.system??{};
    return dialog(item?"Modifier l’ennemi":"Ajouter un ennemi",
      `<label>Nom${HTMLinput("name",item?.name??"","text",'required')}</label>
       <div class="da-roll-grid"><label>Type${HTMLinput("type",s.type??"")}</label>
       <label>Haine${HTMLinput("hatred",integer(s.hatred,1,0,20),"number",'min="0" max="20" required')}</label></div>
       <label>Raison<textarea name="reason" rows="3">${esc(s.reason??"")}</textarea></label>
       <label>Notes (propriétaires uniquement)<textarea name="notes" rows="4">${esc(s.notes??"")}</textarea></label>`,
      async f=>{
        if(!owns(a))return false;
        const fd=new FormData(f),name=String(fd.get("name")??"").trim();if(!name)return false;
        const system={type:String(fd.get("type")??""),hatred:integer(fd.get("hatred"),1,0,20),reason:String(fd.get("reason")??""),notes:String(fd.get("notes")??"")};
        if(id){
          const current=a.items.get(id);if(current?.type!=="enemy")return false;
          await current.update({name,...Object.fromEntries(Object.entries(system).map(([k,v])=>["system."+k,v]))});
        }else await a.createEmbeddedDocuments("Item",[{type:"enemy",name,system}]);
      },540);
  }
  biographyDialog(){
    const a=this.actor;if(!owns(a))return;
    return dialog("Histoire de la Maison",`<label>Histoire & notes<textarea name="biography" rows="14">${esc(a.system.details?.biography?.value??"")}</textarea></label>`,
      async f=>{if(!owns(a))return false;await a.update({"system.details.biography.value":String(new FormData(f).get("biography")??"")});},720);
  }
}

export {HouseSheet};
