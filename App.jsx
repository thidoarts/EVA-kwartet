import React, { useEffect, useState } from "react";

import { afbeeldingVoorKaart } from "./kaartAfbeeldingen";

import {
  createGame,
  joinGame,
  startGame,
  subscribe,
  askCard,
  confirmQuartet,
  allCards
} from "./gameService";

const base = import.meta.env.BASE_URL;

const placeholder =
  base + "assets/cards/placeholders/default-card.svg";

const list = value =>
  Array.isArray(value)
    ? value.filter(Boolean)
    : Object.values(value || {}).filter(Boolean);

const rules = [
  ["Kiezen", "Kies minimaal 8 thema's om mee te spelen."],
  ["Delen", "Schud en verdeel de kaarten. Bij twee spelers krijgt ieder 6 kaarten en komt de rest op de trekstapel."],
  ["Vragen", "Vraag een specifieke kaart aan een medespeler. Je moet zelf een kaart uit hetzelfde kwartet hebben."],
  ["Beurt houden", "Heeft de ander de kaart? Dan krijg je die en mag je opnieuw vragen. Lees het feitje voor."],
  ["Beurt doorgeven", "Heeft de ander de kaart niet? Dan is die speler aan de beurt. Met twee spelers trek je ook een kaart."],
  ["Kwartet leggen", "Vier kaarten van hetzelfde thema vormen een kwartet."],
  ["Bespreken", "Bespreek de stelling met elkaar. Bevestig daarna het kwartet om een punt te krijgen."],
  ["Einde", "De speler met de meeste kwartetten wint."]
];

function Card({ card }) {
  const origineleAfbeelding = afbeeldingVoorKaart(
    card.title,
    card.quartetName || card.quartet
  );

  const path = origineleAfbeelding
    ? base + origineleAfbeelding.replace(/^\//, "")
    : base + (card.image?.src || "");

  const [src, setSrc] = useState(path);

  useEffect(() => {
    setSrc(path);
  }, [path]);

  return (
    <article
      className="card"
      style={{
        padding: 0,
        overflow: "hidden",
        background: "white"
      }}
    >
      <img
        src={src}
        alt={card.title}
        style={{
          width: "100%",
          height: "auto",
          display: "block",
          objectFit: "contain"
        }}
        onError={() => {
          if (src !== placeholder) {
            setSrc(placeholder);
          }
        }}
      />
    </article>
  );
}

function Rules({ close }) {
  useEffect(() => {
    const key = e => {
      if (e.key === "Escape") close();
    };

    window.addEventListener("keydown", key);

    return () => window.removeEventListener("keydown", key);
  }, [close]);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "#000a",
        zIndex: 100,
        display: "grid",
        placeItems: "center",
        padding: 16
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Spelregels"
        style={{
          background: "white",
          color: "#222",
          borderRadius: 12,
          padding: 24,
          maxHeight: "85vh",
          overflow: "auto",
          width: "min(650px, 100%)"
        }}
      >
        <h2>Spelregels EVA-Kwartet</h2>

        <p>
          Verzamel zoveel mogelijk sets van vier bij elkaar
          horende veiligheidskaarten.
        </p>

        <ol>
          {rules.map(([title, text]) => (
            <li key={title}>
              <strong>{title}:</strong> {text}
            </li>
          ))}
        </ol>

        <button onClick={close}>Sluiten</button>
      </section>
    </div>
  );
}

export default function App() {
  const saved = (() => {
    try {
      return JSON.parse(
        localStorage.getItem("eva-player") || "null"
      );
    } catch {
      return null;
    }
  })();

  const [name, setName] = useState(saved?.name || "");
  const [joinCode, setJoinCode] = useState("");
  const [gameId, setGameId] = useState(saved?.gameId || "");
  const [game, setGame] = useState(null);
  const [error, setError] = useState("");
  const [rulesOpen, setRulesOpen] = useState(false);
  const [target, setTarget] = useState("");
  const [cardId, setCardId] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!gameId) return;

    return subscribe(
      gameId,
      setGame,
      e => setError(e.message)
    );
  }, [gameId]);

  async function perform(action) {
    try {
      setBusy(true);
      setError("");
      await action();
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  function leave() {
    localStorage.removeItem("eva-player");

    setGameId("");
    setGame(null);
    setError("");
    setRulesOpen(false);
  }

  const controls = (
    <>
      <button
        type="button"
        onClick={() => setRulesOpen(true)}
      >
        Spelregels
      </button>

      {gameId && (
        <button type="button" onClick={leave}>
          Verlaat spel
        </button>
      )}
    </>
  );

  const overlay = rulesOpen && (
    <Rules close={() => setRulesOpen(false)} />
  );

  const warning = error && (
    <p role="alert" className="error">
      {error}
    </p>
  );

  if (!gameId) {
    return (
      <main className="shell">
        <section className="hero">
          <h1>EVA-Kwartet</h1>

          <p>
            Maak een spel of neem met een spelcode deel.
          </p>

          <label>
            Jouw naam
            <input
              value={name}
              onChange={e => setName(e.target.value)}
            />
          </label>

          <button
            disabled={busy || name.trim().length < 2}
            onClick={() =>
              perform(async () =>
                setGameId(await createGame(name))
              )
            }
          >
            Nieuw spel
          </button>

          <div className="or">of</div>

          <label>
            Spelcode
            <input
              value={joinCode}
              onChange={e =>
                setJoinCode(e.target.value.toUpperCase())
              }
            />
          </label>

          <button
            disabled={
              busy ||
              name.trim().length < 2 ||
              joinCode.trim().length !== 6
            }
            onClick={() =>
              perform(async () =>
                setGameId(await joinGame(joinCode, name))
              )
            }
          >
            Deelnemen
          </button>

          {controls}
          {warning}
        </section>

        {overlay}
      </main>
    );
  }

  if (!game) {
    return (
      <main className="shell">
        <p>Spel laden...</p>
        {controls}
        {warning}
        {overlay}
      </main>
    );
  }

  const player = saved;

  const players = Object.entries(game.players || {});

  const me = game.players?.[player?.uid];

  const hand = list(me?.hand);

  const pending = Object.entries(
    me?.pendingQuartets || {}
  );

  const canAsk =
    game.meta?.status === "playing" &&
    game.state?.turnPlayerId === player?.uid &&
    pending.length === 0;

  const available = allCards.filter(
    c =>
      !hand.some(h => h.id === c.id) &&
      hand.some(
        h =>
          (
            h.quartetId ||
            allCards.find(x => x.id === h.id)?.quartetId
          ) === c.quartetId
      )
  );

  if (game.meta?.status === "waiting") {
    return (
      <main className="shell">
        <section>
          <h1>Lobby {gameId}</h1>

          <p>
            Deel deze spelcode met de andere spelers.
          </p>

          <code>{gameId}</code>

          <h2>Spelers</h2>

          <ul>
            {players.map(([id, p]) => (
              <li key={id}>
                {p.name}
                {p.isHost ? " (host)" : ""}
              </li>
            ))}
          </ul>

          {game.meta.hostId === player?.uid && (
            <button
              disabled={busy || players.length < 2}
              onClick={() =>
                perform(() => startGame(gameId))
              }
            >
              Start spel
            </button>
          )}

          {controls}
          {warning}
        </section>

        {overlay}
      </main>
    );
  }

  const winnerScore = Math.max(
    0,
    ...players.map(([, p]) => p.quartets || 0)
  );

  return (
    <main className="board">
      <header>
        <div>
          <h1>EVA-Kwartet</h1>
          <span>Spel {gameId}</span>
        </div>

        <div
          style={{
            display: "flex",
            gap: 12,
            flexWrap: "wrap",
            alignItems: "center"
          }}
        >
          <strong>
            Beurt {game.state?.turnNumber || 1}
          </strong>

          {controls}
        </div>
      </header>

      <aside>
        <h2>Score</h2>

        {players.map(([id, p]) => (
          <p
            key={id}
            className={
              game.state?.turnPlayerId === id
                ? "active"
                : ""
            }
          >
            {p.name}: {p.quartets || 0} kwartet(ten)
          </p>
        ))}
      </aside>

      <section className="play">
        {game.meta?.status === "finished" && (
          <section>
            <h2>Spel afgelopen</h2>

            <p>
              Winnaar(s):{" "}
              {players
                .filter(
                  ([, p]) =>
                    (p.quartets || 0) === winnerScore
                )
                .map(([, p]) => p.name)
                .join(", ")}
            </p>
          </section>
        )}

        {pending.length > 0 && (
          <section
            className="action"
            style={{
              border: "2px solid #0b7",
              padding: 16,
              marginBottom: 20
            }}
          >
            <h2>Kwartet!</h2>

            <p>
              Je hebt vier kaarten van hetzelfde thema.
              Bespreek eerst de stelling met de andere spelers.
            </p>

            {pending.map(([qid, q]) => (
              <div key={qid}>
                <h3>{q.name}</h3>

                <p>
                  <strong>Stelling:</strong>{" "}
                  {q.statement}
                </p>

                <button
                  disabled={busy}
                  onClick={() =>
                    perform(() =>
                      confirmQuartet(gameId, qid)
                    )
                  }
                >
                  Stelling besproken, kwartet bevestigen
                </button>
              </div>
            ))}
          </section>
        )}

        <h2>Mijn kaarten ({hand.length})</h2>

        <div className="cards">
          {hand.length ? (
            hand.map(c => (
              <Card key={c.id} card={c} />
            ))
          ) : (
            <p>Geen kaarten in je hand.</p>
          )}
        </div>

        <h2>Mijn verzamelde kwartetten</h2>

        <ul>
          {Object.values(me?.completed || {}).length ? (
            Object.values(me.completed).map((q, i) => (
              <li key={i}>{q.name}</li>
            ))
          ) : (
            <li>Nog geen kwartetten.</li>
          )}
        </ul>

        {game.meta?.status === "playing" && (
          <section className="action">
            <h2>Vraag een kaart</h2>

            <p>
              {pending.length
                ? "Bevestig eerst je kwartet."
                : canAsk
                ? "Jij bent aan de beurt."
                : "Wacht op je beurt."}
            </p>

            <label>
              Speler

              <select
                value={target}
                onChange={e =>
                  setTarget(e.target.value)
                }
              >
                <option value="">
                  Kies een speler
                </option>

                {players
                  .filter(
                    ([id]) => id !== player?.uid
                  )
                  .map(([id, p]) => (
                    <option key={id} value={id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>

            <label>
              Kaart

              <select
                value={cardId}
                onChange={e =>
                  setCardId(e.target.value)
                }
              >
                <option value="">
                  Kies een kaart
                </option>

                {available.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </label>

            <button
              disabled={
                busy ||
                !canAsk ||
                !target ||
                !cardId
              }
              onClick={() =>
                perform(() =>
                  askCard(gameId, target, cardId)
                )
              }
            >
              Vraag kaart
            </button>
          </section>
        )}

        {warning}

        <h2>Spelverloop</h2>

        <ul>
          {list(game.state?.log)
            .slice(-8)
            .reverse()
            .map((text, i) => (
              <li key={i}>{text}</li>
            ))}
        </ul>
      </section>

      {overlay}
    </main>
  );
}
