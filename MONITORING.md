# 美光重要指标 — 数据与来源维护

## 执行入口

先读 `AGENTS.md` 与 `docs/PIPELINE.md`。数据更新必须使用 `npm run monitor -- plan / capture / evidence-draft / build / apply` 流程；`npm run verify`、`npm test` 和手机测试为发布门槛。不得手改生成的 `data/monitor.json`，不得扩大历史迁移的证据豁免。UI 修改不触发取数，也不推进任何核查日期。

指标目录 `pipeline/catalog.json` 是覆盖范围、定义版本、来源角色与公式的机器配置；下列条目解释业务规则。

## 产品原则

用户要求 fact-heavy：展示事实和数据，允许紧贴数据的一两句解读；不要写投资结论、股票判断、买卖建议、投资评分、主观“支持 / 关注”状态或估值假设。首页直接呈现指标读数、变化、期间和来源。深度投资分析不属于此网站。

位元出货不能用收入数据代替。收入用于侧面观察需求时必须显著标记“间接指标”，说明受售价、容量和产品组合共同影响。库存是账面金额，下降可作为供需偏紧的间接佐证，不能单独认定全行业供不应求、实物库存减少或客户已消化。

本仓库公开：不要上传用户持仓、成本、私人聊天、凭据或自动任务 ID；不执行交易。

## Agent 分析（总览）

总览默认打开的「Agent 分析」视图是本站唯一的观点内容（「关键数据」在同页的另一个子标签），存放在 `data/outlook.json`，与事实账本分开：

- `stance` 只能是 `positive`（整体向好）、`negative`（整体偏弱）或 `wait`（待更多数据），说的是美光业务基本面与周期位置，不是股票判断。不得写买卖、目标价、估值或评级；校验会拒绝这类用语。
- `summary` 是一句话结论（不超过 120 字），与 `cycle_read` 一起显示在总览顶部的结论卡片。
- `sections[]` 每节在总览显示为一张卡片：标题、`lead` 和默认折叠的 `points[]`。`lead` 是该节的一句话要点（不超过 60 字），只概括本节 points 已有的内容，不写数字、不用 `{{ref}}`；改写某节的 points 或改变 stance 时，同时重写该节的 `lead`。
- 只能依据本站已发布的数据。每条 point 的 `refs` 必须引用站内指标：`mu.<指标>.<行>`、`guidance.<id>`、`eco.<公司>.<行>`、`outlook.<公司>.<行>` 或 `series.<指标>@FY2026 Q3`。可用 ID 及当前值由 `npm run monitor -- outlook-context` 列出。
- 正文不写数字。数字一律用 `{{ref}}`、`{{ref|previous}}` 或 `{{ref|change}}` 插入，页面按站内数据显示；仅允许财季、年份和产品型号（FY2026 Q4、2027 年、HBM4、DDR5）。
- `signals` 是总览结论卡下方的「转折信号」清单：把正文里会改变判断的条件（「什么会改变判断」「需要紧盯的转折信号」两节与周期信号）逐条列出，并标明现状；已出现与部分出现的条目直接显示，其余折叠。`note` 一句话说明这些条件指向哪个方向（不超过 60 字）；`items[]`（最多 12 条）每条有 `label`（条件本身，不超过 30 字，不写数字、不用 `{{ref}}`）、`state`（`met` 已出现 / `partial` 部分出现 / `unmet` 未出现 / `unknown` 无数据）、`now`（现状一句话，可用 `{{ref}}`，除 token 外不超过 40 字）和 `refs`。每次例行核查与正文一起重读：条件与状态不得与正文矛盾（正文写「尚未出现」的条件不能标为已出现），条件用绝对年份、不写「明年」，`state` 按所引数据的当前值判定；所引数值变化时 `OUTLOOK_STALE` 会要求重读。周期方向改变后（例如进入下行、开始观察见底），整份清单连同 `note` 一并改写。
- `cycle_read` 是 周期 页顶部的「Agent 周期判断」：一句话（不超过 80 字），规则同上，另有 `call`；见下文「周期判断」。
- 写完后运行 `npm run monitor -- outlook-stamp`：记录所引用的数值、数据版本与生成时间。之后任何被引用数值或财季变化，`npm run verify` 会报 `OUTLOOK_STALE`，必须重读并改写后再次 stamp。不能只重新 stamp 而不重读分析。
- 每次周日、周三例行核查（以及财报更新）在 apply 之后、提交之前刷新分析：先看 `outlook-context`，检查结论、转折信号与「什么会改变判断」是否仍成立；需要时改写 stance 与正文，然后 stamp，并与数据发布放在同一提交。数据未变时也重读，确认后重新 stamp 以更新生成日期。
- 只改分析不算数据核查，不推进任何核查日期。

## 文件

- `data/ledger.json`：规范化事实记录与当前文档引用；`data/evidence.json`：对应证据。只能通过候选流程生成。
- `data/monitor.json`：网站发布产物，schema_version=2，由 ledger 生成，不直接编辑。
- `pipeline/catalog.json`：稳定指标 ID、定义、覆盖范围、来源角色和计算公式。
- `data/releases/`：发布收据；`.monitor/`：不提交的取证缓存及可恢复工作目录。
- `lib/monitor-core.js`：无 DOM 的比较及展示契约函数。
- `assets/monitor.js`：前端的载入、导航与更新时间面板；各页面板在 `assets/views/`（`shared.js` 是各面板共用的行与卡片，`overview` / `company` / `cycle` / `ecosystem` / `updates` 各画一个面板，每次重绘时由当前已载入的记录生成）。新增脚本要在 `index.html` 里按依赖顺序登记，构建时全部内嵌。`monitor.css`：样式；`index.html` 是唯一入口，构建时另存一份为 `preview.html`（旧地址）。
- 站点构建把同一份已验证数据嵌入 HTML，页面打开即显示；随后只读取 `release.json` 比对哈希，仅当已发布版本与内嵌版本不同才下载 `data/*.json`。比对或下载失败时保留内嵌数据，必须显示日期与警示。仓库里的 `index.html` 不含数据。更新数据不需要改前端；若改 schema，必须同步契约及兼容性测试。
- `data/history/`：版本快照。日常更新前保存旧版，同 revision 已存在则不重复，不覆盖旧记录。只留在仓库，不随站点发布。
- `qa/responsive.html`：390 / 320 / 430 px 页面检查；不出现在主站导航。

## 更新过程

1. 读取 GitHub 最新 main、本文和当前数据，检查其他人是否有变动。
2. 按 `docs/CADENCE.md` 先查新：周日、周三覆盖行业与技术进展（AI 动态已下线，不再收集新闻）；公司财报只处理已到核查时间的确认日程、未处理的新披露或用户指定范围。周日另按 `calendar_targets` 补查未确认的下一财报日期，不遍历所有公司的财报目录或重读旧报告。发现新财报、修订、临时指引或其他实质披露后，再读取相关原文并更新指标。
3. 核查 TrendForce 等行业原始报告；媒体转引与公开摘要必须保留标记，不得声称已经读取付费全文或原始表格。
   公司范围由 `catalog.monitoring.targets` 注册；定向披露核查与财报日历维护分别取证。行业或技术巡检发现临时指引、预告、重列或更正时，立即为相关公司建立定向 discovery，并处理披露。日历查询不推进公司财报查新或原文核查时间。无新报告时保留原财季、发布日期与财报核查日。
4. 更新最近常规交易收盘与前一交易日收盘；保留交易日期、时区和价格口径，不混盘后价。发生拆股时先统一历史价格及 EPS 口径。
5. 逐行核对“指标名称—值—单位—期间—来源—原文位置”。链接到对应 PDF 页或具体章节，不以首页、相邻收入表替代出处。每个链接必须能解释其在该行支持的输入。
6. 补齐前期同口径数值、计算输入和公式；缺失用 null，定性幅度保留定性。实际、计划、预测、机构估计分开。
7. 简短解读只解释所列数据能说明什么与边界；不能补写宏观投资论点、股票贵便宜或对未来利润的深层判断。首页卡片自动从原始行取数，不手抄一份数字。
8. 在候选 proposal 中记录变化；核查日期及 check_log 由 pipeline 生成。build 通过后 apply 归档并准备正式文件；提交 ledger、evidence、monitor、history 和发布收据作为一个原子变更。提交前检查最新 main，禁止强推或覆盖他人变更。
9. 验证 GitHub Pages 部署和线上 revision / 页面。仅在有重要新数据、临近或完成财报更新、或核查失败时简洁通知用户。例行检查和普通股价波动不发送噪声通知。不要修改另一个量价复盘任务。

## schema_version = 2

`metrics` 的稳定 ID：asp、volume、inventory、revenue、margin、cash、capex、orders、hbm、contract、supply、demand。

- 类别只有 `business` 和 `industry`。
- 每项有 `title`、`definition`、`rows`、`interpretation`、`limits`、`period`、`checked_at`、`next_review`。
- `interpretation` 是紧贴事实的简要解读，通常一两句；有需要时用 `interpretation_sources` 标识额外引用。
- 不恢复旧字段 `judgment`、`status`、`headline`、`trigger`、`trigger_status` 或 valuation 情景。

每行包含：

- `label`：明确的数据名称；出货、收入、报价、份额必须写出具体口径。
- `current` / `previous`：数字、来源明确披露的定性描述或 null。null 不当零。未给精确百分比的 low-single / mid-single / low-60s / mid-80s 不改成精确点值。
- `unit`：USDm 存百万美元，展示时除以 100 为亿美元；pct 存原始百分数（84.9 而非 0.849）；USD 为美元，days 为天，multiple 为倍。
- `kind`：实际、公司披露、公司指引、行业预测、旧预测、行业估计、行业报价、转引、计算、缺失等。来源直接说过的预测仍然是预测。
- `evidence_type`：direct / calculated / proxy / secondary / unavailable。它表示这个数字支持当前指标的方式；不表示预测已经实现。
- `source_ids`：对应 sources 中的真实引用；不能凭公司名字就认定该页能支持数字。
- `location`：原文所在的 PDF 页、标题、表格行、当前及前期列。手机 PDF 阅读器可能忽略 #page，因此可见文字也必须说明位置。
- `period`：完整期间。公司财季 FQ、自然季度 Q、季末、季后分开。没有可比前期时 previous=null。
- `note`：口径边界、计算输入与公式、间接证据的限制。
- `change`：通常 null，使用 current 与 previous 计算。来源给出的未舍入涨幅与展示值略有差别时，标记“报告值”。

`overview.fact_cards` 包含 metric_id、稳定 row_id 与兼容显示标签 row_label，必须引用存在的行，不能写总投资论点、主观评分或估值。

`guidance` 为单独的公司指引行；预测标签与目标财季不能省略。`events` 为已确认披露日程。`quote` 可带 `high_52w` / `high_52w_date`（截至最新收盘日 365 天内的最高日收盘价及其日期，由行情任务从同一份日线取得并留证；数据不足约 11 个月时不写）。页面据此显示最新收盘较该高点的幅度，只陈述事实，不作判断。`quote` 保留实际收盘资料，不与 PE 或盈利假设混合。

每个 source 包含 label、short_label、url、locator、published_at、checked_at、type。short_label 应显示易定位的页码 / 章节，locator 解释原文位置。

## 核查日期

- updated_at：记录生成时间。
- last_attempt_at：最新完整数据核查的尝试；失败也应记录。
- last_successful_check_at：最近完整成功数据核查。仅改设计、修链接或审校不推进此时间。日常更新按范围定向进行，不推进它；「更新」页因此先列美光资料、行业资料与常规收盘各自的最近核查时间（来自发布链），再把它单列为「上次全量原文核查」。
- last_source_audit_at：最近逐项指标 / 引用审校。与行情或全面更新分开。
- sources.*.checked_at：实际重新读取来源才更新；published_at 保留源发布时间。
- check_log 最新在前，status 为 success / partial / failed；引用审校另用 scope=source_audit。失败保留成功数据和日期。
- financial_as_of 是报告期末；financial_published_at 是发布日。next_earnings_at 是已确认的下一次活动；expected_report_review_by 是应完成该报告核查的期限。
- 新财报完成更新后，将复核期限设为下一次确认期限；暂无则 null，避免旧期限永久报警。
- 核查用 UTC；市场和活动用 ET；原报告的日期按原文。财报不因报告或查新日期变旧而报警，只提示定向核查失败、新披露待处理和已到期的确认日程。行业资料单独记录，阈值来自 catalog。
- 行情按最近已完成交易日判断，排除已确认的休市日。按钮只载入已发布记录，不触发研究。

## 资料时效

例行核查只更新找到新资料的行；没有被碰到的行过去不会有人看它的日期。现在每一行带日期的读数都有时效上限，规则与操作步骤见 `docs/CADENCE.md`「Row freshness」：

- 上限登记在 `catalog.freshness.rows`（天数，按来源的发布周期加余量）。行业卡片上的读数必须登记；公司卡片上来源早于当前财报的读数也必须登记。
- `schedule` 的 `row_reviews` 列出超过上限的行。覆盖 `industry` 的核查必须逐行处理后才能发布：录入新资料、记录“来源暂无更新”（`no_newer`），或下线该行。
- 同一卡片的行有变化时，必须同时改写该卡片的「简要解读」，或在 manifest 的 `interpretation_reviewed` 里声明已对照新数据重读。解读不重复行内已有的数值和日期。
- 行业卡片的标题日期由各行日期自动生成，不再手写；卡片的 `period` 字段只作为记录身份保留，不要修改。
- Agent 分析的 `summary` 必须与正文一致：正文列为转折信号的指标（例如下季毛利率指引低于本季），摘要不能写成仍在上升。

## 本次审校记录（2026-09-20）

- 位元出货从“出货与收入结构”拆出，DRAM / NAND 直接引用业绩材料第 22 页 Bit shipments；原第 32 页也有 Sales volume change，但不再与收入表混呈。MCBU 出货减少引用第 25 页。
- 收入独立成卡：产品收入 p33，部门收入 p23。收入不能替代出货。
- ASP 保留 low-60s / mid-80s 定性幅度，不写精确 85%。
- 库存及贸易应收分别取 FQ3 与 FQ2 10-Q 的 Note 6 / Note 5 当前期列，不能将前财年末列错当上季。
- 现金流使用 p41 的单季调节表；不使用利润表发布页中的九个月累计现金流代替单季。
- 长单补入 4.22 亿美元合同负债期末余额；它主要与保证金有关，但不等于当季到账额，也不与预计 180 亿美元直接计算到账比例。
- HBM 收入不等于位元量；媒体转引的 21% → 18% 是营收份额，非出货份额。
- 企业 SSD 收入、MCBU 出货用于观察终端真实消耗时均为间接指标。手机行业报告仅引用可见摘要。
- 供需缺口为机构预测，厂房节点为公司计划；首批晶圆与商业出货不是同一阶段。

## 必要验证

制造与技术的长期记录位于 `technology.items`；执行规范见 `docs/TECHNOLOGY.md`。周三／周日必须使用 schedule 返回的三类 `technology:*` 查新目标；美光、三星、SK 海力士新财报还需完成 `technology_reviews` 中的逐项结果。印度封测量、晶圆制造产能、1γ 位元密度与公司供给增量分别记录；DDR5/HBM 对照保留产品阶段、容量单位与功耗基准。旧工厂/技术行已通过 catalog replacement 转入长期记录；已下线的 AI 动态历史条目仍留在 ledger。

验证数据结构、引用存在、每行定位齐全、首页指向有效行。确认 volume 只使用直接位元出货披露，需求卡的收入行标 proxy。核对现金流与库存加总、百分点和百分比差异、估计与实际标签。

验证手机横向无溢出、分类导航和深链接、证据展开、来源链接以及网络失败提示。不能仅为了显示 fresh 而推进核查日期。

## 文案与季度比较

- 面向网站读者写作，不复述聊天、纠错过程或对维护者的提醒。标签、标题已经明确的内容，不在 note 重复。保留确有用途的来源、计算公式、定性原文及口径边界，避免反复写“不是 / 不得 / 不能”式防御说明。
- `guidance` 每行并列前两季实际与下一季指引。`current` 为指引中值（使用标准 unit），`tolerance` 是公司公布的正负区间；没有区间用 null。`approximate` 标记约数。
- `actuals` 恰好两项，按时间从旧到新，以 `{period, metric_id, row_id, row_label, field}` 引用 metrics 行的 previous / current，不重复手填数值。切换财季时同步期间及引用。
- 变化由前端以指引中值对比最近一季实际自动计算；毛利率使用百分点，收入和 EPS 使用百分比。此为指引比较，不标为已实现增长。
- 精简页面文案不删除 direct / calculated / proxy / secondary 等证据标记。

## 产业链数据 `ecosystem`

schema_version 仍为 2，新增必填 `ecosystem`；已有美光指标与财季对照保持独立。

- `checked_at`：产业链这一部分的实际核查时间。仅新增或更新产业链时，不推进美光、行业价格、行情的完整核查日期。`check_log` 使用 `scope=ecosystem`。
- `groups`：`cloud`（云与 AI 客户）与 `chips`（芯片与存储）。Meta 为 AI 基础设施买家。
- 公司稳定 ID：`microsoft`、`amazon`、`alphabet`、`oracle`、`meta`、`nvidia`、`tsmc`、`samsung`、`skhynix`。
- 每家公司保留 `name`、`ticker`、`group`、`role`、`period`、`previous_period`、`period_end`、`published_at`、`checked_at`、`scope`、`metrics`、`outlook`、`notes`。本期及上年同期用各公司自己的财年，不能套用美光财年。

### 财报实绩 `metrics`

每行具有稳定 `id`、`label`、`current`、`previous`、`unit`、`source_ids`、`location`、`note`、`evidence_type`。原始数字存入数据，不把金额与涨幅写成展示字符串。前端默认显示本期、上年同期与同比变化。

- `USDm` 存百万美元，展示为亿美元；`TWDb` 存十亿新台币；`KRWt` 存万亿韩元；`pct` 存百分数。保持原币，不用汇率换算制造可比性。
- 可选 `digits` 控制展示精度。`change` 只用于明确标为报告值的同比等例外；如 NVIDIA 数据中心摘要采用舍入金额、同比用报告值。
- 毛利率、营业利润率的变化用百分点。亏损或零基数用金额变化；低且舍入的基数可用 `change_mode=absolute`，例如三星 DS 利润。
- 每个输入均需对应来源。两份报告提供本期与同期时，在 `source_ids` 同时列出，PDF 链接指向各自相应页。来源定位在展开区可见，表格指标名称可直接打开原文。
- AWS / Google Cloud 可用云分部营业利润。Microsoft 的 Azure 收入使用 FY2027 新口径；FY2027 起分部收入与利润改用 Agents and Infra（定义版本 2，上年同期取公司重列值），FY2026 及以前的 Intelligent Cloud 记录保留为版本 1；Oracle OCI 没有独立利润时只标集团营业利润；三星 DS 利润不能改标为 Memory 利润。
- 云厂商资本开支与现金流采用集团口径。现金购置 PP&E、净资本开支、融资租赁确认额、本金支付、供应商融资与客户预付款要分清。数字指引也必须写出所用口径。
- 资本开支、云收入、GPU 收入与存储厂收入均非美光的直接内存采购量。不要由收入倒推位元量，不汇总为美光订单或市场供需缺口。

### 指引与展望 `outlook`

每条具有稳定 `id`、`type`（`numeric` / `text`）、`label`、`value`、`summary`、`prior_guidance`、`period`、`issued_at`、`speaker`、`kind`、`evidence_type`、`source_ids`、`location`。

- `numeric` 的 `value` 保留来源的区间、约数和单位，例如“1,950–2,050 亿美元”；`text` 的 `value=null`，用短句 `summary` 忠实概括。
- `kind` 仅使用公司指引、管理层展望、管理层观察、公司计划。已披露的当前观察和未来预测分清；不能把公司的观点写成本网站确认的事实。
- `period` 为目标期间或观察时点，`issued_at` 为原披露日，`speaker` 为原文确认的人员或管理层角色。自然年与财年需明示。
- `prior_guidance` 只比较同一目标期间、同一口径且有来源的前次指引。年度租赁口径变化不能标为实际投资削减。
- 不加入本网站的股票判断、置信评分、买卖信号或红绿“利好利空”。文字默认折叠，数字实绩默认展开，手机可用分组和公司跳转。
- 更新同一公司财报时同步实绩、前期、指引与口径，不把过期目标期留作当前展望。历史保存在 `data/history/`，不覆盖旧快照。

新增验证：`validateEcosystem`、币种/单位换算、同比分母、亏损及零基数、百分点、引用完整性、分组与公司深链接、指引展开、320/390 px 无横向溢出。既有美光三季指引对照须继续有效。

## 周期指标

以下定义已在 `pipeline/catalog.json` 登记为 `required:false`，取得首次经核实的读数后再加入候选行；没有行时不影响现有覆盖要求。网站 周期 页从这些记录读取，不另存一份数字。

- `mu.contract.ddr5_spot`：DRAMeXchange 现货表 DDR5 16Gb (2Gx8) 4800/5600 的 Session Average。来源 ID `dram_spot`，入口已加入 `industry` 查新目标。与 DDR4 1Gx8 现货分开，不互相替代；DDR4 1Gx8 3200 行可引用同一张 DRAMeXchange 表（同一来源 ID `dram_spot`，各取本规格的 Session Average）。合同价实际成交及现货溢价，需先读取合同价表确认具体规格，再登记同规格定义及计算。
- `mu.demand.nanya_revenue`：南亚科单月营收（十亿新台币），与上月比较。商品型 DRAM 售价与需求的间接指标，标 proxy；不是美光数据。来源 ID `nanya_monthly`。
- `mu.demand.quanta_revenue` / `mu.demand.wiwynn_revenue` / `mu.demand.honhai_revenue`：广达（2382）、纬颖（6669）、鸿海（2317）单月营收（十亿新台币），取证交所每月营业收入汇总，与上年同月比较。AI 服务器出货的间接指标，标 proxy：纬颖几乎全为云端服务器，广达以服务器与笔电为主，鸿海以消费电子为主，备注须写明；不是内存需求，也不是美光数据。来源 ID `quanta_twse` / `wiwynn_twse` / `honhai_twse`，每月 10 日前后更新。
- `mu.demand.korea_semi_exports` / `mu.demand.korea_memory_exports`：韩国产业通商资源部月度出口发布中的半导体总额与存储芯片金额（百万美元），与上年同月比较。海关 1–20 日初值是不完整月份，不能当作整月值。来源 ID `korea_trade`。
- `eco.skhynix.inventory` / `eco.skhynix.capex`：SK 海力士期末存货与现金资本开支（购置有形资产），取自季度财务报表或 IR 资料；新闻稿没有披露时保留缺口。来源 ID `eco_skhynix_statements`。
- `eco.samsung.inventory`：三星集团合并期末存货。不能改标为存储部门存货。来源 ID `eco_samsung_balance`。
- `eco.nvidia.inventory`：NVIDIA 集团期末存货，取自财报资产负债表（本期末与上年同期末）；CFO 评述的环比说法只写入备注。存货不单列内存，不能读成内存库存。来源 ID `eco_nvidia` / `eco_nvidia_prior` / `eco_nvidia_cfo`。
- `mu.orders.customer_concentration` / `mu.orders.rpo_timing` / `mu.orders.letters_of_credit`：取自美光 10-Q / 10-K 正文的收入与客户合同负债附注和分部附注（10-K 中大客户集中度在单独的 Certain Concentrations 附注）（来源 ID `fq1_10q` 一类的当期申报文件）：是否有单一客户占收入 10% 或以上、RPO 预计确认为收入的时间、客户信用证总额。每次 10-Q / 10-K 正文可读时更新；正文未披露时保留上期并注明。

- `mu.contract.ddr4_contract`：DRAMeXchange 合同价表 DDR4 8Gb (1Gx8) 的 Average（美元，`as_of` 为合同价所属月份 `YYYY-MM`）。来源 ID `dram_contract`。只取芯片合同价，不用模组（SO-DIMM）价。
- `mu.contract.ddr5_contract`：产业通商部月度出口发布中所列 DDR5 16Gb 固定价格（美元，`as_of` 为月份）。原文未注明出处，标 `secondary`（转引）。来源 ID `korea_trade`，与出口额同一份发布。
- `mu.contract.bok_dram_price`：韩国央行出口价格指数（品目别，ECOS 402Y016）DRAM 项，美元基准（2020=100），单位 `index`。来源 ID `bok_export_price`。回测显示它与美光毛利率同步而非领先，用作价格基准和周期判断的评分依据。
- `mu.supply.korea_ic_shipment` / `mu.supply.korea_ic_inventory`：统计厅生产者出货指数与库存指数（ECOS 901Y032，KSIC 26 电子零件、计算机、影像音响及通信设备制造业，季节调整，2020=100）。来源 ID 分别为 `kostat_shipment`、`kostat_inventory`。回测用原指数的同比；页面趋势用季节调整值。两行 `as_of` 必须相同；页面计算 库存 ÷ 出货，不另存比值。半导体单独的指数在 KOSIS，需要 API 密钥，目前未接入。
- `mu.peers.*`（周期 · 供给的“同业出货、售价与扩产”卡，`optional_sections` 中的 `peers`）：SK 海力士季度业绩发布材料中的 DRAM / NAND 位元出货与售价环比（区间表述，按原文译为中文，不换算成数值）、下一季位元出货指引、次年需求位元增长展望，来源 ID `skhynix_deck`；长鑫存储（CXMT）定期报告的营收，可用点名原报告的媒体转引并标 `secondary`，来源 ID `cxmt_results`。三星只在电话会上口头说明位元与售价变化，没有书面披露，按下一条以转引录入；长江存储未上市，不设行。这些行属 `industry` 范围：处理 SK 海力士财报时用 `batch --targets company:skhynix,industry` 一并更新。
- `mu.peers.samsung_*`：三星季度业绩电话会上口头说明的 DRAM / NAND 售价与位元出货环比、下季位元指引。公司没有书面数值，取自第三方文字稿（来源 ID `samsung_call`），标为转引；至少核对两份文字稿一致后录入。`mu.peers.lam_memory_share`：Lam Research 设备（systems）收入中存储占比，取自公司电话会文字稿（`lam_call`），对照上一季，NAND 与 DRAM 分项写入备注。`mu.peers.amat_dram_share`：应用材料半导体设备收入中 DRAM 占比，取自财报新闻稿的 Semiconductor Systems 表（`amat_release`；公司网站拒绝自动读取时用转载全文并标为转引），对照上年同期。两行是设备投入的间接指标，口径不同，不相加。各行每季财报后更新，限期 105 天。
- `eco.skhynix.capex` / `eco.skhynix.inventory` 自 2026 Q3 起从同一份业绩发布材料录入：资本开支取现金流量表 Acquisition of PP&E 的本期与上年同期列；存货的上年同期末数值在上一年同季的材料里（来源 ID `eco_skhynix_prior`）。
- 存储厂对照（资本开支与存货）：页面从 `mu.capex.net`（上年同期取自该指标的历史点）、`mu.inventory.total`、三星与 SK 海力士产业链卡的 `capex` / `inventory` 行并列显示，不存储、不相加；每行标明同比或环比。
- `mu.demand.pc_oem_inventory`：TrendForce 新闻稿对 PC 厂商 DRAM 库存周数走向的表述（没有数值时保留文字），来源 ID `pc_oem_inventory`。
- `mu.demand.smartphone_shipments` / `mu.demand.pc_shipments`：IDC 季度新闻稿的全球出货量初步值（百万台）与上年同期，来源 ID `idc_smartphone` / `idc_pc`；每季结束后第二周发布。
- `mu.demand.korea_semi_exports_prelim`：韩国关税厅月内暂定值（1–10 日约 11 日发布，1–20 日约 21 日发布）附件 PDF 主要品目表的半导体出口额（百万美元）与同比，`as_of` 为区间最后一日，行名写明区间；来源 ID `korea_customs`。它是不完整月份的通关口径，与产业通商部整月行分开，也不画趋势线（1–10 日与 1–20 日不可比）。每次例行核查读取关税厅公告列表，有新一期就更新。
- 现货较合同价：页面用同规格的最新现货行与合同价行计算（现货 ÷ 合同价 − 1），不存储；两者日期不同，卡片同时显示两个日期。

产业链公司的存货沿用该部分同比口径（本期末 vs 上年同期末）。月度指标保留自然月期间，不与季度合计混用。

## 周期信号（回测）

周期 页的「周期信号」只放通过领先性回测的行，名单在 `lib/monitor-core.js` 的 `cycleSignalRefs`，方法与结果见 `docs/CYCLE-BACKTEST.md`：

- 标准：不借后见之明的预警规则下，在 2018、2022 年两次美光毛利率见顶前至少一个季度（3 个月，按公布日计）已经转弱；两种重新触发规则下都要成立。
- 2026-10-22 结果：韩国半导体出口额、美光库存天数入选。韩国存储芯片出口额在较严规则下 2022 年只领先约 2 个月，留在卡片。其余行缺少可回测历史或没有领先，只留在各自卡片，不删除记录。
- 新增候选指标或每年一次，用 `research/cycle-backtest/` 重新回测，再改名单；不要凭印象加入信号行。
- 规则读数（2026-12-04）：信号卡上的「规则读数」由页面按回测的同一条预警规则实时计算（`lib/monitor-core.js` 的 `cycleRules` / `ruleReading`，阈值取自 `results.json`），不是人工判断：月度指标看三个月均值同比是否连续 3 个月同向且累计达到阈值，季度指标看同比是否连续 2 季。`tests/cycle.test.mjs` 用回测输入核对它与 `backtest.py` 在同样的月份、季度发出预警。预警与回测一样自触发起保留 18 个月（季度指标按 6 个季度读数计，略长于回测的 18 个日历月），出现反向信号时提前结束，条件一直成立时不因超过期限而失效：触发后即使当期条件不再成立，卡片仍显示「见顶预警仍有效（某期触发）」，过期后才回到「未触发」。连续读数不足（月度需 18 个月，季度需 7 季）时显示「历史不足」，不估算。`npm run monitor -- outlook-context` 的 `cycle_rules` 列出两项信号当前的规则读数与页面文字。写 Agent 分析与周期判断时：凡条目说的是「触发回测预警」，其 `state` 以规则读数为准，预警有效期内为 `met`，不因当期条件不再成立而改为 `unmet`；规则读数为「历史不足」时，条目不得写成回测预警已触发或未触发，仍可按所引数据的当前值描述走势并照「Agent 分析」的规则判定 `state`。页面用的是产业通商部口径的出口额与美光披露的库存天数，回测用的是 UN Comtrade 与按 XBRL 计算的库存天数，口径不同，数值不完全相同。
- 股价口径（2026-12-04）：同一批预警另按美光股价高点计算提前量（`results.json` 的 `px` / `fresh_px`，股价拐点在 `price-turns.json`）。2018、2022 年股价高点比毛利率见顶早 3–5 个月，两项信号相对股价只早半个月到 5 个月。信号卡的 `priceLead` 与信号行下方的说明显示这一点，`tests/cycle.test.mjs` 核对文字与回测结果一致。它只描述历史上的先后顺序，不是对股价的判断，也不用于挑选信号行。

## 周期判断

`data/outlook.json` 的 `cycle_read` 是一句带日期的周期判断，显示在 周期 页顶部；`cycle_log` 是历次判断的记录。

- `call` 只能是 `rising`（上行）、`slowing`（上行放缓）、`peaking`（见顶迹象）、`falling`（下行）、`bottoming`（见底迹象），说的是 DRAM 价格周期的方向，不是股票判断。
- 每次周日、周三例行核查与 Agent 分析一起重读并改写；优先引用通过回测的信号（韩国半导体出口额、美光库存天数），价格以 DRAM 合同价、韩国央行 DRAM 出口价格指数为准。
- `outlook-stamp` 同时在每条记录里写入当时的 `stance`；总览结论卡据此显示最近一次结论或周期判断的变化（「结论自 MM-DD 起由…改为…」）。
- `outlook-stamp` 自动把当天的判断追加到 `cycle_log`（同一天再次 stamp 只替换当天这一条），并冻结当时显示的数值。不要手改已记录的判断；`verify --base` 拒绝改动或删除旧记录、拒绝去掉已填评分（只允许补填评分，以及在没有新记录时替换同一天的最后一条）。
- 页面只显示最近 20 条记录；更早的记录留在 `cycle_log` 里。要停用周期判断，删除 `cycle_read` 即可，`cycle_log` 保留作为记录。
- 评分：判断的目标是作出判断后美光下一次公布的财季。该财季财报发布后，在对应记录填 `grade: {result: "hit"|"miss", graded_at: "YYYY-MM-DD", period: "FY2027 Q1", basis: "…"}`（`period` 是目标财季）：上行、上行放缓——美光 DRAM 售价环比上升为应验；见顶迹象、下行——售价持平或下降、或下一财季下降为应验；见底迹象——之后两个财季内售价回升为应验。`basis` 写明所用的美光财报与韩国央行 DRAM 出口价格指数同期的变化方向；与其他判断文字一样不写数字（财季名称除外）。页面显示已评分条数、应验条数与这些判断对应的财季数：同一财季内的多条判断只是同一次检验。评分只补填 `grade`，不改动已记录的判断，也不需要重新 stamp。

## 周期趋势点

美光每季对售价与位元出货只给区间表述（如 mid-60s percentage range）。`catalog.series.text` 列出的四个指标（`mu.asp.dram`、`mu.asp.nand`、`mu.volume.dram_bits`、`mu.volume.nand_bits`）把历季表述按原文译成文字保存为历史点，公司页在该行下方逐季列出，不画线、不换算成数值。财季切换时旧季自动成为历史点；补录方法与数值指标相同（`micron` 范围 run 的 `history.json`）。

有历季数值的美光指标（总收入、DRAM 收入、非 GAAP 毛利率、库存天数、净资本开支）在公司页该行下方和总览「关键数据」的对应卡片上画趋势线，最多八个季度，含当季；没有历史点的行不画。

`catalog.series.observations` 列出的行业指标（DDR4/DDR5/TLC 现货、南亚科与三家 AI 服务器厂商月营收、韩国半导体与存储出口）在 周期 页画趋势线。每个数字仍只存一次：最新读数在行里，较早读数在 `ledger.series` 中按日期保存。

- 更新这些行时必须填 `as_of`：报价日（`YYYY-MM-DD`）或统计月份（`YYYY-MM`），即数字所描述的日期，不是发布日或核查日。缺 `as_of` 的新读数无法 build。
- 行的记录身份包含卡片的 `period` 文字：改动卡片 period 会让同卡所有趋势行变成新记录，这些行也都要有 `as_of` 并重新取证。
- 新读数的 `as_of` 不能早于旧行，也不能换日期格式。新读数的 `as_of` 晚于旧行时，旧行自动成为一个趋势点，无需另录；同一 `as_of` 的更正只替换行，不新增点。所以每次周日/周三更新只需照常更新行。
- `catalog.series.observations` 还包括 DDR4/DDR5 合同价、韩国央行 DRAM 出口价格指数和 KSIC 26 出货/库存指数，规则相同；ECOS 一次查询最多返回 10 个月，补录时按月份区间分次抓取。
- 同一指标前后口径一致：DDR4 1Gx8 3200 与 512Gb TLC 取 TrendForce 每周现货报告（Memory Spot Price Update）中的周均价与其注明日期；DDR5 取 DRAMeXchange 现货表 Session Average 与表头日期；南亚科与广达、纬颖、鸿海取官方月营收表；韩国出口取产业通商部月度发布的整月值。不在同一条线上混用日价与周均价；换来源须是同一规格、同一类价格。
- 补录缺失的较早读数：在 run 的 `history.json` 写 `{指标: {"2026-09-22": {sources:[{id,url,published_at}], payload}}}`，`payload.as_of` 与键相同，在 `industry` 范围 run 中逐份抓取原文并 `evidence-draft --metric 指标 --period 2026-09-22`。趋势点只能追加，日期须早于行内最新读数。
