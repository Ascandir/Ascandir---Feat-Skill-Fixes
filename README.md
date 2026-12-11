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
- Hat ein Charakter das Talent **Savage Attacker**, fragt vor jedem Waffen-Schadenswurf ein Dialog, ob es eingesetzt wird.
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

## Installation
Manifest-URL in Foundry unter *Module installieren* eintragen:

```
https://github.com/Ascandir/Ascandir---Feat-Skill-Fixes/releases/latest/download/module.json
```
