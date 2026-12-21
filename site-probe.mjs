// Runs in a browser on the tested origin, or in Node 20+ from the command line.
const checks = [
  ['首页', '/', 200, 'text/html', /<title[^>]*>[^<]+<\/title>/i, '确认站点根目录有带标题的 HTML。'],
  ['缺失页面', '/__concitech_missing_page__', 404, 'text/html', null, '请检查首页回退规则、错误页类型及广告脚本。单页应用需要另外验证路由。'],
  ['抓取规则', '/robots.txt', 200, 'text/plain', /^\s*user-agent\s*:/im, '检查 robots.txt 的路径与 User-agent 声明。'],
  ['站点地图', '/sitemap.xml', 200, 'xml', /<(urlset|sitemapindex)\b/i, '检查 XML 根元素。使用其他地图路径时请修改脚本。'],
  ['广告授权', '/ads.txt', 200, 'text/plain', /^\s*[^#,\s]+\s*,\s*[^,\s]+\s*,\s*(DIRECT|RESELLER)\b/im, '检查根目录是否有纯文本授权行。未投放广告的站点可忽略。'],
];

export async function inspectSite(origin, request = fetch) {
  return Promise.all(checks.map(async ([label, path, expected, type, pattern, hint]) => {
    try {
      const response = await request(new URL(path, origin), {
        cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(10000),
      });
      const mime = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() || '';
      const body = await response.text();
      const ok = response.status === expected &&
        (type === 'xml' ? /^(application|text)\/xml$|\+xml$/.test(mime) : mime === type) &&
        (pattern ? pattern.test(body) : !/adsbygoogle\.js/i.test(body));
      return { label, path, expected, status: response.status, mime, ok,
        detail: ok ? '符合预期' : hint };
    } catch {
      return { label, path, expected, status: '—', mime: '', ok: false,
        detail: '请求未完成，请检查网络、超时或浏览器拦截。' };
    }
  }));
}

if (typeof document !== 'undefined') {
  const button = document.querySelector('#run-probe');
  const report = document.querySelector('#probe-report');
  const summary = document.querySelector('#probe-summary');
  button.disabled = false;
  button.addEventListener('click', async () => {
    button.disabled = true;
    report.replaceChildren();
    summary.textContent = '正在请求本站的 5 个地址…';
    try {
      const results = await inspectSite(location.origin);
      for (const result of results) {
        const row = document.createElement('li');
        const status = document.createElement('strong');
        status.textContent = result.status;
        row.classList.toggle('warning', !result.ok);
        row.append(status, result.label + ' · ' + result.mime + ' · ' + result.detail);
        report.append(row);
      }
      summary.textContent = results.filter(item => item.ok).length + ' / 5 项符合预期。缺失页面应返回 404。';
    } finally {
      button.disabled = false;
    }
  });
} else if (typeof process !== 'undefined' && process.argv[1]) {
  const { pathToFileURL } = await import('node:url');
  if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    const site = new URL(process.argv[2] || 'https://concitech.org');
    if (!['http:', 'https:'].includes(site.protocol)) throw new Error('请输入 HTTP 或 HTTPS 地址');
    const results = await inspectSite(site.origin);
    console.table(results);
    if (results.some(item => !item.ok)) process.exitCode = 1;
  }
}
