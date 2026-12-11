// 自检脚本的测试。运行方式：node --test tools/check-site.test.mjs
//
// 对应 plan.md 5.2 的自检用例：V-01～V-10，以及复核后补充的回归用例。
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
const AUTHOR = '测试作者';

const ABOUT_PAGE = 'public/about/index.html';
const FIRST_POST = 'public/2026/12/10/first/index.html';
const SECOND_POST = 'public/2026/12/10/second/index.html';
// 第三篇文章的目录名是中文，而搜索索引里它的地址是百分号编码的
const THIRD_POST = 'public/2026/12/10/第三篇/index.html';
const THIRD_POST_URL = '/blog/2026/12/10/%E7%AC%AC%E4%B8%89%E7%AF%87/';

// 生成一个最简页面：头部引用一个真实存在的样式文件，正文由调用方给出
function page(body, head = '<link href="/blog/css/main.css">') {
  return `<html><head>${head}</head><body>${body}</body></html>`;
}

// 首页正文：含一个中文分类的链接（地址是百分号编码的，对应磁盘上的中文目录）
const HOME_BODY = `<span id="${SITE_PV_MARKER}"></span><input id="${SEARCH_MARKER}">`
  + `<a href="/blog/about/">关于</a><a href="/blog/categories/%E6%95%99%E7%A8%8B/">教程</a>`;
const POST_BODY = `${COMMENT_MARKER}<span id="${PAGE_PV_MARKER}"></span>`;
const ABOUT_BODY = `<div class="about-name">${AUTHOR}</div>`;

// 构造一个完整、正确的站点目录。三篇文章中第二篇关闭了评论，第三篇的目录名是中文。
function createSite(t) {
  const siteDir = mkdtempSync(join(tmpdir(), 'check-site-'));
  t.after(() => rmSync(siteDir, { recursive: true, force: true }));

  const write = (rel, content) => {
    const file = join(siteDir, rel);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, content);
  };
  const remove = (rel) => unlinkSync(join(siteDir, rel));

  write('_config.yml', `title: 测试站点\nauthor: ${AUTHOR}\nroot: /blog/\n`);
  write('source/_posts/first.md', '---\ntitle: 第一篇文章\ndate: 2026-12-10 09:00:00\n---\n正文\n');
  write('source/_posts/second.md', '---\ntitle: 第二篇文章\ndate: 2026-12-10 10:00:00\ncomments: false\n---\n正文\n');
  write('source/_posts/third.md', '---\ntitle: 第三篇文章\ndate: 2026-12-10 11:00:00\n---\n正文\n');

  write('package-lock.json', JSON.stringify({
    packages: { 'node_modules/a': { resolved: 'https://registry.npmjs.org/a/-/a-1.0.0.tgz' } },
  }));

  write('public/local-search.xml', [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<search>',
    '  <entry><title>第一篇文章</title><url>/blog/2026/12/10/first/</url></entry>',
    '  <entry><title>第二篇文章</title><url>/blog/2026/12/10/second/</url></entry>',
    `  <entry><title>第三篇文章</title><url>${THIRD_POST_URL}</url></entry>`,
    '</search>',
    '',
  ].join('\n'));

  for (const dir of ['archives', 'categories', 'tags']) {
    write(`public/${dir}/index.html`, page(''));
  }
  write(ABOUT_PAGE, page(ABOUT_BODY));
  write('public/404.html', page(''));
  write('public/categories/教程/index.html', page(''));
  write('public/css/main.css', '');
  write('public/img/default.png', '');
  write('public/index.html', page(HOME_BODY));
  write(FIRST_POST, page(POST_BODY));
  write(SECOND_POST, page(`<span id="${PAGE_PV_MARKER}"></span>`));
  write(THIRD_POST, page(POST_BODY));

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

test('正例：目录名为中文的文章能被正确识别，不算缺少文章页（V-06）', (t) => {
  const { siteDir } = createSite(t);
  const result = runChecks({ siteDir });
  assert.deepEqual(result.failures, []);
  // 该文章的评论与阅读数标记也被检查到了：去掉评论标记后应当报出这个中文路径
  const site = { siteDir, write: (rel, content) => writeFileSync(join(siteDir, rel), content) };
  site.write(THIRD_POST, page(`<span id="${PAGE_PV_MARKER}"></span>`));
  const broken = runChecks({ siteDir });
  assert.ok(broken.failures.some((failure) => failure.includes(THIRD_POST)), broken.failures.join('\n'));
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
    name: '搜索索引中的地址编码不合法',
    mutate: (site) => site.write(
      'public/local-search.xml',
      `<search><entry><title>第三篇文章</title><url>/blog/2026/12/10/100%/</url></entry></search>`,
    ),
    expect: '编码不合法',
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
    name: '关于页显示的不是站点作者（残留主题名称）',
    mutate: (site) => site.write(ABOUT_PAGE, page('<div class="about-name">Fluid</div>')),
    expect: ABOUT_PAGE,
  },
  {
    name: '关于页引用了不存在的图片',
    mutate: (site) => site.write(ABOUT_PAGE, page(`${ABOUT_BODY}<img src="/blog/img/favicon.png">`)),
    expect: '/blog/img/favicon.png',
  },
  {
    name: '归档页引用了不存在的样式文件',
    mutate: (site) => site.write('public/archives/index.html', page('', '<link href="/blog/css/missing.css">')),
    expect: '/blog/css/missing.css',
  },
  {
    name: '页面内联样式引用了不存在的横幅图',
    mutate: (site) => site.write(ABOUT_PAGE, page(`<div style="background: url('/blog/img/missing.png')"></div>${ABOUT_BODY}`)),
    expect: '/blog/img/missing.png',
  },
  {
    name: 'srcset 引用了不存在的图片',
    mutate: (site) => site.write(ABOUT_PAGE, page(`${ABOUT_BODY}<img src="/blog/img/default.png" srcset="/blog/img/missing.gif 1x">`)),
    expect: '/blog/img/missing.gif',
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
