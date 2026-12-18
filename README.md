# Smart Rosary File Manager

Lokales Werkzeug für den rechteckigen Waveshare ESP32-S3-Touch-AMOLED 1.8 V2 im Hoch- und Querformat. Die deutsche Oberfläche nutzt React, TypeScript, Vite und Zod.

## Start

Mit Node.js und npm im Projektordner ausführen.

```sh
npm ci
npm run dev
```

[File Manager in Chrome öffnen](http://127.0.0.1:5187/). **Demo ohne Gerät öffnen** simuliert die SD-Karte im Arbeitsspeicher. Beim Trennen gehen die Demoänderungen verloren. Für die Mediathek und die Hörproben wird Internet benötigt. Die öffentlichen Kataloge und Medien werden erst nach dem Verbinden oder dem Start der Demo geladen.

## Gerät verwenden

1. Die aktuelle Firmware aus dem lokalen Branch **SD-Karte** für die passende Ausrichtung aufspielen. Den seriellen Monitor und Rosary Lab vom Port trennen. Die Karte gegebenenfalls direkt am Gerät einrichten. Formatieren löscht die ganze Karte.
2. Mit einem USB-C-Datenkabel verbinden. **Über USB verbinden** wählen und den passenden USB-JTAG/Serial- bzw. USB-Modem-Port freigeben. Bei mehreren Geräten hilft der Vergleich vor und nach dem Einstecken.
3. Der File Manager liest den Bestand der SD-Karte ein. Das Gerätebild zeigt das erkannte Display mit dem Startmotiv. Bei älterer SD-Firmware stehen nur Auflisten und Auswahl bereit.
4. Über **Mediathek** eine Vorschau öffnen oder mit **+** mehrere Dateien auswählen und **Übertragen** drücken. Vorhandene Dateien bleiben erhalten. Bei einem Abbruch bleiben bereits bestätigte Dateien installiert. Die aktuelle Datei erneut auswählen. Während des Speicherns Strom und Karte verbunden lassen.
5. Unter **Auf der Karte** eine Datei öffnen, aktivieren, als Rosary-Datei sichern oder einzeln löschen. Das Löschen erfordert eine Bestätigung. Bilder und Hörproben sind Katalogvorschauen anhand der Kennung. **Sichern** liest die tatsächlichen Kartendaten samt Prüfsumme. Die aktive Stimme und das Bild lassen sich wieder auf den internen Standard zurückstellen.
6. Bei einem Kartenwechsel neu verbinden. **Trennen** gibt die Schnittstelle für PlatformIO frei.

Das Werkzeug verwaltet ausschließlich Sprachpakete, Klangthemen und Bilder des passenden Formats in /Rosary. Es bietet keinen Zugriff auf andere Dateien, interne Flash-Partitionen oder eine Kartenformatierung. Der USB-Befehlssatz ist in der Firmware in docs/ble-ui-control.md dokumentiert.

## Prüfung

```sh
npm run build
npm test
npm run e2e
```

Die Browserprüfungen benötigen Google Chrome. Sie simulieren Web Serial und verwenden einen getrennten Testkatalog. Ein Test mit echter Karte und beiden Geräteausrichtungen steht vor einer Veröffentlichung noch aus.

## Herkunft

Smart Rosary und Mitwirkende. Logo, Gehäuserahmen, Landschaften, Schriften, Startbild und Medienformat stammen aus dem Dashboard und der Firmware des Projekts. Die RGB565-Dateien sind die Originale für beide Displaygrößen. Für Manrope gilt die beigefügte [Schriftlizenz](public/design/Manrope-LICENSE.txt). Dieses Projekt ist für lokale Tests und GitHub Pages eingerichtet.

## Ansichten im Demomodus

- Hochformat mit [hellem](docs/portrait-light.jpg) und [dunklem](docs/portrait-dark.jpg) Design
- Querformat mit [hellem](docs/landscape-light.jpg) und [dunklem](docs/landscape-dark.jpg) Design

Zum Testen des Querformats [die lokale Demo-Variante](http://127.0.0.1:5187/?demo=landscape) aufrufen und **Demo ohne Gerät öffnen** wählen. Über USB bestimmt immer das Gerät die Ausrichtung.

## GitHub Pages

Die [Testseite](https://drlechk.github.io/smartrosary-filemanager/) ist über die direkte URL erreichbar. Der Hinweis `noindex` ist kein Zugriffsschutz. Die Website enthält ausschließlich das Frontend und die für die Darstellung benötigten Assets. Der Browser greift nach der Portfreigabe direkt auf den Rosary zu.

Der [Workflow](.github/workflows/pages.yml) prüft Pull Requests und Änderungen an `main`. Nach TypeScript-Build, Unit-Tests und Browserprüfungen wird nur das geprüfte Verzeichnis `dist` von `main` auf GitHub Pages veröffentlicht. Der Workflow ist auch manuell startbar. Die Zeitangabe im Footer verwendet wie beim Dashboard den Änderungszeitpunkt des ausgelieferten Dokuments in der lokalen Zeitzone.

Es gelten die [Projektlizenz](LICENSE) und die [Hinweise zu Abhängigkeiten](public/THIRD-PARTY.txt).
