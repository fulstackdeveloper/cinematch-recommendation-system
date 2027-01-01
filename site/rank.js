// The browser and Python use the same quantized embeddings and signed weights.
function rank(catalog, picks, genre = "", items = {}) {
  const seeds = picks.map(m=>[m,2]);
  const chosen = new Set(picks.map(m=>m.id));
  for(const m of catalog){
    const r = items[m.id]?.rating;
    if(!chosen.has(m.id) && r && r!==3) seeds.push([m,(r-3)/2]);
  }
  const norm = seeds.reduce((s,[,w])=>s+Math.abs(w),0);
  const profile = new Float64Array(catalog[0]?.v.length || 0);
  for(const [m,w] of seeds) m.v.forEach((v,i)=>profile[i]+=v*w/norm);
  return catalog.filter(m=>!chosen.has(m.id) && !items[m.id]?.watched && !items[m.id]?.rating &&
      (!genre || m.genres.includes(genre)))
    .map(m=>({movie:m, score:norm ?
      profile.reduce((s,v,i)=>s+v*m.v[i],0)/1e6+.12*m.pop : m.pop}))
    .sort((a,b)=>b.score-a.score || a.movie.id-b.movie.id).map(x=>x.movie);
}
if (typeof module !== "undefined") module.exports = rank;

