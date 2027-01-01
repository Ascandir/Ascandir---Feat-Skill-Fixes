/**
 * Ascandir - Feat & Skill Fixes
 *
 * Bringt Talente und Entscheidungen für D&D 5e (dnd5e 6.x, Foundry v14) zum Laufen.
 * Jede Funktion ist in den Spieleinstellungen für den SL einzeln schaltbar.
 *
 * 1) Tödlich / Nicht-tödlich
 *    - Vor jedem Angriffswurf fragt ein Dialog: tödlich oder nicht-tödlich?
 *    - Die Wahl steht als Flag an der Angriffsnachricht und wird an die Schadensnachricht
 *      derselben Aktivität weitergegeben.
 *    - Wird Schaden aus einer nicht-tödlichen Schadensnachricht angewendet und fällt das Ziel
 *      dadurch auf 0 TP, wird es bewusstlos + stabil statt tot.
 *    - Tödlicher Schaden (auch Schaden ohne Auswahl) auf 0 TP: NSC sofort tot,
 *      Spieler-Charaktere/wichtige NSCs je nach Einstellung bewusstlos mit Todesrettungswürfen oder tot.
 *    - Untote Zähigkeit (Zombies): automatischer KON-Rettungswurf SG 5 + Schaden, bei Erfolg 1 TP.
 *
 * 2) Savage Attacker
 *    - Hat der Charakter das Talent und würfelt Schaden mit einer Waffe, fragt ein Dialog als Erstes
 *      (noch vor dem Schadens-Fenster von dnd5e), ob Savage Attacker eingesetzt wird.
 *    - Bei „Ja“ wird der Schaden zweimal gewürfelt, der höhere Wurf zählt. Beide Ergebnisse stehen im Chat.
 *    - Optional nur einmal pro Zug (im Kampf).
 *
 * 3) Guidance / 4) Rune Knight / 5) True Strike (siehe jeweiligen Abschnitt)
 *
 * 3) Guidance
 *    - Ersetzt die 18 Einzel-Effekte durch eine Auswahl: eine Fertigkeit, ein Ziel, ein Effekt (+1W4),
 *      an die Konzentration gebunden.
 *
 * Technik (geprüft am Quellcode von dnd5e 6.0.6):
 *    - AttackActivity#rollAttack wird umhüllt (async), damit der Dialog vor dem Angriffswurf kommt.
 *    - DamageRoll.buildEvaluate wird umhüllt: läuft nach dem Schadens-Dialog von dnd5e und vor dem Würfeln.
 *    - "dnd5e.preApplyDamage" markiert das Ziel, Actor5e#updateDowned setzt dann bewusstlos statt tot.
 */

const MODULE_ID = "ascandir-feat-skill-fixes";

const SETTINGS = {
  LETHAL: "lethalChoice",
  LETHAL_MELEE: "lethalMeleeOnly",
  LETHAL_NPC: "lethalAskNpc",
  LETHAL_CHAT: "lethalChatNote",
  LETHAL_PC: "lethalPcMode",
  FORTITUDE: "undeadFortitude",
  FORTITUDE_NAMES: "undeadFortitudeNames",
  SAVAGE: "savageAttacker",
  SAVAGE_ONCE: "savageOncePerTurn",
  SAVAGE_NAMES: "savageFeatNames",
  GUIDANCE: "guidance",
  GUIDANCE_NAMES: "guidanceNames",
  RUNES: "runeKnight",
  RUNES_SETUP: "runeKnightSetup",
  RUNES_GIANT: "runeKnightGiantsMight",
  TRUESTRIKE: "trueStrike",
  TRUESTRIKE_NAMES: "trueStrikeNames",
  SENTINEL: "sentinel",
  SENTINEL_DAS: "sentinelUseDas",
  SENTINEL_NAMES: "sentinelNames",
  DISENGAGE_NAMES: "disengageNames",
  RESISTANCE: "resistance",
  RESISTANCE_NAMES: "resistanceNames",
  ELDRITCH: "eldritchBlast",
  ELDRITCH_NAMES: "eldritchBlastNames"
};

const setting = key => game.settings.get(MODULE_ID, key);
const loc = (key, data) => (data ? game.i18n.format(key, data) : game.i18n.localize(key));

/* -------------------------------------------- */
/*  Einstellungen                               */
/* -------------------------------------------- */

Hooks.once("init", () => {
  const reg = (key, type, def, extra = {}) => game.settings.register(MODULE_ID, key, {
    name: `AFC.Settings.${key}.Name`,
    hint: `AFC.Settings.${key}.Hint`,
    scope: "world",
    config: true,
    restricted: true,
    type,
    default: def,
    ...extra
  });

  // Tödlich / Nicht-tödlich
  reg(SETTINGS.LETHAL, Boolean, true);
  reg(SETTINGS.LETHAL_MELEE, Boolean, true);
  reg(SETTINGS.LETHAL_NPC, Boolean, false);
  reg(SETTINGS.LETHAL_CHAT, Boolean, true);
  reg(SETTINGS.LETHAL_PC, String, "deathSaves", { choices: {
    deathSaves: "AFC.Settings.lethalPcMode.DeathSaves",
    dead: "AFC.Settings.lethalPcMode.Dead"
  } });

  // Untote Zähigkeit (Zombies u. Ä.)
  reg(SETTINGS.FORTITUDE, Boolean, true);
  reg(SETTINGS.FORTITUDE_NAMES, String, "Undead Fortitude, Untote Zähigkeit");

  // Savage Attacker
  reg(SETTINGS.SAVAGE, Boolean, true);
  reg(SETTINGS.SAVAGE_ONCE, Boolean, true);
  reg(SETTINGS.SAVAGE_NAMES, String, "Savage Attacker, Wilder Angreifer");

  // Guidance
  reg(SETTINGS.GUIDANCE, Boolean, true);
  reg(SETTINGS.GUIDANCE_NAMES, String, "Guidance, Führung, Göttliche Führung");

  // Rune Knight
  reg(SETTINGS.RUNES, Boolean, true);
  reg(SETTINGS.RUNES_SETUP, Boolean, true);
  reg(SETTINGS.RUNES_GIANT, Boolean, true);

  // True Strike
  reg(SETTINGS.TRUESTRIKE, Boolean, true);
  reg(SETTINGS.TRUESTRIKE_NAMES, String, "True Strike, Wahrer Schlag, Zielsicherer Schlag, Treffsicherer Schlag");

  // Sentinel
  reg(SETTINGS.SENTINEL, Boolean, true);
  reg(SETTINGS.SENTINEL_DAS, Boolean, true);
  reg(SETTINGS.SENTINEL_NAMES, String, "Sentinel, Wächter, Wachposten, Schildwache");
  reg(SETTINGS.DISENGAGE_NAMES, String, "Disengage, Rückzug, Lösen");

  // Resistance
  reg(SETTINGS.RESISTANCE, Boolean, true);
  reg(SETTINGS.RESISTANCE_NAMES, String, "Resistance, Resistenz, Widerstand");

  reg(SETTINGS.ELDRITCH, Boolean, true);
  reg(SETTINGS.ELDRITCH_NAMES, String, "Eldritch Blast, Schauriger Strahl, Hexenfeuer");
});

Hooks.once("ready", () => {
  game.socket.on(`module.${MODULE_ID}`, onSocket);
});

Hooks.once("setup", () => {
  patchAttack();
  patchDamageEvaluate();
  patchRollDamage();
  patchApplyDamageForResistance();
  patchUpdateDowned();
});

/* -------------------------------------------- */
/*  Hilfsfunktionen                             */
/* -------------------------------------------- */

const { DialogV2 } = foundry.applications.api;

/** Kennung des aktuellen Zugs im laufenden Kampf, sonst null. */
function currentTurnKey() {
  const c = game.combat;
  if ( !c?.started ) return null;
  return `${c.id}:${c.round}:${c.turn}`;
}

/** Namen der Ziele für die Anzeige im Dialog. */
function targetNames() {
  return Array.from(game.user.targets ?? []).map(t => t.name).filter(Boolean);
}

function escape(s) {
  return foundry.utils.escapeHTML ? foundry.utils.escapeHTML(String(s)) : String(s);
}

/* -------------------------------------------- */
/*  1) Tödlich / Nicht-tödlich                  */
/* -------------------------------------------- */

/** Soll für diesen Angriff gefragt werden? */
function shouldAskLethal(activity) {
  const skip = reason => {
    console.log(`${MODULE_ID} | Tödlich/Nicht-tödlich: keine Frage (${reason})`);
    return false;
  };
  if ( !setting(SETTINGS.LETHAL) ) return skip("Einstellung aus");
  const actor = activity?.actor;
  if ( !actor ) return skip("kein Akteur");
  // Reine Fernkampf-Angriffe überspringen, wenn nur Nahkampf erlaubt ist.
  if ( setting(SETTINGS.LETHAL_MELEE) && (activity.attack?.type?.value === "ranged") ) return skip("Fernkampf");
  // Spieler werden immer gefragt. Der SL nur bei Spieler-Charakteren oder wenn „auch NSCs“ an ist.
  const isPc = (actor.type === "character") || actor.hasPlayerOwner;
  if ( game.user.isGM && !isPc && !setting(SETTINGS.LETHAL_NPC) ) return skip("NSC-Angriff des SL");
  return true;
}

/**
 * Dialog „Tödlich oder nicht-tödlich?“.
 * @returns {Promise<boolean|null>} true = tödlich, false = nicht-tödlich, null = Angriff abgebrochen
 */
async function askLethal(activity) {
  const targets = targetNames();
  const targetLine = targets.length
    ? `<p class="afc-dialog-targets"><i class="fa-solid fa-crosshairs"></i> ${targets.map(escape).join(", ")}</p>`
    : "";
  const melee = setting(SETTINGS.LETHAL_MELEE) ? `<p class="hint">${loc("AFC.Lethal.MeleeHint")}</p>` : "";
  const result = await DialogV2.wait({
    window: { title: loc("AFC.Lethal.Title"), icon: "fa-solid fa-skull" },
    classes: ["afc-dialog"],
    position: { width: 380 },
    content: `<div class="afc-dialog-body">
        <p class="afc-dialog-item"><img src="${activity.item.img}" alt=""> <strong>${escape(activity.item.name)}</strong></p>
        ${targetLine}
        <p>${loc("AFC.Lethal.Question")}</p>
        ${melee}
      </div>`,
    buttons: [
      { action: "lethal", label: loc("AFC.Lethal.Lethal"), icon: "fa-solid fa-skull", default: true },
      { action: "nonlethal", label: loc("AFC.Lethal.Nonlethal"), icon: "fa-solid fa-hand-fist" }
    ],
    rejectClose: false
  });
  if ( result === "lethal" ) return true;
  if ( result === "nonlethal" ) return false;
  return null;
}

/* -------------------------------------------- */
/*  Eldritch Blast                              */
/* -------------------------------------------- */

function isEldritchBlastItem(item) {
  if ( !item || (item.type !== "spell") || !setting(SETTINGS.ELDRITCH) ) return false;
  if ( item.system?.identifier === "eldritch-blast" ) return true;
  const names = String(setting(SETTINGS.ELDRITCH_NAMES) ?? "")
    .split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
  return names.includes(item.name.trim().toLowerCase());
}

function eldritchBeamCount(actor) {
  const lvl = actor?.system?.details?.level ?? 0;
  if ( lvl >= 17 ) return 4;
  if ( lvl >= 11 ) return 3;
  if ( lvl >= 5 ) return 2;
  return 1;
}

async function askEldritchDistribution(activity, targets, beams) {
  const rows = targets.map((t, i) => `<div class="form-group"><label>${escape(t.name)}</label>
    <select name="beam-${i}">${Array.from({length: beams}, (_, n) => n + 1)
      .map(n => `<option value="${n}" ${n === 1 ? "selected" : ""}>${n}</option>`).join("")}</select></div>`).join("");
  const result = await DialogV2.wait({
    window: { title: loc("AFC.Eldritch.Title"), icon: "fa-solid fa-bolt" },
    classes: ["afc-dialog"],
    position: { width: 400 },
    content: `<div class="afc-dialog-body">
        <p class="afc-dialog-item"><img src="${activity.item.img}" alt=""> <strong>${escape(activity.item.name)}</strong></p>
        <p>${loc("AFC.Eldritch.Distribute", { beams, targets: targets.length })}</p>
        ${rows}
        <p class="hint afc-eldritch-sum" data-beams="${beams}"></p>
      </div>`,
    render: (event, dialog) => {
      const form = dialog.element.querySelector("form") ?? dialog.element;
      const hint = form.querySelector(".afc-eldritch-sum");
      const selects = () => Array.from(form.querySelectorAll("select[name^='beam-']"));
      const update = () => {
        const sum = selects().reduce((s, el) => s + Number(el.value), 0);
        if ( hint ) {
          hint.textContent = loc("AFC.Eldritch.Sum", { sum, beams });
          hint.style.color = (sum === beams) ? "" : "var(--color-level-error, #c44)";
        }
      };
      selects().forEach(el => el.addEventListener("change", update));
      update();
    },
    buttons: [
      {
        action: "ok", label: loc("AFC.Eldritch.Shoot"), icon: "fa-solid fa-bolt", default: true,
        callback: (event, button) => {
          const values = targets.map((_, i) => Number(button.form.elements[`beam-${i}`].value));
          const sum = values.reduce((s, n) => s + n, 0);
          if ( sum !== beams ) {
            ui.notifications.warn(loc("AFC.Eldritch.SumWarn", { sum, beams }));
            return null;
          }
          return values;
        }
      },
      { action: "cancel", label: loc("AFC.Guidance.Cancel"), icon: "fa-solid fa-xmark" }
    ],
    rejectClose: false
  });
  if ( !Array.isArray(result) ) return null;
  const sum = result.reduce((s, n) => s + n, 0);
  if ( sum !== beams ) return null;
  return result;
}

async function rollEldritchBurst(activity, original, config = {}, dialog = {}, message = {}) {
  const actor = activity.actor;
  const beams = eldritchBeamCount(actor);
  const targets = Array.from(game.user.targets ?? []).filter(t => t?.id);

  if ( targets.length === 0 ) {
    ui.notifications.warn(loc("AFC.Eldritch.NeedTarget", { beams }));
    return null;
  }
  if ( targets.length > beams ) {
    ui.notifications.warn(loc("AFC.Eldritch.TooMany", { beams, targets: targets.length }));
    return null;
  }

  let assignments;
  if ( targets.length === 1 ) {
    assignments = Array.from({ length: beams }, () => targets[0]);
  } else if ( targets.length === beams ) {
    assignments = [...targets];
  } else {
    const dist = await askEldritchDistribution(activity, targets, beams);
    if ( !dist ) return null;
    assignments = [];
    targets.forEach((t, i) => { for ( let n = 0; n < (dist[i] || 0); n++ ) assignments.push(t); });
    if ( assignments.length !== beams ) return null;
  }

  await chatNote(actor, "afc-eldritch", "fa-bolt", loc("AFC.Eldritch.Reminder", {
    name: escape(actor.getActiveTokens?.()[0]?.name ?? actor.name),
    beams,
    level: actor?.system?.details?.level ?? 0
  }));

  let lethalFlag = null;
  if ( shouldAskLethal(activity) ) {
    const lethal = await askLethal(activity);
    if ( lethal === null ) return null;
    lethalFlag = lethal;
  }

  const originalTargetIds = Array.from(game.user.targets ?? []).map(t => t.id);
  const results = [];
  for ( let i = 0; i < assignments.length; i++ ) {
    const target = assignments[i];
    try { game.user.updateTokenTargets([target.id]); } catch (err) { console.warn(`${MODULE_ID} | Eldritch target`, err); }
    const msg = foundry.utils.mergeObject(foundry.utils.deepClone(message ?? {}), {
      data: { flags: { [MODULE_ID]: { eldritch: { beam: i + 1, beams, target: target.name } } } }
    }, { inplace: false });
    if ( lethalFlag !== null ) {
      foundry.utils.setProperty(msg, `data.flags.${MODULE_ID}.attack`, { lethal: lethalFlag, activity: activity.uuid });
    }
    const cfg = foundry.utils.mergeObject(foundry.utils.deepClone(config ?? {}), { afcEldritchSub: true }, { inplace: false });
    const r = await original.call(activity, cfg, { configure: false }, msg);
    results.push(r);
  }
  try { game.user.updateTokenTargets(originalTargetIds); } catch (err) { console.warn(`${MODULE_ID} | Eldritch restore targets`, err); }
  return results.at(-1) ?? null;
}

/** Umhüllt AttackActivity#rollAttack: Eldritch-Blast-Burst + optional Tödlich/Nicht-tödlich. */
function patchAttack() {
  const cls = dnd5e?.documents?.activity?.AttackActivity;
  if ( !cls?.prototype?.rollAttack ) {
    console.warn(`${MODULE_ID} | AttackActivity#rollAttack nicht gefunden - Tödlich/Nicht-tödlich deaktiviert.`);
    return;
  }
  const original = cls.prototype.rollAttack;
  cls.prototype.rollAttack = async function(config = {}, dialog = {}, message = {}) {
    if ( !config?.afcEldritchSub && isEldritchBlastItem(this?.item) ) {
      return await rollEldritchBurst(this, original, config, dialog, message);
    }
    if ( !config?.afcEldritchSub && shouldAskLethal(this) ) {
      const lethal = await askLethal(this);
      if ( lethal === null ) return null; // Dialog geschlossen = Angriff abbrechen
      message = foundry.utils.mergeObject(message ?? {}, {
        data: { flags: { [MODULE_ID]: { attack: { lethal, activity: this.uuid } } } }
      }, { inplace: false });
    }
    return original.call(this, config, dialog, message);
  };
}

/** Sucht die passende Angriffsnachricht zu einem Schadenswurf. */
function findAttackChoice(activity, originId) {
  const messages = game.messages.contents;
  const now = Date.now();
  for ( let i = messages.length - 1, n = 0; (i >= 0) && (n < 150); i--, n++ ) {
    const m = messages[i];
    const flag = m.getFlag(MODULE_ID, "attack");
    if ( !flag || (flag.activity !== activity.uuid) ) continue;
    const mOrigin = foundry.utils.getProperty(m, "system.origin");
    if ( originId ) {
      if ( mOrigin === originId ) return flag;
      continue;
    }
    // Ohne Ursprungskarte (z. B. direkt aus einem HUD): letzter Angriff dieser Aktivität der letzten 10 Minuten.
    if ( (now - (m.timestamp ?? 0)) < 10 * 60 * 1000 ) return flag;
    return null;
  }
  return null;
}

/** Gibt die Wahl der Angriffsnachricht an die Schadensnachricht weiter. */
Hooks.on("dnd5e.preRollDamageV2", (config, dialog, message) => {
  if ( !setting(SETTINGS.LETHAL) ) return;
  const activity = config.subject;
  if ( !activity?.uuid ) return;
  const originId = foundry.utils.getProperty(message, "data.system.origin")
    ?? config.event?.target?.closest?.("[data-message-id]")?.dataset.messageId;
  const choice = findAttackChoice(activity, originId);
  if ( !choice ) return;
  message.data ??= {};
  foundry.utils.setProperty(message.data, `flags.${MODULE_ID}.lethal`, choice.lethal);
});

/** Erkennt „Untote Zähigkeit“ (Undead Fortitude) o. Ä. auf dem Ziel. */
function hasFortitude(actor) {
  if ( !setting(SETTINGS.FORTITUDE) || !actor?.items ) return false;
  const names = String(setting(SETTINGS.FORTITUDE_NAMES) ?? "")
    .split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
  return actor.items.some(i => (i.system?.identifier === "undead-fortitude")
    || names.includes(i.name.trim().toLowerCase()));
}

/**
 * Beim Anwenden von Schaden: Fällt das Ziel auf 0 TP, merken wir uns, ob der Schaden tödlich war
 * und ob ein Rettungswurf (Untote Zähigkeit) fällig ist. Der Rest passiert in updateDowned.
 * Schaden ohne Auswahl (Zauber, Fallen …) gilt als tödlich.
 */
Hooks.on("dnd5e.preApplyDamage", (actor, amount, updates, options) => {
  const lethalOn = setting(SETTINGS.LETHAL);
  if ( !lethalOn && !setting(SETTINGS.FORTITUDE) ) return;
  const hp = actor.system.attributes?.hp;
  const newValue = updates["system.attributes.hp.value"];
  if ( !hp || !(hp.value > 0) || !(newValue <= 0) ) return;

  const msg = options?.origin ?? options?.originatingMessage;
  const lethal = !(lethalOn && (msg?.getFlag?.(MODULE_ID, "lethal") === false));

  let fortitude = null;
  if ( hasFortitude(actor) ) {
    const rolls = msg?.rolls ?? [];
    const radiant = rolls.some(r => r.options?.type === "radiant");
    const critical = rolls.some(r => r.isCritical || r.options?.isCritical);
    fortitude = { dc: 5 + Math.max(0, Math.floor(amount)), blocked: radiant ? "radiant" : (critical ? "critical" : null) };
  }

  updates[`flags.${MODULE_ID}.downed`] = { lethal, fortitude, applyDead: lethalOn };
});

/** Status-Effekt aus der dnd5e-Konfiguration anlegen (gleich wie dnd5e es tut). */
async function addStatus(actor, statusId, extraFlags = {}) {
  if ( actor.statuses?.has(statusId) ) return;
  const known = Array.isArray(CONFIG.statusEffects)
    ? CONFIG.statusEffects.some(s => s.id === statusId)
    : !!CONFIG.statusEffects?.[statusId];
  if ( !known ) return;
  const effect = await ActiveEffect.implementation.fromStatusEffect(statusId);
  effect.updateSource({ flags: foundry.utils.mergeObject(
    { dnd5e: { autoDowned: true }, [MODULE_ID]: { downed: true } }, extraFlags) });
  return ActiveEffect.implementation.create(effect, { parent: actor, keepId: true });
}

function chatNote(actor, cls, icon, text) {
  return ChatMessage.implementation.create({
    speaker: ChatMessage.implementation.getSpeaker({ actor }),
    content: `<div class="afc-chat-note ${cls}"><i class="fa-solid ${icon}"></i> ${text}</div>`
  });
}

/** Rettungswurf für Untote Zähigkeit. @returns {Promise<boolean>} true = bleibt auf 1 TP */
async function rollFortitude(actor, fortitude) {
  const name = escape(actor.token?.name ?? actor.name);
  if ( fortitude.blocked ) {
    const why = loc(fortitude.blocked === "radiant" ? "AFC.Fortitude.Radiant" : "AFC.Fortitude.Critical");
    await chatNote(actor, "afc-fortitude", "fa-skull", loc("AFC.Fortitude.Blocked", { name, why }));
    return false;
  }
  const rolls = await actor.rollSavingThrow(
    { ability: "con", target: fortitude.dc },
    { configure: false },
    { data: { flavor: loc("AFC.Fortitude.Flavor", { dc: fortitude.dc }) } }
  );
  const roll = rolls?.[0];
  if ( !roll ) return false;
  const success = roll.isSuccess ?? (roll.total >= fortitude.dc);
  await chatNote(actor, "afc-fortitude", success ? "fa-heart-pulse" : "fa-skull",
    loc(success ? "AFC.Fortitude.Success" : "AFC.Fortitude.Failure", { name, dc: fortitude.dc }));
  return success;
}

/**
 * Umhüllt Actor5e#updateDowned. Bei 0 TP durch Schaden, den dieses Modul markiert hat:
 *  - Untote Zähigkeit: Rettungswurf, bei Erfolg zurück auf 1 TP.
 *  - Tödlich: NSC tot (Spieler-Charaktere/wichtige NSCs je nach Einstellung bewusstlos mit Todesrettungswürfen).
 *  - Nicht-tödlich: bewusstlos + stabil.
 */
function patchUpdateDowned() {
  const proto = CONFIG.Actor.documentClass?.prototype;
  if ( !proto?.updateDowned ) {
    console.warn(`${MODULE_ID} | Actor5e#updateDowned nicht gefunden – Tod/Bewusstlos-Logik deaktiviert.`);
    return;
  }
  const original = proto.updateDowned;
  proto.updateDowned = async function(options) {
    const downed = this.getFlag(MODULE_ID, "downed");
    if ( !downed ) return original.call(this, options);

    const hp = this.system.attributes?.hp;
    if ( hp?.value ) {
      // Wieder Trefferpunkte: Markierung entfernen, dnd5e räumt die autoDowned-Effekte selbst ab.
      await this.unsetFlag(MODULE_ID, "downed");
      return original.call(this, options);
    }

    // 1) Untote Zähigkeit
    if ( downed.fortitude && !downed.fortitudeDone ) {
      await this.setFlag(MODULE_ID, "downed.fortitudeDone", true);
      if ( await rollFortitude(this, downed.fortitude) ) {
        await this.unsetFlag(MODULE_ID, "downed");
        await this.update({ "system.attributes.hp.value": 1 });
        return;
      }
    }

    if ( this.statuses.has("dead") ) return; // schon tot (z. B. vom SL gesetzt)
    const name = escape(this.token?.name ?? this.name);

    // 2) Tödlich
    if ( downed.lethal ) {
      if ( !downed.applyDead ) return original.call(this, options);
      const isPc = (this.type === "character") || this.system.traits?.important;
      if ( isPc && (setting(SETTINGS.LETHAL_PC) === "deathSaves") ) {
        await addStatus(this, "unconscious");
        return;
      }
      const autoUnc = this.effects.filter(e => e.getFlag("dnd5e", "autoDowned") && e.statuses.has("unconscious"));
      if ( autoUnc.length ) await this.deleteEmbeddedDocuments("ActiveEffect", autoUnc.map(e => e.id));
      await addStatus(this, "dead", { core: { overlay: true } });
      return;
    }

    // 3) Nicht-tödlich
    const autoDead = this.effects.filter(e => e.getFlag("dnd5e", "autoDowned") && e.statuses.has("dead"));
    if ( autoDead.length ) await this.deleteEmbeddedDocuments("ActiveEffect", autoDead.map(e => e.id));
    const wasUnconscious = this.statuses.has("unconscious");
    await addStatus(this, "unconscious");
    await addStatus(this, "stable");
    if ( !wasUnconscious && setting(SETTINGS.LETHAL_CHAT) ) {
      await chatNote(this, "afc-nonlethal", "fa-hand-fist", loc("AFC.Lethal.KnockedOut", { name }));
    }
  };
}

/* -------------------------------------------- */
/*  2) Savage Attacker                          */
/* -------------------------------------------- */

function featNames() {
  return String(setting(SETTINGS.SAVAGE_NAMES) ?? "")
    .split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
}

function hasSavageAttacker(actor) {
  if ( !actor?.items ) return false;
  const names = featNames();
  return actor.items.some(i => (i.type === "feat")
    && ((i.system?.identifier === "savage-attacker") || names.includes(i.name.trim().toLowerCase())));
}

/** Darf für diese Aktivität Savage Attacker angeboten werden? Gründe fürs Nein stehen in der Konsole. */
function savageEligibleFor(activity) {
  const skip = reason => {
    if ( hasSavageAttacker(activity?.actor) ) console.log(`${MODULE_ID} | Savage Attacker: keine Frage (${reason})`);
    return false;
  };
  if ( !setting(SETTINGS.SAVAGE) ) return skip("Einstellung aus");
  const actor = activity?.actor;
  if ( !actor ) return false;
  if ( !hasSavageAttacker(actor) ) return false;
  if ( activity.item?.type !== "weapon" ) return skip("keine Waffe");
  if ( !actor.isOwner ) return skip("nicht Besitzer");
  if ( setting(SETTINGS.SAVAGE_ONCE) ) {
    const key = currentTurnKey();
    if ( key && (actor.getFlag(MODULE_ID, "savageTurn") === key) ) return skip("in diesem Zug schon genutzt");
  }
  return true;
}

function savageEligible(rolls, config) {
  if ( !rolls?.length || (config?.evaluate === false) ) return false;
  return savageEligibleFor(config?.subject);
}

/** Umhüllt Activity#rollDamage: Frage ganz am Anfang, noch vor dem Schadens-Fenster von dnd5e. */
function patchRollDamage() {
  const patched = new Set();
  for ( const type of Object.values(CONFIG.DND5E.activityTypes ?? {}) ) {
    let proto = type.documentClass?.prototype;
    while ( proto && !Object.hasOwn(proto, "rollDamage") ) proto = Object.getPrototypeOf(proto);
    if ( !proto || patched.has(proto) ) continue;
    patched.add(proto);
    const original = proto.rollDamage;
    proto.rollDamage = async function(config = {}, dialog = {}, message = {}) {
      if ( savageEligibleFor(this) ) {
        const use = await askSavage(this);
        message = foundry.utils.mergeObject(message ?? {}, {
          data: { flags: { [MODULE_ID]: { savageChoice: use } } }
        }, { inplace: false });
      }
      return original.call(this, config, dialog, message);
    };
  }
  if ( !patched.size ) console.warn(`${MODULE_ID} | Activity#rollDamage nicht gefunden – Savage-Frage kommt erst nach dem Schadens-Fenster.`);
}

async function askSavage(activity) {
  const once = setting(SETTINGS.SAVAGE_ONCE) && currentTurnKey();
  const result = await DialogV2.wait({
    window: { title: loc("AFC.Savage.Title"), icon: "fa-solid fa-dice" },
    classes: ["afc-dialog"],
    position: { width: 380 },
    content: `<div class="afc-dialog-body">
        <p class="afc-dialog-item"><img src="${activity.item.img}" alt=""> <strong>${escape(activity.item.name)}</strong></p>
        <p>${loc("AFC.Savage.Question")}</p>
        ${once ? `<p class="hint">${loc("AFC.Savage.OnceHint")}</p>` : ""}
      </div>`,
    buttons: [
      { action: "yes", label: loc("AFC.Savage.Yes"), icon: "fa-solid fa-dice", default: true },
      { action: "no", label: loc("AFC.Savage.No"), icon: "fa-solid fa-xmark" }
    ],
    rejectClose: false
  });
  return result === "yes";
}

/** Umhüllt DamageRoll.buildEvaluate: Frage vor dem Würfeln, zweiter Wurf danach. */
function patchDamageEvaluate() {
  const DamageRoll = CONFIG.Dice.DamageRoll;
  if ( !DamageRoll?.buildEvaluate ) {
    console.warn(`${MODULE_ID} | DamageRoll.buildEvaluate nicht gefunden – Savage Attacker deaktiviert.`);
    return;
  }
  const original = DamageRoll.buildEvaluate;
  DamageRoll.buildEvaluate = async function(rolls, config = {}, message = {}) {
    // Schon vorher gefragt (rollDamage)? Sonst hier fragen (Rückfall, z. B. wenn ein anderes Modul
    // den Schadenswurf direkt auslöst).
    const flags = foundry.utils.getProperty(message, `data.flags.${MODULE_ID}`);
    let useSavage = flags?.savageChoice;
    if ( flags ) delete flags.savageChoice;
    if ( useSavage === undefined ) useSavage = savageEligible(rolls, config) ? await askSavage(config.subject) : false;
    if ( useSavage && !rolls?.length ) return original.call(this, rolls, config, message);

    await original.call(this, rolls, config, message);
    if ( !useSavage || !rolls.length ) return;

    const actor = config.subject.actor;
    const first = rolls.map(r => r);
    const second = rolls.map(r => r.clone());
    for ( const r of second ) if ( !r._evaluated ) await r.evaluate();

    const sum = list => list.reduce((s, r) => s + (Number(r.total) || 0), 0);
    const totalA = sum(first);
    const totalB = sum(second);
    const keepSecond = totalB > totalA;
    const discarded = keepSecond ? first : second;

    // Den verworfenen Wurf mit Dice So Nice auch zeigen (der behaltene kommt mit der Chatnachricht).
    if ( game.dice3d ) {
      try {
        await Promise.all(discarded.map(r => game.dice3d.showForRoll(r, game.user, true)));
      } catch(err) { console.warn(`${MODULE_ID} | Dice So Nice`, err); }
    }

    console.log(`${MODULE_ID} | Savage Attacker: 1. Wurf ${totalA}, 2. Wurf ${totalB} → ${Math.max(totalA, totalB)}`);
    if ( keepSecond ) rolls.splice(0, rolls.length, ...second);

    message.data ??= {};
    foundry.utils.setProperty(message.data, `flags.${MODULE_ID}.savage`, {
      first: totalA, second: totalB, kept: keepSecond ? 2 : 1
    });

    const key = currentTurnKey();
    if ( key ) await actor.setFlag(MODULE_ID, "savageTurn", key);
  };
}

/* -------------------------------------------- */
/*  3) Guidance                                 */
/* -------------------------------------------- */

/**
 * Die mitgelieferte Guidance (dnd5e 2024 / Plutonium) hängt 18 Effekte an die Chatkarte – einen pro Fertigkeit.
 * Wir ersetzen das: Nach dem Wirken wählt der Zauberer EINE Fertigkeit und ein Ziel, das Ziel bekommt genau
 * einen Effekt (+1W4 auf Würfe mit dieser Fertigkeit, 1 Minute), der an die Konzentration gebunden ist.
 * Die 18 Effekt-Knöpfe auf der Chatkarte werden ausgeblendet.
 */

function isGuidance(item) {
  if ( !item || (item.type !== "spell") || !setting(SETTINGS.GUIDANCE) ) return false;
  if ( item.system?.identifier === "guidance" ) return true;
  const names = String(setting(SETTINGS.GUIDANCE_NAMES) ?? "")
    .split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
  return names.includes(item.name.trim().toLowerCase());
}

function skillLabel(key) {
  const label = CONFIG.DND5E.skills[key]?.label ?? key;
  return game.i18n.localize(label);
}

/** Dialog: Fertigkeit + Ziel wählen. */
async function askGuidance(item, candidates) {
  const last = game.user.getFlag(MODULE_ID, "guidanceSkill");
  const skills = Object.keys(CONFIG.DND5E.skills)
    .map(k => ({ key: k, label: skillLabel(k) }))
    .sort((a, b) => a.label.localeCompare(b.label, game.i18n.lang));
  const skillOptions = skills.map(s =>
    `<option value="${s.key}" ${s.key === last ? "selected" : ""}>${escape(s.label)}</option>`).join("");
  const targetOptions = candidates.map((c, i) =>
    `<option value="${i}">${escape(c.name)}</option>`).join("");

  const result = await DialogV2.wait({
    window: { title: loc("AFC.Guidance.Title"), icon: "fa-solid fa-hands-praying" },
    classes: ["afc-dialog"],
    position: { width: 380 },
    content: `<div class="afc-dialog-body">
        <p class="afc-dialog-item"><img src="${item.img}" alt=""> <strong>${escape(item.name)}</strong></p>
        <p>${loc("AFC.Guidance.Question")}</p>
        <div class="form-group"><label>${loc("AFC.Guidance.Skill")}</label>
          <select name="skill">${skillOptions}</select></div>
        <div class="form-group"><label>${loc("AFC.Guidance.Target")}</label>
          <select name="target">${targetOptions}</select></div>
      </div>`,
    buttons: [
      {
        action: "ok", label: loc("AFC.Guidance.Apply"), icon: "fa-solid fa-check", default: true,
        callback: (event, button) => ({
          skill: button.form.elements.skill.value,
          target: Number(button.form.elements.target.value)
        })
      },
      { action: "cancel", label: loc("AFC.Guidance.Cancel"), icon: "fa-solid fa-xmark" }
    ],
    rejectClose: false
  });
  return (result && (typeof result === "object")) ? result : null;
}

/** Effektdaten für ein Ziel bauen. */
function buildGuidanceEffect({ item, activity, skill, concentrationUuid, messageUuid }) {
  return {
    name: loc("AFC.Guidance.EffectName", { spell: item.name, skill: skillLabel(skill) }),
    img: item.img,
    origin: item.uuid,
    type: "base",
    transfer: false,
    disabled: false,
    description: loc("AFC.Guidance.EffectDescription", { skill: skillLabel(skill) }),
    duration: { value: 60, units: "seconds", expiry: "turnStart" },
    system: {
      changes: [{ key: `system.skills.${skill}.bonuses.check`, value: "1d4", type: "add", phase: "initial" }],
      magical: true,
      origin: { activity: activity?.uuid, effect: concentrationUuid, message: messageUuid }
    },
    flags: {
      dnd5e: { dependentOn: concentrationUuid },
      [MODULE_ID]: { guidance: { skill, item: item.uuid, caster: item.actor?.uuid } }
    }
  };
}

/** Effekt anlegen (bei fremden Zielen über den SL). */
async function applyGuidanceEffect(actor, effectData) {
  if ( actor.isOwner ) {
    // Alte Guidance desselben Zauberers auf diesem Ziel ersetzen.
    const caster = effectData.flags[MODULE_ID].guidance.caster;
    const old = actor.effects.filter(e => e.getFlag(MODULE_ID, "guidance")?.caster === caster);
    if ( old.length ) await actor.deleteEmbeddedDocuments("ActiveEffect", old.map(e => e.id));
    return ActiveEffect.implementation.create(effectData, { parent: actor });
  }
  if ( !game.users.activeGM ) {
    ui.notifications.warn(loc("AFC.Guidance.NoGM"));
    return null;
  }
  game.socket.emit(`module.${MODULE_ID}`, { type: "applyEffect", actorUuid: actor.uuid, effectData });
  return null;
}

async function onSocket(data) {
  // Sentinel-Auslöser gehen an alle Clients (jeder prüft seine eigenen Charaktere).
  if ( data?.type === "sentinel" ) return onSentinelTrigger(data);
  if ( !game.user.isActiveGM ) return;
  if ( data?.type === "createEffect" ) {
    const actor = await fromUuid(data.actorUuid);
    if ( actor ) await ActiveEffect.implementation.create(data.effectData, { parent: actor });
    return;
  }
  if ( data?.type === "applyEffect" ) {
    const actor = await fromUuid(data.actorUuid);
    if ( actor ) await applyGuidanceEffect(actor, data.effectData);
  } else if ( data?.type === "runeSave" ) {
    await runeSaveAndApply(data);
  }
}

Hooks.on("dnd5e.postUseActivity", (activity, usageConfig, results) => {
  const item = activity?.item;
  if ( !isGuidance(item) || !item.actor?.isOwner ) return;
  handleGuidance(activity, results).catch(err => console.error(`${MODULE_ID} | Guidance`, err));
});

async function handleGuidance(activity, results) {
  const item = activity.item;
  const caster = item.actor;

  // Ziele: anvisierte Token, sonst der Zauberer selbst.
  const candidates = Array.from(game.user.targets ?? [])
    .filter(t => t.actor)
    .map(t => ({ name: t.name, actor: t.actor }));
  const selfToken = caster.getActiveTokens?.()[0];
  if ( !candidates.some(c => c.actor === caster) ) {
    candidates.push({ name: `${selfToken?.name ?? caster.name} (${loc("AFC.Guidance.Self")})`, actor: caster });
  }

  const choice = await askGuidance(item, candidates);
  if ( !choice ) return;
  await game.user.setFlag(MODULE_ID, "guidanceSkill", choice.skill);

  const target = candidates[choice.target] ?? candidates[0];
  const concentrationId = results?.message?.system?.concentration;
  const concentration = concentrationId ? caster.effects.get(concentrationId) : null;
  const effectData = buildGuidanceEffect({
    item, activity, skill: choice.skill,
    concentrationUuid: concentration?.uuid,
    messageUuid: results?.message?.uuid
  });
  await applyGuidanceEffect(target.actor, effectData);

  await chatNote(caster, "afc-guidance", "fa-hands-praying", loc("AFC.Guidance.Applied", {
    spell: escape(item.name), target: escape(target.name.replace(/ \(.*\)$/, "")), skill: escape(skillLabel(choice.skill))
  }));
}

/** Die 18 Effekt-Knöpfe auf der Guidance-Chatkarte ausblenden. */
Hooks.on("dnd5e.renderChatMessage", (message, html) => {
  if ( !setting(SETTINGS.GUIDANCE) ) return;
  const item = message.getAssociatedItem?.();
  if ( !isGuidance(item) ) return;
  const root = html instanceof HTMLElement ? html : html?.[0];
  root?.querySelectorAll("effect-application, .effects-tray").forEach(el => el.remove());
});

/* -------------------------------------------- */
/*  4) Rune Knight                              */
/* -------------------------------------------- */

/**
 * Runen des Rune Knight (Tasha's) und Giant's Might.
 *  - Passive Wirkung jeder Rune als Effekt auf dem Runen-Merkmal (überträgt sich auf den Charakter).
 *  - Aktive Wirkung beim Benutzen des Merkmals: Effekte, Rettungswürfe der Ziele, Schaden, Dauer.
 *  - Fortlaufende Wirkungen (Feuerrune: 2W6 zu Zugbeginn, Wiederholungswürfe am Zugende) laufen beim SL.
 *  - Optional: Nutzungen (1 pro kurzer Rast, ab Kämpfer 15 zwei) und eine Aktivität einrichten, falls fehlend.
 */

const RUNE_NAMES = {
  cloud: ["cloud rune", "wolkenrune"],
  fire: ["fire rune", "feuerrune"],
  frost: ["frost rune", "frostrune"],
  stone: ["stone rune", "steinrune"],
  hill: ["hill rune", "hügelrune", "huegelrune"],
  storm: ["storm rune", "sturmrune"],
  giant: ["giant's might", "giant’s might", "giants might", "riesenmacht", "macht der riesen", "gigantische macht"]
};

const RUNE_ACTIVATION = {
  cloud: "reaction", fire: "special", frost: "bonus", stone: "reaction", hill: "bonus", storm: "bonus", giant: "bonus"
};

function runeKeyOf(item) {
  if ( !item || (item.type !== "feat") || !setting(SETTINGS.RUNES) ) return null;
  const name = item.name.toLowerCase();
  for ( const [key, names] of Object.entries(RUNE_NAMES) ) {
    if ( (key === "giant") && !setting(SETTINGS.RUNES_GIANT) ) continue;
    if ( names.some(n => name.includes(n)) ) return key;
  }
  return null;
}

function fighterLevel(actor) {
  return actor.classes?.fighter?.system?.levels ?? actor.system.details?.level ?? 1;
}

function runeDC(actor) {
  return 8 + (actor.system.attributes?.prof ?? 2) + (actor.system.abilities?.con?.mod ?? 0);
}

function giantDie(actor) {
  const lvl = fighterLevel(actor);
  return lvl >= 18 ? "1d10" : (lvl >= 10 ? "1d8" : "1d6");
}

const runeName = key => loc(`AFC.Runes.${key}.Name`);
const ch = (key, value, type = "add") => ({ key, value: String(value), type, phase: "initial" });

/* ---------- Passive Wirkungen ---------- */

function passiveChanges(key, actor) {
  switch ( key ) {
    case "cloud": return [ch("system.skills.slt.roll.mode", 1), ch("system.skills.dec.roll.mode", 1)];
    case "frost": return [ch("system.skills.ani.roll.mode", 1), ch("system.skills.itm.roll.mode", 1)];
    case "stone": return [ch("system.skills.ins.roll.mode", 1), ch("system.attributes.senses.darkvision", 120, "upgrade")];
    case "hill": return [ch("system.traits.dr.value", "poison")];
    case "storm": return [ch("system.skills.arc.roll.mode", 1)];
    case "fire": {
      // Doppelter Übungsbonus bei Werkzeugen, in denen man geübt ist = Expertise.
      const tools = actor.system._source?.tools ?? {};
      return Object.entries(tools).filter(([, t]) => (t?.value ?? 0) >= 1)
        .map(([k]) => ch(`system.tools.${k}.value`, 2, "upgrade"));
    }
    default: return null;
  }
}

/** Sorgt dafür, dass jedes Runen-Merkmal genau einen passiven Effekt des Moduls hat (nur SL). */
async function syncRuneItem(item) {
  const key = runeKeyOf(item);
  const actor = item.actor;
  if ( !key || !actor ) return;

  const changes = passiveChanges(key, actor);
  const existing = item.effects.filter(e => e.getFlag(MODULE_ID, "runePassive"));
  if ( changes ) {
    const data = {
      name: loc("AFC.Runes.PassiveName", { rune: item.name }),
      img: item.img,
      type: "base",
      transfer: true,
      disabled: false,
      description: loc(`AFC.Runes.${key}.Passive`),
      system: { changes },
      flags: { [MODULE_ID]: { runePassive: key } }
    };
    const [first, ...rest] = existing;
    if ( rest.length ) await item.deleteEmbeddedDocuments("ActiveEffect", rest.map(e => e.id));
    if ( !first ) await ActiveEffect.implementation.create(data, { parent: item });
    else if ( JSON.stringify(first.system.changes.map(c => [c.key, String(c.value), c.type]))
      !== JSON.stringify(changes.map(c => [c.key, c.value, c.type])) ) {
      await first.update({ "system.changes": changes, name: data.name });
    }
  }

  if ( !setting(SETTINGS.RUNES_SETUP) ) return;
  const updates = {};
  if ( !item.system.uses?.max ) {
    if ( key === "giant" ) {
      updates["system.uses.max"] = "@prof";
      updates["system.uses.recovery"] = [{ period: "lr", type: "recoverAll" }];
    } else {
      // Ab Kämpfer 15 (Master of Runes) zwei Nutzungen.
      updates["system.uses.max"] = "1 + floor(@classes.fighter.levels / 15)";
      updates["system.uses.recovery"] = [{ period: "sr", type: "recoverAll" }];
    }
  }
  if ( !foundry.utils.isEmpty(updates) ) await item.update(updates);
  if ( item.system.activities && !item.system.activities.size ) {
    await item.createActivity("utility", {
      name: runeName(key),
      activation: { type: RUNE_ACTIVATION[key], value: 1 },
      consumption: { targets: [{ type: "itemUses", value: "1", target: "" }] }
    }, { renderSheet: false });
  }
}

const syncQueue = new Map();
function queueRuneSync(actor) {
  if ( !game.user.isActiveGM || !actor || !setting(SETTINGS.RUNES) ) return;
  clearTimeout(syncQueue.get(actor.uuid));
  syncQueue.set(actor.uuid, setTimeout(async () => {
    syncQueue.delete(actor.uuid);
    for ( const item of actor.items ) {
      if ( runeKeyOf(item) ) {
        try { await syncRuneItem(item); } catch(err) { console.error(`${MODULE_ID} | Rune sync`, err); }
      }
    }
  }, 300));
}

Hooks.once("ready", () => {
  if ( !game.user.isActiveGM ) return;
  for ( const actor of game.actors ) if ( actor.items.some(i => runeKeyOf(i)) ) queueRuneSync(actor);
});
Hooks.on("createItem", item => { if ( runeKeyOf(item) || (item.type === "class") ) queueRuneSync(item.actor); });
Hooks.on("updateItem", (item, changed) => {
  if ( changed.name || (item.type === "class") ) if ( runeKeyOf(item) || (item.type === "class") ) queueRuneSync(item.actor);
});
Hooks.on("updateActor", (actor, changed) => {
  if ( changed.system?.tools && actor.items.some(i => runeKeyOf(i) === "fire") ) queueRuneSync(actor);
});

/* ---------- Aktive Wirkungen ---------- */

/** Selbst-Effekt anlegen (ersetzt einen gleichartigen). */
async function applySelfRuneEffect(actor, item, key, seconds, changes, extra = {}) {
  const old = actor.effects.filter(e => e.getFlag(MODULE_ID, "runeActive") === key);
  if ( old.length ) await actor.deleteEmbeddedDocuments("ActiveEffect", old.map(e => e.id));
  return ActiveEffect.implementation.create(foundry.utils.mergeObject({
    name: loc("AFC.Runes.ActiveName", { rune: item.name }),
    img: item.img,
    origin: item.uuid,
    type: "base",
    transfer: false,
    disabled: false,
    description: loc(`AFC.Runes.${key}.Active`),
    duration: { value: seconds, units: "seconds", expiry: "turnStart" },
    system: { changes },
    flags: { [MODULE_ID]: { runeActive: key } }
  }, extra), { parent: actor });
}

function firstTarget() {
  const t = Array.from(game.user.targets ?? [])[0];
  return t?.actor ? t : null;
}

/** Feuerrune: 2W6 Feuerschaden als normale Schadensnachricht (mit Anwenden-Knöpfen). */
async function rollRuneDamage(actor, token, formula, flavor) {
  const TargetsField = dnd5e.dataModels?.chatMessage?.fields?.TargetsField;
  return CONFIG.Dice.DamageRoll.build({
    hookNames: ["damage"],
    rolls: [{ parts: [formula], options: { type: "fire", types: ["fire"] } }]
  }, { configure: false }, {
    create: true,
    data: {
      flavor,
      speaker: ChatMessage.implementation.getSpeaker({ actor }),
      system: { targets: TargetsField && token ? TargetsField.getDescriptors([token]) : [] },
      type: "damage"
    }
  });
}

/** Rettungswurf des Ziels würfeln und bei Fehlschlag den Zustand anlegen (beim Besitzer oder SL). */
async function runeSaveAndApply({ targetUuid, rune, dc, casterUuid, itemImg, itemName }) {
  const target = await fromUuid(targetUuid);
  const actor = target?.actor ?? target;
  if ( !actor ) return;
  const ability = rune === "fire" ? "str" : "wis";
  const rolls = await actor.rollSavingThrow({ ability, target: dc }, { configure: false },
    { data: { flavor: loc(`AFC.Runes.${rune}.SaveFlavor`, { dc }) } });
  const roll = rolls?.[0];
  if ( !roll ) return;
  const success = roll.isSuccess ?? (roll.total >= dc);
  const name = escape(target.name ?? actor.name);
  if ( success ) {
    await chatNote(actor, "afc-rune", "fa-shield", loc(`AFC.Runes.${rune}.Resisted`, { name }));
    return;
  }

  const changes = [];
  let statuses = ["restrained"];
  if ( rune === "stone" ) {
    statuses = ["charmed", "incapacitated"];
    for ( const m of ["walk", "fly", "swim", "climb", "burrow"] ) changes.push(ch(`system.attributes.movement.${m}`, 0, "override"));
  }
  const old = actor.effects.filter(e => e.getFlag(MODULE_ID, "runeCondition")?.rune === rune);
  if ( old.length ) await actor.deleteEmbeddedDocuments("ActiveEffect", old.map(e => e.id));
  await ActiveEffect.implementation.create({
    name: loc(`AFC.Runes.${rune}.ConditionName`, { rune: itemName }),
    img: itemImg,
    origin: casterUuid,
    type: "base",
    transfer: false,
    disabled: false,
    statuses,
    description: loc(`AFC.Runes.${rune}.ConditionDescription`, { dc }),
    duration: { value: 60, units: "seconds", expiry: "turnStart" },
    system: { changes },
    flags: { [MODULE_ID]: { runeCondition: { rune, dc, ability, caster: casterUuid } } }
  }, { parent: actor });
  await chatNote(actor, "afc-rune", rune === "fire" ? "fa-fire" : "fa-mountain",
    loc(`AFC.Runes.${rune}.Failed`, { name }));
}

/** Rettungswurf beim Besitzer des Ziels auslösen, sonst beim SL. */
async function requestRuneSave(token, rune, caster, item) {
  const data = {
    targetUuid: token.document?.uuid ?? token.uuid, rune, dc: runeDC(caster),
    casterUuid: caster.uuid, itemImg: item.img, itemName: item.name
  };
  if ( token.actor?.isOwner ) return runeSaveAndApply(data);
  if ( !game.users.activeGM ) return ui.notifications.warn(loc("AFC.Runes.NoGM"));
  game.socket.emit(`module.${MODULE_ID}`, { type: "runeSave", ...data });
}

/** Wolkenrune: neues Ziel innerhalb von 30 Fuß wählen. */
async function handleCloudRune(actor, item) {
  const self = actor.getActiveTokens?.()[0];
  const tokens = canvas.tokens?.placeables?.filter(t => t.actor && (t !== self) && t.visible) ?? [];
  const near = self ? tokens.filter(t => {
    try { return canvas.grid.measurePath([self.center, t.center]).distance <= 30; } catch { return true; }
  }) : tokens;
  if ( !near.length ) return ui.notifications.warn(loc("AFC.Runes.cloud.NoTargets"));
  const options = near.map((t, i) => `<option value="${i}">${escape(t.name)}</option>`).join("");
  const choice = await DialogV2.wait({
    window: { title: item.name, icon: "fa-solid fa-cloud" },
    classes: ["afc-dialog"],
    position: { width: 380 },
    content: `<div class="afc-dialog-body"><p>${loc("AFC.Runes.cloud.Question")}</p>
      <div class="form-group"><label>${loc("AFC.Guidance.Target")}</label><select name="target">${options}</select></div></div>`,
    buttons: [
      { action: "ok", label: loc("AFC.Guidance.Apply"), icon: "fa-solid fa-check", default: true,
        callback: (event, button) => Number(button.form.elements.target.value) },
      { action: "cancel", label: loc("AFC.Guidance.Cancel"), icon: "fa-solid fa-xmark" }
    ],
    rejectClose: false
  });
  if ( typeof choice !== "number" ) return;
  const target = near[choice];
  await chatNote(actor, "afc-rune", "fa-cloud", loc("AFC.Runes.cloud.Redirected", {
    name: escape(self?.name ?? actor.name), target: escape(target.name)
  }));
}

async function handleRune(key, activity) {
  const item = activity.item;
  const actor = item.actor;
  const name = escape(actor.getActiveTokens?.()[0]?.name ?? actor.name);
  switch ( key ) {
    case "frost": {
      const changes = [];
      for ( const a of ["str", "con"] ) {
        changes.push(ch(`system.abilities.${a}.bonuses.check`, 2), ch(`system.abilities.${a}.bonuses.save`, 2));
      }
      await applySelfRuneEffect(actor, item, key, 600, changes);
      break;
    }
    case "hill":
      await applySelfRuneEffect(actor, item, key, 60, ["bludgeoning", "piercing", "slashing"]
        .map(t => ch("system.traits.dr.value", t)));
      break;
    case "storm":
      await applySelfRuneEffect(actor, item, key, 60, []);
      break;
    case "giant": {
      const token = actor.getActiveTokens?.()[0]?.document;
      const extra = {};
      const sizeOk = ["tiny", "sm", "med"].includes(actor.system.traits?.size);
      if ( token && sizeOk && ((token.width ?? 1) < 2) ) {
        extra.flags = { [MODULE_ID]: { giantSize: { token: token.uuid, width: token.width, height: token.height } } };
      }
      await applySelfRuneEffect(actor, item, key, 60, [
        ch("system.abilities.str.check.roll.mode", 1), ch("system.abilities.str.save.roll.mode", 1)
      ], extra);
      if ( extra.flags && token.isOwner ) await token.update({ width: 2, height: 2 });
      break;
    }
    case "cloud":
      return handleCloudRune(actor, item);
    case "fire":
    case "stone": {
      const target = firstTarget();
      if ( !target ) return ui.notifications.warn(loc("AFC.Runes.NeedTarget"));
      if ( key === "fire" ) {
        await rollRuneDamage(actor, target, "2d6", loc("AFC.Runes.fire.DamageFlavor", { rune: item.name }));
      }
      await requestRuneSave(target, key, actor, item);
      return;
    }
  }
  await chatNote(actor, "afc-rune", "fa-gem", loc(`AFC.Runes.${key}.Used`, { name }));
}

Hooks.on("dnd5e.postUseActivity", (activity, usageConfig, results) => {
  const key = runeKeyOf(activity?.item);
  if ( !key || !activity.item.actor?.isOwner ) return;
  handleRune(key, activity).catch(err => console.error(`${MODULE_ID} | Rune`, err));
  return false; // keine weiteren Aktionen der Original-Aktivität (z. B. doppelte Würfe)
});

/** Doppelte Knöpfe (Effekte, Schaden, Rettungswurf) auf der Chatkarte eines Runen-Merkmals ausblenden. */
Hooks.on("dnd5e.renderChatMessage", (message, html) => {
  if ( !setting(SETTINGS.RUNES) || (message.type !== "usage") ) return;
  const item = message.getAssociatedItem?.();
  if ( !runeKeyOf(item) ) return;
  const root = html instanceof HTMLElement ? html : html?.[0];
  root?.querySelectorAll("effect-application, .effects-tray, .card-buttons").forEach(el => el.remove());
});

/** Giant's Might endet: Token-Größe zurücksetzen. */
Hooks.on("deleteActiveEffect", async (effect, options, userId) => {
  const size = effect.getFlag(MODULE_ID, "giantSize");
  if ( !size || (userId !== game.userId) ) return;
  const token = await fromUuid(size.token);
  if ( token?.isOwner ) await token.update({ width: size.width ?? 1, height: size.height ?? 1 });
});

/** Giant's Might: einmal pro Zug zusätzlicher Schaden bei Waffenangriffen. */
Hooks.on("dnd5e.preRollDamageV2", (config, dialog, message) => {
  if ( !setting(SETTINGS.RUNES) || !setting(SETTINGS.RUNES_GIANT) ) return;
  const activity = config.subject;
  const actor = activity?.actor;
  if ( !actor || (activity.type !== "attack") ) return;
  const isWeapon = (activity.item?.type === "weapon") || (activity.attack?.type?.classification === "unarmed");
  if ( !isWeapon || !actor.effects.some(e => e.getFlag(MODULE_ID, "runeActive") === "giant" && e.active) ) return;
  const key = currentTurnKey();
  if ( key && (actor.getFlag(MODULE_ID, "giantTurn") === key) ) return;
  const roll = config.rolls?.[0];
  if ( !roll?.parts ) return;
  roll.parts.push(giantDie(actor));
  if ( key ) actor.setFlag(MODULE_ID, "giantTurn", key);
});

/* ---------- Fortlaufende Wirkungen im Kampf (nur SL) ---------- */

Hooks.on("updateCombat", async (combat, changed, options) => {
  if ( !game.user.isActiveGM || !setting(SETTINGS.RUNES) ) return;
  if ( !(("turn" in changed) || ("round" in changed)) || (options?.direction === -1) ) return;

  // Ende des vorherigen Zugs: Wiederholungswurf
  const prev = combat.combatants.get(combat.previous?.combatantId);
  const prevActor = prev?.actor;
  if ( prevActor ) {
    for ( const effect of prevActor.effects.filter(e => e.getFlag(MODULE_ID, "runeCondition")) ) {
      const { rune, dc, ability } = effect.getFlag(MODULE_ID, "runeCondition");
      const rolls = await prevActor.rollSavingThrow({ ability, target: dc }, { configure: false },
        { data: { flavor: loc(`AFC.Runes.${rune}.RepeatFlavor`, { dc }) } });
      const roll = rolls?.[0];
      if ( roll && (roll.isSuccess ?? (roll.total >= dc)) ) {
        await effect.delete();
        await chatNote(prevActor, "afc-rune", "fa-unlock", loc(`AFC.Runes.${rune}.Ended`, { name: escape(prev.name) }));
      }
    }
  }

  // Beginn des neuen Zugs: Feuerrune 2W6 Feuerschaden
  const curr = combat.combatant;
  const currActor = curr?.actor;
  if ( !currActor ) return;
  const burning = currActor.effects.find(e => e.getFlag(MODULE_ID, "runeCondition")?.rune === "fire");
  if ( !burning ) return;
  const rolls = await rollRuneDamage(currActor, curr.token?.object, "2d6",
    loc("AFC.Runes.fire.OngoingFlavor", { name: curr.name }));
  const total = rolls?.reduce((s, r) => s + r.total, 0) ?? 0;
  if ( total ) await currActor.applyDamage([{ value: total, type: "fire" }]);
});

/* -------------------------------------------- */
/*  5) True Strike                              */
/* -------------------------------------------- */

/**
 * True Strike (Regeln 2024) „in richtig“:
 *  1. Zauber wirken → Fenster: Waffe wählen (ausgerüstete zuerst) und Schadensart (Waffenart oder gleißend).
 *  2. Die Waffe bekommt kurz eine Verzauberung: Angriff und Schaden nutzen das Zauberattribut.
 *  3. Die normale Angriffsaktivität der Waffe startet (inkl. Munition, Tödlich/Nicht-tödlich usw.).
 *  4. Beim Schadenswurf: gewählte Schadensart + Zusatzschaden gleißend ab Stufe 5/11/17 (1W6/2W6/3W6).
 *  5. Die Verzauberung verschwindet nach dem Schadenswurf, bei einem Fehlschlag, am Zugende oder nach 5 Minuten.
 */

function isTrueStrike(item) {
  if ( !item || (item.type !== "spell") || !setting(SETTINGS.TRUESTRIKE) ) return false;
  if ( item.system?.identifier === "true-strike" ) return true;
  const names = String(setting(SETTINGS.TRUESTRIKE_NAMES) ?? "")
    .split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
  return names.includes(item.name.trim().toLowerCase());
}

function casterLevel(actor) {
  return actor.system.details?.level ?? actor.system.details?.spellLevel ?? Math.floor(actor.system.details?.cr ?? 0);
}

function trueStrikeDice(actor) {
  const lvl = casterLevel(actor);
  return lvl >= 17 ? 3 : (lvl >= 11 ? 2 : (lvl >= 5 ? 1 : 0));
}

function spellAbility(spell) {
  const actor = spell.actor;
  const avail = spell.system.availableAbilities;
  return spell.system.ability
    || (avail?.size ? avail.first?.() ?? Array.from(avail)[0] : null)
    || actor.system.attributes?.spellcasting
    || "int";
}

const damageTypeLabel = t => game.i18n.localize(CONFIG.DND5E.damageTypes[t]?.label ?? t);
const trueStrikeEffects = item => item.effects.filter(e => e.getFlag(MODULE_ID, "trueStrike"));

async function removeTrueStrike(item) {
  const effects = item ? trueStrikeEffects(item) : [];
  if ( effects.length && item.isOwner ) await item.deleteEmbeddedDocuments("ActiveEffect", effects.map(e => e.id));
}

async function askTrueStrike(spell, weapons) {
  const last = game.user.getFlag(MODULE_ID, "trueStrikeWeapon");
  const ability = spellAbility(spell);
  const abilityLabel = CONFIG.DND5E.abilities[ability]?.label ?? ability;
  const dice = trueStrikeDice(spell.actor);
  const weaponOptions = weapons.map((w, i) => `<option value="${i}" ${w.id === last ? "selected" : ""}>${
    escape(w.name)}${w.system.equipped ? "" : ` (${loc("AFC.TrueStrike.NotEquipped")})`}</option>`).join("");

  // Schadensarten pro Waffe (Waffenart + gleißend), werden beim Waffenwechsel neu befüllt.
  const typesFor = w => {
    const base = Array.from(w.system.damage?.base?.types ?? []);
    return [...new Set([...base, "radiant"])];
  };
  const typeOptions = w => typesFor(w).map(t => `<option value="${t}">${escape(damageTypeLabel(t))}</option>`).join("");
  const initial = weapons[Math.max(0, weapons.findIndex(w => w.id === last))] ?? weapons[0];

  const targets = targetNames();
  return DialogV2.wait({
    window: { title: spell.name, icon: "fa-solid fa-crosshairs" },
    classes: ["afc-dialog"],
    position: { width: 400 },
    content: `<div class="afc-dialog-body">
        <p class="afc-dialog-item"><img src="${spell.img}" alt=""> <strong>${escape(spell.name)}</strong></p>
        ${targets.length ? `<p class="afc-dialog-targets"><i class="fa-solid fa-crosshairs"></i> ${targets.map(escape).join(", ")}</p>` : ""}
        <div class="form-group"><label>${loc("AFC.TrueStrike.Weapon")}</label>
          <select name="weapon">${weaponOptions}</select></div>
        <div class="form-group"><label>${loc("AFC.TrueStrike.DamageType")}</label>
          <select name="type">${typeOptions(initial)}</select></div>
        <p class="hint">${loc("AFC.TrueStrike.Info", { ability: game.i18n.localize(abilityLabel) })}${
          dice ? " " + loc("AFC.TrueStrike.Extra", { dice: `${dice}W6` }) : ""}</p>
      </div>`,
    render: (event, dialog) => {
      const form = dialog.element.querySelector("form") ?? dialog.element;
      const ws = form.querySelector("select[name=weapon]");
      const ts = form.querySelector("select[name=type]");
      ws?.addEventListener("change", () => { ts.innerHTML = typeOptions(weapons[Number(ws.value)]); });
    },
    buttons: [
      {
        action: "ok", label: loc("AFC.TrueStrike.Attack"), icon: "fa-solid fa-khanda", default: true,
        callback: (event, button) => ({
          weapon: weapons[Number(button.form.elements.weapon.value)],
          type: button.form.elements.type.value
        })
      },
      { action: "cancel", label: loc("AFC.Guidance.Cancel"), icon: "fa-solid fa-xmark" }
    ],
    rejectClose: false
  }).then(r => ((r && (typeof r === "object")) ? r : null));
}

async function handleTrueStrike(spell) {
  const actor = spell.actor;
  const weapons = actor.items
    .filter(i => (i.type === "weapon") && i.system.activities?.some(a => a.type === "attack"))
    .sort((a, b) => (Number(!!b.system.equipped) - Number(!!a.system.equipped)) || a.name.localeCompare(b.name));
  if ( !weapons.length ) return ui.notifications.warn(loc("AFC.TrueStrike.NoWeapon"));

  const choice = await askTrueStrike(spell, weapons);
  if ( !choice?.weapon ) return;
  const weapon = choice.weapon;
  await game.user.setFlag(MODULE_ID, "trueStrikeWeapon", weapon.id);

  const ability = spellAbility(spell);
  const dice = trueStrikeDice(actor);
  const baseTypes = Array.from(weapon.system.damage?.base?.types ?? []);
  const radiant = (choice.type === "radiant") && !baseTypes.includes("radiant");

  // Kurzzeitige Verzauberung: Angriff und Schaden mit dem Zauberattribut.
  await removeTrueStrike(weapon);
  await ActiveEffect.implementation.create({
    name: spell.name,
    img: spell.img,
    origin: spell.uuid,
    type: "enchantment",
    transfer: true,
    disabled: false,
    system: {
      changes: [
        { key: "activities[attack].attack.ability", value: ability, type: "override", phase: "initial" },
        { key: "name", value: `{} (${spell.name})`, type: "override", phase: "initial" }
      ]
    },
    flags: { [MODULE_ID]: { trueStrike: { type: choice.type, radiant, dice, spell: spell.uuid, created: Date.now() } } }
  }, { parent: weapon });

  const name = escape(actor.getActiveTokens?.()[0]?.name ?? actor.name);
  await chatNote(actor, "afc-truestrike", "fa-crosshairs", loc("AFC.TrueStrike.Cast", {
    name, spell: escape(spell.name), weapon: escape(weapon.name), type: escape(damageTypeLabel(choice.type))
  }) + (dice ? " " + loc("AFC.TrueStrike.Extra", { dice: `${dice}W6` }) : ""));

  // Sicherheitsnetz: nach 5 Minuten wieder entfernen.
  setTimeout(() => {
    const fresh = actor.items.get(weapon.id);
    if ( fresh ) removeTrueStrike(fresh).catch(() => {});
  }, 5 * 60 * 1000);

  const attack = weapon.system.activities.find(a => a.type === "attack");
  await attack.use();
}

/** Den eigentlichen Zauber abfangen: statt der Verzauberungs-Aktivität von dnd5e unser Ablauf. */
Hooks.on("dnd5e.preUseActivity", (activity) => {
  const item = activity?.item;
  if ( !isTrueStrike(item) || !item.actor?.isOwner ) return;
  handleTrueStrike(item).catch(err => console.error(`${MODULE_ID} | True Strike`, err));
  return false;
});

/** Schadenswurf: gewählte Schadensart und Zusatzschaden gleißend. */
Hooks.on("dnd5e.preRollDamageV2", (config) => {
  const item = config.subject?.item;
  if ( !item ) return;
  const effect = trueStrikeEffects(item)[0];
  const ts = effect?.getFlag(MODULE_ID, "trueStrike");
  if ( !ts || !config.rolls?.length ) return;
  const base = config.rolls[0];
  if ( ts.radiant ) {
    base.options ??= {};
    base.options.type = "radiant";
    base.options.types = ["radiant"];
  }
  if ( ts.dice > 0 ) {
    config.rolls.push({
      parts: [`${ts.dice}d6`],
      options: { type: "radiant", types: ["radiant"], properties: base.options?.properties ?? [] }
    });
  }
});

/** Nach dem Schadenswurf ist True Strike verbraucht. */
Hooks.on("dnd5e.rollDamageV2", (rolls, data) => {
  const item = data?.subject?.item;
  if ( item && trueStrikeEffects(item).length ) removeTrueStrike(item).catch(() => {});
});

/** Daneben: ebenfalls verbraucht. */
Hooks.on("dnd5e.rollAttackV2", (rolls, data) => {
  const item = data?.subject?.item;
  if ( !item || !trueStrikeEffects(item).length ) return;
  const roll = rolls?.[0];
  if ( roll?.isFailure ) removeTrueStrike(item).catch(() => {});
});

/** Zugende im Kampf: übrig gebliebene True-Strike-Verzauberungen entfernen (SL). */
Hooks.on("updateCombat", (combat, changed, options) => {
  if ( !game.user.isActiveGM || !(("turn" in changed) || ("round" in changed)) ) return;
  const prev = combat.combatants.get(combat.previous?.combatantId)?.actor;
  if ( !prev ) return;
  for ( const item of prev.items ) if ( trueStrikeEffects(item).length ) removeTrueStrike(item).catch(() => {});
});

/* -------------------------------------------- */
/*  6) Sentinel                                 */
/* -------------------------------------------- */

/**
 * Sentinel (2024):
 *  - Wächter: Gleich nachdem eine Kreatur in 1,5 m (5 ft) die Aktion Rückzug nimmt oder ein anderes Ziel als dich trifft,
 *    darfst du als Reaktion einen Gelegenheitsangriff gegen sie machen.
 *  - Halt: Triffst du mit einem Gelegenheitsangriff, sinkt die Bewegungsrate des Ziels für den Rest des Zugs auf 0.
 *
 * Mit DAS (dnd5e-combat, optional): DAS kennt Sentinel selbst und zeigt sein Reaktionsmenü. Wir melden DAS nur weitere
 * Namen (z. B. deutsche) als Alias, damit es das Talent erkennt, und halten uns sonst heraus.
 * Ohne DAS: Das Modul erkennt die Auslöser, fragt den Besitzer des Sentinel-Charakters und startet den Angriff.
 */

const DAS_ID = "dnd5e-combat";
const MOVE_MODES = ["walk", "fly", "swim", "climb", "burrow"];
let pendingOA = null;

function sentinelNames() {
  return String(setting(SETTINGS.SENTINEL_NAMES) ?? "")
    .split(",").map(s => s.trim()).filter(Boolean);
}

function hasSentinel(actor) {
  if ( !actor?.items ) return false;
  const names = sentinelNames().map(n => n.toLowerCase());
  return actor.items.some(i => (i.type === "feat")
    && ((i.system?.identifier === "sentinel") || names.includes(i.name.trim().toLowerCase())));
}

function dasApi() {
  const das = game.modules.get(DAS_ID);
  return (das?.active && !das.api?.reason) ? das.api : null;
}

function sentinelItems(actor) {
  const names = sentinelNames().map(n => n.toLowerCase());
  return actor?.items?.filter(i => (i.type === "feat")
    && ((i.system?.identifier === "sentinel") || names.includes(i.name.trim().toLowerCase()))) ?? [];
}

/** Liest DAS für dieses Item die Sentinel-Regel (Reaktion „anderer wird getroffen“)? */
function dasReadsSentinel(item) {
  try {
    const entry = dasApi()?.content?.of?.(item);
    return !!entry?.triggers?.some(t => t.on === "allyIsHit");
  } catch { return false; }
}

/**
 * DAS übernimmt Sentinel nur, wenn DAS aktiv ist, die Einstellung an ist UND DAS das Talent dieses Charakters
 * wirklich als Sentinel liest. Sonst fragt dieses Modul selbst – so bleibt nie beides stumm.
 */
function dasHandlesSentinel(actor) {
  if ( !setting(SETTINGS.SENTINEL_DAS) || !dasApi() ) return false;
  if ( !actor ) return true;
  const items = sentinelItems(actor);
  return items.length ? items.every(i => dasReadsSentinel(i)) : true;
}

/** Aliase für DAS: konfigurierte Namen + die Kennungen, unter denen DAS die Sentinel-Talente der Welt liest. */
function sentinelAliases() {
  const aliases = {};
  const add = id => { if ( id && (id !== "sentinel") ) aliases[id] = "sentinel"; };
  for ( const name of sentinelNames() ) add(String(name).slugify({ strict: true }));
  const api = dasApi();
  if ( api?.content?.identifierOf ) {
    const actors = [...game.actors, ...(canvas.scene?.tokens?.map(t => t.actor) ?? [])].filter(Boolean);
    for ( const actor of actors ) {
      for ( const item of sentinelItems(actor) ) {
        try { add(api.content.identifierOf(item)?.id); } catch {}
      }
    }
  }
  return aliases;
}

function registerSentinelAliases(register) {
  if ( !setting(SETTINGS.SENTINEL) || !setting(SETTINGS.SENTINEL_DAS) ) return;
  const aliases = sentinelAliases();
  if ( foundry.utils.isEmpty(aliases) ) return;
  try {
    const result = register(MODULE_ID, {}, { aliases });
    console.log(`${MODULE_ID} | Sentinel bei DAS angemeldet`, aliases, result);
  } catch(err) {
    console.warn(`${MODULE_ID} | Sentinel konnte nicht bei DAS angemeldet werden`, err);
  }
}

/** DAS weitere Namen für Sentinel beibringen (nur wenn DAS installiert ist). */
Hooks.once(`${DAS_ID}.registerContent`, register => registerSentinelAliases(register));

/** Nach dem Laden: auch die Kennungen der Talente in der Welt anmelden und melden, wer wie behandelt wird. */
function refreshSentinelDas() {
  const api = dasApi();
  if ( !api?.content?.register || !setting(SETTINGS.SENTINEL) ) return;
  registerSentinelAliases((source, table, options) => api.content.register(source, table, options));
  for ( const actor of game.actors ) {
    for ( const item of sentinelItems(actor) ) {
      const id = (() => { try { return api.content.identifierOf(item)?.id; } catch { return "?"; } })();
      console.log(`${MODULE_ID} | Sentinel: ${actor.name} / ${item.name} (Kennung ${id}) → ${
        dasReadsSentinel(item) ? "DAS-Reaktionsmenü" : "Frage dieses Moduls"}`);
    }
  }
}
let sentinelRefreshTimer = null;
const queueSentinelRefresh = () => {
  clearTimeout(sentinelRefreshTimer);
  sentinelRefreshTimer = setTimeout(refreshSentinelDas, 1000);
};
Hooks.once("ready", queueSentinelRefresh);
Hooks.on("createItem", item => { if ( sentinelItems(item.actor).includes(item) ) queueSentinelRefresh(); });

/** Wer entscheidet für diesen Akteur? Ein aktiver Spieler-Besitzer, sonst der aktive SL. */
function responsibleUser(actor) {
  const players = game.users.filter(u => u.active && !u.isGM && actor.testUserPermission(u, "OWNER"));
  return players.sort((a, b) => a.id.localeCompare(b.id))[0] ?? game.users.activeGM ?? null;
}

/** Abstand zwischen zwei Token in Fuß (Rand zu Rand, Diagonalen wie 5e: 5 ft). */
function tokenDistance(a, b) {
  const size = canvas.grid.size;
  const ad = a.document ?? a;
  const bd = b.document ?? b;
  const ax2 = ad.x + (ad.width * size);
  const ay2 = ad.y + (ad.height * size);
  const bx2 = bd.x + (bd.width * size);
  const by2 = bd.y + (bd.height * size);
  const gapX = Math.max(0, Math.max(ad.x, bd.x) - Math.min(ax2, bx2)) / size;
  const gapY = Math.max(0, Math.max(ad.y, bd.y) - Math.min(ay2, by2)) / size;
  return (Math.round(Math.max(gapX, gapY)) + 1) * (canvas.scene?.grid?.distance ?? 5);
}

function canReact(actor) {
  const blocked = ["incapacitated", "unconscious", "paralyzed", "stunned", "petrified", "dead"];
  if ( blocked.some(s => actor.statuses?.has(s)) ) return false;
  if ( (actor.system.attributes?.hp?.value ?? 1) <= 0 ) return false;
  const c = game.combat;
  if ( c?.started && (actor.getFlag(MODULE_ID, "reactionUsed") === `${c.id}:${c.round}`) ) return false;
  return true;
}

function meleeWeapons(actor) {
  return actor.items
    .filter(i => (i.type === "weapon")
      && i.system.activities?.some(a => (a.type === "attack") && (a.attack?.type?.value !== "ranged")))
    .sort((a, b) => (Number(!!b.system.equipped) - Number(!!a.system.equipped)) || a.name.localeCompare(b.name));
}

function emitSentinel(payload) {
  game.socket.emit(`module.${MODULE_ID}`, payload);
  onSentinelTrigger(payload).catch(err => console.error(`${MODULE_ID} | Sentinel`, err));
}

/** Auslöser bei jedem Client prüfen: Gibt es hier einen Sentinel-Charakter, für den ich entscheide? */
async function onSentinelTrigger({ kind, attacker, hit = [], sceneId }) {
  if ( !setting(SETTINGS.SENTINEL) ) return;
  if ( !canvas.ready || (canvas.scene?.id !== sceneId) ) return;
  const attackerDoc = fromUuidSync(attacker, { strict: false });
  const attackerToken = attackerDoc?.object;
  if ( !attackerToken ) return;

  for ( const token of canvas.tokens.placeables ) {
    const actor = token.actor;
    if ( !actor || (token === attackerToken) || !hasSentinel(actor) ) continue;
    if ( responsibleUser(actor) !== game.user ) continue;
    if ( dasHandlesSentinel(actor) ) continue; // DAS zeigt sein eigenes Reaktionsmenü
    if ( hit.includes(token.document.uuid) ) continue; // getroffen wurde er selbst
    if ( token.document.disposition === attackerDoc.disposition ) continue; // nur gegen Gegner
    if ( tokenDistance(token, attackerToken) > 5 ) continue;
    if ( !canReact(actor) ) continue;
    await askSentinel(token, attackerToken, kind);
  }
}

async function askSentinel(token, attackerToken, kind) {
  const actor = token.actor;
  const weapons = meleeWeapons(actor);
  if ( !weapons.length ) return;
  const question = loc(kind === "disengage" ? "AFC.Sentinel.QuestionDisengage" : "AFC.Sentinel.QuestionHit", {
    name: escape(token.name), attacker: escape(attackerToken.name)
  });
  const options = weapons.map((w, i) => `<option value="${i}">${escape(w.name)}${
    w.system.equipped ? "" : ` (${loc("AFC.TrueStrike.NotEquipped")})`}</option>`).join("");

  const choice = await DialogV2.wait({
    window: { title: loc("AFC.Sentinel.Title"), icon: "fa-solid fa-shield-halved" },
    classes: ["afc-dialog"],
    position: { width: 400 },
    content: `<div class="afc-dialog-body">
        <p class="afc-dialog-item"><img src="${actor.img}" alt=""> <strong>${escape(token.name)}</strong></p>
        <p>${question}</p>
        <div class="form-group"><label>${loc("AFC.TrueStrike.Weapon")}</label><select name="weapon">${options}</select></div>
        <p class="hint">${loc("AFC.Sentinel.Hint")}</p>
      </div>`,
    buttons: [
      { action: "yes", label: loc("AFC.Sentinel.Yes"), icon: "fa-solid fa-khanda", default: true,
        callback: (event, button) => Number(button.form.elements.weapon.value) },
      { action: "no", label: loc("AFC.Sentinel.No"), icon: "fa-solid fa-xmark" }
    ],
    rejectClose: false
  });
  if ( typeof choice !== "number" ) return;
  const weapon = weapons[choice];
  const attack = weapon?.system.activities.find(a => (a.type === "attack") && (a.attack?.type?.value !== "ranged"))
    ?? weapon?.system.activities.find(a => a.type === "attack");
  if ( !attack ) return;

  const c = game.combat;
  if ( c?.started ) await actor.setFlag(MODULE_ID, "reactionUsed", `${c.id}:${c.round}`);
  await chatNote(actor, "afc-sentinel", "fa-shield-halved", loc("AFC.Sentinel.Reacts", {
    name: escape(token.name), attacker: escape(attackerToken.name), weapon: escape(weapon.name)
  }));

  attackerToken.setTarget(true, { releaseOthers: true, groupSelection: false });
  pendingOA = { actorUuid: actor.uuid, targetUuid: attackerToken.document.uuid, at: Date.now() };
  await attack.use();
}

/** Trifft ein Angriff? (gleiche Regel wie dnd5e: natürliche 20 trifft, 1 verfehlt, sonst gegen RK) */
function attackHits(roll, targetActor) {
  if ( !roll || roll.isFumble ) return false;
  if ( roll.isCritical ) return true;
  const ac = targetActor?.system?.attributes?.ac?.value;
  return Number.isFinite(ac) ? (roll.total >= ac) : false;
}

/** Angriff gewürfelt: Halt, wenn es unser Gelegenheitsangriff war und er trifft. */
Hooks.on("dnd5e.rollAttackV2", (rolls, data) => {
  if ( !setting(SETTINGS.SENTINEL) ) return;
  const actor = data?.subject?.actor;
  if ( !actor || !pendingOA || (pendingOA.actorUuid !== actor.uuid) ) return;
  const fresh = (Date.now() - pendingOA.at) < 60000;
  const target = fromUuidSync(pendingOA.targetUuid, { strict: false });
  pendingOA = null;
  if ( fresh && target?.actor && attackHits(rolls?.[0], target.actor) && !dasHandlesSentinel(actor) ) {
    applyHalt(target.actor, actor).catch(() => {});
  }
});

/**
 * Wächter: „trifft ein anderes Ziel als dich“. Gelesen aus der Angriffsnachricht selbst (sie kommt bei jedem Client an
 * und trägt die Ziele mit ihrer RK) – so klappt es auch, wenn der Angriff z. B. über DAS ohne anvisierte Token läuft.
 */
Hooks.on("createChatMessage", message => {
  if ( !setting(SETTINGS.SENTINEL) || (message.type !== "attack") ) return;
  const roll = message.rolls?.[0];
  if ( !roll ) return;
  const scene = game.scenes.get(message.speaker?.scene) ?? canvas.scene;
  const activity = message.getAssociatedActivity?.();
  const attackerDoc = scene?.tokens.get(message.speaker?.token)
    ?? activity?.actor?.getActiveTokens?.()[0]?.document;
  if ( !attackerDoc ) return;

  const hit = [];
  for ( const t of message.system?.targets ?? [] ) {
    if ( !t?.token ) continue;
    const ac = Number.isFinite(t.ac) ? t.ac : fromUuidSync(t.token, { strict: false })?.actor?.system?.attributes?.ac?.value;
    const isHit = !roll.isFumble && (roll.isCritical || (Number.isFinite(ac) && (roll.total >= ac)));
    if ( isHit ) hit.push(t.token);
  }
  if ( !hit.length ) return;
  onSentinelTrigger({ kind: "hit", attacker: attackerDoc.uuid, hit, sceneId: attackerDoc.parent?.id })
    .catch(err => console.error(`${MODULE_ID} | Sentinel`, err));
});

/** Rückzug nur einmal melden, auch wenn mehrere Wege ihn gleichzeitig zeigen. */
const recentDisengage = new Map();
function triggerDisengage(tokenDoc) {
  if ( !tokenDoc?.uuid ) return;
  const last = recentDisengage.get(tokenDoc.uuid) ?? 0;
  if ( (Date.now() - last) < 5000 ) return;
  recentDisengage.set(tokenDoc.uuid, Date.now());
  onSentinelTrigger({ kind: "disengage", attacker: tokenDoc.uuid, sceneId: tokenDoc.parent?.id })
    .catch(err => console.error(`${MODULE_ID} | Sentinel`, err));
}

/**
 * Wächter: Kreatur nimmt die Aktion Rückzug. Drei Wege, jeder läuft bei allen Clients an:
 *  1. Ein Merkmal/eine Aktion mit dem Namen „Rückzug“/„Disengage“ wird benutzt (Bogen, Plutonium-Aktion).
 *  2. DAS vermerkt den Rückzug im Zug des Kämpfers (z. B. über die Basisaktionen des Ascandir Combat HUD).
 *  3. Der Zustand „disengaged“ wird gesetzt (Combat HUD ohne DAS).
 */
Hooks.on("createChatMessage", message => {
  if ( !setting(SETTINGS.SENTINEL) ) return;
  const item = message.getAssociatedItem?.();
  if ( !item || (message.type !== "usage") ) return;
  const names = String(setting(SETTINGS.DISENGAGE_NAMES) ?? "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
  if ( !names.includes(item.name.trim().toLowerCase()) ) return;
  const scene = game.scenes.get(message.speaker?.scene) ?? canvas.scene;
  triggerDisengage(scene?.tokens.get(message.speaker?.token) ?? item.actor?.getActiveTokens?.()[0]?.document);
});

Hooks.on("updateCombatant", (combatant, changed) => {
  if ( !setting(SETTINGS.SENTINEL) ) return;
  if ( foundry.utils.getProperty(changed, `flags.${DAS_ID}.turn.disengaged`) !== true ) return;
  triggerDisengage(combatant.token);
});

Hooks.on("createActiveEffect", effect => {
  if ( !setting(SETTINGS.SENTINEL) || !effect.statuses?.has("disengaged") ) return;
  const actor = effect.parent;
  if ( !(actor instanceof Actor) ) return;
  triggerDisengage(actor.token ?? actor.getActiveTokens?.()[0]?.document);
});

/** Halt: Bewegungsrate 0 für den Rest des Zugs. */
async function applyHalt(target, source) {
  const changes = MOVE_MODES.map(m => ({ key: `system.attributes.movement.${m}`, value: "0", type: "override", phase: "final" }));
  const effectData = {
    name: loc("AFC.Sentinel.HaltName"),
    img: "icons/svg/net.svg",
    origin: source.uuid,
    type: "base",
    transfer: false,
    disabled: false,
    description: loc("AFC.Sentinel.HaltDescription"),
    system: { changes },
    flags: { [MODULE_ID]: { sentinelHalt: true } }
  };
  await chatNote(target, "afc-sentinel", "fa-hand", loc("AFC.Sentinel.Halted", { name: escape(target.token?.name ?? target.name) }));
  if ( target.isOwner ) return ActiveEffect.implementation.create(effectData, { parent: target });
  if ( !game.users.activeGM ) return ui.notifications.warn(loc("AFC.Runes.NoGM"));
  game.socket.emit(`module.${MODULE_ID}`, { type: "createEffect", actorUuid: target.uuid, effectData });
}

/** Zugwechsel (SL): Halt endet, Reaktion des Charakters, der jetzt dran ist, ist wieder frei. */
Hooks.on("updateCombat", async (combat, changed) => {
  if ( !game.user.isActiveGM || !(("turn" in changed) || ("round" in changed)) ) return;
  for ( const c of combat.combatants ) {
    const halts = c.actor?.effects.filter(e => e.getFlag(MODULE_ID, "sentinelHalt")) ?? [];
    if ( halts.length ) await c.actor.deleteEmbeddedDocuments("ActiveEffect", halts.map(e => e.id));
  }
  const current = combat.combatant?.actor;
  if ( current?.getFlag(MODULE_ID, "reactionUsed") ) await current.unsetFlag(MODULE_ID, "reactionUsed");
});

/* -------------------------------------------- */
/*  7) Resistance                               */
/* -------------------------------------------- */

/**
 * Resistance (2024): Eine Schadensart wählen. Nimmt das Ziel Schaden dieser Art, verringert sich der Schaden um 1W4,
 * höchstens einmal pro Zug. Konzentration, 1 Minute.
 *  - Nach dem Wirken: Fenster mit Schadensart und Ziel, genau EIN Effekt am Ziel, an die Konzentration gebunden.
 *  - Die 11 wirkungslosen Effekt-Knöpfe der Chatkarte werden ausgeblendet.
 *  - Beim Anwenden von Schaden wird automatisch 1W4 gewürfelt und abgezogen (nach Resistenz/Anfälligkeit).
 */

const RESISTANCE_TYPES = ["acid", "bludgeoning", "cold", "fire", "lightning", "necrotic", "piercing", "poison", "radiant",
  "slashing", "thunder"];

function isResistanceSpell(item) {
  if ( !item || (item.type !== "spell") || !setting(SETTINGS.RESISTANCE) ) return false;
  if ( item.system?.identifier === "resistance" ) return true;
  const names = String(setting(SETTINGS.RESISTANCE_NAMES) ?? "")
    .split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
  return names.includes(item.name.trim().toLowerCase());
}

async function askResistance(item, candidates) {
  const last = game.user.getFlag(MODULE_ID, "resistanceType");
  const types = RESISTANCE_TYPES
    .map(t => ({ key: t, label: damageTypeLabel(t) }))
    .sort((a, b) => a.label.localeCompare(b.label, game.i18n.lang));
  const typeOptions = types.map(t => `<option value="${t.key}" ${t.key === last ? "selected" : ""}>${escape(t.label)}</option>`).join("");
  const targetOptions = candidates.map((c, i) => `<option value="${i}">${escape(c.name)}</option>`).join("");
  const result = await DialogV2.wait({
    window: { title: loc("AFC.Resistance.Title"), icon: "fa-solid fa-shield-heart" },
    classes: ["afc-dialog"],
    position: { width: 380 },
    content: `<div class="afc-dialog-body">
        <p class="afc-dialog-item"><img src="${item.img}" alt=""> <strong>${escape(item.name)}</strong></p>
        <p>${loc("AFC.Resistance.Question")}</p>
        <div class="form-group"><label>${loc("AFC.TrueStrike.DamageType")}</label><select name="type">${typeOptions}</select></div>
        <div class="form-group"><label>${loc("AFC.Guidance.Target")}</label><select name="target">${targetOptions}</select></div>
      </div>`,
    buttons: [
      { action: "ok", label: loc("AFC.Guidance.Apply"), icon: "fa-solid fa-check", default: true,
        callback: (event, button) => ({ type: button.form.elements.type.value, target: Number(button.form.elements.target.value) }) },
      { action: "cancel", label: loc("AFC.Guidance.Cancel"), icon: "fa-solid fa-xmark" }
    ],
    rejectClose: false
  });
  return (result && (typeof result === "object")) ? result : null;
}

async function handleResistance(activity, results) {
  const item = activity.item;
  const caster = item.actor;
  const candidates = Array.from(game.user.targets ?? []).filter(t => t.actor).map(t => ({ name: t.name, actor: t.actor }));
  if ( !candidates.some(c => c.actor === caster) ) {
    const selfToken = caster.getActiveTokens?.()[0];
    candidates.push({ name: `${selfToken?.name ?? caster.name} (${loc("AFC.Guidance.Self")})`, actor: caster });
  }
  const choice = await askResistance(item, candidates);
  if ( !choice ) return;
  await game.user.setFlag(MODULE_ID, "resistanceType", choice.type);

  const target = candidates[choice.target] ?? candidates[0];
  const concentrationId = results?.message?.system?.concentration;
  const concentration = concentrationId ? caster.effects.get(concentrationId) : null;
  const typeLabel = damageTypeLabel(choice.type);
  const effectData = {
    name: loc("AFC.Resistance.EffectName", { spell: item.name, type: typeLabel }),
    img: `systems/dnd5e/icons/svg/damage/${choice.type}.svg`,
    origin: item.uuid,
    type: "base",
    transfer: false,
    disabled: false,
    description: loc("AFC.Resistance.EffectDescription", { type: typeLabel }),
    duration: { value: 60, units: "seconds", expiry: "turnStart" },
    system: { changes: [], magical: true, origin: { activity: activity.uuid, effect: concentration?.uuid, message: results?.message?.uuid } },
    flags: {
      dnd5e: { dependentOn: concentration?.uuid },
      [MODULE_ID]: { resistance: { type: choice.type, caster: caster.uuid } }
    }
  };

  if ( target.actor.isOwner ) await ActiveEffect.implementation.create(effectData, { parent: target.actor });
  else if ( game.users.activeGM ) game.socket.emit(`module.${MODULE_ID}`, { type: "createEffect", actorUuid: target.actor.uuid, effectData });
  else return ui.notifications.warn(loc("AFC.Guidance.NoGM"));

  await chatNote(caster, "afc-guidance", "fa-shield-heart", loc("AFC.Resistance.Applied", {
    spell: escape(item.name), target: escape(target.name.replace(/ \(.*\)$/, "")), type: escape(typeLabel)
  }));
}

Hooks.on("dnd5e.postUseActivity", (activity, usageConfig, results) => {
  const item = activity?.item;
  if ( !isResistanceSpell(item) || !item.actor?.isOwner ) return;
  handleResistance(activity, results).catch(err => console.error(`${MODULE_ID} | Resistance`, err));
});

Hooks.on("dnd5e.renderChatMessage", (message, html) => {
  if ( !setting(SETTINGS.RESISTANCE) ) return;
  if ( !isResistanceSpell(message.getAssociatedItem?.()) ) return;
  const root = html instanceof HTMLElement ? html : html?.[0];
  root?.querySelectorAll("effect-application, .effects-tray").forEach(el => el.remove());
});

/**
 * Umhüllt Actor5e#applyDamage: Vor dem Anwenden wird geprüft, wie viel Schaden der gewählten Art (nach Resistenz usw.)
 * ankommt. Ist es mehr als 0 und wurde Resistance in diesem Zug noch nicht genutzt, wird 1W4 gewürfelt und abgezogen.
 */
function patchApplyDamageForResistance() {
  const proto = CONFIG.Actor.documentClass?.prototype;
  if ( !proto?.applyDamage ) return;
  const original = proto.applyDamage;
  proto.applyDamage = async function(damages, options = {}) {
    try {
      if ( setting(SETTINGS.RESISTANCE) && Array.isArray(damages) ) {
        const effect = this.effects.find(e => e.active && e.getFlag(MODULE_ID, "resistance"));
        const res = effect?.getFlag(MODULE_ID, "resistance");
        const turnKey = currentTurnKey();
        const usedThisTurn = turnKey && (effect?.getFlag(MODULE_ID, "resistanceTurn") === turnKey);
        if ( res && !usedThisTurn ) {
          const preview = this.calculateDamage(foundry.utils.deepClone(damages), { ...options });
          const typed = preview ? preview.filter?.(d => d.type === res.type) ?? [] : [];
          const typeTotal = typed.reduce((s, d) => s + Math.max(0, d.value ?? 0), 0);
          if ( typeTotal > 0 ) {
            const roll = await new Roll("1d4").evaluate();
            const reduction = Math.min(roll.total, typeTotal, preview.amount ?? typeTotal);
            options = { ...options, [`${MODULE_ID}Resistance`]: reduction };
            if ( turnKey ) await effect.setFlag(MODULE_ID, "resistanceTurn", turnKey);
            await roll.toMessage({
              speaker: ChatMessage.implementation.getSpeaker({ actor: this }),
              flavor: loc("AFC.Resistance.Flavor", {
                name: escape(this.token?.name ?? this.name), type: escape(damageTypeLabel(res.type)), value: reduction
              })
            });
          }
        }
      }
    } catch(err) { console.error(`${MODULE_ID} | Resistance`, err); }
    return original.call(this, damages, options);
  };
}

/** Die gewürfelte Verringerung in die TP-Änderung einrechnen (zuerst TP, dann temporäre TP zurückgeben). */
Hooks.on("dnd5e.preApplyDamage", (actor, amount, updates, options) => {
  const reduction = options?.[`${MODULE_ID}Resistance`];
  if ( !(reduction > 0) || !(amount > 0) ) return;
  const hp = actor.system.attributes.hp;
  let back = Math.min(reduction, amount);
  const hpKey = "system.attributes.hp.value";
  const tempKey = "system.attributes.hp.temp";
  const hpLost = Math.max(0, hp.value - updates[hpKey]);
  const hpBack = Math.min(back, hpLost);
  updates[hpKey] += hpBack;
  back -= hpBack;
  const tempLost = Math.max(0, hp.temp - updates[tempKey]);
  updates[tempKey] += Math.min(back, tempLost);
  // Der Tod/Bewusstlos-Logik dieses Moduls sagen, dass das Ziel doch nicht auf 0 fällt.
  if ( updates[hpKey] > 0 ) delete updates[`flags.${MODULE_ID}.downed`];
});

/* -------------------------------------------- */
/*  Chat-Anzeige                                */
/* -------------------------------------------- */

/**
 * dnd5e überschreibt bei seinen Nachrichten (Angriff, Schaden …) den Inhalt erst NACH dem
 * Foundry-Hook "renderChatMessageHTML". Deshalb hängen wir uns an "dnd5e.renderChatMessage",
 * das danach feuert. Der Foundry-Hook bleibt als Rückfall für andere Nachrichten.
 */
Hooks.on("dnd5e.renderChatMessage", (message, html) => addBadges(message, html));
Hooks.on("renderChatMessageHTML", (message, html) => addBadges(message, html));

function addBadges(message, html) {
  const flags = message.flags?.[MODULE_ID];
  if ( !flags ) return;
  const root = html instanceof HTMLElement ? html : html?.[0];
  if ( !root ) return;
  root.querySelector(".afc-badges")?.remove();

  const badges = [];
  const lethal = flags.attack?.lethal ?? flags.lethal;
  if ( lethal === false ) {
    badges.push(`<span class="afc-badge afc-nonlethal"><i class="fa-solid fa-hand-fist"></i> ${loc("AFC.Lethal.Nonlethal")}</span>`);
  }
  if ( flags.eldritch ) {
    const e = flags.eldritch;
    badges.push(`<span class="afc-badge afc-eldritch"><i class="fa-solid fa-bolt"></i> ${loc("AFC.Eldritch.Badge", { beam: e.beam, beams: e.beams })}</span>`);
  }
  if ( flags.savage ) {
    const s = flags.savage;
    const a = s.kept === 1 ? `<strong>${s.first}</strong>` : `<s>${s.first}</s>`;
    const b = s.kept === 2 ? `<strong>${s.second}</strong>` : `<s>${s.second}</s>`;
    badges.push(`<span class="afc-badge afc-savage" data-tooltip="${loc("AFC.Savage.Tooltip")}">`
      + `<i class="fa-solid fa-dice"></i> ${loc("AFC.Savage.Name")}: ${a} / ${b}</span>`);
  }
  if ( !badges.length ) return;

  const bar = document.createElement("div");
  bar.className = "afc-badges";
  bar.innerHTML = badges.join("");
  const content = root.querySelector(".message-content");
  (content ?? root).prepend(bar);
}
