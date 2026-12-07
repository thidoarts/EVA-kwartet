# EVA-Kwartet

Werkend MVP-skelet voor een digitaal kwartetspel met lobby.

## Inhoud
- React + Vite
- Lobby en spelcode
- Lokale demomodus zonder configuratie
- Firebase Realtime Database en anonieme authenticatie voorbereid
- GitHub Pages workflow
- Losse kaartdata en afbeeldingsmappen

## Lokaal starten
```bash
npm install
npm run dev
```

## Firebase activeren
1. Maak een Firebase-project.
2. Activeer Authentication > Anonymous.
3. Maak een Realtime Database.
4. Kopieer `.env.example` naar `.env` en vul de webconfig in.
5. Publiceer `database.rules.json` via Firebase CLI of console.

## GitHub Pages
1. Maak een repository met naam `eva-kwartet`.
2. Upload alle bestanden uit deze map.
3. Kies Settings > Pages > Source: GitHub Actions.
4. Push naar `main`.

Gebruik je een andere repositorynaam, pas dan `base` in `vite.config.js` aan.

## Illustraties toevoegen
Plaats bestanden in `public/assets/cards/<quartet-id>/<card-id>.webp`. De verwijzing staat in `src/data/cards.json`. Ontbrekende bestanden krijgen automatisch de placeholder.

## Nog uit te werken
- Volledige 52 kaartteksten uit de PDF
- Definitieve spelregels voor twee spelers
- Transactie voor kaartvragen
- Kaarten schudden en uitdelen
- Kwartetdetectie en eindstand
- Strengere Firebase Security Rules
