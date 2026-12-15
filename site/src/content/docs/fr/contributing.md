---
title: Contribuer
description: Signaler un bug ou une faille, proposer une modification de Kanop et signer l'accord de licence des contributeurs.
---

Le code source de Kanop est publié sur GitHub, dans le dépôt [hagnox/kanop](https://github.com/hagnox/kanop),
sous licence AGPL-3.0. Tout le monde peut y ouvrir des issues et des pull requests.

## Signaler un bug ou proposer une évolution

Ouvrez une [issue](https://github.com/hagnox/kanop/issues) en indiquant la version de Kanop, ce que vous avez fait,
ce que vous attendiez et ce qui s'est passé. Pour une modification importante, ouvrez l'issue avant d'écrire le
code, pour convenir d'abord de l'approche.

## Signaler une faille de sécurité

Ne signalez jamais une faille dans une issue publique. Utilisez le signalement privé de vulnérabilités de GitHub
sur [hagnox/kanop](https://github.com/hagnox/kanop/security/advisories/new) : le rapport n'est visible que par vous et
les mainteneurs. [SECURITY.md](https://github.com/hagnox/kanop/blob/main/SECURITY.md) précise ce qu'il doit contenir,
les versions qui reçoivent les correctifs et la suite donnée au signalement.

## Proposer une modification

[CONTRIBUTING.md](https://github.com/hagnox/kanop/blob/main/CONTRIBUTING.md) explique comment construire Kanop,
lancer les tests du backend, du frontend, de bout en bout et du site, formater le code et rédiger les messages de
commit. En bref :

1. Créez un fork du dépôt et une branche à partir de `main`.
2. Faites la modification, avec ses tests et sa documentation en anglais et en français.
3. Vérifiez que `mvn clean install` passe à la racine du dépôt.
4. Ouvrez une pull request vers `main` en expliquant ce qui change et comment vous l'avez testé.

## Accord de licence des contributeurs

Avant la fusion de votre première pull request, vous signez une fois
l'[accord de licence des contributeurs](https://github.com/hagnox/kanop/blob/main/CLA.md) (CLA, en anglais). Un
bot commente la pull request : vous signez en publiant en commentaire la phrase qu'il indique. Vous restez titulaire des droits d'auteur sur votre travail ;
l'accord permet à Hagnox, qui maintient Kanop, de le distribuer, y compris sous d'autres licences que l'AGPL-3.0.
Si vous contribuez dans le cadre de votre travail, votre employeur approuve d'abord l'accord ou signe l'accord
pour les entités, comme l'explique le CLA.
