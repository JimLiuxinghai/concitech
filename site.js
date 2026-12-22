/* Concitech global interactions: mobile nav, command palette, reading UX, copy actions */
const KIND_LABELS = { daily: 'AI 日报', article: 'AI 长文', blog: '技术博客', note: '工程笔记' };

function getLibrary() {
  if (!window.__concitechLibraryPromise) {
    window.__concitechLibraryPromise = fetch('/library.json').then(res => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    });
  }
  return window.__concitechLibraryPromise;
}

async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall back
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/* 1. Mobile Navigation Drawer */
const menuBtn = document.querySelector('[data-menu-toggle]');
const mobileNav = document.querySelector('#mobile-nav');
if (menuBtn && mobileNav) {
  const closeMenu = () => {
    mobileNav.dataset.open = 'false';
    menuBtn.setAttribute('aria-expanded', 'false');
  };
  menuBtn.addEventListener('click', () => {
    const open = mobileNav.dataset.open === 'true';
    mobileNav.dataset.open = String(!open);
    menuBtn.setAttribute('aria-expanded', String(!open));
  });
  mobileNav.addEventListener('click', e => {
    if (e.target.closest('a')) closeMenu();
  });
  document.addEventListener('click', e => {
    if (mobileNav.dataset.open === 'true' && !mobileNav.contains(e.target) && !menuBtn.contains(e.target)) {
      closeMenu();
    }
  });
}

/* 2. Global Command Palette Search (⌘K / Ctrl+K / /) */
let cmdModal = null;
let cmdInput = null;
let cmdResults = null;
let cmdKind = '';
let cmdRows = [];
let cmdActive = 0;

function ensureCmdModal() {
  if (cmdModal) return;
  cmdModal = document.createElement('div');
  cmdModal.className = 'cmd-modal';
  cmdModal.hidden = true;
  cmdModal.setAttribute('role', 'dialog');
  cmdModal.setAttribute('aria-modal', 'true');
  cmdModal.setAttribute('aria-label', '跨站搜索');
  cmdModal.innerHTML = [
    '<div class="cmd-dialog">',
    '<div class="cmd-head">',
    '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="9" cy="9" r="5.5" stroke="currentColor" stroke-width="1.8"/><path d="M13.5 13.5L17 17" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    '<input class="cmd-input" type="search" placeholder="搜索 487 篇日报、长文、博客与工程笔记…" aria-label="搜索关键词" autocomplete="off" />',
    '<button type="button" class="button button-sm button-ghost" data-cmd-close>Esc</button>',
    '</div>',
    '<div class="cmd-kinds" role="group" aria-label="来源筛选">',
    '<button type="button" class="kind-tab" data-cmd-kind="" aria-pressed="true">全部</button>',
    '<button type="button" class="kind-tab" data-cmd-kind="daily" aria-pressed="false">AI 日报</button>',
    '<button type="button" class="kind-tab" data-cmd-kind="article" aria-pressed="false">AI 长文</button>',
    '<button type="button" class="kind-tab" data-cmd-kind="blog" aria-pressed="false">技术博客</button>',
    '<button type="button" class="kind-tab" data-cmd-kind="note" aria-pressed="false">工程笔记</button>',
    '</div>',
    '<ul class="cmd-results" role="listbox" aria-label="搜索结果"></ul>',
    '<div class="cmd-foot"><span>↑↓ 选择 · Enter 打开 · Esc 关闭</span><a class="text-link" href="/#library" data-cmd-full>在完整工作台检索 →</a></div>',
    '</div>',
  ].join('');
  document.body.append(cmdModal);

  cmdInput = cmdModal.querySelector('.cmd-input');
  cmdResults = cmdModal.querySelector('.cmd-results');

  cmdModal.addEventListener('click', e => {
    if (e.target === cmdModal || e.target.closest('[data-cmd-close]')) closeCmd();
    if (e.target.closest('[data-cmd-full]')) closeCmd();
  });

  cmdModal.querySelectorAll('[data-cmd-kind]').forEach(btn => {
    btn.addEventListener('click', () => {
      cmdKind = btn.dataset.cmdKind || '';
      cmdModal.querySelectorAll('[data-cmd-kind]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      renderCmd();
      cmdInput.focus();
    });
  });

  cmdInput.addEventListener('input', () => {
    cmdActive = 0;
    renderCmd();
  });

  cmdInput.addEventListener('keydown', e => {
    const items = cmdResults.querySelectorAll('li[role="option"]');
    if (e.key === 'ArrowDown' && items.length) {
      e.preventDefault();
      cmdActive = (cmdActive + 1) % items.length;
      syncCmdActive();
    } else if (e.key === 'ArrowUp' && items.length) {
      e.preventDefault();
      cmdActive = (cmdActive - 1 + items.length) % items.length;
      syncCmdActive();
    } else if (e.key === 'Enter' && items[cmdActive]) {
      e.preventDefault();
      items[cmdActive].querySelector('a')?.click();
    }
  });
}

function syncCmdActive() {
  cmdResults.querySelectorAll('li[role="option"]').forEach((li, i) => {
    const act = i === cmdActive;
    li.classList.toggle('is-active', act);
    li.setAttribute('aria-selected', String(act));
    if (act) li.scrollIntoView({ block: 'nearest' });
  });
}

function renderCmd() {
  const terms = (cmdInput.value || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  const filtered = [];
  for (const row of cmdRows) {
    if (cmdKind && row.kind !== cmdKind) continue;
    const tLow = row.title.toLowerCase();
    const sLow = (row.summary || '').toLowerCase();
    if (!terms.every(t => tLow.includes(t) || sLow.includes(t))) continue;
    const tScore = terms.filter(t => tLow.includes(t)).length;
    filtered.push({ row, tScore });
  }
  filtered.sort((a, b) => {
    if (terms.length && b.tScore !== a.tScore) return b.tScore - a.tScore;
    return b.row.date.localeCompare(a.row.date) || a.row.url.localeCompare(b.row.url, 'en');
  });

  cmdResults.replaceChildren();
  const list = filtered.slice(0, 12);
  if (!list.length) {
    const empty = document.createElement('li');
    empty.className = 'cmd-empty';
    empty.textContent = terms.length ? '没有找到匹配的结果，换个关键词试试。' : '当前来源下暂无内容。';
    cmdResults.append(empty);
    return;
  }

  const fullLink = cmdModal.querySelector('[data-cmd-full]');
  if (fullLink) {
    const q = cmdInput.value.trim();
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (cmdKind) qs.set('kind', cmdKind);
    fullLink.href = qs.toString() ? '/?' + qs.toString() + '#library' : '/#library';
  }

  list.forEach(({ row }, idx) => {
    const li = document.createElement('li');
    li.setAttribute('role', 'option');
    li.setAttribute('aria-selected', String(idx === cmdActive));
    if (idx === cmdActive) li.classList.add('is-active');

    const a = document.createElement('a');
    a.href = row.url;
    if (/^https?:\/\//.test(row.url)) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    const badge = document.createElement('span');
    badge.className = 'kind-badge kind-' + row.kind;
    badge.textContent = KIND_LABELS[row.kind] || row.kind;

    const body = document.createElement('div');
    body.className = 'cmd-item-body';
    const title = document.createElement('span');
    title.className = 'cmd-item-title';
    title.textContent = row.title;
    const meta = document.createElement('span');
    meta.className = 'cmd-item-meta';
    meta.textContent = row.date + (/^https?:\/\//.test(row.url) ? ' · 外站原文 ↗' : ' · 本站笔记');
    body.append(title, meta);

    a.append(badge, body);
    li.append(a);
    cmdResults.append(li);
  });
}

async function openCmd() {
  ensureCmdModal();
  cmdModal.hidden = false;
  document.body.style.overflow = 'hidden';
  cmdActive = 0;
  cmdInput.focus();
  if (!cmdRows.length) {
    cmdResults.innerHTML = '<li class="cmd-empty">正在加载跨站索引…</li>';
    try {
      cmdRows = await getLibrary();
      renderCmd();
    } catch {
      cmdResults.innerHTML = '<li class="cmd-empty">索引加载失败，请稍后重试。</li>';
    }
  } else {
    renderCmd();
  }
}

function closeCmd() {
  if (!cmdModal || cmdModal.hidden) return;
  cmdModal.hidden = true;
  document.body.style.overflow = '';
}

document.addEventListener('click', e => {
  if (e.target.closest('[data-open-search]')) {
    e.preventDefault();
    openCmd();
  }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeCmd();
    if (mobileNav && mobileNav.dataset.open === 'true') {
      mobileNav.dataset.open = 'false';
      menuBtn?.setAttribute('aria-expanded', 'false');
    }
    return;
  }
  const tag = (document.activeElement?.tagName || '').toLowerCase();
  const inField = tag === 'input' || tag === 'textarea' || tag === 'select' || document.activeElement?.isContentEditable;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openCmd();
  } else if (e.key === '/' && !inField && !e.metaKey && !e.ctrlKey && !e.altKey) {
    e.preventDefault();
    openCmd();
  }
});

/* 3. Article Reading Enhancements: Progress Bar, TOC & Code Copy */
const articleBody = document.querySelector('.article-body');
const proseEl = document.querySelector('.prose');

if (articleBody) {
  const progress = document.createElement('div');
  progress.className = 'reading-progress';
  progress.setAttribute('aria-hidden', 'true');
  document.body.prepend(progress);

  let ticking = false;
  const updateProgress = () => {
    ticking = false;
    const rect = articleBody.getBoundingClientRect();
    const total = articleBody.offsetHeight - window.innerHeight * 0.6;
    const scrolled = -rect.top + window.innerHeight * 0.25;
    const ratio = total > 0 ? Math.min(1, Math.max(0, scrolled / total)) : 0;
    progress.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
  };
  window.addEventListener('scroll', () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(updateProgress);
    }
  }, { passive: true });
  updateProgress();
}

const tocTarget = document.querySelector('[data-toc]');
const tocMobileTarget = document.querySelector('[data-toc-mobile]');
if (proseEl && (tocTarget || tocMobileTarget)) {
  const headings = [...proseEl.querySelectorAll('h2')].filter(h => !h.closest('.probe'));
  if (headings.length >= 2) {
    const links = [];
    headings.forEach((h, i) => {
      if (!h.id) h.id = 'sec-' + (i + 1);
      if (tocTarget) {
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = '#' + h.id;
        a.textContent = h.textContent.trim();
        li.append(a);
        tocTarget.append(li);
        links.push({ id: h.id, el: a });
      }
      if (tocMobileTarget) {
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = '#' + h.id;
        a.textContent = h.textContent.trim();
        li.append(a);
        tocMobileTarget.append(li);
      }
    });

    if (links.length && 'IntersectionObserver' in window) {
      const observer = new IntersectionObserver(entries => {
        const visible = entries.filter(en => en.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length) {
          const activeId = visible[0].target.id;
          links.forEach(item => item.el.classList.toggle('is-active', item.id === activeId));
        }
      }, { rootMargin: '-80px 0px -65% 0px', threshold: 0 });
      headings.forEach(h => observer.observe(h));
      links[0].el.classList.add('is-active');
    }
  } else {
    tocTarget?.closest('.toc-box')?.remove();
    tocMobileTarget?.closest('.toc-mobile')?.remove();
  }
}

if (proseEl) {
  proseEl.querySelectorAll('pre').forEach(pre => {
    if (pre.closest('.code-block') || pre.closest('.probe')) return;
    const code = pre.querySelector('code');
    const text = (code || pre).textContent || '';
    const langMatch = (code?.className || '').match(/language-([a-z0-9]+)/i);
    const label = langMatch ? langMatch[1].toUpperCase() : 'CODE';

    const wrap = document.createElement('div');
    wrap.className = 'code-block';
    const bar = document.createElement('div');
    bar.className = 'code-block__bar';
    const span = document.createElement('span');
    span.textContent = label;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'copy-code-btn';
    btn.textContent = '复制';
    btn.addEventListener('click', async () => {
      const ok = await copyText(text);
      btn.textContent = ok ? '已复制' : '复制失败';
      setTimeout(() => { btn.textContent = '复制'; }, 1600);
    });
    bar.append(span, btn);
    pre.parentNode.insertBefore(wrap, pre);
    wrap.append(bar, pre);
  });
}

/* 4. WeChat ID Copy Button */
document.addEventListener('click', async e => {
  const btn = e.target.closest('[data-copy-wechat]');
  if (!btn) return;
  const ok = await copyText(btn.dataset.copyWechat || '智简 Smart&Concise');
  const orig = btn.dataset.origLabel || btn.textContent;
  btn.dataset.origLabel = orig;
  btn.textContent = ok ? '已复制名称' : '复制失败';
  setTimeout(() => { btn.textContent = orig; }, 1800);
});

/* 5. Notes Category Filter (/notes) */
const notesFilterBar = document.querySelector('[data-notes-filter]');
if (notesFilterBar) {
  const btns = [...notesFilterBar.querySelectorAll('button[data-cat]')];
  const cards = [...document.querySelectorAll('.article-grid .article-card[data-category]')];
  const statusEl = document.querySelector('#notes-count');
  btns.forEach(btn => {
    btn.addEventListener('click', () => {
      const cat = btn.dataset.cat || '';
      btns.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      let visible = 0;
      cards.forEach(card => {
        const show = !cat || card.dataset.category === cat;
        card.hidden = !show;
        if (show) visible++;
      });
      if (statusEl) statusEl.textContent = visible + ' 篇笔记';
    });
  });
}

/* 6. Graceful fallback for external cover images */
document.querySelectorAll('.cover-frame img').forEach(img => {
  const hide = () => {
    const frame = img.closest('.cover-frame');
    if (frame) frame.style.display = 'none';
  };
  if (img.complete && img.naturalWidth === 0) hide();
  else img.addEventListener('error', hide, { once: true });
});
