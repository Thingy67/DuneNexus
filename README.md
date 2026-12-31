# DuneNexus — Atelier de jeu · v0.7.1 alpha

Module indépendant, non officiel, pour **Foundry VTT v14** et le système **Dune: Adventures in the Imperium 14.0.1**.
Il ne remplace ni ne modifie les fichiers du système Dune et ne fournit aucun contenu de livre, aucun compendium ou visuel propriétaire.

## Branche expérimentale — refonte des feuilles (0.8.0)

Cette branche `refonte-feuilles` est indépendante de `main` (0.7.2 à sa création). Pour tester dans Foundry v14, sauvegarder le monde puis installer le manifeste de cette branche :

```
https://raw.githubusercontent.com/Thingy67/DuneNexus/refonte-feuilles/module.json
```

Le module conserve son identifiant `dune-atelier`. Ne pas installer les deux variantes simultanément. Pour revenir à la version stable, fermer le monde et réinstaller manuellement le manifeste de `main` si Foundry refuse une mise à jour vers une version inférieure. Les noms natifs des rôles et les données de jeu restent utilisables par l'ancienne version, mais celle-ci n'affiche pas les liens PJ et leurs portraits. Faire une sauvegarde du monde avant tout changement de version.

- PJ : Soleil d’Arrakis, bannière et textures illustrées, onglets Jeu/RP préservés.
- PNJ : ambiance cuivre et rouge, curseurs uniquement MJ, catégorie de règles en mode Modifier, notes privées.
- Maison : Archives du Landsraad, armoiries existantes, portraits des PJ et illustration des domaines. En mode Modifier, chaque rôle propose Non attribué / Personnage non joueur (nom facultatif) / PJ accessible. Les liens reposent sur l'identifiant d'acteur ; le nom natif est maintenu comme repli. Les noms historiques sont conservés sans écriture au rendu. Un PJ unique portant le même nom peut être résolu à l'affichage ; un nom ambigu reste un PNJ libre. Une modification native après retour à la branche stable a priorité sur un ancien lien.
- Talents et atouts : illustration existante prioritaire ; en l'absence de véritable image, une vignette thématique est sélectionnée parmi les illustrations IA locales (nom et mots-clés). Ces vignettes sont mutualisées, pas des illustrations uniques de tout le compendium.
- Le manifeste, le ZIP d'installation et les éléments graphiques de cette branche sont autonomes ; aucune évolution de DuneArchives. Le workflow de publication stable reste sur `main`. Avant une éventuelle fusion, adapter les URL du manifeste à `main` et republier.

Les mises en page sont illustratives : les contenus affichés proviennent des véritables documents et ne sont jamais intégrés aux images. Les tests Node simulant Foundry sont disponibles ; vérification visuelle et multijoueur à effectuer dans un monde de test réel.

## Projet personnel et maintenance

**Ce module a été créé pour mon usage personnel**, dans le cadre de mes propres parties de jeu de rôle. Il ne s'agit pas d'un projet communautaire ni d'un module bénéficiant d'un support officiel.

**Ce module a été réalisé à l’aide de l’intelligence artificielle (ChatGPT)**, à partir de mes demandes et de mes retours. Il peut donc comporter des erreurs ou des limitations, malgré les vérifications effectuées.

Son développement et ses mises à jour seront exclusivement guidés par mes besoins personnels et ceux de ma table de jeu. Aucun calendrier de développement, support technique ou engagement de compatibilité future n'est prévu. Les évolutions et corrections ne seront réalisées que lorsque j'en aurai personnellement besoin.

## Installation par URL (Foundry VTT)

Dans l’écran de configuration Foundry : **Modules complémentaires → Installer un module**. Coller cette URL dans le champ URL du manifeste :

```
https://raw.githubusercontent.com/Thingy67/DuneNexus/main/module.json
```

Le manifeste pointe vers une archive ZIP versionnée et prête à installer. Pour une installation manuelle antérieure, sauvegarder le monde et installer depuis cette URL (même identifiant interne `dune-atelier`). Les mises à jour suivantes peuvent être effectuées depuis le gestionnaire Foundry. Activer ensuite **DuneNexus — Atelier de jeu** dans le monde.

## Installation manuelle

1. Sauvegarder le monde (une copie de test est recommandée pour cette alpha).
2. Fermer le monde ou arrêter le serveur, selon votre installation.
3. Extraire le dossier `dune-atelier` du ZIP dans le dossier `Data/modules` de Foundry. Il doit y avoir un seul niveau :   
   `Data/modules/dune-atelier/module.json`.
   Sur une installation Windows standard, `Data` est généralement sous `%LOCALAPPDATA%/FoundryVTT/` ; utiliser le **User Data Path** configuré sur votre serveur si différent.
4. Redémarrer Foundry, ouvrir le monde Dune, aller dans **Paramètres → Gérer les modules**, cocher **DuneNexus — Atelier de jeu**, valider et recharger.
5. Ouvrir un PJ, un PNJ ou une Maison. Le module enregistre les trois feuilles alternatives comme feuilles par défaut de leurs types respectifs. Si un acteur avait déjà une feuille spécifique, ouvrir la configuration de feuille depuis son en-tête et sélectionner **Dune — Atelier de jeu**, **Dune — Atelier PNJ** ou **Dune — Atelier Maison**. Les acteurs **Asset** et **Supporting Character** gardent leur feuille native. Pour revenir en arrière, choisir la feuille Dune d’origine ou désactiver le module.
6. Depuis le compte MJ, cliquer sur le ver des sables dans la colonne de contrôles gauche (**MJ Control**) : **Demande de jet** ou **Stats**. Après chaque clic sur un sous-bouton, le module revient automatiquement à la sélection des tokens, même en cas d’erreur. L’accès depuis les paramètres et les raccourcis reste disponible, mais ces derniers peuvent entrer en conflit avec le navigateur.

Pour une mise à jour depuis les versions v0.1 à v0.5.1 : arrêter le serveur, remplacer le dossier dune-atelier par celui du nouveau ZIP, redémarrer. L’identifiant du module est inchangé ; les réserves, les champs RP et les statistiques existants sont conservés.

Aucun autre module n'est nécessaire au-delà des dépendances du système Dune lui-même. Pas d'installation npm.

## Design des feuilles

- **PJ — Soleil d’Arrakis** : fond anthracite, accents sable/cuivre, gravures de dunes en CSS, portrait circulaire, titres typographiques et disposition en colonnes.
- **Maison — Archives du Landsraad** : fond parchemin, armoiries encadrées, devise centrale, doubles filets et disposition identité / rôles / domaines.
- **PNJ — Soleil d’Arrakis (MJ)** : fond sombre terre cuite, bandeau PNJ et cadenas, fiche sans onglets, plus courte.

Les styles sont limités au contenu des feuilles ; les dialogues, l’observatoire, les cartes de chat et les commandes natives Foundry restent inchangés.

## Feuille de personnage

**Jeu** :
- Portrait, nom, rôle, maison.
- Détermination et expérience (données natives persistantes).
- Réserves personnelles : un seul bloc apparaît lorsqu’un talent crée une réserve ou lorsqu’une réserve manuelle existe. Dans le compendium actuel (160 talents de base et suppléments), **Maître de bataille** est le talent identifié comme créant une réserve indépendante ; les Impulsions bonus immédiates et communes ne sont pas stockées dans un compteur supplémentaire. Le talent est reconnu sur les objets existants, les imports FR/EN et les copies du compendium (même renommées lorsque l’origine est conservée). La réserve apparaît à zéro, disparaît si le talent est retiré et les points sont conservés entre réouvertures. Un ancien compteur portant exactement le même nom est réutilisé s’il est unique.
- Maître de bataille (Pions et Pouvoir, p. 53) : le bouton dé lance son test de préparation Combat D1, motivation au choix. Le surplus remplace le solde de la réserve pour le nouveau conflit et figure dans le même message de chat. Les autres jets de Combat ne la créditent jamais automatiquement. Utiliser +/− pour les ajustements et l’icône de réinitialisation en fin de conflit. Le module ne détecte pas automatiquement la fin d’un conflit.
- Une réserve manuelle pour un talent maison ou un effet non reconnu reste possible en mode **Modifier** -> **+ Réserve** ; le bloc est absent quand aucune réserve n’existe. Le popup de jet ne propose de dépense personnelle que si des points sont disponibles.
- Compétences : score natif et focus seulement. Le jet utilise le score maximum comme le lanceur du système Dune. Les anciens compteurs d’état des compétences et la jauge de vie/conflit ont été retirés de la fiche, sans effacer les données déjà enregistrées.
- Motivations : score et conviction, bouton de jet. Le nom exact de la motivation est conservé même si deux motivations ont le même score. Les motivations personnalisées déjà configurées via la feuille native apparaissent également.
- Talents, assets (qualité, mots-clés, description), traits. Cliquer sur le titre pour ouvrir la fiche native de l'objet ; icône bulle pour partager une carte complète dans le chat : titre, effet, description et restrictions renseignées pour un talent ; qualité, mots-clés, description et utilisation pour un asset. Les notes personnelles et les sections secrètes sont exclues ; les champs absents ne sont pas inventés. Le détail est consultable sur la fiche. Ajout manuel ou glisser-déposer un Item depuis un compendium.
- Sur les fiches PNJ uniquement, des curseurs réservés au MJ et intégrés directement dans les lignes Compétences et Motivations (ou Principe général du PNJ mineur) permettent de modifier les scores sans activer Modifier. Le score affiché varie pendant le déplacement, puis la nouvelle valeur est enregistrée à la fin de la modification. Les curseurs vont de 4 à 8, avec extension si une valeur existante sort de cet intervalle. Le mode Modifier conserve les champs numériques habituels.
- Le bouton Modifier active les champs de saisie ; Terminer revient en lecture. Les compteurs et les jets restent accessibles sans mode édition aux propriétaires.

**Personnage & RP** :
- rôle, maison, faction, ambition, biographie d'origine (HTML/texte, via le bouton Modifier), apparence, personnalité, origines, relations, notes, ennemis et domaines.
- Les nouveaux champs narratifs restent stockés dans les flags de l'acteur.

### Jets

Cliquer sur une compétence ou une motivation pour lancer le dialogue Atelier. Choisir compétence, motivation, dés, focus, détermination, plage de complication et difficulté annoncée par le MJ (D0–D10, D1 par défaut). Le nombre de dés (1 à 5 d20, 2 par défaut) et le seuil de complication (12 à 20, 20 par défaut) sont réglés par des curseurs gradués à valeur visible immédiatement. Le système déduit un point de détermination si utilisé ; la dépense de réserve personnelle est explicitement saisie. Il est possible de ne pas dépenser de point. Le dialogue Atelier calcule les succès et complications. Le même message de chat contient le résultat du dé, le seuil, la difficulté, le nombre de succès, la réussite ou l’échec, les succès excédentaires ou manquants et les complications. Une égalité entre succès et difficulté est une réussite ; D0 est valide. Les jets libres respectent le mode de message Foundry. Le jet enregistré est un événement, indépendamment du nombre de dés ou de son résultat.

### États DuneNexus sur les PJ

**MJ** — Clic droit sur le token d’un PJ, puis bouton doré aux trois cartes en bas de la colonne de droite du HUD. Un clic sur une ligne attribue ou retire l’état. Le nombre d’états actifs figure sur le bouton. Les états sont des effets Foundry sans changement mécanique de caractéristique, reconnaissables à leurs icônes. Les effets des autres modules ne sont pas supprimés. Pour un token non lié, utiliser sa fiche propre pour les jets.

**Catalogue** — Les six exemples de la maquette (Blessé, Étourdi, Déshydraté, Intimidé, Repéré et Épuisé) proposent +1 à la difficulté. Ce sont des suggestions de table. « Créer un état » enregistre un nom, une indication de contexte et un malus de +1 à +10 dans le catalogue du monde et attribue immédiatement l’état. Le retrait est manuel.

**Chat** — Au lancer, les états sont copiés dans la carte. Sans état, aucune section supplémentaire. Seul le MJ principal coche les malus pertinents. Chaque case modifie la difficulté de base du jet, son verdict, son surplus, le suivi et la ligne de statistiques existante. Les dés, la motivation, les complications, les destinataires et le coût initial restent inchangés. Le jet reste limité à D10. Retirer un état ne modifie aucun jet passé.

**Réserves** — Décider des malus avant de valider le surplus. Une validation engagée ou terminée et les préparations de talent déjà créditées verrouillent les malus. Pour les jets natifs interceptés, le rappel apparaît aussi. Comme le lanceur natif ne fournit pas toujours un résultat structuré, le MJ renseigne une seule fois la difficulté et les succès dans « Évaluer ce jet natif » pour activer le recalcul. Les commandes /roll restent hors périmètre.

### Impulsion et Menace : financement et surplus

- Les deux réserves communes sont les **compteurs natifs du système Dune**, pas des compteurs supplémentaires. Un MJ actif est nécessaire pour les mouvements automatiques.
- Le curseur de dés calcule le prix cumulé : 2d20 gratuits, 3d20 = 1 point, 4d20 = 3 points, 5d20 = 6 points. Pour un PJ, choisir une éventuelle réserve personnelle et la part d'Impulsion commune (préremplie à hauteur des points disponibles) ; le reste ajoute de la Menace. Pour un PNJ, le coût est déduit de la Menace. Le solde est vérifié à nouveau avant le lancer.
- Les options de talent permettent de déclarer des dés gratuits ou une réduction de coût. Pour un financement particulier, cocher « Financement géré manuellement ». Les relances et autres effets de talents ne sont pas automatisés.
- Un surplus ordinaire reste en attente dans **la même carte de chat**. Indiquer les points utilisés immédiatement (par exemple pour les effets d'une attaque), puis « Valider le surplus ». Seul le reste est ajouté à l'Impulsion commune (plafond de 6) ou à la Menace pour un PNJ. Une validation est définitive ; le résultat reste visible après reconnexion.
- Un jet à un seul d20 ou une préparation de Maître de bataille n'alimente pas la réserve commune. Pour une opposition, une assistance, un talent ou un contexte où le surplus se résout autrement, choisir « Surplus géré manuellement » avant le jet. Le module ne tente pas de déduire le type de conflit, ses effets ou les dépenses tactiques.
- Le MJ peut convertir une complication PJ en +2 Menace ou annuler une complication PNJ pour −2 Menace. Aucun mouvement de complication sans clic. Les jets cachés et leur validation restent réservés au MJ.
- Les demandes du MJ et les jets depuis la feuille Atelier utilisent le même dialogue. Le lanceur natif reste suivi pour les statistiques uniquement ; ses dépenses et surplus restent manuels. Les jets libres /roll ne sont pas modifiés.
- En l'absence de MJ actif ou si les paramètres natifs ne sont pas disponibles, les compteurs restent manuels. En cas d'opération non confirmée (coupure ou erreur serveur), vérifier les réserves avec le MJ avant de réessayer ; ne pas créditer à nouveau une opération potentiellement effectuée. Les modifications manuelles du tracker natif ne passent pas par la file DuneNexus : éviter de les effectuer pendant un achat ou une validation en cours.


Le module tente également de brancher le suivi sur le dialogue natif du système Dune 14.0.1. Cette instrumentation est expérimentale et peut ne plus fonctionner si le système change. Les jets libres `/dr`, macros numériques ou jets sans motivation explicite sont volontairement exclus : il est impossible de déduire une motivation à partir du seuil de réussite, surtout en cas de scores identiques. Utiliser de préférence les boutons de la nouvelle feuille.

## Permissions de consultation

- **Owner / MJ** : accès aux deux onglets et aux actions selon les règles de propriété du système.
- **Observer** : les deux onglets Jeu et Personnage & RP sont navigables en lecture seule. La navigation utilise des contrôles internes sans lien ni bouton de formulaire désactivé, activables au clic, avec Entrée ou Espace. Ils n’ouvrent pas le navigateur externe.
- **Limited** : la fiche s’ouvre directement sur Personnage & RP, avec identité, affiliation, biographie et portrait narratif. Aucun onglet Jeu ni données mécaniques, réserves, compteurs, talents/assets ou listes d’objets liés. Les blocs secrets natifs de biographie sont enrichis avec l’option secrets désactivée pour les non-propriétaires.
- Pour les Maisons, Observer peut consulter les deux onglets ; Limited ne voit que l’identité et Histoire & RP, sans rôles, domaines ou ennemis.
- La feuille Atelier des vrais PNJ est réservée au MJ : aucun contexte de jeu ou notes n’est rendu pour un joueur, même avec Observer ou Owner. Pour une confidentialité réelle, laisser les droits de document PNJ à **None** pour les joueurs dans Foundry. Le module ne modifie pas les permissions natives ni ne constitue une protection contre l’inspection de données déjà autorisées par Foundry.
- Les données affichées en Limited sont définies comme la partie RP partageable. Ce réglage n’altère pas les permissions natives des documents Foundry.

## Feuille PNJ

- Le vrai PNJ (Non-Player Character) possède un seul écran privé MJ : compétences, spécialisations, motivations, talents, atouts, traits et réserves pertinentes. Le nom, le rôle et la Maison restent modifiables depuis l’en-tête. Les compteurs XP et Détermination sont masqués pour les PNJ (leurs données natives existantes ne sont pas effacées).
- Choisir **Mineur / Notable / Majeur** dans le bandeau. Les PNJ existants commencent à **Non classé** : aucune statistique ne change sans intervention du MJ. Les catégories sont conformes au livre de base VF (p. 100 et aide de création). La catégorie est sauvegardée dans le flag d’acteur Atelier `npcProfile` ; elle n’altère pas la feuille native Dune.
- **Mineur** : le principe général de 4 à 8 remplace les motivations dans la feuille et les jets Atelier. Si tous les scores natifs sont égaux, leur valeur initiale est reprise si elle est valide ; sinon le principe démarre à 4 et reste réglable. Les scores et convictions natifs ne sont pas écrasés et réapparaissent au retour vers Notable, Majeur ou Non classé. Les talents déjà présents restent accessibles ; le bloc Talents vide est caché en lecture pour un mineur et revient en mode Modifier. Le lanceur natif du système Dune n’est pas modifié par cette classification : utiliser les boutons Atelier pour les jets de mineurs.
- **Notable / Majeur** : motivations et convictions individuelles, talents et atouts ; aucune répartition ou modification automatique des scores. Le MJ applique les règles de création et de conflit.
- Le champ **Notes du MJ** est directement modifiable, enregistré à la sortie du champ dans le flag `npcNotes`. Les notes RP et la biographie déjà saisies servent de texte initial tant qu’aucune nouvelle note n’a été enregistrée ; les anciennes données restent intactes et sont accessibles via la feuille native.
- Les personnages secondaires jouables (Supporting Character) ne sont pas pris en charge par DuneNexus pour le moment. Le type d’acteur, ses données et sa feuille native restent disponibles.
- Ni les PNJ ni les personnages secondaires ne sont ajoutés aux statistiques des motivations des PJ ou aux demandes de jets des joueurs.

## Feuille de Maison

- Armoiries, nom, monde d’origine, type de Maison, devise et traits.
- Domaines principaux et secondaires (domaine d’expertise, champ et détails) : ajout/édition dans un dialogue, glisser-déposer des objets domaine si disponibles.
- Les 13 rôles natifs de la Maison, avec les noms des titulaires, plus d’éventuels rôles personnalisés existants.
- Ennemis : nom, type, haine (0–20), raison et notes visibles sur la feuille aux propriétaires. Ajout, modification, suppression avec confirmation.
- Onglet Histoire & RP : biographie enrichie, éditable via le dialogue. Les données de la Maison restent dans les champs et objets natifs du système Dune ; pas de duplication ni de conversion destructrice.
- La feuille peut être utilisée sans importer un compendium ou saisir des données supplémentaires pour pouvoir fonctionner.

## Demander un jet (nouveauté v0.2)

1. Cliquer sur **MJ Control → Demande de jet** dans la barre de contrôles gauche, ou **Demander un jet** dans l’observatoire. Le raccourci Ctrl+Maj+J est aussi modifiable.
2. Choisir la difficulté D0 à D10 avec le curseur gradué (D1 par défaut, valeur affichée immédiatement), et une compétence imposée ou laissée au choix. Aucun texte à saisir. Choisir les personnages destinataires (tous les PJ éligibles cochés initialement). Le personnage attribué au joueur dans Foundry est choisi automatiquement ; si aucun PJ n’est attribué, son unique PJ propriétaire est utilisé. Les comptes sans PJ éligible ou possédant plusieurs PJ sans attribution valide figurent en tant que « Personnage non disponible » et sont grisés, pour éviter d’envoyer un jet au mauvais personnage. Aucune liste déroulante de personnage.
3. **Envoyer la demande** : la même fenêtre affiche le suivi par personnage en temps réel (en attente, réussite/échec, succès, complications, progression globale). Le suivi est non modal : le MJ peut continuer à sélectionner et manipuler les tokens sur la carte. Le MJ peut annuler les réponses restantes, ou fermer la fenêtre sans annuler la demande. Le bouton **Rouvrir le suivi**, dans la carte de demande du chat, ouvre de nouveau le suivi en temps réel, même après la fin ou l’annulation de la demande. Si la fenêtre est déjà ouverte, elle passe au premier plan. Les 10 dernières demandes restent consultables dans l’observatoire.
4. Chaque joueur sélectionné reçoit un message de demande et un popup non modal. Choisir la motivation, le nombre de d20 et le seuil de complication avec leurs curseurs, et les autres options habituelles, puis cliquer sur Lancer le jet. La difficulté est verrouillée ; la compétence l’est également si le MJ l’a imposée. Le MJ ne choisit pas la motivation à la place du joueur.
5. Le résultat apparaît dans une seule carte de jet et s’affiche dans le suivi MJ. Le MJ choisit la visibilité : **Public** (tout le groupe, valeur par défaut), **Privé** (joueur auteur et MJ) ou **Caché** (MJ uniquement). En mode Caché, le joueur reçoit uniquement une confirmation d’envoi, sans valeurs de dés ni verdict. Le MJ retrouve le résultat complet dans son chat, son suivi et l’observatoire. La demande elle-même reste réservée aux destinataires et aux MJ. Le mode Caché utilise la visibilité native Foundry ; ce n’est pas un mécanisme anti-triche contre l’inspection du client.

Un joueur peut fermer le popup sans répondre, puis reprendre la demande via son bouton dans le chat. Les joueurs hors ligne peuvent répondre à leur retour ; le popup de la dernière demande en attente se rouvre à la connexion, les autres restent accessibles dans le chat. Les demandes et leurs résultats sont persistés dans les messages Foundry. Un reçu sans résultat est également conservé sur le compte du joueur pour un jet caché, afin de bloquer une nouvelle réponse après reconnexion même si le message du résultat n’est pas disponible côté joueur. Le module bloque les doubles clics et les nouvelles réponses à une demande déjà résolue pour ce joueur. La simultanéité sur deux navigateurs connectés au même compte n’est pas garantie par un verrou serveur ; ne pas effacer les messages de demande/résultat avant d’avoir terminé le suivi.

## Observatoire MJ

Depuis la v0.4.5, chaque demande affiche la motivation choisie et, si la compétence était libre, celle effectivement utilisée, avec le résultat. Les filtres sont limités à Sessions et Personnage. Depuis la v0.4.6, seul le nom du personnage figure dans la sélection des destinataires, le suivi des demandes et les statistiques.

Le tableau affiche le volume et les pourcentages des motivations, les dominantes (ex æquo compris), une ventilation par personnage, les 50 derniers jets (date au format JJ/MM/AAAA, avec difficulté, succès et verdict lorsqu’ils sont disponibles) dans une section repliable, fermée par défaut à l’ouverture et conservant son état lors des actualisations, le suivi des dernières demandes. Filtrage par personnage et dernière session, les X dernières sessions (nombre sélectionnable selon les sessions enregistrées), ou toutes les sessions. Aucun export CSV. Seuls les PJ sont suivis ; le compte auteur est conservé en interne pour le routage et la validation des jets, sans affichage supplémentaire.

Les messages de jets sont marqués par des flags et le MJ actif principal maintient un journal persistant dans le paramètre de monde du module. Les messages réconciliés ne sont pas comptés deux fois et les enregistrements déjà collectés survivent à la suppression du chat. Depuis la v0.4.11, le MJ principal capture aussi les jets à la création ou lors de leur suppression, même si une écriture est déjà en attente. Un échec transitoire de sauvegarde est retenté à la synchronisation suivante. Si aucun MJ n'est connecté, les messages peuvent être réconciliés à son retour à condition que l'historique du chat n'ait pas été effacé. Le menu est réservé au MJ ; ce n'est pas un dispositif de confidentialité contre un joueur qui inspecterait directement les données du monde. Aucun service externe.

Les sessions sont détectées automatiquement à partir des horodatages des jets PJ réellement enregistrés : la première commence au premier jet ; une nouvelle session commence uniquement lorsqu’un écart **strictement supérieur à 48 heures** sépare deux jets consécutifs (y compris les jets récupérés après reconnexion). Traverser minuit, recharger Foundry ou rester connecté n’ouvre pas artificiellement une session. Aucune action du MJ. Les anciennes limites manuelles de la v0.3 sont ignorées et l’ensemble des jets historiques est regroupé selon la même règle. Une séance sans jet enregistré ne peut pas être détectée ; deux séances séparées de 48 heures ou moins forment une seule session. Le suivi des demandes de jets reste consultable indépendamment du filtre de statistiques.

## Sauvegarde JSON des statistiques (MJ)

Dans **Configurer les paramètres → Paramètres des modules → Dune — Atelier de jeu → Sauvegarde des statistiques → Exporter / importer** :

- **Exporter les statistiques** : synchronise d’abord l’historique disponible, puis télécharge un JSON horodaté contenant tous les jets archivés (tous personnages, toutes sessions, motivations, compétences, dates, difficultés, résultats et identifiants). Ce fichier permet de reconstituer les sessions à l’identique. Ne contient pas les fiches de personnage ni les soldes de réserves personnelles.
- **Importer les statistiques** : sélectionner le JSON ; le format et les entrées sont vérifiés avant confirmation. Le fichier est fusionné avec l’historique du monde : aucun jet déjà enregistré n’est supprimé ou remplacé ; les doublons sont ignorés par identifiant de message. Il est donc possible de restaurer un ancien fichier sans écraser les jets plus récents. Le menu prévient si le fichier provient d’un autre monde.
- Sauvegarde et restauration réservées au MJ actif principal, avec écriture sérialisée avec les nouveaux jets. Le fichier est local : aucun service externe.
- Les réserves personnelles sont stockées dans les flags de l’Actor, non dans ce JSON : elles persistent dans le monde avec les autres données de la fiche. Pour sauvegarder également les personnages, faire une sauvegarde normale du monde Foundry. Utiliser des tokens PJ liés à leur fiche principale pour partager les mêmes réserves entre les scènes.

## Convictions dans le chat

La motivation choisie est soulignée en pointillé si sa conviction est renseignée. Survoler le nom pour l’afficher dans une infobulle texte. Le texte est enregistré avec le jet, sans HTML ni sections secrètes ; une modification ultérieure de la fiche ne modifie pas les messages déjà publiés. Le comportement est valable pour les nouveaux jets Atelier (libres, demandés et jets de talent) ; les jets natifs identifiés par l’intégration expérimentale affichent aussi un libellé de motivation avec infobulle, sans réécrire leur résultat. Les anciens messages ne sont pas modifiés.

## Contrôle après installation (sur un monde de test)

- Après mise à jour, vider le cache de la page (Ctrl+F5 dans un navigateur), rouvrir le PJ, basculer Jeu → Personnage & RP → Jeu. Ajouter un talent puis un asset via Ajouter, ouvrir leur fiche native et envoyer leur titre au chat.
- Ouvrir un PJ existant, vérifier ses cinq compétences, ses drives/convictions, ses focus, ses talents et ses assets.
- Modifier un focus puis rouvrir ; tester les compteurs de détermination.
- Vérifier que le bloc Réserves personnelles est absent sans talent éligible. Ajouter Maître de bataille, vérifier la réserve à zéro, lancer son test de préparation Combat D1, dépenser un point, puis vider la réserve en fin de conflit. Vérifier qu’aucun jet ordinaire ne crédite la réserve, que la suppression du talent la masque et que le surplus du test de préparation ne crédite pas l’Impulsion commune. Tester également une réserve manuelle en mode Modifier.
- Vérifier l’absence des jauges de compétences et de vie/conflit sur les feuilles PJ et PNJ.
- Exporter les statistiques en JSON, archiver le fichier, faire un nouveau jet puis réimporter le premier fichier : le nouveau jet doit rester et les doublons être ignorés. Sur un monde de test vide, restaurer le fichier et vérifier les sessions et totaux.
- Effectuer deux jets avec des motivations différentes de valeur égale. Vérifier deux colonnes distinctes dans l'observatoire. Vérifier le pointillé et le texte au survol uniquement sur la motivation avec conviction non vide.
- Tester avec deux comptes joueurs et un MJ connecté. Annuler un dialogue sans lancer : aucun événement ne doit être ajouté. Tester également le partage d’un talent et d’un asset avec description/effet ; vérifier que la carte est unique et que les notes personnelles ou sections secrètes n’apparaissent pas.
- Sur le compte MJ, envoyer une demande D2 à tous. Vérifier la transformation du popup MJ en suivi, puis lancer un jet depuis chaque client joueur, une motivation différente pour chacun.
- Déplacer le curseur de D0 à D10 (souris ou clavier) et vérifier que la valeur affichée suit le déplacement. Vérifier la difficulté effective dans le popup joueur, puis les curseurs de 1 à 5 d20 et de complication de 12 à 20, en contrôlant les valeurs dans le résultat du jet.
- Fermer le suivi avant les réponses, le rouvrir dans la carte de demande du chat, puis vérifier sa mise à jour et sa réouverture après la dernière réponse. Vérifier qu’un second clic ne crée pas de doublon.
- Vérifier les destinataires automatiquement associés à leur personnage et l’absence de liste de personnages. Contrôler que la date des derniers tests ne contient aucune heure.
- Envoyer une demande à un sous-groupe : vérifier que les autres joueurs ne reçoivent pas le popup. Tester la difficulté verrouillée et la compétence libre/imposée.
- Tester D0 et une difficulté élevée dans les jets libres, puis les résultats publics, privés et cachés (vérifier le chat de l’auteur, d’un autre joueur et du MJ). Vérifier qu’il n’y a qu’une carte de résultat par jet, y compris les complications.
- Fermer puis reprendre le popup d’un joueur depuis la carte de demande, puis tester le double clic et une demande annulée. Tester également une reconnexion.
- Avec deux joueurs, tester l'achat simultané de dés avec un seul point commun disponible : une seule dépense doit être acceptée. Vérifier le financement mixte, les jets PNJ, le remboursement en cas de publication échouée, le plafond de 6, les dépenses immédiates et la validation unique du surplus ; fermer puis rouvrir le monde. Tester aussi le mode manuel, la préparation de Maître de bataille et les jets cachés.
- Tester un jet natif pour vérifier si l'instrumentation native est disponible sur votre installation.
- Tester un jet privé, rafraîchir l'observatoire, supprimer un message déjà collecté et vérifier que le journal reste présent.
- Vérifier les icônes de la fenêtre de personnage (fermeture, réduction et menu de configuration) après ouverture.
- Vérifier MJ Control dans la colonne native de gauche et ses deux sous-boutons, ainsi que son absence sur un compte joueur. Après chacun des deux sous-boutons, vérifier la sélection et le déplacement des tokens, même pendant le suivi MJ. Vérifier également l’ouverture des autres dialogues (réserves, santé, talents, assets, édition et jets).
- Vérifier qu’aucun bouton de démarrage de session n’est présent. Après plusieurs séances espacées de plus de 48 h, vérifier « Dernière session », « 2 dernières sessions » et « Toutes les sessions ».
- Tester Owner, Observer et Limited depuis un compte joueur : les onglets de navigation restent accessibles pour Observer, sans ouverture du navigateur externe, Limited ouvre directement le RP sans onglet Jeu. Vérifier également l’absence des actions de modification et des blocs secrets pour les lecteurs.
- Ouvrir un PNJ existant : sélectionner Mineur, changer le principe général, faire un jet et vérifier son seuil. Passer à Notable/Majeur et vérifier la conservation des scores natifs. Saisir une note, fermer puis rouvrir ; tester depuis un compte non-MJ. Vérifier que les curseurs rapides n’apparaissent que sur les vrais PNJ (y compris les mineurs) et non sur les PJ. Les personnages secondaires gardent leur feuille native ; ni PNJ ni personnages secondaires ne sont dans les statistiques PJ.
- Ouvrir une Maison existante : vérifier les armoiries, l’identité, les rôles, les domaines, les ennemis et la biographie. Vérifier le fond parchemin jusqu’au bas de la fiche dès l’ouverture, en lecture, en édition et après défilement, sans redimensionnement préalable. Ajouter un domaine principal puis le convertir en secondaire, créer/modifier un ennemi et vérifier la persistance.
- Désactiver le module après le test : les champs natifs restent dans le système et les flags supplémentaires restent stockés dans le monde.

## Maintenance du code

La v0.5.1 est une révision technique sans évolution fonctionnelle prévue. Consulter [l’architecture](docs/ARCHITECTURE.md) pour le découpage des modules, les invariants de compatibilité et le détail des optimisations.

## Validation et limites

- Tests automatisés Node.js : `node --test tests/*.test.mjs` (92 tests à la livraison). Tests de logique et intégration sur API Foundry simulée.
- Le module reprend le modèle de données et les signatures d’API de la v0.4.11 ; les nouveaux champs PNJ utilisent des flags Atelier indépendants. **Pas d'exécution dans un véritable monde Foundry** dans cet environnement. Compatibilité ciblée, non certifiée ; sauvegarder et tester.
- Les fichiers HTML dans docs sont des aperçus statiques avec données fictives, non fonctionnels. Ils ne représentent pas les nouveaux popups ni la barre native de Foundry.
- La difficulté, les verdicts et les demandes sont gérés par le lanceur Atelier ; le suivi natif reste expérimental et ne change pas l’interface de jets du système d’origine.
- La détection automatique utilise un catalogue explicite de talents vérifiés, pas une analyse libre du texte. Les autres talents ou effets maison se gèrent avec une réserve manuelle. Le début et la fin d’un conflit restent à l’appréciation de la table.
- Cette v0.5 est en français et cible les acteurs Player Character, Non-Player Character et House. Les acteurs Asset et Supporting Character gardent leurs fiches natives. Les statistiques continuent de cibler les PJ uniquement.
- Édition de la biographie : le dialogue présente le contenu HTML d'origine lorsqu'il existe ; il ne propose pas encore un éditeur WYSIWYG.
- Installation manuelle ou par le manifeste GitHub. Les mises à jour sont proposées par Foundry selon sa vérification des versions.

Sources techniques :
- https://foundryvtt.com/packages/dune
- https://gitlab.com/fvtt-modiphius/foundryvtt-dune-system (template.json, modules/actor/sheets/character.js, modules/dice/roll.js, modules/apps/pools.js, templates/apps/roll2.html).
- https://foundryvtt.com/api/v14/modules/foundry.applications.sheets.html
- https://foundryvtt.com/api/v14/functions/hookEvents.getSceneControlButtons.html
- https://foundryvtt.com/api/v14/interfaces/foundry.SceneControl.html

Le module n’est pas affilié à Modiphius ni aux mainteneurs du système Dune.
