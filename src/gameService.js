import { ref, set, get, onValue, runTransaction } from "firebase/database";
import { db, ensureAuth, configured } from "./firebase";
import cards from "./data/cards.json";

const localKey = "eva-local-games";
const now = () => Date.now();
// Avoid visually ambiguous characters: O, 0, I and 1.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const code = () => Array.from({ length: 6 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join("");
export const allCards = cards.quartets.flatMap(q => q.cards.map(c => ({ ...c, quartetId: q.id })));
const cardById = Object.fromEntries(allCards.map(c => [c.id, c]));
const toList = value => Array.isArray(value) ? value.filter(Boolean) : Object.values(value || {}).filter(Boolean);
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
    // Eerst lezen: voorkomt dat een initiële null bij runTransaction
    // ten onrechte wordt uitgelegd als een niet-bestaand spel.
    const existing = await get(ref(db, `games/${id}`));
    if (!existing.exists()) throw Error("Spel niet gevonden.");
    let reason = "De spelactie kon niet worden uitgevoerd.";
    const result = await runTransaction(ref(db, `games/${id}`), game => {
      if (!game) return; // Firebase kan vóór de eerste serverwaarde null aanbieden.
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
  const newPlayer = { name: name.trim(), joinedAt: now(), isHost: false, quartets: 0, hand: [] };
  if (configured) {
    const snap = await get(ref(db, `games/${id}`));
    if (!snap.exists()) throw Error("Spel niet gevonden. Controleer de spelcode.");
    if (snap.val().meta?.status !== "waiting") throw Error("Dit spel is al begonnen.");
    if (Object.keys(snap.val().players || {}).length >= 6 && !snap.val().players?.[uid]) throw Error("Het spel is vol (maximaal 6 spelers).");
    await set(ref(db, `games/${id}/players/${uid}`), newPlayer);
  } else {
    const games = readLocal();
    if (!games[id]) throw Error("Spel niet gevonden in deze browser.");
    if (games[id].meta.status !== "waiting") throw Error("Dit spel is al begonnen.");
    if (Object.keys(games[id].players || {}).length >= 6 && !games[id].players[uid]) throw Error("Het spel is vol (maximaal 6 spelers).");
    games[id].players[uid] = newPlayer;
    writeLocal(games);
  }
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
// De indeling volgt de ster (+) op de originele kaartillustraties.
// Koppel op kwartettitel, nooit op positie in cards.json.
const BASIC_TITLES = [
  "Sociaal veilige werkomgeving", "Integrale beveiliging", "Werken volgens afspraken",
  "Veiligheid bij RWS", "Houding & gedrag", "Arbeidsveiligheid & verantwoordelijkheid",
  "Persoonlijke veiligheid", "Vitaliteit"
];
const normalizeQuartet = name => String(name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
const basicNames = new Set(BASIC_TITLES.map(normalizeQuartet));
export const basicQuartetIds = cards.quartets.filter(q => basicNames.has(normalizeQuartet(q.name))).map(q => q.id);
export const quartetGroups = (() => {
  const base = cards.quartets.filter(q => basicQuartetIds.includes(q.id));
  const groups = [{id:"basis",name:"Basiskwartetten",quartets:base}];
  const extras = cards.quartets.filter(q => !basicQuartetIds.includes(q.id));
  const byGroup = new Map();
  extras.forEach((q, index) => {
    const label = q.set || q.expansionSet || q.expansion || q.category || `Uitbreidingsset ${Math.floor(index / 8) + 1}`;
    if (!byGroup.has(label)) byGroup.set(label, []);
    byGroup.get(label).push(q);
  });
  byGroup.forEach((quartets, name) => groups.push({id:`extra-${groups.length}`,name,quartets}));
  return groups;
})();

export async function configureQuartets(id, selectedIds) {
  const player = currentPlayer(id);
  const selected = [...new Set(selectedIds)];
  if (basicQuartetIds.length !== 8) throw Error("De 8 basiskwartetten zijn niet correct gekoppeld aan cards.json.");
  const baseIds = basicQuartetIds;
  if (!baseIds.every(id => selected.includes(id))) throw Error("De 8 basiskwartetten zijn verplicht.");
  if (selected.length < 8) throw Error("Selecteer minimaal 8 kwartetten.");
  if (selected.some(qid => !cards.quartets.some(q => q.id === qid))) throw Error("Onbekend kwartet geselecteerd.");
  return changeGame(id, game => {
    if (game.meta.hostId !== player.uid) throw Error("Alleen de host mag kwartetten kiezen.");
    if (game.meta.status !== "waiting") throw Error("De kwartetten kunnen alleen voor de start worden gewijzigd.");
    game.meta.selectedQuartetIds = selected;
    return game;
  });
}

export function validateCardIntegrity(game) {
  if (!game || game.meta?.status === "waiting") return {ok:true, count:0};
  const activeIds = game.meta.selectedQuartetIds || basicQuartetIds;
  const expected = allCards.filter(c => activeIds.includes(c.quartetId));
  const expectedIds = new Set(expected.map(c => c.id));
  const locations = new Map();
  const add = (id, location) => {
    if (!expectedIds.has(id)) throw Error(`Kaartintegriteit: onbekende of inactieve kaart ${id} (${location}).`);
    if (locations.has(id)) throw Error(`Kaartintegriteit: kaart ${id} dubbel (${locations.get(id)} en ${location}).`);
    locations.set(id,location);
  };
  toList(game.state?.drawPile).forEach(c => add(c.id,"stapel"));
  for (const [uid,player] of Object.entries(game.players || {})) {
    toList(player.hand).forEach(c => add(c.id,`hand ${uid}`));
    for (const qid of Object.keys(player.completed || {})) {
      const quartet = cards.quartets.find(q => q.id === qid);
      if (!quartet) throw Error(`Kaartintegriteit: onbekend voltooid kwartet ${qid}.`);
      quartet.cards.forEach(c => add(c.id,`voltooid ${uid}`));
    }
  }
  if (locations.size !== expectedIds.size) throw Error(`Kaartintegriteit: ${expectedIds.size-locations.size} kaarten ontbreken.`);
  return {ok:true,count:locations.size};
}

export async function startGame(id) {
  const player = currentPlayer(id);
  return changeGame(id, game => {
    if (game.meta.hostId !== player.uid) throw Error("Alleen de host kan starten.");
    if (game.meta.status !== "waiting") throw Error("Het spel is al gestart.");
    const ids = Object.keys(game.players || {}).sort((a, b) => game.players[a].joinedAt - game.players[b].joinedAt);
    if (ids.length < 2) throw Error("Er zijn minimaal twee spelers nodig.");
    if (ids.length > 6) throw Error("Er mogen maximaal 6 spelers meedoen.");
    if (basicQuartetIds.length !== 8) throw Error("De 8 basiskwartetten zijn niet correct gekoppeld aan cards.json.");
    const selected = game.meta.selectedQuartetIds || basicQuartetIds;
    const baseIds = basicQuartetIds;
    if (!baseIds.every(id => selected.includes(id))) throw Error("De 8 basiskwartetten zijn verplicht.");
    if (selected.length < 8) throw Error("Selecteer minimaal 8 kwartetten.");
    const deck = shuffle(allCards.filter(c => selected.includes(c.quartetId)));
    ids.forEach(uid => { game.players[uid].hand = []; });
    const cardsPerPlayer = ids.length === 6 ? 4 : ids.length === 5 ? 5 : 6;
    const dealTotal = ids.length * cardsPerPlayer;
    if (deck.length < dealTotal) throw Error(`Niet genoeg kaarten om elke speler ${cardsPerPlayer} kaarten te geven.`);
    deck.slice(0, dealTotal).forEach((card, index) => {
      game.players[ids[index % ids.length]].hand.push(card);
    });
    game.state = { turnPlayerId: ids[Math.floor(Math.random() * ids.length)], turnNumber: 1, log: [], drawPile: deck.slice(dealTotal) };
    game.meta.status = "playing";
    ids.forEach(uid => detectQuartets(game, uid));
    validateCardIntegrity(game);
    return game;
  });
}
function detectQuartets(game, uid) {
  const player = game.players[uid];
  const hand = toList(player.hand);
  const completed = player.completed || {};
  const pending = player.pendingQuartets || {};
  for (const quartet of cards.quartets) {
    if (completed[quartet.id] || pending[quartet.id]) continue;
    const required = quartet.cards.map(card => card.id);
    if (required.every(id => hand.some(card => card.id === id))) {
      pending[quartet.id] = { name: quartet.name, statement: quartet.statement };
    }
  }
  player.pendingQuartets = pending;
}

export async function chooseQuartetStatement(id, quartetId, statementId) {
  const player = currentPlayer(id);
  return changeGame(id, game => {
    if (game.meta?.status !== "playing") throw Error("Het spel is niet actief.");
    const participant = game.players?.[player.uid];
    if (!participant?.pendingQuartets?.[quartetId]) throw Error("Je hebt dit kwartet niet om te bespreken.");
    const quartet = cards.quartets.find(q => String(q.id) === String(quartetId));
    const statement = quartet?.cards?.find(c => String(c.id) === String(statementId));
    if (!statement) throw Error("Onbekende stelling.");
    game.state.activeStatement = {
      playerId: player.uid, playerName: participant.name,
      quartetId, quartetName: quartet.name, statementId,
      title: statement.title, text: statement.statement || "", selectedAt: now()
    };
    return game;
  });
}

export async function confirmQuartet(id, quartetId) {
  const player = currentPlayer(id);
  return changeGame(id, game => {
    if (game.meta.status !== "playing") throw Error("Het spel is niet actief.");
    const p = game.players?.[player.uid];
    if (!p?.pendingQuartets?.[quartetId]) throw Error("Geen kwartet om te bevestigen.");
    if (game.state?.activeStatement?.playerId !== player.uid || String(game.state.activeStatement.quartetId) !== String(quartetId)) throw Error("Kies eerst een stelling en wacht tot deze bij iedereen zichtbaar is.");
    const quartet = cards.quartets.find(q => q.id === quartetId);
    if (!quartet) throw Error("Onbekend kwartet.");
    const hand = toList(p.hand);
    if (!quartet.cards.every(c => hand.some(h => h.id === c.id))) throw Error("Dit kwartet is niet meer compleet.");
    p.hand = hand.filter(c => !quartet.cards.some(qc => qc.id === c.id));
    p.completed ||= {};
    if (p.completed[quartetId]) throw Error("Dit kwartet is al geteld.");
    p.completed[quartetId] = { name: quartet.name, confirmedAt: now() };
    if (game.state.activeStatement?.quartetId === quartetId && game.state.activeStatement?.playerId === player.uid) delete game.state.activeStatement;
    delete p.pendingQuartets[quartetId];
    p.quartets = Object.keys(p.completed).length;
    const log = toList(game.state.log);
    log.push(`${p.name} heeft kwartet ${quartet.name} besproken en gelegd.`);
    game.state.log = log.slice(-20);
    detectQuartets(game, player.uid);
    const total = Object.values(game.players).reduce((n, entry) => n + Object.keys(entry.completed || {}).length, 0);
    if (total === (game.meta.selectedQuartetIds || basicQuartetIds).length) game.meta.status = "finished";
    validateCardIntegrity(game);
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
    if (Object.keys(game.players[player.uid].pendingQuartets || {}).length) throw Error("Bespreek en bevestig eerst je kwartet.");
    const activeIds = game.meta.selectedQuartetIds || basicQuartetIds;
    if (!activeIds.includes(card.quartetId)) throw Error("Dit kwartet doet niet mee aan het spel.");
    const ownHand = toList(game.players[player.uid].hand);
    const targetHand = toList(game.players[targetId].hand);
    if (ownHand.some(c => c.id === requestedCardId)) throw Error("Deze kaart heb je al.");
    if (!ownHand.some(c => (c.quartetId || cardById[c.id]?.quartetId) === card.quartetId)) {
      throw Error("Je mag alleen vragen uit een kwartet waarvan je zelf een kaart hebt.");
    }
    const found = targetHand.findIndex(c => c.id === requestedCardId);
    const targetName = game.players[targetId].name;
    const log = toList(game.state.log);
    if (found >= 0) {
      const [transferred] = targetHand.splice(found, 1);
      ownHand.push(transferred);
      game.players[player.uid].lastAcquisition = {cardId: transferred.id, type:"asked", from:targetName};
      game.state.lastResult = {id:now(),type:"success",actorId:player.uid,targetName,cardId:transferred.id};
      game.players[player.uid].hand = ownHand;
      game.players[targetId].hand = targetHand;
      log.push(`${player.name} kreeg ${card.title} van ${targetName} en mag opnieuw vragen.`);
    } else {
      // Een mislukte vraag betekent altijd een kaart van de stapel trekken,
      // ongeacht het aantal spelers. Alleen de gekozen speler wordt gecontroleerd.
      const pile = toList(game.state.drawPile);
      if (pile.length > 0) {
        const drawn = pile.shift();
        ownHand.push(drawn);
        game.players[player.uid].lastAcquisition = {cardId:drawn.id,type:"drawn"};
      }
      game.players[player.uid].hand = ownHand;
      game.state.drawPile = pile;
      game.state.lastResult = {id:now(),type:"miss",actorId:player.uid,targetName,nextName:targetName};
      game.state.turnPlayerId = targetId;
      game.state.turnNumber = (game.state.turnNumber || 1) + 1;
      log.push(`${targetName} had ${card.title} niet. ${targetName} is nu aan de beurt.`);
    }
    game.state.log = log.slice(-20);
    detectQuartets(game, player.uid);
    validateCardIntegrity(game);
    return game;
  });
}
