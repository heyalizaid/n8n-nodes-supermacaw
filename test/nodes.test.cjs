const {test} = require('node:test');
const assert = require('node:assert/strict');
const {SuperMacawTrigger} = require('../dist/nodes/SuperMacaw/SuperMacawTrigger.node.js');
const {SuperMacaw} = require('../dist/nodes/SuperMacaw/SuperMacaw.node.js');
const {SuperMacawApi} = require('../dist/credentials/SuperMacawApi.credentials.js');
const memberId = '1234567890abcdef12345678';
const record = {id:memberId,name:'Taylor',createdAt:'2026-03-10T00:00:00Z',reviewVersion:1,customerId:'PRIVATE'};
function harness(args={}) {
  const state = {args,mode:'trigger',programId:'studio',rows:[record],data:{}};
  const ctx = {
    getNodeParameter: (name,i,fallback) => state.args[name] ?? fallback,
    getNode:()=>({name:'SuperMacaw',type:'superMacaw'}),
    getMode:()=>state.mode,getWorkflowStaticData:()=>state.data,
    getInputData:()=>[{json:{}}], continueOnFail:()=>false,
    helpers:{httpRequestWithAuthentication:async (credential,request)=>{
      assert.equal(credential,'superMacawApi');
      assert.equal(request.method,'POST');
      assert.equal(request.disableFollowRedirect,true);
      assert.match(request.url,/^https:\/\/api\.supermacaw\.com\/api\/v1\/tools\/[a-z_]+$/);
      const tool=request.url.split('/').at(-1);
      if (state.error) throw state.error;
      if (tool==='whoami') return {programId:state.programId};
      if (tool==='partners_get') return record;
      if (tool==='links_list') return {links:[{url:'https://example.org',testRef:'PRIVATE',ios:true}],expiresAt:state.expiry};
      const page=request.body.page;
      if (tool==='applications_list') assert.equal(request.body.status,'pending');
      return {page,pageSize:10,total:state.rows.length,records:state.rows.slice((page-1)*10,page*10)};
    }},
  };
  return {state,ctx,poll:()=>new SuperMacawTrigger().poll.call(ctx),execute:()=>new SuperMacaw().execute.call(ctx)};
}

test('credential is masked, tested against whoami and injected by the host',()=>{
  const auth=new SuperMacawApi();
  assert.equal(auth.properties[0].typeOptions.password,true);
  assert.equal(auth.authenticate.properties.headers.Authorization,'=Bearer {{$credentials.apiKey}}');
  assert.equal(auth.test.request.url,'https://api.supermacaw.com/api/v1/tools/whoami');
});

test('manual preview does not advance state, activation seeds and revisions fire once', async()=>{
  const {state,poll}=harness({event:'application'});
  state.mode='manual';
  assert.equal((await poll())[0][0].json.id,memberId+'-1');
  assert.deepEqual(state.data,{});
  state.mode='trigger';
  assert.equal(await poll(),null);
  state.rows[0]={...record,reviewVersion:2};
  assert.equal((await poll())[0][0].json.applicationId,memberId);
  assert.equal(await poll(),null);
  state.programId='other';
  state.rows[0]={...record,reviewVersion:3};
  assert.equal(await poll(),null);
  assert.doesNotMatch(JSON.stringify(state.data),/PRIVATE|Taylor/);
});

test('commission events keep minor units, reject duplicate alerts on status changes',async()=>{
  const {state,poll}=harness({event:'commission'});
  state.rows=[];
  assert.equal(await poll(),null);
  state.rows=[{...record,date:record.createdAt,earned:77,currency:'EUR',status:'pending'}];
  const [[{json}]]=await poll();
  assert.equal(json.earned,77);assert.equal(json.currency,'EUR');
  assert.doesNotMatch(JSON.stringify(json),/PRIVATE/);
  state.rows[0].status='approved';
  assert.equal(await poll(),null);
});

test('list pagination and single partner lookup preserve pairing and project fields',async()=>{
  const {state,execute}=harness({operation:'partners',limit:11});
  state.rows=Array.from({length:15},(_,i)=>({...record,id:String(i).padStart(24,'0')}));
  const [rows]=await execute();
  assert.equal(rows.length,11);assert.deepEqual(rows[10].pairedItem,{item:0});
  for(const operation of ['partner','links','commissions','applications']) {
    state.args={operation,memberId,limit:2};
    assert.doesNotMatch(JSON.stringify(await execute()),/PRIVATE/);
  }
  state.expiry='2000-01-01';
  state.args={operation:'links',memberId};
  await assert.rejects(execute(),/expired/);
});

test('errors stay private and failed polls cannot move the checkpoint',async()=>{
  const {state,poll,execute,ctx}=harness({operation:'partner',memberId,event:'application'});
  state.error={httpCode:403,message:'PRIVATE'};
  await assert.rejects(poll(),/read permissions/);assert.deepEqual(state.data,{});
  ctx.continueOnFail=()=>true;
  const output=JSON.stringify(await execute());
  assert.match(output,/read permissions/);assert.doesNotMatch(output,/PRIVATE/);
});
