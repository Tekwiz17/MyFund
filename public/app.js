import {db,signed,self,authenticate,logout,saveSession} from './api.js';
import {cash,cents,balances,sample} from './model.js';
const $=s=>document.querySelector(s),main=$('#main'),dialog=$('#dialog'),repo='https://github.com/Tekwiz17/MyFund';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(action,label,style='btn',extra='')=>`<button class="${style}" data-do="${action}" ${extra}>${label}</button>`;
const field=(title,name,type='text',attrs='')=>`<label class="field">${title}<input name="${name}" type="${type}" required ${attrs}></label>`;
const select=(label,name,options)=>`<label class="field">${label}<select required name="${name}">${options}</select></label>`;
const option=(v,label,yes=false)=>`<option value="${esc(v)}" ${yes?'selected':''}>${esc(label)}</option>`;
const empty=msg=>`<p class="empty">${msg}</p>`;
const dateText=v=>new Date(v).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
const invite=new URL(location.href).searchParams.get('invite');
if(invite)sessionStorage.setItem('myfund.invite',invite);
const fragment=new URLSearchParams(location.hash.slice(1));
if(fragment.has('access_token')){saveSession(Object.fromEntries(fragment));history.replaceState({},'','/')}
let me,people=[],owner='',data={accounts:[],entries:[],goals:[]},demo=false,tab='Overview',filters=new Set(),noticeTimer,installEvent,loader=0;
let lastInvite='';
const parent=()=>me?.role==='parent';
const current=()=>people.find(p=>p.id===owner);
const notify=msg=>{clearTimeout(noticeTimer);$('#toast').textContent=msg;noticeTimer=setTimeout(()=>$('#toast').textContent='',3800)};
const ua=navigator.userAgent;
document.documentElement.dataset.platform=/iPhone|iPad/.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)?'ios':/Android/.test(ua)?'android':/Mac/.test(ua)?'mac':/Windows/.test(ua)?'windows':'desktop';
function header(){
 $('#header').innerHTML=`<a class="brand" href="/" aria-label="MyFund home"><img src="/icon-192.png" alt="">MyFund</a><nav><a class="plain headsource" href="${repo}">Open source ↗</a>${signed() ? btn('logout','Sign out','btn mini'):demo?btn('exit','Leave demo','btn mini'):btn('login','Sign in','plain')+btn('signup','Get started ↗','btn solid')}</nav>`;
}
function landing(){
 header();main.innerHTML=`<section class="hero"><div><span class="kicker">A pocket ledger for teens</span><h1>Small change.<br><em>Big plans.</em></h1><p class="lead">Track what comes in, what goes out, and how close you are to the things you want.</p><div class="actions">${btn('signup','Start my ledger ↗','btn solid')}${btn('demo','Try the demo →','plain')}</div></div><div class="art" aria-label="Sample savings goal. Concert tickets, 90 dollars saved of 120."><div class="ticket"><div class="ticketbody"><span class="label">★ &nbsp; Savings goal</span><h2>Concert<br>tickets.</h2><strong>$90 <small>/ $120</small></strong><div class="track"><i style="width:75%"></i></div><span class="label">$30 to go</span></div><div class="stub"><span>ADMIT ONE</span></div></div><div class="sticker" aria-hidden="true">75<span class="sr"> percent</span><small style="position:absolute;right:8%;bottom:19%;font:11px monospace">%</small></div><span class="serial">MyFund / sample goal</span></div></section><section class="section"><h2>Inside your ledger</h2><div class="grid"><article class="card feature"><b aria-hidden="true">±</b><h3>Log a little.</h3><p>Split a payday between savings and your wallet in one entry.</p></article><article class="card feature"><b aria-hidden="true">◴</b><h3>Pick a goal.</h3><p>Give a purchase a target and watch the gap shrink as you save.</p></article><article class="card feature"><b aria-hidden="true">◎</b><h3>Let family peek.</h3><p>Invite a parent to follow along. Your register stays yours to edit.</p></article></div></section>`;
 if('IntersectionObserver'in window){const io=new IntersectionObserver(items=>items.forEach(x=>{if(x.isIntersecting){x.target.classList.add('reveal');io.unobserve(x.target)}}));document.querySelectorAll('.feature').forEach(el=>io.observe(el))}
}
async function records(table,id,order){
 const rows=[];for(let start=0;;start+=500){const batch=await db(`${table}?owner=eq.${id}&order=${order}&limit=500&offset=${start}`);rows.push(...batch);if(batch.length<500)return rows}
}
async function refresh(){
 if(demo){render();return}
 const seq=++loader;
 const profile=await self(),members=await db('profiles?select=id,name,role&order=name,id');
 if(seq!==loader)return;
 me=profile;people=members.filter(x=>x.id!==me.id);
 owner=parent()?(people.some(p=>p.id===owner)?owner:people[0]?.id||''):me.id;
 const id=owner;
 const [accounts,entries,goals]=id?await Promise.all([records('accounts',id,'created,id'),records('entries',id,'happened.desc,id'),records('goals',id,'name,id')]):[[],[],[]];
 if(seq!==loader)return;
 data={accounts,entries,goals};render();
}
const sums=()=>balances(data.accounts,data.entries);
const accountName=id=>data.accounts.find(a=>a.id===id)?.name||'Account';
function chart(values){
 const colors=['#397358','#df876a','#a494d0','#d3ad42','#638fa4','#95af78'];let deg=0;
 const total=Object.values(values).reduce((s,v)=>s+Math.max(0,v),0);
 const slices=data.accounts.filter(a=>values[a.id]>0).map(a=>{let from=deg;deg+=values[a.id]*360/total;return `${colors[data.accounts.indexOf(a)%colors.length]} ${from}deg ${deg}deg`});
 return `<div class="panel"><h3>Account mix</h3>${data.accounts.length?`<div class="chartrow"><div class="donut" aria-hidden="true" style="background:${slices.length?'conic-gradient('+slices.join(',')+')':'#e0e4d8'}"></div><div class="legend">${data.accounts.map((a,i)=>`<div><span class="name"><i class="dot" style="background:${colors[i%colors.length]}"></i>${esc(a.name)}</span><b>${cash(values[a.id])}</b></div>`).join('')}</div></div>${Object.values(values).some(v=>v<0)?'<small>The chart shows positive balances.</small>':''}`:empty('Your accounts will appear here.')}</div>`;
}
function ledger(items){
 return items.length?items.map(e=>{const parts=Object.entries(e.parts);return `<div class="ledger"><div class="name"><strong>${esc(e.note)}</strong><small>${dateText(e.happened)}</small></div><div>${parts.map(([id,v])=>`<div><small>${esc(accountName(id))}</small><b class="amount ${v>0?'pos':'neg'}">${v>0?'+':''}${cash(v)}</b></div>`).join('')}</div></div>`}).join(''):empty('No matching entries yet.');
}
function goalCards(values){return data.goals.length?`<div class="grid">${data.goals.map(g=>{const amount=Math.max(0,values[g.account]||0),pct=Math.min(100,Math.floor(amount/g.target*100));return `<article class="card goal stack"><span class="label">${esc(accountName(g.account))} / goal</span><h3 class="name">${esc(g.name)}</h3><div class="track"><i style="width:${pct}%"></i></div><p><b>${cash(amount)}</b> of ${cash(g.target)} · ${pct}%</p><small>${pct===100?'Goal reached!':cash(g.target-amount)+' to go'}</small>${!parent()&&tab==='Goals'?btn('delgoal','Remove goal','plain',`data-id="${g.id}"`):''}</article>`}).join('')}</div>`:empty('Give something you want a name and a savings target.')}
function family(){
 const noun=parent()?'teen':'parent',code=sessionStorage.getItem('myfund.invite')||'';
 return `<div class="two"><section class="panel stack"><h3>Family access</h3><p>${parent()?'Choose a linked teen to read their ledger and goals.':'A linked parent can read your accounts, entries, and goals. You can end sharing here anytime.'}</p>${people.map(p=>`<div class="ledger"><b class="name">${esc(p.name)}</b>${btn('unlink','Disconnect','plain',`data-id="${p.id}"`)}</div>`).join('')}${demo?empty('Sign up to connect with family.'):btn('invite','Invite a '+noun,'btn solid')}${lastInvite?`<p class="break"><small>One use · expires in 24 hours</small><br><code>${esc(lastInvite)}</code></p>${btn('copy','Copy invite link')}`:''}</section>${demo?'':`<section class="panel stack"><h3>Accept an invite</h3><form data-form="join">${field('Invite code or link','token','text',`value="${esc(code)}" maxlength="500"`)}<small>Accepting connects these two accounts and gives the parent read-only access.</small><button class="btn">Connect accounts</button><p class="error" role="alert"></p></form></section>`}</div>`;
}
function render(){
 header();const values=sums(),canWrite=!parent(),view=parent()?`${esc(current()?.name||'Family')}’s ledger`:'My ledger';
 const choose=parent()&&people.length?select('Viewing teen','child',people.map(p=>option(p.id,p.name,p.id===owner)).join('')):'';
 let body='';
 if(tab==='Family'||(parent()&&!owner))body=family();
 else if(tab==='Overview')body=`<div class="two"><div class="panel balance"><span class="label">Total balance</span><strong>${cash(Object.values(values).reduce((a,b)=>a+b,0))}</strong><span>Across ${data.accounts.length} account${data.accounts.length===1?'':'s'}</span></div>${chart(values)}</div><div class="section"><div class="row spread"><h3>Recent activity</h3>${btn('register','View register →','plain')}</div>${ledger(data.entries.slice(0,4))}</div><h3>Savings goals</h3>${goalCards(values)}`;
 else if(tab==='Register')body=`<div class="row spread wrap"><h3>Transaction register</h3>${canWrite?btn('account','Add account'):''}</div><div class="filters">${btn('all','All accounts','btn mini')} ${data.accounts.map(a=>`<label><input type="checkbox" name="filter" value="${a.id}" ${filters.has(a.id)?'checked':''}>${esc(a.name)}</label>`).join('')}</div>${ledger(data.entries.filter(e=>!filters.size||Object.keys(e.parts).some(id=>filters.has(id))))}<h3 style="margin:28px 0 10px">Opening balances</h3>${data.accounts.filter(a=>!filters.size||filters.has(a.id)).map(a=>`<div class="ledger"><span class="name">${esc(a.name)}</span><b class="amount">${cash(a.opening)}</b></div>`).join('')}`;
 else if(tab==='Goals')body=`<div class="row spread"><h3>Savings goals</h3>${canWrite?btn('goal','Add a goal','btn solid'):''}</div>${goalCards(values)}`;
 main.innerHTML=`<div class="app"><span class="kicker">${demo?'Demo ledger · sample data':parent()?'Family view · read only':'Personal register'}</span><div class="row spread wrap"><h1>${view}</h1>${choose}${canWrite?`<div class="actions">${btn('account','Add account')}${btn('entry','+ Transaction','btn solid')}</div>`:''}</div><nav class="tabs" aria-label="Ledger sections">${['Overview','Register','Goals','Family'].map(t=>btn('tab',t,t===tab?'active':'',`data-tab="${t}" ${t===tab?'aria-current="page"':''}`)).join('')}</nav>${body}</div>`;
}
function modal(title,content){
 $('#sheet').innerHTML=`<div class="row spread"><h2 id="dialogtitle">${title}</h2>${btn('close','×','close','aria-label="Close"')}</div>${content}`;dialog.setAttribute('aria-labelledby','dialogtitle');if(!dialog.open)dialog.showModal();
}
function form(mode,title,fields,submit){modal(title,`<form data-form="${mode}">${fields}<p role="alert" class="error"></p><button class="btn solid">${submit}</button></form>`)}
const terms=`<div class="stack"><h3>Using MyFund</h3><p>MyFund is a manual USD register. You enter your own records. It does not hold money or connect to a bank.</p><h3>Privacy & sharing</h3><p>Your name, email, role, terms acceptance, and ledger records are stored with Supabase. Vercel hosts the app. Your session is stored on this device until sign-out or expiry.</p><p>Use a nickname if you like. Keep bank numbers and sensitive details out of transaction notes. Share invite links privately. Linked parents can read your ledger until either person disconnects.</p><small>Terms version · December 2, 2026</small></div>`;
function authForm(mode){
 const signup=mode==='signup';form(mode,signup?'Start your ledger':'Welcome back',`${signup?select('I’m joining as','role',option('teen','Teen')+option('parent','Parent'))+field('Name or nickname','name','text','maxlength="60" autocomplete="given-name"'):''}${field('Email','email','email','autocomplete="email"')}${field('Passcode','password','password',signup?'minlength="8" autocomplete="new-password" placeholder="At least 8 characters"':'autocomplete="current-password"')}${signup?`<details><summary>Read terms & privacy</summary>${terms}</details><label class="check"><input required type="checkbox"> I accept the terms and privacy notice.</label>`:''}`,signup?'Create account':'Sign in');
}
const optAccounts=()=>data.accounts.map(a=>option(a.id,a.name)).join('');
function accountForm(){form('account','New account',field('Account name','name','text','maxlength="50" placeholder="e.g. Wallet"')+field('Starting balance ($)','opening','number','step=".01" value="0"'),'Create account')}
function entryForm(){
 if(!data.accounts.length){accountForm();notify('Create your first account to log a transaction.');return}
 const now=new Date(),local=new Date(now-now.getTimezoneOffset()*60000).toISOString().slice(0,16);
 form('entry','Log a transaction',field('What was it for?','note','text','maxlength="120" placeholder="e.g. Dog walking"')+field('Date and time','happened','datetime-local',`value="${local}"`)+`<p>Enter a positive amount for money in or a negative amount for money out. Leave unused accounts blank.</p>${data.accounts.map(a=>`<label class="parts"><span class="name">${esc(a.name)} ($)</span><input name="part:${a.id}" type="number" step=".01" placeholder="0.00"></label>`).join('')}`,'Save transaction');
}
async function add(table,obj){
 const row={...obj,id:crypto.randomUUID()};
 if(demo){data[table].unshift(row);if(table==='entries')data.entries.sort((a,b)=>new Date(b.happened)-new Date(a.happened));render()}else{await db(table,{method:'POST',body:row});await refresh()}
}
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-do]');if(!el)return;const action=el.dataset.do;
 try{
 switch(action){
 case 'signup':case 'login':authForm(action);break;
 case 'demo':demo=true;data=sample();people=[];me=null;tab='Overview';filters.clear();render();scrollTo(0,0);break;
 case 'exit':demo=false;landing();scrollTo(0,0);break;
 case 'tab':tab=el.dataset.tab;render();break;
 case 'register':tab='Register';render();break;
 case 'all':filters.clear();render();break;
 case 'entry':entryForm();break;
 case 'account':accountForm();break;
 case 'goal':if(!data.accounts.length){accountForm();notify('Create an account for your goal first.');break}
 form('goal','Set a savings goal',field('What are you saving for?','name','text','maxlength="60" placeholder="e.g. Concert tickets"')+field('Target ($)','target','number','step=".01" min=".01"')+select('Track the balance of','account',optAccounts())+'<small>Progress follows this account’s whole balance. Each goal is a separate target.</small>','Create goal');break;
 case 'close':dialog.close();break;
 case 'terms':modal('Terms & privacy',terms);break;
 case 'logout':try{await logout()}finally{location.assign('/')}break;
 case 'invite':el.disabled=true;lastInvite=await db('rpc/new_invite',{method:'POST',body:{}});render();break;
 case 'copy':await navigator.clipboard.writeText(location.origin+'/?invite='+encodeURIComponent(lastInvite));notify('Invite link copied');break;
 case 'unlink':case 'delgoal':form(action,action==='unlink'?'Disconnect family access?':'Remove this goal?',`<input type="hidden" name="id" value="${esc(el.dataset.id)}"><p>${action==='unlink'?'The parent will lose access to this ledger.':'The account and its transactions will stay in your register.'}</p>`,'Confirm');break;
 case 'install':if(installEvent){await installEvent.prompt();installEvent=null}else{const ua=navigator.userAgent;modal('Install MyFund',`<p>${/iPhone|iPad/.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)?'In Safari, tap Share, then Add to Home Screen.':/Android/.test(ua)?'Open the browser menu and choose Install app or Add to Home screen.':/Mac/.test(ua)?'In Safari, choose File → Add to Dock. In Chrome or Edge, use the install option in the address bar or browser menu.':'In Chrome or Edge, open the browser menu and choose Install MyFund. Other browsers can bookmark this page.'}</p>`)}break;
 case 'retry':await boot();break;
 }
 }catch(err){el.disabled=false;notify(err.message)}
});
document.addEventListener('change',async e=>{
 if(e.target.name==='filter'){e.target.checked?filters.add(e.target.value):filters.delete(e.target.value);render()}
 if(e.target.name==='child'){owner=e.target.value;filters.clear();main.innerHTML='<p class="section">Loading ledger…</p>';try{await refresh()}catch(err){loadError(err)}}
});
document.addEventListener('submit',async e=>{
 const f=e.target.closest('[data-form]');if(!f)return;e.preventDefault();const v=Object.fromEntries(new FormData(f)),mode=f.dataset.form,send=f.querySelector('button:last-of-type');if(send.disabled)return;send.disabled=true;
 try{
 if(mode==='login'||mode==='signup'){
  const ok=await authenticate(mode,v);demo=false;if(!ok){modal('Check your email','<p>Open the confirmation email, then return here to sign in.</p>'+btn('login','Sign in'));return}
  dialog.close();tab=sessionStorage.getItem('myfund.invite')?'Family':'Overview';await boot();return;
 }
 if(mode==='account')await add('accounts',{name:v.name.trim(),opening:cents(v.opening)});
 if(mode==='goal')await add('goals',{name:v.name.trim(),target:cents(v.target),account:v.account});
 if(mode==='entry'){
  const parts={};for(const [key,val] of Object.entries(v))if(key.startsWith('part:')&&val&&cents(val))parts[key.slice(5)]=cents(val);
  if(!Object.keys(parts).length)throw Error('Enter an amount for at least one account.');
  await add('entries',{note:v.note.trim(),happened:new Date(v.happened).toISOString(),parts});
 }
 if(mode==='join'){
  let token=v.token.trim();if(/^https?:/.test(token))token=new URL(token).searchParams.get('invite')||'';
  if(!/^[0-9a-f-]{36}$/i.test(token))throw Error('Enter the full invite code or link.');
  await db('rpc/use_invite',{method:'POST',body:{token}});sessionStorage.removeItem('myfund.invite');history.replaceState({},'','/');await refresh();
 }
 if(mode==='unlink'){await db(`family?${parent()?'teen_id':'parent_id'}=eq.${v.id}&${parent()?'parent_id':'teen_id'}=eq.${me.id}`,{method:'DELETE'});await refresh()}
 if(mode==='delgoal'){if(demo){data.goals=data.goals.filter(g=>g.id!==v.id);render()}else{await db('goals?id=eq.'+v.id,{method:'DELETE'});await refresh()}}
 if(dialog.open)dialog.close();notify(mode==='join'?'Family connected':'Saved');
 }catch(err){const message=f.querySelector('.error');if(message)message.textContent=err.message;else notify(err.message)}finally{send.disabled=false}
});
function loadError(err){header();main.innerHTML=`<div class="section stack"><h2>Couldn’t load your ledger</h2><p>${esc(err.message)}</p>${btn('retry','Try again')}</div>`}
async function boot(){if(signed()){header();main.innerHTML='<div class="section">Opening your ledger…</div>';try{await refresh()}catch(err){loadError(err)}}else{landing();if(invite)modal('Family invitation',`<p>Sign in or create an account to review and accept the invite.</p><div class="actions">${btn('login','Sign in')}${btn('signup','Create account','btn solid')}</div>`)}}
if(sessionStorage.getItem('myfund.invite'))tab='Family';
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e});
if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
boot();

