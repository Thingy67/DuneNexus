// File selection / confirmation UI; validation and persistence stay separate.
import {esc,sessionStarts} from "./model.mjs";
import {PATH,api,run,warn,dialog} from "./foundry-ui.mjs";
import {parseStatsBackup,mergeStatsBackup,MAX_BACKUP_BYTES} from "./backup.mjs";
import {state,isLeader,requireBackupGM,exportStatsBackup,importStatsBackup} from "./history.mjs";
class StatsBackup extends api.HandlebarsApplicationMixin(api.ApplicationV2){
  static DEFAULT_OPTIONS={id:"dune-atelier-backup",classes:["dune-atelier","da-window"],position:{width:520,height:"auto"},
    window:{title:"Dune · Sauvegarde des statistiques",resizable:true},
    actions:{
      daBackupExport:run(async function(){
        if(this._busy)return;this._busy=true;
        try{
          const count=await exportStatsBackup();
          this.status="Sauvegarde générée : "+count+" jet(s).";
          ui.notifications.info(this.status);
          this.render();
        }finally{this._busy=false;}
      }),
      daBackupImport:run(async function(){
        requireBackupGM();
        if(this._busy)return;this._busy=true;
        try{
          const file=this.element?.querySelector('input[data-da-backup-file]')?.files?.[0];
          if(!file){warn("Choisis un fichier JSON de sauvegarde.");return;}
          if(file.size>MAX_BACKUP_BYTES)throw new Error("Fichier de sauvegarde trop volumineux.");
          const backup=parseStatsBackup(await foundry.utils.readTextFromFile(file));
          const current=state(),preview=mergeStatsBackup(current,backup);
          const foreign=Boolean(backup.world.id&&game.world?.id&&backup.world.id!==game.world.id);
          const extra=foreign?`<p><strong>Attention : cette sauvegarde provient d’un autre monde (${esc(backup.world.title||backup.world.id)}).</strong> Les identifiants de personnages doivent correspondre.</p>`:"";
          return dialog("Importer les statistiques",
            `<p>${esc(backup.world.title||backup.world.id||"Monde non renseigné")} · ${esc(new Date(backup.createdAt).toLocaleString("fr-FR"))}</p>
            <p>${backup.history.events.length} jet(s) dans le fichier, ${preview.added} nouveau(x) et ${preview.duplicates} doublon(s) ignoré(s).</p>
            ${extra}<p>Les jets existants sont conservés. Aucun personnage ni réserve personnelle ne sera modifié.</p>`,
            async()=>{
              const result=await importStatsBackup(backup);
              this.status=result.added+" jet(s) ajouté(s), "+result.duplicates+" doublon(s) ignoré(s).";
              ui.notifications.info(this.status);
              this.render();
            },480,{submitLabel:"Importer et fusionner"});
        }finally{this._busy=false;}
      })
    }};
  static PARTS={body:{template:PATH+"/templates/backup.hbs"}};
  async _prepareContext(){
    if(!game.user.isGM)return {denied:true};
    const h=state();
    return {count:h.events?.length??0,sessions:sessionStarts(h).length,canWrite:isLeader(),status:this.status??""};
  }
}

export {StatsBackup};
