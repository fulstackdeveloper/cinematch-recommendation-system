import React,{useState as state,useEffect,useMemo,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {Search,Bookmark,Check,Star,Play,ChartNoAxesCombined,UserRound,X,Eye,Clapperboard,ArrowRight,ChevronLeft,ChevronRight} from 'lucide-react';
import rank from '../site/rank.js';
import {auth,mode,accounts,read,save} from './library';
import {details,year,title,trending} from './media';

const link={target:'_blank',rel:'noopener noreferrer'};
const tabs=['Discover','Trending','Watchlist','History','Model lab'];
const format=n=>n.toLocaleString('en-US');
const guest={items:{}};
function Modal({close,children}){
 const ref=useRef();
 useEffect(()=>{ref.current.showModal()},[]);
 return <dialog ref={ref} onCancel={close} onClick={e=>{if(e.target===ref.current)close()}}>
   <div className="p-7"><button className="absolute right-3 top-3 icon" aria-label="Close" onClick={close}><X/></button>{children}</div>
 </dialog>
}
function Login({run,busy,error}){
 const [register,set]=state(false);
 return <form className="grid gap-4" onSubmit={e=>{
   e.preventDefault();const form=new FormData(e.target);
   run(register?'register':'login',form.get('username'),form.get('password'));
 }}>
 <small>{mode}</small><h2>{register?'Create an account':'Welcome back'}</h2>
 <label>Username<input required name="username" placeholder="3–32 letters, digits or _" autoComplete="username" pattern="[A-Za-z0-9_]{3,32}"/></label>
 <label>Password<input required name="password" type="password" placeholder="12 or more characters" minLength={12} maxLength={128} autoComplete={register?'new-password':'current-password'}/></label>
 <p>Keep your password safe. No email recovery. Guest saves stay separate.</p>
 {error&&<p role="alert">{error}</p>}
 <button className="primary" disabled={busy}>{register?'Register':'Sign in'}</button>
 <button type="button" onClick={()=>set(!register)}>{register?'Already registered? Sign in':'Create account'}</button></form>
}
function Lab({metrics}){
 return <section className="panel"><small>Temporal holdout · {metrics.users} viewers</small>
 <h2>How good are the picks?</h2>
 <p>We trained on the first 80% of rating timestamps, then checked the top ten against later likes. All models exclude previously rated movies.</p>
 {['precision','recall','ndcg'].map(key=><section key={key} className="my-7">
 <h3>{key.toUpperCase()}@10</h3>
 {['popular','hybrid','feedback'].map((name,i)=><div key={name} className="grid grid-cols-[6.5rem_1fr_4rem] gap-3 items-center my-3">
 <span>{['Popularity','Five picks','With ratings'][i]}</span>
 <div className="bg-white/5 rounded"><div style={{width:100*metrics[name][key]/Math.max(...['popular','hybrid','feedback'].map(k=>metrics[k][key]))+'%'}} className={'h-3 rounded '+(i===1?'bg-amber-300':'bg-slate-500')}/></div>
 {metrics[name][key].toFixed(3)}</div>)}</section>)}
 <p>Precision counts relevant results per ten. Recall measures how many later likes we found. NDCG rewards earlier hits. Bars scale to the best score in each group. This small sample may not generalize.</p>
 <p>32 collaborative dimensions plus genre features · {format(metrics.ratings)} historical ratings · MovieLens through 2018. The chart uses a separate live feed.</p></section>
}
function Trends(){
 const [data,set]=state(null),[retry,refresh]=state(0);
 useEffect(()=>{let active=true;set(null);trending().then(d=>active&&set(d)).catch(()=>active&&set(false));return()=>{active=false}},[retry]);
 return <section><div className="flex justify-between items-center gap-2"><h2>US movie chart</h2><button onClick={()=>refresh(retry+1)}>Refresh</button></div>
 {!data?<p role="status">{data===null?'Loading the chart…':'The chart is unavailable. Try refreshing or explore Discover.'}</p>:<>
 <p>Apple iTunes · {new Date(data.updated).toLocaleString()} · Separate from the MovieLens library</p>
 {data.films.map((m,i)=><div className="trend" key={m.link}><b>{String(i+1).padStart(2,'0')}</b>
 <div className="flex-1"><a {...link} href={m.link}>{m.name} ↗</a><p>{m.genre}</p></div>
 {m.preview&&<a className="pill" {...link} href={m.preview}><Play size={15}/>Preview</a>}</div>)}</>}</section>
}
function reason(m,seeds,negative){
 if(!seeds.length)return negative?'Adjusted for low ratings':format(m.count)+' ratings';
 const best=seeds.map(f=>({f,score:f.v.reduce((s,v,i)=>s+v*m.v[i],0)})).sort((a,b)=>b.score-a.score)[0].f;
 const genre=m.genres.find(g=>best.genres.includes(g));
 return (genre?genre+' like ':'Similar ratings to ')+title(best);
}
function App({films,metrics}){
 const [user,setUser]=state(guest),[busy,setBusy]=state(true),[error,warn]=state(''),[ready,setReady]=state(false);
 const [tab,go]=state(tabs[0]),[genre,filter]=state(''),[page,jump]=state(0),[picks,pick]=state([]);
 const [q,search]=state(''),[movie,open]=state(null),[login,sign]=state(false),[info,update]=state({});
 const [history,blend]=state(false);
 const {items}=user;
 const withRatings=!picks.length||history;
 const genres=useMemo(()=>[...new Set(films.flatMap(m=>m.genres))].sort(),[]);
 const rated=films.filter(m=>items[m.id]?.rating);
 const seeds=[...new Set([...picks,...(withRatings?rated.filter(m=>items[m.id].rating>=4):[])])];
 const matches=q.trim()?films.filter(m=>m.title.toLowerCase().includes(q.trim().toLowerCase())).slice(0,6):[];
 const list=useMemo(()=>{
   if(tab==='Discover'){
     const inputs=withRatings?items:Object.fromEntries(Object.entries(items).map(([k,v])=>[k,{watched:v.watched||v.rating}]));
     return rank(films,picks,genre,inputs);
   }
   if(tab==='Watchlist'||tab==='History')return films.filter(m=>(!genre||m.genres.includes(genre))&&
     (tab==='Watchlist'?items[m.id]?.saved:items[m.id]?.watched||items[m.id]?.rating))
     .sort((a,b)=>(items[b.id].watched||0)-(items[a.id].watched||0));
   return [];
 },[tab,items,genre,picks,withRatings]);
 const current=Math.min(page,Math.max(0,Math.ceil(list.length/6)-1));
 const visible=list.slice(current*6,current*6+6);
 const section=name=>{go(name);jump(0);filter('');search('');open(null)};
 const task=async fn=>{
   setBusy(true);warn('');
   try{setUser(await fn());setReady(true);return true}
   catch(e){warn(e.message||'Could not connect. Please retry.');return false}
   finally{setBusy(false)}
 };
 useEffect(()=>{task(read)},[]);
 useEffect(()=>{
   if(!ready)return;
   const timer=setTimeout(()=>details(movie?[movie]:visible).then(update).catch(()=>{}),280);
   return()=>clearTimeout(timer);
 },[movie,visible.map(m=>m.id).join(','),ready]);
 const account=async(...args)=>{if(await task(()=>auth(...args))){sign(false);pick([]);section('Discover')}};
 const edit=(m,patch)=>task(()=>save(user,m.id,patch));
 const choose=m=>{pick(picks.includes(m)?picks.filter(f=>f!==m):[...picks,m]);section('Discover')};
 const toggle=m=><button disabled={busy||!ready} aria-label={(items[m.id]?.saved?'Remove ':'Save ')+m.title}
 className={'icon save '+(items[m.id]?.saved?'on':'')} onClick={()=>edit(m,{saved:!items[m.id]?.saved})}>
 {items[m.id]?.saved?<Check/>:<Bookmark/>}</button>;
 const close=()=>{sign(false);open(null);warn('')};
 const entry=movie&&items[movie.id]||{};
 const about=movie&&info[movie.id];
 return <>
 <header><div className="wrap flex flex-wrap items-center gap-4">
 <button className="brand" onClick={()=>section('Discover')}><Clapperboard/>Cine<span>Match</span></button>
 <nav>{tabs.map(name=><button className={tab===name?'active':''} key={name} onClick={()=>section(name)}>{name==='Model lab'&&<ChartNoAxesCombined size={16}/>}{name}</button>)}</nav>
 {accounts&&<button className="pill ml-auto" disabled={busy} onClick={()=>user.name?account('logout'):sign(true)}><UserRound size={16}/>{user.name?'Sign out':'Sign in'}</button>}
 </div></header>
 <main className="wrap">
 <div className="session">{user.name?user.name+' · '+mode:window.useDatabase?'Guest · Local PostgreSQL':'Guest · Saved in this browser'}</div>
 {error&&!login&&!movie&&<div role="alert">{error} <button onClick={()=>task(read)}>Retry sync</button></div>}
 {tab==='Discover'&&<>
 <section className="hero">
 <small>Personal cinema guide</small>
 <h1>What’s playing<br/><em>tonight?</em></h1>
 <p>Pick up to five favorites to shape your lineup.</p>
 <div className="search"><Search/><input type="search" value={q} aria-label="Search movies" placeholder="Find a movie, e.g. The Matrix" onChange={e=>search(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')search('');if(e.key==='Enter'&&matches[0]){open(matches[0]);search('')}}}/>
 {q.trim()&&<div className="matches">{matches.length?matches.map(m=><button key={m.id} onClick={()=>{open(m);search('')}}>{m.title}<ArrowRight size={16}/></button>):<p>No matches in this historical catalog.</p>}</div>}</div></section>
 <div className="flex flex-wrap gap-2 mt-4">{picks.map(m=><button className="pill" key={m.id} onClick={()=>choose(m)}>{title(m)} <X size={14}/></button>)}
 {picks.length>0&&<button onClick={()=>pick([])}>Clear picks</button>}
 {picks.length>0&&rated.length>0&&<label className="flex gap-2 items-center"><input type="checkbox" checked={history} onChange={e=>{blend(e.target.checked);jump(0)}}/>Include my ratings</label>}</div></>}
 {tab==='Trending'?<Trends/>:tab==='Model lab'?<Lab metrics={metrics}/>:<>
 <div className="bar"><div><h2>{tab!=='Discover'?tab:seeds.length||rated.length?'Picked for you':'Most rated films'}</h2>
 <p>{format(list.length)} films {tab==='Discover'&&' · '+picks.length+' of 5 favorites'}</p></div>
 <select aria-label="Genre" value={genre} onChange={e=>{filter(e.target.value);jump(0)}}><option value="">All genres</option>{genres.map(g=><option key={g}>{g}</option>)}</select></div>
 <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-4 gap-y-7">
 {visible.map(m=><article key={m.id}>
 <button className="card" onClick={()=>open(m)}>
 <div className="poster" style={{'--hue':(m.id*137)%360}}>
 <strong>{title(m)}</strong>{info[m.id]?.thumbnail&&<img alt="" src={info[m.id].thumbnail.source} onError={e=>e.target.hidden=true}/>}
 <span><Star size={13} fill="currentColor"/>{m.rating.toFixed(1)}</span></div>
 <h3>{title(m)}</h3><p>{year(m)} · {m.genres[0]}</p>
 <p className="why">{tab==='Discover'?reason(m,seeds,withRatings&&rated.some(f=>items[f.id].rating<3)):items[m.id]?.rating?items[m.id].rating+' / 5 stars':items[m.id]?.watched?'Watched':'Saved'}</p>
 </button>{toggle(m)}</article>)}</div>
 {!list.length&&<p>Nothing here yet. Try another genre or open a film in Discover to save, rate or mark it watched.</p>}
 {list.length>6&&<div className="pager"><button className="icon" disabled={!current} aria-label="Previous" onClick={()=>jump(current-1)}><ChevronLeft/></button>
 {current+1} / {Math.ceil(list.length/6)}<button className="icon" disabled={(current+1)*6>=list.length} aria-label="Next" onClick={()=>jump(current+1)}><ChevronRight/></button></div>}</>}
 <footer>Research demo · <a href="NOTICE.txt">MovieLens terms</a> · F. Maxwell Harper & Joseph A. Konstan (2015) · <a href="https://doi.org/10.1145/2827872">The MovieLens Datasets</a><br/>
 Summaries from Wikipedia (<a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA</a>). Images belong to their respective owners. Chart and preview links courtesy of iTunes.
 <br/><a href="https://github.com/fulstackdeveloper/cinematch-recommendation-system">View source on GitHub ↗</a></footer>
 </main>
 {login&&<Modal close={close}><Login run={account} busy={busy} error={error}/></Modal>}
 {movie&&<Modal close={close}>
 <small>{year(movie)} · ★ {movie.rating} / 5</small><h2>{title(movie)}</h2><p>{movie.genres.join(' · ')}</p>
 {about&&<p className="my-4">{about.extract} <a {...link} href={about.fullurl}>Wikipedia ↗</a></p>}
 <div className="flex flex-wrap gap-2 my-5">
 <button className="primary" disabled={!picks.includes(movie)&&picks.length>=5} onClick={()=>choose(movie)}>{picks.includes(movie)?'Remove pick':picks.length===5?'Five picks selected':'Add to picks'}</button>
 <button className="pill" onClick={()=>{pick([movie]);section('Discover')}}>Similar films</button>
 <a className="pill" {...link} href={'https://www.youtube.com/results?search_query='+encodeURIComponent(movie.title+' official trailer')}><Play size={14}/>Find trailer</a></div>
 <div className="flex gap-2 flex-wrap">
 <button disabled={busy||!ready} className="pill" onClick={()=>edit(movie,{saved:!entry.saved})}><Bookmark size={16}/>{entry.saved?'Saved':'Watchlist'}</button>
 <button disabled={busy||!ready} className="pill" onClick={()=>edit(movie,{watched:entry.watched?0:Math.floor(Date.now()/1000)})}><Eye size={16}/>{entry.watched?'Watched ✓':'Mark watched'}</button></div>
 {entry.watched>0&&<p>Watched {new Date(entry.watched*1000).toLocaleDateString()}</p>}
 <h3 className="mt-5">Your rating</h3><div className="flex gap-2">{[1,2,3,4,5].map(n=><button key={n} aria-label={n+' stars'} disabled={busy||!ready} onClick={()=>edit(movie,{rating:n})}><Star color="#fbc971" fill={entry.rating>=n?'#fbc971':'transparent'}/></button>)}
 {!!entry.rating&&<button disabled={busy} onClick={()=>edit(movie,{rating:0})}>Clear</button>}</div>
 <p className="mt-3">Rated and watched films move to History. Higher ratings guide your next picks.</p>{error&&<p role="alert">{error}</p>}</Modal>}
 </>;
}
const root=createRoot(document.getElementById('root'));
Promise.all(['catalog','metrics'].map(name=>fetch(name+'.json').then(r=>r.json())))
 .then(([films,metrics])=>root.render(<App films={films} metrics={metrics}/>))
 .catch(()=>root.render(<p>Could not load the film library. Reload to try again.</p>));
