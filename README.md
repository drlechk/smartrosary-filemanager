# Smart Rosary File Manager

Lokales Werkzeug für den rechteckigen Waveshare ESP32-S3-Touch-AMOLED 1.8 V2 im Hoch- und Querformat. Die USB-Oberfläche nutzt React, TypeScript, Vite und Zod. Die Sprache lässt sich schon auf dem [Verbindungsbildschirm](docs/connect.jpg) wählen. Deutsch, Polnisch, Englisch, Französisch, Spanisch und Portugiesisch stehen zur Verfügung. Ein Sprachwechsel lässt die Verbindung bestehen. Der URL-Parameter `?lang=pl` hat Vorrang vor der gespeicherten Auswahl und der Browsersprache.

## Start

Mit Node.js und npm im Projektordner ausführen.

```sh
npm ci
npm run dev
```

[File Manager in Chrome öffnen](http://127.0.0.1:5187/). **Demo ohne Gerät öffnen** simuliert beide Speicher im Arbeitsspeicher. Beim Trennen gehen die Demoänderungen verloren. Für die Mediathek und die Hörproben wird Internet benötigt. Die öffentlichen Kataloge und Medien werden erst nach dem Verbinden oder dem Start der Demo geladen.

Auf dem Startbildschirm stehen rechts oben die Sprachwahl und der Schalter für das helle oder dunkle Design. Die Kopfzeile mit dem Link zur Smart-Rosary-Seite und **Trennen** erscheint, sobald der File Manager die Gerätedaten eingelesen hat.

## Gerät verwenden

1. Die aktuelle Firmware aus dem [Installer](https://drlechk.github.io/smartrosary-web-installer/) für die passende Ausrichtung aufspielen. Den seriellen Monitor und Rosary Lab vom Port trennen. Die Karte gegebenenfalls direkt am Gerät einrichten. Formatieren löscht die ganze Karte.
2. Mit einem USB-C-Datenkabel verbinden. **Über USB verbinden** wählen und den passenden USB-JTAG/Serial- bzw. USB-Modem-Port freigeben. Bei mehreren Geräten hilft der Vergleich vor und nach dem Einstecken.
3. Der File Manager liest beide Medienbereiche ein. Ohne Karte öffnet sich bei aktueller SD-Firmware der interne Speicher. Das Gerätebild zeigt das erkannte Display mit dem Startmotiv. Bei älterer SD-Firmware stehen nur Auflisten und Auswahl bereit.
4. Über **Mediathek** eine Vorschau öffnen oder mit **+** mehrere Dateien auswählen und **Übertragen** drücken. Vorhandene Dateien bleiben erhalten. Bei einem Abbruch bleiben bereits bestätigte Dateien installiert. Die aktuelle Datei erneut auswählen. Während des Speicherns Strom und Karte verbunden lassen.
5. Unter **Auf der Karte** eine Datei öffnen, aktivieren, als Rosary-Datei sichern oder einzeln löschen. Das Löschen erfordert eine Bestätigung. Bilder und Hörproben sind Katalogvorschauen anhand der Kennung. **Sichern** liest die tatsächlichen Kartendaten samt Prüfsumme. Die aktive Stimme und das Bild lassen sich wieder auf den internen Standard zurückstellen.
6. Bei einem Kartenwechsel neu verbinden. **Trennen** gibt die Schnittstelle für PlatformIO frei.

Die linke Vorschau zeigt die vom Gerät gemeldete Firmware-Version unter dem Schriftzug auf dem Display. Zum leichteren Lesen mit der Maus über das Gerät fahren. Ohne Versionsangabe bleibt die Zeile leer.

## Rosenkranzbilder

Auf Geräten mit Startbildern enthält jeder Stil 24 Bilder. Das Gruppenbild erscheint bei den ersten Perlen. Ab dem ersten Gesätz wechselt das Bild mit jedem Gesätz. Wer schon 20 Bilder hat, kann den Stil erneut installieren. Nur fehlende Dateien werden übertragen. Bei älterer Firmware bleibt es bei 20 Bildern.

## SD-Karte als Archiv

Neue Hintergründe, Sprachpakete und Hinweistöne stehen auf dem Rosary nach der Übertragung zur Verfügung. Mit **Direkt ins Archiv übertragen** bleiben sie zunächst nur auf der Karte. Die Einstellung gilt auch für Mehrfachauswahlen. Beim Wechsel der Kategorie oder Ansicht ist wieder die normale Übertragung voreingestellt.

- Unter **Auf der Karte** eine Datei öffnen und **Archivieren** wählen. Sie verschwindet aus der Geräteauswahl und bleibt unter **Archiv** erhalten.
- Unter **Archiv** eine Datei öffnen und **Aktivieren** wählen. Danach ist sie auf dem Rosary verfügbar. Eine gespeicherte Auswahl kann wieder greifen. Über **Jetzt verwenden** oder **Als Hintergrund verwenden** lässt sich eine Datei gezielt auswählen.
- Die archivierten Dateien belegen Speicherplatz, aber keinen Platz im aktiven Katalog. Sie liegen in `Rosary/Archive/`. Ein Bild erscheint nur bei der passenden Displayausrichtung. Der interne Speicher bleibt unverändert.

Der Archivbereich erscheint bei angeschlossener SD-Karte mit kompatibler Firmware. Über USB und über das WLAN des Rosary wird dasselbe Archiv verwendet.

## Lokaler WLAN-Zugang im Entwicklungszweig

Die rechteckigen Modelle liefern dieselbe Oberfläche wie die USB-Webseite direkt aus der Firmware. Gerätestatus, Speicherwahl, Suche, Bildkacheln und Dateidetails nutzen die gemeinsamen Komponenten. Die Vorschaubilder stammen vom Rosary. Im Hotspot wählst du über **Hinzufügen** lokale Dateien für die Übertragung aus. Die Uhrzeitsynchronisation und das Ersetzen der internen Audiopartition bleiben der USB-Webseite vorbehalten.

### Mediathek über die Internetverbindung des Smartphones oder Computers

**Mediathek** lädt den Katalog der gewählten Kategorie über die Internetverbindung des Browsers. Dabei können mobile Daten anfallen. Wähle Hintergründe, Sprachpakete oder Hinweistöne mit **+** aus und tippe auf **Übertragen**. Die Auswahl wird über das lokale WLAN an den Rosary gesendet.

Falls Internet und Rosary-WLAN nicht gleichzeitig funktionieren, öffne den File Manager im normalen Browser und lasse den Tab geöffnet.

1. Wähle den Zielspeicher, die Kategorie und **Mediathek**. Wechsle zu mobilen Daten oder einem WLAN mit Internet und tippe auf **Erneut versuchen**.
2. Markiere die gewünschten Inhalte und tippe auf **Zwischenspeichern**. Die fertigen Dateien bleiben im geöffneten Tab. Schließen oder Neuladen verwirft die Auswahl.
3. Schalte bei Bedarf Wi-Fi am Rosary wieder ein. Verbinde dich erneut und gib die aktuelle PIN im selben Tab ein.
4. Prüfe unter **Lokale Dateien** die vorausgewählten Dateien und das Ziel. Starte die Übertragung mit **Übertragen** oder **Archivieren**.

### Einrichtung und lokale Dateien

Im File Manager einmal `npm ci` ausführen. `npm run build:device` erstellt die eigenständige Seite in `dist-device/index.html.gz`. Der Firmware-Bau verwendet dasselbe Skript mit einem eigenen Ausgabeordner. Die GitHub-Pages-Seite bleibt die USB-Variante.

1. Im Gerätemenü vor der SD-Karte **Wi-Fi** einschalten. Das Netz über den QR-Code oder über den angezeigten Namen wählen und auch ohne Internet verbunden bleiben.
2. Im Browser `http://192.168.4.1/` öffnen und die vierstellige PIN vom Gerät eingeben. Nur in vertrauter Umgebung verwenden. WLAN und HTTP sind unverschlüsselt, auch die PIN ist mitlesbar.
3. Bilder als PNG oder JPEG werden mittig auf das Displayformat zugeschnitten. Für gespeicherte Dateien das passende Format wählen. Hochformat verwendet `.srp`, Querformat `.srl`, Sprachpakete `.srv` und Hinweistöne `.srt`. Den zweistelligen Dateinamen eines gesicherten Tons beibehalten. Die interne Audiopartition wird ausschließlich über USB ersetzt.
4. Über **Trennen** abmelden und das WLAN am Gerät ausschalten. Ohne verbundenen WLAN-Client endet der Hotspot standardmäßig nach 60 Sekunden. Solange das Telefon noch im WLAN ist, läuft dieser Timer nicht.

## Speicher und Gerätestatus

Die Statusleiste zeigt Akkustand, Stromversorgung, Gerätedatum, Uhrzeit (MEZ/MESZ), Stummzustand und die Lautstärken für Sprache und Hinweise. Beim Verbinden wird eine Abweichung von mehr als zwei Sekunden zur Computerzeit automatisch korrigiert und die Gerätezeit erneut gelesen. **Uhr stellen** synchronisiert auch manuell. Statusabfragen laufen alle fünf Sekunden und pausieren während Übertragungen.

Unter **SD-Karte** ein installiertes Bild öffnen und **Als Hintergrund verwenden** wählen. Das Bild hat Vorrang vor den internen Gebetsbildern. **Internen Hintergrund verwenden** gibt die bisherige Zuordnung wieder frei. Unter **Interner Speicher** kannst du ein internes Bild auswählen, hinzufügen, sichern oder nach Bestätigung löschen. Die Auswahl folgt der Gebetszuordnung des Geräts. Das letzte interne Bild bleibt als Reserve erhalten. Die Sicherung eines internen Bilds liefert die LVGL-Datei ohne SD-Prüfsumme.

**Interner Speicher → Audiopartition** zeigt die Dateien im gemounteten Audio-Dateisystem. Wähle eine Stimme und ein bis drei Klangthemen aus dem Installer-Katalog. **Paket überprüfen** zeigt die Auswahl zur Bestätigung. Der Austausch überschreibt alle internen Sprach- und Tondaten. Das Gerät startet über den USB-Bootloader neu. Bitte vorab andere Übertragungen beenden, während des Schreibens das Kabel angeschlossen lassen und anschließend neu verbinden. Eine Unterbrechung kann eine erneute Audioinstallation über den Installer erfordern. Die Auswahl einer SD-Stimme bleibt erhalten.

Der File Manager prüft die Paket-Prüfsummen, den ESP32-S3 und die Partitionstabelle beider unterstützter 16-MB-Modelle. Nur das Abbild für audio-rosary wird geschrieben und danach vollständig zurückgelesen und verglichen. Bei einem anderen Layout stoppt die Übertragung vor dem Schreiben. Der Dateidienst beschränkt sich auf Medien. Er bietet keinen Zugriff auf persönliche Anliegen, Verlauf und Einstellungen oder eine Kartenformatierung. Der USB-Befehlssatz ist in der Firmware in docs/ble-ui-control.md dokumentiert.

## Prüfung

```sh
npm run build
npm test
npm run e2e
```

Die Browserprüfungen benötigen Google Chrome. Sie simulieren Web Serial und verwenden einen getrennten Testkatalog. Für die Hardwareabnahme stehen beide Geräteausrichtungen, SD-Wechsel, RTC und ein echter Audiotausch noch aus.

## Herkunft

Smart Rosary und Mitwirkende. Logo, Gehäuserahmen, Landschaften, Schriften, Startbild und Medienformat stammen aus dem Dashboard und der Firmware des Projekts. Das [LittleFS-Modul](public/littlefs/LICENSE.md) stammt aus dem Smart Rosary Web-Installer und passt Klangthemen im Browser an. Die RGB565-Dateien sind die Originale für beide Displaygrößen. Für Manrope gilt die beigefügte [Schriftlizenz](public/design/Manrope-LICENSE.txt). Dieses Projekt ist für lokale Tests und GitHub Pages eingerichtet.

## Ansichten im Demomodus

- Hochformat mit [hellem](docs/portrait-light.jpg) und [dunklem](docs/portrait-dark.jpg) Design
- Querformat mit [hellem](docs/landscape-light.jpg) und [dunklem](docs/landscape-dark.jpg) Design

Zum Testen des Querformats [die lokale Demo-Variante](http://127.0.0.1:5187/?demo=landscape) aufrufen und **Demo ohne Gerät öffnen** wählen. Über USB bestimmt immer das Gerät die Ausrichtung.

## GitHub Pages

Die [Testseite](https://drlechk.github.io/smartrosary-filemanager/) ist über die direkte URL erreichbar. Der Hinweis `noindex` ist kein Zugriffsschutz. Die Website enthält ausschließlich das Frontend und die für die Darstellung benötigten Assets. Der Browser greift nach der Portfreigabe direkt auf den Rosary zu.

Der [Workflow](.github/workflows/pages.yml) prüft Pull Requests und Änderungen an `main`. Nach TypeScript-Build, Unit-Tests und Browserprüfungen wird nur das geprüfte Verzeichnis `dist` von `main` auf GitHub Pages veröffentlicht. Der Workflow ist auch manuell startbar. Die Zeitangabe im Footer verwendet wie beim Dashboard den Änderungszeitpunkt des ausgelieferten Dokuments in der lokalen Zeitzone.

Es gelten die [Projektlizenz](LICENSE) und die [Hinweise zu Abhängigkeiten](public/THIRD-PARTY.txt).

### WLAN-Begrüßung

Beim Verbinden kann sich ein Begrüßungsfenster des Betriebssystems öffnen. Die [Begrüßungsseite](docs/portal.jpg) mit dem Smart-Rosary-Logo enthält einen Link und die markierbare Adresse `http://192.168.4.1/`. Sollte das Fenster den Link selbst öffnen, die Adresse in den normalen Browser kopieren. Der Link funktioniert auch ohne Begrüßungsfenster. Das Gerät erlaubt genau einen verbundenen WLAN-Client. `0/1` bedeutet frei und `1/1` belegt. Der Build erzeugt dafür zusätzlich `portal.html.gz`.

### Dateibrowser im Dashboard

Im Dashboard (`?view=files`) stehen die Speicherorte und Medienarten linksbündig.
Bei betriebsbereiter Karte und unterstützter Sicherungsfunktion folgt **SD-Sicherungen**
unter **Hinweistöne**. Die Zahl kommt aus der Liste der Sicherungen. Bei älterer
Firmware ohne Gesamtzahl bedeutet **12+** mindestens zwölf Sicherungen. **—**
steht für eine fehlgeschlagene Abfrage. Öffne den Eintrag, um die Liste neu zu laden.

Unter dem Dateibrowser kannst du **SD-Karte · Medien auswählen und ZIP erstellen**
aufklappen, um eine Stimme und ein Hintergrundbild von der Karte auszuwählen oder
Medien für die Übertragung per Kartenleser herunterzuladen.

### Bluetooth on the public page

Choose Bluetooth and confirm on the Rosary. Web Bluetooth lists internal pictures
and can activate them. The SD service adds active images, voice packs and a list
of alert sounds. USB is required for archive editing, writing and deletion.
The embedded Wi-Fi build and the USB view embedded by the Dashboard keep their
own connection method.
