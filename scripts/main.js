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
 *    - Hat der Charakter das Talent und würfelt Schaden mit einer Waffe, fragt ein Dialog vor dem
 *      Wurf, ob Savage Attacker eingesetzt wird.
 *    - Bei „Ja“ wird der Schaden zweimal gewürfelt, der höhere Wurf zählt. Beide Ergebnisse stehen im Chat.
 *    - Optional nur einmal pro Zug (im Kampf).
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
  GUIDANCE_NAMES: "guidanceNames"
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
});

Hooks.once("ready", () => {
  game.socket.on(`module.${MODULE_ID}`, onSocket);
});

Hooks.once("setup", () => {
  patchAttack();
  patchDamageEvaluate();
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

/** Umhüllt AttackActivity#rollAttack, damit vor dem Angriffswurf gefragt wird. */
function patchAttack() {
  const cls = dnd5e?.documents?.activity?.AttackActivity;
  if ( !cls?.prototype?.rollAttack ) {
    console.warn(`${MODULE_ID} | AttackActivity#rollAttack nicht gefunden – Tödlich/Nicht-tödlich deaktiviert.`);
    return;
  }
  const original = cls.prototype.rollAttack;
  cls.prototype.rollAttack = async function(config = {}, dialog = {}, message = {}) {
    if ( shouldAskLethal(this) ) {
      const lethal = await askLethal(this);
      if ( lethal === null ) return null; // Dialog geschlossen = Angriff abbrechen
      message = foundry.utils.mergeObject(message ?? {}, {
        data: { flags: { [MODULE_ID]: { attack: { lethal, activity: this.uuid } } } }
      }, { inplace: false });
    }
    return original.call(this, config, dialog, message);
  };
}

/**
 * Nach der Angriffs-Konfiguration: Wurde im dnd5e-Dialog ein Fernkampf-Modus gewählt
 * (z. B. Dolch werfen) und gilt „nur Nahkampf“, wird der Angriff wieder tödlich.
 */
Hooks.on("dnd5e.postAttackRollConfiguration", (rolls, config, dialog, message) => {
  const flag = foundry.utils.getProperty(message, `data.flags.${MODULE_ID}.attack`);
  if ( !flag || flag.lethal || !setting(SETTINGS.LETHAL_MELEE) ) return;
  const activity = config.subject;
  const mode = rolls?.[0]?.options?.attackMode;
  const actionType = activity?.getActionType?.(mode);
  if ( actionType && !String(actionType).startsWith("m") ) {
    flag.lethal = true;
    ui.notifications.info(loc("AFC.Lethal.RangedSwitched"));
  }
});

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

function savageEligible(rolls, config) {
  if ( !setting(SETTINGS.SAVAGE) || !rolls?.length || (config?.evaluate === false) ) return false;
  const activity = config?.subject;
  const actor = activity?.actor;
  if ( !actor || (activity.item?.type !== "weapon") ) return false;
  if ( !actor.isOwner || !hasSavageAttacker(actor) ) return false;
  if ( setting(SETTINGS.SAVAGE_ONCE) ) {
    const key = currentTurnKey();
    if ( key && (actor.getFlag(MODULE_ID, "savageTurn") === key) ) return false;
  }
  return true;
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
    let useSavage = false;
    if ( savageEligible(rolls, config) ) useSavage = await askSavage(config.subject);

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
  if ( !game.user.isActiveGM ) return;
  if ( data?.type === "applyEffect" ) {
    const actor = await fromUuid(data.actorUuid);
    if ( actor ) await applyGuidanceEffect(actor, data.effectData);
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
