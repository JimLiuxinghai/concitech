export const labels = {daily:'AI 日报', article:'AI 长文', blog:'技术博客', note:'工程笔记'};
export function escape(value) {
  return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
}

export function collect(ai, blog, notes, previous = []) {
  if (ai.version !== 1 || blog.version !== 1) throw Error('Unexpected source version');
  const rows = [
    ...notes,
    ...ai.entries.filter(x => x.language === 'zh'),
    ...blog.posts.map(x => ({...x, kind:'blog'})),
  ];
  const seen = new Set();
  const items = rows.map(({title,date,url,kind}) => {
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
    return {kind, date, title:title.trim(), url:kind === 'note' ? link.pathname : link.href};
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

export function markup(items) {
  const group = kind => items.filter(x => x.kind === kind);
  const daily = group('daily');
  const date = i => daily[i].date.slice(5).replace('-', '/');
  const link = x => '<a href="' + escape(x.url) + '">' + escape(x.title) + '</a>';
  const row = x => '<li><time datetime="' + x.date + '">' + x.date + '</time>' + link(x) + '</li>';
  const bars = compare(daily).map(({term,now,before}) => {
    const delta = now.length - before.length;
    return '<details><summary><span>' + term + '</span><meter aria-label="最近七期命中数" min="0" max="7" value="' + now.length + '"></meter><b>' + now.length + ' 期</b><small>' + (delta>0?'+':'') + delta + '</small></summary>' +
      '<p>本组 ' + now.length + ' 期，前组 ' + before.length + ' 期</p><ul>' +
      [...now,...before].map(row).join('') + '</ul></details>';
  }).join('');
  function column(kind) {
    return '<section><h3>' + labels[kind] + '</h3><ul>' + group(kind).slice(0,3).map(row).join('') + '</ul></section>';
  }
  return [
    '<section class="desk" id="weekly">',
    '<div class="lead-story"><p class="stamp">CONCITECH &nbsp; / &nbsp; 技术周报 &nbsp;·&nbsp; 已收录 ' + daily.length + ' 期日报</p>',
    '<h1>过去七期，<br>AI 日报在写什么？</h1>',
    '<p>最新一期 · ' + daily[0].date + '（太平洋时间）</p><h2>' + link(daily[0]) + '</h2>',
    '<div class="action-row"><a class="button button-primary" href="#library">检索 ' + items.length + ' 篇内容</a><a class="button" href="/feed.xml">订阅 RSS</a></div></div>',
    '<section class="signals"><p class="stamp">标题关键词 &nbsp; / &nbsp; 出现期数与增减</p>',
    '<h2>' + date(6) + ' — ' + date(0) + '</h2><p>对比 ' + date(13) + ' — ' + date(7) + ' · 展开查看原文</p>',
    bars,
    '<p>按最近两组各 7 期的中文标题统计，缺期跳过。同一词每期最多记一次，不区分大小写，只反映本站选题。<a href="/notes/edition-window">统计方法</a></p></section></section>',
    '<section class="dispatch"><h2>最近发布</h2><div class="columns">' + ['daily','article','blog'].map(column).join('') + '</div></section>',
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
