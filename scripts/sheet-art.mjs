// Display-only art for unillustrated items. Compendium and custom artwork
// always wins; the local fallback uses the item title and keywords, never an
// external service. No changes are made to the item.
const ROOT="modules/dune-atelier/assets/refonte/";
const normalize=value=>String(value??"").normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
const TALENTS=[
  ["meditation",/meditat|bene gesserit|foi|prana|transe|disciplin|volonte|inner|determination|mysti/],
  ["blade",/lame|duel|epee|escrime|blade|sword|duelist|combattant|guerrier/],
  ["tactics",/bataille|tactiqu|command|strategie|leader|battle|combat|guerre|warfare/],
  ["scout",/agil|reflex|esquiv|mouvement|deplac|swift|speed|athlet|acrobat|rapide/],
  ["tracker",/pist|survi|danger|traque|survival|track|desert|fremen|chasseur/],
  ["diplomat",/diplomat|negoci|courtois|charism|autorite|noble|persua|communication|influence|commandement/],
  ["spy",/espion|furtiv|discret|secret|infiltr|mensonge|stealth|spy|deceit|assassin/],
  ["scholar",/mentat|memoire|savoir|erudit|comprehens|analyse|calcul|connaiss|logic|research|study|observation|perception/],
  ["technician",/techni|mecan|repar|ingenieur|technolog|engineer|mechanic|craft/],
  ["healer",/soin|medical|medec|gueris|poison|chirurg|medic|healing|heal/]
];
const ASSETS=[
  ["knife",/kindjal|crys|krys|couteau|dague|poignard|lame|epee|sword|knife|dagger/],
  ["sidearm",/maula|pistolet|sidearm|pistol|revolver/],
  ["rifle",/fusil|laser|lasgun|rifle|canon|arme a feu|arme de tir/],
  ["shield",/bouclier|shield|holtzman/],
  ["suit",/distille|stillsuit|combinaison|tenue|habit|armure|armor|clothing|cape/],
  ["filter",/filtre|respir|eau|water|filtration|survie|supply|materiel medical|medkit/],
  ["comms",/communicat|transmet|radio|holo|film|enregistre|capteur|scanner|device/],
  ["vehicle",/ornithop|vehicul|navette|transport|vaisseau|ship|crawler|thopter|hover/],
  ["document",/document|lettre|sceau|insigne|mandat|registre|carte|badge|credential|record|autorite/],
  ["cargo",/epice|spice|marchandise|cargaison|ressource|commerce|stock|cargo|goods|trade|equipement/]
];
export function sheetItemImage(item){
  const img=String(item.img??"");
  // Native generic icons are often shared by an entire item type.
  const generic=!img||/(?:^|\/)icons\/svg\//i.test(img)||
    /(?:^|\/)(?:default|placeholder|item-bag|mystery-man|talent-icon|asset-icon)\.[a-z]+$/i.test(img)||
    /^systems\/dune\/.*\/(?:talent|asset)\.[a-z]+$/i.test(img);
  if(!generic)return img;
  if(item.type!=="talent"&&item.type!=="asset")return img||"icons/svg/item-bag.svg";
  const set=item.type==="talent"?TALENTS:ASSETS;
  const title=normalize(item.name),keywords=normalize(item.system?.keywords);
  const match=set.find(([,pattern])=>pattern.test(title))??set.find(([,pattern])=>pattern.test(keywords));
  return ROOT+(match?item.type+"-"+match[0]:item.type)+".webp";
}
