// 自检脚本的测试。运行方式：node --test tools/check-site.test.mjs
//
// 对应 plan.md 5.2 的自检用例：V-01～V-10。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runChecks } from './check-site.mjs';

const COMMENT_MARKER = 'https://utteranc.es/client.js';
const SITE_PV_MARKER = 'busuanzi_container_site_pv';
const PAGE_PV_MARKER = 'busuanzi_container_page_pv';
const SEARCH_MARKER = 'local-search-input';

const FIRST_POST = 'public/2026/12/10/first/index.html';
const SECOND_POST = 'public/2026/12/10/second/index.html';

// 生成一个最简页面：头部引用一个真实存在的样式文件，正文由调用方给出
function page(body) {
  return `<html><head><link href="/blog/css/main.css"></head><body>${body}</body></html>`;
}

// 首页正文：含一个中文分类的链接（地址是百分号编码的，对应磁盘上的中文目录）
const HOME_BODY = `<span id="${SITE_PV_MARKER}"></span><input id="${SEARCH_MARKER}">`
  + `<a href="/blog/about/">关于</a><a href="/blog/categories/%E6%95%99%E7%A8%8B/">教程</a>`;
const POST_BODY = `${COMMENT_MARKER}<span id="${PAGE_PV_MARKER}"></span>`;

// 构造一个完整、正确的站点目录。两篇文章中第二篇关闭了评论。
function createSite(t) {
  const siteDir = mkdtempSync(join(tmpdir(), 'check-site-'));
  t.after(() => rmSync(siteDir, { recursive: true, force: true }));

  const write = (rel, content) => {
    const file = join(siteDir, rel);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, content);
  };
  const remove = (rel) => unlinkSync(join(siteDir, rel));

  write('_config.yml', 'title: 测试站点\nroot: /blog/\n');
  write('source/_posts/first.md', '---\ntitle: 第一篇文章\ndate: 2026-12-10 09:00:00\n---\n正文\n');
  write('source/_posts/second.md', '---\ntitle: 第二篇文章\ndate: 2026-12-10 10:00:00\ncomments: false\n---\n正文\n');

  write('package-lock.json', JSON.stringify({
    packages: { 'node_modules/a': { resolved: 'https://registry.npmjs.org/a/-/a-1.0.0.tgz' } },
  }));

  write('public/local-search.xml', [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<search>',
    '  <entry><title>第一篇文章</title><url>/blog/2026/12/10/first/</url></entry>',
    '  <entry><title>第二篇文章</title><url>/blog/2026/12/10/second/</url></entry>',
    '</search>',
    '',
  ].join('\n'));

  for (const dir of ['archives', 'categories', 'tags', 'about']) {
    write(`public/${dir}/index.html`, page(''));
  }
  write('public/404.html', page(''));
  write('public/categories/教程/index.html', page(''));
  write('public/css/main.css', '');
  write('public/index.html', page(HOME_BODY));
  write(FIRST_POST, page(POST_BODY));
  write(SECOND_POST, page(`<span id="${PAGE_PV_MARKER}"></span>`));

  return { siteDir, write, remove };
}

test('正例：完整的站点没有任何失败项', (t) => {
  const { siteDir } = createSite(t);
  const result = runChecks({ siteDir });
  assert.deepEqual(result.failures, []);
  assert.ok(result.passed > 0, '应有已通过的检查项');
});

test('正例：关闭评论的文章不含评论标记时不算失败（V-10）', (t) => {
  const { siteDir } = createSite(t);
  const result = runChecks({ siteDir });
  assert.deepEqual(result.failures, []);
});

// 反例：每个用例改动一处，预期自检指出对应的问题
const negativeCases = [
  {
    name: '缺少必需文件 about/index.html（V-09）',
    mutate: (site) => site.remove('public/about/index.html'),
    expect: 'public/about/index.html',
  },
  {
    name: '首页缺少统计标记',
    mutate: (site) => site.write('public/index.html', page(`<input id="${SEARCH_MARKER}">`)),
    expect: 'public/index.html',
  },
  {
    name: '首页缺少搜索标记',
    mutate: (site) => site.write('public/index.html', page(`<span id="${SITE_PV_MARKER}"></span>`)),
    expect: 'public/index.html',
  },
  {
    name: '首页出现重复前缀 /blog/blog/',
    mutate: (site) => site.write('public/index.html', page(`${HOME_BODY}<a href="/blog/blog/about/">x</a>`)),
    expect: '/blog/blog/',
  },
  {
    name: '普通文章页缺少评论标记（V-04）',
    mutate: (site) => site.write(FIRST_POST, page(`<span id="${PAGE_PV_MARKER}"></span>`)),
    expect: FIRST_POST,
  },
  {
    name: '关闭评论的文章页出现了评论标记（V-05）',
    mutate: (site) => site.write(SECOND_POST, page(POST_BODY)),
    expect: SECOND_POST,
  },
  {
    name: '文章页缺少阅读数标记（V-07）',
    mutate: (site) => site.write(FIRST_POST, page(COMMENT_MARKER)),
    expect: FIRST_POST,
  },
  {
    name: '搜索索引缺少文章标题（V-06）',
    mutate: (site) => site.write('public/local-search.xml', '<search></search>'),
    expect: '第一篇文章',
  },
  {
    name: '站内链接指向不存在的文件（V-03）',
    mutate: (site) => site.write('public/index.html', page(`${HOME_BODY}<a href="/blog/js/missing.js">x</a>`)),
    expect: '/blog/js/missing.js',
  },
  {
    name: '文章页的站内链接指向不存在的文件（V-03）',
    mutate: (site) => site.write(FIRST_POST, page(`${POST_BODY}<img src="/blog/img/missing.png">`)),
    expect: '/blog/img/missing.png',
  },
  {
    name: '站内链接指向不存在的中文分类目录',
    mutate: (site) => site.write('public/index.html', page(`${HOME_BODY}<a href="/blog/categories/%E4%B8%8D%E5%AD%98%E5%9C%A8/">x</a>`)),
    expect: '/blog/categories/%E4%B8%8D%E5%AD%98%E5%9C%A8/',
  },
  {
    name: 'lockfile 含非公共源的包地址（V-08）',
    mutate: (site) => site.write('package-lock.json', JSON.stringify({
      packages: { 'node_modules/a': { resolved: 'http://internal.example.com/a/-/a-1.0.0.tgz' } },
    })),
    expect: 'http://internal.example.com/a/-/a-1.0.0.tgz',
  },
  {
    name: '缺少 lockfile',
    mutate: (site) => site.remove('package-lock.json'),
    expect: 'package-lock.json',
  },
];

for (const item of negativeCases) {
  test(`反例：${item.name}`, (t) => {
    const site = createSite(t);
    item.mutate(site);
    const result = runChecks({ siteDir: site.siteDir });
    assert.ok(
      result.failures.some((failure) => failure.includes(item.expect)),
      `应指出“${item.expect}”，实际失败项：\n${result.failures.join('\n') || '（无）'}`,
    );
  });
}
