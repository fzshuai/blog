// 导航下拉生成脚本的测试。运行方式：node --test tools/build_nav_menu.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import navMenuModule, { buildNavMenu, collectMenuData, createMenuRebuilder } from '../scripts/build_nav_menu.js';

// 与 _config.butterfly.yml 里的写法一致：普通入口的图标写在链接后面，链接不带站点根路径（主题会自动补上）
const MENU = Object.freeze({
  首页: '/ || fas fa-home',
  归档: '/archives/ || fas fa-archive',
  标签: '/tags/ || fas fa-tags',
  分类: '/categories/ || fas fa-th',
  关于: '/about/ || fas fa-user',
});
const DATA = Object.freeze({
  archives: [
    { year: '2026', count: 2, path: 'archives/2026/' },
    { year: '2025', count: 1, path: 'archives/2025/' },
  ],
  tags: [
    { name: 'Markdown', count: 2, path: 'tags/Markdown/' },
    { name: '随笔', count: 1, path: 'tags/%E9%9A%8F%E7%AC%94/' },
    { name: 'Hexo', count: 2, path: 'tags/Hexo/' },
  ],
  categories: [
    { name: '教程', count: 2, path: 'categories/%E6%95%99%E7%A8%8B/' },
  ],
});

test('被 Hexo 以外的环境加载时不报错，并导出三个函数', () => {
  assert.equal(typeof navMenuModule.buildNavMenu, 'function');
  assert.equal(typeof navMenuModule.collectMenuData, 'function');
  assert.equal(typeof navMenuModule.createMenuRebuilder, 'function');
});

test('连续生成两次：第二次数据变化时，下拉反映新的数据（R-W2）', () => {
  // 生成的结果会写回主题配置，下次生成时传进来的就是上一次的结果
  const rebuild = createMenuRebuilder();
  const first = rebuild(MENU, DATA, '/blog/');
  assert.deepEqual(Object.keys(first['归档||fas fa-archive']), ['全部归档', '2026 年 · 2 篇', '2025 年 · 1 篇']);

  // 新增了一个标签、归档被清空
  const hexo = DATA.tags.find((tag) => tag.name === 'Hexo');
  const next = { archives: [], tags: [hexo, { name: '随笔', count: 3, path: 'tags/%E9%9A%8F%E7%AC%94/' }], categories: DATA.categories };
  const second = rebuild(first, next, '/blog/');
  assert.deepEqual(Object.keys(second['标签||fas fa-tags']), ['全部标签', '随笔 · 3 篇', 'Hexo · 2 篇']);
  // 归档已经没有条目，应回到普通链接，而不是停留在上一次的下拉
  assert.equal(second.归档, MENU.归档);
  // 菜单顺序不变
  assert.deepEqual(Object.keys(second), ['首页', '归档', '标签||fas fa-tags', '分类||fas fa-th', '关于']);

  const third = rebuild(second, DATA, '/blog/');
  assert.deepEqual(Object.keys(third['归档||fas fa-archive']), ['全部归档', '2026 年 · 2 篇', '2025 年 · 1 篇']);
});

test('主题配置被重新加载（菜单换成了新的对象）时，以新的菜单为准（R-W2）', () => {
  const rebuild = createMenuRebuilder();
  rebuild(MENU, DATA, '/blog/');
  const reloaded = { 首页: '/ || fas fa-home', 归档: '/archives/ || fas fa-archive', 关于: '/about/ || fas fa-user' };
  const result = rebuild(reloaded, DATA, '/blog/');
  assert.deepEqual(Object.keys(result), ['首页', '归档||fas fa-archive', '关于']);
  assert.equal(result.首页, reloaded.首页);
});

test('入口没有图标时也能升级为下拉，子项链接后面不拖多余的竖线', () => {
  const menu = buildNavMenu({ 首页: '/', 归档: '/archives/' }, DATA, '/blog/');
  assert.deepEqual(Object.keys(menu['归档']), ['全部归档', '2026 年 · 2 篇', '2025 年 · 1 篇']);
  assert.equal(menu['归档']['全部归档'], '/archives/');
  assert.equal(menu['归档']['2026 年 · 2 篇'], '/archives/2026/ || fas fa-calendar');
});

test('菜单为空或不是对象时原样返回', () => {
  assert.deepEqual(buildNavMenu({}, DATA, '/blog/'), {});
  assert.equal(buildNavMenu(undefined, DATA, '/blog/'), undefined);
  assert.equal(buildNavMenu(null, DATA, '/blog/'), null);
});

test('多级分类里同名且文章数相同的条目不会互相覆盖（R-S6）', () => {
  const categories = [
    { name: '教程', count: 1, path: 'categories/frontend/%E6%95%99%E7%A8%8B/' },
    { name: '教程', count: 1, path: 'categories/backend/%E6%95%99%E7%A8%8B/' },
  ];
  const menu = buildNavMenu(MENU, { archives: [], tags: [], categories }, '/blog/');
  assert.deepEqual(Object.keys(menu['分类||fas fa-th']), ['全部分类', '教程 · 1 篇', '教程（backend） · 1 篇']);
  assert.equal(menu['分类||fas fa-th']['教程（backend） · 1 篇'], '/categories/backend/%E6%95%99%E7%A8%8B/ || fas fa-folder');
});

test('归档升级为下拉：首项是“全部归档”，其后按年份倒序并带文章数', () => {
  const menu = buildNavMenu(MENU, DATA, '/blog/');
  assert.deepEqual(Object.keys(menu['归档||fas fa-archive']), ['全部归档', '2026 年 · 2 篇', '2025 年 · 1 篇']);
  assert.equal(menu['归档||fas fa-archive']['全部归档'], '/archives/ || fas fa-archive');
  assert.equal(menu['归档||fas fa-archive']['2026 年 · 2 篇'], '/archives/2026/ || fas fa-calendar');
});

test('标签与分类升级为下拉：按文章数倒序、同数按名称排序，首项是“全部…”', () => {
  const menu = buildNavMenu(MENU, DATA, '/blog/');
  assert.deepEqual(Object.keys(menu['标签||fas fa-tags']), ['全部标签', 'Hexo · 2 篇', 'Markdown · 2 篇', '随笔 · 1 篇']);
  assert.deepEqual(Object.keys(menu['分类||fas fa-th']), ['全部分类', '教程 · 2 篇']);
  assert.equal(menu['标签||fas fa-tags']['Hexo · 2 篇'], '/tags/Hexo/ || fas fa-tag');
  assert.equal(menu['分类||fas fa-th']['教程 · 2 篇'], '/categories/%E6%95%99%E7%A8%8B/ || fas fa-folder');
});

test('菜单顺序不变，首页与关于保持普通链接', () => {
  const menu = buildNavMenu(MENU, DATA, '/blog/');
  assert.deepEqual(Object.keys(menu), ['首页', '归档||fas fa-archive', '标签||fas fa-tags', '分类||fas fa-th', '关于']);
  assert.equal(menu.首页, MENU.首页);
  assert.equal(menu.关于, MENU.关于);
});

test('没有条目的一级入口保持普通链接，不被改造成下拉', () => {
  const menu = buildNavMenu(MENU, { archives: [], tags: [], categories: DATA.categories }, '/blog/');
  assert.equal(menu.归档, MENU.归档);
  assert.equal(menu.标签, MENU.标签);
  assert.ok(typeof menu['分类||fas fa-th'] === 'object');
});

test('数据全部为空时，菜单与原来完全相同', () => {
  const menu = buildNavMenu(MENU, { archives: [], tags: [], categories: [] }, '/blog/');
  assert.deepEqual(menu, MENU);
});

test('链接不带站点根路径：主题会自动补上根路径，脚本再加一次就会变成 /blog/blog/', () => {
  const menu = buildNavMenu(MENU, DATA, '/blog/');
  const links = [
    ...Object.values(menu['归档||fas fa-archive']),
    ...Object.values(menu['标签||fas fa-tags']),
    ...Object.values(menu['分类||fas fa-th']),
  ];
  for (const link of links) {
    assert.ok(!link.includes('/blog/'), `链接不应带站点根路径: ${link}`);
  }
  assert.equal(menu['标签||fas fa-tags']['全部标签'], '/tags/ || fas fa-tags');
});

test('入口的链接里即使写了站点根路径，也能正确识别并生成不带根路径的子项', () => {
  const menu = buildNavMenu(
    { 首页: '/ || fas fa-home', 归档: '/blog/archives/ || fas fa-archive', 关于: '/about/ || fas fa-user' },
    DATA,
    '/blog/',
  );
  assert.deepEqual(Object.keys(menu['归档||fas fa-archive']), ['全部归档', '2026 年 · 2 篇', '2025 年 · 1 篇']);
  assert.equal(menu['归档||fas fa-archive']['全部归档'], '/archives/ || fas fa-archive');
});

test('名称里已经编码过的路径原样使用，不做二次编码', () => {
  const menu = buildNavMenu(MENU, DATA, '/blog/');
  assert.equal(menu['标签||fas fa-tags']['随笔 · 1 篇'], '/tags/%E9%9A%8F%E7%AC%94/ || fas fa-tag');
});

test('条目的路径带前导斜杠时不会出现重复斜杠', () => {
  const menu = buildNavMenu(MENU, { archives: [{ year: '2026', count: 1, path: '/archives/2026/' }], tags: [], categories: [] }, '/blog/');
  assert.equal(menu['归档||fas fa-archive']['2026 年 · 1 篇'], '/archives/2026/ || fas fa-calendar');
});

test('已经是下拉的入口原样保留', () => {
  const existing = { 首页: '/ || fas fa-home', 文档: { 入门: '/docs/start/' }, 关于: '/about/ || fas fa-user' };
  const menu = buildNavMenu(existing, DATA, '/blog/');
  assert.deepEqual(menu.文档, { 入门: '/docs/start/' });
  assert.deepEqual(Object.keys(menu), ['首页', '文档', '关于']);
});

test('不修改传入的菜单与数据', () => {
  const before = JSON.stringify(MENU);
  buildNavMenu(MENU, DATA, '/blog/');
  assert.equal(JSON.stringify(MENU), before);
});

test('collectMenuData 跳过日期无法解析的文章（R-S6）', () => {
  const fakeHexo = {
    config: { root: '/blog/', archive_dir: 'archives' },
    locals: {
      toObject: () => ({
        posts: { toArray: () => [{ date: new Date('not a date') }, { date: null }, { date: undefined }, { date: { year: () => 2026 } }] },
        tags: { toArray: () => [] },
        categories: { toArray: () => [] },
      }),
    },
  };
  assert.deepEqual(collectMenuData(fakeHexo), {
    archives: [{ year: '2026', count: 1, path: 'archives/2026/' }],
    tags: [],
    categories: [],
  });
});

test('collectMenuData 从站点数据中汇总年份、标签与分类', () => {
  const fakeHexo = {
    config: { root: '/blog/', archive_dir: 'archives' },
    locals: {
      toObject: () => ({
        posts: {
          toArray: () => [
            { date: { year: () => 2026 } },
            { date: { year: () => 2026 } },
            { date: { year: () => 2025 } },
          ],
        },
        tags: { toArray: () => [{ name: 'Hexo', path: 'tags/Hexo/', length: 2 }] },
        categories: { toArray: () => [{ name: '教程', path: 'categories/%E6%95%99%E7%A8%8B/', length: 2 }] },
      }),
    },
  };
  assert.deepEqual(collectMenuData(fakeHexo), {
    archives: [
      { year: '2026', count: 2, path: 'archives/2026/' },
      { year: '2025', count: 1, path: 'archives/2025/' },
    ],
    tags: [{ name: 'Hexo', count: 2, path: 'tags/Hexo/' }],
    categories: [{ name: '教程', count: 2, path: 'categories/%E6%95%99%E7%A8%8B/' }],
  });
});
