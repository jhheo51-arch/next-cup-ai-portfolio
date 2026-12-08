"use strict";
(()=>{
  const $=id=>document.getElementById(id), node=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
  let model=null,records={},storageOK=false,busy=false;
  const asOf=()=> $('as-of').value===''?NaN:Number($('as-of').value);
  const percentage=(n,d)=>d?`${n}/${d}명 (${(n/d*100).toFixed(1)}%)`:'응답자 없음';
  function table(title,headers,rows){
    const wrap=node('div','');wrap.className='table-wrap';wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label',title+', 좁은 화면에서는 좌우로 이동');
    const table=document.createElement('table');table.append(node('caption',title));
    const head=table.createTHead().insertRow();headers.forEach(text=>{const th=node('th',text);th.scope='col';head.append(th);});
    const body=table.createTBody();rows.forEach(values=>{const tr=body.insertRow();values.forEach(value=>tr.insertCell().textContent=value);});wrap.append(table);return wrap;
  }
  function read(){
    try{records=model.load(localStorage);storageOK=true;}
    catch{storageOK=false;$('action-status').textContent='저장 기록을 읽지 못했습니다. 기존 기록을 보호하기 위해 입력을 중단합니다. 브라우저 저장 설정이나 기록을 확인하세요.';}
  }
  function controls(){
    const disabled=!storageOK||busy;
    for(const id of ['customer','visit-code','visit-day','record-visit','confirm-observation','as-of'])$(id).disabled=disabled;
  }
  function render(){
    controls();
    if(!storageOK){$('metrics').textContent='저장 기록 조회 실패. 집계를 표시할 수 없습니다.';$('customer-rows').replaceChildren();$('row-count').textContent='';return;}
    let data;
    try{data=model.snapshot(asOf(),records);}
    catch(error){$('action-status').textContent=error.message;$('metrics').textContent='유효한 조회 기준일을 입력하세요.';$('customer-rows').replaceChildren();$('row-count').textContent='';$('record-visit').disabled=true;$('confirm-observation').disabled=true;return;}
    $('visit-day').max=String(asOf());
    const metricRows=[
      ['최초 비교 고객',...data.groups.map(g=>g.total+'명')],
      ['첫 7일 재조회 / 누적 확인',...data.groups.map(g=>percentage(g.revisits,g.total))],
      ['첫 14일 모의 방문 / 누적 확인',...data.groups.map(g=>percentage(g.visits,g.total))],
      ['7일째 설문 방문 의향',...data.groups.map(g=>percentage(g.positive,g.respondents))],
      ['설문 미응답 / 설문 관찰 전',...data.groups.map(g=>`${g.unanswered}명 / ${g.surveyPending}명`)],
      ['14일 관찰 완료 / 관찰 중',...data.groups.map(g=>`${g.complete}명 / ${g.observing}명`)],
      ['최종 14일 모의 방문율',...data.groups.map(g=>g.finalVisitRate===null?'미확정':percentage(g.visits,g.total))]
    ];
    $('metrics').replaceChildren(table(`${asOf()}일째까지 확인한 기록`,['비교 지표','알림 수신','알림 미수신'],metricRows));
    const current=data.rows.find(r=>r.id===$('customer').value);
    $('sample-code').textContent=model.codeFor(current.id);
    $('customer-context').textContent=`최초 알림 ${current.group} / 방문 의향 ${current.intent} / 마지막 관찰 ${current.observed}일째`;
    const filtered=data.rows.filter(row=>{
      switch($('row-filter').value){
        case'observing':return !row.complete;
        case'intent-no-visit':return row.intent==='있음'&&!row.inWindow;
        case'visit-no-response':return row.intent==='미응답'&&row.inWindow;
        case'visited':return row.inWindow;
        default:return true;
      }
    });
    $('row-count').textContent=`전체 ${data.rows.length}명 중 ${filtered.length}명 표시`;
    $('customer-rows').replaceChildren(table('고객별 재조회, 설문과 모의 방문',['고객','최초 알림','첫 7일 재조회','7일째 방문 의향','모의 방문','마지막 관찰','14일 관찰 상태'],filtered.map(r=>[
      r.id,r.group,r.revisited?`확인 (${r.queried.join(', ')}일째)`:r.observed>=7?'기간 내 재조회 없음':'재조회 미확인 (관찰 중)',r.intent,
      r.visitStatus+(r.visit?` / ${r.visit.day}일째`:''),r.observed+'일째',r.complete?'관찰 완료':'관찰 중'
    ])));
  }
  async function save(kind){
    if(busy||!storageOK||!model)return;
    const draft={id:$('customer').value,code:$('visit-code').value,day:$('visit-day').value===''?NaN:Number($('visit-day').value),asOf:asOf()};
    busy=true;controls();
    try{
      if(!navigator.locks)throw Error('중복 입력 방지를 지원하는 최신 브라우저에서 열어주세요.');
      await navigator.locks.request('next-cup-mock-visit',()=>{
        const fresh=model.load(localStorage);
        const result=kind==='visit'?model.recordVisit({...draft,records:fresh}):model.confirmObservation(draft.id,draft.asOf,fresh);
        if(result.duplicate){$('action-status').textContent=`이미 기록된 고객입니다. ${result.record.visit.day}일째 최초 방문을 유지했습니다. 방문 고객 수는 늘지 않습니다.`;return;}
        if(result.unchanged){$('action-status').textContent='이미 해당 시점까지 관찰한 고객입니다. 기존 기록을 유지했습니다.';return;}
        localStorage.setItem(model.key(draft.id),JSON.stringify(result.record));
        $('action-status').textContent=kind==='visit'?`${draft.id}의 ${draft.day}일째 모의 방문을 저장했습니다. ${draft.day>=14?'첫 14일 기간 밖이므로 해당 방문율에는 포함하지 않습니다.':'첫 14일 모의 방문 고객은 한 명으로 집계합니다.'}`:`${draft.id}의 관찰을 ${draft.asOf}일째까지 확인했습니다. 방문 수는 변경하지 않았습니다.`;
      });
    }catch(error){$('action-status').textContent='저장하지 못했습니다. 입력을 유지했습니다. '+error.message;}
    finally{busy=false;read();render();}
  }
  $('visit-form').onsubmit=event=>{event.preventDefault();save('visit');};
  $('confirm-observation').onclick=()=>save('observation');
  $('customer').onchange=()=>{$('visit-code').value='';$('action-status').textContent='';render();};
  $('as-of').onchange=()=>{$('action-status').textContent='';render();};
  $('row-filter').onchange=render;
  window.addEventListener('storage',e=>{if(model&&(!e.key||e.key.startsWith(NextCupVisit.prefix))){read();render();}});
  async function init(){
    $('load-status').textContent='가상 비교 자료를 불러오는 중입니다.';$('retry').hidden=true;$('board').hidden=true;
    try{
      const response=await fetch('/api/crm/dashboard',{signal:AbortSignal.timeout(10000)});
      if(!response.ok)throw Error('가상 비교 자료 조회 실패');
      const data=await response.json();model=NextCupVisit.createModel(data.notificationComparison?.customers);
      $('customer').replaceChildren(...model.customers.map(c=>Object.assign(node('option',`${c.id} / 알림 ${c.group}`),{value:c.id})));
      read();render();$('board').hidden=false;$('load-status').textContent='기존 가상 비교 고객 24명을 불러왔습니다. 방문 기록은 이 브라우저에 저장됩니다.';
    }catch{$('load-status').textContent='비교 자료를 불러오지 못했습니다. 0명으로 집계하지 않습니다. 서버 연결을 확인하고 다시 시도하세요.';$('retry').hidden=false;}
  }
  $('retry').onclick=init;init();
})();
