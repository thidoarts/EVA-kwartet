import { ref, set, get, onValue, runTransaction } from "firebase/database";
import { db, ensureAuth, configured } from "./firebase";
import cards from "./data/cards.json";

const localKey = "eva-local-games";
const now = () => Date.now();
const code = () => Math.random().toString(36).slice(2, 8).toUpperCase();
const allCards = cards.quartets.flatMap(q => q.cards.map(c => ({ ...c, quartetId: q.id })));
const cardById = Object.fromEntries(allCards.map(c => [c.id, c]));
const toHand = value => Array.isArray(value) ? value.filter(Boolean) : Object.values(value || {}).filter(Boolean);
const readLocal = () => JSON.parse(localStorage.getItem(localKey) || "{}");
function writeLocal(value) {
  localStorage.setItem(localKey, JSON.stringify(value));
  window.dispatchEvent(new Event("eva-local-update"));
}
function shuffle(values) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
function currentPlayer(gameId) {
  const player = JSON.parse(localStorage.getItem("eva-player") || "null");
  if (!player || player.gameId !== gameId) throw Error("Je bent niet aangemeld bij dit spel.");
  return player;
}
async function changeGame(id, updater) {
  if (configured) {
    let reason = "De spelactie kon niet worden uitgevoerd.";
    const result = await runTransaction(ref(db, `games/${id}`), game => {
      if (!game) { reason = "Spel niet gevonden."; return; }
      try { return updater(game); }
      catch (error) { reason = error.message; return; }
    }, { applyLocally: false });
    if (!result.committed) throw Error(reason);
    return result.snapshot.val();
  }
  const games = readLocal();
  if (!games[id]) throw Error("Spel niet gevonden.");
  games[id] = updater(games[id]);
  writeLocal(games);
  return games[id];
}
export async function createGame(name) {
  if (name.trim().length < 2) throw Error("Vul een naam van minimaal 2 tekens in.");
  const user = await ensureAuth();
  const uid = user?.uid || crypto.randomUUID();
  const id = code();
  const game = {
    meta: { status: "waiting", hostId: uid, createdAt: now() },
    players: { [uid]: { name: name.trim(), joinedAt: now(), isHost: true, quartets: 0, hand: [] } },
    state: { turnPlayerId: null, turnNumber: 0, log: [] }
  };
  if (configured) await set(ref(db, `games/${id}`), game);
  else { const games = readLocal(); games[id] = game; writeLocal(games); }
  localStorage.setItem("eva-player", JSON.stringify({ uid, name: name.trim(), gameId: id }));
  return id;
}
export async function joinGame(value, name) {
  const id = value.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(id)) throw Error("Vul een geldige spelcode in.");
  if (name.trim().length < 2) throw Error("Vul een naam van minimaal 2 tekens in.");
  const user = await ensureAuth();
  const uid = user?.uid || crypto.randomUUID();
  await changeGame(id, game => {
    if (game.meta.status !== "waiting") throw Error("Dit spel is al begonnen.");
    game.players ||= {};
    game.players[uid] = { name: name.trim(), joinedAt: now(), isHost: false, quartets: 0, hand: [] };
    return game;
  });
  localStorage.setItem("eva-player", JSON.stringify({ uid, name: name.trim(), gameId: id }));
  return id;
}
export function subscribe(id, callback, onError) {
  if (configured) return onValue(ref(db, `games/${id}`), snap => callback(snap.val()), onError);
  const notify = () => callback(readLocal()[id] || null);
  notify();
  window.addEventListener("eva-local-update", notify);
  return () => window.removeEventListener("eva-local-update", notify);
}
export async function startGame(id) {
  const player = currentPlayer(id);
  return changeGame(id, game => {
    if (game.meta.hostId !== player.uid) throw Error("Alleen de host kan starten.");
    if (game.meta.status !== "waiting") throw Error("Het spel is al gestart.");
    const ids = Object.keys(game.players || {}).sort((a, b) => game.players[a].joinedAt - game.players[b].joinedAt);
    if (ids.length < 2) throw Error("Er zijn minimaal twee spelers nodig.");
    const deck = shuffle(allCards);
    ids.forEach(uid => { game.players[uid].hand = []; });
    // Met het huidige proefdek van 4 kaarten krijgt iedere speler 2 kaarten.
    // Zodra er minstens 8 thema's zijn, krijgt bij 2 spelers ieder 6 kaarten.
    const dealCount = ids.length === 2 && deck.length >= 12 ? 6 : null;
    const dealTotal = dealCount ? dealCount * 2 : deck.length;
    deck.slice(0, dealTotal).forEach((card, index) => {
      game.players[ids[index % ids.length]].hand.push(card);
    });
    game.state = { turnPlayerId: ids[0], turnNumber: 1, log: [], drawPile: deck.slice(dealTotal) };
    game.meta.status = "playing";
    return game;
  });
}
export async function askCard(id, targetId, requestedCardId) {
  const player = currentPlayer(id);
  const card = cardById[requestedCardId];
  if (!card) throw Error("Onbekende kaart.");
  return changeGame(id, game => {
    if (game.meta.status !== "playing") throw Error("Het spel is niet actief.");
    if (game.state.turnPlayerId !== player.uid) throw Error("Je bent niet aan de beurt.");
    if (!game.players?.[player.uid] || !game.players?.[targetId] || player.uid === targetId) throw Error("Kies een andere speler.");
    const ownHand = toHand(game.players[player.uid].hand);
    const targetHand = toHand(game.players[targetId].hand);
    if (ownHand.some(c => c.id === requestedCardId)) throw Error("Deze kaart heb je al.");
    if (!ownHand.some(c => (c.quartetId || cardById[c.id]?.quartetId) === card.quartetId)) {
      throw Error("Je mag alleen vragen uit een kwartet waarvan je zelf een kaart hebt.");
    }
    const found = targetHand.findIndex(c => c.id === requestedCardId);
    const targetName = game.players[targetId].name;
    const log = toHand(game.state.log);
    if (found >= 0) {
      const [transferred] = targetHand.splice(found, 1);
      ownHand.push(transferred);
      game.players[player.uid].hand = ownHand;
      game.players[targetId].hand = targetHand;
      log.push(`${player.name} kreeg ${card.title} van ${targetName} en mag opnieuw vragen.`);
    } else {
      if (Object.keys(game.players).length === 2) {
        const pile = toHand(game.state.drawPile);
        if (pile.length) ownHand.push(pile.shift());
        game.players[player.uid].hand = ownHand;
        game.state.drawPile = pile;
      }
      game.state.turnPlayerId = targetId;
      game.state.turnNumber = (game.state.turnNumber || 1) + 1;
      log.push(`${targetName} had ${card.title} niet. ${targetName} is nu aan de beurt.`);
    }
    game.state.log = log.slice(-20);
    return game;
  });
}
export { allCards };
