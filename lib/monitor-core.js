/* Facts first. Data, provenance and short interpretations are kept separate. */
(function () {
  'use strict';
  
  const num = (value,digits=2) => Number(value).toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits});
  const provenance={direct:'直接披露',calculated:'本页计算',proxy:'间接指标',secondary:'媒体转引',unavailable:'未取得'};
  function rowChange(row) {
    if(row.change) return row.change;
    if(typeof row.current!=='number'||typeof row.previous!=='number') return '';
    const change=row.current-row.previous,sign=change>0?'+':change<0?'−':'';
    if(row.unit==='pct') return `${sign}${num(Math.abs(change),1)} 个百分点`;
    if(row.previous===0) return '';
    return `${sign}${num(Math.abs(change/row.previous)*100,1)}%`;
  }
  function guidanceActuals(row, dataset) {
    return (row.actuals||[]).map(ref=>{
      const source=dataset.metrics.find(m=>m.id===ref.metric_id)?.rows.find(r=>ref.row_id?r.id===ref.row_id:r.label===ref.row_label);
      return {...ref,value:source?.[ref.field],unit:source?.unit,source_ids:source?.source_ids||[]};
    });
  }
  function guidanceComparison(row,dataset) {
    const actuals=guidanceActuals(row,dataset),latest=actuals[actuals.length-1];
    if(!latest||!Number.isFinite(latest.value)||latest.value===0||!Number.isFinite(row.current)) return null;
    const difference=row.unit==='pct'?row.current-latest.value:(row.current/latest.value-1)*100;
    return {period:latest.period,value:difference,unit:row.unit==='pct'?'个百分点':'%'};
  }
  const partnerUnits={USDm:'亿美元',TWDb:'十亿新台币',KRWt:'万亿韩元',pct:'%'};
  function partnerValue(value,unit,digits) {
    if(!Number.isFinite(value)) return '—';
    return num(unit==='USDm'?value/100:value,digits??(unit==='pct'?1:2));
  }
  function partnerChange(row) {
    if(row.change) return row.change;
    if(!Number.isFinite(row.current)||!Number.isFinite(row.previous)) return '';
    const delta=row.current-row.previous,sign=delta>0?'+':delta<0?'−':'';
    if(row.unit==='pct') return `${sign}${num(Math.abs(delta),1)} 个百分点`;
    if(row.change_mode==='absolute'||row.previous<=0) return `${sign}${partnerValue(Math.abs(delta),row.unit,row.digits)} ${partnerUnits[row.unit]}`;
    return `${sign}${num(Math.abs(delta/row.previous)*100,1)}%`;
  }
  // Sums one row id across a group only when every company reports it in the same unit with a prior-year value.
  // Each company's own numeric capex guidance, read from the outlook entries on its 产业链 card, so the companies can be compared in one place.
  // An entry counts by its id. Other ids (next_year, for one) mean different things on different cards and stay on the card.
  const CAPEX_GUIDANCE_IDS=['capex','annual_capex'];
  function capexGuidance(companies) {
    return companies.flatMap(c=>(c.outlook||[]).filter(o=>CAPEX_GUIDANCE_IDS.includes(o.id)&&o.type==='numeric'&&o.value).map(o=>({company:c.id,name:c.name,period:o.period,issued_at:o.issued_at,value:o.value,prior:o.prior_guidance||null})));
  }
  function groupTotal(companies,rowId) {
    const rows=companies.map(c=>({company:c,row:c.metrics.find(r=>r.id===rowId)}));
    if(!rows.length||rows.some(({row})=>!row||!Number.isFinite(row.current)||!Number.isFinite(row.previous)||row.unit!==rows[0].row?.unit)) return null;
    const current=rows.reduce((t,{row})=>t+row.current,0),previous=rows.reduce((t,{row})=>t+row.previous,0);
    return {unit:rows[0].row.unit,current,previous,change:partnerChange({current,previous,unit:rows[0].row.unit}),parts:rows.map(({company,row})=>({id:company.id,name:company.name,period:company.period,period_end:company.period_end,current:row.current,source_ids:row.source_ids}))};
  }
  // Cycle tab sections and its signal row. Each signal points at a stored row, so a number is kept once and shown twice.
  const cycleSections=[{id:'price',title:'价格',metrics:['contract']},{id:'supply',title:'供给',metrics:['supply','peers']},{id:'demand',title:'需求',metrics:['demand']}];
  // Only rows that turned at least a quarter before Micron's gross margin at both the 2018 and 2022 peaks under both
  // warning rules of the back-test (docs/CYCLE-BACKTEST.md); tests/cycle.test.mjs checks this list against its results.
  const cycleSignalRefs=[
    {metric:'demand',row:'korea_semi_exports',lead:'回测：2018、2022 年毛利率见顶前约 6 个月先转弱（2022 年比售价见顶晚约 3 个月）',priceLead:'回测：2018、2022 年比美光股价高点只早 1–3 个月'},
    {metric:'inventory',row:'days',lead:'回测：2018、2022 年毛利率见顶前 5–8 个月先转弱（较严规则下 2022 年比售价见顶晚约 4 个月）',priceLead:'回测：比美光股价高点早 5 个月（2018 年）和半个月（2022 年，较严规则）'}];
  // Shown under the signal row; tests/cycle.test.mjs checks its figures against research/cycle-backtest/price-turns.json.
  const cyclePriceNote='回测以美光毛利率见顶为准。2018、2022 年美光股价高点比毛利率见顶的财季末早 3–5 个月，到该财季末股价已较高点低 16%–23%，所以这两项信号相对股价的提前量更短；这是历史先后顺序，不是对股价的判断。';
  // Same-spec spot and contract rows on the price card; the premium is computed on the page, not stored.
  const spotContractPairs=[{spot:'ddr4_spot',contract:'ddr4_contract',label:'DDR4 8Gb'},{spot:'ddr5_spot',contract:'ddr5_contract',label:'DDR5 16Gb'}];
  // Micron's own outlook is stored with the supply forecasts but read on the company tab.
  const companyRows=[['supply','micron_outlook']];
  const isCompanyRow=(metric,row)=>companyRows.some(([m,r])=>m===metric.id&&r===row.id);
  function companyOutlook(data) {
    return companyRows.map(([metricId,rowId])=>{const metric=data.metrics.find(m=>m.id===metricId),row=metric?.rows.find(r=>r.id===rowId);return row?{metric,row}:null;}).filter(Boolean);
  }
  // The back-test's warning rule, applied to the readings on the page so the state of each signal is computed, not judged.
  // Same arithmetic as research/cycle-backtest/backtest.py (yoy, then warnings under the fresh rule): the year-on-year change
  // of a 3-month average (or of the quarter) must move the same way `confirm` periods in a row by at least `threshold`
  // percentage points. Thresholds are the back-test's own (results.json); tests/cycle.test.mjs keeps them equal.
  const cycleRules={'demand.korea_semi_exports':{step:'month',invert:false,threshold:2.03},'inventory.days':{step:'quarter',invert:true,threshold:9.9}};
  // `valid` is how long the back-test keeps a warning in force: 18 months.
  const ruleShape={month:{year:12,average:3,confirm:3,valid:18,unit:'个月'},quarter:{year:4,average:1,confirm:2,valid:6,unit:'季'}};
  const periodIndex=key=>{let m=/^(\d{4})-(\d{2})$/.exec(key||'');if(m)return Number(m[1])*12+Number(m[2])-1;m=/^FY(\d{4}) Q([1-4])$/.exec(key||'');return m?Number(m[1])*4+Number(m[2])-1:null;};
  // readings: [{key,value}] oldest first, live reading last. Only the unbroken run of periods ending at the live reading is used.
  function ruleReading(readings,rule) {
    const {year,average,confirm,valid}=ruleShape[rule.step],need=year+average+confirm;
    let run=[];
    for(const r of readings){const i=periodIndex(r.key);if(i===null||!Number.isFinite(r.value)||r.value<=0){run=[];continue;}if(run.length&&i!==run.at(-1).i+1)run=[];run.push({i,key:r.key,value:r.value});}
    if(run.length<need) return {state:'insufficient',have:run.length,need,confirm,threshold:rule.threshold,step:rule.step};
    const mean=(to)=>{let t=0;for(let k=to-average+1;k<=to;k++)t+=run[k].value;return t/average;};
    const growth=[];
    for(let k=year+average-1;k<run.length;k++)growth.push({i:run[k].i,key:run[k].key,value:(mean(k)/mean(k-year)-1)*100});
    // "Worse" is a falling growth rate, or a rising one for inventory-type readings.
    const worse=(a,b)=>rule.invert?b.value>a.value:b.value<a.value,better=(a,b)=>rule.invert?b.value<a.value:b.value>a.value;
    const streak=(test,end)=>{let n=0;for(let k=end;k>0&&test(growth[k-1],growth[k]);k--)n++;return n;};
    const at=end=>{if(end<confirm)return 'none';const move=Math.abs(growth[end].value-growth[end-confirm].value);
      return move>=rule.threshold&&streak(worse,end)>=confirm?'peak':move>=rule.threshold&&streak(better,end)>=confirm?'trough':'none';};
    // Every period at which a warning newly appeared (the back-test's fresh rule), oldest first.
    const warnings=[];
    for(let k=confirm,previous='none';k<growth.length;k++){const s=at(k);if(s!=='none'&&s!==previous)warnings.push({kind:s,key:growth[k].key,age:growth.at(-1).i-growth[k].i});previous=s;}
    // As in the back-test, the latest warning stays in force for `valid` periods or until a warning of the other kind,
    // whether or not its condition still holds in the latest period (`holds`). A condition that has held without a break
    // for longer than that issues no new warning, so the old one also stands for as long as it holds.
    const end=growth.length-1,now=at(end),latest=warnings.at(-1)||null,standing=latest&&(latest.age<=valid||latest.kind===now)?latest:null;
    return {state:standing?standing.kind:'none',holds:now!=='none',since:standing?standing.key:null,valid,growth:growth.slice(-(confirm+1)).map(({key,value})=>({key,value})),worse:streak(worse,end),better:streak(better,end),latest:latest&&{kind:latest.kind,key:latest.key},warnings:warnings.map(({kind,key})=>({kind,key})),confirm,threshold:rule.threshold,step:rule.step,invert:rule.invert};
  }
  // The rule reading in words: {tone, head, body}. Kept here so tests pin every sentence the card can show.
  function ruleText(rule) {
    const {unit}=ruleShape[rule.step]||ruleShape.month,name={peak:'见顶预警',trough:'转好信号'};
    if(rule.state==='insufficient') return {tone:'pending',head:'规则读数：历史不足',body:`按回测规则需连续 ${rule.need} ${unit}读数，现有 ${rule.have} ${unit}，暂不能判断是否触发。`};
    const pct=v=>{const r=Math.round(v*10)/10;return `${r>0?'+':r<0?'−':''}${num(Math.abs(r),1)}%`;};
    const basis=`${rule.step==='quarter'?'同比':'三个月均值同比'}${rule.invert?'（上升为转弱）':''}`,path=rule.growth.map(g=>pct(g.value)).join(' → ');
    const count=rule.worse?`已连续转弱 ${rule.worse} ${unit}`:rule.better?`已连续转好 ${rule.better} ${unit}`:'本期持平';
    const bar=`触发需连续 ${rule.confirm} ${unit}同向且累计至少 ${rule.threshold} 个百分点`,kept=`按回测，预警自触发起保留 ${rule.valid} ${unit}，出现反向信号时提前结束`;
    if(rule.state==='none') return {tone:'quiet',head:`规则读数：未触发${rule.latest?`（上一次：${rule.latest.key} ${name[rule.latest.kind]}，已过期）`:''}`,body:`${basis} ${path}；${count}（${bar}）。`};
    // An all-clear is worded as the absence of a peak warning first: that is the question the reader brings to the card.
    const head=rule.state==='trough'?(rule.holds?`规则读数：本指标未触发见顶预警，同比仍在${rule.invert?'走低':'走高'}`:`规则读数：本指标未触发见顶预警，转好信号仍有效（${rule.since} 触发）`):rule.holds?'规则读数：已触发见顶预警':`规则读数：见顶预警仍有效（${rule.since} 触发）`;
    return {tone:rule.state==='peak'?'fired':'cleared',head,body:rule.holds?`${basis} ${path}；${count}（${bar}）。`:`${basis} ${path}；${count}，本期条件不再成立。${kept}。`};
  }
  function signalReadings(data,metric,row) {
    const past=(data.series?.[`mu.${metric.id}.${row.id}`]||[]).map(p=>({key:p.financial_period||p.as_of,value:p.value}));
    return [...past,{key:metric.category==='business'?data.financial_period:row.as_of,value:row.current}];
  }
  function cycleSignals(data) {
    return cycleSignalRefs.map(({metric:metricId,row:rowId,lead,priceLead})=>{const metric=data.metrics.find(m=>m.id===metricId),row=metric?.rows.find(r=>r.id===rowId);const rule=cycleRules[`${metricId}.${rowId}`];return row&&row.evidence_type!=='unavailable'?{metric,row,lead,priceLead,rule:rule?ruleReading(signalReadings(data,metric,row),rule):null}:null;}).filter(Boolean);
  }
  // Where the latest regular close stands against the highest close of the past 52 weeks; null until the quote job has stored one.
  function priceVsHigh(quote) {
    if(!Number.isFinite(quote?.price)||!Number.isFinite(quote?.high_52w)||quote.high_52w<=0||!quote.high_52w_date) return null;
    return {high:quote.high_52w,date:quote.high_52w_date,percent:(quote.price/quote.high_52w-1)*100,atHigh:quote.price>=quote.high_52w};
  }
  function spotPremiums(data) {
    const rows=data.metrics.find(m=>m.id==='contract')?.rows||[];
    return spotContractPairs.map(({spot:s,contract:c,label})=>{
      const spot=rows.find(r=>r.id===s),contract=rows.find(r=>r.id===c);
      if(!Number.isFinite(spot?.current)||!Number.isFinite(contract?.current)||contract.current<=0||spot.unit!==contract.unit) return null;
      return {label,spot,contract,premium:(spot.current/contract.current-1)*100};
    }).filter(Boolean);
  }
  // Ratio of two dated rows of one metric, matched on as_of: the live readings plus every past point both rows share.
  // The 周期 inventory ratio. Its two readings must describe the same month; pipeline/validate.mjs enforces this at build.
  const inventoryRatio={metric:'supply',numerator:'korea_ic_inventory',denominator:'korea_ic_shipment'};
  function datedRatio(data,metricId,numeratorId,denominatorId) {
    const rows=data.metrics.find(m=>m.id===metricId)?.rows||[],top=rows.find(r=>r.id===numeratorId),bottom=rows.find(r=>r.id===denominatorId);
    if(!Number.isFinite(top?.current)||!Number.isFinite(bottom?.current)||!top.as_of||top.as_of!==bottom.as_of||bottom.current===0) return null;
    const points=key=>new Map((data.series?.[`mu.${metricId}.${key}`]||[]).map(p=>[p.as_of,p.value]));
    const a=points(numeratorId),b=points(denominatorId);
    const history=[...a.keys()].filter(k=>Number.isFinite(b.get(k))&&b.get(k)!==0).sort().map(as_of=>({as_of,value:a.get(as_of)/b.get(as_of)}));
    return {as_of:top.as_of,value:top.current/bottom.current,history,numerator:top,denominator:bottom};
  }
  // The memory makers' capital spending and inventory side by side. Every number is stored elsewhere: Micron's own cards
  // and series, and the two peers' partner cards. Bases differ (Micron inventory compares with the prior quarter; Samsung is
  // group-wide), so each line names its scope and comparison instead of being summed.
  const makerPeers=['samsung','skhynix'];
  function makerLines(data) {
    const row=(metricId,rowId)=>data.metrics.find(m=>m.id===metricId)?.rows.find(r=>r.id===rowId);
    const quarter=/^FY(\d{4}) (Q[1-4])$/.exec(data.financial_period||''),yearAgo=quarter?`FY${quarter[1]-1} ${quarter[2]}`:null;
    const line=(group,id,name,row,period,previous,basis,href,stored={})=>Number.isFinite(row?.current)?{group,id,name,scope:row.label,period,current:row.current,previous:Number.isFinite(previous)?previous:null,unit:row.unit,digits:row.digits,change:partnerChange({current:row.current,previous,unit:row.unit,digits:row.digits,...stored}),basis,href}:null;
    const capex=row('capex','net'),inventory=row('inventory','total');
    const lines=[
      line('capex','micron','美光',capex,data.financial_period,data.series?.['mu.capex.net']?.find(p=>p.financial_period===yearAgo)?.value,'同比','#capex'),
      line('inventory','micron','美光',inventory,data.financial_period,inventory?.previous,'环比','#inventory')];
    for(const id of makerPeers) {
      const company=data.ecosystem?.companies.find(c=>c.id===id);
      if(company) for(const group of ['capex','inventory']){const r=company.metrics.find(x=>x.id===group);lines.push(line(group,id,company.name,r,company.period,r?.previous,'同比','#partner-'+id,{change:r?.change,change_mode:r?.change_mode}));}
    }
    return lines.filter(Boolean);
  }
  // Past quarters of a worded Micron disclosure (a range such as "mid-60s percent", kept as text), oldest first, then the live row.
  function wordedTrend(data,metric,row,limit=8) {
    const past=(data.series?.[`mu.${metric.id}.${row.id}`]||[]).filter(p=>p.financial_period&&typeof p.value==='string');
    if(!past.length||typeof row.current!=='string') return [];
    return [...past.map(p=>({period:p.financial_period,value:p.value})),{period:data.financial_period,value:row.current}].slice(-limit);
  }
  function cycleLayout(data) {
    const placed=new Set(cycleSections.flatMap(s=>s.metrics));
    const sections=cycleSections.map(s=>({...s,metrics:s.metrics.map(id=>data.metrics.find(m=>m.id===id&&m.category==='industry')).filter(Boolean)}));
    const other=data.metrics.filter(m=>m.category==='industry'&&!placed.has(m.id));
    if(other.length) sections.push({id:'other',title:'其他行业数据',metrics:other});
    // Supply always renders: it also holds the HBM stage row.
    return sections.filter(s=>s.metrics.length||s.id==='demand'||s.id==='supply');
  }
  function validateEcosystem(data) {
    const e=data.ecosystem;
    if(!e||!Number.isFinite(Date.parse(e.checked_at))||!Array.isArray(e.groups)||!Array.isArray(e.companies)||!e.companies.length) return false;
    const groups=new Set(e.groups.map(g=>g.id)),ids=new Set();
    const cited=r=>provenance[r.evidence_type]&&r.location&&Array.isArray(r.source_ids)&&r.source_ids.length&&r.source_ids.every(id=>/^https:\/\//.test(data.sources[id]?.url||''));
    for(const c of e.companies) {
      if(ids.has(c.id)||!groups.has(c.group)||!c.period||!c.previous_period||!c.period_end||!c.published_at||!Array.isArray(c.metrics)||!c.metrics.length||!Array.isArray(c.outlook)||!Array.isArray(c.notes)) return false;
      ids.add(c.id);
      const rowIds=new Set();
      for(const r of c.metrics) {
        if(rowIds.has(r.id)||!r.id||!r.label||!partnerUnits[r.unit]||!cited(r)||
          !(Number.isFinite(r.current)||(r.current===null&&r.evidence_type==='unavailable'))||
          !(Number.isFinite(r.previous)||r.previous===null)) return false;
        rowIds.add(r.id);
      }
      const outlookIds=new Set();
      for(const g of c.outlook) {
        if(outlookIds.has(g.id)||!g.id||!cited(g)||!g.period||!g.speaker||!Number.isFinite(Date.parse(g.issued_at))||
          !['公司指引','管理层展望','管理层观察','公司计划'].includes(g.kind)||
          !['numeric','text'].includes(g.type)||(g.type==='numeric'?!g.value:!g.summary)) return false;
        outlookIds.add(g.id);
      }
    }
    return true;
  }
  function freshness(data,now=Date.now()) {
    const updates=typeof module!=='undefined'&&module.exports?require('./update-core.js'):globalThis.MonitorUpdates;
    return updates.warnings(data,now);
  }
  function validate(data) {
    if(data?.schema_version!==2||!Array.isArray(data.metrics)||!data.metrics.length||!data.sources||!data.overview?.fact_cards) return false;
    if(data.monitoring&&(!Array.isArray(data.monitoring.checks)||!Array.isArray(data.monitoring.calendar)))return false;
    if(data.news){
      const n=data.news;
      if(!n.categories||!n.entities||!n.fact_records||!Array.isArray(n.items))return false;
      if(n.items.some(item=>!item||typeof item.id!=='string'||!Array.isArray(item.companies)||!Array.isArray(item.source_ids)||!Array.isArray(item.fact_refs)||typeof item.published_at!=='string'||typeof item.updated_at!=='string'||item.fact_refs.some(ref=>!n.fact_records[ref.record_id]?.payload||!Array.isArray(n.fact_records[ref.record_id]?.context?.sources))))return false;
    }
    if(data.technology){const tech=typeof module!=='undefined'&&module.exports?require('./technology-core.js'):globalThis.MonitorTechnology;if(!tech?.isRenderable(data))return false;}
    const ids=new Set();
    for(const m of data.metrics) {
      if(ids.has(m.id)||!['business','industry'].includes(m.category)||!Array.isArray(m.rows)||!m.rows.length) return false;
      ids.add(m.id);
      for(const r of m.rows) if(!provenance[r.evidence_type]||!r.location||!Array.isArray(r.source_ids)||r.source_ids.some(s=>!data.sources[s])) return false;
    }
    if(!Array.isArray(data.guidance)||!data.guidance.every(g=>
      Number.isFinite(g.current)&&g.source_ids?.every(id=>data.sources[id])&&
      (g.tolerance==null||(Number.isFinite(g.tolerance)&&g.tolerance>=0))&&
      g.actuals?.length===2&&guidanceActuals(g,data).every(a=>Number.isFinite(a.value)&&a.unit===g.unit)
    )) return false;
    return validateEcosystem(data)&&data.overview.fact_cards.every(c=>data.metrics.find(m=>m.id===c.metric_id)?.rows.some(r=>c.row_id?r.id===c.row_id:r.label===c.row_label));
  }
  const api={cycleSignalRefs,cycleRules,ruleReading,ruleText,signalReadings,cyclePriceNote,inventoryRatio,rowChange,freshness,isRenderable:validate,guidanceActuals,guidanceComparison,partnerValue,partnerChange,groupTotal,capexGuidance,cycleSignals,spotPremiums,priceVsHigh,datedRatio,makerLines,wordedTrend,cycleLayout,companyOutlook,isCompanyRow,validateEcosystem,provenance,partnerUnits};
  if(typeof module!=='undefined'&&module.exports) module.exports=api;
  else globalThis.MonitorCore=Object.freeze(api);
})();
