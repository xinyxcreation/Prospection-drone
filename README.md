# 🌾 Module Agriculture — Event-drone

Nouveau module destiné au calendrier des travaux agricoles et à la prospection de détection de faune par caméra thermique.

## Fonctionnement

Pour chaque activité agricole :

1. période agricole estimée ;
2. type de récolte ou de fauche ;
3. niveau d'intérêt pour la prospection thermique ;
4. explication ;
5. communes / secteurs concernés.

La règle de prospection demandée est :

**début de la période agricole - 1 mois**

Le module affiche donc un indicateur :

> 🚁 Période favorable à la prospection thermique

environ un mois avant le début de la période concernée.

## Activités prévues

- 🌾 Moisson céréales
- 🟡 Récolte du colza
- 🌽 Récolte du maïs fourrage
- 🌽 Récolte du maïs grain
- 🌻 Récolte du tournesol
- 🌱 Fauche / ensilage

## Niveau d'intérêt

- ★ Faible
- ★★ Intéressant
- ★★★ Très intéressant

## Secteur initial

Châteaubriant / Loire-Atlantique.

## Fichiers

- `agriculture.json` : données agricoles
- `agriculture.js` : logique et rendu
- `agriculture.css` : style du module
- `integration-example.html` : exemple d'intégration dans Event-drone

## Important

Les périodes sont indicatives. Elles dépendent de l'année, de la météo, de la maturité des cultures, de la parcelle et des pratiques de l'exploitation.

Le module doit être alimenté à terme par des sources agricoles locales et actualisées. Il ne faut pas considérer les périodes comme des dates certaines d'intervention.

## Données 2026

Les données agricoles régionales disponibles indiquent notamment la présence de céréales, colza, tournesol et maïs en Loire-Atlantique / Pays de la Loire. Les périodes affichées dans ce prototype sont donc des fenêtres indicatives et non des prévisions officielles de récolte.


## Modules de prospection

L'application comprend trois espaces métier distincts :

- **Prospection** : suivi des prospects, visites, statuts, favoris, cartes de visite et demandes de devis.
- **Agences immobilières** : suivi des agences à démarcher, avec le même moteur de prospection.
- **Diagnostiqueurs immobiliers** : suivi des diagnostiqueurs, avec le même moteur de prospection.

Les modules Agences immobilières et Diagnostiqueurs utilisent des jeux de données séparés (`agencies` et `diagnosticians`) et des historiques de suivi conservés localement dans le navigateur.

## Ville de départ des modules de prospection

Le champ **Ville de départ** se trouve au-dessus du filtre **Distance**. Le choix est mémorisé dans le navigateur et conservé lors du changement de module.

La ville par défaut est **La Chapelle-Glain (44670)**. Les distances sont estimées à vol d'oiseau à partir du centre des communes, avec une petite marge indicative pour rejoindre l'adresse. Elles ne correspondent pas à un calcul d'itinéraire routier.

Villes préconfigurées : La Chapelle-Glain, Châteaubriant, Erbray, Nozay, Pouancé et Rougé.


## Version 1.7.0 — réglages et gestion du cache

- Ajout de l'onglet Réglages.
- Historique des villes, sélection d'une ville enregistrée et suppression d'une entrée.
- Enregistrement d'une ville par défaut.
- Indexation locale des événements par département et année dans IndexedDB.
- Suppression du cache par département/année, nettoyage des événements expirés et vidage du cache.
- Les favoris et états de prospection restent dans leur stockage séparé et ne sont pas supprimés lors du nettoyage du cache.

**Limite de la source actuelle :** le workflow existant ne récupère que le jeu de données de Loire-Atlantique. La sélection dynamique des départements et leur téléchargement ne peut être activée correctement qu'après configuration de sources événementielles pour les autres départements. Cette version ne prétend donc pas télécharger des départements non configurés.
