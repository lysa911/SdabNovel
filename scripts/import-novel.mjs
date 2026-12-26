import { readdir, readFile, stat } from 'node:fs/promises';
import { openAsBlob } from 'node:fs';
import { resolve, extname, basename } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { adminClient } from './directus-admin.mjs';
const exec=promisify(execFile);
const types={'.mp3':'audio/mpeg','.m4a':'audio/mp4','.ogg':'audio/ogg','.wav':'audio/wav'};
export async function planImport(dir){
  const rows=[];
  for(const name of await readdir(dir)){
    const extension=extname(name).toLowerCase();
    if(!types[extension])continue;
    const match=/^(\d+)(?:[ ._-]+(.*))?$/.exec(basename(name,extname(name)));
    if(!match)throw Error('Audio filename must start with a chapter number: '+name);
    const number=Number(match[1]);if(!Number.isInteger(number)||number<1||number>10000)throw Error('Invalid chapter number: '+name);
    const audio=resolve(dir,name),info=await stat(audio);if(!info.isFile())throw Error('Not a file: '+name);
    const {stdout}=await exec('ffprobe',['-v','error','-select_streams','a:0','-show_entries','stream=codec_type:format=duration','-of','json',audio],{timeout:30000});
    const probe=JSON.parse(stdout),duration=Number(probe.format?.duration);if(!probe.streams?.some(s=>s.codec_type==='audio')||!Number.isFinite(duration)||duration<=0||duration>86400)throw Error('Invalid audio: '+name);
    const transcriptPath=resolve(dir,basename(name,extname(name))+'.txt');
    let transcript=null;try{const info=await stat(transcriptPath);if(info.size>1024*1024)throw Error('Transcript too large: '+name);transcript=await readFile(transcriptPath,'utf8');}catch(e){if(e.code!=='ENOENT')throw e;}
    const title=match[2]?.trim()||'Chapter '+number;if(title.length>200)throw Error('Chapter title too long: '+name);
    rows.push({number,title,duration,audio,name,type:types[extension],transcript});
  }
  rows.sort((a,b)=>a.number-b.number);
  if(!rows.length||new Set(rows.map(x=>x.number)).size!==rows.length)throw Error('No audio or duplicate numbers');
  return rows;
}
export async function importNovel(call,slug,rows,price){
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||slug==='lantern-at-dawn'||!Number.isInteger(price)||price<0||price>100000000)throw Error('Invalid slug or price');
  const query=new URLSearchParams({'filter[slug][_eq]':slug,fields:'id,slug',limit:'2'});
  const novels=await call('/items/sdab_novels?'+query);
  if(novels.length!==1)throw Error('Create the novel in Directus first');
  const novel=novels[0].id;
  const existing=new Set();
  for(let offset=0;;offset+=250){
    const q=new URLSearchParams({'filter[novel][_eq]':String(novel),fields:'number',limit:'250',offset:String(offset),sort:'id'});
    const page=await call('/items/sdab_chapters?'+q);for(const c of page)existing.add(c.number);if(page.length<250)break;
  }
  for(const row of rows)if(existing.has(row.number))throw Error('Chapter '+row.number+' already exists. Import only new chapters.');
  for(const row of rows){
    const form=new FormData();form.set('title',slug+' — '+row.title);form.set('file',await openAsBlob(row.audio,{type:row.type}),row.name);
    const upload=await call('/files',{method:'POST',form});
    try{await call('/items/sdab_chapters',{method:'POST',data:{novel,number:row.number,title:row.title,duration:row.duration,price,audio:upload.id,has_text:!!row.transcript,transcript:row.transcript,status:'draft'}});}
    catch(e){console.error('Upload was saved as file ID '+upload.id+' but chapter creation failed; review in Directus.');throw e;}
    console.log('Draft chapter '+row.number+' uploaded');
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [slug,dir,rawPrice]=process.argv.slice(2);
  if(!slug||!dir||rawPrice===undefined||!/^\d+$/.test(rawPrice))throw Error('Usage: npm run cms:import -- novel-slug ./audio 10');
  await importNovel(await adminClient(),slug,await planImport(resolve(dir)),Number(rawPrice));
  console.log('Review drafts and publish in Directus Data Studio.');
}
