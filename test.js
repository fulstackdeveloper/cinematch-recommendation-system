const assert = require("node:assert/strict");
const rank = require("./site/rank.js");
const films = require("./site/catalog.json");
const picks = [1, 260, 356].map(id=>films.find(m=>m.id===id));
const lineup = rank(films,picks);
assert(lineup.every(m=>!picks.includes(m)));
assert.notDeepEqual(lineup.slice(0,10),rank(films,[]).slice(0,10));
assert(rank(films,picks,"Comedy").every(m=>m.genres.includes("Comedy")));
console.log(JSON.stringify(lineup.slice(0,10).map(m=>m.id)));

