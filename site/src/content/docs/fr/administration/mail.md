---
title: Mail
description: Envoyer les e-mails de compte et de notification des stories par un serveur SMTP.
---

Kanop envoie ses e-mails par un relais SMTP que vous configurez. Tant que `spring.mail.host` n'est pas défini,
aucun e-mail ne part : ni réinitialisation de mot de passe, ni activation de compte, ni notification de story.
Une fois le relais configuré, Kanop envoie :

- les liens de réinitialisation du mot de passe, demandés depuis la page de connexion ;
- les liens d'activation des comptes inscrits par eux-mêmes, qui restent inactifs tant que le lien n'est pas
  suivi, et un avis au propriétaire d'une adresse que quelqu'un a tenté d'inscrire de nouveau, voir
  [Inscription](/fr/administration/configuration/#inscription) ;
- quand un utilisateur change son e-mail, un lien vers la nouvelle adresse, qui ne s'applique qu'une fois
  suivi, et un avis à l'adresse actuelle ;
- un avis à l'ancienne adresse chaque fois que l'e-mail d'un compte change, pour que son propriétaire apprenne
  un changement fait par quelqu'un d'autre ;
- les notifications aux personnes qui suivent une story quand elle est commentée, qu'un commentaire est
  modifié, ou qu'elle change d'état. Elles sont regroupées par opération et écrites dans la langue de chaque
  utilisateur, qui peut les désactiver dans **Paramètres → Notifications**. Voir
  [Notifications](/fr/user-guide/notifications/) ;
- les [invitations](/fr/user-guide/projects-and-roles/#invitations) à un projet ou à une équipe, avec le lien
  pour créer un compte ou prendre le rôle, dans la langue de la personne qui invite ;
- aux autres administrateurs actifs, un avis chaque fois que quelqu'un reçoit ou perd le droit
  d'administrateur, avec son auteur et l'heure, pour qu'un droit donné avec une session volée ne passe pas
  inaperçu.

L'expéditeur est `KANOP_MAIL_FROM` (`kanop@localhost` par défaut), avec le nom du produit comme nom affiché :
Kanop, sauf si l'instance a sa propre [personnalisation](/fr/administration/branding/#e-mails). L'objet
commence par `[<nom du produit>]`, la signature donne le nom du produit et `KANOP_PUBLIC_URL`, et les liens des
e-mails sont construits à partir de `KANOP_PUBLIC_URL`.

## L'essayer avec Mailpit

Le profil `mail` sert au développement seulement : il envoie à Mailpit sur `localhost:1025`, sans chiffrement
ni authentification. Démarrez Mailpit, puis lancez Kanop avec ce profil, ici depuis l'archive de la version :

```bash
docker run -d --name mailpit -p 127.0.0.1:8025:8025 -p 127.0.0.1:1025:1025 axllent/mailpit:v1.33.0
SPRING_PROFILES_ACTIVE=mail bin/kanop
```

Les messages s'affichent sur http://localhost:8025.

## Votre relais de messagerie

En production, renseignez les propriétés standard `spring.mail.*` de Spring Boot ; le profil `mail` n'est pas
nécessaire. Utilisez le port de soumission avec authentification, et exigez STARTTLS : le mot de passe ne
circule alors jamais en clair, et Kanop refuse un relais qui ne le propose pas :

```bash
export KANOP_MAIL_FROM=kanop@example.org
export SPRING_MAIL_HOST=smtp.example.org
export SPRING_MAIL_PORT=587
export SPRING_MAIL_USERNAME=kanop@example.org
export SPRING_MAIL_PASSWORD=...
bin/kanop \
  --spring.mail.properties.mail.smtp.auth=true \
  --spring.mail.properties.mail.smtp.starttls.enable=true \
  --spring.mail.properties.mail.smtp.starttls.required=true \
  --spring.mail.properties.mail.smtp.ssl.checkserveridentity=true
```

Pour un relais qui chiffre dès le premier octet, sur le port 465, indiquez `SPRING_MAIL_PORT=465` et
`--spring.mail.properties.mail.smtp.ssl.enable=true` à la place des deux propriétés `starttls`.

Avec l'image Docker, placez les arguments `--spring.mail.*` après le nom de l'image, voir
[Image Docker](/fr/administration/deployment/#image-docker), ou écrivez-les en variables dans le fichier
d'environnement, comme dans la [liste de contrôle de production](/fr/administration/production-checklist/#configuration-minimale).

Pour vérifier le relais, demandez une réinitialisation du mot de passe de votre propre compte depuis la page de
connexion. Le point d'accès de santé ne teste pas la connexion au relais : `/actuator/health` reste `UP` même
quand le relais est injoignable.
