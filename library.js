const form = document.querySelector('#find');
const output = document.querySelector('#matches');
const count = document.querySelector('#match-count');
const more = document.querySelector('#more');
const kinds = {daily:'AI 日报', article:'AI 长文', blog:'技术博客', note:'工程笔记'};
let rows = [], hits = [], shown = 0;

function append() {
  for (const item of hits.slice(shown,shown+8)) {
    const li = document.createElement('li');
    const label = document.createElement('span');
    label.textContent = item.date + ' · ' + kinds[item.kind];
    const link = document.createElement('a');
    link.href = item.url;
    link.textContent = item.title;
    li.append(label,link);
    output.append(li);
    shown++;
  }
  more.hidden = shown >= hits.length;
}
function filter() {
  const kind = form.elements.kind.value;
  const terms = form.elements.keyword.value.toLowerCase().trim().split(/\s+/);
  hits = rows.filter(row => (!kind || row.kind === kind) &&
    terms.every(term => row.title.toLowerCase().includes(term)));
  shown = 0;
  output.replaceChildren();
  count.textContent = hits.length ? hits.length + ' 篇 · 按日期倒序' : '未找到匹配标题。试试更短的关键词，或切换到全部来源。';
  append();
}
form.addEventListener('submit', e=>e.preventDefault());
try {
  const response = await fetch('/library.json');
  if (!response.ok) throw Error('Index unavailable');
  rows = await response.json();
  form.hidden = false;
  form.addEventListener('input',filter);
  more.addEventListener('click',append);
  filter();
} catch {
  count.textContent = '索引暂时无法加载，请刷新重试。上方的原文和工程笔记仍可阅读。';
}
