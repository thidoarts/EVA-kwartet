// Koppeling van originele PDF-kaarten; wijzig de spelregels niet.
import cardsMapping from "./cards_mapping.json";

const normalize = (value) => String(value ?? "").normalize("NFKD").toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9]+/g, " ").trim();

export function afbeeldingVoorKaart(kaart, kwartet) {
  const titel = typeof kaart === "string" ? kaart : (kaart?.kaart ?? kaart?.name ?? kaart?.title ?? kaart?.naam);
  const groep = kwartet ?? (typeof kaart === "object" ? (kaart?.kwartet ?? kaart?.category ?? kaart?.group) : undefined);
  const kandidaten = cardsMapping.filter(c => normalize(c.kaart) === normalize(titel));
  if (groep) {
    const gevonden = kandidaten.find(c => normalize(c.kwartet) === normalize(groep));
    if (gevonden) return gevonden.afbeelding;
  }
  return kandidaten.length === 1 ? kandidaten[0].afbeelding : null;
}
