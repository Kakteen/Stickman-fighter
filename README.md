# Stickman Fighter

Ein eigenständiges 2D-Stickman-Duell im Browser. Inspiriert von animierten Stickman-Kämpfen, mit eigener Arena, Figuren und Spielmechanik.

## Spielen

- **Lokal:** Zwei Spieler an einer Tastatur.
- **Online:** Eine Person erstellt einen Raum und teilt den angezeigten sechsstelligen Zahlencode. Die andere Person gibt ihn unter „Raum beitreten“ ein. Die Verbindung läuft direkt zwischen den Browsern über WebRTC; PeerJS Cloud übernimmt die Signalisierung.
- **Steuerung Spieler 1:** A/D bewegen, W doppelspringen, F schlagen, G treten, S ducken. Die Arena ist doppelt so groß, mit 13 klar verteilten Plattformen und mindestens ungefähr einem Meter Abstand bei angenommener Figurenhöhe von 2 m. Die Sprunghöhe ist so ausgelegt, dass jede benachbarte Plattform mit einem Sprung erreichbar ist; ein zweiter Sprung bleibt als Extra möglich.
- **Steuerung Spieler 2:** Pfeiltasten bewegen/doppelspringen, 1 schlagen, 2 treten, Pfeil runter ducken.
- Best of three: Wer zuerst zwei Runden gewinnt, gewinnt das Match.

## Lokal starten

Voraussetzung: Node.js 22 oder neuer.

```sh
npm install
npm run dev
```

## GitHub Pages

Ein GitHub Actions Workflow baut die Vite-App und veröffentlicht `dist` auf Pages. Öffne in den Repository-Einstellungen **Settings → Pages** und wähle **GitHub Actions** als Quelle, falls GitHub das beim ersten Lauf verlangt.

Die App nutzt Vite, React und PeerJS. Online-Matches benötigen eine Internetverbindung und können durch restriktive NAT- oder Firewall-Einstellungen beeinträchtigt werden.
