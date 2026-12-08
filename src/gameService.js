import {
  ref,
  set,
  get,
  onValue,
  update
} from "firebase/database";

import {
  db,
  ensureAuth,
  configured
} from "./firebase";

import cards from "./data/cards.json";

const localKey = "eva-local-games";

const code = () =>
  Math.random()
    .toString(36)
    .slice(2, 8)
    .toUpperCase();

const now = () => Date.now();

function readLocal() {
  return JSON.parse(
    localStorage.getItem(localKey) || "{}"
  );
}

function writeLocal(value) {
  localStorage.setItem(
    localKey,
    JSON.stringify(value)
  );

  window.dispatchEvent(
    new Event("eva-local-update")
  );
}

function shuffle(array) {
  const result = [...array];

  for (
    let i = result.length - 1;
    i > 0;
    i--
  ) {
    const j = Math.floor(
      Math.random() * (i + 1)
    );

    [result[i], result[j]] = [
      result[j],
      result[i]
    ];
  }

  return result;
}

export async function createGame(name) {
  const id = code();

  const user = await ensureAuth();

  const uid =
    user?.uid || crypto.randomUUID();

  const game = {
    meta: {
      status: "waiting",
      hostId: uid,
      createdAt: now()
    },

    players: {
      [uid]: {
        name,
        joinedAt: now(),
        isHost: true,
        quartets: 0,
        hand: []
      }
    },

    state: {
      turnPlayerId: null,
      turnNumber: 0,
      log: []
    }
  };

  if (configured) {
    await set(
      ref(db, `games/${id}`),
      game
    );
  } else {
    const allGames = readLocal();

    allGames[id] = game;

    writeLocal(allGames);
  }

  localStorage.setItem(
    "eva-player",
    JSON.stringify({
      uid,
      name,
      gameId: id
    })
  );

  return id;
}

export async function joinGame(
  id,
  name
) {
  id = id.toUpperCase();

  const user = await ensureAuth();

  const uid =
    user?.uid || crypto.randomUUID();

  if (configured) {
    const snap = await get(
      ref(db, `games/${id}`)
    );

    if (!snap.exists()) {
      throw new Error(
        "Spel niet gevonden"
      );
    }

    await set(
      ref(
        db,
        `games/${id}/players/${uid}`
      ),
      {
        name,
        joinedAt: now(),
        isHost: false,
        quartets: 0,
        hand: []
      }
    );
  } else {
    const games = readLocal();

    if (!games[id]) {
      throw new Error(
        "Spel niet gevonden"
      );
    }

    games[id].players[uid] = {
      name,
      joinedAt: now(),
      isHost: false,
      quartets: 0,
      hand: []
    };

    writeLocal(games);
  }

  localStorage.setItem(
    "eva-player",
    JSON.stringify({
      uid,
      name,
      gameId: id
    })
  );

  return id;
}

export function subscribe(
  gameId,
  callback
) {
  if (configured) {
    return onValue(
      ref(db, `games/${gameId}`),
      snapshot => {
        callback(snapshot.val());
      }
    );
  }

  const updateLocal = () => {
    callback(
      readLocal()[gameId]
    );
  };

  updateLocal();

  window.addEventListener(
    "eva-local-update",
    updateLocal
  );

  return () =>
    window.removeEventListener(
      "eva-local-update",
      updateLocal
    );
}

export async function startGame(
  gameId
) {
  const currentPlayer =
    JSON.parse(
      localStorage.getItem(
        "eva-player"
      )
    );

  const deck = shuffle(
    cards.quartets.flatMap(
      quartet => quartet.cards
    )
  );

  if (configured) {
    const snap = await get(
      ref(db, `games/${gameId}`)
    );

    if (!snap.exists()) {
      throw new Error(
        "Spel niet gevonden"
      );
    }

    const game = snap.val();

    const playerIds =
      Object.keys(
        game.players || {}
      );

    if (
      playerIds.length === 0
    ) {
      throw new Error(
        "Geen spelers gevonden"
      );
    }

    playerIds.forEach(id => {
      game.players[id].hand = [];
    });

    deck.forEach(
      (card, index) => {
        const playerId =
          playerIds[
            index %
              playerIds.length
          ];

        game.players[
          playerId
        ].hand.push(card);
      }
    );

    await update(
      ref(db, `games/${gameId}`),
      {
        players: game.players,
        "meta/status":
          "playing",
        "state/turnPlayerId":
          currentPlayer.uid,
        "state/turnNumber": 1
      }
    );

    return;
  }

  const games = readLocal();

  const game = games[gameId];

  if (!game) {
    throw new Error(
      "Spel niet gevonden"
    );
  }

  const playerIds =
    Object.keys(
      game.players || {}
    );

  playerIds.forEach(id => {
    game.players[id].hand = [];
  });

  deck.forEach(
    (card, index) => {
      const playerId =
        playerIds[
          index %
            playerIds.length
        ];

      game.players[
        playerId
      ].hand.push(card);
    }
  );

  game.meta.status =
    "playing";

  game.state.turnPlayerId =
    currentPlayer.uid;

  game.state.turnNumber = 1;

  writeLocal(games);
}
