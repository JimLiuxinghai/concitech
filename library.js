const PAGE_SIZE = 12;
const kinds = { daily: 'AI 日报', article: 'AI 长文', blog: '技术博客', note: '工程笔记' };

const form = document.querySelector('#find');
const input = form?.elements?.keyword;
const clearBtn = document.querySelector('#search-clear');
const tabButtons = [...document.querySelectorAll('.kind-tab[data-kind]')];
const topicButtons = [...document.querySelectorAll('.topic-chip[data-topic]')];
const output = document.querySelector('#matches');
const count = document.querySelector('#match-count');
const foot = document.querySelector('#search-foot');
const shownLabel = document.querySelector('#shown-count');
const moreBtn = document.querySelector('#more');
const section = document.querySelector('#library');

let rows = [];
let hits = [];
let shown = 0;
let activeKind = '';
let activeIndex = -1;

function loadLibrary() {
  if (!window.__concitechLibraryPromise) {
    window.__concitechLibraryPromise = fetch('/library.json').then(res => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    });
  }
  return window.__concitechLibraryPromise;
}

function appendHighlighted(container, text, terms) {
  const source = String(text || '');
  const cleanTerms = terms.filter(Boolean).sort((a, b) => b.length - a.length);
  if (!cleanTerms.length) {
    container.textContent = source;
    return;
  }
  const escaped = cleanTerms.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp('(' + escaped.join('|') + ')', 'gi');
  const parts = source.split(regex);
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;
    if (i % 2 === 1) {
      const mark = document.createElement('mark');
      mark.textContent = part;
      container.append(mark);
    } else {
      container.append(part);
    }
  }
}

function showSkeleton() {
  output.replaceChildren();
  for (let i = 0; i < 4; i++) {
    const li = document.createElement('li');
    li.className = 'skeleton-row';
    const l1 = document.createElement('div');
    l1.className = 'skeleton-line';
    l1.style.width = (55 + (i % 3) * 14) + '%';
    const l2 = document.createElement('div');
    l2.className = 'skeleton-line';
    l2.style.width = (32 + (i % 2) * 18) + '%';
    li.append(l1, l2);
    output.append(li);
  }
}

function updateActiveRow() {
  const items = output.querySelectorAll('.match-item');
  items.forEach((el, idx) => {
    const isAct = idx === activeIndex;
    el.classList.toggle('is-active', isAct);
    if (isAct) el.scrollIntoView({ block: 'nearest' });
  });
}

function updateTabCounts(terms) {
  const byKind = { '': 0, daily: 0, article: 0, blog: 0, note: 0 };
  for (const row of rows) {
    const hay = (row.title + ' ' + (row.summary || '')).toLowerCase();
    if (terms.every(t => hay.includes(t))) {
      byKind['']++;
      if (Object.hasOwn(byKind, row.kind)) byKind[row.kind]++;
    }
  }
  for (const btn of tabButtons) {
    const k = btn.dataset.kind || '';
    const isSelected = k === activeKind;
    btn.setAttribute('aria-pressed', String(isSelected));
    const badge = btn.querySelector('.tab-count');
    if (badge) badge.textContent = String(byKind[k] ?? 0);
  }
}

function append(terms) {
  const slice = hits.slice(shown, shown + PAGE_SIZE);
  for (const item of slice) {
    const li = document.createElement('li');
    li.className = 'match-item';

    const link = document.createElement('a');
    link.className = 'match-link';
    link.href = item.url;
    if (/^https?:\/\//.test(item.url)) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }

    const meta = document.createElement('div');
    meta.className = 'match-meta';
    const badge = document.createElement('span');
    badge.className = 'kind-badge kind-' + item.kind;
    badge.textContent = kinds[item.kind] || item.kind;
    const time = document.createElement('time');
    time.dateTime = item.date;
    time.textContent = item.date;
    meta.append(badge, time);

    const body = document.createElement('div');
    body.className = 'match-body';
    const title = document.createElement('span');
    title.className = 'match-title';
    appendHighlighted(title, item.title, terms);
    body.append(title);
    if (item.summary) {
      const sum = document.createElement('p');
      sum.className = 'match-summary';
      appendHighlighted(sum, item.summary, terms);
      body.append(sum);
    }

    const arrow = document.createElement('span');
    arrow.className = 'match-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = /^https?:\/\//.test(item.url) ? '↗' : '→';

    link.append(meta, body, arrow);
    li.append(link);
    output.append(li);
    shown++;
  }

  const hasMore = shown < hits.length;
  moreBtn.hidden = !hasMore;
  if (hits.length > 0) {
    foot.hidden = false;
    shownLabel.textContent = '已显示 ' + shown + ' / ' + hits.length + ' 篇';
  } else {
    foot.hidden = true;
  }
}

function renderEmpty(keyword) {
  foot.hidden = true;
  moreBtn.hidden = true;
  const li = document.createElement('li');
  li.className = 'search-empty';
  const h3 = document.createElement('h3');
  h3.textContent = '未找到匹配的内容';
  const p = document.createElement('p');
  p.textContent = keyword
    ? '没有包含「' + keyword + '」的条目。试试更短的词、切换为全部来源，或清除筛选条件。'
    : '当前来源下暂无内容。';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'button button-sm';
  btn.textContent = '清空筛选条件';
  btn.addEventListener('click', () => {
    input.value = '';
    activeKind = '';
    filter();
    input.focus();
  });
  li.append(h3, p, btn);
  output.append(li);
}

function filter() {
  const raw = input.value;
  const terms = raw.toLowerCase().trim().split(/\s+/).filter(Boolean);
  clearBtn.hidden = !raw;
  activeIndex = -1;

  updateTabCounts(terms);

  const matched = [];
  for (const row of rows) {
    if (activeKind && row.kind !== activeKind) continue;
    const titleLower = row.title.toLowerCase();
    const sumLower = (row.summary || '').toLowerCase();
    if (!terms.every(t => titleLower.includes(t) || sumLower.includes(t))) continue;
    const titleHits = terms.filter(t => titleLower.includes(t)).length;
    matched.push({ row, titleHits });
  }

  matched.sort((a, b) => {
    if (terms.length && b.titleHits !== a.titleHits) return b.titleHits - a.titleHits;
    return b.row.date.localeCompare(a.row.date) || a.row.url.localeCompare(b.row.url, 'en');
  });

  hits = matched.map(m => m.row);
  shown = 0;
  output.replaceChildren();

  if (hits.length) {
    const scopeLabel = activeKind ? kinds[activeKind] : '全部来源';
    count.textContent = terms.length
      ? scopeLabel + '中找到 ' + hits.length + ' 篇匹配结果 · 标题优先，按日期倒序'
      : scopeLabel + '共 ' + hits.length + ' 篇 · 按日期倒序';
    append(terms);
  } else {
    count.textContent = '0 篇匹配结果';
    renderEmpty(raw.trim());
  }
}

function applyExternalSearch(term) {
  if (!input) return;
  input.value = term;
  activeKind = '';
  if (rows.length) filter();
  section?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  setTimeout(() => input.focus({ preventScroll: true }), 320);
}

document.addEventListener('click', event => {
  const btn = event.target.closest('[data-search-term]');
  if (!btn) return;
  event.preventDefault();
  applyExternalSearch(btn.dataset.searchTerm || '');
});

if (form && output && count && moreBtn) {
  form.addEventListener('submit', e => e.preventDefault());

  const params = new URLSearchParams(location.search);
  const initQ = params.get('q');
  const initKind = params.get('kind');
  if (initQ) input.value = initQ;
  if (initKind && Object.hasOwn(kinds, initKind)) activeKind = initKind;

  showSkeleton();
  count.textContent = '正在加载跨站索引…';

  async function init() {
    try {
      rows = await loadLibrary();
      form.hidden = false;

      input.addEventListener('input', filter);
      clearBtn.addEventListener('click', () => {
        input.value = '';
        filter();
        input.focus();
      });

      input.addEventListener('keydown', e => {
        const items = output.querySelectorAll('.match-item');
        if (e.key === 'ArrowDown' && items.length) {
          e.preventDefault();
          activeIndex = (activeIndex + 1) % items.length;
          updateActiveRow();
        } else if (e.key === 'ArrowUp' && items.length) {
          e.preventDefault();
          activeIndex = activeIndex <= 0 ? items.length - 1 : activeIndex - 1;
          updateActiveRow();
        } else if (e.key === 'Enter' && activeIndex >= 0 && items[activeIndex]) {
          e.preventDefault();
          items[activeIndex].querySelector('a')?.click();
        } else if (e.key === 'Escape') {
          if (input.value) {
            input.value = '';
            filter();
          } else {
            input.blur();
          }
        }
      });

      for (const btn of tabButtons) {
        btn.addEventListener('click', () => {
          activeKind = btn.dataset.kind || '';
          filter();
        });
      }

      for (const chip of topicButtons) {
        chip.addEventListener('click', () => {
          input.value = chip.dataset.topic || '';
          activeKind = '';
          filter();
          input.focus();
        });
      }

      moreBtn.addEventListener('click', () => {
        const terms = input.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
        append(terms);
      });

      filter();
    } catch {
      output.replaceChildren();
      count.textContent = '索引暂时无法加载';
      const li = document.createElement('li');
      li.className = 'search-empty';
      const p = document.createElement('p');
      p.textContent = '索引加载失败，上方精选内容与工程笔记仍可正常阅读。';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'button button-sm';
      retry.textContent = '重新加载索引';
      retry.addEventListener('click', () => {
        window.__concitechLibraryPromise = null;
        showSkeleton();
        count.textContent = '正在重试加载…';
        init();
      });
      li.append(p, retry);
      output.append(li);
    }
  }

  init();
}
