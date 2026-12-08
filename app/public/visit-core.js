"use strict";
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.NextCupVisit=factory();})(typeof globalThis!=='undefined'?globalThis:this,()=>{
  const menuId='rice-launch-v1';
  const prefix='next-cup:mock-visit:v1:'+menuId+':';
  const partial={'CUP-08':10,'CUP-15':7,'CUP-22':5};
  const validDay=day=>Number.isInteger(day)&&day>=0&&day<=30;
  function createModel(input) {
    if(!Array.isArray(input)||input.length!==24||new Set(input.map(c=>c.id)).size!==24||input.some(c=>!/^CUP-\d{2}$/.test(c.id)||!['수신','미수신'].includes(c.group)||!Array.isArray(c.days)||!c.days.every(validDay)||![true,false,null].includes(c.intent))||['수신','미수신'].some(g=>input.filter(c=>c.group===g).length!==12))throw Error('24명 비교 자료의 형식이 올바르지 않습니다.');
    const customers=input.map(c=>({...c,days:[...c.days],lastObserved:partial[c.id]??14}));
    const find=id=>{const c=customers.find(c=>c.id===id);if(!c)throw Error('가상 고객을 선택하세요.');return c;};
    const codeFor=id=>'NC-RICE-'+find(id).id;
    function validate(record,id) {
      const c=find(id);
      if(!record||record.version!==1||record.menuId!==menuId||record.customerId!==id||!validDay(record.observedThrough)||record.observedThrough<c.lastObserved||typeof record.updatedAt!=='string'||!Number.isFinite(Date.parse(record.updatedAt)))throw Error('저장 기록 형식 오류');
      if(record.visit!==null&&(!record.visit||!validDay(record.visit.day)||record.visit.day>record.observedThrough||typeof record.visit.recordedAt!=='string'||!Number.isFinite(Date.parse(record.visit.recordedAt))))throw Error('방문 기록 형식 오류');
      return record;
    }
    function load(storage) {
      const records={};
      for(let i=0;i<storage.length;i++){
        const key=storage.key(i);if(!key?.startsWith(prefix))continue;
        const id=key.slice(prefix.length);
        records[id]=validate(JSON.parse(storage.getItem(key)),id);
      }
      return records;
    }
    function initial(id,records) {
      const c=find(id),record=records[id];
      return record?structuredClone(validate(record,id)):{version:1,menuId,customerId:id,observedThrough:c.lastObserved,visit:null,updatedAt:new Date().toISOString()};
    }
    function recordVisit({id,code,day,asOf,records={}}) {
      if(!validDay(asOf)||!validDay(day)||day>asOf)throw Error('방문일은 0~30일 사이이며 조회 기준일을 넘을 수 없습니다.');
      if(typeof code!=='string'||code.trim().toUpperCase()!==codeFor(id))throw Error('선택한 고객과 메뉴의 방문 코드를 확인하세요.');
      const record=initial(id,records);
      if(record.visit)return {duplicate:true,record};
      record.visit={day,recordedAt:new Date().toISOString()};
      record.observedThrough=Math.max(record.observedThrough,day);
      record.updatedAt=record.visit.recordedAt;
      return {duplicate:false,record};
    }
    function confirmObservation(id,day,records={}) {
      if(!validDay(day))throw Error('유효한 조회 기준일을 선택하세요.');
      const record=initial(id,records);
      if(day<=record.observedThrough)return {unchanged:true,record};
      record.observedThrough=day;record.updatedAt=new Date().toISOString();
      return {unchanged:false,record};
    }
    function snapshot(asOf,records={}) {
      if(!validDay(asOf))throw Error('조회 기준일은 0~30일의 정수여야 합니다.');
      const rows=customers.map(c=>{
        const record=initial(c.id,records),observed=Math.min(asOf,record.observedThrough);
        const visit=record.visit&&record.visit.day<=observed?{...record.visit}:null;
        const inWindow=!!visit&&visit.day<14;
        const queried=c.days.filter(d=>d<7&&d<=observed);
        const intent=observed<7?'설문 관찰 전':c.intent===null?'미응답':c.intent?'있음':'없음';
        return {id:c.id,group:c.group,observed,complete:observed>=14,queried,revisited:queried.length>0,intent,visit,inWindow,
          visitStatus:inWindow?'기간 내 모의 방문':visit?'기간 밖 모의 방문':observed>=14?'기간 내 방문 미확인':'방문 미확인 (관찰 중)'};
      });
      const groups=['수신','미수신'].map(group=>{
        const members=rows.filter(c=>c.group===group),total=members.length;
        const complete=members.filter(c=>c.complete).length,visits=members.filter(c=>c.inWindow).length;
        const respondents=members.filter(c=>['있음','없음'].includes(c.intent)).length,positive=members.filter(c=>c.intent==='있음').length;
        return {group,total,revisits:members.filter(c=>c.revisited).length,visits,complete,observing:total-complete,
          respondents,positive,unanswered:members.filter(c=>c.intent==='미응답').length,surveyPending:members.filter(c=>c.intent==='설문 관찰 전').length,
          intentRate:respondents?positive/respondents:null,finalVisitRate:complete===total?visits/total:null};
      });
      return {asOf,rows,groups};
    }
    return {customers,codeFor,load,recordVisit,confirmObservation,snapshot,key:id=>prefix+find(id).id};
  }
  return {createModel,prefix,menuId};
});
