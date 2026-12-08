"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const customers = ['A', 'B', 'C'];
  const menus = [
    {id:'rice',name:'고소한 쌀 크림 (가상)',description:'구수한 쌀 풍미와 크림, 바삭한 토핑을 함께 즐기는 가상 메뉴입니다.'},
    {id:'berry',name:'딸기 요거트 (가상)',description:'딸기와 요거트의 산뜻한 맛을 차갑게 갈아 만든 가상 메뉴입니다.'}
  ];
  const prefix = 'next-cup:release-demo:v1:';
  const node = (tag,text) => Object.assign(document.createElement(tag),{textContent:text});
  const key = (...parts) => prefix+parts.join(':');
  function read(menu) {
    const raw = localStorage.getItem(key('release',menu.id));
    const release = raw === null ? null : JSON.parse(raw);
    if (release && (!Array.isArray(release.targets) || !release.targets.every(c=>customers.includes(c)))) throw Error('invalid release');
    const targets = [...new Set(release?.targets || [])];
    const opened = targets.filter(c=>localStorage.getItem(key('opened',menu.id,c))==='1');
    const interested = customers.filter(c=>localStorage.getItem(key('interest',menu.id,c))==='1');
    return {release,targets,opened,interested};
  }
  function button(label,action) {
    const el=node('button',label);el.type='button';el.onclick=action;return el;
  }
  function status(message) {
    $('demo-status').textContent=message;
    $('release-ops-status').textContent=message;
  }
  function attempt(action,message) {
    try { action();render();status(message); }
    catch {
      $('release-ops').replaceChildren(node('p','실습 집계를 조회할 수 없습니다.'));
      $('demo-inbox').replaceChildren(node('p','모의 알림을 조회할 수 없습니다.'));
      $('demo-detail').hidden=true;
      status('기록을 읽거나 저장하지 못했습니다. 브라우저 저장 설정을 확인하고 다시 시도하세요.');
    }
  }
  function open(menu) {
    attempt(()=>{
      const state=read(menu),customer=$('demo-customer').value;
      if (!state.targets.includes(customer)) throw Error('not notified');
      localStorage.setItem(key('opened',menu.id,customer),'1');
      $('demo-detail-title').textContent=menu.name;
      $('demo-detail-body').textContent=menu.description;
      $('demo-detail').hidden=false;
    },'모의 알림으로 메뉴 상세를 열었습니다.');
    if (!$('demo-detail').hidden) $('demo-detail').focus();
  }
  function render() {
    const customer=$('demo-customer').value;
    const menu=menus.find(m=>m.id===$('demo-menu').value);
    const states=menus.map(read);
    const current=states[menus.indexOf(menu)];
    $('demo-description').textContent=menu.description;
    $('demo-register').disabled=Boolean(current.release)||current.interested.includes(customer);
    $('demo-register').textContent=current.release?'모의 출시 완료':current.interested.includes(customer)?'관심 등록됨':'관심 등록 및 모의 알림 동의';
    $('demo-cancel').disabled=Boolean(current.release)||!current.interested.includes(customer);
    $('demo-inbox').replaceChildren();
    $('release-ops').replaceChildren();
    for (const [i,item] of menus.entries()) {
      const state=states[i];
      if (state.targets.includes(customer)) {
        const notification=button(item.name+' 출시 알림 / 상세 다시 열기',()=>open(item));
        $('demo-inbox').append(notification);
      }
      const article=node('article','');article.className='follow-card';
      article.append(node('h3',item.name));
      const rate=state.targets.length?(state.opened.length/state.targets.length*100).toFixed(1)+'%':'산출 전';
      article.append(node('p','관심 등록 '+state.interested.length+'명 / 모의 알림 대상 '+state.targets.length+'명 / 재조회 '+state.opened.length+'명 / 재조회율 '+rate));
      const launch=button(state.release?'모의 출시 완료':'이 메뉴 모의 출시',()=>{
        attempt(()=>{
          if (read(item).release) return;
          localStorage.setItem(key('release',item.id),JSON.stringify({targets:read(item).interested,time:new Date().toISOString()}));
        },'모의 출시를 기록했습니다. 관심을 등록한 고객의 내 모의 알림에서 확인하세요.');
      });
      launch.disabled=Boolean(state.release);
      article.append(launch);
      const list=node('ul','');
      for(const id of customers) {
        const text=state.targets.includes(id)?(state.opened.includes(id)?'알림 상세 재조회':'알림 도착, 재조회 전'):
          state.release?'출시 당시 관심 미등록':state.interested.includes(id)?'관심 등록, 출시 대기':'관심 미등록';
        list.append(node('li','가상 고객 '+id+' / '+text));
      }
      article.append(list);$('release-ops').append(article);
    }
    if (!$('demo-inbox').children.length) $('demo-inbox').textContent='도착한 모의 알림이 없습니다.';
  }
  $('demo-register').onclick=()=>attempt(()=>{
    const menu=menus.find(m=>m.id===$('demo-menu').value);
    if(read(menu).release)return;
    localStorage.setItem(key('interest',menu.id,$('demo-customer').value),'1');
  },'관심 메뉴와 모의 알림 동의를 등록했습니다.');
  $('demo-cancel').onclick=()=>attempt(()=>{
    const menu=menus.find(m=>m.id===$('demo-menu').value);
    if(read(menu).release)return;
    localStorage.removeItem(key('interest',menu.id,$('demo-customer').value));
  },'출시 전 관심 등록을 해제했습니다.');
  for(const id of ['demo-customer','demo-menu']) $(id).onchange=()=>{
    $('demo-detail').hidden=true;attempt(()=>{},'');
  };
  window.addEventListener('storage',e=>{if(!e.key||e.key.startsWith(prefix))attempt(()=>{},'');});
  attempt(()=>{},'');
})();
