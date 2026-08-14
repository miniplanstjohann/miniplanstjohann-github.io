# Miniplan

Kleine Anwendung, um Gottesdiensttermine reihum auf die 8 Ministriergruppen zu
verteilen und daraus einen Plan als PDF zu erzeugen.

## Starten

`index.html` doppelklicken — die Seite öffnet sich im Browser. Es wird nichts
installiert, es läuft nichts im Hintergrund, und es gehen keine Daten ins Netz.

Die vier Dateien müssen **im selben Ordner bleiben**:

| Datei        | Inhalt                                       |
|--------------|----------------------------------------------|
| `index.html` | Oberfläche                                   |
| `app.js`     | Einteilungslogik und Bedienung               |
| `pdf.js`     | PDF-Erzeugung                                |
| `logo.js`    | das Minis-Logo, im PDF-Kopf verwendet        |
| `README.md`  | diese Anleitung                              |

## Ablauf

1. **Plan-Einstellungen** — Monate für den Titel wählen (ergibt
   „Ministrierplan für die Monate September bis November") und angeben,
   **welche Gruppe zuletzt ministriert hat**. Ab der nächsten Gruppe läuft die
   Reihenfolge weiter.
2. **Termine anlegen** — Zeitraum eingeben und „Termine anlegen" klicken. Siehe
   unten.
3. **Termine** — jede Zeile ist frei bearbeitbar: Datum, Uhrzeit, Ort, Modus,
   Anzahl Gruppen und Besonderheiten. Ganz links steht der Wochentag, Sonntage
   sind rot hervorgehoben. Die Einteilung rechts wird sofort neu berechnet.
4. **PDF herunterladen.**

## Einzelne Termine

„+ Einzelnen Termin" öffnet ein kleines Fenster, in dem der Termin vollständig
erfasst wird: Datum (mit Anzeige des Wochentags), Uhrzeit, Ort, wer ministriert,
Anzahl Gruppen und Besonderheiten. Beim Ort werden bereits verwendete Orte
vorgeschlagen.

Nach dem Hinzufügen springt die Liste zum neuen Termin und hebt ihn ein paar
Sekunden lang gelb hervor, damit klar ist, wo er gelandet ist. Das ist reine
Bildschirmanzeige und taucht im PDF nicht auf.

## Die Gottesdienst-Liste

Unter „Termine anlegen" steht die Liste der regelmäßigen Gottesdienste. Jede
Zeile hat einen **eigenen Wochentag**, eine Uhrzeit, einen Ort und die Anzahl
benötigter Gruppen. Voreingestellt sind Sonntag 9:00 St. Johann (2 Gruppen) und
Sonntag 18:00 Gorheim (1 Gruppe).

- **„+ Gottesdienst hinzufügen"** ergänzt beliebig viele weitere Zeilen — etwa
  eine Samstags-Vorabendmesse oder einen Schülergottesdienst unter der Woche.
- Das **Häkchen links** schaltet eine Zeile vorübergehend aus, ohne sie zu
  löschen. Ausgegraute Zeilen werden beim Anlegen übersprungen.
- Das **×** rechts entfernt die Zeile.

„Termine anlegen" geht dann den Zeitraum Tag für Tag durch und legt jeden
Gottesdienst an jedem passenden Wochentag an. Samstags- und Sonntagstermine
entstehen also in einem Durchgang und stehen anschließend chronologisch sortiert
in der Liste. Termine, die es zu Datum und Uhrzeit schon gibt, werden
übersprungen — der Knopf lässt sich also gefahrlos mehrfach drücken.

Die Liste gilt für alle Pläne und bleibt gespeichert.

## Die drei Modi

- **Reihum** — der Normalfall. Es werden so viele Gruppen genommen, wie
  eingestellt sind, und der Reihe nach weitergezählt.
- **Alle ministrieren** — alle 8 Gruppen.
- **Leiterrunde** — die Leiterrunde übernimmt.

„Alle" und „Leiterrunde" **pausieren die Reihenfolge**: sie verbrauchen keine
Gruppen. Nach so einem Termin macht die Rotation dort weiter, wo sie stand — es
wird also niemand übersprungen.

## Gruppen von Hand festlegen

Über das Stift-Symbol in der Spalte „Einteilung" lassen sich die Gruppen eines
Termins einzeln an- und abwählen, etwa wenn zwei Gruppen tauschen. Die Zeile
bekommt dann die Markierung **manuell**.

Wichtig: die Reihenfolge rückt trotzdem normal weiter. Ein Tausch verschiebt
also **nicht** den ganzen restlichen Plan. Über „automatisch" geht die Zeile
zurück auf die berechnete Einteilung.

Unter „Einsätze je Gruppe" steht, wie oft jede Gruppe drankommt. Weichen die
Zahlen um mehr als eins voneinander ab, weist ein Hinweis darauf hin — meist,
weil die Terminzahl kein Vielfaches von 8 ist.

## Mehrere Pläne

Über die Leiste oben lassen sich beliebig viele Pläne nebeneinander führen, zum
Beispiel einen je Quartal. **Jeder Plan hat seine eigene Startgruppe und seine
eigenen Termine.** Beim Anlegen des Folgeplans einfach als „zuletzt ministriert"
die Gruppe eintragen, die im vorherigen Plan als letzte an der Reihe war.

„Duplizieren" kopiert einen Plan samt Terminen — praktisch als Vorlage.

## Speichern und Sichern

Die Pläne werden automatisch im Browser gespeichert und sind beim nächsten
Öffnen wieder da.

Das gilt allerdings **nur für denselben Browser auf demselben Rechner**. Für ein
echtes Backup oder den Wechsel auf einen anderen Computer gibt es unten
„Sicherung exportieren" (eine JSON-Datei) und „Sicherung importieren".
Importierte Pläne werden hinzugefügt, vorhandene bleiben erhalten.

Sollte der Browser das automatische Speichern nicht zulassen, erscheint oben
eine deutliche Warnung — dann bitte über die Sicherungsdatei arbeiten.

## Zum PDF

- Kopfzeile mit dem Minis-Logo links im Original und rechts gespiegelt, sodass
  sich die beiden über den Titel hinweg anschauen.
- Titel „Ministrierplan für die Monate X bis Y" (bei nur einem Monat
  „für den Monat X"). Die Schriftgröße passt sich automatisch an, damit der
  Titel zwischen die Logos passt.
- Unter der Tabelle steht abgesetzt der Hinweis
  **„Treffpunkt immer 15 Minuten vor Gottesdienstbeginn!"** — auf jeder Seite.
- Monatstrenner, Häkchen-Matrix über die Gruppen 1–8, Besonderheiten,
  Legende und Seitenzahlen. Mehrere Seiten bekommen die Kopfzeile wiederholt.
- Unter „PDF-Format" lässt sich zwischen Hoch- und Querformat wählen. Querformat
  gibt den Spalten „Ort" und „Besonderheiten" mehr Platz.
- Verwendet werden die PDF-Standardschriften; deutsche Umlaute und ß werden
  korrekt dargestellt. Sehr ausgefallene Sonderzeichen (etwa Emoji) können nicht
  abgebildet werden und erscheinen als `?`.
- Lange Besonderheiten werden auf zwei Zeilen umbrochen und danach gekürzt.
