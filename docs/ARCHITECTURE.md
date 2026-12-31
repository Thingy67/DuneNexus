# Architecture — DuneNexus v0.7.0

Le système Dune natif, le compendium et les autres modules restent indépendants ; l’adaptateur de réserves utilise uniquement les paramètres de monde natifs.

## Organisation

| Fichier dans `scripts/` | Responsabilité |
|---|---|
| `main.mjs` | Point d’entrée Foundry : enregistrement des feuilles, menus, commandes, hooks et réexportation de l’API existante. |
| `model.mjs` | Fonctions de calcul indépendantes de Foundry : résultats, motivation, difficulté, regroupement, sessions et déduplication. |
| `foundry-ui.mjs` | Adaptation ApplicationV2 / DialogV2, permissions, curseurs, actions, contrôles et glisser-déposer communs. |
| `actor-data.mjs` | Profil PNJ, champs et notes associés. |
| `character-sheet.mjs` | Feuilles PJ et PNJ. Les personnages secondaires restent au système natif. |
| `house-sheet.mjs` | Feuille Maison et opérations propres aux domaines, rôles et ennemis. |
| `house-roles.mjs` | Projection des liens PJ / PNJ / postes vacants, repli sur le nom natif, validation des changements. |
| `sheet-art.mjs` | Vignettes locales des items dépourvus de véritable illustration, sans mutation des documents. |
| `reserves.mjs` | Détection et projection des réserves personnelles à partir des talents et flags existants. |
| `rolls.mjs` | Jets libres, demandes du MJ et préparation via talent : dialogue, validation, dés, ressources et publication. |
| `conditions.mjs` | Extension du HUD de token, effets natifs sans changes, catalogue de monde et instantané de jet. |
| `condition-chat.mjs` | Cases du MJ principal, recalcul sur la carte initiale et synchronisation avec les réserves et les statistiques. |
| `pools.mjs` | Calcul des coûts, financement, file d’opérations MJ, validation persistante et contrôles des cartes de chat. |
| `chat.mjs` | Cartes de chat, texte public nettoyé, métadonnées et adaptation optionnelle du lanceur natif. |
| `request-state.mjs` | Destinataires, validation de la demande, réponses et protections contre les doublons en cours. |
| `requests.mjs` | Dialogues MJ/joueur, suivi des demandes et actions des cartes de chat. |
| `history.mjs` | Archive des jets, file d'écriture du MJ actif principal, export/import des statistiques. |
| `backup.mjs` | Validation et fusion du format JSON de sauvegarde (version 1). |
| `backup-window.mjs` | Fenêtre d'export et d'import des sauvegardes. |
| `dashboard.mjs` | Projection en lecture seule de l'observatoire et des demandes. |

Le manifest continue à charger seulement `scripts/main.mjs`, qui importe les autres modules locaux. Aucun paquet npm, aucun cycle de dépendances, aucun service externe ajouté. Dans la branche de refonte, les illustrations WebP originales et leur feuille de style séparée restent locales ; les autres fonctionnalités et l’identifiant du module sont inchangés.

## Invariants à préserver lors de futures contributions

- L'identifiant `dune-atelier`, les noms des classes de feuille, actions et entrées d'API sont stables.
- Ne pas renommer ou réinterpréter les champs natifs de Dune, paramètres ou flags existants. Une modification de format nécessite une migration explicite.
- L'accès en lecture (observer/limited) n'autorise pas de mutation. Les feuilles des PNJ restent réservées au MJ ; les personnages secondaires restent sur la feuille native. Les curseurs de score sont réservés au MJ sur les PNJ uniquement.
- Un jet conserve l'identité exacte de sa motivation et produit une seule carte avec son résultat. Revalider demande, droits et ressources après l'évaluation asynchrone des dés.
- Les points personnels ne sont pas confondus avec l'impulsion de groupe. En cas d'échec de publication du chat, restaurer uniquement les soldes encore égaux aux valeurs écrites par notre opération.
- Une demande est représentée par son message de chat, et les réponses sont associées à la demande, au joueur et au personnage. Ne pas déduire une réponse d'un nom affiché.
- Seul le MJ actif principal écrit l'historique mondial. Conserver les événements capturés avant suppression du chat et les réessayer après une erreur transitoire. Les identifiants des messages garantissent la déduplication.
- Les sessions restent calculées à partir de l'écart de plus de 48 heures entre deux jets successifs. Aucun bouton de début/fin de session n'est nécessaire.
- Les sauvegardes JSON couvrent l'historique complet ; l'import fusionne sans doublons. Les réserves restent dans les données des acteurs et sont couvertes par la sauvegarde du monde Foundry.

## Intégration des réserves natives

- Les seuls soldes communs sont `dune.momentum` et `dune.threat`. Le MJ principal sérialise les demandes envoyées par les documents User (flags persistants) et vérifie à nouveau les permissions et les soldes. Les mises à jour natives rafraîchissent le tracker via leurs propres callbacks.
- Les achats et remboursements disposent d'un journal d'opérations GM dans le paramètre de monde `dune-atelier.poolLedger`. Les décisions sur un résultat caché sont traitées directement sur le MJ principal, sans enregistrer son surplus dans un reçu utilisateur.
- Le surplus et les conversions sont validés sur le message original via des flags persistants. Le verrou précède le mouvement de réserve ; une opération interrompue en cours n'est pas rejouée automatiquement, pour éviter un double crédit. Ce ne sont pas des transactions atomiques entre plusieurs documents : en cas de panne à mi-écriture, vérifier manuellement les compteurs. Les contrôles natifs manuels sont extérieurs à la file.
- La sauvegarde JSON des statistiques reste inchangée. Les réserves natives, les flags et le journal d'opérations sont couverts par la sauvegarde du monde Foundry, pas par l'export des motivations.

## Optimisations

- Un seul calcul des colonnes de motivations pour tous les groupes, et un seul instantané de l'historique par rendu de l'observatoire.
- Éviter les tris de listes déjà ordonnées et rechercher une frontière de session par dichotomie. Garder l'ordre stable lors de la fusion d'importations tardives.
- Construire un index temporaire des réponses pour les résumés des demandes : un parcours du chat, puis des recherches par clé. Recréer cet index à chaque projection afin de ne pas conserver d'état périmé.
- Ne pas reconstruire les événements déjà archivés pendant un rejeu du chat. La déduplication et la file de sauvegarde restent en place.
- Normaliser une seule fois les alias du catalogue des talents et indexer les réserves existantes par identifiant de talent. N'écrire aucune réserve pendant le simple affichage.
- Nettoyer les champs de description des cartes une seule fois et mutualiser les écouteurs communs des feuilles, en conservant leurs politiques propres de glisser-déposer.

Ces changements réduisent des parcours et allocations répétés ; aucun gain de temps en situation réelle n'est chiffré sans mesure dans Foundry.

## Vérification

Depuis le dossier du module, avec une version récente de Node.js :

```sh
node --test tests/*.test.mjs
```

Le jeu de tests couvre calculs, templates, API Foundry simulée, autorisations, jets, demandes, affichage, sauvegardes, réserves et compatibilité des données. Les tests ajoutés comparent notamment le calcul des sessions avec le comportement précédent, vérifient l'indexation des réponses et le rejeu de l'historique, ainsi que l'absence de cycles de dépendances.

Le rapport `TESTS.txt` est inclus. Les tests automatisés ne remplacent pas la validation d'un monde réel Foundry v14 en multijoueur.

Les révisions des états et la validation du surplus partagent la file du MJ principal. Une révision obsolète est refusée. Le message conserve la base et la sélection dans rollConditions. L’archive réconcilie les résultats modifiés à la reconnexion, par identifiant de message.
