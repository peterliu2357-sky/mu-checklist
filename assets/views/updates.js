/* 更新: check status, evidence marks, sources and logs. */
(function () {
  'use strict';
  const {provenance}=globalThis.MonitorCore;
  const views=globalThis.MonitorViews,{esc,num,date,checkDate}=views.text;
  views.updates=(state,ui)=>{
    const {data,updateStatus}=state;
    const {sourceLink,evidence}=ui;
    // Routine updates check one scope at a time, so each scope shows its own date from the release chain; the full check moves only when every scope is read in one run.
    const checks=updateStatus?.checks,scopes=[['美光资料','company:micron'],['行业资料','industry'],['常规收盘','quote']].filter(([,key])=>checks?.[key]?.last_checked_at);
    function updates() {
      return [
        `<section class="card update-status">${scopes.map(([label,key])=>`<div class="line"><span>${label} · 最近核查</span><strong>${checkDate(checks[key].last_checked_at,true)}</strong></div>`).join('')}`,
        `<div class="line"><span>上次全量原文核查</span><strong>${checkDate(data.last_successful_check_at,true)}</strong></div>`,
        `<div class="line"><span>最近引用审校</span><strong>${checkDate(data.last_source_audit_at,true)}</strong></div><div class="line"><span>财报覆盖期间</span><strong>`,
        `${esc(data.financial_period)}<br><span>截至 ${esc(data.financial_as_of)}</span></strong></div><div class="line"><span>持续核查</span><strong>`,
        `${data.automation.enabled?esc(data.automation.cadence):'尚未启用'}</strong></div><p>${esc(data.automation.note)}`,
        ` ${scopes.length?'日常更新按范围定向核查，每次只读当次所需的来源，各范围的最近核查时间见上；':''}全量原文核查指一次读完全部范围，日期只在那时更新。核查日不等于原始发布日期，引用审校也不等于行情更新。核查时间用 UTC；交易与活动时间用 ET。</p><button class="button" id="refresh-data" style="margin-top:14px">载入最新记录</button>`,
        `<p id="refresh-state" role="status"></p></section><div class="section-heading"><h2>证据标记</h2></div><div class="provenance-key"><p>`,
        `<b>直接披露</b>：来源明确给出这个指标。</p><p><b>本页计算</b>：由已列明输入及公式计算。</p><p><b>间接指标</b>：用于侧面观察另一变量，不能替代其直接数据。</p><p><b>媒体转引</b>：已核对转引报道，未读取原始表格。</p><p>`,
        `<b>未取得</b>：暂无可核实数值。</p><p>“直接披露”标明证据来源；是否为实际、估计或预测，以旁边的类型标签为准。</p></div><div class="section-heading"><h2>数据来源</h2></div>`,
        `<details class="source-directory"><summary>查看全部 ${Object.keys(data.sources).length} 个来源</summary>`,
        `<input type="search" id="source-filter" class="source-filter" placeholder="按名称、机构或日期筛选" aria-label="筛选数据来源">`,
        `<p class="source-count" id="source-count" role="status"></p>`,
        `${Object.entries(data.sources).map(([id,s])=>`<div class="source-entry">${sourceLink(id,true)}<p>${esc(s.locator||'')}<br>${esc(s.type)} · 发布 ${esc(s.published_at||'未标注')} · 核查 ${esc(s.checked_at)} UTC</p></div>`).join('')}`,
        `</details><div class="section-heading"><h2>修订记录</h2></div><ol class="timeline">`,
        `${data.changes.slice(0,5).map(c=>`<li><time>${esc(c.date)}</time><h3>${esc(c.title)}</h3><p>${esc(c.text)}</p></li>`).join('')}</ol>`,
        `<div class="section-heading"><h2>核查记录</h2></div><ol class="timeline">`,
        `${data.check_log.slice(0,7).map(c=>`<li><time>${checkDate(c.at,true)} · ${esc(({full:'全量原文',micron:'美光财报',industry:'行业资料',quote:'常规收盘',ecosystem:'产业链财报',source_audit:'引用审校',discovery:'公告查新',news:'AI 动态',calendar:'披露日程',maintenance:'更新规则',batch:'定向更新'})[c.scope]||c.scope)} · ${c.status==='success'?'完成':c.status==='failed'?'未完成':'部分完成'}</time><p>${esc(c.text)}</p></li>`).join('')}`,
        `</ol><div class="section-heading"><h2>口径说明</h2></div><ul class="method">${data.methodology.map(s=>`<li>${esc(s)}</li>`).join('')}</ul>`,
      ].join('');
    }
    return {updates};
  };
})();
