/* 周期: the agent's cycle read, the back-tested signals, then price, supply and demand. */
(function () {
  'use strict';
  const {rowChange,freshness,guidanceActuals,guidanceComparison,partnerValue,partnerChange,groupTotal,capexGuidance,cycleSignals,ruleText,cyclePriceNote,priceVsHigh,spotPremiums,datedRatio,makerLines,wordedTrend,inventoryRatio,cycleLayout,companyOutlook,isCompanyRow,provenance,partnerUnits}=globalThis.MonitorCore;
  const updateCore=globalThis.MonitorUpdates,technology=globalThis.TechnologyUI,agent=globalThis.MonitorOutlook,series=globalThis.MonitorSeries,fresh=globalThis.MonitorFreshness;
  const views=globalThis.MonitorViews,{esc,num,date,checkDate}=views.text;
  views.cycle=(state,ui)=>{
    const {data,outlook,updateStatus}=state;
    const {sourceLink,formatted,unitName,numberLine,tags,evidence,rowBasis,metricCard,sparkline,trendPoints,jumps,highLine,quoteLine,interpretation}=ui;
    function groupCapex(group) {
      const companies=data.ecosystem.companies.filter(c=>c.group===group.id),total=companies.length>1?groupTotal(companies,'capex'):null;
      if(!total) return '';
      const label=companies[0].metrics.find(r=>r.id==='capex').label,ends=new Set(total.parts.map(p=>p.period_end));
      return [
        `<article class="card group-total" aria-label="${esc(group.title)}${esc(label)}合计"><div class="row-top"><h3>${esc(group.title)}：${esc(label)}合计</h3>`,
        `<span class="tag-group"><span class="basis calculated">${provenance.calculated}</span></span></div><div class="numbers"><span class="previous">`,
        `${partnerValue(total.previous,total.unit)}</span><span class="arrow" aria-label="变为">→</span><span class="current">`,
        `${partnerValue(total.current,total.unit)}<span class="unit">${esc(partnerUnits[total.unit])}</span></span></div>`,
        `${total.change?`<div class="change-line">同比 ${esc(total.change)}</div>`:''}<p class="row-note">各公司最近一个已披露财季相加，对照各自上年同期。`,
        `${ends.size>1?'各公司财季截止日不同，合计不是同一日历季度。':''}</p><ul class="group-parts">`,
        `${total.parts.map(p=>`<li><a href="#partner-${esc(p.id)}" data-partner="${esc(p.id)}">${esc(p.name.split(' / ')[0])}</a><span>${esc(p.period)} · 截至 ${esc(p.period_end)}</span><strong>${partnerValue(p.current,total.unit)}</strong></li>`).join('')}`,
        `</ul></article>`,
      ].join('');
    }
    // 周期 · 需求: what each cloud company itself guides for capex, beside what it last guided. Records live on the 产业链 cards.
    function capexGuidanceCard() {
      const lines=capexGuidance(data.ecosystem.companies.filter(c=>c.group==='cloud'));
      if(!lines.length) return '';
      const line=l=>`<li><a href="#partner-${esc(l.company)}" data-partner="${esc(l.company)}">${esc(l.name.split(' / ')[0])}</a><span>${esc(l.period)} · ${esc(l.issued_at)} 发布${l.prior?` · 前次 ${esc(l.prior)}`:''}</span><strong>${esc(l.value)}</strong></li>`;
      return [
        `<article class="card capex-guidance" id="capex-guidance" aria-label="云厂商资本开支指引"><div class="row-top"><h3>云厂商资本开支指引</h3><span class="tag-group">`,
        `<span class="kind forecast">公司指引</span></span></div><p class="row-note">各公司最近一次财报或业绩会给出的资本开支指引；已录入前次指引的并列显示。各家口径与期间不同，不相加。点公司名查看原文位置。</p>`,
        `<ul class="group-parts">${lines.map(line).join('')}</ul></article>`,
      ].join('');
    }
    // The computed state of the back-test rule for one signal; the wording lives in monitor-core.
    function ruleLine(rule) {
      if(!rule) return '';
      const t=ruleText(rule);
      return `<span class="signal-rule ${t.tone}"><b>${esc(t.head)}</b>${esc(t.body)}</span>`;
    }
    function cycleSignal({metric,row,lead,priceLead,rule}) {
      const value=typeof row.current==='number'?`${formatted(row.current,row.unit)}${row.unit?`<span class="unit">${esc(unitName(row.unit))}</span>`:''}`:esc(row.current);
      return [
        `<a class="card cycle-signal" href="#${esc(metric.id)}" data-metric="${esc(metric.id)}"><span class="signal-label">`,
        `${metric.category==='business'?(/^[A-Za-z]/.test(row.label)?'美光 ':'美光'):''}${esc(row.label)}</span><strong class="signal-value">${value}</strong>`,
        `${rowChange(row)?`<span class="change-line">${esc(rowChange(row))}</span>`:''}<span class="row-period">${esc(row.period)}</span>`,
        `${sparkline(trendPoints(metric,row),row.unit)}${ruleLine(rule)}<span class="signal-lead">${esc(lead)}</span>`,
        `<span class="signal-lead signal-price-lead">${esc(priceLead)}</span><span class="tag-group">${tags(row)}</span></a>`,
      ].join('');
    }
    const LOG_SHOWN=20;
    // The agent's dated cycle read and its log; shown only when the stored analysis validates against this page's data.
    function cycleRead() {
      if(!agent||!outlook?.cycle_read||agent.validate(outlook,data).length) return '';
      const render=segments=>segments.map(s=>s.text!==undefined?esc(s.text):`<b class="ao-value">${esc(s.value)}</b>`).join('');
      const log=outlook.cycle_log,tally=agent.gradeTally(log);
      const items=log.slice(-LOG_SHOWN).reverse().map(e=>`<li><span class="cr-day">${esc(e.at)}</span><span class="cr-call ${esc(e.call)}">${esc(agent.calls[e.call])}</span><span class="cr-text">${render(agent.logSegments(e))}</span><span class="cr-grade">${e.grade?`${esc(agent.grades[e.grade.result])} · ${esc(e.grade.basis)}`:'待评分'}</span></li>`).join('');
      return [
        `<section class="card cycle-read" id="cycle-read" aria-label="Agent 周期判断"><div class="cr-head"><span class="ao-label">Agent 周期判断</span>`,
        `<span class="cr-call ${esc(outlook.cycle_read.call)}">${esc(agent.calls[outlook.cycle_read.call])}</span><span class="ao-date">${esc(log.at(-1).at)}`,
        `</span></div><p class="cr-line">${render(agent.segments(outlook.cycle_read.text,data))}</p><details class="cr-log"><summary>判断记录 ${log.length} 条`,
        `${log.length>LOG_SHOWN?`（显示最近 ${LOG_SHOWN} 条）`:''} · `,
        `${tally.graded?`已评分 ${tally.graded} 条，应验 ${tally.hits} 条${tally.quarters?`（对应 ${tally.quarters} 个财季）`:''}`:'尚无评分'}</summary><ul>${items}</ul>`,
        `<p class="ao-note">每次例行核查记录一条判断。目标季度的美光 DRAM 售价与韩国央行 DRAM 出口价格指数公布后评分；同一财季内的多条判断对应同一次检验，不是多次独立应验。评分规则见 MONITORING.md。由 AI agent 依据本站数据撰写，不构成投资建议。</p></details></section>`,
      ].join('');
    }
    function spotPremiumCard() {
      const pairs=spotPremiums(data);
      if(!pairs.length) return '';
      const sign=v=>`${v>0?'+':v<0?'−':''}${num(Math.abs(v),1)}%`;
      // The premium inherits its inputs' provenance: a secondary-sourced contract price is tagged as such.
      const inputs=[...new Set(pairs.flatMap(p=>[p.spot.evidence_type,p.contract.evidence_type]).filter(t=>t!=='direct'&&provenance[t]))];
      return [
        `<article class="card group-total spot-premium" aria-label="现货较合同价"><div class="row-top"><h3>现货较合同价</h3><span class="tag-group">`,
        `<span class="basis calculated">${provenance.calculated}</span>${inputs.map(t=>`<span class="basis ${esc(t)}">含${provenance[t]}</span>`).join('')}`,
        `</span></div>`,
        `${pairs.map(p=>`<div class="premium-row"><span class="premium-label">${esc(p.label)}</span><strong class="premium-value">${sign(p.premium)}</strong><span class="row-period">现货 ${formatted(p.spot.current,p.spot.unit)} 美元（${esc(p.spot.as_of||p.spot.period)}）· 合同 ${formatted(p.contract.current,p.contract.unit)} 美元（${esc(p.contract.as_of||p.contract.period)}）</span></div>`).join('')}`,
        `<p class="row-note">现货 ÷ 合同价 − 1，取同规格的最新读数，两者日期不同。现货高于合同价表示短期买盘更紧；本站从 2026 年 10 月起记录，历史不足以回测。</p></article>`,
      ].join('');
    }
    function makersCard() {
      const lines=makerLines(data),groups=[['capex','资本开支'],['inventory','期末存货']].map(([id,title])=>({title,lines:lines.filter(l=>l.group===id)})).filter(g=>g.lines.length>1);
      if(!groups.length) return '';
      const part=l=>[
        `<li><a href="${esc(l.href)}"${l.id==='micron'?` data-metric="${esc(l.href.slice(1))}"`:` data-partner="${esc(l.id)}"`}>${esc(l.name.split(' / ')[0])}`,
        `</a><span>${esc(l.scope)} · ${esc(l.period)}${l.change?` · ${esc(l.basis)} ${esc(l.change)}`:''}</span><strong>`,
        `${partnerValue(l.current,l.unit,l.digits)}<small> ${esc(partnerUnits[l.unit])}</small></strong></li>`,
      ].join('');
      return [
        `<article class="card group-total makers" aria-label="存储厂资本开支与存货对照"><div class="row-top"><h3>存储厂对照：资本开支与存货</h3><span class="tag-group">`,
        `<span class="basis calculated">${provenance.calculated}</span></span></div>`,
        `${groups.map(g=>`<h4 class="makers-group">${esc(g.title)}</h4><ul class="group-parts">${g.lines.map(part).join('')}</ul>`).join('')}`,
        `<p class="row-note">各公司最近一个已披露财季，数值取自“公司”与“产业链”的同一条记录。口径不同，不相加${lines.some(l=>l.id==='samsung')?'：三星为集团合计（含手机、显示等业务）':''}`,
        `；每行标明对照上年同期（同比）还是上一季（环比）。</p></article>`,
      ].join('');
    }
    function inventoryRatioCard() {
      const r=datedRatio(data,inventoryRatio.metric,inventoryRatio.numerator,inventoryRatio.denominator);
      if(!r) return '';
      const points=[...r.history,{as_of:r.as_of,value:r.value}].slice(-series.windows.observation).map(p=>({period:p.as_of,value:p.value}));
      const previous=r.history.at(-1);
      return [
        `<article class="card group-total inventory-ratio" aria-label="韩国电子零件·计算机·通信设备业库存/出货比"><div class="row-top"><h3>韩国电子零件·计算机·通信设备业库存 / 出货比</h3>`,
        `<span class="tag-group"><span class="basis calculated">${provenance.calculated}</span></span></div><div class="numbers">`,
        `${previous?`<span class="previous">${num(previous.value,2)}</span><span class="arrow" aria-label="变为">→</span>`:''}<span class="current">`,
        `${num(r.value,2)}</span></div><p class="row-period">${esc(r.as_of)}${previous?` vs ${esc(previous.as_of)}`:''}</p>${sparkline(points,'')}`,
        `<p class="row-note">库存指数 ÷ 出货指数（KSIC 26，半导体为最大组成）。比值上升表示出货放缓、库存累积；回测中 2022 年见顶前约 5 个月先转弱，但误报较多，未列入周期信号。</p></article>`,
      ].join('');
    }
    function cycle() {
      const sections=cycleLayout(data);
      return [
        `<div class="data-heading"><h2>周期跟踪</h2></div><p class="section-intro">价格、供给与需求的行业资料。行业估计、报价与预测分别标识；美光自身财务见“公司”。</p>`,
        `${jumps('周期分节跳转',[{href:'#cycle-signals',title:'周期信号'},...sections.map(s=>({href:`#cycle-${s.id}`,title:s.title}))])}${cycleRead()}`,
        `<div class="section-heading stacked cycle-section" id="cycle-signals"><h2>周期信号</h2><span class="small">经 2018、2022 年两次见顶回测仍领先的指标 · 点击查看来源</span></div>`,
        `<div class="signal-grid">${cycleSignals(data).map(cycleSignal).join('')}</div><p class="signal-note">${esc(cyclePriceNote)}`,
        `${highLine()?`MU 最新常规收盘（${date(data.quote.as_of)}）${highLine()}。`:''}</p><p class="signal-note">其他指标没有通过领先性回测或缺少可回测的历史，仍在下方各卡片中列示。`,
        `<a href="https://github.com/peterliu2357-sky/mu-checklist/blob/main/docs/CYCLE-BACKTEST.md" target="_blank" rel="noopener noreferrer">回测方法与结果 ↗</a></p>`,
        `${sections.map(s=>`<section class="cycle-section" id="cycle-${esc(s.id)}" aria-label="${esc(s.title)}"><div class="section-heading"><h2>${esc(s.title)}</h2></div>${s.metrics.map(m=>metricCard(m,data.metrics.indexOf(m),{skip:isCompanyRow})).join('')}${s.id==='price'?spotPremiumCard():''}${s.id==='supply'?makersCard()+inventoryRatioCard()+technology.hbmProgress(data):''}${s.id==='demand'?data.ecosystem.groups.map(groupCapex).join('')+capexGuidanceCard():''}</section>`).join('')}`,
      ].join('');
    }
    return {cycle};
  };
})();
