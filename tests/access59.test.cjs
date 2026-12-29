const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),vm=require('node:vm'),fs=require('node:fs');
const {env}=require('./server-fixture.cjs');
const M=require('../frontend/js/model.js');
function setup(){
 const {c}=env();
 const people=[['id','first','last'],['ref-test','Robin','Test']],manual=[['id','first','last'],['manual:123','Lou','Test']];
 const auth=fs.readFileSync(__dirname+'/../backend/Auth.gs','utf8');
 vm.runInContext(auth.slice(auth.indexOf('function integrationPeople_'),auth.indexOf('function runnerHandoff_')),c);
 const ticket=crypto.randomUUID()+crypto.randomUUID(),grant=[c.digest_(ticket),'r1',2027,Date.now()+89000,Date.now()+3600000,'','','referent','ref-test'];
 const sheet=x=>({getDataRange:()=>({getValues:()=>x}),getRange:(i,j)=>({setValue:v=>x[i-1][j-1]=v})});
 c.SpreadsheetApp={flush(){}};
 c.runnerDb_=()=>({getSheetByName:n=>n==='BG_VEHICULES_ADMIN'?sheet([[],grant]):sheet(people)});
 c.db_=()=>({getSheetByName:()=>sheet(manual)});
 c.put_('Operations',{id:'settings:service',production:true,epoch:'fiction'});
 function connect(role,id){const {token}=c.login_({code:role+'-test'});c.identity_(c.session_(token,false),{personId:id});return token}
 const admin=connect('admin','ref-test'),controller=connect('controller','manual:123');
 const call=(task,options={})=>c.consoleAdmin_({token:admin,edition:'2027',production:true,modeEpoch:'fiction',task,...options});
 return {c,ticket,grant,people,manual,admin,controller,call};
}
test('Référent nominatif, droits limités et révocation du ticket Runner',()=>{
 const {c,ticket,grant,controller,call}=setup();
 const access=c.enterFromRunner_(ticket),{token}=access;
 assert.equal(access.name,'Robin Test');assert.equal(access.role,'referent');
 assert.throws(()=>c.enterFromRunner_(ticket));
 const api=(action,p={})=>c.rpc({action,token,production:true,modeEpoch:'fiction',...p});
 for(const action of ['deleteDraft','deletePhoto','deleteControl','amendment','setServiceMode','identity','editions','adminConsole'])assert.equal(api(action).ok,false);
 assert.equal(api('adminList',{archived:true}).ok,false);
 assert.throws(()=>call('access',{token}));assert.throws(()=>call('removeController',{token}));
 const vehicle={type:'Voiture',plate:'AB123AB',brand:'Auto',model:'Fictive',color:'Bleu'};
 const r=c.create_(c.session_(controller),{id:'dossier-fictif',kind:'pickup',edition:'2027',data:M.newData('pickup',vehicle)});
 assert.equal(api('adminList').data.length,1);assert.equal(api('read',{id:r.id}).ok,true);
 const args={id:r.id,revision:r.revision,op:crypto.randomUUID()};
 assert.equal(api('takeover',args).ok,false);assert.equal(api('archiveControl',args).ok,false);
 r.lastActivityAt='2020-01-01T00:00:00Z';c.put_('Records',r);
 assert.equal(api('archiveControl',args).ok,true);assert.equal(c.get_('Records',r.id).archivedBy,'Robin Test');
 assert.equal(api('read',{id:r.id}).ok,false);
 assert.equal(api('create',{id:'nouveau-test',kind:'pickup',edition:'2027',data:M.newData('pickup',vehicle)}).ok,true);
 grant[6]=true;assert.equal(api('adminList').ok,false);
});
test('Un nom absent ou un rôle inconnu ne donne jamais les droits admin',()=>{
 const {c,ticket,grant}=setup();grant[8]='absent';assert.throws(()=>c.enterFromRunner_(ticket));
 grant[7]='inconnu';assert.throws(()=>c.enterFromRunner_(ticket));
 grant[7]='';assert.throws(()=>c.enterFromRunner_(ticket));
 grant[8]='';assert.equal(c.enterFromRunner_(ticket).role,'admin');
});
test('Répertoire indépendant des fiches Runner, contrôles de concurrence et fermeture ciblée',()=>{
 const {c,admin,controller,call,people}=setup();
 const list=()=>call('access').directory;
 const lou=list().find(x=>x.first==='Lou');
 const edit={confirm:true,ref:lou.ref,version:lou.version,first:'Léa',last:'Test'};
 assert.throws(()=>call('renameController',{...edit,token:controller}));
 assert.throws(()=>call('renameController',{...edit,first:'ROBIN'}));
 assert.throws(()=>call('renameController',{...edit,first:'=TEST'}));
 assert.throws(()=>call('removeController',{...edit,confirm:false}));
 assert.equal(call('renameController',edit).closed,1);
 assert.throws(()=>c.session_(controller));assert.equal(c.session_(admin).role,'admin');
 assert.equal(list().find(x=>x.ref===lou.ref).first,'Léa');
 assert.throws(()=>call('removeController',edit));
 for(const item of list())call('removeController',{confirm:true,ref:item.ref,version:item.version});
 assert.equal(list().length,0);assert.equal(people[1][1],'Robin');
 assert.equal(c.integrationPeople_('referent')[0].name,'Robin Test');
});
