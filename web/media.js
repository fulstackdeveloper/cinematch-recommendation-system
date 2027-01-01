// Request a single small batch per page. Never use an unrelated namesake as a poster.
export const title=m=>m.title.replace(/ \(\d{4}\)$/,'');
export const year=m=>m.title.match(/\((\d{4})\)$/)?.[1];
const cache=new Map();
export async function details(movies){
  const pending=movies.filter(m=>!cache.has(m.id)).slice(0,6);
  if(pending.length){
    const names=pending.map(m=>title(m).split(' (')[0]);
    const titles=names.flatMap((t,i)=>[t,t+' (film)',t+' ('+year(pending[i])+' film)']);
    const params=new URLSearchParams({action:'query',format:'json',origin:'*',
      prop:'pageimages|extracts|info',inprop:'url',exintro:1,explaintext:1,exlimit:20,
      exsentences:2,piprop:'thumbnail',pithumbsize:360,pilimit:20,pilicense:'any',
      redirects:1,titles:titles.join('|')});
    const r=await fetch('https://en.wikipedia.org/w/api.php?'+params,{signal:AbortSignal.timeout(10000)});
    const pages=Object.values((await r.json()).query.pages);
    pending.forEach((m,i)=>{
      const page=pages.find(p=>p.title.replace(/ \((\d{4} )?film\)$/i,'').toLowerCase()===names[i].toLowerCase()
        && p.extract?.slice(0,220).includes(year(m)) && /\bfilm\b/i.test(p.extract.slice(0,220)));
      cache.set(m.id,page||null);
    });
  }
  return Object.fromEntries(cache);
}
export async function trending(){
  const r=await fetch('https://itunes.apple.com/us/rss/topmovies/limit=25/json',
    {cache:'no-store',signal:AbortSignal.timeout(12000)});
  const {feed}=await r.json();
  return {updated:feed.updated.label,films:feed.entry.map(e=>({
    name:e['im:name'].label,genre:e.category.attributes.label,
    link:e.id.label,preview:[e.link].flat().find(l=>l.attributes.rel==='enclosure')?.attributes.href
  }))};
}
