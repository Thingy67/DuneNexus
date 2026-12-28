# v0.7.1 alpha — Icône des états

- Trois cartes dorées en éventail avec un losange central, centrées dans le bouton natif du HUD indépendamment de ses marges internes. Pastille compacte en haut à droite.
- Dimensions du bouton et gestion des états inchangées. Vérification sous Chromium avec un HUD simulé de 24 à 36 px, avec et sans pastille.

# v0.7.0 alpha — États des PJ

- Commande spécifique dans la colonne droite du HUD natif et effets illustrés, sans intercepter le clic droit.
- Six états proposés et catalogue personnalisé par monde. Instantané des états sur chaque jet de PJ pris en charge.
- Cases du MJ principal sur la carte existante, recalcul du verdict, des demandes, du surplus et des statistiques sans relancer les dés.
- Verrouillage après traitement des réserves. Saisie initiale MJ pour les jets du lanceur natif.
- 92 tests Node et scénario Chromium avec API simulée. Validation en session réelle Foundry v14 à effectuer.

# v0.6.0 alpha — Impulsion et Menace natives

- Financement des dés supplémentaires dans le dialogue de jet : coût cumulé, réserve personnelle, Impulsion commune, différence en Menace ou achat PNJ en Menace. Options de talents et dérogations manuelles.
- Surplus dans la même carte : dépenses immédiates, validation du reste avec plafond de 6 pour l'Impulsion commune, Menace pour les PNJ. Pas de versement automatique pour une assistance à 1d20, une préparation personnelle ou un jet marqué spécial.
- Conversion explicite des complications par le MJ, protection contre la double validation et traitement des opérations par le MJ actif principal.
- Aucun changement des fiches, compendiums, règles d'initiative ou exports des statistiques. Le lanceur natif conserve sa gestion manuelle.
- 86 tests automatisés réussis. L'intégration native et multijoueur doit encore être validée en session réelle.

# v0.5.7 alpha — fond de la fiche Maison

- Le fond parchemin couvre aussi la zone de défilement de la fenêtre Maison ; le folio s’étend avec le contenu, même à l’ouverture et lorsque les champs d’édition débordent de la hauteur visible.
- Correction limitée au style de la Maison, dans les deux onglets. Aucune modification des données, des actions ou des autres fiches.
- 78 tests automatisés réussis. Vérification visuelle dans Foundry v14 à confirmer.

# v0.5.6 alpha — périmètre des fiches

- Curseurs de score rapides uniquement sur les vrais PNJ, pour le MJ ; aucune modification des fiches PJ en lecture ou en édition.
- Personnages secondaires (Supporting Character) laissés au système natif : aucune inscription de feuille alternative, aucune suppression de données ou de type d’acteur.
- Observatoire repliable et autres fonctionnalités conservés.
- 76 tests automatisés réussis. Vérification réelle sous Foundry v14 à confirmer.

# v0.5.5 alpha — raccourcis MJ et observatoire

- Curseurs de modification rapide des compétences et motivations des PJ, PNJ et personnages secondaires, accessibles uniquement au MJ, dans les lignes existantes. Principe général des PNJ mineurs inclus.
- Intervalle de 4 à 8 étendu si le score existant est atypique. Actualisation immédiate du chiffre, écriture sur changement validé ; le mode Modifier et le fonctionnement natif des valeurs sont conservés.
- Section « Derniers tests » repliable, fermée par défaut à l'ouverture, état conservé pendant les actualisations.
- 75 tests automatisés réussis. Vérification visuelle et interaction dans un vrai monde Foundry v14 à confirmer.

# v0.5.4 alpha — jets cachés du MJ

- Trois modes de visibilité : Public (groupe), Privé (auteur et MJ), Caché (MJ uniquement).
- Les jets cachés utilisent les messages aveugles natifs de Foundry, avec masquage supplémentaire de la carte de résultat côté joueurs et confirmation sans verdict.
- Le suivi, les statistiques et les réserves conservent leur fonctionnement. Un reçu sans résultat protège contre une nouvelle réponse après reconnexion.
- 72 tests automatisés réussis, dont 3 nouveaux tests pour les modes, l'affichage et la reconnexion. À confirmer dans une véritable session multijoueur Foundry v14.

# v0.5.3 alpha — lisibilité de MJ Control

- Pictogramme du ver des sables agrandi de 35 % (uniquement le dessin, sans modifier la taille du bouton ni les commandes natives).
- Aucun changement des fonctionnalités ni des données.

# v0.5.2 alpha — distribution GitHub

- Nom affiché DuneNexus ; identifiant interne dune-atelier conservé.
- Ajout des URL de manifeste et d’archive versionnée.
- Aucun changement des scripts, templates, styles ni des données par rapport à la v0.5.1.

# v0.5.1 alpha — maintenance interne

- Découpage du point d’entrée monolithique en modules ES spécialisés, sans dépendance supplémentaire.
- Mutualisation des contrôles de feuille, lecture des ressources et traitement des cartes de chat.
- Optimisation des projections statistiques (sessions, regroupements, historique et réponses aux demandes).
- Isolation des étapes du moteur de jets et commentaire des points sensibles : permissions, persistance, concurrence et restauration des soldes.
- Aucune migration : identifiant, API publique, flags, paramètres, données sauvegardées et format JSON conservés.
- Feuilles, templates, CSS, compendium externe et initiative inchangés.
- 69 tests automatisés réussis, dont les 64 tests de la version précédente. Vérification réelle sous Foundry v14 encore nécessaire.

# v0.5.0 alpha — refonte des trois fiches

- PJ : Soleil d’Arrakis, cuivre/sable sur anthracite, décor géométrique de dunes, portrait encadré, compétences et motivations parallèles, talents et atouts côte à côte, RP conservé.
- Maison : Archives du Landsraad, parchemin et bronze, armoiries et devise centrées, disposition identité / rôles / domaines, ennemis et Histoire & RP conservés.
- PNJ : palette terre cuite, bandeau explicite, fiche privée MJ sur un seul écran, sans XP, Détermination ni onglet RP ; notes MJ persistantes et reprise non destructive des anciens champs narratifs.
- Catégorie Mineur / Notable / Majeur (Non classé par défaut) dans les flags Atelier. Le Mineur a un principe général 4–8 en remplacement des motivations, pris en compte par les jets Atelier. Les anciens scores natifs restent intacts. Les personnages secondaires jouables gardent la fiche PJ et leurs droits.
- Comportement des jets, réserves, partage au chat, demandes MJ, historique et sauvegarde JSON inchangé pour les PJ. Aucun changement du système, du compendium ou de l’initiative.
- 64 tests automatisés réussis (logique, API simulée et branches de templates). À valider en vrai sous Foundry v14, notamment l’apparence et les interactions multijoueurs. Les permissions natives des PNJ ne sont pas changées automatiquement.

# v0.4.11 alpha — sauvegarde et restauration des statistiques
- Nouveau menu MJ dans les paramètres du module, avec export JSON complet et import non destructif (confirmation, validation du format, dédoublonnage par identifiant et avertissement de monde différent).
- Les dates et les détails de chaque jet sont conservés ; l’historique se reconstitue sans modifier les personnages ni les réserves.
- Capture des jets à la création et à la suppression avant écriture différée ; reprise des enregistrements en attente après un échec transitoire. Historique sauvegardé dans les paramètres du monde, réserves persistantes dans les flags des personnages.
- 57 tests automatisés, incluant la restauration d’un monde sans historique, le rechargement simulé, la suppression du chat et les imports répétés.

# v0.4.10 alpha — convictions dans les jets
- Dans les nouvelles cartes de jet Atelier, la motivation est soulignée en pointillé uniquement si elle possède une conviction non vide ; survol pour afficher son texte.
- Le texte public de la conviction est figé dans le message, échappé sans HTML exécutable ni blocs secrets. Aucun changement de l’historique existant.
- Le suivi des jets natifs identifiés ajoute un libellé avec infobulle lorsque la conviction est renseignée, sans toucher à leur résultat natif.

# v0.4.9 alpha — réserves personnelles contextuelles
- Suppression du bloc redondant Impulsion personnelle ; le bloc Réserves personnelles n’est affiché que si nécessaire.
- Détection de Maître de bataille (FR/EN et source de compendium), y compris sur les PJ/PNJ existants ; compteur individuel à zéro, lié au talent, persistance du solde et réutilisation d’une ancienne réserve unique de même nom.
- Jet de préparation Combat D1 depuis la réserve : crédit du surplus dans la même carte de chat, remplacement du solde du précédent conflit. Aucun crédit sur un jet de combat ordinaire. Réinitialisation manuelle en fin de conflit et corrections +/−.
- Création manuelle de réserves disponibles en mode Modifier ; aucun contrôle de dépense dans un popup sans point disponible. Aucune modification de l’Impulsion commune.

# v0.4.8 alpha — fiches allégées
- PJ, PNJ, personnages secondaires : suppression des jauges et boutons +/− de compétence, et du bloc Vie / conflit.
- Scores, focus, jets, détermination, XP et réserves personnelles inchangés.
- Mise en page des ressources adaptée au nombre de compteurs visibles. Données natives et anciens compteurs de vie stockés conservés, sans migration destructive.

# v0.4.7 alpha — onglets sans navigateur externe
- PJ, PNJ, personnages secondaires et Maisons : remplacement des liens href="#" par des contrôles internes sans URL, avec navigation au clic, Entrée ou Espace.
- Les onglets restent utilisables en Observer ; Limited reste limité au RP.
- Tests simulés couvrant les deux modèles de fiche et les quatre types d’acteur.

# v0.4.6 alpha — affichage par personnage
- Observatoire : suppression du tableau redondant par joueur et de sa colonne dans les derniers tests.
- Demandes de jets : sélection des destinataires, suivi MJ et résultats dans l’observatoire par nom de personnage seulement.
- Les comptes Foundry, identifiants de joueurs et données historiques sont conservés pour le routage des jets et la validation des réponses ; aucune migration destructive.
- L'état connecté/hors ligne et les indisponibilités restent visibles.

# v0.4.5 alpha — suivi des réponses et glisser-déposer
- Demandes de jets : motivation réelle affichée avec la réussite/l’échec, compétence réelle également si elle était au choix, dans le tableau et le suivi MJ.
- Filtres : Session et Personnage uniquement. La répartition par joueur est conservée.
- Glisser-déposer : copie des objets natifs du compendium, conservation des champs de jeu et des sources, sans réutiliser l'identifiant ni les permissions du compendium.
- 39 tests réussis, dont import simulé de Talent et d’Atout depuis un UUID de compendium.

# v0.4.4 alpha — demandes simplifiées et suivi réouvrable
- Derniers tests : date JJ/MM/AAAA uniquement ; les horodatages et la détection automatique des sessions restent inchangés.
- MJ : suppression des listes de personnages dans les destinataires. Attribution Foundry prioritaire, unique PJ propriétaire en secours ; désactivation des joueurs dont le choix resterait ambigu.
- Jets libres et demandés : curseurs gradués pour 1–5 d20 et complication ≥ 12–20, défauts 2d20 et ≥ 20, retour visuel et accessibilité clavier.
- Carte de demande dans le chat : bouton MJ « Rouvrir le suivi », y compris demandes terminées/annulées. La fenêtre non modale affiche les résultats déjà reçus et continue à se mettre à jour. Pas de doublon de fenêtre ni de demande.
- 37 tests automatisés réussis (API simulée). Aucun changement des données enregistrées.

# v0.4.3 alpha — partage des talents et assets
- L’icône de bulle sur les feuilles PJ, PNJ et personnages secondaires publie maintenant une carte complète plutôt que le titre seul.
- Talents : effets, description, faction et liens actifs vers compétence/motivation. Assets : qualité, caractère temporaire, mots-clés, description et utilisation.
- Notes privées et blocs HTML secrets exclus ; texte échappé, pas de duplication des descriptions identiques. Les champs vides ne sont pas inventés.
- 34 tests automatisés réussis (API simulée). Aucun changement du compendium ou des documents existants.

# v0.4.2 alpha — dialogues et contrôles de scène
- Conteneur racine DialogV2 sans attributs, conforme à Foundry v14 ; les classes de style et les événements sont liés à un élément enfant. Correction commune à tous les dialogues Atelier.
- Le curseur de difficulté reste fonctionnel si Foundry copie le contenu avant de l’afficher.
- Après Demande de jet ou Stats, réactivation native de Token Controls / Sélection, même si le dialogue échoue.
- Configuration puis suivi MJ dans une fenêtre non modale, sans bloquer la carte.
- 32 tests automatisés réussis (API simulée), sans modification des données existantes.

# v0.4.1 alpha — permissions de consultation
- Navigation en lecture seule via des liens non désactivés par le formulaire Foundry. Observer voit Jeu et Personnage & RP.
- Limited ouvre directement le RP, sans contexte mécanique ni listes d’objets. Les secrets natifs de biographie restent masqués.
- Même principe pour les feuilles PNJ, personnages secondaires et Maison.
- Portrait visible sans bouton grisé pour les utilisateurs non éditeurs.
- 30 tests automatisés réussis et rendu Handlebars vérifié pour Observer et Limited.

# v0.4.0 alpha
- Détection des sessions automatique : nouvelle session si deux jets PJ consécutifs sont espacés de plus de 48 h, aucun contrôle manuel. Recalcul de tout l’historique existant.
- Feuille PNJ/personnage secondaire compacte, mêmes actions de jet et RP, sans afficher XP/détermination si absents.
- Feuille de Maison : identité, rôles, domaines principaux/secondaires, ennemis et histoire. Édition de champs et objets natifs.
- Feuilles séparées par type d’acteur ; le type Asset reste inchangé.
- 28 tests automatisés réussis (API simulée).

# v0.3.0 alpha
- Contrôles MJ natifs : groupe MJ Control dans la barre gauche, icône originale de ver des sables, deux outils Demande de jet et Stats, réservés au MJ.
- Style de la fenêtre limité au contenu : les icônes d’en-tête natives ne sont plus écrasées.
- Suivi par sessions persistantes, démarrage manuel sans effacement, filtres par nombre de sessions. Anciennes données conservées dans une première session.
- Suppression du CSV et du bouton de réinitialisation destructif.
- 26 tests automatisés réussis (API simulée).

# v0.2.2 alpha — correctif Foundry v14
- Corrige la perte du contexte de la fiche dans les gestionnaires de clic : ajout de talents et assets, compteurs, jets, réserves, éditeurs et boutons de l’observatoire.
- Remplace les actions génériques par des actions préfixées pour éviter les collisions avec Foundry, notamment le bouton natif de changement d’onglet.
- Tests de régression : actions appelées avec le contexte ApplicationV2, ajout/ouverture/annonce/suppression d’objets et aller-retour entre onglets.
- 22 tests automatisés réussis (API simulée).

# v0.2.1 alpha
- Popup MJ simplifié : curseur entier D0–D10 avec valeur actualisée et graduations, suppression de la consigne. Aucune saisie textuelle.
- Les demandes historiques restent compatibles.

# v0.2.0 alpha
- Demande MJ : joueurs ciblés, difficulté D0–D10, compétence libre/imposée, contexte et résultat public/privé.
- Le popup MJ devient un suivi en direct après envoi, avec compteurs et annulation des réponses restantes.
- Popup joueur ciblé : motivation au choix, difficulté fixée par le MJ. Reprise depuis le chat.
- Difficulté saisissable sur les jets indépendants ; résultat réussite/échec et succès excédentaires/manquants dans la même carte.
- Observatoire et CSV enrichis, conservation des données v0.1, aucune nouvelle dépendance.
- Tests Node : logique et API simulée. Validation multijoueur réelle à effectuer sous Foundry v14.
