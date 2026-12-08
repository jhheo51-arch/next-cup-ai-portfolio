const test=require('node:test'),assert=require('node:assert/strict');
const {notificationComparison}=require('../app/notification-comparison.cjs');
const {createModel,prefix}=require('../app/public/visit-core.js');
const {createApp}=require('../app/server.cjs');
const http=require('node:http');
// OS-assigned test ports can be on fetch's browser-style blocked-port list.
const get=url=>new Promise((resolve,reject)=>{
  http.get(url,response=>{let body='';response.setEncoding('utf8');response.on('data',chunk=>body+=chunk);response.on('end',()=>resolve({status:response.statusCode,body}));response.on('error',reject);}).on('error',reject);
});
const fixture=notificationComparison().customers;
const model=createModel(fixture);
const visit=(id='CUP-01',day=6,records={},asOf=14)=>model.recordVisit({id,day,asOf,code:model.codeFor(id),records});
const rows=records=>model.snapshot(14,records).rows;
test('최초 수신군 12명과 미수신군 12명 및 7일 재조회 집계를 유지한다',()=>{
  const before=JSON.stringify(fixture),data=model.snapshot(14);
  assert.equal(data.rows.length,24);assert.deepEqual(data.groups.map(g=>g.total),[12,12]);
  assert.deepEqual(data.groups.map(g=>g.revisits),[7,3]);
  assert.deepEqual(data.groups.map(g=>[g.positive,g.respondents]),[[7,10],[4,10]]);
  assert.deepEqual(data.groups.map(g=>g.observing),[2,1]);
  visit();assert.equal(JSON.stringify(fixture),before);
});
test('같은 고객의 반복 코드 입력은 최초 방문일과 기록 시각을 바꾸지 않는다',()=>{
  const first=visit().record,records={'CUP-01':first},again=visit('CUP-01',9,records);
  assert.equal(again.duplicate,true);assert.deepEqual(again.record,first);
  assert.equal(model.snapshot(14,records).groups[0].visits,1);
  const second=visit('CUP-03').record;
  assert.deepEqual(model.snapshot(14,{...records,'CUP-03':second}).groups.map(g=>g.visits),[1,1]);
});
test('다른 고객, 다른 메뉴, 빈 코드와 미래 또는 잘못된 날짜를 거부한다',()=>{
  for(const code of ['',model.codeFor('CUP-02'),'NC-BERRY-CUP-01'])assert.throws(()=>model.recordVisit({id:'CUP-01',code,day:6,asOf:14}),/코드/);
  for(const day of [-1,1.5,31,NaN,15])assert.throws(()=>visit('CUP-01',day),/방문일/);
  assert.throws(()=>visit('CUP-99'),/가상 고객/);
  assert.throws(()=>model.snapshot(NaN),/조회 기준일/);
});
test('출시일과 13일째는 포함하고 14일째부터 기간 밖 방문으로 남긴다',()=>{
  for(const day of [0,13])assert.equal(rows({'CUP-01':visit('CUP-01',day).record})[0].inWindow,true);
  const record=visit('CUP-01',14).record,data=model.snapshot(14,{'CUP-01':record});
  assert.equal(data.rows[0].visit.day,14);assert.equal(data.rows[0].inWindow,false);
  assert.equal(data.rows[0].visitStatus,'기간 밖 모의 방문');assert.equal(data.groups[0].visits,0);
});
test('조회 기준일 이후 방문과 설문은 보이지 않는다',()=>{
  const record=visit('CUP-01',9).record,data=model.snapshot(3,{'CUP-01':record});
  assert.equal(data.rows[0].visit,null);assert.equal(data.rows[0].intent,'설문 관찰 전');
  assert.ok(data.groups.every(g=>g.respondents===0&&g.intentRate===null&&g.finalVisitRate===null));
  assert.ok(data.rows.every(r=>r.queried.every(d=>d<=3)));
  assert.equal(model.snapshot(9,{'CUP-01':record}).rows[0].inWindow,true);
});
test('방문 의향, 미응답 방문, 관찰 중 상태는 독립적으로 표시한다',()=>{
  let data=model.snapshot(14);
  assert.equal(data.rows[0].intent,'있음');assert.equal(data.rows[0].visitStatus,'기간 내 방문 미확인');
  const records={'CUP-10':visit('CUP-10').record,'CUP-08':visit('CUP-08').record};
  data=model.snapshot(14,records);
  const noResponse=data.rows.find(r=>r.id==='CUP-10'),observing=data.rows.find(r=>r.id==='CUP-08');
  assert.equal(noResponse.intent,'미응답');assert.equal(noResponse.inWindow,true);
  assert.equal(observing.inWindow,true);assert.equal(observing.complete,false);assert.equal(observing.observed,10);
  assert.equal(data.rows.find(r=>r.id==='CUP-22').intent,'설문 관찰 전');
});
test('관찰만 확인해도 방문 수는 늘지 않고 그룹 전원 완료 때만 최종 비율을 확정한다',()=>{
  const records={'CUP-01':visit().record};
  for(const id of ['CUP-08','CUP-15','CUP-22'])records[id]=model.confirmObservation(id,14,records).record;
  const data=model.snapshot(14,records);
  assert.deepEqual(data.groups.map(g=>g.visits),[1,0]);
  assert.deepEqual(data.groups.map(g=>g.observing),[0,0]);
  assert.deepEqual(data.groups.map(g=>g.finalVisitRate),[1/12,0]);
  assert.equal(model.confirmObservation('CUP-08',7,records).unchanged,true);
  assert.equal(records['CUP-08'].visit,null);
});
test('관찰 갱신은 이미 저장한 최초 방문을 보존한다',()=>{
  const first=visit('CUP-08',6).record;
  const next=model.confirmObservation('CUP-08',14,{'CUP-08':first});
  assert.deepEqual(next.record.visit,first.visit);assert.equal(next.record.observedThrough,14);
});
test('브라우저 저장 형식을 다시 읽어 같은 수치를 복원하고 손상 기록을 거부한다',()=>{
  const record=visit().record;
  const storage={length:1,key:()=>model.key('CUP-01'),getItem:()=>JSON.stringify(record)};
  const state=model.load(storage);assert.deepEqual(state,{'CUP-01':record});
  assert.equal(model.snapshot(14,state).groups[0].visits,1);
  assert.throws(()=>model.load({...storage,getItem:()=>'{broken'}));
  assert.throws(()=>model.load({...storage,getItem:()=>JSON.stringify({...record,observedThrough:2})}));
  assert.throws(()=>model.load({...storage,key:()=>prefix+'CUP-99'}));
  assert.throws(()=>createModel(fixture.slice(1)));
});
test('새 화면과 자산, 기존 24명 API를 로컬 서버에서 제공한다',async()=>{
  const app=createApp({dbPath:':memory:',aiOverride:{configured:false}});
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+app.server.address().port;
  try{
    for(const path of ['/visit.html','/visit.css','/visit-core.js','/visit-ui.js']){
      const response=await get(base+path);assert.equal(response.status,200);assert.ok(response.body.length);
    }
    const data=JSON.parse((await get(base+'/api/crm/dashboard')).body);assert.equal(data.notificationComparison.customers.length,24);
    assert.match((await get(base+'/')).body,/href="\/visit.html"/);
  }finally{await app.close();}
});
