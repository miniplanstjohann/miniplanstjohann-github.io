# Die App ins Netz stellen (GitHub Pages)

Die App ist eine reine HTML/JavaScript-Anwendung ohne Server. Sie lässt sich
deshalb überall hochladen, wo Dateien statisch ausgeliefert werden — hier der
Weg über GitHub Pages, komplett im Browser, ohne Kommandozeile.

**Dauer: rund 10 Minuten beim ersten Mal.**

---

## 1. GitHub-Konto anlegen

Auf [github.com](https://github.com) mit E-Mail-Adresse registrieren, falls noch
kein Konto vorhanden. Kostenlos.

## 2. Neues Repository erstellen

Oben rechts auf **+** → **New repository**.

| Feld            | Wert                                                    |
|-----------------|---------------------------------------------------------|
| Repository name | `miniplan`                                              |
| Beschreibung    | z.B. „Ministrierplan-Generator"                         |
| Sichtbarkeit    | **Public** — für kostenloses GitHub Pages erforderlich   |
| Initialisierung | Haken bei „Add a README file" **weglassen**             |

Dann **Create repository**.

## 3. Dateien hochladen

Auf der nun leeren Repository-Seite auf **uploading an existing file** klicken.

Dann im Finder den Ordner `Miniplan` öffnen, **alle Dateien markieren**
(`Cmd+A`) und ins Browserfenster ziehen:

```
index.html    app.js    pdf.js    logo.js    README.md
```

Wichtig: die **Dateien** hochladen, nicht den Ordner — sonst landet alles in
einem Unterordner und die Startseite wird nicht gefunden.

Unten auf **Commit changes** klicken.

## 4. GitHub Pages einschalten

Im Repository oben auf **Settings**, links in der Seitenleiste auf **Pages**.

Unter „Build and deployment":

- **Source:** `Deploy from a branch`
- **Branch:** `main`, Ordner `/ (root)`
- **Save**

## 5. Warten und aufrufen

Nach ein bis zwei Minuten erscheint oben auf derselben Seite die Adresse:

```
https://DEINNAME.github.io/miniplan/
```

Diese Adresse kannst du an die Leiterrunde weitergeben. Beim ersten Mal kann es
bis zu fünf Minuten dauern; einfach neu laden.

---

## Später etwas ändern

Wenn ich an der App etwas anpasse, musst du nur die geänderten Dateien ersetzen:

1. Im Repository auf die betreffende Datei klicken (z.B. `app.js`)
2. Oben rechts auf das **Stift-Symbol**
3. Inhalt komplett ersetzen und unten **Commit changes**

Oder erneut **Add file → Upload files** und die geänderten Dateien
darüberziehen — gleichnamige Dateien werden überschrieben.

Die Seite aktualisiert sich dann nach ein bis zwei Minuten von selbst.

---

## Was die anderen Nutzer wissen sollten

- Die App läuft **vollständig im Browser**. Es werden keine Daten an einen
  Server geschickt.
- **Jeder hat seine eigenen Pläne.** Sie liegen im Speicher des jeweiligen
  Browsers. Wer die Seite aufruft, sieht nicht deine Termine, sondern startet
  mit einem leeren Plan.
- Zum **Weitergeben** eines fertigen Plans dient das PDF.
- Wer denselben Plan auf einem zweiten Gerät bearbeiten will, nutzt unten
  „Sicherung exportieren" und auf dem anderen Gerät „Sicherung importieren".
- Der Browser-Speicher wird gelöscht, wenn jemand seine Browserdaten löscht.
  Für wichtige Pläne also gelegentlich eine Sicherung exportieren.

## Zugriff beschränken?

Öffentliche GitHub-Pages-Seiten sind für jeden erreichbar, der die Adresse
kennt. Für einen Ministrierplan ist das in der Regel unproblematisch — es stehen
Gottesdienstzeiten und Gruppennummern darin, keine Namen und keine
Kontaktdaten. Ein Passwortschutz ist bei GitHub Pages nicht vorgesehen; falls du
ihn brauchst, sag Bescheid, dann suchen wir eine andere Lösung.
