import {createClient} from '@supabase/supabase-js';

const local=window.useDatabase;
const cloud=!local && window.cineCloud && createClient(...window.cineCloud,{
  auth:{detectSessionInUrl:false,storageKey:'cinematch-v2'}
});
export const mode=local?'Local PostgreSQL':cloud?'Supabase':'Browser only';
export const accounts=!!(local||cloud);

async function api(path,method='GET',body){
  const r=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json','X-CineMatch':'library'},
    body:body && JSON.stringify(body),cache:'no-store'});
  if(!r.ok){
    if(r.status===401 && path==='library'){
      await api('account/logout','POST');
      return api('library');
    }
    const err=await r.json().catch(()=>({}));
    throw Error(typeof err.detail==='string'?err.detail:'Could not sync your library. Try again.');
  }
  return r.json();
}
function check({data,error}){
  if(error)throw error;
  return data;
}
function guest(){
  const items=JSON.parse(localStorage.getItem('cine-v2')||'null');
  const legacy=JSON.parse(localStorage.getItem('cm-list')||'[]');
  return {items:items||Object.fromEntries(legacy.map(i=>[i,{saved:true}]))};
}
export async function read(){
  if(local)return api('library');
  if(!cloud)return guest();
  const {session}=check(await cloud.auth.getSession());
  if(!session)return guest();
  const items={};
  for(let offset=0;;offset+=500){
    const rows=check(await cloud.from('library').select('movie_id,saved,rating,watched')
      .eq('owner',session.user.id).order('movie_id').range(offset,offset+499));
    for(const {movie_id,...item} of rows)items[movie_id]=item;
    if(rows.length<500)break;
  }
  return {items,owner:session.user.id,name:session.user.email.split('@')[0]};
}
export async function save(state,id,patch){
  const item={saved:false,rating:0,watched:0,...state.items[id],...patch};
  const items={...state.items,[id]:item};
  const clear=!item.saved&&!item.rating&&!item.watched;
  if(clear)delete items[id];
  if(local)await api('library/'+id,'PUT',{...item,watched:!!item.watched});
  else if(state.owner){
    const table=cloud.from('library');
    check(await (clear ? table.delete().eq('owner',state.owner).eq('movie_id',id) :
      table.upsert({owner:state.owner,movie_id:id,...item})));
  }else localStorage.setItem('cine-v2',JSON.stringify(items));
  return {...state,items};
}
export async function auth(action,username,password){
  if(local)await api('account/'+action,'POST',action==='logout'?undefined:{username,password});
  else if(action==='logout')check(await cloud.auth.signOut({scope:'local'}));
  else{
    username=username.toLowerCase();
    if(action==='register'){
      const {error}=await cloud.functions.invoke('register',{body:{username,password}});
      if(error)throw Error('Could not register. Try a different name or wait a minute.');
    }
    check(await cloud.auth.signInWithPassword({email:username+'@users.cinematch.invalid',password}));
  }
  return read();
}
