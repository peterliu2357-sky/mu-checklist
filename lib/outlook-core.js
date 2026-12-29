/* Agent outlook: a stored analysis whose every number and claim cites a fact already published on this site. */
(function () {
  'use strict';
  const core=typeof module!=='undefined'&&module.exports?require('./monitor-core.js'):globalThis.MonitorCore;
  const series=typeof module!=='undefined'&&module.exports?require('./series-core.js'):globalThis.MonitorSeries;
  const stances={positive:'整体向好',negative:'整体偏弱',wait:'待更多数据'};
  // The dated one-line cycle read on 周期. Each stamp logs it, so a later quarter's prices can grade it (MONITORING.md「周期判断」).
  const calls={rising:'上行',slowing:'上行放缓',peaking:'见顶迹象',falling:'下行',bottoming:'见底迹象'};
  const grades={hit:'应验',miss:'未应验'};
  // The conditions that would turn the read, each with where it stands today. They restate the "what would change the view" section as a list to scan.
  const signalStates={met:'已出现',partial:'部分出现',unmet:'未出现',unknown:'无数据'};
  const fields=['current','previous','change'];
  // Prose carries no quantities of its own: numbers enter only through {{ref}} tokens, so every figure is a live site value.
  const allowedDigits=/FY20\d{2}(\s*F?Q[1-4])?|20\d{2}\s*Q[1-4]|\bF?Q[1-4]\b|20\d{2}\s*(自然)?年|HBM\d[A-Z]?|L?P?DDR\d|SOCAMM\d|\d{3}\s*层/g;
  const adviceTerms=/买入|卖出|增持|减持|加仓|减仓|持有|目标价|估值|评级|股价|抄底|止损|看多|看空|做多|做空|仓位|市盈率|市净率/;
  const tokenPattern=/\{\{([^{}|]+?)(?:\|([^{}]*))?\}\}/g;
  const num=(value,digits)=>Number(value).toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits});
  const units={USDm:'亿美元',pct:'%',USD:'美元',days:'天',multiple:'倍',TWDb:'十亿新台币',KRWt:'万亿韩元',index:''};

  function format(value,unit) {
    if(value===null||value===undefined) return '未取得';
    if(typeof value!=='number') return String(value);
    const digits=unit==='pct'?1:unit==='days'||unit==='份'?0:unit==='USDm'||unit==='USD'||unit==='multiple'||unit==='index'?2:Math.abs(value)<100?2:1;
    const name=units[unit]??unit??'';
    const text=num(unit==='USDm'?value/100:value,digits);
    return `${unit==='USDm'?text.replace(/\.0+$/,''):text}${unit==='pct'?'%':name?' '+name:''}`;
  }

  // Ref ids reuse the pipeline's stable record identities (pipeline/model.mjs entries) plus series points.
  function resolve(data,ref) {
    const parts=ref.split('.');
    if(ref.startsWith('series.')) {
      const [metricId,period]=ref.slice(7).split('@'),point=data.series?.[metricId]?.find(p=>series.key(p)===period);
      const row=metricId.startsWith('mu.')?resolve(data,metricId):null;
      if(!point||!row) return null;
      return {ref,label:`${row.label} · ${period}`,current:point.value,previous:null,unit:point.unit,period,href:row.href};
    }
    if(parts[0]==='mu'&&parts.length===3) {
      const metric=data.metrics.find(m=>m.id===parts[1]),row=metric?.rows.find(r=>r.id===parts[2]);
      return row?{ref,label:row.label,current:row.current??null,previous:row.previous??null,unit:row.unit,period:row.period,change:core.rowChange(row),href:'#'+metric.id}:null;
    }
    if(parts[0]==='guidance'&&parts.length===2) {
      const row=data.guidance.find(g=>g.id===parts[1]);
      if(!row) return null;
      // Mirrors the guidance card: midpoint ± range, or "约" for approximate guidance.
      const compact=v=>num(row.unit==='USDm'?v/100:v,2).replace(/\.?0+$/,''),unit=row.unit==='pct'?'%':' '+(units[row.unit]??row.unit);
      const display=row.tolerance!=null?`${compact(row.current)} ± ${compact(row.tolerance)}${unit}`:`${row.approximate?'约 ':''}${compact(row.current)}${unit}`;
      return {ref,label:`${row.period} ${row.label}指引`,current:row.current,previous:null,unit:row.unit,period:row.period,display,href:'#guidance'};
    }
    if((parts[0]==='eco'||parts[0]==='outlook')&&parts.length===3) {
      const company=data.ecosystem.companies.find(c=>c.id===parts[1]);
      const row=company?.[parts[0]==='eco'?'metrics':'outlook'].find(r=>r.id===parts[2]);
      if(!row) return null;
      const name=company.name;
      if(parts[0]==='outlook') return {ref,label:`${name} · ${row.label}`,current:row.value??row.summary,previous:null,unit:null,period:row.period,detail:[row.summary||'',row.prior_guidance||''],href:`#partner-${company.id}`};
      return {ref,label:`${name} · ${row.label}`,current:row.current??null,previous:row.previous??null,unit:row.unit,period:company.period,change:core.partnerChange(row),href:`#partner-${company.id}`};
    }
    return null;
  }

  // Everything a token or claim can lean on: values, reported changes, guidance ranges, prior guidance.
  const snapshot=item=>({current:item.current,previous:item.previous,...(item.change?{change:item.change}:{}),...(item.display?{display:item.display}:{}),...(item.detail?{detail:item.detail}:{})});
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function tokens(text) {return [...String(text).matchAll(tokenPattern)].map(m=>({raw:m[0],ref:m[1].trim(),field:m[2]||'current',index:m.index}));}
  const signalItems=outlook=>Array.isArray(outlook.signals?.items)?outlook.signals.items:[];
  function points(outlook) {
    return [{path:'summary',text:outlook.summary,refs:outlook.summary_refs||[]},...(outlook.cycle_read?[{path:'cycle_read',text:outlook.cycle_read.text,refs:outlook.cycle_read.refs||[]}]:[]),...(outlook.sections||[]).flatMap((s,i)=>(s.points||[]).map((p,j)=>({path:`sections/${i}/points/${j}`,text:p.text,refs:p.refs||[]}))),...signalItems(outlook).map((s,i)=>({path:`signals/items/${i}`,text:s?.now,refs:Array.isArray(s?.refs)?s.refs:[]}))];
  }
  const day=at=>String(at).slice(0,10);
  // Log entries keep the values shown on the day of the read, so later data cannot rewrite what was said.
  function logEntry(outlook,data,at) {
    const r=outlook.cycle_read,values={};
    for(const t of tokens(r.text)){const item=resolve(data,t.ref);values[`${t.ref}|${t.field}`]=t.field==='change'?item?.change||'':t.field==='current'&&item?.display?item.display:format(item?.[t.field],item?.unit);}
    return {at:day(at),call:r.call,stance:outlook.stance,text:r.text,values,grade:null};
  }
  function logSegments(entry) {
    const out=[];let last=0;
    for(const t of tokens(entry.text)){if(t.index>last)out.push({text:entry.text.slice(last,t.index)});out.push({value:entry.values?.[`${t.ref}|${t.field}`]??'',ref:t.ref});last=t.index+t.raw.length;}
    if(last<entry.text.length)out.push({text:entry.text.slice(last)});
    return out;
  }
  // The latest change of stance or cycle call in the log: what the read was before, what it became and on which day.
  function lastShift(log=[],field) {
    for(let i=log.length-1;i>0;i--)if(log[i][field]&&log[i-1][field]&&log[i][field]!==log[i-1][field])return {at:log[i].at,from:log[i-1][field],to:log[i][field]};
    return null;
  }
  function citedRefs(outlook) {return [...new Set(points(outlook).flatMap(p=>[...p.refs,...tokens(p.text).map(t=>t.ref)]))];}
  const proseIssue=text=>{const prose=String(text).replace(tokenPattern,'').replace(allowedDigits,'');return /[\p{Nd}\p{No}]/u.test(prose)?'OUTLOOK_NUMBER':adviceTerms.test(text)?'OUTLOOK_ADVICE':/[{}\n]/.test(prose)?'OUTLOOK_CYCLE':null;};
  function validateCycle(outlook,data,add) {
    const r=outlook.cycle_read,log=outlook.cycle_log;
    if(r===undefined&&log===undefined) return;
    if(r!==undefined&&(!r||!calls[r.call]||typeof r.text!=='string'||!r.text.trim()||r.text.length>80||/\n/.test(r.text)||!Array.isArray(r.refs)))add('OUTLOOK_CYCLE','cycle_read','A cycle read needs a call, one line of at most 80 characters and refs');
    if(!Array.isArray(log)||!log.length){add('OUTLOOK_SNAPSHOT','cycle_log','Run outlook-stamp to log the cycle read');return;}
    for(const [i,e] of log.entries()){
      const path=`cycle_log/${i}`,keys=tokens(e.text||'').map(t=>`${t.ref}|${t.field}`);
      if(!/^\d{4}-\d{2}-\d{2}$/.test(e.at||'')||(i&&e.at<=log[i-1].at)||!calls[e.call]||(e.stance!==undefined&&!stances[e.stance])||typeof e.text!=='string'||!e.values||typeof e.values!=='object')add('OUTLOOK_CYCLE',path,'Log entries are dated once per day in order, with a call, text and frozen values');
      else if(!same(Object.keys(e.values).sort(),[...new Set(keys)].sort()))add('OUTLOOK_CYCLE',path,'Frozen values must match the tokens of the logged read exactly');
      const issue=proseIssue(e.text||'');if(issue)add(issue,path,'Logged reads follow the prose rules');
      if(e.grade!==null&&(!e.grade||!grades[e.grade.result]||!/^\d{4}-\d{2}-\d{2}$/.test(e.grade.graded_at||'')||e.grade.graded_at<e.at||typeof e.grade.basis!=='string'||!e.grade.basis.trim()||proseIssue(e.grade.basis)||(e.grade.period!==undefined&&!/^FY\d{4} Q[1-4]$/.test(e.grade.period))))add('OUTLOOK_CYCLE',`${path}/grade`,'A grade is null or {result: hit|miss, graded_at on or after the read, basis following the prose rules, optional period such as FY2027 Q1}');
    }
    const latest=log.at(-1);
    if(!r) return;
    const expected=logEntry(outlook,data,outlook.generated_at);
    if(latest.call!==r.call||(latest.stance!==undefined&&latest.stance!==outlook.stance)||latest.text!==r.text||latest.at!==expected.at||!same(latest.values,expected.values))add('OUTLOOK_SNAPSHOT','cycle_log','Run outlook-stamp to log the current cycle read with the values on the page');
  }
  // A published log only grows: earlier entries stay as they were and keep any grade, except that a grade may be
  // added and, when nothing follows it, the last entry may be replaced by a same-day re-stamp.
  function logContinues(previous=[],next=[]) {
    const strip=e=>({...e,grade:null});
    for(const [i,e] of previous.entries()){
      const n=next[i],restamp=i===previous.length-1&&next.length===previous.length&&n?.at===e.at;
      if(!n||(!restamp&&!same(strip(n),strip(e)))||(e.grade!==null&&!same(n.grade,e.grade))) return false;
    }
    return true;
  }
  function validateSignals(outlook,add) {
    const g=outlook.signals;
    if(g===undefined) return;
    const line=(v,max)=>typeof v==='string'&&v.trim()&&v.length<=max&&!/[{}]/.test(v)&&!proseIssue(v);
    if(!g||!Array.isArray(g.items)||!g.items.length||g.items.length>12||!line(g.note,60)){add('OUTLOOK_SIGNAL','signals','Signals need a note of at most 60 characters and one to twelve items');return;}
    for(const [i,s] of g.items.entries()){
      // The condition is plain words; where it stands may show site values, and its length is counted without the tokens.
      if(!s||!line(s.label,30)||!Object.hasOwn(signalStates,s.state)||typeof s.now!=='string'||s.now.replace(tokenPattern,'').length>40||/\n/.test(s.now)||!Array.isArray(s.refs))add('OUTLOOK_SIGNAL',`signals/items/${i}`,'A signal needs a label of at most 30 characters without numbers or tokens, a state (met, partial, unmet, unknown), a one-line `now` of at most 40 characters besides its tokens, and refs');
    }
  }
  function validate(outlook,data) {
    const issues=[],add=(code,path,message)=>issues.push({code,path,message});
    if(!outlook||outlook.format_version!==1){add('OUTLOOK_SHAPE','outlook','Expected format_version 1');return issues;}
    if(!stances[outlook.stance])add('OUTLOOK_STANCE','stance','Stance must be positive, negative or wait');
    if(!Number.isFinite(Date.parse(outlook.generated_at)))add('OUTLOOK_DATE','generated_at','Invalid generation time');
    if(outlook.financial_period!==data.financial_period)add('OUTLOOK_STALE','financial_period','A new reporting quarter requires a rewritten analysis');
    if(typeof outlook.summary!=='string'||!outlook.summary.trim()||outlook.summary.length>120)add('OUTLOOK_SHAPE','summary','One-line summary of at most 120 characters');
    if(!Array.isArray(outlook.sections)||!outlook.sections.length)add('OUTLOOK_SHAPE','sections','At least one section is required');
    for(const [i,s] of (outlook.sections||[]).entries()){
      if(typeof s.title!=='string'||!s.title.trim()||!Array.isArray(s.points)||!s.points.length)add('OUTLOOK_SHAPE',`sections/${i}`,'Each section needs a title and points');
      else if(/[\p{Nd}\p{No}]/u.test(s.title.replace(allowedDigits,''))||adviceTerms.test(s.title)||/[{}]/.test(s.title))add('OUTLOOK_TITLE',`sections/${i}/title`,'Titles follow the prose rules and carry no numbers or tokens');
      // The lead is the section's one-line takeaway on 总览. It restates the cited points below it, so it carries no values or tokens of its own.
      if(s.lead!==undefined&&(typeof s.lead!=='string'||!s.lead.trim()||s.lead.length>60||/[{}]/.test(s.lead)||proseIssue(s.lead)))add('OUTLOOK_LEAD',`sections/${i}/lead`,'A lead is one line of at most 60 characters that follows the prose rules and carries no numbers or tokens');
    }
    for(const p of points(outlook)) {
      if(typeof p.text!=='string'||!p.text.trim()){add('OUTLOOK_SHAPE',p.path,'Empty text');continue;}
      if(!p.refs.length)add('OUTLOOK_CITATION',p.path,'Every claim must cite at least one site metric');
      for(const t of tokens(p.text)){
        const item=resolve(data,t.ref);
        if(!fields.includes(t.field))add('OUTLOOK_TOKEN',p.path,`Unknown field ${t.field}`);
        else if(item&&(t.field==='change'?!item.change:item[t.field]===null||item[t.field]===undefined))add('OUTLOOK_TOKEN',p.path,`${t.ref} has no ${t.field} value to show`);
        if(!p.refs.includes(t.ref))add('OUTLOOK_CITATION',p.path,`Token ${t.ref} must also be listed in refs`);
      }
      const prose=p.text.replace(tokenPattern,'').replace(allowedDigits,'');
      if(/[{}]/.test(prose))add('OUTLOOK_TOKEN',p.path,'Malformed {{ref}} token');
      if(/[\p{Nd}\p{No}]/u.test(prose))add('OUTLOOK_NUMBER',p.path,'Numbers must come from {{ref}} tokens, not prose');
      if(adviceTerms.test(p.text))add('OUTLOOK_ADVICE',p.path,'No trading, valuation or rating language');
    }
    const cited=citedRefs(outlook);
    for(const ref of cited) {
      const item=resolve(data,ref);
      if(!item){add('OUTLOOK_REFERENCE',ref,'Cited metric is not published on the site');continue;}
      if(!outlook.cited?.[ref])add('OUTLOOK_SNAPSHOT',ref,'Run outlook-stamp after writing the analysis');
      else if(!same(outlook.cited[ref],snapshot(item)))add('OUTLOOK_STALE',ref,'Cited value changed since the analysis was written; re-read and rewrite or re-stamp');
    }
    for(const ref of Object.keys(outlook.cited||{}))if(!cited.includes(ref))add('OUTLOOK_SNAPSHOT',ref,'Snapshot lists a metric the analysis does not cite');
    validateSignals(outlook,add);
    validateCycle(outlook,data,add);
    return issues;
  }

  // Splits text into literal strings and resolved token values for the renderer.
  function segments(text,data) {
    const out=[];let last=0;
    for(const t of tokens(text)) {
      if(t.index>last) out.push({text:text.slice(last,t.index)});
      const item=resolve(data,t.ref);
      out.push({value:t.field==='change'?item?.change||'':t.field==='current'&&item?.display?item.display:format(item?.[t.field],item?.unit),ref:t.ref});
      last=t.index+t.raw.length;
    }
    if(last<text.length) out.push({text:text.slice(last)});
    return out;
  }

  // How the graded reads did. Reads that target the same Micron quarter are one test of the call, so the quarters are counted too.
  function gradeTally(log){
    const graded=log.filter(e=>e.grade),periods=new Set(graded.map(e=>e.grade.period).filter(Boolean));
    return {graded:graded.length,hits:graded.filter(e=>e.grade.result==='hit').length,quarters:periods.size};
  }
  const api={stances,calls,grades,gradeTally,signalStates,resolve,format,validate,segments,logEntry,logSegments,logContinues,lastShift,citedRefs,snapshot};
  if(typeof module!=='undefined'&&module.exports) module.exports=api;
  else globalThis.MonitorOutlook=Object.freeze(api);
})();
