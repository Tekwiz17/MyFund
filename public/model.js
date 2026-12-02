export const cash=cents=>(cents/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
export function cents(value){
 if(!/^-?\d+(?:\.\d{1,2})?$/.test(String(value)))throw Error('Enter a dollar amount with up to two decimal places.');
 const n=Math.round(Number(value)*100);
 if(Math.abs(n)>100000000000)throw Error('Amount is too large.');
 return n;
}
export function balances(accounts,entries){
 const sums=Object.fromEntries(accounts.map(a=>[a.id,a.opening]));
 for(const entry of entries)for(const [account,amount] of Object.entries(entry.parts))sums[account]+=amount;
 return sums;
}
export function sample(){
 return {accounts:[{id:'wallet',name:'Wallet',opening:3200},{id:'savings',name:'Savings',opening:7500},{id:'giving',name:'Giving',opening:1000}],
 entries:[{id:'job',note:'Saturday dog walk',happened:'2026-07-11T15:30:00',parts:{wallet:1000,savings:1500}},{id:'snack',note:'After-school snack',happened:'2026-07-10T16:15:00',parts:{wallet:-450}}],
 goals:[{id:'concert',account:'savings',name:'Concert tickets',target:12000}]};
}

