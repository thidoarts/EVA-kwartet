import React, { useEffect, useState } from "react";

import cards from "./data/cards.json";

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

// Kwartetnamen en volgorde uit cards.json
const quartets = cards.quartets || [];

const quartetNames = Object.fromEntries(
  quartets.map(q => [q.id, q.name])
);

const quartetOrder = Object.fromEntries(
  quartets.map((q, index) => [q.id, index])
);

// Zoek de volledige kaartgegevens
function getCardData(card) {
  return allCards.find(c => c.id === card.id) || card;
}

// Bepaal bij welk kwartet een kaart hoort
function getQuartetId(card) {
  return card.quartetId || getCardData(card).quartetId;
}

// Bepaal de naam van het kwartet
function getQuartetName(card) {
  const id = getQuartetId(card);

  return (
    quartetNames[id] ||
    card.quartetName ||
    card.quartet ||
    "Onbekend kwartet"
  );
}

// Groepeer de handkaarten per kwartet
function groupCards(hand) {
  const groups = {};

  hand.forEach(card => {
    const id = getQuartetId(card);

    if (!groups[id]) {
      groups[id] = {
        id,
        name: getQuartetName(card),
        cards: []
      };
    }

    groups[id].cards.push(card);
  });

  return Object.values(groups).sort((a, b) => {
    const orderA = quartetOrder[a.id] ?? 999;
    const orderB = quartetOrder[b.id] ?? 999;

    return orderA - orderB;
  });
}

const rules = [
  [
    "Kiezen",
    "Kies minimaal 8 thema's om mee te spelen."
  ],
  [
    "Delen",
    "Schud en verdeel de kaarten. Bij twee spelers krijgt ieder 6 kaarten en komt de rest op de trekstapel."
  ],
  [
    "Vragen",
    "Vraag een specifieke kaart aan een medespeler. Je moet zelf een kaart uit hetzelfde kwartet hebben."
  ],
  [
    "Beurt houden",
    "Heeft de ander de kaart? Dan krijg je die en mag je opnieuw vragen. Lees het feitje voor."
  ],
  [
    "Beurt doorgeven",
    "Heeft de ander de kaart niet? Dan is die speler aan de beurt. Met twee spelers trek je ook een kaart."
  ],
  [
    "Kwartet leggen",
    "Vier kaarten van hetzelfde thema vormen een kwartet."
  ],
  [
    "Bespreken",
    "Bespreek de stelling met elkaar. Bevestig daarna het kwartet om een punt te krijgen."
  ],
  [
    "Einde",
    "De speler met de meeste kwartetten wint."
  ]
];

// Originele EVA-kaart
function Card({ card }) {
  const fullCard = getCardData(card);

  const title = fullCard.title || card.title;

  const quartetName = getQuartetName(fullCard);

  const origineleAfbeelding = afbeeldingVoorKaart(
    title,
    quartetName
  );

  const path = origineleAfbeelding
    ? base + origineleAfbeelding.replace(/^\//, "")
    : base + (fullCard.image?.src || "");

  const [src, setSrc] = useState(path);

  useEffect(() => {
    setSrc(path);
  }, [path]);

  return (
    <article
      className="eva-original-card"
      title={`${quartetName} - ${title}`}
    >
      <img
        src={src}
        alt={`${quartetName} - ${title}`}
        draggable="false"
        onError={() => {
          if (src !== placeholder) {
            setSrc(placeholder);
          }
        }}
      />
    </article>
  );
}

// Kaarten per kwartet weergeven
function GroupedHand({ hand }) {
  const groups = groupCards(hand);

  if (!hand.length) {
    return <p>Geen kaarten in je hand.</p>;
  }

  return (
    <div className="eva-quartet-groups">
      {groups.map(group => (
        <section
          className="eva-quartet-group"
          key={group.id}
        >
          <div className="eva-quartet-heading">
            <h3>{group.name}</h3>

            <span>
              {group.cards.length} van 4
            </span>
          </div>

          <div className="eva-card-stack">
            {group.cards.map(card => (
              <Card
                key={card.id}
                card={card}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

// Styling voor de nieuwe kaartweergave
function CardStyles() {
  return (
    <style>{`
      .eva-quartet-groups {
        display: grid;
        grid-template-columns:
          repeat(auto-fit, minmax(min(100%, 280px), 1fr));
        gap: 24px;
        margin-bottom: 30px;
        align-items: start;
      }

      .eva-quartet-group {
        background: #f4f7fa;
        border: 1px solid #dce5ec;
        border-radius: 14px;
        padding: 14px;
        min-width: 0;
      }

      .eva-quartet-heading {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
        margin-bottom: 16px;
      }

      .eva-quartet-heading h3 {
        margin: 0;
        font-size: 16px;
        color: #164b73;
      }

      .eva-quartet-heading span {
        background: #dcecf6;
        color: #164b73;
        border-radius: 20px;
        padding: 5px 10px;
        font-size: 12px;
        font-weight: bold;
        white-space: nowrap;
      }

      .eva-card-stack {
        display: flex;
        align-items: flex-start;
        padding: 8px 0 16px;
        min-width: 0;
        overflow-x: auto;
        overflow-y: hidden;
      }

      .eva-original-card {
        position: relative;
        flex: 0 0 56%;
        min-width: 0;
        margin: 0;
        padding: 0;
        background: white;
        border-radius: 9px;
        box-shadow: 0 3px 10px rgba(0,0,0,0.18);
        transition:
          transform 0.2s ease,
          box-shadow 0.2s ease;
        cursor: pointer;
      }

      .eva-original-card + .eva-original-card {
        margin-left: -32%;
      }

      .eva-original-card:nth-child(1) {
        z-index: 1;
      }

      .eva-original-card:nth-child(2) {
        z-index: 2;
      }

      .eva-original-card:nth-child(3) {
        z-index: 3;
      }

      .eva-original-card:nth-child(4) {
        z-index: 4;
      }

      .eva-original-card:hover {
        z-index: 20;
        transform: translateY(-8px) scale(1.04);
        box-shadow: 0 8px 24px rgba(0,0,0,0.3);
      }

      .eva-original-card img {
        display: block;
        width: 100%;
        height: auto;
        border-radius: 9px;
        object-fit: contain;
      }

      @media (max-width: 600px) {
        .eva-quartet-groups {
          grid-template-columns: 1fr;
          gap: 16px;
        }

        .eva-original-card {
          flex-basis: 56%;
        }

        .eva-original-card + .eva-original-card {
          margin-left: -32%;
        }
      }
    `}</style>
  );
}

// Spelregels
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

        <button onClick={close}>
          Sluiten
        </button>
      </section>
    </div>
  );
}

// Hoofdapplicatie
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

  const [gameId, setGameId] = useState(
    saved?.gameId || ""
  );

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
        <button
          type="button"
          onClick={leave}
        >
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

  // Startscherm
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
              onChange={e =>
                setName(e.target.value)
              }
            />
          </label>

          <button
            disabled={
              busy || name.trim().length < 2
            }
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
                setJoinCode(
                  e.target.value.toUpperCase()
                )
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
                setGameId(
                  await joinGame(joinCode, name)
                )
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

  // Spel laden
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

  const players = Object.entries(
    game.players || {}
  );

  const me = game.players?.[player?.uid];

  const hand = list(me?.hand);

  const pending = Object.entries(
    me?.pendingQuartets || {}
  );

  const canAsk =
    game.meta?.status === "playing" &&
    game.state?.turnPlayerId === player?.uid &&
    pending.length === 0;

  // Alleen kaarten die volgens de spelregels
  // gevraagd mogen worden
  const available = allCards.filter(
    c =>
      !hand.some(h => h.id === c.id) &&
      hand.some(
        h =>
          (
            h.quartetId ||
            allCards.find(
              x => x.id === h.id
            )?.quartetId
          ) === c.quartetId
      )
  );

  // Sorteer de keuzelijst op kwartet en kaartnaam
  const sortedAvailable = [...available].sort(
    (a, b) => {
      const orderA =
        quartetOrder[a.quartetId] ?? 999;

      const orderB =
        quartetOrder[b.quartetId] ?? 999;

      if (orderA !== orderB) {
        return orderA - orderB;
      }

      return a.title.localeCompare(
        b.title,
        "nl"
      );
    }
  );

  // Lobby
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
              disabled={
                busy || players.length < 2
              }
              onClick={() =>
                perform(() =>
                  startGame(gameId)
                )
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
    ...players.map(
      ([, p]) => p.quartets || 0
    )
  );

  // Speelscherm
  return (
    <main className="board">
      <CardStyles />

      <header>
        <div>
          <h1>EVA-Kwartet</h1>

          <span>
            Spel {gameId}
          </span>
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
                      confirmQuartet(
                        gameId,
                        qid
                      )
                    )
                  }
                >
                  Stelling besproken, kwartet bevestigen
                </button>
              </div>
            ))}
          </section>
        )}

        {/* Kaarten gegroepeerd per kwartet */}

        <h2>
          Mijn kaarten ({hand.length})
        </h2>

        <GroupedHand hand={hand} />

        {/* Verzamelde kwartetten */}

        <h2>
          Mijn verzamelde kwartetten
        </h2>

        <ul>
          {Object.values(
            me?.completed || {}
          ).length ? (
            Object.values(
              me.completed
            ).map((q, i) => (
              <li key={i}>
                {q.name}
              </li>
            ))
          ) : (
            <li>
              Nog geen kwartetten.
            </li>
          )}
        </ul>

        {/* Kaart vragen */}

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
                    ([id]) =>
                      id !== player?.uid
                  )
                  .map(([id, p]) => (
                    <option
                      key={id}
                      value={id}
                    >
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

                {sortedAvailable.map(c => (
                  <option
                    key={c.id}
                    value={c.id}
                  >
                    {getQuartetName(c)}
                    {" - "}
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
                  askCard(
                    gameId,
                    target,
                    cardId
                  )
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
              <li key={i}>
                {text}
              </li>
            ))}
        </ul>

      </section>

      {overlay}
    </main>
  );
}
