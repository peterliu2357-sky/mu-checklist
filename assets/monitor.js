/* Facts first. Data, provenance and short interpretations are kept separate. */
(function () {
  'use strict';
  const {isRenderable:validate}=globalThis.MonitorCore;
  const updateCore=globalThis.MonitorUpdates;
  const updateTimes=globalThis.MonitorUpdateTimes;
  const technology=globalThis.TechnologyUI;
  const views=globalThis.MonitorViews,{esc,checkDate}=views.text;
  let data,outlook=null,updateStatus,savedData=false,updatePanelState,ecosystemGroup='cloud',overviewView='analysis';
  function updateTime(value,short=false){return value?`<time datetime="${esc(value)}">${esc(updateTimes.format(value,short))}</time>`:'暂无记录';}
  function renderUpdatePanel(){
    if(!data)return;
    const v=updateTimes.view(data,updateStatus),signature=JSON.stringify([v,savedData]);
    if(signature===updatePanelState)return;updatePanelState=signature;
    document.getElementById('last-data-update').innerHTML=v.last_at?updateTime(v.last_at,true):'时间待确认';
    const health=document.getElementById('update-health');
    health.textContent=savedData?'备用记录':!v.available?'时间待确认':v.warnings.length?'部分待更新':'';health.hidden=!health.textContent;
    if(!v.available){document.getElementById('update-details-body').innerHTML='<p class="update-note">更新时间记录暂不可用，数据日期以各项资料为准。</p>';return;}
    const last=(r)=>r.last_checked_at?updateTime(r.last_checked_at):r.key.startsWith('technology:')?'暂无完整查新记录':'暂无核查记录';
    const rows=v.rows.map(r=>`<article class="update-row" data-update-key="${esc(r.key)}"><h3>${esc(r.label)}</h3><dl class="update-times"><div><dt>${r.key.startsWith('technology:')?'上次全部来源查新':'上次核查'}</dt><dd>${last(r)}</dd></div><div><dt>下次计划启动</dt><dd>${r.next_at?`约 ${updateTime(r.next_at)}`:esc(r.next_label)}</dd></div></dl>${r.key==='quote'?`<p class="update-note">行情交易日 ${esc(updateCore.marketDate(Date.parse(data.quote.as_of)))}</p>`:''}${r.key.startsWith('technology:')&&r.last_content_update_at?`<p class="update-note">最近收录 ${updateTime(r.last_content_update_at)}</p>`:''}<p class="update-note">${esc(r.rule)}</p>${r.warning?`<p class="update-issue">${esc(r.warning)}</p>`:''}</article>`).join('');
    const finances=v.financial.map(f=>`约 ${updateTime(f.at)} · ${esc(f.label)}`).join('<br>');
    const financialWarnings=v.warnings.filter(w=>!v.rows.some(r=>r.warning&&(w===r.warning||w===r.label+'：'+r.warning)));
    const companyChecks=v.companies.map(c=>`<li><span>${esc(c.name)}</span><span>${c.last_checked_at?updateTime(c.last_checked_at):'暂无核查记录'}</span></li>`).join('');
    document.getElementById('update-details-body').innerHTML=[
      `<div class="update-next"><p>下次计划启动${v.next?' · '+esc(v.next.label):''}</p><strong>${v.next?`约 ${updateTime(v.next.at)}`:'暂无已确认的计划时间'}</strong>`,
      `<p class="update-note">以下时间均为美西时间 PT · 实际完成时间以核查结果为准</p></div>${savedData?'<p class="update-issue">当前显示已保存资料；更新时间与安排也来自该版本。</p>':''}${rows}`,
      `<article class="update-row" data-update-key="financial"><h3>各公司财报与指引</h3><dl class="update-times"><div><dt>上次核查</dt><dd>`,
      `<details class="update-companies"><summary>查看各公司记录</summary><ul>${companyChecks}</ul></details></dd></div><div><dt>下次计划启动</dt><dd>`,
      `${finances||(!updateStatus.schedule.earnings.enabled?'计划已暂停':'日期待确认')}</dd></div></dl>`,
      `<p class="update-note">确认财报后约 24 小时定向核查；指引修订与更正随新披露处理。周日补查未确认的下一财报日期。</p><p class="update-note">美光当前 ${esc(data.financial_period)} · 原报告发布 `,
      `${esc(data.financial_published_at)}</p>${financialWarnings.map(w=>`<p class="update-issue">${esc(w)}</p>`).join('')}</article>`,
      `<p class="update-footnote">上次更新是成功核查并写入新内容的时间；查新没有变化时，只记录对应核查时间。计划启动不保证资料已经核实或发布。</p>`,
      `<a class="update-history" href="#updates" data-panel-link="updates">来源与完整更新记录 →</a>`,
    ].join('');
  }
  const panelWarnings=section=>updateCore.warnings(data,Date.now(),section).map(w=>`<p class="section-warning" role="status">${esc(w)}</p>`).join('');
  function selectEcosystemGroup(group) {
    if(!data.ecosystem.groups.some(g=>g.id===group)) return;
    ecosystemGroup=group;
    document.querySelectorAll('.ecosystem-group').forEach(el=>el.hidden=el.id!==`ecosystem-${group}`);
    document.querySelectorAll('[data-ecosystem-group]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.ecosystemGroup===group)));
  }
  const {overviewViews}=views;
  function selectOverviewView(view) {
    overviewView=overviewViews[view]?view:'analysis';
    document.querySelectorAll('[data-overview-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.overviewView===overviewView)));
    for(const id of Object.keys(overviewViews)){const el=document.getElementById(`overview-${id}`);if(el)el.hidden=id!==overviewView;}
  }
  function show(panel,updateHash=true) {
    if(panel==='cycle'||panel?.startsWith('cycle-')) panel='industry';
    if(!['overview','business','industry','ecosystem','updates'].includes(panel)) panel='overview';
    document.querySelectorAll('.panel').forEach(el=>el.hidden=el.id!==`panel-${panel}`);
    document.querySelectorAll('.nav button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.panel===panel)));
    if(updateHash) history.replaceState(null,'',`#${panel}`);
  }
  function navigateHash(scroll=true) {
    const key=location.hash.slice(1),metric=data.metrics.find(m=>m.id===(key==='valuation'?'revenue':key));
    const techItem=technology.select(data,key);
    if(techItem||['manufacturing','factories','processes','products','hbm-progress','product-comparison'].includes(key)){
      // The old 同类产品对照 anchor now lands on the HBM row in 周期.
      const target=key==='product-comparison'?'hbm-progress':key,hbm=['hbm-progress','product-comparison'].includes(key)||(techItem&&technology.place(techItem)==='industry');
      show(hbm?'industry':'business',false);
      // Products without a card of their own (peer DDR5) fall back to the manufacturing section.
      const el=document.getElementById(target)||(techItem?document.getElementById('manufacturing'):null);
      if(el?.closest('#hbm-specs'))document.getElementById('hbm-specs').open=true;
      if(scroll)el?.scrollIntoView({block:'start'});return;
    }
    const partner=data.ecosystem.companies.find(c=>`partner-${c.id}`===key);
    if(partner) {show('ecosystem',false);selectEcosystemGroup(partner.group);if(scroll)document.getElementById(key)?.scrollIntoView({behavior:'instant',block:'start'});return;}
    const group=data.ecosystem.groups.find(g=>`ecosystem-${g.id}`===key);
    if(group) {show('ecosystem',false);selectEcosystemGroup(group.id);return;}
    if(key==='overview-data'||key==='guidance') {show('overview',false);selectOverviewView('data');if(scroll){if(key==='guidance')document.getElementById(key)?.scrollIntoView({behavior:'instant',block:'start'});else window.scrollTo({top:0,behavior:'instant'});}return;}
    // Anything that is not another panel lands on 总览, which opens on the analysis.
    if(!metric&&!['business','industry','ecosystem','updates'].includes(key)&&!key.startsWith('cycle')) {selectOverviewView('analysis');if(scroll)window.scrollTo({top:0,behavior:'instant'});}
    show(metric?metric.category:key,false);
    if(scroll&&key.startsWith('cycle-')) document.getElementById(key)?.scrollIntoView({behavior:'instant',block:'start'});
    if(scroll&&metric) document.getElementById(metric.id)?.scrollIntoView({behavior:'instant',block:'start'});
  }
  const savedNotice=()=>`未能载入最新记录，显示 ${checkDate(data.updated_at,true)} 保存的备用资料。`;
  function render(fallback=false) {
    renderUpdatePanel();
    const warnings=[];
    if(fallback) warnings.unshift(savedNotice());
    document.getElementById('freshness').innerHTML=warnings.map(w=>`<div class="banner" role="status">${esc(w)}</div>`).join('');
    // Each panel is drawn by its own file under assets/views from the records loaded now.
    const state={data,outlook,updateStatus,ecosystemGroup,overviewView},ui=views.shared(state);
    const panel=(id,name,warn=true)=>{document.getElementById(`panel-${id}`).innerHTML=(warn?panelWarnings(id):'')+views[name](state,ui)[name]();};
    panel('overview','overview');panel('industry','cycle');panel('business','company');panel('updates','updates',false);panel('ecosystem','ecosystem');
    document.getElementById('refresh-data').addEventListener('click',()=>load(true));
    navigateHash(false);document.getElementById('loading').hidden=true;
  }
  // The built page carries the published records, so it draws them at once and asks the network only whether a newer release exists.
  // A stalled connection (common from mainland China) must never leave the page blank or hanging.
  const LOAD_TIMEOUT_MS=8000;
  const embedded=id=>{try{return JSON.parse(document.getElementById(id)?.textContent||'null');}catch{return null;}};
  const read=async file=>{const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),LOAD_TIMEOUT_MS);try{const response=await fetch(`${file}?t=${Date.now()}`,{cache:'no-store',signal:controller.signal});if(!response.ok)throw new Error('HTTP '+response.status);return await response.json();}finally{clearTimeout(timer);}};
  const RELEASE_KEYS=['data_sha256','outlook_sha256','update_status_sha256'];
  // True while the page shows its embedded records and has not yet confirmed them against the published release.
  let unconfirmed=false;
  function showEmbedded() {
    const saved=embedded('fallback-data');
    if(!saved||!validate(saved))return false;
    const status=embedded('fallback-update-status');
    data=saved;outlook=embedded('fallback-outlook');updateStatus=updateTimes.matches(saved,status)?status:null;
    // Records that cannot be drawn here are left to the network path, which reports the failure.
    try{render();return true;}catch{data=undefined;outlook=null;updateStatus=undefined;updatePanelState=undefined;return false;}
  }
  async function embeddedIsCurrent() {
    const mine=embedded('embedded-release');
    if(!mine)return false;
    try{const live=await read('release.json');return RELEASE_KEYS.every(key=>mine[key]&&mine[key]===live[key]);}catch{return false;}
  }
  // One load at a time: a refresh asked for while the first check is still out waits for its answer.
  let loading=Promise.resolve();
  const refreshing=refresh=>{const state=refresh&&document.getElementById('refresh-state');if(state)state.textContent='正在载入已发布的记录…';};
  const load=(refresh=false)=>{
    const run=()=>loadOnce(refresh);
    refreshing(refresh);
    // A load that throws must not stop the ones queued after it.
    return loading=loading.then(run,run);
  };
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  async function loadOnce(refresh) {
    // An earlier load may have redrawn the panel since the button was pressed.
    refreshing(refresh);
    const feedback=document.getElementById('refresh-state');
    let restingScroll=null;
    if(!refresh&&!data&&showEmbedded()) {
      unconfirmed=true;navigateHash();restingScroll=window.scrollY;
      if(await embeddedIsCurrent()){unconfirmed=false;return;}
    }
    try {
      const [documentResult,statusResult,outlookResult]=await Promise.allSettled([read('data/monitor.json'),read('data/update-status.json'),read('data/outlook.json')]);
      if(documentResult.status!=='fulfilled')throw documentResult.reason;
      const next=documentResult.value;
      if(!validate(next)) throw new Error('Invalid data');
      const nextOutlook=outlookResult.status==='fulfilled'?outlookResult.value:outlook||embedded('fallback-outlook'),sameData=same(next,data),nextStatus=statusResult.status==='fulfilled'&&updateTimes.matches(next,statusResult.value)?statusResult.value:sameData?updateStatus:null;
      // The release check failed but the download matches what is drawn: leave the page, and whatever the reader opened, as it is.
      const drawn=unconfirmed&&!savedData&&sameData&&same(nextOutlook,outlook)&&same(nextStatus,updateStatus);
      data=next;outlook=nextOutlook;updateStatus=nextStatus;savedData=false;unconfirmed=false;
      if(drawn)return;
      render();
      // Follow the address only if the reader has not moved since the embedded records were drawn.
      if(!refresh&&(restingScroll===null||window.scrollY===restingScroll))navigateHash();
      if(refresh) document.getElementById('refresh-state').textContent=`已载入 ${checkDate(data.updated_at,true)} 发布的记录${updateStatus?'。':'；更新时间记录暂不可用。'}`;
    } catch(error) {
      savedData=true;
      if(!data) {
        // Only an unbuilt page, or one whose embedded records cannot be drawn, gets here.
        const saved=embedded('fallback-data');
        if(!saved){document.getElementById('loading').textContent='数据载入失败，请稍后刷新。';return;}
        data=saved;outlook=embedded('fallback-outlook');const fallback=embedded('fallback-update-status');updateStatus=updateTimes.matches(data,fallback)?fallback:null;render(true);navigateHash();
      }
      else if(unconfirmed) {renderUpdatePanel();document.getElementById('freshness').innerHTML=`<div class="banner" role="status">${esc(savedNotice())}</div>`;if(refresh&&feedback)feedback.textContent='载入失败，请稍后重试。';}
      else {renderUpdatePanel();document.getElementById('freshness').innerHTML=`<div class="banner" role="alert">最新记录载入失败，保留 ${checkDate(data.updated_at,true)} 的资料。</div>`;if(feedback)feedback.textContent='载入失败，请稍后重试。';}
    }
  }
  document.querySelectorAll('.nav button').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.panel==='overview')selectOverviewView('analysis');show(b.dataset.panel);window.scrollTo({top:0,behavior:'instant'});}));
  document.addEventListener('click',event=>{
    const techLink=event.target.closest('[data-tech-link]');if(techLink){event.preventDefault();history.replaceState(null,'','#'+techLink.dataset.techLink);navigateHash();return;}
    const viewButton=event.target.closest('[data-overview-view]');
    if(viewButton){selectOverviewView(viewButton.dataset.overviewView);history.replaceState(null,'',overviewView==='data'?'#overview-data':'#overview');return;}
    const groupButton=event.target.closest('[data-ecosystem-group]');
    if(groupButton){selectEcosystemGroup(groupButton.dataset.ecosystemGroup);history.replaceState(null,'',`#ecosystem-${ecosystemGroup}`);return;}
    const partnerLink=event.target.closest('[data-partner]');
    if(partnerLink){event.preventDefault();history.replaceState(null,'',`#partner-${partnerLink.dataset.partner}`);navigateHash();return;}
    const link=event.target.closest('[data-metric],[data-panel-link]');if(!link)return;
    event.preventDefault();history.replaceState(null,'',`#${link.dataset.metric||link.dataset.panelLink}`);navigateHash();
    if(link.dataset.panelLink) window.scrollTo({top:0,behavior:'instant'});
  });
  document.addEventListener('input',event=>{
    if(event.target.id!=='source-filter')return;
    const words=event.target.value.trim().toLowerCase().split(/\s+/).filter(Boolean);let shown=0;
    document.querySelectorAll('.source-entry').forEach(entry=>{entry.hidden=!words.every(word=>entry.textContent.toLowerCase().includes(word));if(!entry.hidden)shown++;});
    document.getElementById('source-count').textContent=words.length?`符合 ${shown} 个`:'';
  });
  window.addEventListener('hashchange',()=>navigateHash());
  setInterval(renderUpdatePanel,60000);
  load();
})();
