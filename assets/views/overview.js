/* 总览: the agent analysis, and the key data sub-tab. */
(function () {
  'use strict';
  const {rowChange,freshness,guidanceActuals,guidanceComparison,partnerValue,partnerChange,groupTotal,capexGuidance,cycleSignals,ruleText,cyclePriceNote,priceVsHigh,spotPremiums,datedRatio,makerLines,wordedTrend,inventoryRatio,cycleLayout,companyOutlook,isCompanyRow,provenance,partnerUnits}=globalThis.MonitorCore;
  const updateCore=globalThis.MonitorUpdates,technology=globalThis.TechnologyUI,agent=globalThis.MonitorOutlook,series=globalThis.MonitorSeries,fresh=globalThis.MonitorFreshness;
  const views=globalThis.MonitorViews,{esc,num,date,checkDate}=views.text;
  const overviewViews=views.overviewViews={analysis:'Agent 分析',data:'关键数据'};
  views.overview=(state,ui)=>{
    const {data,outlook,updateStatus,overviewView}=state;
    const {sourceLink,formatted,unitName,numberLine,tags,evidence,rowBasis,metricCard,sparkline,trendPoints,jumps,highLine,quoteLine,interpretation}=ui;
    function factCard(card) {
      const metric=data.metrics.find(m=>m.id===card.metric_id),row=metric.rows.find(r=>card.row_id?r.id===card.row_id:r.label===card.row_label);
      return [
        `<article class="card fact-card"><div class="fact-label">${esc(row.label)}</div>${numberLine(row,true)}<p class="row-period">${esc(row.period)}</p>`,
        `<div class="tag-group">${tags(row)}</div><div class="source-links">${row.source_ids.map(id=>sourceLink(id)).join('')}</div>`,
        `<a class="detail-link" href="#${esc(metric.id)}" data-metric="${esc(metric.id)}">更多数据与解读 →</a></article>`,
      ].join('');
    }
    function guidanceRow(row) {
      const actuals=guidanceActuals(row,data),change=guidanceComparison(row,data);
      const quarter=period=>period.replace(/^FY\d+\s+F?Q/,'FQ');
      const compact=value=>(row.unit==='USDm'?value/100:value).toLocaleString('en-US',{maximumFractionDigits:2});
      const forecast=row.tolerance!=null?`${compact(row.current)} ± ${compact(row.tolerance)}`:`${row.approximate?'约 ':''}${formatted(row.current,row.unit)}`;
      const sources=[...new Set([...actuals.flatMap(a=>a.source_ids),...row.source_ids])];
      const changeText=change?`${row.approximate?'约 ':''}${change.value>=0?'+':'−'}${num(Math.abs(change.value),1)}${change.unit==='%'?'%':' 个百分点'}`:'';
      return [
        `<article class="guidance-row"><div class="row-top"><h3>${esc(row.label)}<span class="unit">${esc(unitName(row.unit))}</span></h3><span class="micro">`,
        `${esc(row.period.match(/^FY\d+/)?.[0]||'')}</span></div><dl class="quarter-comparison">`,
        `${actuals.map(a=>`<div><dt>${esc(quarter(a.period))} 实际</dt><dd>${formatted(a.value,row.unit)}</dd></div>`).join('')}<div class="next-quarter"><dt>`,
        `${esc(quarter(row.period))} 指引</dt><dd>${forecast}</dd></div></dl>`,
        `${change?`<p class="guidance-change">较 ${esc(quarter(change.period))} 实际：<strong>${changeText}</strong>${row.tolerance!=null?' <span>（指引中值）</span>':''}</p>`:''}`,
        `<div class="source-links">${sources.map(id=>sourceLink(id)).join('')}</div></article>`,
      ].join('');
    }
    function calendarView(){
      const companies=[{id:'micron',name:'美光',period:data.financial_period,published_at:data.financial_published_at},...data.ecosystem.companies];
      const now=Date.now(),states=updateCore.states(data,now),unrecorded=(data.monitoring?.calendar||[]).filter(e=>e.scheduled_at.slice(0,10)>(companies.find(c=>c.id===e.company_id)?.published_at||'').slice(0,10)).sort((a,b)=>Date.parse(a.scheduled_at)-Date.parse(b.scheduled_at));
      // An event whose time has passed but whose report is not yet in the record is shown as released and pending, never as upcoming.
      const released=e=>e.confirmation==='confirmed'&&Date.parse(e.scheduled_at)<=now,upcoming=unrecorded.filter(e=>!released(e)),pending=unrecorded.filter(released);
      const eventCard=e=>[
        `<article class="card event${released(e)?' event-pending':''}"><p class="micro">`,
        `${released(e)?'已发布 · 本页待录入':e.confirmation==='confirmed'?'已确认':Date.parse(e.scheduled_at)<=now?'预计日期已过 · 待确认':'预计'} · ${esc(e.period)}</p><h3>`,
        `${esc(e.title)}</h3><p>${date(e.scheduled_at,true)}</p><div class="source-links">${e.source_ids.map(id=>sourceLink(id)).join('')}</div></article>`,
      ].join('');
      return [
        `${[...pending,...upcoming].map(eventCard).join('')}<details class="card calendar-details"><summary>查看 ${companies.length} 家公司披露日程</summary><div>`,
        `${companies.map(c=>{const state=states.find(s=>s.key==='company:'+c.id),next=upcoming.find(e=>e.company_id===c.id),waiting=pending.find(e=>e.company_id===c.id);return `<article class="calendar-company"><h3>${esc(c.name)}</h3><p>${esc(c.period)} · 披露 ${esc(c.published_at)}</p>${waiting?`<p>${esc(waiting.period)} 已于 ${date(waiting.scheduled_at)} 发布，待录入</p>`:''}<p>${next?`下次：${date(next.scheduled_at,true)}`:waiting?'':'下次披露日期待确认'}</p><p class="micro">${esc(state.check_kind)} ${checkDate(state.checked_at)}</p></article>`;}).join('')}`,
        `</div></details>`,
      ].join('');
    }
    // Stored agent analysis, the main view of 总览: rendered only when every citation resolves to the facts loaded on this page.
    function agentAnalysis() {
      if(!agent||!outlook||agent.validate(outlook,data).length) return '';
      const text=value=>agent.segments(value,data).map(s=>s.text!==undefined?esc(s.text):`<b class="ao-value">${esc(s.value)}</b>`).join('');
      // Past-quarter points of one metric collapse into a single period range.
      const refs=ids=>{
        const links=[],series=new Map();
        for(const id of ids){const item=agent.resolve(data,id);if(id.startsWith('series.')){const key=id.slice(7).split('@')[0];if(!series.has(key)){series.set(key,[]);links.push(key);}series.get(key).push(item);}else links.push(item);}
        const html=links.map(x=>{if(typeof x!=='string')return `<a href="${esc(x.href)}">${esc(x.label)}</a>`;const items=series.get(x).sort((a,b)=>a.period.localeCompare(b.period)),name=agent.resolve(data,x).label,first=items[0].period,last=items[items.length-1].period;return `<a href="${esc(items[0].href)}">${esc(name)} · ${esc(first===last?first:first+' 至 '+last)}</a>`;});
        return `<span class="ao-refs">依据：${html.join('<span aria-hidden="true">、</span>')}</span>`;
      };
      const sections=outlook.sections.map(s=>`<details class="card ao-section"><summary><span class="ao-section-head"><h3>${esc(s.title)}</h3><span class="ao-count">${s.points.length} 条分析</span><span class="ao-chevron" aria-hidden="true">⌄</span></span>${s.lead?`<span class="ao-lead">${esc(s.lead)}</span>`:''}</summary><ul>${s.points.map(p=>`<li><p>${text(p.text)}</p>${refs(p.refs)}</li>`).join('')}</ul></details>`).join('');
      const read=outlook.cycle_read,cycleLine=read?`<a class="ao-cycle" href="#industry" data-panel-link="industry"><span class="ao-cycle-head"><span class="ao-label">周期位置</span><span class="cr-call ${esc(read.call)}">${esc(agent.calls[read.call])}</span><span class="ao-more">周期信号 →</span></span><span class="ao-cycle-text">${text(read.text)}</span></a>`:'';
      // Log days are UTC; the newest entry is this stamp, so it takes the card's own date.
      const shift=(field,names,label)=>{const c=agent.lastShift(outlook.cycle_log,field);return c?`<span>${label}自 ${esc((c.at===outlook.cycle_log.at(-1).at?date(outlook.generated_at):c.at).slice(5))} 起由「${esc(names[c.from])}」改为「${esc(names[c.to])}」</span>`:'';};
      const shiftLines=shift('stance',agent.stances,'结论')+shift('call',agent.calls,'周期判断'),shifts=shiftLines?`<p class="ao-shift">${shiftLines}</p>`:'';
      const order=Object.keys(agent.signalStates),items=outlook.signals?.items||[],tally=order.map(k=>[k,items.filter(i=>i.state===k).length]).filter(([,n])=>n);
      const signalLine=i=>`<li><span class="sg-state ${esc(i.state)}">${esc(agent.signalStates[i.state])}</span><span class="sg-body"><span class="sg-label">${esc(i.label)}</span><span class="sg-now">${text(i.now)}</span></span></li>`;
      // What is already showing stays in view; the conditions not yet met open on request, so the list stays short on a phone.
      const present=items.filter(i=>i.state==='met'||i.state==='partial'),absent=items.filter(i=>!present.includes(i));
      const signals=items.length?`<section class="card ao-signals" id="turn-signals" aria-label="转折信号"><div class="ao-head"><span class="ao-label">转折信号</span><span class="sg-tally">${tally.map(([k,n])=>`${esc(agent.signalStates[k])} ${n}`).join(' · ')}</span></div><p class="sg-note">${esc(outlook.signals.note)}</p>${present.length?`<ul>${present.map(signalLine).join('')}</ul>`:''}${absent.length?`<details class="sg-more"${present.length?'':' open'}><summary>尚未出现或无数据的 ${absent.length} 项</summary><ul>${absent.map(signalLine).join('')}</ul></details>`:''}</section>`:'';
      // Built with the page from the release chain: the rows the latest research release moved, each linked to where it lives.
      const recent=updateStatus?.recent_changes,changeLine=c=>{
        if(!c||typeof (c.card??c.ref)!=='string')return '';
        if(c.card){const m=data.metrics.find(x=>x.id===c.card);return m?`<li><a href="#${esc(m.id)}">${esc(m.title)}</a><span class="ch-value">解读已更新</span></li>`:'';}
        const item=agent.resolve(data,c.ref);if(!item)return '';
        const now=item.display||agent.format(item.current,item.unit),brief=v=>String(v).length<=18;
        return `<li><a href="${esc(item.href)}">${esc(item.label)}</a><span class="ch-value">${c.was===null?'新增'+(brief(now)?' · '+esc(now):''):brief(c.was)&&brief(now)?c.was===now?esc(now)+' · 已更新':`${esc(c.was)} → <b>${esc(now)}</b>`:'内容已更新'}</span></li>`;
      };
      const changeLines=(recent?.items||[]).map(changeLine).filter(Boolean),total=Number(recent?.total)||0,first=changeLines.slice(0,5),rest=changeLines.slice(5),unlisted=Math.max(0,total-(recent?.items||[]).length);
      const unlistedNote=unlisted?`<p class="sg-note">另有 ${unlisted} 项见各页卡片。</p>`:'';
      const changes=first.length?`<section class="card ao-changes" id="recent-changes" aria-label="最近数据变动"><div class="ao-head"><span class="ao-label">最近数据变动</span><span class="sg-tally">${esc(date(recent.at))} 更新 · ${total} 项</span></div><ul>${first.join('')}</ul>${rest.length?`<details class="ch-more"><summary>其余 ${rest.length} 项</summary><ul>${rest.join('')}</ul>${unlistedNote}</details>`:unlistedNote}</section>`:'';
      return [
        `<section class="card ao-verdict" id="agent-outlook" aria-label="Agent 结论"><div class="ao-head"><span class="ao-label">Agent 结论</span>`,
        `<span class="ao-stance ${esc(outlook.stance)}">${esc(agent.stances[outlook.stance])}</span><span class="ao-date">${esc(date(outlook.generated_at))}`,
        ` 生成</span></div><p class="ao-summary">${text(outlook.summary)}</p>${shifts}${cycleLine}</section>${quoteLine()}${changes}${signals}`,
        `<p class="ao-hint">点开每一节查看具体分析与所依据的数据。</p>${sections}<p class="ao-note">由 AI agent 仅根据本站已发布的数据撰写，每条结论列出引用的指标，数字随站内数据显示；不构成投资建议。依据 `,
        `${esc(outlook.financial_period)} 财报及截至生成日的行业与产业链数据。</p><a class="all-data" href="#overview-data" data-panel-link="overview-data">查看关键数据与公司指引 →</a>`,
      ].join('');
    }
    // 总览 opens on the agent's conclusion; the key figures sit one sub-tab down. Without a valid analysis the figures are the page.
    function overview() {
      const analysis=agentAnalysis();
      if(!analysis) return keyData();
      return [
        `<div class="ecosystem-tabs" role="group" aria-label="总览视图">`,
        `${Object.entries(overviewViews).map(([id,title])=>`<button type="button" data-overview-view="${id}" aria-pressed="${id===overviewView}">${title}</button>`).join('')}`,
        `</div><section id="overview-analysis" aria-label="Agent 分析" ${overviewView==='analysis'?'':'hidden'}>${analysis}</section>`,
        `<section id="overview-data" aria-label="关键数据" ${overviewView==='data'?'':'hidden'}>${keyData()}</section>`,
      ].join('');
    }
    function keyData() {
      return [
        `<div class="data-heading"><h2>关键数据</h2><span>${esc(data.financial_period)}</span></div><p class="section-intro">财季截至 ${esc(data.financial_as_of)}`,
        ` · 发布 ${esc(data.financial_published_at)}</p>${quoteLine()}<div class="fact-grid">${data.overview.fact_cards.map(factCard).join('')}</div>`,
        `<a class="all-data" href="#business" data-panel-link="business">查看全部公司数据 →</a>`,
        `<a class="all-data" href="#industry" data-panel-link="industry">查看周期信号：价格、供给与需求 →</a>${technology.highlights(data)}`,
        `<div class="section-heading" id="guidance"><h2>下一季公司指引</h2><span class="small">预测 · 尚未实现</span></div><section class="card guidance-card">`,
        `${data.guidance.map(guidanceRow).join('')}</section><a class="all-data" href="#ecosystem" data-panel-link="ecosystem">查看产业链数据与指引 →</a>`,
        `<div class="section-heading"><h2>披露日程</h2></div>${calendarView()}<div class="section-heading"><h2>尚未取得的数据</h2></div><ul class="gap-list">`,
        `${data.overview.gaps.map(g=>`<li>${esc(g)}</li>`).join('')}</ul>`,
      ].join('');
    }
    return {overview};
  };
})();
