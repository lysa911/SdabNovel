// Same-origin API and account-isolated persistence. A signed-out visitor keeps
// their own local shelf; account data never overwrites that browser storage.
import { tText, getLanguage } from './i18n/index.mjs';
const DEVICE_KEYS=new Set(['sdabnovel-theme','sdabnovel-motion']);
const ACCOUNT_KEYS=new Set(['sdabnovel-lang','sdabnovel-saved','sdabnovel-progress','sdabnovel-player','sdabnovel-days','sdabnovel-goal','sdabnovel-name','sdabnovel-cover','sdabnovel-avatar','sdabnovel-bio','sdabnovel-top4','sdabnovel-bookmarks','sdabnovel-recent-opened','sdabnovel-recent','sdabnovel-reader']);

async function request(path,{method='GET',data,keepalive=false,timeout=10000}={}){
  const lang=getLanguage()==='en'?'en':'km';
  const headers={'Accept-Language':lang,'X-Sdab-Lang':lang};
  if(data!==undefined)headers['Content-Type']='application/json';
  const res=await fetch(path,{method,credentials:'same-origin',cache:'no-store',headers,body:data===undefined?undefined:JSON.stringify(data),keepalive,signal:AbortSignal.timeout(timeout)});
  const result=await res.json().catch(()=>null);
  if(!res.ok||!result)throw Object.assign(new Error(result?.error||tText('errors.serverUnavailable',undefined,{fallback:'Server unavailable. Please try again.'})),{status:res.status});
  return result;
}

export async function createClient(){
  const [catalogResult,sessionResult]=await Promise.allSettled([request('/api/catalog',{timeout:4000}),request('/api/session',{method:'POST',data:{},timeout:4000})]);
  const books=catalogResult.status==='fulfilled'?catalogResult.value.books:[];
  const session=sessionResult.status==='fulfilled'?sessionResult.value:{user:null,state:{},google:false};
  const connected=catalogResult.status==='fulfilled'&&sessionResult.status==='fulfilled';
  const user=session.user;
  const googleConfigured=session.google===true;
  const values=new Map(Object.entries(session.state||{}));
  const dirty=new Map();
  let timer=null,flight=null,retry=0,closed=false;
  const notify=message=>window.dispatchEvent(new CustomEvent('sdab-sync-error',{detail:message}));
  function schedule(delay=800){
    clearTimeout(timer);
    if(!closed)timer=setTimeout(()=>void flush().catch(()=>{}),delay);
  }
  // Serialize writes; only remove a dirty value if it has not changed while the
  // request was in flight. Failed requests stay dirty and retry while online.
  async function flush(){
    if(flight){await flight;if(dirty.size)return flush();return;}
    if(!user||!dirty.size)return;
    clearTimeout(timer);
    const entries=[...dirty.entries()];
    // Avoid a large combined payload when saving both profile images.
    const batch=entries.slice(0,1);
    if(entries.every(([,v])=>v===null||v.length<30000))batch.splice(0,1,...entries);
    const changes=Object.fromEntries(batch);
    flight=request('/api/state',{method:'PATCH',data:{changes},keepalive:JSON.stringify(changes).length<45000});
    try{
      await flight;for(const [key,v] of batch)if(dirty.get(key)===v)dirty.delete(key);retry=0;
    }catch(err){
      retry++;notify(err.status===401?tText('sync.sessionExpired',undefined,{fallback:'Your session expired. Sign in again to sync.'}):err.status===400?tText('sync.saveFailed',undefined,{fallback:'A change could not be saved. Please review your settings.'}):tText('sync.retrying',undefined,{fallback:'Changes are not synced yet. Retrying when connected.'}));
      if(err.status!==401&&err.status!==400)schedule(Math.min(30000,1500*2**Math.min(retry,4)));
      throw err;
    }finally{flight=null;}
    if(dirty.size)return flush();
  }
  const storage={
    getItem(key){if(user&&ACCOUNT_KEYS.has(key))return values.get(key)??null;return localStorage.getItem(key);},
    setItem(key,value){
      if(!user||DEVICE_KEYS.has(key)||!ACCOUNT_KEYS.has(key)){localStorage.setItem(key,value);return;}
      value=String(value);if(values.get(key)===value)return;values.set(key,value);dirty.set(key,value);schedule();
    },
    removeItem(key){
      if(!user||DEVICE_KEYS.has(key)||!ACCOUNT_KEYS.has(key)){localStorage.removeItem(key);return;}
      values.delete(key);dirty.set(key,null);schedule();
    }
  };
  window.addEventListener('online',()=>{if(dirty.size)schedule(0);});
  window.addEventListener('pagehide',()=>{void flush().catch(()=>{});});
  return {
    user,connected,books:Array.isArray(books)?books:[],storage,
    googleConfigured,
    request,flush,
    async signIn(email,password,register=false,remember=true){return request('/api/auth/'+(register?'register':'login'),{method:'POST',data:{email,password,remember:remember!==false}});},
    async signUp({firstName='',lastName='',email='',password='',remember=true}={}){return request('/api/auth/register',{method:'POST',data:{firstName,lastName,email,password,remember:remember!==false}});},
    async signOut(){await flush();await request('/api/auth/logout',{method:'POST',data:{}});closed=true;clearTimeout(timer);},
    async getSubscription(){return request('/api/subscription');},
    async createSubscriptionOrder(data={}){return request('/api/subscription/orders',{method:'POST',data,timeout:70000});},
    async getSubscriptionOrder(orderId){return request('/api/subscription/orders/'+encodeURIComponent(orderId),{timeout:10000});}
  };
}
