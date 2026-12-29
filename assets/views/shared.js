/* Formatting, source links and the row and card pieces every panel shares. */
(function () {
  'use strict';
  const {rowChange,freshness,guidanceActuals,guidanceComparison,partnerValue,partnerChange,groupTotal,capexGuidance,cycleSignals,ruleText,cyclePriceNote,priceVsHigh,spotPremiums,datedRatio,makerLines,wordedTrend,inventoryRatio,cycleLayout,companyOutlook,isCompanyRow,provenance,partnerUnits}=globalThis.MonitorCore;
  const technology=globalThis.TechnologyUI,series=globalThis.MonitorSeries,fresh=globalThis.MonitorFreshness;
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num = (value,digits=2) => Number(value).toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits});
  function date(value,detailed=false) {
    if(!value) return '未标注';
    if(!value.includes('T')) return value;
    const dt=new Date(value);
    if(!Number.isFinite(dt.getTime())) return value;
    return dt.toLocaleString('zh-CN',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',...(detailed?{hour:'2-digit',minute:'2-digit',hour12:false}:{})}).replace(/\//g,'-')+(detailed?' ET':'');
  }
  function checkDate(value,detailed=false) {
    if(!value) return '未标注';
    const dt=new Date(value);
    if(!Number.isFinite(dt.getTime())) return value;
    return dt.toISOString().slice(0,detailed?16:10).replace('T',' ')+' UTC';
  }
  const views=globalThis.MonitorViews={text:{esc,num,date,checkDate}};
  // Pieces that read the loaded records: built once per draw.
  views.shared=state=>{
    const {data,updateStatus}=state;
    function sourceLink(id,long=false) {
      const s=data.sources[id];
      if(!s||!/^https:\/\//.test(s.url)) return '';
      return `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" title="${esc(s.locator||s.label)}">${esc(long?s.label:(s.short_label||s.label))} ↗</a>`;
    }
    function formatted(value,unit) {
      if(typeof value!=='number') return esc(value??'未取得可核实数据');
      const digits=unit==='pct'?1:unit==='days'||unit==='份'?0:unit==='USD'&&Math.abs(value*100-Math.round(value*100))>0.00001?3:2;
      return num(unit==='USDm'?value/100:value,digits);
    }
    function unitName(unit) {return {USDm:'亿美元',pct:'%',USD:'美元',days:'天',multiple:'倍',TWDb:'十亿新台币',KRWt:'万亿韩元',index:''}[unit]??unit;}
    function numberLine(row,compact=false) {
      const previous=row.previous!==null&&row.previous!==undefined;
      const current=row.current!==null&&row.current!==undefined;
      return [
        `<div class="numbers ${compact?'compact-numbers':''}">`,
        `${previous?`<span class="previous">${formatted(row.previous,row.unit)}</span><span class="arrow" aria-label="变为">→</span>`:''}<span class="current `,
        `${typeof row.current!=='number'?'text-value':''}">${formatted(row.current,row.unit)}`,
        `${current&&row.unit?`<span class="unit">${esc(unitName(row.unit))}</span>`:''}</span></div>`,
        `${rowChange(row)?`<div class="change-line">${esc(rowChange(row))}</div>`:''}`,
      ].join('');
    }
    function tags(row) {
      const kind=/预测|指引|计划/.test(row.kind)?'forecast':row.evidence_type==='unavailable'?'missing':'';
      return `<span class="kind ${kind}">${esc(row.kind)}</span>${row.evidence_type==='direct'?'':`<span class="basis ${esc(row.evidence_type)}">${provenance[row.evidence_type]}</span>`}`;
    }
    // A row past its freshness limit says so: newer data waiting, no update yet at the source, or simply not updated.
    // Limits ship with the update status; without it the row shows as stored.
    function rowAge(metric,row) {
      const config=updateStatus?.freshness,limit_days=config?.rows?.[fresh.rowId(metric,row)];
      if(limit_days==null||row.evidence_type==='unavailable') return {tag:'',note:''};
      const s=fresh.status(row,{sources:data.sources,limit_days,review:data.monitoring?.row_reviews?.find(r=>r.metric_id===fresh.rowId(metric,row)),review_valid_days:config.review_valid_days,now:Date.now()});
      if(s.state==='pending') return {tag:'<span class="basis stale">新资料待录入</span>',note:''};
      if(s.state==='confirmed') return {tag:'',note:` · ${s.review.reviewed_at.slice(5,10)} 核查，来源暂无更新`};
      if(s.state==='overdue'&&s.overdue_days>config.page_grace_days) return {tag:'<span class="basis stale">待更新</span>',note:' · 已超过预期更新周期'};
      return {tag:'',note:''};
    }
    // Industry cards mix rows of different dates, so the header states the range found in the rows instead of a stored label.
    function cardPeriod(metric) {
      const limits=updateStatus?.freshness?.rows,readings=metric.rows.filter(r=>r.evidence_type!=='unavailable');
      if(metric.category!=='industry'&&!(limits&&readings.length&&readings.every(r=>limits[fresh.rowId(metric,r)]!=null))) return metric.period;
      const span=fresh.span(metric,data.sources);
      if(!span) return metric.period;
      const year=String(new Date().getUTCFullYear()),short=d=>span.from.slice(0,4)===year&&span.to.slice(0,4)===year?d.slice(5):d;
      return span.from===span.to?`资料日期 ${short(span.to)}`:`各行资料日期 ${short(span.from)} 至 ${short(span.to)}`;
    }
    function evidence(row,metric,owner=metric) {
      const trend=metric?.category==='industry'?sparkline(trendPoints(metric,row),row.unit):metric?wordedHistory(metric,row):'',age=owner?rowAge(owner,row):{tag:'',note:''};
      return [
        `<div class="evidence-row ledger-row"><div class="ledger-label"><span class="row-label">${esc(row.label)}</span><span class="tag-group">${tags(row)}`,
        `${age.tag}</span><p class="row-period">${esc(row.period)}${esc(age.note)}</p></div><div class="ledger-value">${numberLine(row)}${trend}</div>`,
        `<div class="source-links">${row.source_ids.map(id=>sourceLink(id)).join('')}</div></div>`,
      ].join('');
    }
    // Past quarters of a worded disclosure, listed because a range cannot be drawn as a line.
    function wordedHistory(metric,row) {
      const points=wordedTrend(data,metric,row);
      return points.length<2?'':`<ol class="worded-trend" aria-label="${esc(row.label)}历季披露">${points.map((p,i)=>`<li${i===points.length-1?' class="last"':''}><span>${esc(p.period.replace(/^FY(\d{4}) /,'FY$1 F'))}</span><b>${esc(p.value)}</b></li>`).join('')}</ol>`;
    }
    function rowBasis(row) {
      return `<li><b>${esc(row.label)}</b>${row.note?`<p class="row-note">${esc(row.note)}</p>`:''}<p class="source-location">定位：${esc(row.location)} · ${provenance[row.evidence_type]}</p></li>`;
    }
    function metricCard(metric,index,{skip=()=>false}={}) {
      metric={...metric,rows:metric.rows.filter(r=>!skip(metric,r))};
      return [
        `<article class="card metric" id="${esc(metric.id)}"><div class="metric-top"><div class="metric-heading"><h3><span class="metric-number">`,
        `${String(index+1).padStart(2,'0')}</span>${esc(metric.title)}</h3></div><p class="micro card-period">${esc(cardPeriod(metric))}</p>`,
        `<p class="definition">${esc(metric.definition)}</p></div>${metric.rows.slice(0,4).map(r=>evidence(r,metric)).join('')}`,
        `<details class="evidence-details"><summary>${metric.rows.length>4?`展开其余 ${metric.rows.length-4} 项数据与原文位置`:'口径与原文位置'}</summary>`,
        `${metric.rows.slice(4).map(r=>evidence(r,metric)).join('')}<ul class="row-basis">${metric.rows.map(rowBasis).join('')}</ul><div class="review">`,
        `<h4>口径与缺失数据</h4><ul>${metric.limits.map(s=>`<li>${esc(s)}</li>`).join('')}</ul><p class="micro">引用审校 ${esc(metric.checked_at)} UTC · 下次更新 `,
        `${esc(metric.next_review)}</p></div></details><div class="interpretation"><h4>简要解读</h4>${interpretation(metric.interpretation)}`,
        `${data.technology&&['supply','hbm'].includes(metric.id)?`<a class="detail-link" data-tech-link="${metric.id==='supply'?'manufacturing':'hbm-progress'}" href="#${metric.id==='supply'?'manufacturing':'hbm-progress'}">${metric.id==='supply'?'工厂产能与制程进展':'HBM 三家进度'} →</a>`:''}`,
        `${metric.interpretation_sources?.length?`<div class="source-links">${metric.interpretation_sources.map(id=>sourceLink(id)).join('')}</div>`:''}`,
        `</div></article>`,
      ].join('');
    }
    function trendPoints(metric,row) {
      return series.trend(data.series?.[`mu.${metric.id}.${row.id}`],{value:row.current,financial_period:data.financial_period,as_of:row.as_of});
    }
    function sparkline(points,unit) {
      if(points.length<2) return '';
      const w=200,h=36,pad=5,values=points.map(p=>p.value),min=Math.min(...values),max=Math.max(...values),span=max-min||1;
      const xy=points.map((p,i)=>[pad+i*(w-2*pad)/(points.length-1),h-pad-(p.value-min)/span*(h-2*pad)]);
      const label=points.map(p=>`${p.period} ${formatted(p.value,unit)}${unitName(unit)}`).join('；');
      return [
        `<figure class="sparkline"><svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="${esc(label)}"><polyline points="`,
        `${xy.map(([x,y])=>`${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}" fill="none" vector-effect="non-scaling-stroke"/>`,
        `${xy.map(([x,y],i)=>`<g><circle class="hit" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9"/><circle class="dot${i===xy.length-1?' last':''}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${i===xy.length-1?4:2.5}"/><title>${esc(points[i].period)}：${formatted(points[i].value,unit)}${esc(unitName(unit))}</title></g>`).join('')}`,
        `</svg><figcaption><span>${esc(points[0].period)}</span><span>${esc(points.at(-1).period)}</span></figcaption></figure>`,
      ].join('');
    }
    // In-page jump links for a long panel; the address change is followed by navigateHash.
    const jumps=(label,links)=>`<nav class="company-jumps" aria-label="${esc(label)}">${links.map(l=>`<a href="${esc(l.href)}">${esc(l.title)}</a>`).join('')}</nav>`;
    // The latest close against the highest close of the past 52 weeks: a stored fact, shown without comment.
    function highLine() {
      const h=priceVsHigh(data.quote);
      if(!h) return '';
      return h.atHigh?'为近 52 周最高收盘':`较近 52 周最高收盘 $${num(h.high)}（${esc(h.date)}）低${Math.abs(h.percent)<0.05?'不足 0.1':` ${num(Math.abs(h.percent),1)}`}%`;
    }
    function quoteLine() {
      const q=data.quote,change=Number.isFinite(q.previous_close)&&q.previous_close>0?rowChange({current:q.price,previous:q.previous_close,unit:'USD'}):'';
      return [
        `<div class="quote-line"><span>MU 常规收盘</span><strong>$${num(q.price)}</strong>${change?`<span class="quote-change">较前一交易日 ${esc(change)}</span>`:''}`,
        `<span>${date(q.as_of)}</span>${sourceLink(q.source_id)}${highLine()?`<span class="quote-high">${highLine()}</span>`:''}</div>`,
      ].join('');
    }
    // A long reading shows its opening sentences; the rest opens on request, so a card stays scannable on a phone.
    function interpretation(value) {
      const full=String(value||''),stop=full.indexOf('。',100),cut=full.length>220&&stop>0&&stop<full.length-60?stop+1:0;
      return cut?`<p>${esc(full.slice(0,cut))}</p><details class="interp-more"><summary>展开其余解读</summary><p>${esc(full.slice(cut))}</p></details>`:`<p>${esc(full)}</p>`;
    }
    return {sourceLink,formatted,unitName,numberLine,tags,evidence,rowBasis,metricCard,sparkline,trendPoints,jumps,highLine,quoteLine,interpretation};
  };
})();
