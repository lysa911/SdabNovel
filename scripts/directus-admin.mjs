// Admin-only helper. Use a temporary setup token or log in with a dedicated setup account.
export async function adminClient({url=process.env.DIRECTUS_URL||'http://127.0.0.1:8055',token=process.env.DIRECTUS_SETUP_TOKEN,email=process.env.DIRECTUS_ADMIN_EMAIL,password=process.env.DIRECTUS_ADMIN_PASSWORD}={}){
  const base=new URL(url);
  if(base.protocol!=='https:'&&!(base.protocol==='http:'&&['localhost','127.0.0.1','directus'].includes(base.hostname)))throw Error('Use an HTTPS Directus endpoint');
  async function call(path,{method='GET',data,form}={}){
    const r=await fetch(base.href.replace(/\/$/,'')+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})},body:form|| (data?JSON.stringify(data):undefined),redirect:'error',signal:AbortSignal.timeout(form?600000:30000)});
    const result=await r.json().catch(()=>null);
    if(!r.ok)throw Object.assign(Error(method+' '+path+' failed ('+r.status+'): '+(result?.errors?.[0]?.message||'Request rejected')),{status:r.status});
    return result?.data;
  }
  if(!token){if(!email||!password)throw Error('Set DIRECTUS_SETUP_TOKEN or DIRECTUS_ADMIN_EMAIL and DIRECTUS_ADMIN_PASSWORD');token=(await call('/auth/login',{method:'POST',data:{email,password}})).access_token;}
  return call;
}
