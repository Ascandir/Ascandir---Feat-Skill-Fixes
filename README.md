# Ascandir - Feat & Skill Fixes

Bringt Talente und Entscheidungen für **D&D 5e** in Foundry VTT zum Laufen.
Getestet für Foundry **v14.369.1** und dnd5e **6.0.6**.

Jede Funktion ist in den **Spieleinstellungen → Moduleinstellungen** für den SL einzeln ein- und ausschaltbar.

## Funktionen

### Tödlich / Nicht-tödlich
- Vor jedem Angriffswurf fragt ein Dialog: **Tödlich** oder **Nicht-tödlich**.
- Dialog schließen (X) bricht den Angriff ab.
- Nicht-tödliche Angriffe bekommen im Chat ein Abzeichen (Angriff und Schaden).
- Fällt ein Ziel durch nicht-tödlichen Schaden auf 0 TP, wird es **bewusstlos + stabil** statt tot – auch wenn dnd5e NSCs sonst automatisch als tot markiert.
- Wird die Kreatur wieder geheilt, verschwinden die Zustände automatisch.

Einstellungen: an/aus · nur Nahkampf · auch bei NSC-Angriffen fragen · Chat-Hinweis beim Niederschlagen

### Savage Attacker
- Hat ein Charakter das Talent **Savage Attacker**, fragt vor jedem Waffen-Schadenswurf ein Dialog, ob es eingesetzt wird.
- Bei „Ja“ wird der Schaden **zweimal gewürfelt**, der **höhere** Wurf zählt. Im Chat stehen beide Ergebnisse.
- Mit Dice So Nice rollen beide Würfe sichtbar.

Einstellungen: an/aus · nur einmal pro Zug (im Kampf) · Talent-Namen (Standard: „Savage Attacker, Wilder Angreifer“)

## Installation
Manifest-URL in Foundry unter *Module installieren* eintragen:

```
https://github.com/Ascandir/Ascandir---Feat-Skill-Fixes/releases/latest/download/module.json
```
