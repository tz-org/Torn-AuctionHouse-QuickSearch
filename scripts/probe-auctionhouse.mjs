#!/usr/bin/env node
/**
 * Torn 拍卖行 API 探测脚本
 *
 * 目的：把 docs/research/torn-auctionhouse-api.md 第 7 节里 6 条 UNVERIFIED 钉死。
 * 用法：
 *   TORN_KEY=你的public_key node scripts/probe-auctionhouse.mjs
 *   node scripts/probe-auctionhouse.mjs 你的public_key
 *
 * 安全约定：
 *   - key 只在本进程内存里，不写入任何文件
 *   - 所有对外输出（含报文里的 links.next）都会把 key 参数替换成 ***
 *   - 需要 public 级 key 即可，不要用 full key
 */

const KEY = process.env.TORN_KEY || process.argv[2];
if (!KEY) {
  console.error('缺少 key。用法：TORN_KEY=xxx node scripts/probe-auctionhouse.mjs');
  process.exit(1);
}

const BASE = 'https://api.torn.com/v2';
const OUT = '.temp/ah-sample.json';
const GAP_MS = 700; // ~85 req/min，留足 100/min 的余量

let requestCount = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function redact(input) {
  return String(input).replace(/([?&])key=[^&]*/gi, '$1key=***');
}

async function api(pathOrUrl) {
  const url = /^https?:/.test(pathOrUrl) ? pathOrUrl : BASE + pathOrUrl;
  requestCount++;
  const res = await fetch(url, {
    headers: { Authorization: `ApiKey ${KEY}`, Accept: 'application/json' },
  });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = { _nonJson: text.slice(0, 500) };
  }
  return { status: res.status, headers: res.headers, body, url: redact(url) };
}

function fail(msg, extra) {
  console.error(`\n✗ ${msg}`);
  if (extra) console.error(JSON.stringify(extra, null, 2));
  process.exit(1);
}

const pct = (n, total) => (total ? `${((n / total) * 100).toFixed(1)}%` : '0%');

function topN(map, n = 12) {
  return Object.entries(map)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k, v]) => `${k}=${v}`)
    .join('  ');
}

async function main() {
  console.log('=== 0. 环境 ===');
  console.log(`Node ${process.version} · 目标 ${BASE}`);

  // ---------------------------------------------------------------- 1
  console.log('\n=== 1. 主列表现状（cat=ongoing, limit=100, sort=ASC）===');
  const first = await api('/market/auctionhouse?cat=ongoing&limit=100&sort=ASC');
  if (first.body?.error) {
    fail(`API 返回错误：${JSON.stringify(first.body.error)}（key 无效或权限不足）`, {
      status: first.status,
    });
  }
  if (first.status !== 200) fail(`HTTP ${first.status}`, first.body);

  const b = first.body;
  console.log(`HTTP ${first.status}`);
  console.log('顶层字段:', Object.keys(b).join(', '));
  console.log('响应头:');
  for (const [k, v] of Object.entries(Object.fromEntries(first.headers))) {
    if (/^(set-cookie|cf-|server|date|transfer|connection|vary|content-type|speculation|cache-control)/i.test(k)) continue;
    console.log(`  ${k}: ${v}`);
  }

  const now = Math.floor(Date.now() / 1000);
  const snap = b.auctionhouse_timestamp;
  const delay = b.auctionhouse_delay;
  console.log(`\nauctionhouse_timestamp = ${snap}  (距今 ${now - snap}s)`);
  console.log(`auctionhouse_delay     = ${delay}  ${typeof delay === 'number' ? `(= ${(delay / 60).toFixed(1)} 分钟)` : ''}`);
  console.log(`真实时间 - 快照时间 = ${now - snap}s ; 若 delay 单位为秒，则数据年龄 ≈ ${now - (snap + (delay || 0))}s`);

  const page = b.auctionhouse || [];
  console.log(`\n本页条数: ${page.length}`);

  // 抽样一条完整结构
  if (page[0]) {
    const s = page[0];
    console.log('\n样例（截断）:');
    console.log(
      JSON.stringify(
        {
          id: s.id,
          seller: s.seller,
          buyer: s.buyer,
          timestamp: s.timestamp,
          price: s.price,
          bids: s.bids,
          item: {
            id: s.item?.id,
            name: s.item?.name,
            type: s.item?.type,
            sub_type: s.item?.sub_type,
            uid: s.item?.uid,
            stats: s.item?.stats,
            bonuses: s.item?.bonuses,
            rarity: s.item?.rarity,
          },
        },
        null,
        2,
      ),
    );
    console.log(`\nbuyer 字段：${Object.prototype.toString.call(s.buyer)} → ${JSON.stringify(s.buyer)}`);
    console.log(`item.bonuses 是数组：${Array.isArray(s.item?.bonuses)}，长度 ${s.item?.bonuses?.length ?? 'n/a'}`);
  }

  // ---------------------------------------------------------------- 2
  console.log('\n=== 2. offset 是否静默生效 ===');
  await sleep(GAP_MS);
  const off = await api('/market/auctionhouse?cat=ongoing&limit=100&sort=ASC&offset=100');
  if (off.body?.error) {
    console.log(`✓ 传 offset 被拒绝：${JSON.stringify(off.body.error)} → 该端点无 offset，必须用 links.next / from`);
  } else if (Array.isArray(off.body?.auctionhouse)) {
    const sameFirst = off.body.auctionhouse[0]?.id === page[0]?.id;
    console.log(
      `✗ offset 未报错，返回 ${off.body.auctionhouse.length} 条，首条 id ${off.body.auctionhouse[0]?.id}` +
        `（与第 1 页首条${sameFirst ? '相同 → offset 被忽略' : '不同 → offset 静默生效'}）`,
    );
  } else {
    console.log('? 未预期的响应:', JSON.stringify(off.body).slice(0, 300));
  }

  // ---------------------------------------------------------------- 3
  console.log('\n=== 3. 全量爬取（跟随 links.next）===');
  const all = [];
  let cursor = null;
  let pages = 0;
  const seen = new Set();
  const started = Date.now();

  const nextOf = (x) => x?._metadata?.links?.next || null;
  cursor = nextOf(b);
  console.log(`第 1 页 links.next = ${cursor ? redact(cursor) : '(null → 只有 1 页)'}`);
  all.push(...page);
  pages = 1;

  while (cursor && pages < 80) {
    if (seen.has(cursor)) {
      console.log('! links.next 出现循环，停止');
      break;
    }
    seen.add(cursor);
    await sleep(GAP_MS);
    // links.next 可能自带 key= 参数，剥掉以免泄漏到日志/历史
    const nextUrl = cursor.replace(/([?&])key=[^&]*/gi, '');
    const r = await api(nextUrl);
    if (r.body?.error) fail(`翻页失败：${JSON.stringify(r.body.error)}`, { url: r.url });
    const list = r.body.auctionhouse || [];
    if (!list.length) break;
    all.push(...list);
    pages++;
    cursor = nextOf(r.body);
  }

  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  const byId = new Map(all.map((x) => [x.id, x]));
  console.log(`\n页数 ${pages} · 抓取条数 ${all.length} · 去重后 ${byId.size} · 耗时 ${elapsed}s · 请求 ${requestCount} 次`);
  console.log(`→ 精确在售条数 = ${byId.size}${byId.size !== all.length ? '（存在跨页重复，说明分页键有同秒并列问题）' : ''}`);

  // ---------------------------------------------------------------- 4
  console.log('\n=== 4. 全量字段统计 ===');
  const typeMap = {};
  const rarityMap = {};
  const bonusLenMap = {};
  const subTypeMap = {};
  let buyerNull = 0;
  let noBid = 0;
  let uidMissing = 0;
  let qualityMissing = 0;
  let qualityOver100 = 0;
  let qualityMax = 0;
  let priceMin = Infinity;
  let priceMax = 0;
  let ascViolations = 0;
  let lastTs = 0;
  let bonusHasUnexpectedValueType = 0;

  for (const l of all) {
    const it = l.item || {};
    typeMap[it.type] = (typeMap[it.type] || 0) + 1;
    rarityMap[String(it.rarity)] = (rarityMap[String(it.rarity)] || 0) + 1;
    const bl = Array.isArray(it.bonuses) ? it.bonuses.length : -1;
    bonusLenMap[bl] = (bonusLenMap[bl] || 0) + 1;
    if (it.type === 'Weapon') subTypeMap[it.sub_type] = (subTypeMap[it.sub_type] || 0) + 1;
    if (l.buyer === null || l.buyer === undefined) buyerNull++;
    if (!l.bids) noBid++;
    if (it.uid === undefined || it.uid === null) uidMissing++;
    const q = it.stats?.quality;
    if (q === undefined || q === null) qualityMissing++;
    else {
      if (q > 100) qualityOver100++;
      if (q > qualityMax) qualityMax = q;
    }
    if (typeof l.price === 'number') {
      priceMin = Math.min(priceMin, l.price);
      priceMax = Math.max(priceMax, l.price);
    }
    for (const bo of it.bonuses || []) if (typeof bo.value !== 'number') bonusHasUnexpectedValueType++;
    if (l.timestamp < lastTs) ascViolations++;
    lastTs = l.timestamp;
  }

  const total = all.length;
  console.log(`物品类型: ${topN(typeMap, 5)}`);
  console.log(`稀有度:   ${topN(rarityMap, 5)}`);
  console.log(`bonus 条数分布: ${topN(bonusLenMap, 5)}`);
  console.log(`武器 sub_type: ${topN(subTypeMap, 12)}`);
  console.log(`buyer 为 null: ${buyerNull}/${total} (${pct(buyerNull, total)})`);
  console.log(`出价次数为 0: ${noBid}/${total} (${pct(noBid, total)})`);
  console.log(`uid 缺失: ${uidMissing}`);
  console.log(`quality 缺失: ${qualityMissing} · >100% 的条数: ${qualityOver100} · 最大值: ${qualityMax}`);
  console.log(`price 范围: ${priceMin} … ${priceMax}`);
  console.log(`升序违规（后一条 timestamp 更小）: ${ascViolations}`);
  console.log(`bonus.value 非数值: ${bonusHasUnexpectedValueType}`);

  // 无出价时的 price 取值，是 0 还是起拍价
  const zeroBidSamples = all.filter((l) => !l.bids).slice(0, 5).map((l) => ({ id: l.id, price: l.price, bids: l.bids }));
  if (zeroBidSamples.length) console.log('无出价样本 price:', JSON.stringify(zeroBidSamples));

  // ---------------------------------------------------------------- 5
  console.log('\n=== 5. 物品目录与 category 字段 ===');
  await sleep(GAP_MS);
  const catAll = await api('/torn/items?cat=All');
  const allItems = catAll.body?.items || [];
  const allDetailsNull = allItems.filter((x) => !x.details).length;
  console.log(`cat=All: ${allItems.length} 条，details 为空 ${allDetailsNull} 条（预期全部为空）`);

  // 逐个类目拉目录：4 个武器槽位 + 2 个护甲候选（Armor / Defensive，需实测哪个可用）
  for (const cat of ['Primary', 'Secondary', 'Melee', 'Temporary', 'Armor', 'Defensive']) {
    await sleep(GAP_MS);
    const r = await api(`/torn/items?cat=${cat}`);
    const items = r.body?.items || [];
    const catDist = {};
    for (const it of items) {
      const k = it.details?.category ?? 'null';
      catDist[k] = (catDist[k] || 0) + 1;
    }
    const withCoverage = items.filter((x) => (x.details?.coverage || []).length).length;
    console.log(
      `cat=${cat}: ${items.length} 条 · category 分布 ${topN(catDist, 4) || '(无)'} · 含 coverage ${withCoverage}` +
        (r.body?.error ? ` · 错误 ${JSON.stringify(r.body.error)}` : ''),
    );
    if (items[0]) {
      console.log(
        `  样本: ${JSON.stringify({
          id: items[0].id,
          name: items[0].name,
          sub_type: items[0].sub_type,
          category: items[0].details?.category,
        })}`,
      );
    }
  }

  // 按 id 批量取，details 是否填充
  const sampleIds = [...new Set(all.filter((l) => l.item?.type === 'Weapon').map((l) => l.item.id))].slice(0, 3);
  if (sampleIds.length) {
    await sleep(GAP_MS);
    const byIds = await api(`/torn/${sampleIds.join(',')}/items`);
    const got = byIds.body?.items || [];
    console.log(`\n/torn/{ids}/items (${sampleIds.join(',')}): ${got.length} 条`);
    console.log(
      '样本:',
      JSON.stringify(got.slice(0, 2).map((x) => ({ id: x.id, name: x.name, category: x.details?.category }))),
    );
  }

  // 护甲 coverage
  const armorIds = [...new Set(all.filter((l) => l.item?.type === 'Armor').map((l) => l.item.id))].slice(0, 2);
  if (armorIds.length) {
    await sleep(GAP_MS);
    const armor = await api(`/torn/${armorIds.join(',')}/items`);
    const got = armor.body?.items || [];
    console.log(
      `\n护甲样本 coverage:`,
      JSON.stringify(got.map((x) => ({ name: x.name, coverage: x.details?.coverage }))).slice(0, 600),
    );
  }

  // ---------------------------------------------------------------- 6
  console.log('\n=== 6. 落盘样本 ===');
  const fs = await import('node:fs');
  fs.mkdirSync('.temp', { recursive: true });
  fs.writeFileSync(
    OUT,
    JSON.stringify(
      {
        probed_at: new Date().toISOString(),
        auctionhouse_timestamp: snap,
        auctionhouse_delay: delay,
        total_ongoing: byId.size,
        pages,
        requests: requestCount,
        first_listing: all[0],
        last_listing: all[all.length - 1],
      },
      null,
      2,
    ),
  );
  console.log(`已写入 ${OUT}（不含 key）`);

  console.log('\n=== 汇总 ===');
  console.log(`在售 ${byId.size} 条 / ${pages} 页 / ${requestCount} 次请求`);
  console.log(`数据年龄 ${now - snap}s（delay 字段 ${delay}）`);
  console.log('把以上输出整段贴回对话即可。');
}

main().catch((e) => fail(e.message, { stack: e.stack }));
