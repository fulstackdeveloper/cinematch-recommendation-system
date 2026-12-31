const $ = id => document.getElementById(id);
const el = (tag,text) => {const n=document.createElement(tag); n.textContent=text;return n};
function button(text, action, cls=""){
  const b=el("button",text); b.onclick=action;b.className=cls;return b;
}
let films=[], picks=[], saved=[], showingSaved=false, limit=12, stats;
function storeList(){
  try{localStorage.setItem("cm-list",JSON.stringify(saved.map(m=>m.id)))}catch{}
}
function choose(m){
  if(picks.includes(m)) picks=picks.filter(x=>x!==m);
  else if(picks.length<5) picks.push(m);
  $("search").value="";$("matches").replaceChildren();
  showingSaved=false;limit=12;render();
}
function search(){
  const q=$("search").value.trim().toLowerCase(), box=$("matches");
  box.replaceChildren();
  if(!q)return;
  const found=films.filter(m=>m.title.toLowerCase().includes(q)&&!picks.includes(m))
    .sort((a,b)=>b.count-a.count).slice(0,12);
  if(!found.length)box.textContent="No matching films. Try a shorter title.";
  found.forEach(m=>box.append(button(m.title,()=>choose(m))));
}
function reason(m){
  if(!picks.length)return m.count+" historical ratings";
  const closest=picks.map(p=>({p,s:p.v.reduce((s,v,i)=>s+v*m.v[i],0)}))
    .sort((a,b)=>b.s-a.s)[0].p;
  const common=m.genres.filter(g=>closest.genres.includes(g));
  return (common.length ? common.slice(0,2).join(" & ")+" in common with " : "Similar rating patterns to ")+closest.title;
}
function render(){
  $("chips").replaceChildren(...picks.map(m=>button(m.title+" ×",()=>choose(m),"pick")));
  $("reset").hidden=!picks.length;
  $("search").disabled=picks.length===5;
  $("search").placeholder=picks.length===5?"Remove a pick to try another film":"Search for a favorite, e.g. The Matrix";
  $("saved").textContent=showingSaved?"Back to lineup":"Watchlist ("+saved.length+")";
  $("heading").textContent=showingSaved?"Your watchlist":picks.length?"Picked for you":"Most rated films";
  const g=$("genre").value;
  const list=showingSaved?saved.filter(m=>!g||m.genres.includes(g)):rank(films,picks,g);
  $("status").textContent=list.length?list.length.toLocaleString()+" films · "+picks.length+" of 5 favorites selected":
    showingSaved?"No saved films in this view. Save a film or change the filter.":"Try another genre.";
  $("cards").replaceChildren();
  for(const m of list.slice(0,limit)){
    const card=el("article","");
    card.style.setProperty("--tint",["#344447","#433345","#473831","#353c50"][m.id%4]);
    const save=button(saved.includes(m)?"✓ Saved":"+ Watchlist",()=>{
      saved=saved.includes(m)?saved.filter(x=>x!==m):[m,...saved];storeList();render();
    });
    const like=button(picks.includes(m)?"Remove pick":"I like this",()=>choose(m),"pick");
    like.disabled=picks.length===5&&!picks.includes(m);
    const similar=button("Similar",()=>{
      picks=[];$("genre").value="";choose(m);$("heading").scrollIntoView();
    });
    similar.title="Use only this film as your favorite";
    const actions=el("div","");actions.className="actions";actions.append(like,save,similar);
    card.append(el("small","★ "+m.rating.toFixed(1)+" / 5  ·  "+m.count+" RATINGS"),
      el("h3",m.title),el("span",m.genres.join(" · ")),el("p",picks.length?reason(m):"Select a film to personalize your lineup."),actions);
    $("cards").append(card);
  }
  $("more").hidden=list.length<=limit;
}
$("search").oninput=search;
$("search").onkeydown=e=>{if(e.key==="Escape")$("matches").replaceChildren();
  if(e.key==="Enter")$("matches").querySelector("button")?.click()};
document.addEventListener("click",e=>{if(!e.target.closest(".hero"))$("matches").replaceChildren()});
$("reset").onclick=()=>{picks=[];$("genre").value="";$("search").value="";search();limit=12;render()};
$("genre").onchange=()=>{limit=12;render()};
$("saved").onclick=()=>{showingSaved=!showingSaved;limit=12;render()};
$("more").onclick=()=>{limit+=12;render()};
$("about").onclick=()=>{
  const d=$("details");d.replaceChildren(el("h2","Behind the picks"),
    el("p","Every selection changes the ranking in your browser. We combine patterns in ratings with genre overlap and a small popularity bonus. Similar replaces your picks with one title. Your watchlist stays in this browser."),
    el("p","MovieLens ratings end in 2018. Most rated reflects historical popularity. Only films with five or more ratings appear."));
  if(stats){
    d.append(el("p","Top ten results on later ratings from "+stats.users+" eligible viewers. This small sample limits generalization."));
    const t=el("table","");
    for(const row of [["Method","Precision","Recall","NDCG"],...["popular","hybrid"].map(k=>[k,...["precision","recall","ndcg"].map(v=>stats[k][v].toFixed(3))])]){
      const tr=el("tr","");row.forEach(s=>tr.append(el("td",s)));t.append(tr);
    }d.append(t);
  }
  $("info").showModal();
};
async function load(name){
  const r=await fetch(name+".json");if(!r.ok)throw Error();return r.json();
}
Promise.all([load("catalog"),load("metrics")]).then(([c,s])=>{
  films=c;stats=s;
  try{saved=JSON.parse(localStorage.getItem("cm-list")||"[]").map(id=>films.find(m=>m.id===id)).filter(Boolean)}catch{}
  for(const genre of [...new Set(films.flatMap(m=>m.genres))].sort())$("genre").add(new Option(genre,genre));
  render();
}).catch(()=>{$("status").textContent="Could not load the library. Reload the page to try again."});

