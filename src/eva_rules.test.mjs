import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const titles=['Sociaal veilige werkomgeving','Integrale beveiliging','Werken volgens afspraken','Veiligheid bij RWS','Houding & gedrag','Arbeidsveiligheid & verantwoordelijkheid','Persoonlijke veiligheid','Vitaliteit','Uitbreiding'];
const cards={quartets:titles.map((name,i)=>({id:`q${i}`,name,cards:Array.from({length:4},(_,j)=>({id:`q${i}c${j}`,title:`Kaart ${i}-${j}`,statement:'Teststelling'}))}))};
const storage=new Map();
globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
globalThis.window={dispatchEvent(){},addEventListener(){},removeEventListener(){}};
globalThis.Event=class{};
globalThis.ensureAuth=async()=>null;
globalThis.configured=false;
globalThis.cards=cards;
Object.defineProperty(globalThis,"crypto",{value:{randomUUID:(()=>{let i=0;return()=>`uid${++i}`})()},configurable:true});
let source=fs.readFileSync(new URL('./gameService.js',import.meta.url),'utf8').replace(/^import .*;\n/gm,'');
source='const {ensureAuth,configured,cards,localStorage,window,Event,crypto}=globalThis;\n'+source;
const service=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const player=(id,uid)=>storage.set('eva-player',JSON.stringify({gameId:id,uid}));
const state=id=>JSON.parse(storage.get('eva-local-games'))[id];
async function setup(n){storage.clear();let id=await service.createGame('Host');const host=JSON.parse(storage.get('eva-player')).uid;let ids=[host];for(let i=1;i<n;i++){await service.joinGame(id,`Speler ${i}`);ids.push(JSON.parse(storage.get('eva-player')).uid)}player(id,host);await service.startGame(id);return {id,ids,host};}
for(let n=2;n<=6;n++) test(`${n} spelers: juiste startkaarten, integriteit, stapel en beginspeler`,async()=>{
 const {id,ids}=await setup(n);const g=state(id);assert.equal(Object.keys(g.players).length,n);
 const perPlayer=n===6?4:n===5?5:6;
 for(const p of Object.values(g.players))assert.equal(p.hand.length,perPlayer);
 assert.equal(g.state.drawPile.length,32-perPlayer*n);
 assert.ok(ids.includes(g.state.turnPlayerId));assert.deepEqual(service.validateCardIntegrity(g),{ok:true,count:32});
});
test('zevende speler wordt geweigerd',async()=>{const {id}=await setup(6);await assert.rejects(service.joinGame(id,'Speler zeven'),/maximaal 6|begonnen/)});
test('dubbele en ontbrekende kaarten worden gedetecteerd',async()=>{const {id}=await setup(3);const g=state(id);g.players[Object.keys(g.players)[0]].hand.push(g.state.drawPile[0]);assert.throws(()=>service.validateCardIntegrity(g),/dubbel/);g.players[Object.keys(g.players)[0]].hand.pop();g.state.drawPile.pop();assert.throws(()=>service.validateCardIntegrity(g),/ontbreken/)});
test('goed vragen geeft kaart alleen van gevraagde speler; fout vragen trekt van stapel',async()=>{
 const {id,ids}=await setup(3);let g=state(id);const actor=g.state.turnPlayerId;player(id,actor);
 const own=g.players[actor].hand;const target=ids.find(x=>x!==actor);
 const candidate=g.players[target].hand.find(c=>own.some(o=>o.quartetId===c.quartetId));
 if(candidate){await service.askCard(id,target,candidate.id);g=state(id);assert.equal(g.state.turnPlayerId,actor);assert.ok(g.players[actor].hand.some(c=>c.id===candidate.id));assert.deepEqual(service.validateCardIntegrity(g),{ok:true,count:32});}
 const another=ids.find(x=>x!==actor);const requested=service.allCards.find(c=>g.players[actor].hand.some(o=>o.quartetId===c.quartetId)&&!g.players[actor].hand.some(o=>o.id===c.id)&&!g.players[another].hand.some(o=>o.id===c.id));
 if(requested){const before=g.state.drawPile.length;await service.askCard(id,another,requested.id);g=state(id);assert.equal(g.state.turnPlayerId,another);assert.equal(g.state.drawPile.length,before-1);assert.deepEqual(service.validateCardIntegrity(g),{ok:true,count:32});}
});
test('stelling kiezen en kwartet bevestigen bewaart alle kaarten',async()=>{
 const {id,ids}=await setup(2);let g=state(id);const actor=g.state.turnPlayerId;player(id,actor);
 // Verplaats uitsluitend binnen de bestaande spelstatus kaarten naar een compleet kwartet.
 const q=cards.quartets[0];const all=q.cards.map(c=>service.allCards.find(x=>x.id===c.id));
 for(const p of Object.values(g.players))p.hand=p.hand.filter(c=>!all.some(a=>a.id===c.id));
 g.state.drawPile=g.state.drawPile.filter(c=>!all.some(a=>a.id===c.id));
 g.players[actor].hand.push(...all);
 storage.set('eva-local-games',JSON.stringify({[id]:g}));
 await service.chooseQuartetStatement(id,q.id,q.cards[0].id).then(()=>assert.fail('Nog geen pending kwartet verwacht')).catch(e=>assert.match(e.message,/niet/));
 // Trigger detectie via een legale kaartvraag, of controleer de pending toestand expliciet.
 g=state(id);g.players[actor].pendingQuartets={[q.id]:{name:q.name}};
 storage.set('eva-local-games',JSON.stringify({[id]:g}));
 await service.chooseQuartetStatement(id,q.id,q.cards[0].id);
 assert.equal(state(id).state.activeStatement.quartetId,q.id);
 await service.confirmQuartet(id,q.id);
 g=state(id);assert.ok(g.players[actor].completed[q.id]);assert.equal(g.state.activeStatement,undefined);
 assert.deepEqual(service.validateCardIntegrity(g),{ok:true,count:32});
});
