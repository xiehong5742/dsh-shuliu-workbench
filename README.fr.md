# 数流工坊 (Shuliu Workbench)

[中文](README.md) | [English](README.en.md) | [日本語](README.ja.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português](README.pt.md) | [한국어](README.ko.md)

Shuliu Workbench est un éditeur de flux de données local open source, ainsi qu'un plugin Cordis pour DeepSeek Harness. Les sources de données, le nettoyage, l'agrégation et les graphiques sont tous représentés par des nœuds sur un canevas. Les utilisateurs peuvent d'abord glisser, connecter et configurer les étapes, puis exécuter l'ensemble du flux ou un seul nœud.

## Démarrage local

Nécessite Node.js 22.12+. Depuis le répertoire racine des sources, exécutez :

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Ouvrez [Shuliu Workbench](http://127.0.0.1:4317). Le premier lancement affiche un exemple allant des commandes de vente à un graphique comparatif par région. Cliquez sur « Nouveau » en haut pour enregistrer un canevas vide.

Le workbench n'écoute que sur `127.0.0.1`. Utilisez `npm.cmd start -- --port 4320 --data C:\Data\shuliu` pour spécifier un port et un répertoire de données. Chaque instance en cours d'exécution doit utiliser son propre répertoire de données.

En mode autonome, définissez `DEEPSEEK_API_KEY` via une variable d'environnement ou le fichier `.env` à la racine du projet. `DEEPSEEK_MODEL` utilise par défaut `deepseek-v4-flash`. Les appels au modèle n'envoient que l'objectif, les besoins des étapes, les noms de champs et les paramètres d'opération en amont nécessaires. Les lignes de données des fichiers restent sur votre machine.

## Installation dans DeepSeek Harness

L'installation utilise le format de bundle natif `dsh`. Dans le répertoire contenant le paquet de publication, exécutez les commandes suivantes. Vous pouvez remplacer `web` par le nom d'un profile compatible que vous utilisez.

```powershell
dsh plugin --profile web add ./dsh-shuliu-workbench-0.1.2.tgz
dsh --profile web
```

Si le `dsh.cmd` fourni avec l'édition Windows desktop n'est pas dans votre PATH, vous pouvez l'appeler directement. Par exemple, dans PowerShell :

```powershell
$dsh = Join-Path $env:LOCALAPPDATA 'Programs/DeepSeek Harness/resources/runtime/cli/bin/dsh.cmd'
& $dsh plugin --profile desktop add ./dsh-shuliu-workbench-0.1.2.tgz
```

Sélectionnez « 数流工坊 » (Shuliu Workbench) dans la barre latérale de Harness. Si la barre latérale manque de place, passez par « Plus ». La commande locale `/shuliu` renvoie également l'adresse du workbench. Vous pouvez ouvrir directement [le workbench lancé par Harness](http://127.0.0.1:4318). L'outil du modèle s'appelle `shuliu_workbench` ; lorsqu'on lui passe `goal`, il génère un lien de brouillon à relire.

Le plugin utilise les identifiants de modèle configurés via le service LLM de Harness. L'adaptateur par défaut est `deepseek-official` et le modèle `deepseek-v4-flash`. Avant le lancement, vous pouvez définir `SHULIU_HARNESS_PROVIDER`, `SHULIU_HARNESS_MODEL`, `SHULIU_PORT` ou `SHULIU_DATA_DIR`. En mode Harness, le répertoire de données par défaut est `DSH_HOME/shuliu-workbench`.

Utilisez `dsh --profile web --dump-config` pour inspecter la couche du plugin `shuliu-workbench`. Référence du framework : [documentation de conditionnement des plugins DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/develop/basic/publish.zh.md).

## Paquets de publication et documentation

Téléchargez le paquet d'installation depuis [v0.1.2 Release](https://github.com/xiehong5742/dsh-shuliu-workbench/releases/tag/v0.1.2) :

- `dsh-shuliu-workbench-0.1.2-portable.tgz` — **version recommandée**. Contient l'interface précompilée et toutes les dépendances de production à versions figées ; aucune compilation de l'interface ni marketplace de plugins supplémentaire n'est nécessaire.
- `dsh-shuliu-workbench-0.1.2.tgz` — version standard.

Pour les étapes d'installation détaillées, la méthode de vérification SHA-256 et les notes de compatibilité, consultez [INSTALL.md](INSTALL.md). Les conditions de licence figurent dans [LICENSE](LICENSE) et l'historique des versions dans [CHANGELOG.md](CHANGELOG.md).

## Mode d'emploi

1. Dans la bibliothèque de nœuds, cliquez sur « Ajouter une source de données » et choisissez un fichier local UTF-8 CSV, TSV, JSON ou XLSX, ou saisissez une URL de données HTTPS publique. Pour un XLSX, vous pouvez sélectionner une feuille de calcul ; la première est utilisée par défaut. Le JSON prend en charge les tableaux d'objets, ainsi que les tableaux d'objets encapsulés dans `rows` ou `data`. Chaque entrée est limitée à 10 MB, 50,000 lignes et 200 colonnes.
2. Déplacez les nœuds sur le canevas. Faites glisser le point de sortie à droite d'un nœud vers le point d'entrée à gauche d'un autre nœud. Chaque port d'entrée accepte une seule liaison ; les nœuds d'association à deux entrées utilisent deux ports distincts pour la table de gauche et celle de droite. Cliquez sur une liaison pour la supprimer.
3. Ajoutez des étapes métier depuis la bibliothèque de nœuds. Vous pouvez d'abord rédiger un besoin et l'enregistrer, puis connecter les données et configurer le code. Vous pouvez aussi saisir un objectif final, choisir « Décomposer l'objectif avec l'IA », relire le brouillon puis cliquer sur « Appliquer au canevas ». Un orchestrage complet crée une nouvelle version du flux de travail. Les nœuds non référencés par le brouillon restent consultables dans la version d'origine.
4. Cliquez sur un nœud pour voir sa description métier, son besoin d'origine, son code d'implémentation et ses versions. Le panneau de code affiche un programme JSON exécutable. Le moteur d'exécution interprète les opérations et paramètres validés. Un nœud métier dont le code est vide peut rester à l'état de brouillon ; l'exécution vous invitera à le configurer.
5. Utilisez « Exécuter ce nœud » pour lancer l'étape sélectionnée et ses étapes en amont, ou « Exécuter le flux » pour l'ensemble du canevas. Chaque nœud exécuté avec succès permet de prévisualiser un tableau ou un graphique et d'exporter le CSV complet. L'aperçu du tableau affiche les 200 premières lignes ; le graphique trace au maximum 50 enregistrements valides.

## Versions et traçabilité des données

- **Versions du flux de travail** enregistrent l'objectif, la position des nœuds, les références de versions d'étapes et les liaisons. Via « Historique des versions », vous pouvez prévisualiser les canevas passés et leurs exécutions correspondantes ; une restauration crée une nouvelle version du flux. Les versions dont les modifications n'affectent pas l'exécution (comme un déplacement de mise en page) permettent de consulter l'exécution d'origine, et la zone de résultats conserve le numéro de version du flux d'origine.
- **Versions d'étape** conservent le besoin d'origine du nœud et chaque modification enregistrée. Chaque version contient le besoin, la description métier, le programme d'implémentation, la source, la version appliquée et l'horodatage. Vous pouvez restaurer une version isolément comme nouvelle version d'étape. Le workbench n'enregistre pas sur disque les conversations avec le modèle ni les brouillons non appliqués.
- **Enregistrements d'exécution** lient la version du flux, les versions d'étapes, la version du moteur d'exécution et le SHA-256. Chaque nœud consigne son implémentation, ses entrées en amont et la somme de contrôle du résultat. Lors de l'import d'une source de données, un instantané immuable est enregistré ; un nouvel import ou un remplacement crée une nouvelle version du nœud. Les résultats d'exécution d'origine peuvent être interrogés par version historique ou par numéro d'exécution.
- **Versions de l'application** sont marquées par `package.json`, `CHANGELOG.md` et les étiquettes Git `vX.Y.Z`. Le nom du fichier d'installation contient la même version. Après validation, utilisez `npm version patch|minor|major` pour incrémenter la version et créer l'étiquette de publication. Le dépôt de sources peut revenir à la version initiale avec `git switch --detach v0.1.0` ; l'utilisation du `.tgz` correspondant archivé permet de revenir en arrière sur le plugin Harness. Avant un retour en arrière, sauvegardez le répertoire de données et vérifiez `release.format`. Les données d'instantané de version n'incluent pas les binaires des versions antérieures de l'application. L'exécution utilise toujours la version installée actuellement.

Le répertoire de données local contient `project.json`, `data/` et `results/`. Après avoir arrêté le workbench, vous pouvez copier l'ensemble du répertoire pour le sauvegarder. La version actuelle utilise un seul projet et un modèle exécuté localement. Les sources de données doivent être importées comme instantanés tabulaires. Les bases de données et les connecteurs à actualisation continue peuvent être ajoutés via la couche des sources de données.

## Développement et publication

```powershell
npm.cmd run build
npm.cmd test
npm.cmd pack
```

Pour le développement, lancez d'abord `npm.cmd start`, puis `npm.cmd run dev` pour démarrer un serveur Vite avec un proxy API local. Les points d'entrée de l'implémentation sont `src/main.jsx`, `lib/operations.mjs`, `lib/store.mjs`, `lib/planner.mjs` et `plugin.mjs`.

La conception du modèle de flux de travail, des nœuds d'opération et de l'éditeur s'inspire respectivement de [KNIME core](https://github.com/knime-oss/knime-core), [KNIME base](https://github.com/knime-oss/knime-base) et [KNIME workbench](https://github.com/knime-oss/knime-workbench). L'implémentation a été écrite de manière indépendante et est publiée sous licence Apache-2.0.
