export const labels = {daily:'AI 日报', article:'AI 长文', blog:'技术博客', note:'工程笔记'};

const tagLabels = {
  models: '模型',
  products: '产品',
  research: '研究',
  devtools: '开发工具',
  policy: '政策',
  security: '安全',
  agents: '智能体',
  agent: '智能体',
  infra: '基础设施',
  hardware: '硬件',
  science: '科学',
  business: '商业',
  industry: '行业',
  open: '开源',
  opensource: '开源',
};

export function escape(value) {
  return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
}

export function cleanSummary(value, maxLen = 110) {
  if (typeof value !== 'string') return '';
  let text = value
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/!\[[^\]]*$/g, ' ')
    .replace(/!\[[^\]…]*…?/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`~>#]+/g, ' ')
    .replace(/\b(?:\d+\s+){4,}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return '';
  if (text.length > maxLen) {
    text = text.slice(0, maxLen).replace(/[，,。；;、：:\s]+$/u, '') + '…';
  }
  return text;
}

function normalizeTags(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const t = item.trim();
    if (!t || t.length > 14 || out.includes(t)) continue;
    out.push(t);
    if (out.length >= 2) break;
  }
  return out;
}

export function formatTag(tag) {
  return tagLabels[String(tag).toLowerCase()] || tag;
}

export function coverUrl(item) {
  if (item.kind === 'daily') {
    return 'https://ai.concitech.org/covers/' + item.date + '-zh.webp';
  }
  if (item.kind === 'article') {
    const m = String(item.url).match(/\/articles\/([a-z0-9-]+)\/?$/);
    if (m) return 'https://ai.concitech.org/article-covers/' + m[1] + '.webp';
  }
  return '';
}

export function collect(ai, blog, notes, previous = []) {
  if (ai.version !== 1 || blog.version !== 1) throw Error('Unexpected source version');
  const rows = [
    ...notes,
    ...ai.entries.filter(x => x.language === 'zh'),
    ...blog.posts.map(x => ({...x, kind:'blog'})),
  ];
  const seen = new Set();
  const items = rows.map(entry => {
    const {title, date, url, kind} = entry;
    const origin = kind === 'blog' ? 'https://blog.concitech.org' :
      kind === 'note' ? 'https://concitech.org' : 'https://ai.concitech.org';
    const link = new URL(url, origin);
    const patterns = {
      note: /^\/notes\/[a-z0-9-]+$/,
      daily: /^\/daily\/\d{4}-\d\d-\d\d\/$/,
      article: /^\/articles\/[a-z0-9-]+\/$/,
      blog: /^\/\d{4}\/\d\d\/\d\d\/[^/]+\/$/,
    };
    if (!Object.hasOwn(patterns,kind) || link.origin !== origin || link.username || link.password ||
        link.search || link.hash || !patterns[kind].test(link.pathname) || seen.has(link.href))
      throw Error('Invalid or duplicate link: ' + link.href);
    if (typeof title !== 'string' || !title.trim() || title.length > 400 ||
        !/^\d{4}-\d\d-\d\d$/.test(date) || new Date(date).toISOString().slice(0,10) !== date ||
        (kind === 'daily' && link.pathname !== '/daily/' + date + '/')) throw Error('Bad entry: ' + link.href);
    seen.add(link.href);
    const item = {kind, date, title:title.trim(), url:kind === 'note' ? link.pathname : link.href};
    const summary = cleanSummary(entry.summary ?? entry.description ?? entry.excerpt ?? '');
    if (summary) item.summary = summary;
    const tags = normalizeTags(entry.tags ?? entry.categories);
    if (tags.length) item.tags = tags;
    return item;
  });
  for (const kind of Object.keys(labels)) {
    const count = list => list.filter(x => x.kind === kind).length;
    if (count(items) < Math.max(kind === 'daily' ? 14 : 1, count(previous) * .9))
      throw Error('Unexpected index size: ' + kind);
  }
  return items.sort((a,b) => b.date.localeCompare(a.date) || a.url.localeCompare(b.url,'en'));
}

export function compare(daily) {
  const terms = ['OpenAI','Claude','Anthropic','Gemini','Google','DeepSeek','GPT','智能体','模型','开源','推理','编程','芯片','研究','安全'];
  return terms.map(term => {
    const match = row => row.title.toLowerCase().includes(term.toLowerCase());
    const group = start => daily.slice(start, start + 7).filter(match);
    return {term, now:group(0), before:group(7)};
  }).filter(x => x.now.length || x.before.length)
    .sort((a,b) => b.now.length - a.now.length || b.before.length - a.before.length)
    .slice(0,5);
}

const caretSvg = '<svg class="signal-caret" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M6 4l4 4-4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function renderSegments(count, variant) {
  let cells = '';
  for (let i = 0; i < 7; i++) {
    cells += '<span class="seg-cell' + (i < count ? ' is-lit' : '') + '"></span>';
  }
  return '<span class="seg-track seg-track--' + variant + '">' + cells + '</span>';
}

function renderTagChips(item) {
  if (!item.tags || !item.tags.length) return '';
  return item.tags.slice(0, 2).map(t => '<span class="tag-chip">' + escape(formatTag(t)) + '</span>').join('');
}

function renderSummary(item, maxLen = 96) {
  const text = cleanSummary(item.summary || '', maxLen);
  return text ? '<p>' + escape(text) + '</p>' : '';
}

function renderSignalGroup(label, list) {
  if (!list.length) {
    return '<div class="signal-group"><div class="signal-group__title">' + label + '<span>0 期</span></div><p class="signal-empty">该窗口内标题未提及此词</p></div>';
  }
  const rows = list.map(x =>
    '<li><time datetime="' + x.date + '">' + x.date + '</time><a href="' + escape(x.url) + '" target="_blank" rel="noopener noreferrer">' + escape(x.title) + '</a></li>'
  ).join('');
  return '<div class="signal-group"><div class="signal-group__title">' + label + '<span>' + list.length + ' 期</span></div><ul class="signal-articles">' + rows + '</ul></div>';
}

export function markup(items) {
  const group = kind => items.filter(x => x.kind === kind);
  const daily = group('daily');
  const articles = group('article');
  const blogs = group('blog');
  const notes = group('note');
  const md = i => daily[i].date.slice(5).replace('-', '/');
  const nowRange = md(6) + ' — ' + md(0);
  const beforeRange = md(13) + ' — ' + md(7);
  const lead = daily[0];
  const leadCover = coverUrl(lead);
  const leadSummary = cleanSummary(lead.summary || '', 130);

  // Numbered 01 / 02 / 03 briefs directly below lead story
  const briefItems = articles.slice(0, 3).map((x, idx) =>
    '<li class="brief-item">' +
    '<span class="brief-num" aria-hidden="true">0' + (idx + 1) + '</span>' +
    '<div><div class="brief-meta"><span class="kind-badge kind-article">AI 长文</span><time datetime="' + x.date + '">' + x.date + '</time>' + renderTagChips(x) + '</div>' +
    '<h3><a href="' + escape(x.url) + '" target="_blank" rel="noopener noreferrer">' + escape(x.title) + '</a></h3>' +
    renderSummary(x, 86) + '</div></li>'
  ).join('');

  // Dark Obsidian 14-edition segmented trend radar
  const signalRows = compare(daily).map(({term, now, before}) => {
    const delta = now.length - before.length;
    const deltaClass = delta > 0 ? 'delta-up' : delta < 0 ? 'delta-down' : 'delta-flat';
    const deltaText = delta > 0 ? '+' + delta : String(delta);
    const termEsc = escape(term);
    return [
      '<details class="signal-row">',
      '<summary>',
      '<span class="signal-term">' + caretSvg + '<span>' + termEsc + '</span></span>',
      '<span class="signal-bars" aria-hidden="true">',
      renderSegments(now.length, 'now'),
      renderSegments(before.length, 'before'),
      '</span>',
      '<meter class="sr-only" min="0" max="7" value="' + now.length + '">' + termEsc + ' 最近七期出现 ' + now.length + ' 期，前七期 ' + before.length + ' 期</meter>',
      '<span class="signal-count">' + now.length + '<small> / 7 期</small></span>',
      '<span class="delta-badge ' + deltaClass + '" aria-label="较前七期变化 ' + deltaText + '">' + deltaText + '</span>',
      '</summary>',
      '<div class="signal-detail">',
      renderSignalGroup('本组 7 期（' + nowRange + '）', now),
      renderSignalGroup('前组 7 期（' + beforeRange + '）', before),
      '<div class="signal-actions">',
      '<button type="button" class="button button-sm" data-search-term="' + termEsc + '">在 ' + items.length + ' 篇中检索「' + termEsc + '」</button>',
      '<a class="text-link" href="/notes/edition-window">统计口径说明 →</a>',
      '</div></div></details>',
    ].join('');
  }).join('');

  // 3-Column Visual Cover Showcase (next 3 articles with real 1200x630 WebP covers)
  const visualCards = articles.slice(3, 6).map(x => {
    const cov = coverUrl(x);
    return '<article class="visual-card">' +
      (cov ? '<a class="cover-frame" href="' + escape(x.url) + '" target="_blank" rel="noopener noreferrer" tabindex="-1" aria-hidden="true"><img src="' + escape(cov) + '" width="1200" height="630" loading="lazy" decoding="async" alt="" /></a>' : '') +
      '<div class="visual-card__meta"><span class="kind-badge kind-article">深度长文</span><time datetime="' + x.date + '">' + x.date + '</time>' + renderTagChips(x) + '</div>' +
      '<h3><a href="' + escape(x.url) + '" target="_blank" rel="noopener noreferrer">' + escape(x.title) + '</a></h3>' +
      renderSummary(x, 86) +
      '</article>';
  }).join('');

  // Recent Daily timeline (5 editions after lead)
  const dailyList = daily.slice(1, 6).map(x =>
    '<li><div class="timeline-date"><time datetime="' + x.date + '">' + x.date + '</time><span>美西期号</span></div>' +
    '<div><h4><a href="' + escape(x.url) + '" target="_blank" rel="noopener noreferrer">' + escape(x.title) + '</a></h4>' +
    renderSummary(x, 76) + '</div></li>'
  ).join('');

  // Blog archive (5 posts inside warm linen panel)
  const blogList = blogs.slice(0, 5).map(x =>
    '<li><time datetime="' + x.date + '">' + x.date + (x.tags && x.tags.length ? ' · ' + escape(x.tags.join(' / ')) : '') + '</time>' +
    '<a href="' + escape(x.url) + '" target="_blank" rel="noopener noreferrer">' + escape(x.title) + '</a>' +
    renderSummary(x, 62) + '</li>'
  ).join('');

  return [
    '<div class="edition-bar" aria-label="站点更新概览">',
    '<div class="edition-bar__left">',
    '<span class="edition-live">NO.' + daily.length + ' · ' + lead.date + ' PT</span>',
    '<span class="edition-sep" aria-hidden="true">/</span>',
    '<div class="edition-stats">',
    '<span>共收录 <strong>' + items.length + '</strong> 篇</span>',
    '<span>日报 <strong>' + daily.length + '</strong></span>',
    '<span>长文 <strong>' + articles.length + '</strong></span>',
    '<span>博客 <strong>' + blogs.length + '</strong></span>',
    '<span>笔记 <strong>' + notes.length + '</strong></span>',
    '</div></div>',
    '<div class="edition-bar__right">',
    '<a class="text-link" href="#library">跨站检索 →</a>',
    '<a class="text-link" href="/feed.xml">RSS 订阅</a>',
    '</div></div>',

    '<section class="desk" id="weekly" aria-label="本期聚焦与关键词趋势">',
    '<div class="lead-column">',
    '<article class="lead-story">',
    '<div class="lead-meta"><span class="lead-kicker">最新 AI 日报</span><time datetime="' + lead.date + '">' + lead.date + ' · 太平洋时间</time><span>第 ' + daily.length + ' 期归档</span></div>',
    '<h2><a href="' + escape(lead.url) + '" target="_blank" rel="noopener noreferrer">' + escape(lead.title) + '</a></h2>',
    leadCover ? '<a class="cover-frame lead-cover" href="' + escape(lead.url) + '" target="_blank" rel="noopener noreferrer" tabindex="-1" aria-hidden="true"><img src="' + escape(leadCover) + '" width="1200" height="630" decoding="async" fetchpriority="high" alt="" /></a>' : '',
    leadSummary ? '<p class="lead-summary">' + escape(leadSummary) + '</p>' : '',
    '<div class="lead-footer">',
    '<div class="action-row"><a class="button button-primary" href="' + escape(lead.url) + '" target="_blank" rel="noopener noreferrer">阅读本期全文 ↗</a><a class="button" href="#library">检索 ' + items.length + ' 篇内容</a></div>',
    '<span class="lead-sub">每日双语筛选 · 附原始来源</span>',
    '</div></article>',
    '<section class="brief-section" aria-labelledby="brief-heading">',
    '<div class="brief-section__head"><h2 id="brief-heading">Editors\' Picks · 最新深度长文</h2><a class="text-link" href="https://ai.concitech.org/" target="_blank" rel="noopener noreferrer">前往 AI 日报站 ↗</a></div>',
    '<ul class="brief-list">' + briefItems + '</ul>',
    '</section></div>',

    '<section class="signals" aria-labelledby="signals-heading">',
    '<div class="signals__head">',
    '<div class="signals__eyebrow"><span>14-Edition Radar</span><span class="tabular">样本：14 期中文标题</span></div>',
    '<h2 id="signals-heading">近期关键词趋势对比</h2>',
    '<p class="signals__range"><strong>' + nowRange + '</strong><span>vs</span><strong>' + beforeRange + '</strong><span>· 展开查看原文</span></p>',
    '<div class="signals__legend"><span class="legend-item"><span class="legend-dot legend-dot--now"></span>最近 7 期（每格 1 期）</span><span class="legend-item"><span class="legend-dot legend-dot--before"></span>前 7 期</span></div>',
    '</div>',
    '<div class="signals__body">' + signalRows + '</div>',
    '<div class="signals__foot"><p>来源：<a href="https://ai.concitech.org/archive/" target="_blank" rel="noopener noreferrer">ai.concitech.org</a>。按最近两组各 7 期（美西期号）中文标题统计，缺期跳过；同一词每期最多计 1 次，不区分大小写，仅反映本站选题。<a href="/notes/edition-window">统计方法与样本 →</a></p></div>',
    '</section></section>',

    '<section class="section-block" id="dispatches" aria-labelledby="dispatches-heading">',
    '<div class="section-head"><div><p class="eyebrow"><span class="dot"></span>multi-site dispatch</p><h2 id="dispatches-heading">三站精选内容</h2><p>汇总 AI 深度长文画报、近期日报时间线与个人技术博客长期沉淀。</p></div><a class="text-link" href="#library">在检索工作台查看全部 →</a></div>',
    '<div class="visual-grid">' + visualCards + '</div>',
    '<div class="dispatch-lower">',
    '<section aria-labelledby="panel-daily"><div class="feed-col-head"><h3 id="panel-daily">近期 AI 日报</h3><a class="text-link" href="https://ai.concitech.org/archive/" target="_blank" rel="noopener noreferrer">全部归档 ↗</a></div><ul class="timeline-list">' + dailyList + '</ul></section>',
    '<section class="linen-panel" aria-labelledby="panel-blog"><div class="feed-col-head"><h3 id="panel-blog">技术博客 · 长期沉淀</h3><a class="text-link" href="https://blog.concitech.org/" target="_blank" rel="noopener noreferrer">访问博客 ↗</a></div><p class="linen-panel__note">不追热点，保留经过验证的原创开发记录与翻译精选。</p><ul class="archive-list">' + blogList + '</ul></section>',
    '</div></section>',
  ].join('\n');
}

export function rss(items) {
  const entries = items.slice(0,35).map(x => {
    const href = escape(new URL(x.url,'https://concitech.org').href);
    return '<item><title>[' + labels[x.kind] + '] ' + escape(x.title) + '</title><link>' + href +
      '</link><guid>' + href + '</guid><pubDate>' + new Date(x.date).toUTCString() + '</pubDate></item>';
  });
  return '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Concitech 技术更新</title><link>https://concitech.org/</link><description>AI 日报、技术博客与工程笔记</description><language>zh-CN</language>\n' + entries.join('\n') + '\n</channel></rss>\n';
}
