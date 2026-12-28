const fs=require('node:fs');const vm=require('node:vm');const crypto=require('node:crypto');
function env(){const rows=Object.fromEntries(['Records','Photos','Sessions','Audit','Operations','Editions','Amendments'].map(k=>[k,new Map()]));const properties=new Map([['ACTIVE_EDITION','2027'],['PEPPER','test-only-pepper'],['AUTH_EPOCH','1']]);const c={console,Date,JSON,Math,Number,String,Object,Array,Set,Map,Error,Utilities:{getUuid:()=>crypto.randomUUID(),DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},computeDigest:(_,x)=>[...crypto.createHash('sha256').update(x).digest()]},CacheService:{getScriptCache:()=>({get:k=>cache.get(k)||null,put:(k,v)=>cache.set(k,v),remove:k=>cache.delete(k)})}};const cache=new Map();vm.createContext(c);for(const f of ['Model','Store','Auth','Records','Photos','Api'])vm.runInContext(fs.readFileSync(__dirname+'/../backend/'+f+'.gs','utf8'),c);c.props_=()=>({getProperty:k=>properties.get(k)||null,setProperty:(k,v)=>properties.set(k,v)});c.rows_=t=>[...rows[t].values()].map(x=>JSON.parse(JSON.stringify(x)));c.get_=(t,id)=>{const x=rows[t].get(id);return x?JSON.parse(JSON.stringify(x)):null};c.put_=(t,o)=>{rows[t].set(o.id,JSON.parse(JSON.stringify(o)));return o};c.lock_=f=>f();const controllerNames=[],files=new Map();
c.controllerNamesSheet_=()=>({appendRow:r=>controllerNames.push(r)});
c.Utilities.base64Decode=data=>Buffer.from(data,'base64');
c.Utilities.base64Encode=bytes=>Buffer.from(bytes).toString('base64');
c.Utilities.newBlob=(bytes,type,name)=>({getBytes:()=>bytes,name,type});
c.DriveApp={getFileById:id=>files.get(id)};
c.vehicleFolder_=()=>({getId:()=>'fiction',getFilesByName:name=>({hasNext:()=>files.has(name),next:()=>files.get(name)}),createFile:blob=>{
 const file={getId:()=>blob.name,getBlob:()=>blob,isTrashed:()=>false,getMimeType:()=>blob.type,getSize:()=>blob.getBytes().length};
 files.set(blob.name,file);return file;
}});
c.integrationPeople_=()=>[{id:'ref-test',first:'Test',last:'Recette',name:'Test Recette'}];properties.set('CODE_controller',c.hashCode_('controller-test','controller'));properties.set('CODE_admin',c.hashCode_('admin-test','admin'));return {c,rows,properties,s:{name:'Camille Test',role:'controller'},admin:{name:'Alex Admin',role:'admin'}}}
module.exports={env};
