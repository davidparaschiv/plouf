import { guestJoinPanel, hostJoinPanel, roomCode, roomDigits, roomNameInput } from "./room-join-forms.js";
import { rpc } from "./api.js";
import { errorText, locale, t } from "./i18n.js";
import { themeCharacters } from "./characters.js";
import { mountChristmasTree } from "./christmas-tree-stage.js";
import { treeCabinFile, treeOrnamentFiles, treeTopperFile } from "./tree-decorations.js";

const gameErrors = {
  "This room is not accepting guests.": "notOpen",
  "The tree is closed.": "treeClosed",
  "Choose an ornament and a Christmas message.": "treePickMessage",
  "Choose a Christmas message.": "treePickMessage",
  "Use a title between 1 and 60 characters.": "treeTitleLength",
  "The tree room is full.": "treeFull",
  "You already added an ornament.": "treeAlreadyDecorated",
  "The remaining spots are reserved for guests.": "treeReserved",
  "This spot was just taken.": "treeTaken",
  "The star is already on the tree.": "treeStarAlreadyPlaced",
  "You cannot decorate this tree.": "treeCannotDecorate",
};

export function createChristmasRooms({ app, esc, avatar, music, asset, setAtmosphere, onExit }) {
  let view, room, selected, state, timer, stage, epoch = 0, pending = false;
  let lastDecor = "", nextPoll = 0, appliedPoll = 0, foundRoom = "";
  const back = () => `<button class="back" data-tree-action="back">${t("back")}</button>`;
  const error = () => '<p class="error tree-error" role="alert" hidden></p>';
  const call = async (name, args) => (await rpc(name, args)).data;
  const showError = failure => {
    const target = app.querySelector("dialog[open] .tree-error") ?? app.querySelector(".tree-error");
    if (target) {
      target.textContent = gameErrors[failure.message] ? t(gameErrors[failure.message]) : errorText(failure);
      target.hidden = false;
    }
  };

  function dispose() {
    epoch++;
    clearTimeout(timer);
    stage?.destroy();
    stage = null;
    view = null;
    state = null;
    lastDecor = "";
    foundRoom = "";
    pending = false;
    document.body.classList.remove("tree-lobby", "tree-interior");
  }

  function enter(linkRoom = "") {
    dispose();
    room = /^PID-\d+$/.test(linkRoom) ? linkRoom : "";
    selected = themeCharacters("christmas")[0]?.id;
    view = "roles";
    drawForm();
  }

  function drawForm() {
    if (view === "roles") {
      app.innerHTML = `<section class="panel">${back()}<h1>${t("treeTitle")}</h1><p>${t("treeIntro")}</p><div class="roles">${["guest", "host"].map(role => `<button class="role ${role}" data-tree-action="${role}"><span class="symbol"><img alt="" src="${asset("role-" + role + ".png")}"></span><strong>${t(role)}</strong></button>`).join("")}</div></section>`;
      return;
    }
    if (view === "guest") {
      app.innerHTML = guestJoinPanel({
        back: back(), attributes: 'data-tree-form="guest"', room,
        findAction: 'data-tree-action="find-room"', characters: characterPicker(), error: error(),
      });
    } else if (view === "open") {
      app.innerHTML = hostJoinPanel({
        back: back(), attributes: 'data-tree-form="open"', room, error: error(),
        alternate: `<button class="back" data-tree-action="create" style="margin:20px 0 0">${t("create")}</button>`,
      });
    } else {
      app.innerHTML = `<section class="panel quiz-host-panel">${back()}<h2>${t("treeTitle")}</h2>
        <form class="stack" data-tree-form="create">
          <div><label for="tree-title">${t("treeRoomTitle")}</label><input id="tree-title" name="title" type="text" required maxlength="60" placeholder="${t("treeTitle")}"></div>
          ${roomNameInput()}
          <div><label for="password">${t("password")}</label><input id="password" type="password" name="password" required minlength="4" placeholder="${t("passwordHint")}" autocomplete="new-password"></div>
          ${error()}<button class="primary wide" type="submit">${t("create")}</button>
        </form><button class="back" data-tree-action="open" style="margin:20px 0 0">${t("existing")}</button></section>`;
    }
  }

  function characterPicker() {
    if (!foundRoom) return `<p class="muted">${t("roomFirst")}</p>`;
    const characters = themeCharacters("christmas");
    return `<div><span class="field-label">${t("chooseCharacter")} · ${t("christmas")}</span><div class="characters">${characters.map(character => `<button class="character ${selected === character.id ? "selected" : ""}" type="button" data-tree-character="${character.id}" aria-pressed="${selected === character.id}">${avatar(character.id)}<span>${esc(character.name[locale()])}</span></button>`).join("")}</div></div>`;
  }

  async function findRoom(button) {
    const form = button.closest("form");
    const input = form.elements.room;
    const code = roomCode(input.value);
    const feedback = form.querySelector(".tree-error");
    feedback.hidden = true;
    if (!code) { input.reportValidity(); return; }
    button.disabled = true;
    try {
      const info = await call("room_info", { p_room: code });
      if (!form.isConnected || roomCode(input.value) !== code) return;
      if (info.type !== "tree") throw Error(`Room has other type: ${(info.type || "v1").toUpperCase()}`);
      room = foundRoom = code;
      form.querySelector("#character-picker").innerHTML = characterPicker();
      feedback.textContent = info.can_join ? "" : t("notOpen");
      feedback.hidden = !!info.can_join;
    } catch (failure) {
      if (form.isConnected && roomCode(input.value) === code) showError(failure);
    } finally {
      button.disabled = false;
    }
  }

  async function fetchTree() {
    const activeEpoch = epoch;
    const request = ++nextPoll;
    const updated = await call("tree_room_snapshot", { p_room: room });
    if (activeEpoch !== epoch || request < appliedPoll) return;
    appliedPoll = request;
    const phaseChanged = state?.phase !== updated.phase;
    state = updated;
    if (phaseChanged && (!stage || state.phase === "waiting")) {
      stage?.destroy();
      stage = null;
      lastDecor = "";
      drawRoom();
    } else refreshRoom();
  }

  async function poll() {
    const activeEpoch = epoch;
    try { await fetchTree(); } catch (failure) { if (activeEpoch === epoch) showError(failure); }
    if (activeEpoch === epoch) timer = setTimeout(poll, 5000);
  }

  function drawRoom() {
    const waiting = state.phase === "waiting";
    // Stylesheet-relative URLs would resolve from the compiled CSS in assets/.
    const backgroundUrl = file => `url("${new URL(asset(file), document.baseURI).href}")`;
    document.body.style.setProperty("--tree-lobby-wide", backgroundUrl("christmas.png"));
    document.body.style.setProperty("--tree-lobby-portrait", backgroundUrl("christmas-mobile.png"));
    document.body.style.setProperty("--tree-cabin", backgroundUrl(treeCabinFile));
    document.body.classList.toggle("tree-lobby", waiting);
    document.body.classList.toggle("tree-interior", !waiting);
    music.setTrack("christmas");
    setAtmosphere(waiting ? "christmas" : "");
    const heading = `<div class="tree-heading">
      ${waiting ? `<p class="eyebrow">${esc(room)}</p>` : ""}
      <h1>${esc(state.title ?? t("treeTitle"))}</h1>
      ${waiting ? '<p data-tree-status></p>' : ""}
    </div>`;
    if (waiting) {
      app.innerHTML = `<section class="tree-room">${back()}${heading}
        <div class="tree-lobby-roster" data-tree-roster></div>
        ${state.host ? `<div class="share"><input readonly type="text" aria-label="${t("roomId")}" value="${esc(location.href)}"><button class="secondary" data-tree-action="copy">${t("copy")}</button></div><button class="primary" data-tree-action="start">${t("treeStart")}</button>` : ""}
        ${error()}
      </section>`;
    } else {
      app.innerHTML = `<section class="tree-room">
        <div class="tree-frame">
          ${heading}
          <div class="tree-stage">
            <div class="tree-canvas" aria-hidden="true"></div>
            <button type="button" class="tree-star-spot" data-tree-action="view-star" aria-label="${t("treeViewStar")}" hidden><span class="tree-name-label" aria-hidden="true"></span></button>
            ${Array.from({ length: 35 }, (_, slot) => `<button type="button" class="tree-slot" data-tree-slot="${slot}" hidden><span class="tree-slot-mark" aria-hidden="true">+</span><span class="tree-name-label" aria-hidden="true" hidden></span></button>`).join("")}
          </div>
          <div class="tree-floor-controls">
            ${error()}
            <div class="tree-controls">
              <button class="tree-arrow" data-tree-action="left" aria-label="${t("treeLeft")}">←</button>
              <div class="tree-progress"><strong data-tree-count></strong><span data-tree-status></span></div>
              <button class="tree-arrow" data-tree-action="right" aria-label="${t("treeRight")}">→</button>
            </div>
            <div class="tree-room-footer">
              <span class="tree-room-code">${esc(room)}</span>
              ${state.host ? '<div class="room-actions"><button class="primary" data-tree-action="star"></button></div>' : ""}
            </div>
          </div>
          <dialog class="tree-dialog"></dialog>
        </div>
      </section>`;
    }
    if (!waiting) stage = mountChristmasTree(app.querySelector(".tree-stage"), asset);
    refreshRoom();
  }

  function refreshRoom() {
    const status = app.querySelector("[data-tree-status]");
    if (!status) return;
    if (state.phase === "waiting") {
      status.textContent = t("treeWaiting", { count: state.members.length });
      const roster = app.querySelector("[data-tree-roster]");
      const ids = state.members.join(",");
      if (roster.dataset.ids !== ids) {
        roster.dataset.ids = ids;
        roster.innerHTML = state.members.map(id => avatar(id)).join("");
      }
      return;
    }
    const finished = state.phase === "finished";
    const spotsLeft = 35 - state.ornaments.length;
    const guestSpotsNeeded = state.members.length - state.done_count;
    const canDecorate = !finished && !state.done && (!state.host || spotsLeft > guestSpotsNeeded);
    status.textContent = t(finished ? "treeFinished" : state.host && !canDecorate && !state.ready ? "treeWaitDone" : state.done ? "treeDoneWaiting" : "treeChooseSpot");
    const count = app.querySelector("[data-tree-count]");
    count.textContent = t("treeGuestProgress", { done: state.done_count, total: state.members.length });
    const action = app.querySelector(".room-actions button");
    if (action) {
      action.textContent = t("treeStar");
      action.hidden = finished || !!state.star;
    }
    const starButton = app.querySelector(".tree-star-spot");
    starButton.hidden = !state.star;
    starButton.querySelector(".tree-name-label").textContent = state.star?.name ?? "";
    const ornaments = new Map(state.ornaments.map(ornament => [ornament.slot, ornament]));
    for (const button of app.querySelectorAll("[data-tree-slot]")) {
      const slot = Number(button.dataset.treeSlot);
      const ornament = ornaments.get(slot);
      button.disabled = !ornament && !canDecorate;
      button.setAttribute("aria-label", ornament ? t("treeViewSpot", { name: ornament.name }) : t("treeAddSpot", { slot: slot + 1 }));
    }
    const signature = JSON.stringify([state.ornaments, !!state.star]);
    if (lastDecor !== signature) {
      lastDecor = signature;
      stage?.set(state.ornaments, !!state.star);
    }
  }

  function openSpot(slot, addStar = false) {
    const dialog = app.querySelector(".tree-dialog");
    const ornament = slot === "star" ? state.star : state.ornaments.find(item => item.slot === slot);
    if (ornament) {
      dialog.innerHTML = `<img class="tree-ornament-icon" src="${asset(slot === "star" ? treeTopperFile : treeOrnamentFiles[ornament.kind])}" alt=""><h2 class="tree-message">${esc(ornament.message)}</h2><button class="secondary" data-tree-action="close">${t("back")}</button>`;
    } else {
      const picker = `<fieldset data-tree-ornament-step>
        <legend>${t("treeOrnament")}</legend>
        <div class="tree-ornament-picker">
          ${treeOrnamentFiles.map((file, kind) => `<label title="${t("treeKind" + kind)}"><input type="radio" name="kind" value="${kind}" aria-label="${t("treeKind" + kind)}" ${kind === 0 ? "checked" : ""}><img src="${asset(file)}" alt=""></label>`).join("")}
        </div>
      </fieldset>`;
      dialog.innerHTML = `<form class="stack" data-tree-form="${addStar ? "star" : "ornament"}" data-slot="${slot}" data-step="${addStar ? "message" : "ornament"}">
        <h2 data-tree-step-title>${t(addStar ? "treeStar" : "treeChooseOrnament")}</h2>
        ${addStar ? "" : picker}
        <label data-tree-message-step ${addStar ? "" : "hidden"}>${t("treeMessage")}
          <select name="message" required ${addStar ? "" : "disabled"}>
            <option value="">${t("treePickMessage")}</option>
            ${state.messages.map(message => `<option value="${esc(message)}">${esc(message)}</option>`).join("")}
          </select>
        </label>
        ${error()}
        <button class="primary" type="submit">${t(addStar ? "treeStar" : "treeNext")}</button>
        <button type="button" class="back" data-tree-action="${addStar ? "close" : "ornament-back"}">${t("back")}</button>
      </form>`;
    }
    dialog.showModal();
  }

  function setOrnamentStep(form, step) {
    const choosingMessage = step === "message";
    form.dataset.step = step;
    form.querySelector("[data-tree-ornament-step]").hidden = choosingMessage;
    form.querySelector("[data-tree-message-step]").hidden = !choosingMessage;
    form.querySelector("[data-tree-step-title]").textContent = t(choosingMessage ? "treeChooseMessage" : "treeChooseOrnament");
    form.querySelector(".tree-error").hidden = true;
    form.querySelector(".primary").textContent = t(choosingMessage ? "treeAdd" : "treeNext");
    const message = form.elements.message;
    message.disabled = !choosingMessage;
    if (choosingMessage) message.focus();
    else form.querySelector('input[name="kind"]:checked')?.focus();
  }

  app.addEventListener("input", event => {
    const input = event.target;
    if (!["guest", "open"].includes(view) || input.name !== "room") return;
    const digits = roomDigits(input.value);
    if (input.value !== digits) {
      const caret = roomDigits(input.value.slice(0, input.selectionStart ?? input.value.length)).length;
      input.value = digits;
      input.setSelectionRange(caret, caret);
    }
    const form = input.form;
    form.querySelector(".tree-error").hidden = true;
    if (view === "guest" && foundRoom && roomCode(digits) !== foundRoom) {
      foundRoom = "";
      selected = themeCharacters("christmas")[0]?.id;
      form.querySelector("#character-picker").innerHTML = characterPicker();
    }
  });

  app.addEventListener("submit", async event => {
    const form = event.target;
    if (!form.matches("[data-tree-form]")) return;
    event.preventDefault();
    if (pending) return;
    const kind = form.dataset.treeForm;
    if (kind === "ornament" && form.dataset.step === "ornament") {
      setOrnamentStep(form, "message");
      return;
    }
    pending = true;
    const activeEpoch = epoch;
    const fields = new FormData(form);
    const button = form.querySelector(".primary");
    button.disabled = true;
    try {
      if (kind === "ornament" || kind === "star") {
        const details = { p_room: room, p_message: fields.get("message") };
        if (kind === "star") await call("control_tree_room", { ...details, p_action: "star" });
        else await call("decorate_tree_room", { ...details, p_slot: Number(form.dataset.slot), p_kind: Number(fields.get("kind")) });
        if (activeEpoch !== epoch) return;
        form.closest("dialog").close();
        await fetchTree();
      } else {
        const code = kind === "create" ? await call("create_tree_room", {
          p_password: fields.get("password"), p_name: fields.get("name"), p_title: fields.get("title").trim()
        }) : roomCode(fields.get("room"));
        if (kind === "guest") await call("join_tree_room", { p_room: code, p_character: selected, p_name: fields.get("name") });
        if (kind === "open") await call("unlock_tree_room", { p_room: code, p_password: fields.get("password") });
        if (activeEpoch !== epoch) return;
        room = code;
        view = "room";
        const url = new URL(location.pathname, location.origin);
        url.searchParams.set("room", room);
        url.searchParams.set("version", "tree");
        history.replaceState(null, "", url);
        await poll();
      }
    } catch (failure) {
      if (activeEpoch === epoch) showError(failure);
    } finally {
      if (activeEpoch === epoch) pending = false;
      button.disabled = false;
    }
  });

  app.addEventListener("click", async event => {
    if (!view) return;
    const chosen = event.target.closest("[data-tree-character]");
    if (chosen) {
      selected = Number(chosen.dataset.treeCharacter);
      for (const button of app.querySelectorAll("[data-tree-character]")) {
        const active = Number(button.dataset.treeCharacter) === selected;
        button.classList.toggle("selected", active);
        button.setAttribute("aria-pressed", String(active));
      }
      return;
    }
    const spot = event.target.closest("[data-tree-slot]");
    if (spot && !spot.disabled) { openSpot(Number(spot.dataset.treeSlot)); return; }
    const action = event.target.closest("[data-tree-action]")?.dataset.treeAction;
    if (action === "find-room") return findRoom(event.target.closest("button"));
    if (action === "back") {
      if (view === "roles" || view === "room") onExit();
      else { view = "roles"; drawForm(); }
    } else if (["guest", "create", "open", "host"].includes(action)) {
      view = action === "host" ? (room ? "open" : "create") : action;
      drawForm();
    } else if (action === "left" || action === "right") stage?.rotate(action === "left" ? -1 : 1);
    else if (action === "star" && state.host && state.phase === "decorating" && !state.star) openSpot("star", true);
    else if (action === "view-star" && state.star) openSpot("star");
    else if (action === "ornament-back" && !pending) {
      const form = event.target.closest("form");
      if (form.dataset.step === "message") setOrnamentStep(form, "ornament");
      else form.closest("dialog").close();
    } else if (action === "close") app.querySelector(".tree-dialog")?.close();
    else if (action === "copy") {
      try { await navigator.clipboard.writeText(location.href); } catch { app.querySelector(".share input")?.select(); }
    } else if (action === "start" && !pending) {
      pending = true;
      const activeEpoch = epoch;
      try {
        await call("control_tree_room", { p_room: room, p_action: action });
        if (activeEpoch === epoch) await fetchTree();
      } catch (failure) { if (activeEpoch === epoch) showError(failure); }
      finally { if (activeEpoch === epoch) pending = false; }
    }
  });

  return { enter, dispose, redraw() {
    if (view === "room" && state) { stage?.destroy(); stage = null; lastDecor = ""; drawRoom(); }
    else if (view) drawForm();
  } };
}
