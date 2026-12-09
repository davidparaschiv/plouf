import { t } from "./i18n.js";

export const roomDigits = value => String(value ?? "").replace(/\D/g, "");
export const roomCode = value => {
  const digits = roomDigits(value);
  return digits ? `PID-${digits}` : "";
};

export function roomNumberInput(room) {
  return `<div class="room-number-input"><span id="room-prefix">PID-</span><input id="room" name="room" type="text" inputmode="numeric" pattern="[0-9]*" enterkeyhint="done" required value="${roomDigits(room)}" placeholder="10020" aria-describedby="room-prefix" autocomplete="off" spellcheck="false"></div>`;
}

export function roomNameInput() {
  return `<div><label for="name">${t("yourName")}</label><input id="name" name="name" type="text" required maxlength="32" placeholder="${t("namePlaceholder")}" autocomplete="nickname"></div>`;
}

export function guestJoinPanel({ back, attributes, room, findAction, characters, error }) {
  return `<section class="panel guest-join-panel">${back}<h2>${t("entrance")}</h2><p class="muted">${t("entranceNote")}</p><form ${attributes} class="stack"><div><label for="room">${t("roomId")}</label><div class="room-lookup">${roomNumberInput(room)}<button type="button" class="secondary" ${findAction}>${t("checkRoom")}</button></div></div>${roomNameInput()}<div id="character-picker">${characters}</div>${error}<button class="primary wide" type="submit">${t("join")}</button></form></section>`;
}

export function hostJoinPanel({ back, attributes, room, error, alternate = "" }) {
  return `<section class="panel">${back}<h2>${t("welcomeHost")}</h2><form ${attributes} class="stack"><div><label for="room">${t("roomId")}</label>${roomNumberInput(room)}</div><div><label for="password">${t("password")}</label><input type="password" id="password" name="password" required minlength="4" autocomplete="current-password"></div>${error}<button type="submit" class="primary">${t("enter")}</button></form>${alternate}</section>`;
}
