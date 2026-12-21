import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { collect, compare, escape, markup, rss } from './digest.mjs';
const read = file => readFileSync(file,'utf8');
const items = JSON.parse(read('library.json'));
const notes = items.filter(x=>x.kind==='note');
const ai = {version:1,entries:items.filter(x=>['article','daily'].includes(x.kind)).map(x=>({...x,language:'zh'}))};
const blog = {version:1,posts:items.filter(x=>x.kind==='blog')};

test('homepage and feed match the full validated snapshot',()=>{
  assert.deepEqual(collect(ai,blog,notes,items),items);
  assert.ok(read('index.html').includes(markup(items)));
  assert.equal(read('feed.xml'),rss(items));
  assert.equal(escape('<&>'), '&lt;&amp;&gt;');
});
test('reject duplicate, unexpected destinations and incomplete updates',()=>{
  for (const url of [blog.posts[0].url, 'https://example.org/2026/01/01/test/', 'javascript:void(0)']) {
    assert.throws(()=>collect(ai,{...blog,posts:[...blog.posts,{...blog.posts[0],url}]},notes));
  }
  assert.throws(()=>collect(ai,{...blog,posts:blog.posts.slice(0,1)},notes,items));
});
test('two seven-edition windows count each title once and ignore older editions',()=>{
  const rows = Array.from({length:15},(_,i)=>({title:[0,1,7,14].includes(i)?'GPT gpt':'其他'}));
  const [term] = compare(rows);
  assert.deepEqual([term.term,term.now.length,term.before.length],['GPT',2,1]);
});
