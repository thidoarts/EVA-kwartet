import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import cards from "./data/cards.json";
import { afbeeldingVoorKaart } from "./kaartAfbeeldingen";
import { createGame, joinGame, startGame, subscribe, askCard, confirmQuartet, chooseQuartetStatement, configureQuartets, quartetGroups, basicQuartetIds, allCards } from "./gameService";

const base = import.meta.env.BASE_URL;
const placeholder = base + "assets/cards/placeholders/default-card.svg";
const list = value => Array.isArray(value) ? value.filter(Boolean) : Object.values(value || {}).filter(Boolean);
const quartets = cards.quartets || [];
const quartetById = Object.fromEntries(quartets.map((q, i) => [q.id, { ...q, order: i }]));
const fullCardById = Object.fromEntries(allCards.map(c => [c.id, c]));
const getFull = card => fullCardById[card.id] || card;
const getQid = card => card.quartetId || getFull(card).quartetId || quartets.find(q => q.cards.some(c => c.id === card.id))?.id;
const getQName = card => quartetById[getQid(card)]?.name || card.quartetName || card.quartet || "Onbekend kwartet";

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

function Card({ card, index }) {
  const full = getFull(card);
  const title = full.title || card.title;
  const original = afbeeldingVoorKaart(title, getQName(full));
  const path = original ? base + original.replace(/^\//, "") : base + (full.image?.src || "");
  const [src, setSrc] = useState(path);
  const [hovered, setHovered] = useState(false);
  const cardRef = useRef(null);
  const [previewWidth, setPreviewWidth] = useState(320);
  useEffect(() => setSrc(path), [path]);
  return (
    <article ref={cardRef} className="eva-original-card" style={{ zIndex: 100 - index }} title={`${getQName(full)} - ${title}`} onMouseEnter={() => {setPreviewWidth((cardRef.current?.getBoundingClientRect().width || 160)*2);setHovered(true);}} onMouseLeave={() => setHovered(false)}>
      <img src={src} alt={`${getQName(full)} - ${title}`} draggable="false"
        onError={() => { if (src !== placeholder) setSrc(placeholder); }} />
      {hovered && createPortal(<div className="eva-card-preview" aria-hidden="true" style={{width:`min(${previewWidth}px,94vw)`,pointerEvents:"none"}}><img src={src} alt="" /></div>, document.body)}
    </article>
  );
}

function GroupedHand({ hand, cardOrder }) {
  if (!hand.length) return <p>Geen kaarten in je hand.</p>;
  const groups = new Map();
  for (const card of hand) {
    const id = getQid(card) || "unknown";
    if (!groups.has(id)) groups.set(id, { id, name: getQName(card), cards: [] });
    groups.get(id).cards.push(card);
  }
  const ordered = [...groups.values()].sort((a, b) =>
    (quartetById[a.id]?.order ?? 999) - (quartetById[b.id]?.order ?? 999)
  );
  return (
    <div className="eva-quartet-groups">
      {ordered.map(group => (
        <section className="eva-quartet-group" key={group.id}>
          <div className="eva-quartet-heading"><h3>{group.name}</h3></div>
          <div className="eva-card-stack">
            {[...group.cards]
              .sort((a, b) => (cardOrder.indexOf(a.id) < 0 ? 999 : cardOrder.indexOf(a.id)) -
                (cardOrder.indexOf(b.id) < 0 ? 999 : cardOrder.indexOf(b.id)))
              .map((card, index) => <Card key={card.id} card={card} index={index} />)}
          </div>
        </section>
      ))}
    </div>
  );
}

function CardStyles() {
  return <style>{`
    .eva-quartet-groups { display:grid; grid-template-columns:repeat(auto-fill,minmax(175px,1fr)); gap:14px; align-items:start; margin-bottom:30px; }
    .eva-quartet-group { min-width:0; padding:9px; background:#f4f7fa; border:1px solid #dce5ec; border-radius:12px; }
    .eva-quartet-heading { display:flex; align-items:start; justify-content:space-between; gap:6px; margin-bottom:10px; }
    .eva-quartet-heading h3 { font-size:13px; line-height:1.25; color:#164b73; margin:0; }
    .eva-quartet-heading span { font-size:11px; white-space:nowrap; border-radius:12px; padding:3px 6px; background:#dcecf6; color:#164b73; }
    .eva-card-stack { display:flex; flex-direction:column; align-items:stretch; padding-bottom:5px; }
    .eva-original-card { position:relative; width:100%; margin:0; padding:0; background:white; border-radius:7px; box-shadow:0 2px 7px #0003; transition:transform .15s ease,box-shadow .15s ease; }
    .eva-original-card + .eva-original-card { margin-top:-108%; }
    .eva-original-card img { display:block; width:100%; height:auto; border-radius:7px; }
    .eva-original-card:hover, .eva-original-card:focus-within { z-index:200 !important; transform:translateY(-3px); box-shadow:0 6px 20px #0006; }
    .eva-statement-choice { display:block; padding:10px; margin:8px 0; background:white; border:1px solid #cbd5e1; border-radius:8px; cursor:pointer; }
    .eva-statement-choice input { margin-right:9px; }
    .eva-statement-choice:has(input:checked) { border-color:#07835b; background:#effcf6; }
    @media(max-width:600px) { .eva-quartet-groups { grid-template-columns:repeat(2,minmax(0,1fr)); gap:9px; } .eva-quartet-group { padding:7px; } .eva-quartet-heading { flex-wrap:wrap; } }
  `}</style>;
}

function Rules({ close }) {
  useEffect(() => {
    const key = e => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [close]);
  return <div style={{ position:"fixed", inset:0, background:"#000a", zIndex:1000, display:"grid", placeItems:"center", padding:16 }}>
    <section role="dialog" aria-modal="true" aria-label="Spelregels" style={{ background:"white", color:"#222", borderRadius:12, padding:24, maxHeight:"85vh", overflow:"auto", width:"min(650px,100%)" }}>
      <h2>Spelregels EVA-Kwartet</h2><p>Verzamel zoveel mogelijk sets van vier bij elkaar horende veiligheidskaarten.</p>
      <ol>{rules.map(([title, text]) => <li key={title}><strong>{title}:</strong> {text}</li>)}</ol>
      <button onClick={close}>Sluiten</button>
    </section>
  </div>;
}

export default function App() {
  const saved = (() => { try { return JSON.parse(localStorage.getItem("eva-player") || "null"); } catch { return null; } })();
  const [name, setName] = useState(saved?.name || "");
  const [joinCode, setJoinCode] = useState("");
  const [gameId, setGameId] = useState(saved?.gameId || "");
  const [game, setGame] = useState(null);
  const [error, setError] = useState("");
  const [rulesOpen, setRulesOpen] = useState(false);
  const [target, setTarget] = useState("");
  const [cardId, setCardId] = useState("");
  const [busy, setBusy] = useState(false);
  const [cardOrder, setCardOrder] = useState([]);
  const [newCards, setNewCards] = useState([]);
  const [hiddenStatement, setHiddenStatement] = useState(null);
  const [localStatement, setLocalStatement] = useState({});
  const [turnNotice, setTurnNotice] = useState(false);
  const [missNotice, setMissNotice] = useState(null);
  const lastResultSeen = useRef(null);
  const previousTurn = useRef(null);
  const previousHand = useRef(null);

  const previousPending = useRef([]);
  const pendingTop = useRef(null);

  useEffect(() => {
    if (!gameId) return;
    return subscribe(gameId, setGame, e => setError(e.message));
  }, [gameId]);

  const player = saved;
  const players = Object.entries(game?.players || {});
  const me = game?.players?.[player?.uid];
  const hand = list(me?.hand);
  const pending = Object.entries(me?.pendingQuartets || {});
  const pendingKey = pending.map(([id]) => id).sort().join("|");
  const handKey = hand.map(c => c.id).sort().join("|");

  useEffect(() => {
    if (game?.meta?.status !== "playing" || !player?.uid) return;
    const isMyTurn = game.state?.turnPlayerId === player.uid;
    if (previousTurn.current !== game.state?.turnPlayerId) {
      previousTurn.current = game.state?.turnPlayerId;
      if (isMyTurn) {
        setTurnNotice(true);
        const timer = setTimeout(() => setTurnNotice(false), 4500);
        return () => clearTimeout(timer);
      }
      setTurnNotice(false);
    }
  }, [game?.state?.turnPlayerId, game?.meta?.status, player?.uid]);

  useEffect(() => {
    const result = game?.state?.lastResult;
    if (!result || !player?.uid || lastResultSeen.current === result.id) return;
    lastResultSeen.current = result.id;
    if (result.type === "miss" && result.actorId === player.uid) {
      setMissNotice(`Helaas, ${result.targetName} had de kaart niet. ${result.nextName} is nu aan de beurt.`);
      const timer = setTimeout(() => setMissNotice(null), 4200);
      return () => clearTimeout(timer);
    }
  }, [game?.state?.lastResult, player?.uid]);

  // Newly acquired cards are put at the top. Existing order stays stable.
  useEffect(() => {
    if (!gameId || !player?.uid || !game || !me) return;
    const currentIds = hand.map(c => c.id);
    const storageKey = `eva-card-order-${gameId}-${player.uid}`;
    if (previousHand.current?.key !== storageKey) {
      let stored = [];
      try { stored = JSON.parse(sessionStorage.getItem(storageKey) || "[]"); } catch { /* ignore */ }
      const order = [...stored.filter(id => currentIds.includes(id)), ...currentIds.filter(id => !stored.includes(id))];
      setCardOrder(order);
      previousHand.current = { key: storageKey, ids: currentIds };
      sessionStorage.setItem(storageKey, JSON.stringify(order));
      return;
    }
    const oldIds = previousHand.current.ids;
    const received = currentIds.filter(id => !oldIds.includes(id));
    if (received.length) setNewCards(queue => [...queue,...received.filter(id => !queue.includes(id))]);
    setCardOrder(old => {
      const next = [...received, ...old.filter(id => currentIds.includes(id)), ...currentIds.filter(id => !received.includes(id) && !old.includes(id))];
      sessionStorage.setItem(storageKey, JSON.stringify(next));
      return next;
    });
    previousHand.current = { key: storageKey, ids: currentIds };
  }, [gameId, player?.uid, handKey, Boolean(me)]);

  // Scroll directly to statement selection when a new quartet is completed.
  useEffect(() => {
    const ids = pendingKey ? pendingKey.split("|") : [];
    const newlyPending = ids.some(id => !previousPending.current.includes(id));
    previousPending.current = ids;
    if (newlyPending) {
      window.requestAnimationFrame(() => {
        pendingTop.current?.scrollIntoView({ behavior:"smooth", block:"start" });
      });
    }
  }, [pendingKey]);

  async function perform(action) {
    try { setBusy(true); setError(""); await action(); }
    catch (e) { setError(e.message || String(e)); }
    finally { setBusy(false); }
  }

  function leave() {
    localStorage.removeItem("eva-player");
    setGameId(""); setGame(null); setError(""); setRulesOpen(false);
    setCardOrder([]); setNewCards([]); previousHand.current = null; previousPending.current = [];
    setLocalStatement({});
  }

  const controls = <><button type="button" onClick={() => setRulesOpen(true)}>Spelregels</button>{gameId && <button type="button" onClick={leave}>Verlaat spel</button>}</>;
  const overlay = rulesOpen && <Rules close={() => setRulesOpen(false)} />;
  const warning = error && <p role="alert" className="error">{error}</p>;

  if (!gameId) return <main className="shell"><section className="hero">
    <h1>EVA-Kwartet</h1><p>Maak een spel of neem met een spelcode deel.</p>
    <label>Jouw naam<input value={name} onChange={e => setName(e.target.value)} /></label>
    <button disabled={busy || name.trim().length < 2} onClick={() => perform(async () => setGameId(await createGame(name)))}>Nieuw spel</button>
    <div className="or">of</div>
    <label>Spelcode<input value={joinCode} onChange={e => setJoinCode(e.target.value.toUpperCase())} /></label>
    <button disabled={busy || name.trim().length < 2 || joinCode.trim().length !== 6} onClick={() => perform(async () => setGameId(await joinGame(joinCode, name)))}>Deelnemen</button>
    {controls}{warning}</section>{overlay}</main>;

  if (!game) return <main className="shell"><p>Spel laden...</p>{controls}{warning}{overlay}</main>;

  const canAsk = game.meta?.status === "playing" && game.state?.turnPlayerId === player?.uid && pending.length === 0;
  const selectedQuartetSet = new Set(game.meta?.selectedQuartetIds || basicQuartetIds);
  const available = allCards.filter(c => selectedQuartetSet.has(c.quartetId) && !hand.some(h => h.id === c.id) && hand.some(h => getQid(h) === c.quartetId));
  const sortedAvailable = [...available].sort((a, b) =>
    (quartetById[a.quartetId]?.order ?? 999) - (quartetById[b.quartetId]?.order ?? 999) || a.title.localeCompare(b.title, "nl")
  );

  const selectedQuartets = game.meta?.selectedQuartetIds || basicQuartetIds;
  const isHost = game.meta?.hostId === player?.uid;
  const toggleQuartet = qid => {
    if (basicQuartetIds.includes(qid)) return;
    const next = selectedQuartets.includes(qid) ? selectedQuartets.filter(id => id !== qid) : [...selectedQuartets,qid];
    if (next.length < 8) { setError("Minimaal 8 kwartetten moeten meedoen."); return; }
    perform(() => configureQuartets(gameId,next));
  };
  const toggleGroup = group => {
    if (group.id === "basis") return;
    const ids = group.quartets.map(q => q.id);
    const allSelected = ids.every(id => selectedQuartets.includes(id));
    const next = allSelected ? selectedQuartets.filter(id => !ids.includes(id)) : [...new Set([...selectedQuartets,...ids])];
    if (next.length < 8) { setError("Minimaal 8 kwartetten moeten meedoen."); return; }
    perform(() => configureQuartets(gameId,next));
  };

  if (game.meta?.status === "waiting") return <main className="shell"><section>
    <h1>Lobby {gameId}</h1><p>Deel deze spelcode met de andere spelers.</p><code>{gameId}</code>
    <h2>Spelers</h2><ul>{players.map(([id, p]) => <li key={id}>{p.name}{p.isHost ? " (host)" : ""}</li>)}</ul>
    <div className="eva-lobby-actions">
    {players.length >= 6 && <p>De lobby is vol (maximaal 6 spelers).</p>}
    {game.meta.hostId === player?.uid && <button disabled={busy || players.length < 2 || players.length > 6 || selectedQuartets.length < 8} onClick={() => perform(() => startGame(gameId))}>Start spel</button>}
    {controls}
    </div>
    {isHost && <section className="eva-set-picker"><h2>Welke kwartetten doen mee?</h2>
      <p><strong>{selectedQuartets.length} kwartetten geselecteerd.</strong> De 8 basiskwartetten doen altijd mee. Uitbreidingen zijn optioneel.</p>
      {!isHost && <p>De host bepaalt welke kwartetten meedoen.</p>}
      {quartetGroups.map(group => <div className="eva-set-group" key={group.id}>
        <div className="eva-set-group-title"><h3>{group.name.replace(/^(Uitbreidingsset)\s+1(?=\s|$)/i, "$1")}{group.id === "basis" ? " (verplicht)" : " (optioneel)"}</h3>
          {isHost && group.id !== "basis" && <button type="button" disabled={busy} onClick={() => toggleGroup(group)}>{group.quartets.every(q => selectedQuartets.includes(q.id)) ? "Hele set uitzetten" : "Hele set aanzetten"}</button>}
        </div>
        <div className="eva-set-options">{group.quartets.map(q => <label key={q.id}>
          <input type="checkbox" checked={selectedQuartets.includes(q.id)} disabled={!isHost || busy || group.id === "basis"} onChange={() => toggleQuartet(q.id)} /> {q.name}
        </label>)}</div>
      </div>)}
    </section>}
    {warning}</section>{overlay}</main>;

  const receivedCard = newCards.length ? hand.find(c => c.id === newCards[0]) : null;
  const acquisition = receivedCard?.id === me?.lastAcquisition?.cardId ? me.lastAcquisition : null;
  const turnPlayer = game.players?.[game.state?.turnPlayerId];
  const drawPileCount = list(game.state?.drawPile).length;
  const totalQuartets = (game.meta?.selectedQuartetIds || basicQuartetIds).length;
  const completedQuartets = players.reduce((sum, [, p]) => sum + Object.keys(p.completed || {}).length, 0);
  const myTurn = game.state?.turnPlayerId === player?.uid;
  const nextAction = pending.length
    ? "Kies een stelling, bespreek deze samen en bevestig het kwartet."
    : game.state?.activeStatement
      ? "Bespreek samen de gekozen stelling."
      : myTurn
        ? "Jij bent aan de beurt: kies een speler en een kaart."
        : `Wacht op ${turnPlayer?.name || "de volgende speler"}.`;
  const winnerScore = Math.max(0, ...players.map(([, p]) => p.quartets || 0));

  return <main className="board"><CardStyles />
    <header><div><h1>EVA-Kwartet</h1><span>Spel {gameId}</span></div>
      <div style={{ display:"flex", gap:12, flexWrap:"wrap", alignItems:"center" }}><strong>Beurt {game.state?.turnNumber || 1}</strong>{controls}</div>
    </header>
    <aside><h2>Score</h2>{players.map(([id, p]) => <p key={id} className={game.state?.turnPlayerId === id ? "active" : ""}>{p.name}: {p.quartets || 0} kwartet(ten)</p>)}
      {game.meta?.status === "playing" && <section className="action eva-ask-panel"><h2>Vraag een kaart</h2>
        <p>{pending.length ? "Bevestig eerst je kwartet." : canAsk ? "Jij bent aan de beurt." : "Wacht op je beurt."}</p>
        <label>Speler<select value={target} onChange={e => setTarget(e.target.value)}><option value="">Kies een speler</option>{players.filter(([id]) => id !== player?.uid).map(([id, p]) => <option key={id} value={id}>{p.name}</option>)}</select></label>
        <label>Kaart<select value={cardId} onChange={e => setCardId(e.target.value)}><option value="">Kies een kaart</option>{sortedAvailable.map(c => <option key={c.id} value={c.id}>{getQName(c)} - {c.title}</option>)}</select></label>
        <button disabled={busy || !canAsk || !target || !cardId} onClick={() => perform(() => askCard(gameId, target, cardId))}>Vraag kaart</button>
      </section>}
    <section className="eva-game-status" aria-label="Spelstatus" aria-live="polite">
      <div className="eva-status-stat"><span>Beurt:</span><strong>{turnPlayer?.name || "Onbekend"}{myTurn ? " (jij)" : ""}</strong></div>
      <div className="eva-status-stat"><span>Stapel:</span><strong>{drawPileCount}</strong></div>
      <div className="eva-status-stat"><span>Kwartetten:</span><strong>{completedQuartets} / {totalQuartets}</strong></div>
      <div className="eva-status-action"><span>Actie:</span><strong>{nextAction}</strong></div>
    </section>
    </aside>
    <section className="play">
      {turnNotice && <div className="eva-turn-toast" role="status">Jij bent aan de beurt! Kies een speler en een kaart.</div>}
      {missNotice && <div className="eva-miss-toast" role="status">{missNotice}</div>}
      {game.meta?.status === "finished" && <section><h2>Spel afgelopen</h2><p>Winnaar(s): {players.filter(([, p]) => (p.quartets || 0) === winnerScore).map(([, p]) => p.name).join(", ")}</p></section>}
      {game.state?.activeStatement && hiddenStatement !== `${game.state.activeStatement.playerId}:${game.state.activeStatement.quartetId}:${game.state.activeStatement.statementId}` && createPortal(<div className="eva-statement-backdrop"><section className="eva-shared-statement" role="status" aria-live="polite"><h2>Stelling voor alle spelers</h2><p><strong>{game.state.activeStatement.playerName}</strong> bespreekt kwartet <strong>{game.state.activeStatement.quartetName}</strong>.</p><h3>{game.state.activeStatement.title}</h3><p>{game.state.activeStatement.text}</p><p>Bespreek deze stelling samen.</p>
        {game.state.activeStatement.playerId === player?.uid && <button type="button" disabled={busy} onClick={() => perform(() => confirmQuartet(gameId,game.state.activeStatement.quartetId))}>Stelling besproken, kwartet bevestigen</button>}
        {error && <p role="alert" className="eva-statement-error">{error}</p>}
        <button type="button" onClick={() => setHiddenStatement(`${game.state.activeStatement.playerId}:${game.state.activeStatement.quartetId}:${game.state.activeStatement.statementId}`)}>Sluiten</button></section></div>, document.body)}
      {game.state?.activeStatement && hiddenStatement === `${game.state.activeStatement.playerId}:${game.state.activeStatement.quartetId}:${game.state.activeStatement.statementId}` && <button className="eva-reopen-statement" onClick={() => setHiddenStatement(null)}>Bekijk gekozen stelling</button>}
      {pending.length > 0 && <section ref={pendingTop} className="action" style={{ border:"2px solid #0b7", padding:16, marginBottom:20, scrollMarginTop:16 }}>
        <h2>Kwartet! Kies een stelling</h2><p>Kies een van de vier originele stellingen, bespreek deze met elkaar en bevestig daarna het kwartet.</p>
        {pending.map(([qid, q]) => {
          const quartet = quartetById[qid] || quartets.find(item => item.name === q.name);
          const statements = quartet?.cards?.map(c => ({ id:c.id, title:c.title, text:c.statement })) || [];
          const selected = game.state?.activeStatement?.playerId === player.uid && game.state?.activeStatement?.quartetId === qid ? game.state.activeStatement.statementId : null;
          return <div key={qid}><h3>{q.name}</h3>
            {statements.length ? <fieldset style={{ border:0, padding:0, margin:0 }}><legend>Kies de stelling die jullie bespreken:</legend>{error && <p role="alert" className="eva-statement-error">{error}</p>}
              {statements.map(s => <label className="eva-statement-choice" key={s.id}>
                <input type="radio" name={`stelling-${qid}`} value={s.id} checked={String(selected || localStatement[qid] || "") === String(s.id)}
                  onChange={() => { setLocalStatement(old => ({...old,[qid]:s.id})); perform(() => chooseQuartetStatement(gameId,qid,s.id)); }} />
                <strong>{s.title}</strong><br />{s.text}
              </label>)}
            </fieldset> : <p>De vier stellingen zijn niet gevonden in cards.json. Controleer de kwartet-ID.</p>}
            <button disabled={busy || !game.state?.activeStatement || game.state.activeStatement.quartetId !== qid || game.state.activeStatement.playerId !== player.uid}
              onClick={() => perform(() => confirmQuartet(gameId, qid))}>Stelling besproken, kwartet bevestigen</button>
          </div>;
        })}
      </section>}
      <h2>Mijn kaarten ({hand.length})</h2><GroupedHand hand={hand.filter(c => !newCards.includes(c.id))} cardOrder={cardOrder} />
      <h2>Mijn verzamelde kwartetten</h2><ul>{Object.values(me?.completed || {}).length ? Object.values(me.completed).map((q, i) => <li key={i}>{q.name}</li>) : <li>Nog geen kwartetten.</li>}</ul>

      {warning}
    </section>{overlay}
    {receivedCard && createPortal(<div className="eva-received-backdrop" role="dialog" aria-modal="true"><div className="eva-received-dialog">
      <h2>{acquisition?.type === "asked" ? `Kaart ontvangen van ${acquisition.from}` : acquisition?.type === "drawn" ? "Kaart van de stapel" : "Nieuwe kaart ontvangen!"}</h2>
      <p>{acquisition?.type === "asked" ? "Goed gevraagd! Je mag opnieuw vragen." : acquisition?.type === "drawn" ? "Je hebt een kaart van de stapel getrokken." : "Klik op de kaart om verder te gaan."}</p>
      <p>Klik op de kaart om deze aan je hand toe te voegen.</p>
      <button className="eva-received-card" onClick={() => setNewCards(old => old.slice(1))} aria-label="Voeg kaart toe aan mijn hand"><img src={(() => {const full=getFull(receivedCard);const original=afbeeldingVoorKaart(full.title || receivedCard.title,getQName(full));return original ? base+original.replace(/^\//,"") : base+(full.image?.src||"");})()} alt={getFull(receivedCard).title}/></button>
      <p className="eva-received-hint">Klik op de kaart om hem in je deck te steken</p>
    </div></div>,document.body)}
  </main>;
}
