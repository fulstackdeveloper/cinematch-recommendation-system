function rank(catalog, picks, genre = "") {
  const profile = picks.length ? picks[0].v.map((_, i) =>
    picks.reduce((sum, m) => sum + m.v[i], 0) / picks.length) : [];
  return catalog.filter(m => !picks.includes(m) && (!genre || m.genres.includes(genre)))
    .map(m => ({movie:m, score:picks.length ?
      profile.reduce((s, v, i) => s + v * m.v[i], 0)/1e6 + .12*m.pop : m.pop}))
    .sort((a,b) => b.score-a.score || a.movie.id-b.movie.id).map(x=>x.movie);
}
if (typeof module !== "undefined") module.exports = rank;

