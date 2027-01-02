// Same-origin API and account-isolated persistence. A signed-out visitor keeps
// their own local shelf; account data never overwrites that browser storage.
import { tText, getLanguage } from './i18n/index.mjs';
const DEVICE_KEYS=new Set(['sdabnovel-theme','sdabnovel-motion']);
const ACCOUNT_KEYS=new Set(['sdabnovel-lang','sdabnovel-saved','sdabnovel-progress','sdabnovel-player','sdabnovel-days','sdabnovel-goal','sdabnovel-name','sdabnovel-cover','sdabnovel-avatar','sdabnovel-bio','sdabnovel-top4','sdabnovel-bookmarks','sdabnovel-recent-opened','sdabnovel-recent','sdabnovel-reader']);

function combineSignals(timeout,signal){
  const timeoutSignal=AbortSignal.timeout(timeout);
  if(!signal)return timeoutSignal;
  if(typeof AbortSignal.any==='function')return AbortSignal.any([timeoutSignal,signal]);
  if(signal.aborted)return signal;
  const controller=new AbortController();
  const abort=()=>controller.abort();
  signal.addEventListener('abort',abort,{once:true});
  timeoutSignal.addEventListener('abort',abort,{once:true});
  return controller.signal;
}

async function request(path,{method='GET',data,keepalive=false,timeout=10000,cache='no-store',signal}={}){
  const lang=getLanguage()==='en'?'en':'km';
  const headers={'Accept-Language':lang,'X-Sdab-Lang':lang};
  if(data!==undefined)headers['Content-Type']='application/json';
  let res;
  try{
    res=await fetch(path,{method,credentials:'same-origin',cache,headers,body:data===undefined?undefined:JSON.stringify(data),keepalive,signal:combineSignals(timeout,signal)});
  }catch(error){
    const timedOut=error?.name==='TimeoutError'||error?.name==='AbortError';
    const failure=Object.assign(new Error(tText('errors.serverUnavailable',undefined,{fallback:'Server unavailable. Please try again.'})),{status:0,code:timedOut?'timeout':'network'});
    throw failure;
  }
  const result=await res.json().catch(()=>null);
  if(!res.ok||!result)throw Object.assign(new Error(result?.error||tText('errors.serverUnavailable',undefined,{fallback:'Server unavailable. Please try again.'})),{status:res.status});
  return result;
}

export async function createClient(options={}){
  const progressive=options?.progressive===true;
  let user=null;
  let googleConfigured=false;
  let turnstile={enabled:false,siteKey:"",protectPayment:false};
  let connected=false;
  let sessionResolved=false;
  let sessionSettled=false;
  let sessionState='loading';
  let sessionError=null;
  let sessionVersion=0;
  let catalogBooks=[];
  let catalogState='loading';
  let catalogError=null;
  let catalogVersion=0;
  let catalogDataVersion=0;
  let catalogHadSuccess=false;
  let sessionFailureCount=0;
  let catalogFailureCount=0;
  let autoRetryTimer=null;
  let closed=false;

  const values=new Map();
  const dirty=new Map();
  const pendingWrites=new Map();
  let timer=null,flight=null,retry=0;

  const isOffline=()=>typeof navigator!=='undefined'&&navigator.onLine===false;
  const emit=(source,extra={})=>{
    try{window.dispatchEvent(new CustomEvent('sdab-client-state',{detail:{source,catalogState,sessionState,user,connected,googleConfigured,turnstileEnabled:turnstile.enabled,turnstileProtectPayment:turnstile.protectPayment,...extra}}));}catch{}
  };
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
      const text=String(value);
      if(!user||DEVICE_KEYS.has(key)||!ACCOUNT_KEYS.has(key)){
        localStorage.setItem(key,text);
        if(!sessionSettled&&!DEVICE_KEYS.has(key)&&ACCOUNT_KEYS.has(key))pendingWrites.set(key,{op:'set',value:text});
        return;
      }
      if(values.get(key)===text)return;values.set(key,text);dirty.set(key,text);schedule();
    },
    removeItem(key){
      if(!user||DEVICE_KEYS.has(key)||!ACCOUNT_KEYS.has(key)){
        localStorage.removeItem(key);
        if(!sessionSettled&&!DEVICE_KEYS.has(key)&&ACCOUNT_KEYS.has(key))pendingWrites.set(key,{op:'remove'});
        return;
      }
      values.delete(key);dirty.set(key,null);schedule();
    }
  };

  let sessionFlight=null,catalogFlight=null;
  let nextSessionRetryAt=0,nextCatalogRetryAt=0;
  function scheduleAutoRetry(){
    if(closed||autoRetryTimer||isOffline())return;
    const retrySession=sessionState==='error'&&sessionFailureCount<=2;
    const retryCatalog=catalogState==='error'&&catalogFailureCount<=2;
    if(!retrySession&&!retryCatalog)return;
    const failures=Math.max(sessionFailureCount,catalogFailureCount);
    const delay=Math.min(15000,800*2**Math.min(Math.max(failures-1,0),4));
    const wait=catalogState==='error'&&Date.now()<nextCatalogRetryAt?nextCatalogRetryAt-Date.now():0;
    const waitSession=sessionState==='error'&&Date.now()<nextSessionRetryAt?nextSessionRetryAt-Date.now():0;
    autoRetryTimer=setTimeout(()=>{
      autoRetryTimer=null;
      if(closed)return;
      if(sessionState==='error'&&sessionFailureCount<=2)void loadSession({force:true,background:true});
      if(catalogState==='error'&&catalogFailureCount<=2)void loadCatalog({force:true,background:true});
    },Math.max(delay,wait,waitSession,0));
    if(typeof autoRetryTimer==='object'&&autoRetryTimer&&typeof autoRetryTimer.unref==='function')autoRetryTimer.unref();
  }

  function loadCatalog({force=false,background=false}={}){
    if(catalogFlight)return catalogFlight;
    if(catalogHadSuccess&&!force&&catalogState!=='error'&&catalogState!=='offline')return Promise.resolve({ok:true,books:catalogBooks,state:catalogState,error:null});
    const seq=++catalogVersion;
    const keepErrorView=background&&!catalogHadSuccess&&(catalogState==='error'||catalogState==='offline');
    if(!keepErrorView){catalogState=catalogHadSuccess?'refreshing':'loading';catalogError=null;emit('catalog');}
    catalogFlight=(async()=>{
      try{
        const result=await request('/api/catalog',{timeout:4500,cache:'no-cache'});
        if(seq!==catalogVersion)return {ok:false,books:catalogBooks,state:catalogState,error:catalogError};
        const books=Array.isArray(result?.books)?result.books:[];
        catalogBooks=books;catalogHadSuccess=true;catalogFailureCount=0;nextCatalogRetryAt=0;
        catalogDataVersion++;
        catalogState=books.length?'success':'empty';
        catalogError=null;
        emit('catalog');
        return {ok:true,books:catalogBooks,state:catalogState,error:null};
      }catch(error){
        if(seq!==catalogVersion)return {ok:false,books:catalogBooks,state:catalogState,error:catalogError};
        catalogError=error;
        catalogState=isOffline()?'offline':'error';
        catalogFailureCount++;
        nextCatalogRetryAt=Date.now()+Math.min(15000,800*2**Math.min(Math.max(catalogFailureCount-1,0),4));
        emit('catalog');
        scheduleAutoRetry();
        return {ok:false,books:catalogBooks,state:catalogState,error};
      }
    })().finally(()=>{catalogFlight=null;});
    return catalogFlight;
  }

  function loadSession({force=false,background=false}={}){
    if(sessionFlight)return sessionFlight;
    if(sessionResolved&&!force&&!sessionError)return Promise.resolve({ok:true,session:{user,google:googleConfigured,turnstile:{...turnstile}},state:sessionState,error:null});
    const seq=++sessionVersion;
    const previousSession=sessionResolved;
    const keepErrorView=background&&!previousSession&&(sessionState==='error'||sessionState==='offline');
    if(!keepErrorView){sessionState=previousSession?'refreshing':'loading';sessionError=null;emit('session');}
    sessionFlight=(async()=>{
      try{
        const session=await request('/api/session',{method:'POST',data:{},timeout:4500});
        if(seq!==sessionVersion)return {ok:false,session:null,state:sessionState,error:sessionError};
        user=session?.user||null;
        googleConfigured=session?.google===true;
        const ts=session?.turnstile&&typeof session.turnstile==='object'?session.turnstile:null;
        turnstile={
          enabled:ts?.enabled===true&&typeof ts.siteKey==='string'&&ts.siteKey.length>0,
          siteKey:ts?.enabled===true&&typeof ts.siteKey==='string'?ts.siteKey:"",
          protectPayment:ts?.enabled===true&&ts.protectPayment===true
        };
        connected=true;sessionResolved=true;sessionSettled=true;sessionError=null;sessionState='success';
        sessionFailureCount=0;nextSessionRetryAt=0;
        const fresh=session&&typeof session.state==='object'&&session.state?session.state:{};
        for(const key of [...values.keys()])if(!Object.prototype.hasOwnProperty.call(fresh,key)&&!dirty.has(key))values.delete(key);
        for(const [key,value] of Object.entries(fresh))if(!dirty.has(key))values.set(key,String(value));
        if(user){
          for(const [key,entry] of pendingWrites){
            if(entry.op==='remove'){values.delete(key);dirty.set(key,null);}
            else{values.set(key,entry.value);dirty.set(key,entry.value);}
          }
          if(dirty.size)schedule();
        }
        pendingWrites.clear();
        emit('session');
        return {ok:true,session:{user,google:googleConfigured,turnstile:{...turnstile}},state:sessionState,error:null};
      }catch(error){
        if(seq!==sessionVersion)return {ok:false,session:null,state:sessionState,error:sessionError};
        sessionSettled=true;
        sessionError=error;
        connected=false;
        sessionState=isOffline()?'offline':'error';
        sessionFailureCount++;
        nextSessionRetryAt=Date.now()+Math.min(15000,800*2**Math.min(Math.max(sessionFailureCount-1,0),4));
        emit('session');
        scheduleAutoRetry();
        return {ok:false,session:null,state:sessionState,error};
      }
    })().finally(()=>{sessionFlight=null;});
    return sessionFlight;
  }

  const initialCatalogPromise=loadCatalog();
  const initialSessionPromise=loadSession();
  const ready=Promise.all([initialCatalogPromise,initialSessionPromise]).then(()=>undefined);

  window.addEventListener('online',()=>{
    clearTimeout(autoRetryTimer);autoRetryTimer=null;
    if(sessionState==='error'||sessionState==='offline')void loadSession({force:true,background:true});
    if(catalogState==='error'||catalogState==='offline')void loadCatalog({force:true,background:true});
  });
  window.addEventListener('offline',()=>{
    if(!sessionResolved)sessionState='offline';
    if(!catalogHadSuccess)catalogState='offline';
    emit('connectivity');
  });
  window.addEventListener('pagehide',()=>{void flush().catch(()=>{});});
  if(dirty.size)schedule();

  const client={
    get user(){return user;},
    get connected(){return connected;},
    get accountAvailable(){return connected;},
    get googleConfigured(){return googleConfigured;},
    get turnstileEnabled(){return turnstile.enabled;},
    get turnstileSiteKey(){return turnstile.siteKey;},
    get turnstileProtectPayment(){return turnstile.enabled&&turnstile.protectPayment;},
    get books(){return catalogBooks;},
    get catalogAvailable(){return catalogHadSuccess;},
    get catalogLoaded(){return catalogHadSuccess;},
    get catalogState(){return catalogState;},
    get catalogError(){return catalogError;},
    get catalogVersion(){return catalogVersion;},
    get catalogDataVersion(){return catalogDataVersion;},
    get sessionState(){return sessionState;},
    get sessionResolved(){return sessionResolved;},
    get sessionSettled(){return sessionSettled;},
    get sessionError(){return sessionError;},
    get sessionVersion(){return sessionVersion;},
    get sessionPromise(){return sessionFlight||initialSessionPromise;},
    get catalogPromise(){return catalogFlight||initialCatalogPromise;},
    get ready(){return ready;},
    storage,
    request,
    flush,
    loadCatalog,
    loadSession,
    async signIn(email,password,register=false,remember=true,turnstileToken=''){return request('/api/auth/'+(register?'register':'login'),{method:'POST',data:{email,password,remember:remember!==false,...(turnstileToken?{turnstileToken}:{})}});},
    async signUp({firstName='',lastName='',email='',password='',remember=true,turnstileToken=''}={}){return request('/api/auth/register',{method:'POST',data:{firstName,lastName,email,password,remember:remember!==false,...(turnstileToken?{turnstileToken}:{})}});},
    async signOut(){await flush();await request('/api/auth/logout',{method:'POST',data:{}});closed=true;clearTimeout(timer);clearTimeout(autoRetryTimer);autoRetryTimer=null;user=null;connected=true;sessionResolved=true;sessionSettled=true;sessionState='success';values.clear();dirty.clear();pendingWrites.clear();},
    async getSubscription(){return request('/api/subscription');},
    async createSubscriptionOrder(data={}){return request('/api/subscription/orders',{method:'POST',data,timeout:70000});},
    async getSubscriptionOrder(orderId){return request('/api/subscription/orders/'+encodeURIComponent(orderId),{timeout:10000});}
  };
  if(!progressive)await ready;
  return client;
}
