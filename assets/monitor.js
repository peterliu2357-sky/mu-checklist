/* Facts first. Data, provenance and short interpretations are kept separate. */
(function () {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const {rowChange,freshness,isRenderable:validate,guidanceActuals,guidanceComparison,partnerValue,partnerChange,groupTotal,capexGuidance,cycleSignals,ruleText,cyclePriceNote,priceVsHigh,spotPremiums,datedRatio,makerLines,wordedTrend,inventoryRatio,cycleLayout,companyOutlook,isCompanyRow,provenance,partnerUnits}=globalThis.MonitorCore;
  const num = (value,digits=2) => Number(value).toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits});
  const updateCore=globalThis.MonitorUpdates;
  const updateTimes=globalThis.MonitorUpdateTimes;
  const technology=globalThis.TechnologyUI;
  const agent=globalThis.MonitorOutlook,series=globalThis.MonitorSeries,fresh=globalThis.MonitorFreshness;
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
    document.getElementById('update-details-body').innerHTML=`<div class="update-next"><p>下次计划启动${v.next?' · '+esc(v.next.label):''}</p><strong>${v.next?`约 ${updateTime(v.next.at)}`:'暂无已确认的计划时间'}</strong><p class="update-note">以下时间均为美西时间 PT · 实际完成时间以核查结果为准</p></div>${savedData?'<p class="update-issue">当前显示已保存资料；更新时间与安排也来自该版本。</p>':''}${rows}<article class="update-row" data-update-key="financial"><h3>各公司财报与指引</h3><dl class="update-times"><div><dt>上次核查</dt><dd><details class="update-companies"><summary>查看各公司记录</summary><ul>${companyChecks}</ul></details></dd></div><div><dt>下次计划启动</dt><dd>${finances||(!updateStatus.schedule.earnings.enabled?'计划已暂停':'日期待确认')}</dd></div></dl><p class="update-note">确认财报后约 24 小时定向核查；指引修订与更正随新披露处理。周日补查未确认的下一财报日期。</p><p class="update-note">美光当前 ${esc(data.financial_period)} · 原报告发布 ${esc(data.financial_published_at)}</p>${financialWarnings.map(w=>`<p class="update-issue">${esc(w)}</p>`).join('')}</article><p class="update-footnote">上次更新是成功核查并写入新内容的时间；查新没有变化时，只记录对应核查时间。计划启动不保证资料已经核实或发布。</p><a class="update-history" href="#updates" data-panel-link="updates">来源与完整更新记录 →</a>`;
  }
  const panelWarnings=section=>updateCore.warnings(data,Date.now(),section).map(w=>`<p class="section-warning" role="status">${esc(w)}</p>`).join('');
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
    return `<div class="numbers ${compact?'compact-numbers':''}">${previous?`<span class="previous">${formatted(row.previous,row.unit)}</span><span class="arrow" aria-label="变为">→</span>`:''}<span class="current ${typeof row.current!=='number'?'text-value':''}">${formatted(row.current,row.unit)}${current&&row.unit?`<span class="unit">${esc(unitName(row.unit))}</span>`:''}</span></div>${rowChange(row)?`<div class="change-line">${esc(rowChange(row))}</div>`:''}`;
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
    return `<div class="evidence-row ledger-row"><div class="ledger-label"><span class="row-label">${esc(row.label)}</span><span class="tag-group">${tags(row)}${age.tag}</span><p class="row-period">${esc(row.period)}${esc(age.note)}</p></div><div class="ledger-value">${numberLine(row)}${trend}</div><div class="source-links">${row.source_ids.map(id=>sourceLink(id)).join('')}</div></div>`;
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
    return `<article class="card metric" id="${esc(metric.id)}"><div class="metric-top"><div class="metric-heading"><h3><span class="metric-number">${String(index+1).padStart(2,'0')}</span>${esc(metric.title)}</h3></div><p class="micro card-period">${esc(cardPeriod(metric))}</p><p class="definition">${esc(metric.definition)}</p></div>${metric.rows.slice(0,4).map(r=>evidence(r,metric)).join('')}<details class="evidence-details"><summary>${metric.rows.length>4?`展开其余 ${metric.rows.length-4} 项数据与原文位置`:'口径与原文位置'}</summary>${metric.rows.slice(4).map(r=>evidence(r,metric)).join('')}<ul class="row-basis">${metric.rows.map(rowBasis).join('')}</ul><div class="review"><h4>口径与缺失数据</h4><ul>${metric.limits.map(s=>`<li>${esc(s)}</li>`).join('')}</ul><p class="micro">引用审校 ${esc(metric.checked_at)} UTC · 下次更新 ${esc(metric.next_review)}</p></div></details><div class="interpretation"><h4>简要解读</h4>${interpretation(metric.interpretation)}${data.technology&&['supply','hbm'].includes(metric.id)?`<a class="detail-link" data-tech-link="${metric.id==='supply'?'manufacturing':'hbm-progress'}" href="#${metric.id==='supply'?'manufacturing':'hbm-progress'}">${metric.id==='supply'?'工厂产能与制程进展':'HBM 三家进度'} →</a>`:''}${metric.interpretation_sources?.length?`<div class="source-links">${metric.interpretation_sources.map(id=>sourceLink(id)).join('')}</div>`:''}</div></article>`;
  }
  function factCard(card) {
    const metric=data.metrics.find(m=>m.id===card.metric_id),row=metric.rows.find(r=>card.row_id?r.id===card.row_id:r.label===card.row_label);
    return `<article class="card fact-card"><div class="fact-label">${esc(row.label)}</div>${numberLine(row,true)}<p class="row-period">${esc(row.period)}</p><div class="tag-group">${tags(row)}</div><div class="source-links">${row.source_ids.map(id=>sourceLink(id)).join('')}</div><a class="detail-link" href="#${esc(metric.id)}" data-metric="${esc(metric.id)}">更多数据与解读 →</a></article>`;
  }
  function guidanceRow(row) {
    const actuals=guidanceActuals(row,data),change=guidanceComparison(row,data);
    const quarter=period=>period.replace(/^FY\d+\s+F?Q/,'FQ');
    const compact=value=>(row.unit==='USDm'?value/100:value).toLocaleString('en-US',{maximumFractionDigits:2});
    const forecast=row.tolerance!=null?`${compact(row.current)} ± ${compact(row.tolerance)}`:`${row.approximate?'约 ':''}${formatted(row.current,row.unit)}`;
    const sources=[...new Set([...actuals.flatMap(a=>a.source_ids),...row.source_ids])];
    const changeText=change?`${row.approximate?'约 ':''}${change.value>=0?'+':'−'}${num(Math.abs(change.value),1)}${change.unit==='%'?'%':' 个百分点'}`:'';
    return `<article class="guidance-row"><div class="row-top"><h3>${esc(row.label)}<span class="unit">${esc(unitName(row.unit))}</span></h3><span class="micro">${esc(row.period.match(/^FY\d+/)?.[0]||'')}</span></div><dl class="quarter-comparison">${actuals.map(a=>`<div><dt>${esc(quarter(a.period))} 实际</dt><dd>${formatted(a.value,row.unit)}</dd></div>`).join('')}<div class="next-quarter"><dt>${esc(quarter(row.period))} 指引</dt><dd>${forecast}</dd></div></dl>${change?`<p class="guidance-change">较 ${esc(quarter(change.period))} 实际：<strong>${changeText}</strong>${row.tolerance!=null?' <span>（指引中值）</span>':''}</p>`:''}<div class="source-links">${sources.map(id=>sourceLink(id)).join('')}</div></article>`;
  }
  function partnerMetric(row,company) {
    const source=data.sources[row.source_ids[0]],change=partnerChange(row);
    return `<tr><th scope="row"><a href="${esc(source.url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(company.name+' '+row.label+' 数据来源')}" title="${esc(row.location)}">${esc(row.label)} <span aria-hidden="true">↗</span></a><small>${esc(partnerUnits[row.unit])}${row.evidence_type!=='direct'?` · ${provenance[row.evidence_type]}`:''}</small></th><td><strong>${partnerValue(row.current,row.unit,row.digits)}</strong>${change?`<small class="partner-change">${esc(change)}</small>`:''}</td><td class="partner-previous">${partnerValue(row.previous,row.unit,row.digits)}</td></tr>`;
  }
  function partnerOutlook(item) {
    return `<div class="partner-outlook-item ${item.type==='numeric'?'numeric-outlook':''}"><div class="outlook-label"><h5>${esc(item.label)}</h5><span class="kind forecast">${esc(item.kind)}</span>${item.evidence_type!=='direct'?`<span class="basis ${esc(item.evidence_type)}">${provenance[item.evidence_type]}</span>`:''}</div><p class="outlook-period">${esc(item.period)}</p>${item.value?`<p class="outlook-value">${esc(item.value)}</p>`:''}${item.prior_guidance?`<p class="prior-guidance">前次：${esc(item.prior_guidance)}</p>`:''}${item.summary?`<p class="outlook-summary">${esc(item.summary)}</p>`:''}<p class="outlook-byline">${esc(item.speaker)} · ${esc(item.issued_at)}</p><div class="source-links">${item.source_ids.map(id=>sourceLink(id)).join('')}</div><p class="source-location">${esc(item.location)}</p></div>`;
  }
  function partnerCard(company) {
    return `<article class="card partner-card" id="partner-${esc(company.id)}"><header class="partner-header"><div><p class="partner-role">${esc(company.role)}</p><h3>${esc(company.name)}</h3></div><span class="partner-ticker">${esc(company.ticker)}</span></header><p class="partner-date">财季截至 ${esc(company.period_end)} · 发布 ${esc(company.published_at)}</p><p class="partner-scope">${esc(company.scope)}</p><div class="partner-facts"><h4>财报实绩<span>同比对照</span></h4><table class="partner-table"><caption class="sr-only">${esc(company.name)} ${esc(company.period)} 财报与上年同期比较，变化为同比</caption><thead><tr><th scope="col">指标 / 单位</th><th scope="col">本期<small>${esc(company.period)}</small></th><th scope="col">上年同期<small>${esc(company.previous_period)}</small></th></tr></thead><tbody>${company.metrics.map(r=>partnerMetric(r,company)).join('')}</tbody></table></div><details class="partner-outlook"><summary><span>指引与展望 <small>${company.outlook.length} 条</small></span><span class="disclosure-arrow" aria-hidden="true">⌄</span></summary><p class="outlook-intro">按披露时点记录 · 中文摘要</p>${company.outlook.map(partnerOutlook).join('')}</details><details class="partner-notes"><summary>数据口径与来源</summary><div>${company.metrics.map(r=>`<section><h5>${esc(r.label)}</h5>${r.note?`<p>${esc(r.note)}</p>`:''}<p>${esc(r.location)}</p><div class="source-links">${r.source_ids.map(id=>sourceLink(id)).join('')}</div></section>`).join('')}${company.notes.length?`<ul>${company.notes.map(n=>`<li>${esc(n)}</li>`).join('')}</ul>`:''}<p class="micro">核查 ${esc(company.checked_at)} UTC</p></div></details></article>`;
  }
  function groupCapex(group) {
    const companies=data.ecosystem.companies.filter(c=>c.group===group.id),total=companies.length>1?groupTotal(companies,'capex'):null;
    if(!total) return '';
    const label=companies[0].metrics.find(r=>r.id==='capex').label,ends=new Set(total.parts.map(p=>p.period_end));
    return `<article class="card group-total" aria-label="${esc(group.title)}${esc(label)}合计"><div class="row-top"><h3>${esc(group.title)}：${esc(label)}合计</h3><span class="tag-group"><span class="basis calculated">${provenance.calculated}</span></span></div><div class="numbers"><span class="previous">${partnerValue(total.previous,total.unit)}</span><span class="arrow" aria-label="变为">→</span><span class="current">${partnerValue(total.current,total.unit)}<span class="unit">${esc(partnerUnits[total.unit])}</span></span></div>${total.change?`<div class="change-line">同比 ${esc(total.change)}</div>`:''}<p class="row-note">各公司最近一个已披露财季相加，对照各自上年同期。${ends.size>1?'各公司财季截止日不同，合计不是同一日历季度。':''}</p><ul class="group-parts">${total.parts.map(p=>`<li><a href="#partner-${esc(p.id)}" data-partner="${esc(p.id)}">${esc(p.name.split(' / ')[0])}</a><span>${esc(p.period)} · 截至 ${esc(p.period_end)}</span><strong>${partnerValue(p.current,total.unit)}</strong></li>`).join('')}</ul></article>`;
  }
  // 周期 · 需求: what each cloud company itself guides for capex, beside what it last guided. Records live on the 产业链 cards.
  function capexGuidanceCard() {
    const lines=capexGuidance(data.ecosystem.companies.filter(c=>c.group==='cloud'));
    if(!lines.length) return '';
    const line=l=>`<li><a href="#partner-${esc(l.company)}" data-partner="${esc(l.company)}">${esc(l.name.split(' / ')[0])}</a><span>${esc(l.period)} · ${esc(l.issued_at)} 发布${l.prior?` · 前次 ${esc(l.prior)}`:''}</span><strong>${esc(l.value)}</strong></li>`;
    return `<article class="card capex-guidance" id="capex-guidance" aria-label="云厂商资本开支指引"><div class="row-top"><h3>云厂商资本开支指引</h3><span class="tag-group"><span class="kind forecast">公司指引</span></span></div><p class="row-note">各公司最近一次财报或业绩会给出的资本开支指引；已录入前次指引的并列显示。各家口径与期间不同，不相加。点公司名查看原文位置。</p><ul class="group-parts">${lines.map(line).join('')}</ul></article>`;
  }
  function outlookCard() {
    const items=companyOutlook(data);
    if(!items.length) return '';
    return `<section class="card metric company-outlook" id="company-outlook"><div class="metric-top"><h3>美光展望</h3><p class="definition">公司对行业供需的表述，属预测，不是实际数据。</p></div>${items.map(({metric,row})=>evidence(row,null,metric)).join('')}<details class="evidence-details"><summary>口径与原文位置</summary><ul class="row-basis">${items.map(({row})=>rowBasis(row)).join('')}</ul></details></section>`;
  }
  function trendPoints(metric,row) {
    return series.trend(data.series?.[`mu.${metric.id}.${row.id}`],{value:row.current,financial_period:data.financial_period,as_of:row.as_of});
  }
  function sparkline(points,unit) {
    if(points.length<2) return '';
    const w=200,h=36,pad=5,values=points.map(p=>p.value),min=Math.min(...values),max=Math.max(...values),span=max-min||1;
    const xy=points.map((p,i)=>[pad+i*(w-2*pad)/(points.length-1),h-pad-(p.value-min)/span*(h-2*pad)]);
    const label=points.map(p=>`${p.period} ${formatted(p.value,unit)}${unitName(unit)}`).join('；');
    return `<figure class="sparkline"><svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="${esc(label)}"><polyline points="${xy.map(([x,y])=>`${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}" fill="none" vector-effect="non-scaling-stroke"/>${xy.map(([x,y],i)=>`<g><circle class="hit" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9"/><circle class="dot${i===xy.length-1?' last':''}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${i===xy.length-1?4:2.5}"/><title>${esc(points[i].period)}：${formatted(points[i].value,unit)}${esc(unitName(unit))}</title></g>`).join('')}</svg><figcaption><span>${esc(points[0].period)}</span><span>${esc(points.at(-1).period)}</span></figcaption></figure>`;
  }
  // The computed state of the back-test rule for one signal; the wording lives in monitor-core.
  function ruleLine(rule) {
    if(!rule) return '';
    const t=ruleText(rule);
    return `<span class="signal-rule ${t.tone}"><b>${esc(t.head)}</b>${esc(t.body)}</span>`;
  }
  function cycleSignal({metric,row,lead,priceLead,rule}) {
    const value=typeof row.current==='number'?`${formatted(row.current,row.unit)}${row.unit?`<span class="unit">${esc(unitName(row.unit))}</span>`:''}`:esc(row.current);
    return `<a class="card cycle-signal" href="#${esc(metric.id)}" data-metric="${esc(metric.id)}"><span class="signal-label">${metric.category==='business'?(/^[A-Za-z]/.test(row.label)?'美光 ':'美光'):''}${esc(row.label)}</span><strong class="signal-value">${value}</strong>${rowChange(row)?`<span class="change-line">${esc(rowChange(row))}</span>`:''}<span class="row-period">${esc(row.period)}</span>${sparkline(trendPoints(metric,row),row.unit)}${ruleLine(rule)}<span class="signal-lead">${esc(lead)}</span><span class="signal-lead signal-price-lead">${esc(priceLead)}</span><span class="tag-group">${tags(row)}</span></a>`;
  }
  const LOG_SHOWN=20;
  // The agent's dated cycle read and its log; shown only when the stored analysis validates against this page's data.
  function cycleRead() {
    if(!agent||!outlook?.cycle_read||agent.validate(outlook,data).length) return '';
    const render=segments=>segments.map(s=>s.text!==undefined?esc(s.text):`<b class="ao-value">${esc(s.value)}</b>`).join('');
    const log=outlook.cycle_log,tally=agent.gradeTally(log);
    const items=log.slice(-LOG_SHOWN).reverse().map(e=>`<li><span class="cr-day">${esc(e.at)}</span><span class="cr-call ${esc(e.call)}">${esc(agent.calls[e.call])}</span><span class="cr-text">${render(agent.logSegments(e))}</span><span class="cr-grade">${e.grade?`${esc(agent.grades[e.grade.result])} · ${esc(e.grade.basis)}`:'待评分'}</span></li>`).join('');
    return `<section class="card cycle-read" id="cycle-read" aria-label="Agent 周期判断"><div class="cr-head"><span class="ao-label">Agent 周期判断</span><span class="cr-call ${esc(outlook.cycle_read.call)}">${esc(agent.calls[outlook.cycle_read.call])}</span><span class="ao-date">${esc(log.at(-1).at)}</span></div><p class="cr-line">${render(agent.segments(outlook.cycle_read.text,data))}</p><details class="cr-log"><summary>判断记录 ${log.length} 条${log.length>LOG_SHOWN?`（显示最近 ${LOG_SHOWN} 条）`:''} · ${tally.graded?`已评分 ${tally.graded} 条，应验 ${tally.hits} 条${tally.quarters?`（对应 ${tally.quarters} 个财季）`:''}`:'尚无评分'}</summary><ul>${items}</ul><p class="ao-note">每次例行核查记录一条判断。目标季度的美光 DRAM 售价与韩国央行 DRAM 出口价格指数公布后评分；同一财季内的多条判断对应同一次检验，不是多次独立应验。评分规则见 MONITORING.md。由 AI agent 依据本站数据撰写，不构成投资建议。</p></details></section>`;
  }
  function spotPremiumCard() {
    const pairs=spotPremiums(data);
    if(!pairs.length) return '';
    const sign=v=>`${v>0?'+':v<0?'−':''}${num(Math.abs(v),1)}%`;
    // The premium inherits its inputs' provenance: a secondary-sourced contract price is tagged as such.
    const inputs=[...new Set(pairs.flatMap(p=>[p.spot.evidence_type,p.contract.evidence_type]).filter(t=>t!=='direct'&&provenance[t]))];
    return `<article class="card group-total spot-premium" aria-label="现货较合同价"><div class="row-top"><h3>现货较合同价</h3><span class="tag-group"><span class="basis calculated">${provenance.calculated}</span>${inputs.map(t=>`<span class="basis ${esc(t)}">含${provenance[t]}</span>`).join('')}</span></div>${pairs.map(p=>`<div class="premium-row"><span class="premium-label">${esc(p.label)}</span><strong class="premium-value">${sign(p.premium)}</strong><span class="row-period">现货 ${formatted(p.spot.current,p.spot.unit)} 美元（${esc(p.spot.as_of||p.spot.period)}）· 合同 ${formatted(p.contract.current,p.contract.unit)} 美元（${esc(p.contract.as_of||p.contract.period)}）</span></div>`).join('')}<p class="row-note">现货 ÷ 合同价 − 1，取同规格的最新读数，两者日期不同。现货高于合同价表示短期买盘更紧；本站从 2026 年 10 月起记录，历史不足以回测。</p></article>`;
  }
  function makersCard() {
    const lines=makerLines(data),groups=[['capex','资本开支'],['inventory','期末存货']].map(([id,title])=>({title,lines:lines.filter(l=>l.group===id)})).filter(g=>g.lines.length>1);
    if(!groups.length) return '';
    const part=l=>`<li><a href="${esc(l.href)}"${l.id==='micron'?` data-metric="${esc(l.href.slice(1))}"`:` data-partner="${esc(l.id)}"`}>${esc(l.name.split(' / ')[0])}</a><span>${esc(l.scope)} · ${esc(l.period)}${l.change?` · ${esc(l.basis)} ${esc(l.change)}`:''}</span><strong>${partnerValue(l.current,l.unit,l.digits)}<small> ${esc(partnerUnits[l.unit])}</small></strong></li>`;
    return `<article class="card group-total makers" aria-label="存储厂资本开支与存货对照"><div class="row-top"><h3>存储厂对照：资本开支与存货</h3><span class="tag-group"><span class="basis calculated">${provenance.calculated}</span></span></div>${groups.map(g=>`<h4 class="makers-group">${esc(g.title)}</h4><ul class="group-parts">${g.lines.map(part).join('')}</ul>`).join('')}<p class="row-note">各公司最近一个已披露财季，数值取自“公司”与“产业链”的同一条记录。口径不同，不相加${lines.some(l=>l.id==='samsung')?'：三星为集团合计（含手机、显示等业务）':''}；每行标明对照上年同期（同比）还是上一季（环比）。</p></article>`;
  }
  function inventoryRatioCard() {
    const r=datedRatio(data,inventoryRatio.metric,inventoryRatio.numerator,inventoryRatio.denominator);
    if(!r) return '';
    const points=[...r.history,{as_of:r.as_of,value:r.value}].slice(-series.windows.observation).map(p=>({period:p.as_of,value:p.value}));
    const previous=r.history.at(-1);
    return `<article class="card group-total inventory-ratio" aria-label="韩国电子零件·计算机·通信设备业库存/出货比"><div class="row-top"><h3>韩国电子零件·计算机·通信设备业库存 / 出货比</h3><span class="tag-group"><span class="basis calculated">${provenance.calculated}</span></span></div><div class="numbers">${previous?`<span class="previous">${num(previous.value,2)}</span><span class="arrow" aria-label="变为">→</span>`:''}<span class="current">${num(r.value,2)}</span></div><p class="row-period">${esc(r.as_of)}${previous?` vs ${esc(previous.as_of)}`:''}</p>${sparkline(points,'')}<p class="row-note">库存指数 ÷ 出货指数（KSIC 26，半导体为最大组成）。比值上升表示出货放缓、库存累积；回测中 2022 年见顶前约 5 个月先转弱，但误报较多，未列入周期信号。</p></article>`;
  }
  // In-page jump links for a long panel; the address change is followed by navigateHash.
  const jumps=(label,links)=>`<nav class="company-jumps" aria-label="${esc(label)}">${links.map(l=>`<a href="${esc(l.href)}">${esc(l.title)}</a>`).join('')}</nav>`;
  function cycle() {
    const sections=cycleLayout(data);
    return `<div class="data-heading"><h2>周期跟踪</h2></div><p class="section-intro">价格、供给与需求的行业资料。行业估计、报价与预测分别标识；美光自身财务见“公司”。</p>${jumps('周期分节跳转',[{href:'#cycle-signals',title:'周期信号'},...sections.map(s=>({href:`#cycle-${s.id}`,title:s.title}))])}${cycleRead()}<div class="section-heading stacked cycle-section" id="cycle-signals"><h2>周期信号</h2><span class="small">经 2018、2022 年两次见顶回测仍领先的指标 · 点击查看来源</span></div><div class="signal-grid">${cycleSignals(data).map(cycleSignal).join('')}</div><p class="signal-note">${esc(cyclePriceNote)}${highLine()?`MU 最新常规收盘（${date(data.quote.as_of)}）${highLine()}。`:''}</p><p class="signal-note">其他指标没有通过领先性回测或缺少可回测的历史，仍在下方各卡片中列示。<a href="https://github.com/peterliu2357-sky/mu-checklist/blob/main/docs/CYCLE-BACKTEST.md" target="_blank" rel="noopener noreferrer">回测方法与结果 ↗</a></p>${sections.map(s=>`<section class="cycle-section" id="cycle-${esc(s.id)}" aria-label="${esc(s.title)}"><div class="section-heading"><h2>${esc(s.title)}</h2></div>${s.metrics.map(m=>metricCard(m,data.metrics.indexOf(m),{skip:isCompanyRow})).join('')}${s.id==='price'?spotPremiumCard():''}${s.id==='supply'?makersCard()+inventoryRatioCard()+technology.hbmProgress(data):''}${s.id==='demand'?data.ecosystem.groups.map(groupCapex).join('')+capexGuidanceCard():''}</section>`).join('')}`;
  }
  function ecosystem() {
    const e=data.ecosystem;
    return `<div class="data-heading"><h2>产业链跟踪</h2><span>${e.companies.length} 家公司</span></div><p class="section-intro">客户投入、算力建设与存储供给。</p><div class="ecosystem-tabs" role="group" aria-label="产业链分组">${e.groups.map(g=>`<button type="button" data-ecosystem-group="${esc(g.id)}" aria-pressed="${g.id===ecosystemGroup}">${esc(g.title)}<span>${e.companies.filter(c=>c.group===g.id).length}</span></button>`).join('')}</div>${e.groups.map(g=>`<section class="ecosystem-group" id="ecosystem-${esc(g.id)}" aria-label="${esc(g.title)}" ${g.id===ecosystemGroup?'':'hidden'}><p class="group-description">${esc(g.description)}</p><nav class="company-jumps" aria-label="${esc(g.title)}公司跳转">${e.companies.filter(c=>c.group===g.id).map(c=>`<a href="#partner-${esc(c.id)}" data-partner="${esc(c.id)}">${esc(c.name.split(' / ')[0])}</a>`).join('')}</nav>${e.companies.filter(c=>c.group===g.id).map(partnerCard).join('')}</section>`).join('')}<p class="ecosystem-footnote">资本开支涵盖设备、网络与厂房等投入；内存采购未单独披露。产业链资料核查 ${checkDate(e.checked_at)}。</p>`;
  }
  function selectEcosystemGroup(group) {
    if(!data.ecosystem.groups.some(g=>g.id===group)) return;
    ecosystemGroup=group;
    document.querySelectorAll('.ecosystem-group').forEach(el=>el.hidden=el.id!==`ecosystem-${group}`);
    document.querySelectorAll('[data-ecosystem-group]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.ecosystemGroup===group)));
  }
  function calendarView(){
    const companies=[{id:'micron',name:'美光',period:data.financial_period,published_at:data.financial_published_at},...data.ecosystem.companies];
    const now=Date.now(),states=updateCore.states(data,now),unrecorded=(data.monitoring?.calendar||[]).filter(e=>e.scheduled_at.slice(0,10)>(companies.find(c=>c.id===e.company_id)?.published_at||'').slice(0,10)).sort((a,b)=>Date.parse(a.scheduled_at)-Date.parse(b.scheduled_at));
    // An event whose time has passed but whose report is not yet in the record is shown as released and pending, never as upcoming.
    const released=e=>e.confirmation==='confirmed'&&Date.parse(e.scheduled_at)<=now,upcoming=unrecorded.filter(e=>!released(e)),pending=unrecorded.filter(released);
    const eventCard=e=>`<article class="card event${released(e)?' event-pending':''}"><p class="micro">${released(e)?'已发布 · 本页待录入':e.confirmation==='confirmed'?'已确认':Date.parse(e.scheduled_at)<=now?'预计日期已过 · 待确认':'预计'} · ${esc(e.period)}</p><h3>${esc(e.title)}</h3><p>${date(e.scheduled_at,true)}</p><div class="source-links">${e.source_ids.map(id=>sourceLink(id)).join('')}</div></article>`;
    return `${[...pending,...upcoming].map(eventCard).join('')}<details class="card calendar-details"><summary>查看 ${companies.length} 家公司披露日程</summary><div>${companies.map(c=>{const state=states.find(s=>s.key==='company:'+c.id),next=upcoming.find(e=>e.company_id===c.id),waiting=pending.find(e=>e.company_id===c.id);return `<article class="calendar-company"><h3>${esc(c.name)}</h3><p>${esc(c.period)} · 披露 ${esc(c.published_at)}</p>${waiting?`<p>${esc(waiting.period)} 已于 ${date(waiting.scheduled_at)} 发布，待录入</p>`:''}<p>${next?`下次：${date(next.scheduled_at,true)}`:waiting?'':'下次披露日期待确认'}</p><p class="micro">${esc(state.check_kind)} ${checkDate(state.checked_at)}</p></article>`;}).join('')}</div></details>`;
  }
  // The latest close against the highest close of the past 52 weeks: a stored fact, shown without comment.
  function highLine() {
    const h=priceVsHigh(data.quote);
    if(!h) return '';
    return h.atHigh?'为近 52 周最高收盘':`较近 52 周最高收盘 $${num(h.high)}（${esc(h.date)}）低${Math.abs(h.percent)<0.05?'不足 0.1':` ${num(Math.abs(h.percent),1)}`}%`;
  }
  function quoteLine() {
    const q=data.quote,change=Number.isFinite(q.previous_close)&&q.previous_close>0?rowChange({current:q.price,previous:q.previous_close,unit:'USD'}):'';
    return `<div class="quote-line"><span>MU 常规收盘</span><strong>$${num(q.price)}</strong>${change?`<span class="quote-change">较前一交易日 ${esc(change)}</span>`:''}<span>${date(q.as_of)}</span>${sourceLink(q.source_id)}${highLine()?`<span class="quote-high">${highLine()}</span>`:''}</div>`;
  }
  // A long reading shows its opening sentences; the rest opens on request, so a card stays scannable on a phone.
  function interpretation(value) {
    const full=String(value||''),stop=full.indexOf('。',100),cut=full.length>220&&stop>0&&stop<full.length-60?stop+1:0;
    return cut?`<p>${esc(full.slice(0,cut))}</p><details class="interp-more"><summary>展开其余解读</summary><p>${esc(full.slice(cut))}</p></details>`:`<p>${esc(full)}</p>`;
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
    return `<section class="card ao-verdict" id="agent-outlook" aria-label="Agent 结论"><div class="ao-head"><span class="ao-label">Agent 结论</span><span class="ao-stance ${esc(outlook.stance)}">${esc(agent.stances[outlook.stance])}</span><span class="ao-date">${esc(date(outlook.generated_at))} 生成</span></div><p class="ao-summary">${text(outlook.summary)}</p>${shifts}${cycleLine}</section>${quoteLine()}${changes}${signals}<p class="ao-hint">点开每一节查看具体分析与所依据的数据。</p>${sections}<p class="ao-note">由 AI agent 仅根据本站已发布的数据撰写，每条结论列出引用的指标，数字随站内数据显示；不构成投资建议。依据 ${esc(outlook.financial_period)} 财报及截至生成日的行业与产业链数据。</p><a class="all-data" href="#overview-data" data-panel-link="overview-data">查看关键数据与公司指引 →</a>`;
  }
  const overviewViews={analysis:'Agent 分析',data:'关键数据'};
  function selectOverviewView(view) {
    overviewView=overviewViews[view]?view:'analysis';
    document.querySelectorAll('[data-overview-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.overviewView===overviewView)));
    for(const id of Object.keys(overviewViews)){const el=document.getElementById(`overview-${id}`);if(el)el.hidden=id!==overviewView;}
  }
  // 总览 opens on the agent's conclusion; the key figures sit one sub-tab down. Without a valid analysis the figures are the page.
  function overview() {
    const analysis=agentAnalysis();
    if(!analysis) return keyData();
    return `<div class="ecosystem-tabs" role="group" aria-label="总览视图">${Object.entries(overviewViews).map(([id,title])=>`<button type="button" data-overview-view="${id}" aria-pressed="${id===overviewView}">${title}</button>`).join('')}</div><section id="overview-analysis" aria-label="Agent 分析" ${overviewView==='analysis'?'':'hidden'}>${analysis}</section><section id="overview-data" aria-label="关键数据" ${overviewView==='data'?'':'hidden'}>${keyData()}</section>`;
  }
  function keyData() {
    return `<div class="data-heading"><h2>关键数据</h2><span>${esc(data.financial_period)}</span></div><p class="section-intro">财季截至 ${esc(data.financial_as_of)} · 发布 ${esc(data.financial_published_at)}</p>${quoteLine()}<div class="fact-grid">${data.overview.fact_cards.map(factCard).join('')}</div><a class="all-data" href="#business" data-panel-link="business">查看全部公司数据 →</a><a class="all-data" href="#industry" data-panel-link="industry">查看周期信号：价格、供给与需求 →</a>${technology.highlights(data)}<div class="section-heading" id="guidance"><h2>下一季公司指引</h2><span class="small">预测 · 尚未实现</span></div><section class="card guidance-card">${data.guidance.map(guidanceRow).join('')}</section><a class="all-data" href="#ecosystem" data-panel-link="ecosystem">查看产业链数据与指引 →</a><div class="section-heading"><h2>披露日程</h2></div>${calendarView()}<div class="section-heading"><h2>尚未取得的数据</h2></div><ul class="gap-list">${data.overview.gaps.map(g=>`<li>${esc(g)}</li>`).join('')}</ul>`;
  }
  function updates() {
    return `<section class="card update-status"><div class="line"><span>最近全量原文核查</span><strong>${checkDate(data.last_successful_check_at,true)}</strong></div><div class="line"><span>最近引用审校</span><strong>${checkDate(data.last_source_audit_at,true)}</strong></div><div class="line"><span>财报覆盖期间</span><strong>${esc(data.financial_period)}<br><span>截至 ${esc(data.financial_as_of)}</span></strong></div><div class="line"><span>持续核查</span><strong>${data.automation.enabled?esc(data.automation.cadence):'尚未启用'}</strong></div><p>${esc(data.automation.note)} 核查日不等于原始发布日期，引用审校也不等于行情更新。核查时间用 UTC；交易与活动时间用 ET。</p><button class="button" id="refresh-data" style="margin-top:14px">载入最新记录</button><p id="refresh-state" role="status"></p></section><div class="section-heading"><h2>证据标记</h2></div><div class="provenance-key"><p><b>直接披露</b>：来源明确给出这个指标。</p><p><b>本页计算</b>：由已列明输入及公式计算。</p><p><b>间接指标</b>：用于侧面观察另一变量，不能替代其直接数据。</p><p><b>媒体转引</b>：已核对转引报道，未读取原始表格。</p><p><b>未取得</b>：暂无可核实数值。</p><p>“直接披露”标明证据来源；是否为实际、估计或预测，以旁边的类型标签为准。</p></div><div class="section-heading"><h2>数据来源</h2></div><details class="source-directory"><summary>查看全部 ${Object.keys(data.sources).length} 个来源</summary><input type="search" id="source-filter" class="source-filter" placeholder="按名称、机构或日期筛选" aria-label="筛选数据来源"><p class="source-count" id="source-count" role="status"></p>${Object.entries(data.sources).map(([id,s])=>`<div class="source-entry">${sourceLink(id,true)}<p>${esc(s.locator||'')}<br>${esc(s.type)} · 发布 ${esc(s.published_at||'未标注')} · 核查 ${esc(s.checked_at)} UTC</p></div>`).join('')}</details><div class="section-heading"><h2>修订记录</h2></div><ol class="timeline">${data.changes.slice(0,5).map(c=>`<li><time>${esc(c.date)}</time><h3>${esc(c.title)}</h3><p>${esc(c.text)}</p></li>`).join('')}</ol><div class="section-heading"><h2>核查记录</h2></div><ol class="timeline">${data.check_log.slice(0,7).map(c=>`<li><time>${checkDate(c.at,true)} · ${esc(({full:'全量原文',micron:'美光财报',industry:'行业资料',quote:'常规收盘',ecosystem:'产业链财报',source_audit:'引用审校',discovery:'公告查新',news:'AI 动态',calendar:'披露日程',maintenance:'更新规则',batch:'定向更新'})[c.scope]||c.scope)} · ${c.status==='success'?'完成':c.status==='failed'?'未完成':'部分完成'}</time><p>${esc(c.text)}</p></li>`).join('')}</ol><div class="section-heading"><h2>口径说明</h2></div><ul class="method">${data.methodology.map(s=>`<li>${esc(s)}</li>`).join('')}</ul>`;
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
    document.getElementById('panel-overview').innerHTML=panelWarnings('overview')+overview();
    document.getElementById('panel-industry').innerHTML=panelWarnings('industry')+cycle();
    for(const category of ['business']) {
      const manufacturing=category==='business'?technology.manufacturing(data):'';
      const title=category==='business'?(manufacturing?'财务与经营数据':'公司数据'):'行业数据';
      const intro=category==='business'?'财务金额为亿美元；FQ 为美光财季。各项附来源和原文位置。':'行业估计、报价与预测分别标识；用于观察终端消耗的间接指标单独说明。';
      const heading=`<h2>${title}</h2>`;
      document.getElementById(`panel-${category}`).innerHTML=panelWarnings(category)+heading+`<p class="section-intro">${intro}</p>${jumps('公司数据跳转',[...data.metrics.filter(m=>m.category===category).map(m=>({href:`#${m.id}`,title:m.title})),...(manufacturing?[{href:'#manufacturing',title:'制造与技术'}]:[])])}${outlookCard()}${data.metrics.map((m,i)=>m.category===category?metricCard(m,i):'').join('')}`+manufacturing;
    }
    document.getElementById('panel-updates').innerHTML=updates();
    document.getElementById('panel-ecosystem').innerHTML=panelWarnings('ecosystem')+ecosystem();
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
