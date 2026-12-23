import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { escape, labels } from './digest.mjs';

const topics = [
  ['agents','AI Agent',/agent|智能体/i,'怎样验证智能体真的完成了任务？',
    '用一次小型代码修复测试智能体。准备一个可重复触发的错误，例如日报在午夜后把昨天的文章重复收录。先保存失败测试和预期输出，再让智能体独立处理。',
    '给它两份输入，一份包含跨日的同一链接，一份包含标题相同但链接不同的文章。验收时检查前者只出现一次，后者仍保留两条。把测试放在工作目录之外，避免实现和验收条件一起被改写。',
    '把失败拆成三类记录。没找到相关文件，先检查检索范围。找到了却改错逻辑，补充反例。结果正确却改动无关文件，收紧可写目录。每次只换一个条件再跑。'],
  ['claude-code','Claude Code',/claude code/i,'如何给代码任务划定修改范围？',
    '以静态博客换主题为例。把长期有效的构建命令和禁止手改的输出目录写进项目说明。把本次要改的文章模板、样例 URL 和验收标准放在任务里。',
    '先要求列出标题从 Markdown 到最终 HTML 的路径。若首页和文章页共用布局，明确只动文章页。生成后对照一篇中文长标题、一篇无摘要的旧文章和首页，检查标题有没有重复拼接站名。',
    '用 git diff --stat 检查改动范围，再用 git status --short 查新增文件。若出现大批生成文件，先核实部署流程是否跟踪它们，再决定提交哪些文件。'],
  ['codex','Codex',/codex/i,'如何验收一次自动改码？',
    '从一条可以独立验证的任务开始。例如让周报归档只展示已经结束的自然周。给 Codex 一组固定日期和现有测试命令，要求先复现周日提前归档的问题。',
    '用同一份输入分别模拟北京时间周日 23:59 和周一 00:01。前者不应出现本周，后者应出现刚结束的一周。再删掉周三的数据，检查页面是否如实显示缺期。',
    '评审时先读预期值，再读实现。若测试和实现共用同一个日期函数，两边可能同时算错。把跨年周的起止日期直接写进样例，最后连续生成两次，确认第二次没有无意义的文件变更。'],
  ['deepseek','DeepSeek',/deepseek/i,'怎样区分模型能力和工具链的影响？',
    '比较两个编程助手时，先固定仓库版本、任务说明和通过条件。记录具体模型版本、上下文预算、可用工具和重试次数，避免把自动重试带来的提升都算给模型。',
    '第一轮只换模型，第二轮固定模型再换执行框架。每次从干净目录开始，保存首次通过时间、工具调用次数、最终差异和实际费用。失败任务也要计入总费用。',
    '例如十次任务共花费 6 元，只有三次通过验收，每次成功的平均成本就是 2 元。若两个框架无法使用同一组工具，把结果标为整套方案的对比，单独列出差异。'],
  ['mcp','MCP',/mcp/i,'接入工具前要验证哪些边界？',
    '把日报检索做成 MCP 工具时，先定义最小输入。用日期、关键词和条数上限查询公开资料，返回标题、发布日期和原文链接。搜索结果里的文字只作为资料使用。',
    '分别测试无结果、日期非法和上游超时。无结果返回空列表，非法日期提示修正参数，超时明确表示暂时无法查询。若三种情况都返回空列表，助手很容易把故障解释成当天没有更新。',
    '用只读账号做第一轮联调。把发布操作拆成单独的工具，预览时展示目标站点和内容差异。用测试站检查取消后没有写入、重复请求不会生成两篇文章，再考虑开放发布权限。']
];
export const routes = ['weekly', ...topics.map(([slug])=>'topics/'+slug)];
const nav = '<nav class="guide-links" aria-label="周报与专题"><a href="/weekly">周报归档</a>' +
  topics.map(([slug,name])=>'<a href="/topics/'+slug+'">'+name+'</a>').join('')+'</nav>';
const read = file=>readFileSync(file,'utf8');
const list = rows=>'<ul>'+rows.map(i=>'<li><small>'+i.date+' · '+labels[i.kind]+'</small><br><a href="'+escape(i.url)+'">'+escape(i.title)+'</a></li>').join('')+'</ul>';
const shift = (date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10);

export function generate(items) {
  mkdirSync('topics',{recursive:true});
  const today = new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});
  let map = read('sitemap.xml');
  const template = read('notes.html').replaceAll(' aria-current="page"','');
  function page(route,title,desc,body) {
    const url = 'https://concitech.org/'+route;
    const html = template.replaceAll(template.match(/<title>(.*?)<\/title>/)[1],title+' · Concitech')
      .replaceAll(template.match(/name="description" content="(.*?)"/)[1],desc)
      .replaceAll('https://concitech.org/notes"',url+'"')
      .replace(/<main[\s\S]*?<\/main>/,()=>'<main id="main" class="site-shell"><div class="guide">'+nav+
        '<h1>'+title+'</h1><p>'+desc+'</p>'+body+'</div></main>');
    const file = route+'.html';
    if (existsSync(file) && read(file)===html && map.includes('<loc>'+url+'</loc>')) return;
    writeFileSync(file,html);
    const line = '  <url><loc>'+url+'</loc><lastmod>'+today+'</lastmod></url>';
    map = map.split('\n').filter(s=>!s.includes('<loc>'+url+'</loc>')).join('\n')
      .replace('</urlset>',line+'\n</urlset>');
  }
  for (const [slug,name,re,question,intro,example,check] of topics) {
    const rows = items.filter(i=>re.test(i.title));
    page('topics/'+slug,name+' 开发实践与技术追踪',question+intro,
      '<h2>动手验证</h2><p>'+example+'</p><p>'+check+'</p>'+
      [['深度文章与博客',false],['相关日报',true]].map(([label,daily])=>{
        const group = rows.filter(i=>(i.kind==='daily')===daily).slice(0,8);
        return group.length ? '<h2>'+label+'</h2>'+list(group) : '';
      }).join(''));
  }
  const weeks = new Map();
  for (const row of items.filter(i=>i.kind==='daily')) {
    const monday = shift(row.date,-((new Date(row.date).getUTCDay()+6)%7));
    if (shift(monday,6)>=today) continue;
    if (!weeks.has(monday)) weeks.set(monday,[]);
    weeks.get(monday).push(row);
  }
  const archive = [...weeks].filter(([,rows])=>rows.length>=3).map(([start,rows])=>{
    const end = shift(start,6);
    const related = items.filter(i=>i.kind!=='daily' && i.date>=start && i.date<=end);
    const counts = topics.map(([slug,name,re])=>[slug,name,rows.filter(i=>re.test(i.title)).length])
      .filter(x=>x[2]).sort((a,b)=>b[2]-a[2]);
    return '<section id="week-'+start+'"><h2>'+start+' 至 '+end+'</h2><p>收录 '+rows.length+' 期日报'+
      (counts.length?'，头条提及 '+counts.map(([slug,name,n])=>'<a href="/topics/'+slug+'">'+name+'</a> '+n+' 次').join('、'):'')+
      '。</p>'+list(rows)+(related.length?'<details><summary>同期长文与开发笔记（'+related.length+'）</summary>'+list(related)+'</details>':'')+'</section>';
  });
  page('weekly','AI 技术周报归档','按周回看 AI 日报头条与同期技术文章。每周一至周日为一期，仅展示已结束且至少收录三期日报的周次。专题按头条标题匹配，同一条可以涉及多个专题。',archive.join(''));
  writeFileSync('sitemap.xml',map);
}
