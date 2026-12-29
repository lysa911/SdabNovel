import { adminClient } from './directus-admin.mjs';
import { pathToFileURL } from 'node:url';

const field=(field,type,ui,schema={},meta={})=>({field,type,schema,meta:{interface:ui,...meta}});
const status=()=>field('status','string','select-dropdown',{default_value:'draft',is_nullable:false},{required:true,options:{choices:[{text:'Draft',value:'draft'},{text:'Published',value:'published'},{text:'Archived',value:'archived'}]}});
const file=name=>field(name,'uuid','file',{is_nullable:true},{special:['file'],note:'Select an uploaded file. Keep the Files public role disabled.'});
const price=(name,defaultValue,nullable)=>field(name,'integer','input',{default_value:defaultValue,is_nullable:nullable},{required:!nullable,note:'Integer coins. Zero = free. Blank whole-novel price = no bundle.'});
export const collections=[
  {collection:'sdab_novels',schema:{},meta:{icon:'menu_book',note:'Licensed novels. Slugs are permanent once published.',display_template:'{{title}}'},fields:[
    field('slug','string','input',{is_nullable:false,is_unique:true,max_length:140},{required:true,note:'Permanent lowercase URL slug, e.g. my-novel.'}),
    field('title','string','input',{is_nullable:false,max_length:200},{required:true}),
    field('author','string','input',{is_nullable:false,max_length:200},{required:true}),
    field('description','text','input-multiline'),field('tags','json','tags'),field('color','string','input',{default_value:'#685443',max_length:7}),
    file('cover'),price('book_price',null,true),status()
  ]},
  {collection:'sdab_chapters',schema:{},meta:{icon:'headphones',note:'Upload licensed audio; publish consecutive chapters starting at 1. Never reuse a published number.',display_template:'{{number}} — {{title}}'},fields:[
    field('novel','integer','select-dropdown-m2o',{is_nullable:false},{required:true,special:['m2o'],options:{template:'{{title}}'}}),
    field('number','integer','input',{is_nullable:false},{required:true,note:'Permanent consecutive chapter number, starting at 1.'}),
    field('title','string','input',{is_nullable:false,max_length:200},{required:true}),
    field('duration','float','input',{is_nullable:false},{required:true,note:'Audio length in seconds.'}),
    price('price',10,false),file('audio'),field('has_text','boolean','boolean',{default_value:false,is_nullable:false},{note:'Enable when a transcript is provided.'}),field('transcript','text','input-multiline'),status()
  ]}
];
export async function provision(call){
  const existing=await call('/collections');
  for(const model of collections){
    if(!existing.some(c=>c.collection===model.collection))await call('/collections',{method:'POST',data:model});
    else{
      const fields=await call('/fields/'+model.collection);
      for(const f of model.fields)if(!fields.some(x=>x.field===f.field))await call('/fields/'+model.collection,{method:'POST',data:f});
    }
  }
  const relations=await call('/relations');
  for(const [collection,field,related_collection,on_delete] of [['sdab_novels','cover','directus_files','SET NULL'],['sdab_chapters','audio','directus_files','SET NULL'],['sdab_chapters','novel','sdab_novels','RESTRICT']]){
    if(!relations.some(r=>r.collection===collection&&r.field===field))await call('/relations',{method:'POST',data:{collection,field,related_collection,schema:{on_delete},meta:{many_collection:collection,many_field:field,one_collection:related_collection}}});
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  await provision(await adminClient());
  console.log('Directus collections ready. Create the read-only API policy/service token as documented in README.');
}
