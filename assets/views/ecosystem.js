/* 产业链: one card per company, grouped. */
(function () {
  'use strict';
  const {rowChange,freshness,guidanceActuals,guidanceComparison,partnerValue,partnerChange,groupTotal,capexGuidance,cycleSignals,ruleText,cyclePriceNote,priceVsHigh,spotPremiums,datedRatio,makerLines,wordedTrend,inventoryRatio,cycleLayout,companyOutlook,isCompanyRow,provenance,partnerUnits}=globalThis.MonitorCore;
  const updateCore=globalThis.MonitorUpdates,technology=globalThis.TechnologyUI,agent=globalThis.MonitorOutlook,series=globalThis.MonitorSeries,fresh=globalThis.MonitorFreshness;
  const views=globalThis.MonitorViews,{esc,num,date,checkDate}=views.text;
  views.ecosystem=(state,ui)=>{
    const {data,ecosystemGroup}=state;
    const {sourceLink,formatted,unitName,numberLine,tags,evidence,rowBasis,metricCard,sparkline,trendPoints,jumps,highLine,quoteLine,interpretation}=ui;
    function partnerMetric(row,company) {
      const source=data.sources[row.source_ids[0]],change=partnerChange(row);
      return [
        `<tr><th scope="row"><a href="${esc(source.url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(company.name+' '+row.label+' 数据来源')}`,
        `" title="${esc(row.location)}">${esc(row.label)} <span aria-hidden="true">↗</span></a><small>${esc(partnerUnits[row.unit])}`,
        `${row.evidence_type!=='direct'?` · ${provenance[row.evidence_type]}`:''}</small></th><td><strong>${partnerValue(row.current,row.unit,row.digits)}`,
        `</strong>${change?`<small class="partner-change">${esc(change)}</small>`:''}</td><td class="partner-previous">`,
        `${partnerValue(row.previous,row.unit,row.digits)}</td></tr>`,
      ].join('');
    }
    function partnerOutlook(item) {
      return [
        `<div class="partner-outlook-item ${item.type==='numeric'?'numeric-outlook':''}"><div class="outlook-label"><h5>${esc(item.label)}</h5>`,
        `<span class="kind forecast">${esc(item.kind)}</span>`,
        `${item.evidence_type!=='direct'?`<span class="basis ${esc(item.evidence_type)}">${provenance[item.evidence_type]}</span>`:''}</div>`,
        `<p class="outlook-period">${esc(item.period)}</p>${item.value?`<p class="outlook-value">${esc(item.value)}</p>`:''}`,
        `${item.prior_guidance?`<p class="prior-guidance">前次：${esc(item.prior_guidance)}</p>`:''}`,
        `${item.summary?`<p class="outlook-summary">${esc(item.summary)}</p>`:''}<p class="outlook-byline">${esc(item.speaker)} · ${esc(item.issued_at)}</p>`,
        `<div class="source-links">${item.source_ids.map(id=>sourceLink(id)).join('')}</div><p class="source-location">${esc(item.location)}</p></div>`,
      ].join('');
    }
    function partnerCard(company) {
      return [
        `<article class="card partner-card" id="partner-${esc(company.id)}"><header class="partner-header"><div><p class="partner-role">${esc(company.role)}`,
        `</p><h3>${esc(company.name)}</h3></div><span class="partner-ticker">${esc(company.ticker)}</span></header><p class="partner-date">财季截至 `,
        `${esc(company.period_end)} · 发布 ${esc(company.published_at)}</p><p class="partner-scope">${esc(company.scope)}</p><div class="partner-facts"><h4>财报实绩`,
        `<span>同比对照</span></h4><table class="partner-table"><caption class="sr-only">${esc(company.name)} ${esc(company.period)} 财报与上年同期比较，变化为同比</caption>`,
        `<thead><tr><th scope="col">指标 / 单位</th><th scope="col">本期<small>${esc(company.period)}</small></th><th scope="col">上年同期<small>`,
        `${esc(company.previous_period)}</small></th></tr></thead><tbody>${company.metrics.map(r=>partnerMetric(r,company)).join('')}</tbody></table></div>`,
        `<details class="partner-outlook"><summary><span>指引与展望 <small>${company.outlook.length} 条</small></span>`,
        `<span class="disclosure-arrow" aria-hidden="true">⌄</span></summary><p class="outlook-intro">按披露时点记录 · 中文摘要</p>`,
        `${company.outlook.map(partnerOutlook).join('')}</details><details class="partner-notes"><summary>数据口径与来源</summary><div>`,
        `${company.metrics.map(r=>`<section><h5>${esc(r.label)}</h5>${r.note?`<p>${esc(r.note)}</p>`:''}<p>${esc(r.location)}</p><div class="source-links">${r.source_ids.map(id=>sourceLink(id)).join('')}</div></section>`).join('')}`,
        `${company.notes.length?`<ul>${company.notes.map(n=>`<li>${esc(n)}</li>`).join('')}</ul>`:''}<p class="micro">核查 ${esc(company.checked_at)}`,
        ` UTC</p></div></details></article>`,
      ].join('');
    }
    function ecosystem() {
      const e=data.ecosystem;
      return [
        `<div class="data-heading"><h2>产业链跟踪</h2><span>${e.companies.length} 家公司</span></div><p class="section-intro">客户投入、算力建设与存储供给。</p>`,
        `<div class="ecosystem-tabs" role="group" aria-label="产业链分组">`,
        `${e.groups.map(g=>`<button type="button" data-ecosystem-group="${esc(g.id)}" aria-pressed="${g.id===ecosystemGroup}">${esc(g.title)}<span>${e.companies.filter(c=>c.group===g.id).length}</span></button>`).join('')}`,
        `</div>`,
        `${e.groups.map(g=>`<section class="ecosystem-group" id="ecosystem-${esc(g.id)}" aria-label="${esc(g.title)}" ${g.id===ecosystemGroup?'':'hidden'}><p class="group-description">${esc(g.description)}</p><nav class="company-jumps" aria-label="${esc(g.title)}公司跳转">${e.companies.filter(c=>c.group===g.id).map(c=>`<a href="#partner-${esc(c.id)}" data-partner="${esc(c.id)}">${esc(c.name.split(' / ')[0])}</a>`).join('')}</nav>${e.companies.filter(c=>c.group===g.id).map(partnerCard).join('')}</section>`).join('')}`,
        `<p class="ecosystem-footnote">资本开支涵盖设备、网络与厂房等投入；内存采购未单独披露。产业链资料核查 ${checkDate(e.checked_at)}。</p>`,
      ].join('');
    }
    return {ecosystem};
  };
})();
