import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const SLUG=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const fail=(message)=>Object.assign(new Error(message),{status:503});
const isPrice=n=>Number.isInteger(n)&&n>=0&&n<=100000000;
const clean=(s,max)=>typeof s==='string'&&s.trim()&&s.length<=max?s.trim():null;
const idOf=x=>typeof x==='object'&&x?x.id:x;

export function createCMS({url=process.env.DIRECTUS_URL,token=process.env.DIRECTUS_READ_TOKEN,ttl=30000}={}){
  if(!url&&!token)return null;
  if(!url||!token)throw Error('DIRECTUS_URL and DIRECTUS_READ_TOKEN are both required');
  const base=new URL(url);if(!['http:','https:'].includes(base.protocol)||base.username||base.password||base.search||base.hash)throw Error('Invalid Directus URL');
  const endpoint=path=>base.href.replace(/\/$/,'')+path;
  const request=(path,options={})=>fetch(endpoint(path),{...options,headers:{Authorization:'Bearer '+token,...options.headers},redirect:'error',signal:options.signal||AbortSignal.timeout(12000)});
  async function fetchList(collection,fields){
    const result=[];const limit=250;
    for(let offset=0;offset<=150000;offset+=limit){
      const query=new URLSearchParams({fields,limit:String(limit),offset:String(offset),sort:'id','filter[status][_eq]':'published'});
      const r=await request('/items/'+collection+'?'+query);
      if(!r.ok){const err=fail('Content service unavailable');err.httpStatus=r.status;throw err;}
      const {data}=await r.json();if(!Array.isArray(data))throw fail('Invalid content response');
      result.push(...data);if(data.length<limit)return result;
    }
    throw fail('Content limit reached');
  }
  async function list(collection,fields,optionalFields=''){
    if(!optionalFields)return fetchList(collection,fields);
    try{
      return await fetchList(collection,fields+','+optionalFields);
    }catch(err){
      // Older Directus schemas may not define optional Khmer metadata fields yet;
      // retry once with the stable base fields so publication keeps working.
      if(err?.httpStatus===400||err?.httpStatus===403)return fetchList(collection,fields);
      throw err;
    }
  }
  let cache=null,expires=0,flight=null,lastSuccessAt=0,lastError=null,generation=0;
  async function load(){
    const [novels,chapters]=await Promise.all([
      list('sdab_novels','id,slug,title,author,description,tags,color,cover,status','title_km,description_km,synopsis_km,tags_km'),
      list('sdab_chapters','id,novel,number,title,duration,price,audio,has_text,status','title_km')
    ]);
    const books=new Map(),media=new Map(),covers=new Map(),byId=new Map();
    for(const n of novels){
      if(n.status!=='published'||typeof n.slug!=='string'||!SLUG.test(n.slug)||n.slug.length>140||n.slug==='lantern-at-dawn'||!clean(n.title,200)||!clean(n.author,200)||books.has(n.slug))continue;
      const tags=Array.isArray(n.tags)?n.tags.map(t=>clean(t,60)).filter(Boolean).slice(0,12):[];
      const book={slug:n.slug,t:n.title.trim(),a:n.author.trim(),description:clean(n.description,10000)||'',tags:tags.length?tags:['Fiction'],c:/^#[a-f0-9]{6}$/i.test(n.color)?n.color:'#685443',chapters:[],coverUrl:UUID.test(idOf(n.cover))?'/api/covers/'+n.slug:null};
      const titleKm=clean(n.title_km??n.titleKm,200);
      const descriptionKm=clean(n.description_km??n.descriptionKm,10000);
      const synopsisKm=clean(n.synopsis_km??n.synopsisKm,10000);
      const rawTagsKm=n.tags_km??n.tagsKm;
      const tagsKm=Array.isArray(rawTagsKm)?rawTagsKm.map(t=>clean(t,60)).filter(Boolean).slice(0,12):[];
      if(titleKm)book.titleKm=titleKm;
      if(descriptionKm)book.descriptionKm=descriptionKm;
      if(synopsisKm)book.synopsisKm=synopsisKm;
      if(tagsKm.length)book.tagsKm=tagsKm;
      books.set(n.slug,book);byId.set(n.id,book);
      if(book.coverUrl)covers.set(n.slug,idOf(n.cover));
    }
    const grouped=new Map();
    for(const c of chapters){
      const book=byId.get(idOf(c.novel));if(!book||c.status!=='published'||!Number.isInteger(c.number)||c.number<1||c.number>10000||!clean(c.title,200)||!Number.isFinite(Number(c.duration))||Number(c.duration)<=0||Number(c.duration)>86400||!isPrice(c.price)||!UUID.test(idOf(c.audio)))continue;
      if(!grouped.has(book.slug))grouped.set(book.slug,[]);
      grouped.get(book.slug).push(c);
    }
    for(const book of books.values()){
      const rows=(grouped.get(book.slug)||[]).sort((a,b)=>a.number-b.number);
      // Only publish a contiguous chapter prefix, with immutable numbering.
      for(let i=0;i<rows.length;i++){
        const c=rows[i];if(c.number!==i+1||rows[i+1]?.number===c.number)break;
        const key=book.slug+'/'+c.number;const hasText=c.has_text===true;
        const chapter={no:c.number,title:c.title.trim(),duration:Number(c.duration),paid:c.price>0,audioUrl:'/api/media/'+key,hasText};
        const titleKm=clean(c.title_km??c.titleKm,200);
        if(titleKm)chapter.titleKm=titleKm;
        book.chapters.push(chapter);
        media.set(key,{asset:idOf(c.audio),chapterId:c.id,hasText});
      }
    }
    return {books,media,covers};
  }
  async function refresh(){
    if(cache&&Date.now()<expires)return cache;
    if(!flight){
      const gen=generation;
      const pending=load().then(x=>{
        if(gen===generation){cache=x;expires=Date.now()+ttl;lastSuccessAt=Date.now();lastError=null;}
        return x;
      }).catch(err=>{
        if(gen===generation){cache=null;expires=0;lastError=err?.message||'Content service unavailable';}
        throw fail('Content service unavailable. Try again shortly.');
      }).finally(()=>{if(flight===pending)flight=null;});
      flight=pending;
    }
    return flight;
  }
  function invalidate(){
    generation++;
    cache=null;expires=0;flight=null;
  }
  function status(){
    const now=Date.now();
    return {
      configured:true,
      warm:!!cache,
      stale:!!cache&&now>=expires,
      fresh:!!cache&&now<expires,
      ttl,
      lastSuccessAt:lastSuccessAt||null,
      lastError
    };
  }
  async function stream(req,res,id,kind){
    if(!UUID.test(id))throw fail('Invalid content file');
    const headers={'Accept-Encoding':'identity',...(req.headers.range?{Range:req.headers.range}:{})};
    const upstream=await request('/assets/'+id,{method:req.method,headers,signal:AbortSignal.timeout(300000)});
    const type=(upstream.headers.get('content-type')||'').split(';')[0];
    const allowed=kind==='cover'?['image/jpeg','image/png','image/webp','image/avif']:['audio/mpeg','audio/mp4','audio/x-m4a','audio/ogg','application/ogg','audio/wav','audio/x-wav','audio/wave'];
    if(upstream.status===416){const range=upstream.headers.get('content-range');await upstream.body?.cancel();res.writeHead(416,range?{'Content-Range':range}:{});return res.end();}
    if(![200,206].includes(upstream.status)||!allowed.includes(type)){await upstream.body?.cancel();throw fail('Content file unavailable');}
    const output={'Content-Type':type,'Cache-Control':kind==='cover'?'public, max-age=86400, stale-while-revalidate=604800':'private, no-store','Accept-Ranges':'bytes'};
    for(const h of ['content-length','content-range','etag'])if(upstream.headers.has(h))output[h]=upstream.headers.get(h);
    res.writeHead(upstream.status,output);
    if(req.method==='HEAD'||!upstream.body)return res.end();
    await pipeline(Readable.fromWeb(upstream.body),res).catch(()=>res.destroy());
  }
  async function transcript(item){
    if(!item.hasText)return null;
    const r=await request('/items/sdab_chapters/'+encodeURIComponent(item.chapterId)+'?fields=transcript,status');
    if(!r.ok)throw fail('Content service unavailable');
    const {data}=await r.json();return data?.status==='published'?clean(data.transcript,1024*1024):null;
  }
  return {refresh,invalidate,stream,transcript,status};
}
