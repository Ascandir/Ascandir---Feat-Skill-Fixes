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
 *
 * 2) Savage Attacker
 *    - Hat der Charakter das Talent und würfelt Schaden mit einer Waffe, fragt ein Dialog vor dem
 *      Wurf, ob Savage Attacker eingesetzt wird.
 *    - Bei „Ja“ wird der Schaden zweimal gewürfelt, der höhere Wurf zählt. Beide Ergebnisse stehen im Chat.
 *    - Optional nur einmal pro Zug (im Kampf).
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
  SAVAGE: "savageAttacker",
  SAVAGE_ONCE: "savageOncePerTurn",
  SAVAGE_NAMES: "savageFeatNames"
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

  // Savage Attacker
  reg(SETTINGS.SAVAGE, Boolean, true);
  reg(SETTINGS.SAVAGE_ONCE, Boolean, true);
  reg(SETTINGS.SAVAGE_NAMES, String, "Savage Attacker, Wilder Angreifer");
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

/** Beim Anwenden von Schaden: fällt das Ziel durch nicht-tödlichen Schaden auf 0, wird es markiert. */
Hooks.on("dnd5e.preApplyDamage", (actor, amount, updates, options) => {
  if ( !setting(SETTINGS.LETHAL) ) return;
  const msg = options?.origin ?? options?.originatingMessage;
  if ( msg?.getFlag?.(MODULE_ID, "lethal") !== false ) return;
  const hp = actor.system.attributes?.hp;
  const newValue = updates["system.attributes.hp.value"];
  if ( !hp || !(hp.value > 0) || !(newValue <= 0) ) return;
  updates[`flags.${MODULE_ID}.knockedOut`] = true;
});

/** Status-Effekt aus der dnd5e-Konfiguration anlegen (gleich wie dnd5e es tut). */
async function addStatus(actor, statusId) {
  if ( actor.statuses?.has(statusId) ) return;
  const known = Array.isArray(CONFIG.statusEffects)
    ? CONFIG.statusEffects.some(s => s.id === statusId)
    : !!CONFIG.statusEffects?.[statusId];
  if ( !known ) return;
  const effect = await ActiveEffect.implementation.fromStatusEffect(statusId);
  effect.updateSource({ flags: { dnd5e: { autoDowned: true }, [MODULE_ID]: { knockout: true } } });
  return ActiveEffect.implementation.create(effect, { parent: actor, keepId: true });
}

/** Umhüllt Actor5e#updateDowned: nicht-tödlich niedergestreckt = bewusstlos + stabil statt tot. */
function patchUpdateDowned() {
  const proto = CONFIG.Actor.documentClass?.prototype;
  if ( !proto?.updateDowned ) {
    console.warn(`${MODULE_ID} | Actor5e#updateDowned nicht gefunden – Bewusstlos-Logik deaktiviert.`);
    return;
  }
  const original = proto.updateDowned;
  proto.updateDowned = async function(options) {
    const knockedOut = this.getFlag(MODULE_ID, "knockedOut");
    if ( !knockedOut ) return original.call(this, options);

    const hp = this.system.attributes?.hp;
    if ( hp?.value ) {
      // Wieder Trefferpunkte: Markierung entfernen, dnd5e räumt die autoDowned-Effekte selbst ab.
      await this.unsetFlag(MODULE_ID, "knockedOut");
      return original.call(this, options);
    }

    // Ein evtl. schon automatisch gesetztes „tot“ wieder entfernen.
    const autoDead = this.effects.filter(e => e.getFlag("dnd5e", "autoDowned") && e.statuses.has("dead"));
    if ( autoDead.length ) await this.deleteEmbeddedDocuments("ActiveEffect", autoDead.map(e => e.id));
    if ( this.statuses.has("dead") ) return; // vom SL manuell als tot markiert – nicht überschreiben

    const wasUnconscious = this.statuses.has("unconscious");
    await addStatus(this, "unconscious");
    await addStatus(this, "stable");

    if ( !wasUnconscious && setting(SETTINGS.LETHAL_CHAT) ) {
      ChatMessage.implementation.create({
        speaker: ChatMessage.implementation.getSpeaker({ actor: this }),
        content: `<div class="afc-chat-note afc-nonlethal"><i class="fa-solid fa-hand-fist"></i> ${
          loc("AFC.Lethal.KnockedOut", { name: escape(this.token?.name ?? this.name) })}</div>`
      });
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
