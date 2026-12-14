// 自检脚本的测试。运行方式：node --test tools/check-site.test.mjs
//
// 对应 plan.md 5.2 的自检用例：V-01～V-15。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runChecks } from './check-site.mjs';

// 以下标记与 Butterfly 主题生成结果中的写法一致
const COMMENT_MARKER = 'https://utteranc.es/client.js';
const SITE_PV_MARKER = 'busuanzi_value_site_pv';
const PAGE_PV_MARKER = 'busuanzi_value_page_pv';
const SEARCH_MARKER = 'search-button';
// 访问统计脚本由站点自己提供：页面标签里不引用任何外部脚本
// （评论脚本和打字机脚本由主题的脚本在运行时加载，不在页面标签里）
const COUNTER_SCRIPT = '/blog/js/visitor-stats.js';

const FIRST_POST = 'public/2026/12/10/first/index.html';
const SECOND_POST = 'public/2026/12/10/second/index.html';
// 第三篇文章的目录名是中文，而搜索索引里它的地址是百分号编码的
const THIRD_POST = 'public/2026/12/10/第三篇/index.html';
const THIRD_POST_URL = '/blog/2026/12/10/%E7%AC%AC%E4%B8%89%E7%AF%87/';

// 生成一个最简页面：头部引用真实存在的站内样式与脚本，正文由调用方给出
function page(body, head = '<link href="/blog/css/main.css"><script src="/blog/js/main.js"></script>') {
  return `<html><head>${head}</head><body>${body}</body></html>`;
}

// 首页正文的第一段是第一篇文章的摘要
const FIRST_POST_DESCRIPTION = '这是第一篇文章的摘要。';

// 首页文章卡片的封面（写法与 Butterfly 主题的生成结果一致；封面的链接同时指向对应的文章）
const COVER_FIRST = '<div class="post_cover left"><a href="/blog/2026/12/10/first/"><img class="post-bg" src="/blog/images/covers/first.svg" alt="第一篇文章"></a></div>';
const COVER_SECOND = '<div class="post_cover right"><a href="/blog/2026/12/10/second/"><img class="post-bg" src="/blog/images/covers/second.svg" alt="第二篇文章"></a></div>';
const THIRD_COVER = `<div class="post_cover right"><a href="${THIRD_POST_URL}"><img class="post-bg" src="/blog/images/covers/third.svg" alt="第三篇文章"></a></div>`;
const COVERS = COVER_FIRST + COVER_SECOND + THIRD_COVER;

// 首页的文章列表区域（Butterfly 的生成结果里，文章卡片都在 id 为 recent-posts 的元素内；摘要在卡片里面）
const LIST = `<div id="recent-posts"><div class="wrapper">${COVERS}`
  + `<div class="recent-post-info"><p>${FIRST_POST_DESCRIPTION}</p></div></div></div>`;

// 侧栏的“最新文章”卡片：里面也有指向文章的链接，但它不是文章列表
const WIDGET = `<div class="card-widget"><a href="/blog/2026/12/10/first/">第一篇文章</a>`
  + `<a href="/blog/2026/12/10/second/">第二篇文章</a><a href="${THIRD_POST_URL}">第三篇文章</a></div>`;

// 侧栏头像（写法与 Butterfly 主题的生成结果一致）
const AVATAR_BLOCK = '<div class="avatar-img"><img src="/blog/images/avatar.png" alt="avatar"/></div>';

// 首页正文：文章列表（封面与摘要）、头像、侧栏“最新文章”、访问量标记、搜索入口，
// 以及一个中文分类的链接（地址是百分号编码的，对应磁盘上的中文目录）
function homeBody({ pv = true, search = true } = {}) {
  return `${LIST}${AVATAR_BLOCK}${WIDGET}`
    + (pv ? `<span id="${SITE_PV_MARKER}"></span>` : '')
    + (search ? `<a id="${SEARCH_MARKER}">搜索</a>` : '')
    + `<a href="/blog/about/">关于</a>`
    + `<a href="/blog/categories/%E6%95%99%E7%A8%8B/">教程</a>`;
}
const HOME_BODY = homeBody();
const POST_BODY = `${COMMENT_MARKER}<span id="${PAGE_PV_MARKER}"></span>`;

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

  write('_config.yml', 'title: 测试站点\nroot: /blog/\n');
  write('source/_posts/first.md', `---\ntitle: 第一篇文章\ndate: 2026-12-10 09:00:00\ndescription: ${FIRST_POST_DESCRIPTION}\n---\n正文\n`);
  write('source/_posts/second.md', '---\ntitle: 第二篇文章\ndate: 2026-12-10 10:00:00\ncomments: false\n---\n正文\n');
  write('source/_posts/third.md', '---\ntitle: 第三篇文章\ndate: 2026-12-10 11:00:00\n---\n正文\n');

  write('package-lock.json', JSON.stringify({
    packages: { 'node_modules/a': { resolved: 'https://registry.npmjs.org/a/-/a-1.0.0.tgz' } },
  }));

  write('public/search.xml', [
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
  write('public/about/index.html', page('这里是关于页'));
  write('public/404.html', page('页面不存在'));
  write('public/categories/教程/index.html', page(''));
  write('public/css/main.css', '');
  write('public/js/main.js', '');
  write('public/js/visitor-stats.js', '');
  write('public/img/default.png', '');
  write('public/images/avatar.png', '');
  for (const name of ['first', 'second', 'third']) {
    write(`public/images/covers/${name}.svg`, '');
  }
  write('public/index.html', page(HOME_BODY, `<script src="${COUNTER_SCRIPT}"></script>`));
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
  writeFileSync(join(siteDir, THIRD_POST), page(`<span id="${PAGE_PV_MARKER}"></span>`));
  const broken = runChecks({ siteDir });
  assert.ok(broken.failures.some((failure) => failure.includes(THIRD_POST)), broken.failures.join('\n'));
});

test('正例：首页引用站内的访问统计脚本不算外部依赖（V-12）', (t) => {
  const { siteDir } = createSite(t);
  const result = runChecks({ siteDir });
  assert.deepEqual(result.failures, []);
});

test('反例：列表区域是空的时，即使侧栏有文章链接也算没有列出文章（R-W1）', (t) => {
  // 真实页面的侧栏里也有指向各篇文章的链接，不能因为它们存在就认为文章出现在了列表里
  const { siteDir } = createSite(t);
  writeFileSync(join(siteDir, 'public/index.html'), page(homeBody().replace(LIST, `<div id="recent-posts"></div>`)));
  const result = runChecks({ siteDir });
  assert.ok(result.failures.some((failure) => failure.includes('没有列出任何文章')), result.failures.join('\n'));
});

test('正例：首页只列出部分文章时，不对未列出的文章判断摘要与封面（R-W1）', (t) => {
  // 首页每页只列 10 篇：第二篇没有出现在首页上，即使它写了摘要，也不该被当成“首页没显示”
  const { siteDir } = createSite(t);
  writeFileSync(join(siteDir, 'source/_posts/second.md'), '---\ntitle: 第二篇文章\ndate: 2026-12-10 10:00:00\ncomments: false\ndescription: 这是第二篇文章的摘要。\n---\n正文\n');
  writeFileSync(join(siteDir, 'public/index.html'), page(homeBody().replace(COVER_SECOND, '')));
  const result = runChecks({ siteDir });
  assert.deepEqual(result.failures, []);
});

// 正文容器的写法与 Butterfly 主题的生成结果一致：class 写在 id 前面，正文在文章页的最外层
function article(body) {
  return `<div class="post-content" id="article-container">${body}</div>`;
}

test('正例：文章正文里出现主题的示例文案，不算残留（R-S4）', (t) => {
  // 博主写一篇介绍 Butterfly 配置的文章时，正文里完全可能出现这些字符串
  const { siteDir } = createSite(t);
  writeFileSync(join(siteDir, FIRST_POST), page(`${article('<p>This is my Blog, Follow Me</p><a href="https://github.com/xxxxxx">x</a>')}${POST_BODY}`));
  const result = runChecks({ siteDir });
  assert.deepEqual(result.failures.filter((failure) => failure.includes('残留')), []);
});

test('正例：文章正文里嵌入外部脚本，不算页面的外部依赖（R-S4）', (t) => {
  const { siteDir } = createSite(t);
  writeFileSync(join(siteDir, FIRST_POST), page(`${article('<script src="https://example.com/embed.js"></script>')}${POST_BODY}`));
  const result = runChecks({ siteDir });
  assert.deepEqual(result.failures.filter((failure) => failure.includes('外部资源')), []);
});

test('正例：头像使用网络地址时不算失败（R-S5）', (t) => {
  const { siteDir } = createSite(t);
  writeFileSync(join(siteDir, 'public/index.html'), page(HOME_BODY.replace('/blog/images/avatar.png', 'https://example.com/avatar.png')));
  const result = runChecks({ siteDir });
  assert.deepEqual(result.failures.filter((failure) => failure.includes('头像')), []);
});

// 反例：每个用例改动一处，预期自检指出对应的问题
const negativeCases = [
  {
    name: '缺少必需文件 about/index.html（V-09）',
    mutate: (site) => site.remove('public/about/index.html'),
    expect: 'public/about/index.html',
  },
  {
    name: '缺少必需文件 404.html',
    mutate: (site) => site.remove('public/404.html'),
    expect: 'public/404.html',
  },
  {
    name: '首页缺少统计标记',
    mutate: (site) => site.write('public/index.html', page(homeBody({ pv: false }))),
    expect: 'public/index.html',
  },
  {
    name: '首页有一张文章卡片没有封面（V-14）',
    mutate: (site) => site.write('public/index.html', page(HOME_BODY.replace(THIRD_COVER, `<a href="${THIRD_POST_URL}">第三篇文章</a>`))),
    expect: '文章卡片缺少封面',
  },
  {
    name: '首页没有列出任何文章（R-W1）',
    mutate: (site) => site.write('public/index.html', page(homeBody().replace(LIST, ''))),
    expect: '没有列出任何文章',
  },
  {
    name: '首页没有头像（V-15）',
    mutate: (site) => site.write('public/index.html', page(HOME_BODY.replace(AVATAR_BLOCK, ''))),
    expect: '头像图片不存在',
  },
  {
    name: '头像地址不是图片文件（V-15）',
    mutate: (site) => site.write('public/index.html', page(HOME_BODY.replace('/blog/images/avatar.png', '/blog/'))),
    expect: '头像图片不存在',
  },
  {
    name: '头像图片不存在（V-15）',
    mutate: (site) => site.write('public/index.html', page(HOME_BODY.replace('/blog/images/avatar.png', '/blog/images/missing.png'))),
    expect: '头像图片不存在',
  },
  {
    name: '正文之外的示例文案仍会被发现（R-S4）',
    mutate: (site) => site.write(FIRST_POST, page(`${article('<p>正文</p>')}<div class="card-widget">This is my Blog</div>${POST_BODY}`)),
    expect: '残留',
  },
  {
    name: '标签详情页里的坏链接能被发现（R-S7）',
    mutate: (site) => site.write('public/tags/Hexo/index.html', page('', '<link href="/blog/css/missing.css">')),
    expect: '/blog/css/missing.css',
  },
  {
    name: '归档月份页里的坏链接能被发现（R-S7）',
    mutate: (site) => site.write('public/archives/2026/12/index.html', page('<a href="/blog/js/missing.js">x</a>')),
    expect: '/blog/js/missing.js',
  },
  {
    name: '图片地址不是图片文件（R-S5）',
    mutate: (site) => site.write(FIRST_POST, page(`${POST_BODY}<img src="/blog/">`)),
    expect: '图片地址不是图片文件',
  },
  {
    name: '首页没有显示文章的摘要（V-13）',
    mutate: (site) => site.write('public/index.html', page(HOME_BODY.replace(`<p>${FIRST_POST_DESCRIPTION}</p>`, '<p>自动截取的正文</p>'))),
    expect: FIRST_POST_DESCRIPTION,
  },
  {
    name: '首页缺少搜索标记',
    mutate: (site) => site.write('public/index.html', page(homeBody({ search: false }))),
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
    mutate: (site) => site.write('public/search.xml', '<search></search>'),
    expect: '第一篇文章',
  },
  {
    name: '搜索索引中的地址编码不合法',
    mutate: (site) => site.write(
      'public/search.xml',
      '<search><entry><title>第三篇文章</title><url>/blog/2026/12/10/100%/</url></entry></search>',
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
    name: '归档页引用了不存在的样式文件',
    mutate: (site) => site.write('public/archives/index.html', page('', '<link href="/blog/css/missing.css">')),
    expect: '/blog/css/missing.css',
  },
  {
    name: '页面内联样式引用了不存在的横幅图',
    mutate: (site) => site.write('public/about/index.html', page('<div style="background: url(\'/blog/img/missing.png\')"></div>')),
    expect: '/blog/img/missing.png',
  },
  {
    name: 'srcset 引用了不存在的图片',
    mutate: (site) => site.write('public/about/index.html', page('<img src="/blog/img/default.png" srcset="/blog/img/missing.gif 1x">')),
    expect: '/blog/img/missing.gif',
  },
  {
    name: '页面残留主题的示例公告文案（V-11）',
    mutate: (site) => site.write('public/about/index.html', page('<div class="announcement_content">This is my Blog</div>')),
    expect: 'This is my Blog',
  },
  {
    name: '页面残留指向示例地址的链接（V-11）',
    mutate: (site) => site.write('public/index.html', page(`${HOME_BODY}<a href="https://github.com/xxxxxx">x</a>`)),
    expect: 'github.com/xxxxxx',
  },
  {
    name: '首页引用了外部统计脚本（V-12）',
    mutate: (site) => site.write('public/index.html', page(HOME_BODY, '<script src="https://cn.vercount.one/js"></script>')),
    expect: 'https://cn.vercount.one/js',
  },
  {
    name: '首页引用了允许清单之外的外部脚本（V-12）',
    mutate: (site) => site.write('public/index.html', page(HOME_BODY, `<script src="https://cdn.example.com/lib.js"></script>`)),
    expect: 'https://cdn.example.com/lib.js',
  },
  {
    name: '首页引用了允许清单之外的外部样式（V-12）',
    mutate: (site) => site.write('public/index.html', page(HOME_BODY, '<link rel="stylesheet" href="https://cdn.example.com/lib.css">')),
    expect: 'https://cdn.example.com/lib.css',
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
