# Dosage de liquides · Maquette V3

Ce dossier est une copie de travail issue du dossier `dosage-v2` d’`urban-halibut`.
Lancer `python3 -m http.server 8081 --bind 127.0.0.1` depuis ce dossier, puis ouvrir
`http://127.0.0.1:8081/` dans un navigateur. Choisir un compte fictif à l’écran de connexion.

Le client accède à la carte, aux favoris et au formulaire. Le technicien gère les
réserves, le catalogue, les sélections et les annonces. L’administrateur et le
développeur accèdent aussi aux comptes et au journal. Les comptes illustrent la
navigation liée aux rôles. Toute personne qui ouvre la maquette peut choisir un compte.

Les dates de programmation sont inclusives et suivent la date locale du navigateur.
Si plusieurs sélections sont actives, la plus récemment commencée est proposée par
défaut. Une annonce datée peut ouvrir sa sélection active. Les stocks, recettes,
annonces et historiques sont locaux au navigateur et utilisent le préfixe `dosageV3`.
Le service est une simulation locale. La maquette ne communique avec aucun appareil.
