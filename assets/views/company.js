/* 公司: Micron's own outlook wording, its metric cards, then manufacturing and technology. */
(function () {
  'use strict';
  const {rowChange,freshness,guidanceActuals,guidanceComparison,partnerValue,partnerChange,groupTotal,capexGuidance,cycleSignals,ruleText,cyclePriceNote,priceVsHigh,spotPremiums,datedRatio,makerLines,wordedTrend,inventoryRatio,cycleLayout,companyOutlook,isCompanyRow,provenance,partnerUnits}=globalThis.MonitorCore;
  const updateCore=globalThis.MonitorUpdates,technology=globalThis.TechnologyUI,agent=globalThis.MonitorOutlook,series=globalThis.MonitorSeries,fresh=globalThis.MonitorFreshness;
  const views=globalThis.MonitorViews,{esc,num,date,checkDate}=views.text;
  views.company=(state,ui)=>{
    const {data,outlook,updateStatus}=state;
    const {sourceLink,formatted,unitName,numberLine,tags,evidence,rowBasis,metricCard,sparkline,trendPoints,jumps,highLine,quoteLine,interpretation}=ui;
    function outlookCard() {
      const items=companyOutlook(data);
      if(!items.length) return '';
      return [
        `<section class="card metric company-outlook" id="company-outlook"><div class="metric-top"><h3>美光展望</h3>`,
        `<p class="definition">公司对行业供需的表述，属预测，不是实际数据。</p></div>${items.map(({metric,row})=>evidence(row,null,metric)).join('')}`,
        `<details class="evidence-details"><summary>口径与原文位置</summary><ul class="row-basis">${items.map(({row})=>rowBasis(row)).join('')}`,
        `</ul></details></section>`,
      ].join('');
    }
    function company() {
      const manufacturing=technology.manufacturing(data),metrics=data.metrics.filter(m=>m.category==='business');
      return [
        `<h2>${manufacturing?'财务与经营数据':'公司数据'}</h2><p class="section-intro">财务金额为亿美元；FQ 为美光财季。各项附来源和原文位置。</p>`,
        `${jumps('公司数据跳转',[...metrics.map(m=>({href:`#${m.id}`,title:m.title})),...(manufacturing?[{href:'#manufacturing',title:'制造与技术'}]:[])])}`,
        `${outlookCard()}${metrics.map(m=>metricCard(m,data.metrics.indexOf(m))).join('')}`,
      ].join('')+manufacturing;
    }
    return {company};
  };
})();
