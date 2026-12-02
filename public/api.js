import {endpoint, publicKey} from './config.js';
const storageKey='myfund.session.v1';
let session=null, refreshing;
try {session=JSON.parse(localStorage.getItem(storageKey))} catch{}
export const signed=()=>!!session;
export function saveSession(data){
  session=data?.access_token ? {access_token:data.access_token,refresh_token:data.refresh_token,expires_at:data.expires_at||Date.now()/1000+Number(data.expires_in||3600),user:data.user} : null;
  if(session)localStorage.setItem(storageKey,JSON.stringify(session)); else localStorage.removeItem(storageKey);
}
export async function request(path,options={},secure=false){
  if(secure&&session&&session.expires_at<Date.now()/1000+60){
    refreshing??=request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:session.refresh_token}}).then(saveSession).finally(()=>refreshing=null);
    await refreshing;
  }
  const response=await fetch(endpoint+path,{method:options.method||'GET',headers:{apikey:publicKey,...(secure&&session?{Authorization:'Bearer '+session.access_token}:{}),'Content-Type':'application/json',...options.headers},body:options.body===undefined?undefined:JSON.stringify(options.body)});
  const raw=await response.text();
  let data; try{data=raw?JSON.parse(raw):null}catch{data=null}
  if(!response.ok) throw Error(data?.msg||data?.message||data?.error_description||'Connection failed. Please try again.');
  return data;
}
export const db=(path,options)=>request('/rest/v1/'+path,options,true);
export async function authenticate(mode,values){
  const body={email:values.email,password:values.password};
  if(mode==='signup')body.data={name:values.name,role:values.role,terms_version:'2026-12-02'};
  const data=await request(mode==='signup'?'/auth/v1/signup?redirect_to='+encodeURIComponent(location.origin+'/'):'/auth/v1/token?grant_type=password',{method:'POST',body});
  if(data.access_token)saveSession(data);
  return !!data.access_token;
}
export async function self(){
  const user=await request('/auth/v1/user',{},true);
  let [profile]=await db('profiles?id=eq.'+user.id);
  if(!profile){
    const {name,role,terms_version}=user.user_metadata||{};
    [profile]=await db('profiles',{method:'POST',headers:{Prefer:'return=representation'},body:{id:user.id,name,role,terms_version}});
  }
  return profile;
}
export async function logout(){try{await request('/auth/v1/logout',{method:'POST'},true)}finally{saveSession(null)}}

