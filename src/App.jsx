import React, { useEffect, useState } from "react";
import {
  createGame,
  joinGame,
  startGame,
  subscribe
} from "./gameService";

const placeholder =
  `${import.meta.env.BASE_URL}assets/cards/placeholders/default-card.svg`;

function Card({ card }) {
  const [src, setSrc] = useState(
    `${import.meta.env.BASE_URL}${card.image.src}`
  );

  return (
    <article className="card">
      <img
        src={src}
        alt={card.image.alt}
        onError={() => setSrc(placeholder)}
      />

      <h3>{card.title}</h3>

      <p>{card.fact}</p>
    </article>
  );
}

export default function App() {
  const saved = JSON.parse(
    localStorage.getItem("eva-player") || "null"
  );

  const [name, setName] = useState(
    saved?.name || ""
  );

  const [joinCode, setJoinCode] =
    useState("");

  const [gameId, setGameId] =
    useState(saved?.gameId || "");

  const [game, setGame] =
    useState(null);

  const [error, setError] =
    useState("");

  useEffect(() => {
    if (!gameId) {
      return;
    }

    return subscribe(
      gameId,
      setGame
    );
  }, [gameId]);

  async function create() {
    try {
      setError("");

      const id =
        await createGame(name);

      setGameId(id);
    } catch (e) {
      setError(e.message);
    }
  }

  async function join() {
    try {
      setError("");

      const id =
        await joinGame(
          joinCode,
          name
        );

      setGameId(id);
    } catch (e) {
      setError(e.message);
    }
  }

  if (!gameId) {
    return (
      <main className="shell">
        <section className="hero">
          <h1>EVA-Kwartet</h1>

          <p>
            Maak een spel of neem deel
            met een spelcode.
          </p>

          <label>
            Jouw naam
            <input
              value={name}
              onChange={e =>
                setName(
                  e.target.value
                )
              }
            />
          </label>

          <button
            disabled={
              name.trim().length < 2
            }
            onClick={create}
          >
            Nieuw spel
          </button>

          <div className="or">
            of
          </div>

          <label>
            Spelcode
            <input
              value={joinCode}
              onChange={e =>
                setJoinCode(
                  e.target.value.toUpperCase()
                )
              }
            />
          </label>

          <button
            disabled={
              !name ||
              joinCode.length < 6
            }
            onClick={join}
          >
            Deelnemen
          </button>

          {error && (
            <p className="error">
              {error}
            </p>
          )}
        </section>
      </main>
    );
  }

  if (!game) {
    return (
      <main className="shell">
        <p>Spel laden...</p>
      </main>
    );
  }

  const player = JSON.parse(
    localStorage.getItem(
      "eva-player"
    )
  );

  const players =
    Object.entries(
      game.players || {}
    );

  const myHand =
    game.players?.[
      player.uid
    ]?.hand || [];

  if (
    game.meta.status ===
    "waiting"
  ) {
    return (
      <main className="shell">
        <section>
          <h1>
            Lobby {gameId}
          </h1>

          <p>
            Deel deze code of link in
            Teams.
          </p>

          <code>{location.href}</code>

          <h2>Spelers</h2>

          <ul>
            {players.map(
              ([id, p]) => (
                <li key={id}>
                  {p.name}
                  {p.isHost
                    ? " (host)"
                    : ""}
                </li>
              )
            )}
          </ul>

          {game.meta.hostId ===
            player.uid && (
            <button
              onClick={() =>
                startGame(
                  gameId
                )
              }
            >
              Start spel
            </button>
          )}

          <p className="note">
            Lokale demomodus werkt
            in één browser. Vul
            Firebase in voor meerdere
            apparaten.
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="board">
      <header>
        <div>
          <h1>EVA-Kwartet</h1>

          <span>
            Spel {gameId}
          </span>
        </div>

        <strong>
          Beurt{" "}
          {
            game.state
              .turnNumber
          }
        </strong>
      </header>

      <aside>
        <h2>Score</h2>

        {players.map(
          ([id, p]) => (
            <p
              key={id}
              className={
                game.state
                  .turnPlayerId ===
                id
                  ? "active"
                  : ""
              }
            >
              {p.name} ·{" "}
              {p.quartets || 0}
            </p>
          )
        )}
      </aside>

      <section className="play">
        <h2>Mijn kaarten</h2>

        <div className="cards">
          {myHand.map(card => (
            <Card
              key={card.id}
              card={card}
            />
          ))}
        </div>

        <section className="action">
          <h2>
            Vraag een kaart
          </h2>

          <label>
            Speler

            <select>
              {players
                .filter(
                  ([id]) =>
                    id !==
                    player.uid
                )
                .map(
                  ([id, p]) => (
                    <option
                      key={id}
                      value={id}
                    >
                      {p.name}
                    </option>
                  )
                )}
            </select>
          </label>

          <label>
            Kaart

            <select>
              {myHand.map(card => (
                <option
                  key={card.id}
                  value={card.id}
                >
                  {card.title}
                </option>
              ))}
            </select>
          </label>

          <button
            onClick={() =>
              alert(
                "Vraag kaart wordt in de volgende stap gekoppeld aan Firebase."
              )
            }
          >
            Vraag kaart
          </button>
        </section>
      </section>
    </main>
  );
}
