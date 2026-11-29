# 数流工坊 (Shuliu Workbench) – Lokaler Editor für Daten-Workflows

[中文](README.md) | [English](README.en.md) | [日本語](README.ja.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português](README.pt.md) | [한국어](README.ko.md)

数流工坊 (Shuliu Workbench) ist ein quelloffener, lokaler Editor für Daten-Workflows und zugleich ein Cordis-Plugin für DeepSeek Harness. Datenquellen, Bereinigung, Aggregation und Diagramme werden allesamt als Knoten auf einer Arbeitsfläche dargestellt. Benutzer können Schritte zunächst verschieben, verbinden und konfigurieren und anschließend entweder den gesamten Ablauf oder einen einzelnen Knoten ausführen.

## Lokaler Start

Erforderlich ist Node.js 22.12+. Nachdem Sie das Stammverzeichnis des Quellcodes aufgerufen haben, führen Sie Folgendes aus:

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Öffnen Sie [数流工坊](http://127.0.0.1:4317). Beim ersten Start wird ein Beispiel von Verkaufsaufträgen bis hin zu einem regionalen Vergleichsdiagramm angezeigt. Über „Neu" oben können Sie eine leere Arbeitsfläche speichern.

Die Workbench lauscht ausschließlich auf `127.0.0.1`. Mit `npm.cmd start -- --port 4320 --data C:\Data\shuliu` können Sie Port und Datenverzeichnis festlegen. Jede laufende Instanz muss ein eigenes Datenverzeichnis verwenden.

Im eigenständigen Modus kann `DEEPSEEK_API_KEY` über eine Umgebungsvariable oder die `.env`-Datei im Projektstammverzeichnis gesetzt werden. `DEEPSEEK_MODEL` verwendet standardmäßig `deepseek-v4-flash`. Modellaufrufe übermitteln nur das Ziel, die Schrittanforderungen, Feldnamen und die notwendigen Parameter der vorgeschalteten Operationen. Die Datenzeilen in den Dateien verbleiben lokal.

## Installation in DeepSeek Harness

Die Installation erfolgt über das native `dsh`-Bündelformat. Führen Sie die folgenden Befehle in dem Verzeichnis aus, das das Release-Paket enthält. Sie können `web` durch den Namen des kompatiblen Profils ersetzen, das Sie verwenden.

```powershell
dsh plugin --profile web add ./dsh-shuliu-workbench-0.1.2.tgz
dsh --profile web
```

Falls das mit der Windows-Desktop-Version mitgelieferte `dsh.cmd` nicht in PATH aufgenommen wurde, können Sie es direkt aufrufen. Führen Sie in PowerShell beispielsweise die folgenden Befehle aus:

```powershell
$dsh = Join-Path $env:LOCALAPPDATA 'Programs/DeepSeek Harness/resources/runtime/cli/bin/dsh.cmd'
& $dsh plugin --profile desktop add ./dsh-shuliu-workbench-0.1.2.tgz
```

Wählen Sie in der Seitenleiste von Harness „数流工坊" aus. Wenn in der Seitenleiste nicht genügend Platz ist, gelangen Sie über „Mehr" dorthin. Der lokale Befehl `/shuliu` liefert ebenfalls die Adresse der Workbench. Sie können [die von Harness gestartete Workbench](http://127.0.0.1:4318) direkt öffnen. Das Modellwerkzeug heißt `shuliu_workbench`; wenn `goal` übergeben wird, erzeugt es einen überprüfbaren Entwurfslink.

Das Plugin nutzt die konfigurierten Modellzugangsdaten über den Harness-LLM-Dienst. Der Standardadapter ist `deepseek-official`, das Modell `deepseek-v4-flash`. Vor dem Start können Sie `SHULIU_HARNESS_PROVIDER`, `SHULIU_HARNESS_MODEL`, `SHULIU_PORT` oder `SHULIU_DATA_DIR` setzen. Im Harness-Modus ist das Standard-Datenverzeichnis `DSH_HOME/shuliu-workbench`.

Mit `dsh --profile web --dump-config` können Sie die Plugin-Ebene von `shuliu-workbench` prüfen. Framework-Referenz: [DeepSeek Harness Plugin-Packaging-Dokumentation](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/develop/basic/publish.zh.md).

## Release-Pakete und Dokumentation

Laden Sie das Installationspaket vom [v0.1.2 Release](https://github.com/xiehong5742/dsh-shuliu-workbench/releases/tag/v0.1.2) herunter:

- `dsh-shuliu-workbench-0.1.2-portable.tgz` — **Empfohlene Version**. Enthält die vorcompilierte Oberfläche und alle Produktionsabhängigkeiten in festgelegten Versionen; es ist weder eine Kompilierung der Oberfläche noch ein zusätzlicher Plugin-Markt erforderlich.
- `dsh-shuliu-workbench-0.1.2.tgz` — Standardversion.

Detaillierte Installationsschritte, die SHA-256-Prüfmethode und Hinweise zur Kompatibilität finden Sie in [INSTALL.md](INSTALL.md). Die Lizenzbedingungen stehen in [LICENSE](LICENSE), die Versionshistorie in [CHANGELOG.md](CHANGELOG.md).

## Bedienung

1. Klicken Sie in der Knotenbibliothek auf „Datenquelle hinzufügen" und wählen Sie eine lokale UTF-8-Datei im Format CSV, TSV, JSON oder XLSX aus, oder geben Sie eine öffentliche HTTPS-Datenadresse ein. Bei XLSX können Sie ein Arbeitsblatt auswählen; standardmäßig wird das erste gelesen. JSON unterstützt Arrays von Objekten sowie Objekt-Arrays, die in `rows` oder `data` eingepackt sind. Pro Eingabe gelten die Höchstwerte 10 MB, 50,000 Zeilen und 200 Spalten.
2. Verschieben Sie Knoten auf der Arbeitsfläche. Ziehen Sie den Ausgabepunkt auf der rechten Seite zum Eingabepunkt auf der linken Seite eines anderen Knotens. Jeder Eingangsport wird mit einer Leitung verbunden; bei Knoten mit zwei Eingängen werden die linke und die rechte Tabelle über zwei getrennte Ports angeschlossen. Ein Klick auf eine Leitung trennt sie.
3. Fügen Sie aus der Knotenbibliothek einen Geschäftsschritt hinzu. Sie können zunächst die Anforderungen formulieren und speichern und anschließend die Daten verbinden und den Code konfigurieren. Alternativ können Sie ein Endziel eingeben, „Ziel mit KI zerlegen" wählen und den Entwurf nach dem Prüfen über „Auf Arbeitsfläche anwenden" übernehmen. Die vollständige Orchestrierung erzeugt eine neue Workflow-Version. Knoten, die nicht vom Entwurf referenziert werden, können in der ursprünglichen Version eingesehen werden.
4. Klicken Sie auf einen Knoten, um die Geschäftsbeschreibung, die ursprünglichen Anforderungen, den Implementierungscode und die Version anzuzeigen. Der Codebereich zeigt ein ausführbares JSON-Programm. Die Ausführungs-Engine interpretiert die validierten Operationen und Parameter. Geschäftsknoten ohne Code können als Entwurf beibehalten werden; zur Laufzeit wird dann auf die noch fehlende Konfiguration hingewiesen.
5. Verwenden Sie „Diesen Knoten ausführen", um den ausgewählten Schritt samt vorgeschalteter Schritte auszuführen, oder „Workflow ausführen", um die gesamte Arbeitsfläche auszuführen. Für jeden erfolgreichen Knoten können Sie eine Tabelle oder ein Diagramm anzeigen und das vollständige CSV exportieren. Die Tabellenvorschau zeigt die ersten 200 Zeilen, Diagramme stellen höchstens 50 gültige Datensätze dar.

## Versionen und Datenrückverfolgung

- **Workflow-Versionen** erfassen das Ziel, die Knotenpositionen, Referenzen auf Schrittversionen und die Verbindungen. Über „Versionsverlauf" können Sie frühere Arbeitsflächen und die zugehörigen Läufe anzeigen; eine Wiederherstellung erzeugt eine neue Workflow-Version. Bei Versionen, deren Änderungen die Ausführung nicht beeinflussen (etwa reine Layoutverschiebungen), können Sie den ursprünglichen Lauf anzeigen; im Ergebnisbereich bleibt die ursprüngliche Workflow-Versionsnummer erhalten.
- **Schrittversionen** bewahren die ursprünglichen Anforderungen des Knotens und jede gespeicherte Änderung. Jede Version enthält die Anforderungen, die Geschäftsbeschreibung, das Implementierungsprogramm, die Herkunft, die angewendete Version und den Zeitpunkt. Eine einzelne Version kann als neue Schrittversion wiederhergestellt werden. Die Workbench speichert Modell-Chats und nicht übernommene Entwürfe nicht dauerhaft auf der Festplatte.
- **Laufprotokolle** verknüpfen Workflow-Version, Schrittversion, Version der Ausführungs-Engine und SHA-256. Für jeden Knoten werden Implementierung, vorgeschaltete Eingaben und Prüfwerte des Ergebnisses erfasst. Beim Import einer Datenquelle wird ein unveränderlicher Schnappschuss gespeichert; erneuter Import oder Austausch erzeugt eine neue Knotenversion. Die Ergebnisse ursprünglicher Läufe lassen sich anhand historischer Versionen oder der Laufnummer abfragen.
- **Anwendungs-Releases** werden über `package.json`, `CHANGELOG.md` und Git-Tags `vX.Y.Z` gekennzeichnet. Der Dateiname des Installationspakets enthält dieselbe Version. Nach der Abnahme aktualisieren Sie die Version mit `npm version patch|minor|major` und erstellen das Release-Tag. Im Quellcode-Repository können Sie mit `git switch --detach v0.1.0` zur ursprünglichen Veröffentlichung zurückkehren; mit dem entsprechenden archivierten `.tgz` lässt sich das Harness-Plugin zurücksetzen. Sichern Sie vor dem Zurücksetzen das Datenverzeichnis und prüfen Sie `release.format`. Die Versions-Snapshot-Daten enthalten keine historischen Anwendungs-Binärdateien. Zur Laufzeit wird die aktuell installierte Version verwendet.

Das lokale Datenverzeichnis enthält `project.json`, `data/` und `results/`. Nach dem Stoppen der Workbench kann es zur Sicherung vollständig kopiert werden. Die aktuelle Version arbeitet mit einem einzelnen Projekt und einem lokal laufenden Modell. Datenquellen müssen als Tabellen-Snapshots importiert werden. Datenbanken und kontinuierlich aktualisierte Connectors können über die Datenquellenebene ergänzt werden.

## Entwicklung und Veröffentlichung

```powershell
npm.cmd run build
npm.cmd test
npm.cmd pack
```

Für die Entwicklung führen Sie zunächst `npm.cmd start` aus und starten dann mit `npm.cmd run dev` den Vite-Dienst mit lokalem API-Proxy. Die Implementierungseintrittspunkte sind `src/main.jsx`, `lib/operations.mjs`, `lib/store.mjs`, `lib/planner.mjs` und `plugin.mjs`.

Das Design des Workflow-Modells, der Berechnungsknoten und des Editors wurde jeweils von [KNIME core](https://github.com/knime-oss/knime-core), [KNIME base](https://github.com/knime-oss/knime-base) und [KNIME workbench](https://github.com/knime-oss/knime-workbench) inspiriert. Die Implementierung wurde unabhängig geschrieben und steht unter der Apache-2.0-Lizenz.
