// 生成导航栏的下拉菜单。
//
// Hexo 会把 scripts/ 目录下的文件当作插件加载。本文件在“生成站点之前”读取文章的年份、标签、分类，
// 把导航栏里对应的普通入口升级成带下拉的入口。条目随文章自动更新，不需要手工维护。
//
// 用到的两种菜单写法（见主题模板 includes/header/menu_item.pug）：
//   普通入口：  名称: '链接 || 图标'
//   下拉入口：  '名称 || 图标': { 子项名称: '链接 || 图标', ... }
//
// 另外导出三个函数供测试使用：
//   collectMenuData(hexo)             从站点数据中汇总年份、标签、分类
//   buildNavMenu(menu, data, root)    根据汇总结果生成新的导航配置
//   createMenuRebuilder()             返回一个可以反复调用、每次都重新计算的生成函数
'use strict';

// 三个可展开的入口：按目录名识别，决定子项的名称、图标与排序方式
const ENTRIES = [
  {
    section: 'archives',
    allLabel: '全部归档',
    itemIcon: 'fas fa-calendar',
    label: (item) => `${item.year} 年 · ${item.count} 篇`,
    sort: (items) => items.slice().sort((a, b) => String(b.year).localeCompare(String(a.year))),
  },
  {
    section: 'tags',
    allLabel: '全部标签',
    itemIcon: 'fas fa-tag',
    label: (item) => `${item.name} · ${item.count} 篇`,
    sort: (items) => items.slice().sort(compareByCountThenName),
  },
  {
    section: 'categories',
    allLabel: '全部分类',
    itemIcon: 'fas fa-folder',
    label: (item) => `${item.name} · ${item.count} 篇`,
    sort: (items) => items.slice().sort(compareByCountThenName),
  },
];

// 文章数多的在前，一样多时按名称排序
function compareByCountThenName(a, b) {
  return (b.count - a.count) || String(a.name).localeCompare(String(b.name), 'zh-Hans-CN');
}

// 解析普通入口的写法：“链接 || 图标”
function parseEntry(value) {
  const [link, icon] = String(value).split('||').map((part) => part.trim());
  return { link: link || '', icon: icon || '' };
}

// 把入口的链接归一化成目录名，用来判断它是哪一类入口：去掉站点根路径与首尾斜杠。
// 例如站点根路径为 /blog/ 时，/blog/archives/ 与 /archives/ 都得到 archives
function directoryOf(link, root) {
  let path = link.split(/[?#]/)[0].trim();
  if (root !== '/' && path.startsWith(root)) {
    path = path.slice(root.length);
  }
  return path.replace(/^\/+|\/+$/g, '');
}

// 把路径写成以单个斜杠开头的站内路径。
// 注意这里不加站点根路径：主题模板渲染菜单时会自己补上根路径（url_for），再加一次就会变成 /blog/blog/…
function sitePath(path) {
  return `/${String(path).replace(/^\/+/, '')}`;
}

// 子项的写法同样是“链接 || 图标”；没有图标时不拖多余的竖线
function childValue(path, icon) {
  return icon ? `${sitePath(path)} || ${icon}` : sitePath(path);
}

// 从条目的路径里取出上一级的名称，例如 categories/前端/教程/ 得到 前端
function parentName(path) {
  const segments = String(path).split('/').filter(Boolean);
  if (segments.length < 2) {
    return '';
  }
  try {
    return decodeURIComponent(segments[segments.length - 2]);
  } catch (error) {
    return segments[segments.length - 2];
  }
}

/**
 * 根据汇总结果生成新的导航配置。
 * Implements: AC-23
 * @param {Record<string, string|object>} menu 主题配置里的导航
 * @param {{archives: Array, tags: Array, categories: Array}} data 由 collectMenuData 汇总的数据
 * @param {string} root 站点根路径，例如 /blog/（只用来识别入口，不会加到链接上）
 * @param {{archiveDir?: string, tagDir?: string, categoryDir?: string}} [options] 三个页面的目录名
 * @returns {Record<string, string|object>} 新的导航配置；不修改传入的对象
 */
function buildNavMenu(menu, data, root, options = {}) {
  if (!menu || typeof menu !== 'object') {
    return menu;
  }
  const directories = {
    archives: options.archiveDir || 'archives',
    tags: options.tagDir || 'tags',
    categories: options.categoryDir || 'categories',
  };
  const result = {};
  for (const [key, value] of Object.entries(menu)) {
    // 已经是下拉的入口，以及无法识别的内容，原样保留
    if (typeof value !== 'string') {
      result[key] = value;
      continue;
    }
    const { link, icon } = parseEntry(value);
    const directory = directoryOf(link, root);
    const spec = ENTRIES.find((entry) => directories[entry.section] === directory);
    const items = spec && data[spec.section] ? data[spec.section] : [];
    // 这一类没有条目时保持普通链接，避免出现点不开的空下拉
    if (!spec || items.length === 0) {
      result[key] = value;
      continue;
    }
    const name = key.split('||')[0].trim();
    const children = {};
    // 第一项指向总览页面，因为升级成下拉后，入口本身不再是链接
    children[spec.allLabel] = childValue(`${directory}/`, icon);
    const usedLabels = new Set();
    for (const item of spec.sort(items)) {
      let label = spec.label(item);
      if (usedLabels.has(label)) {
        // 多级分类里会出现同名、文章数也相同的条目（例如“前端/教程”和“后端/教程”），用上一级的名称区分
        const parent = parentName(item.path);
        label = parent ? `${item.name}（${parent}） · ${item.count} 篇` : label;
        for (let n = 2; usedLabels.has(label); n += 1) {
          label = `${item.name}（${n}） · ${item.count} 篇`;
        }
      }
      usedLabels.add(label);
      children[label] = childValue(item.path, spec.itemIcon);
    }
    result[icon ? `${name}||${icon}` : name] = children;
  }
  return result;
}

/**
 * 返回一个可以反复调用的生成函数。
 * 生成的结果会写回主题配置，下次生成时传进来的就是上一次的结果，而不是原始菜单；
 * 所以第一次调用时把原始菜单留底，之后始终以留底的菜单为输入，保证每次都按最新数据重新计算。
 * 如果传进来的菜单既不是上次的结果（说明主题配置被重新加载过），就把它当作新的原始菜单。
 * Implements: AC-23
 */
function createMenuRebuilder() {
  let originalMenu;
  let lastResult;
  return (menu, data, root, options) => {
    if (originalMenu === undefined || menu !== lastResult) {
      originalMenu = menu;
    }
    lastResult = buildNavMenu(originalMenu, data, root, options);
    return lastResult;
  };
}

/**
 * 从站点数据中汇总年份、标签与分类。
 * @param {object} hexo Hexo 实例
 * @returns {{archives: Array, tags: Array, categories: Array}}
 */
function collectMenuData(hexo) {
  const config = (hexo && hexo.config) || {};
  const archiveDir = config.archive_dir || 'archives';
  const locals = hexo.locals.toObject();
  const toArray = (query) => (query && typeof query.toArray === 'function' ? query.toArray() : []);

  const yearCounts = new Map();
  for (const post of toArray(locals.posts)) {
    const raw = post.date;
    const year = raw && typeof raw.year === 'function' ? Number(raw.year()) : new Date(raw).getFullYear();
    // 日期缺失或无法解析的文章不参与统计，避免生成 archives/NaN/ 这样的坏链接
    if (raw === null || raw === undefined || !Number.isInteger(year) || year < 1 || year > 9999) {
      continue;
    }
    yearCounts.set(year, (yearCounts.get(year) || 0) + 1);
  }
  const named = (query) => toArray(query).map((item) => ({
    name: item.name,
    count: item.length,
    path: item.path,
  }));

  return {
    archives: [...yearCounts.entries()]
      .map(([year, count]) => ({ year: String(year), count, path: `${archiveDir}/${year}/` }))
      .sort((a, b) => b.year.localeCompare(a.year)),
    tags: named(locals.tags),
    categories: named(locals.categories),
  };
}

module.exports = { buildNavMenu, collectMenuData, createMenuRebuilder };

// 被 Hexo 作为插件加载时注册；被测试或其他代码引入时不会执行
if (typeof hexo !== 'undefined' && hexo && typeof hexo.on === 'function') {
  const rebuildMenu = createMenuRebuilder();
  hexo.on('generateBefore', () => {
    const themeConfig = hexo.theme && hexo.theme.config;
    if (!themeConfig || !themeConfig.menu) {
      return;
    }
    themeConfig.menu = rebuildMenu(themeConfig.menu, collectMenuData(hexo), hexo.config.root || '/', {
      archiveDir: hexo.config.archive_dir,
      tagDir: hexo.config.tag_dir,
      categoryDir: hexo.config.category_dir,
    });
  });
}
