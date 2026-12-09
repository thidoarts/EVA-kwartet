import React, { useEffect, useState } from "react";
import { createGame, joinGame, startGame, subscribe, askCard, allCards } from "./gameService";

const baseUrl = import.meta.env.BASE_URL;
const placeholder = baseUrl + "assets/cards/placeholders/default-card.svg";

const rules = [
  { title: "1. Kies de thema's", text: "Kies minimaal 8 thema's. Wil je specialistische thema's gebruiken, combineer dan kaarten uit het basisdek met het aanvullende dek." },
  { title: "2. Schud en deel", text: "Schud de gekozen kaarten en verdeel ze over de spelers. Een verschil van één kaart is toegestaan. Bij 2 spelers krijgt ieder 6 kaarten en gaat de rest op een trekstapel." },
  { title: "3. Vraag een kaart", text: "Vraag aan een willekeurige medespeler één specifieke kaart. Dit mag alleen als je zelf al minstens één kaart uit dat kwartet hebt." },
  { title: "4. Kaart gekregen?", text: "De andere speler geeft de gevraagde kaart. Je mag opnieuw vragen. Lees het feitje op de kaart voor als dat nog niet is gedaan." },
  { title: "5. Kaart niet gekregen?", text: "Je beurt eindigt en de aangesproken speler is aan de beurt. Bij 2 spelers trek je daarnaast een kaart van de trekstapel, zolang die niet leeg is." },
  { title: "6. Kwartet leggen", text: "Heb je alle 4 kaarten van een thema, zeg dan 'Kwartet!' en leg de set open op tafel." },
  { title: "7. Bespreek de stelling", text: "Bespreek samen de stelling van een van de kaarten. Verbind het gesprek waar mogelijk aan recente werksituaties. Pas daarna telt het kwartet mee." },
  { title: "8. Einde van het spel", text: "Degene die aan het einde de meeste kwartetten heeft verzameld, wint." }
];

function Card({ card }) {
  const imagePath = baseUrl + (card.image?.src || "");
  const [src, setSrc] = useState(imagePath);
  useEffect(() => setSrc(imagePath), [imagePath]);
  return (
    <article className="card">
      <img src={src} alt={card.image?.alt || card.title} onError={() => {
        if (src !== placeholder) setSrc(placeholder);
      }} />
      <h3>{card.title}</h3>
      <p>{card.fact}</p>
    </article>
  );
}

function RulesDialog({ onClose }) {
  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div role="presentation" onMouseDown={event => {
      if (event.target === event.currentTarget) onClose();
    }} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.65)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <section role="dialog" aria-modal="true" aria-labelledby="rules-title" style={{ background: "white", color: "#17212b", borderRadius: 12, padding: 24, maxWidth: 680, width: "100%", maxHeight: "85vh", overflowY: "auto", boxSizing: "border-box" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 }}>
          <h2 id="rules-title">Spelregels EVA-Kwartet</h2>
          <button type="button" onClick={onClose} aria-label="Sluit spelregels">Sluiten</button>
        </div>
        <p>Doel: verzamel zoveel mogelijk kwartetten van vier bij elkaar horende veiligheidskaarten.</p>
        {rules.map(rule => (
          <section key={rule.title} style={{ marginBottom: 16 }}>
            <h3 style={{ marginBottom: 4 }}>{rule.title}</h3>
            <p style={{ marginTop: 0 }}>{rule.text}</p>
          </section>
        ))}
        <p style={{ fontSize: 13, opacity: 0.8 }}>Bron: RWS EVA Kaartspel, Kwartet spelregels DEF. Let op: niet alle spelregels zijn al geautomatiseerd in deze prototypeversie.</p>
        <button type="button" onClick={onClose}>Terug naar het spel</button>
      </section>
    </div>
  );
}

export default function App() {
  const [name, setName] = useState(() => {
    try { return JSON.parse(localStorage.getItem("eva-player") || "null")?.name || ""; }
    catch { return ""; }
  });
  const [joinCode, setJoinCode] = useState("");
  const [gameId, setGameId] = useState(() => {
    try { return JSON.parse(localStorage.getItem("eva-player") || "null")?.gameId || ""; }
    catch { return ""; }
  });
  const [game, setGame] = useState(null);
  const [error, setError] = useState("");
  const [showRules, setShowRules] = useState(false);
  const [targetId, setTargetId] = useState("");
  const [requestedId, setRequestedId] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!gameId) return;
    return subscribe(gameId, setGame);
  }, [gameId]);

  async function create() {
    try {
      setError("");
      setGameId(await createGame(name.trim()));
    } catch (e) { setError(e.message); }
  }

  async function join() {
    try {
      setError("");
      setGameId(await joinGame(joinCode.trim(), name.trim()));
    } catch (e) { setError(e.message); }
  }

  async function start() {
    try {
      setError("");
      await startGame(gameId);
    } catch (e) { setError(e.message); }
  }

  async function requestCard() {
    try {
      setError("");
      setBusy(true);
      await askCard(gameId, targetId, requestedId);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  function leaveGame() {
    localStorage.removeItem("eva-player");
    setGameId("");
    setGame(null);
    setError("");
    setShowRules(false);
  }

  const rulesButton = <button type="button" onClick={() => setShowRules(true)}>Spelregels</button>;
  const rulesOverlay = showRules && <RulesDialog onClose={() => setShowRules(false)} />;

  if (!gameId) return (
    <main className="shell">
      <section className="hero">
        <h1>EVA-Kwartet</h1>
        <p>Maak een spel of neem met een spelcode deel.</p>
        <label>Jouw naam<input value={name} onChange={e => setName(e.target.value)} /></label>
        <button disabled={name.trim().length < 2} onClick={create}>Nieuw spel</button>
        <div className="or">of</div>
        <label>Spelcode<input value={joinCode} onChange={e => setJoinCode(e.target.value.toUpperCase())} /></label>
        <button disabled={name.trim().length < 2 || joinCode.trim().length < 6} onClick={join}>Deelnemen</button>
        {rulesButton}
        {error && <p className="error" role="alert">{error}</p>}
      </section>
      {rulesOverlay}
    </main>
  );

  if (!game) return (
    <main className="shell">
      <p>Spel laden...</p>
      <button onClick={leaveGame}>Verlaat spel</button>
      {rulesButton}
      {rulesOverlay}
    </main>
  );

  let player = null;
  try { player = JSON.parse(localStorage.getItem("eva-player") || "null"); }
  catch { player = null; }
  const players = Object.entries(game.players || {});
  const myHandValue = game.players?.[player?.uid]?.hand;
  const myHand = Array.isArray(myHandValue) ? myHandValue.filter(Boolean) : Object.values(myHandValue || {}).filter(Boolean);

  if (game.meta?.status === "waiting") return (
    <main className="shell">
      <section>
        <h1>Lobby {gameId}</h1>
        <p>Deel deze spelcode met de andere spelers.</p>
        <code>{gameId}</code>
        <h2>Spelers</h2>
        <ul>{players.map(([id, p]) => <li key={id}>{p.name}{p.isHost ? " (host)" : ""}</li>)}</ul>
        {game.meta.hostId === player?.uid && <button onClick={start}>Start spel</button>}
        {rulesButton}
        <button onClick={leaveGame}>Verlaat spel</button>
        {error && <p className="error" role="alert">{error}</p>}
        <p className="note">Wacht totdat alle spelers zijn aangesloten.</p>
      </section>
      {rulesOverlay}
    </main>
  );

  return (
    <main className="board">
      <header>
        <div><h1>EVA-Kwartet</h1><span>Spel {gameId}</span></div>
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <strong>Beurt {game.state?.turnNumber || 0}</strong>
          {rulesButton}
          <button onClick={leaveGame}>Verlaat spel</button>
        </div>
      </header>
      <aside>
        <h2>Score</h2>
        {players.map(([id, p]) => <p className={game.state?.turnPlayerId === id ? "active" : ""} key={id}>{p.name} · {p.quartets || 0}</p>)}
      </aside>
      <section className="play">
        {game.meta?.status === "finished" ? <h2>Spel afgelopen</h2> : <h2>Mijn kaarten</h2>}
        <div className="cards">
          {myHand.length ? myHand.map(card => <Card card={card} key={card.id} />) : <p>Geen kaarten ontvangen.</p>}
        </div>
        {game.meta?.status !== "finished" && <section className="action">
          <h2>Vraag een kaart</h2>
          <p>{game.state?.turnPlayerId === player?.uid ? "Jij bent aan de beurt." : "Wacht op je beurt."}</p>
          <label>Speler
            <select value={targetId} onChange={e => setTargetId(e.target.value)}>
              <option value="">Kies een speler</option>
              {players.filter(([id]) => id !== player?.uid).map(([id, p]) => <option key={id} value={id}>{p.name}</option>)}
            </select>
          </label>
          <label>Kaart
            <select value={requestedId} onChange={e => setRequestedId(e.target.value)}>
              <option value="">Kies een kaart</option>
              {allCards.filter(card => !myHand.some(own => own.id === card.id) && myHand.some(own => own.quartetId === card.quartetId || allCards.find(c => c.id === own.id)?.quartetId === card.quartetId)).map(card => <option key={card.id} value={card.id}>{card.title}</option>)}
            </select>
          </label>
          <button disabled={busy || !targetId || !requestedId || game.state?.turnPlayerId !== player?.uid} onClick={requestCard}>
            {busy ? "Even wachten..." : "Vraag kaart"}
          </button>
          {error && <p className="error" role="alert">{error}</p>}
          <h3>Spelverloop</h3>
          <ul>{(Array.isArray(game.state?.log) ? game.state.log : Object.values(game.state?.log || {})).slice(-5).reverse().map((item, index) => <li key={index}>{item}</li>)}</ul>
        </section>}
      </section>
      {rulesOverlay}
    </main>
  );
}
