# Ascandir - Feat & Skill Fixes

Bringt Talente und Entscheidungen für **D&D 5e** in Foundry VTT zum Laufen.
Getestet für Foundry **v14.369.1** und dnd5e **6.0.6**.

Jede Funktion ist in den **Spieleinstellungen → Moduleinstellungen** für den SL einzeln ein- und ausschaltbar.

## Funktionen

### Tödlich / Nicht-tödlich
- Vor jedem Angriffswurf fragt ein Dialog: **Tödlich** oder **Nicht-tödlich**.
- Dialog schließen (X) bricht den Angriff ab.
- Nicht-tödliche Angriffe bekommen im Chat ein Abzeichen (Angriff und Schaden).
- **Tödlich** auf 0 TP: NSCs sind sofort **tot** (auch außerhalb des Kampfes). Schaden ohne Auswahl (Zauber, Fallen …) gilt als tödlich.
- Spieler-Charaktere und wichtige NSCs: wahlweise bewusstlos mit Todesrettungswürfen (Regel) oder sofort tot.
- **Nicht-tödlich** auf 0 TP: **bewusstlos + stabil**.
- Wird die Kreatur wieder geheilt, verschwinden die Zustände automatisch.

Einstellungen: an/aus · nur Nahkampf · auch bei NSC-Angriffen fragen · Chat-Hinweis beim Niederschlagen · Verhalten bei Spieler-Charakteren

### Untote Zähigkeit (Zombies u. Ä.)
- Fällt eine Kreatur mit dem Merkmal auf 0 TP, würfelt sie automatisch einen Konstitutionsrettungswurf (SG 5 + erlittener Schaden).
- Geschafft: sie bleibt mit **1 TP** stehen. Nicht geschafft: tot bzw. bewusstlos wie oben.
- Kein Wurf bei gleißendem Schaden oder kritischem Treffer.

Einstellungen: an/aus · Merkmal-Namen (Standard: „Undead Fortitude, Untote Zähigkeit“)

### Savage Attacker
- Hat ein Charakter das Talent **Savage Attacker**, fragt vor jedem Waffen-Schadenswurf als Erstes (noch vor dem Schadens-Fenster von dnd5e) ein Dialog, ob es eingesetzt wird.
- Bei „Ja“ wird der Schaden **zweimal gewürfelt**, der **höhere** Wurf zählt. Im Chat stehen beide Ergebnisse.
- Mit Dice So Nice rollen beide Würfe sichtbar.

Einstellungen: an/aus · nur einmal pro Zug (im Kampf) · Talent-Namen (Standard: „Savage Attacker, Wilder Angreifer“)

### Guidance
- Ersetzt die mitgelieferte Guidance, die 18 Effekte auf die Chatkarte packt (einen pro Fertigkeit).
- Nach dem Wirken fragt ein Fenster: **welche Fertigkeit** und **welches Ziel** (anvisierte Token oder man selbst).
- Das Ziel bekommt **genau einen Effekt**: +1W4 auf Würfe mit dieser Fertigkeit, 1 Minute.
- Der Effekt ist an die Konzentration gebunden und verschwindet, wenn sie endet. Erneutes Wirken ersetzt die alte Guidance.
- Fremde Ziele bekommen den Effekt über den SL (SL muss online sein).

Einstellungen: an/aus · Zauber-Namen (Standard: „Guidance, Führung, Göttliche Führung“)

### Rune Knight
Erkannt werden die Merkmale Wolken-, Feuer-, Frost-, Stein-, Hügel- und Sturmrune sowie Riesenmacht (deutsch oder englisch).

| Rune | Passiv (immer aktiv) | Beim Benutzen |
|---|---|---|
| Wolkenrune | Vorteil Fingerfertigkeit, Täuschen | Fenster: Angriff auf andere Kreatur in 30 Fuß umlenken |
| Feuerrune | Expertise bei geübten Werkzeugen | Ziel: 2W6 Feuer + Stärke-RW, sonst festgesetzt; 2W6 Feuer zu Zugbeginn, Wiederholungswurf am Zugende |
| Frostrune | Vorteil Mit Tieren umgehen, Einschüchtern | +2 auf Stärke-/Konstitutionswürfe und -RW, 10 Minuten |
| Steinrune | Vorteil Motiv erkennen, Dunkelsicht 120 Fuß | Ziel: Weisheits-RW, sonst bezaubert, kampfunfähig, Bewegung 0; Wiederholungswurf am Zugende |
| Hügelrune | Resistenz Gift | Resistenz Wucht/Stich/Hieb, 1 Minute |
| Sturmrune | Vorteil Arkane Kunde | Prophetischer Zustand (Effekt + Hinweis), 1 Minute |
| Riesenmacht | – | Token groß, Vorteil Stärke, einmal pro Zug +1W6/1W8/1W10 Schaden, 1 Minute |

- Rettungswurf-SG: 8 + Übungsbonus + Konstitutionsmodifikator. Die Rettungswürfe der Ziele würfelt das Modul automatisch (beim SL).
- Fehlende Nutzungen werden eingerichtet: 1 pro kurzer Rast (ab Kämpfer 15 zwei), Riesenmacht Übungsbonus pro langer Rast.
- Doppelte Knöpfe von importierten Merkmalen (z. B. Plutonium) werden auf der Chatkarte ausgeblendet.

Einstellungen: Runen an/aus · Nutzungen einrichten · Riesenmacht an/aus

### True Strike
- Zauber wirken → Fenster: **Waffe** (ausgerüstete zuerst, die letzte ist vorausgewählt) und **Schadensart** (Schadensart der Waffe oder gleißend).
- Danach startet direkt der normale Angriff der Waffe (inkl. Munition). Angriff und Schaden nutzen das Zauberattribut.
- Ab Stufe 5/11/17 zusätzlich 1W6/2W6/3W6 gleißender Schaden.
- Die Waffe heißt kurz „… (True Strike)“; das verschwindet nach dem Schadenswurf, bei einem Fehlschlag oder am Zugende.

Einstellungen: an/aus · Zauber-Namen

### Eldritch Blast
- Beim Angriff mit Eldritch Blast erinnert das Modul an die Anzahl der Strahlen (1 / ab Stufe 5: 2 / ab 11: 3 / ab 17: 4) und würfelt die Angriffe direkt.
- **1 Ziel** anvisiert: alle Strahlen gehen automatisch auf dieses Ziel.
- **Genau so viele Ziele wie Strahlen** anvisiert: je 1 Strahl pro Ziel.
- **2+ Ziele, aber weniger als Strahlen**: ein kleines Fenster fragt, wie die Strahlen verteilt werden (Summe muss passen).
- **Kein Ziel oder zu viele Ziele**: der Angriff wird blockiert mit einem klaren Hinweis.
- Tödlich/Nicht-tödlich wird dabei nur einmal gefragt (nicht pro Strahl).

Einstellungen: an/aus · Zauber-Namen

### Sentinel
- **Wächter:** Trifft eine gegnerische Kreatur in 1,5 m jemand anderen als den Sentinel-Charakter, oder nimmt sie die Aktion Rückzug, darf er als Reaktion einen Gelegenheitsangriff machen.
- **Halt:** Trifft der Gelegenheitsangriff, ist die Bewegungsrate des Ziels für den Rest des Zugs 0.
- **Mit DAS (optional):** DAS übernimmt Sentinel mit seinem eigenen Reaktionsmenü. Das Modul meldet DAS nur weitere Talent-Namen (z. B. deutsche), damit DAS das Talent erkennt.
- **Ohne DAS:** Der Spieler des Sentinel-Charakters bekommt ein Fenster „Mit der Reaktion angreifen?“ mit Waffenauswahl; bei Ja startet der Angriff gegen den Auslöser. Die Reaktion ist bis zum eigenen nächsten Zug verbraucht.

Einstellungen: an/aus · Reaktionsmenü von DAS nutzen · Talent-Namen · Namen der Aktion Rückzug

### Resistance
- Ersetzt die 11 wirkungslosen Effekte des Zaubers (einer pro Schadensart).
- Nach dem Wirken: Fenster mit **Schadensart** und **Ziel** (anvisierte Token oder man selbst). Das Ziel bekommt genau einen Effekt, an die Konzentration gebunden.
- Nimmt das Ziel Schaden dieser Art, würfelt das Modul automatisch **1W4** und zieht ihn ab (nach Resistenz/Anfälligkeit) – höchstens einmal pro Zug. Der Wurf steht im Chat.

Einstellungen: an/aus · Zauber-Namen

## Installation
Manifest-URL in Foundry unter *Module installieren* eintragen:

```
https://github.com/Ascandir/Ascandir---Feat-Skill-Fixes/releases/latest/download/module.json
```
