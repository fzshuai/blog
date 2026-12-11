// 站点自检脚本。用法：node tools/check-site.mjs [站点目录]
//
// 在 `hexo generate` 之后运行，检查 public/ 下的生成结果是否完整、关键功能是否就位。
// 对应 plan.md 5.2 的自检用例 V-01～V-08。只使用 Node 内置模块。
//
// 注意：本文件不能放进 scripts/ 目录，Hexo 会把那个目录下的文件当作插件加载。
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REQUIRED_PAGES = [
  'index.html',
  'archives/index.html',
  'categories/index.html',
  'tags/index.html',
  'about/index.html',
  '404.html',
  'local-search.xml',
];

// 各功能在生成页面中留下的标记
const COMMENT_MARKER = 'https://utteranc.es/client.js';
const SITE_PV_MARKER = 'busuanzi_container_site_pv';
const PAGE_PV_MARKER = 'busuanzi_container_page_pv';
const SEARCH_MARKER = 'local-search-input';

// lockfile 中的包地址必须来自这个公共源
const PUBLIC_REGISTRY = 'https://registry.npmjs.org/';

// 关于页相对 public/ 的路径
const ABOUT_PAGE = 'about/index.html';

// 读取 _config.yml 中某个单行配置项的值（去掉行尾注释与两侧引号），例如 root、author
function readSetting(siteDir, key) {
  const config = readFileSync(join(siteDir, '_config.yml'), 'utf8');
  const match = config.match(new RegExp(`^${key}:[ \\t]*(.+)$`, 'm'));
  if (!match) {
    throw new Error(`无法从 _config.yml 读取 ${key} 配置`);
  }
  return match[1].trim().replace(/\s+#.*$/, '').replace(/^["']|["']$/g, '').trim();
}

// 解析 Markdown 文件头中的 title 与 comments
function parseFrontMatter(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const block = match ? match[1] : '';
  const pick = (key) => {
    const found = block.match(new RegExp(`^${key}:[ \\t]*(.*)$`, 'm'));
    return found ? found[1].trim().replace(/^["']|["']$/g, '') : '';
  };
  const title = pick('title');
  const comments = pick('comments').toLowerCase() !== 'false';
  return { title, comments };
}

// 列出 source/_posts 下的全部文章
function readPosts(siteDir) {
  const postsDir = join(siteDir, 'source', '_posts');
  if (!existsSync(postsDir)) {
    return [];
  }
  return readdirSync(postsDir)
    .filter((name) => name.endsWith('.md'))
    .sort()
    .map((name) => parseFrontMatter(readFileSync(join(postsDir, name), 'utf8')));
}

// 解析搜索索引，得到每篇文章的标题与地址
function readSearchEntries(xml) {
  const entries = [];
  const entryPattern = /<entry>([\s\S]*?)<\/entry>/g;
  let entry;
  while ((entry = entryPattern.exec(xml)) !== null) {
    const title = entry[1].match(/<title>([\s\S]*?)<\/title>/);
    const url = entry[1].match(/<url>([\s\S]*?)<\/url>/);
    if (title && url) {
      entries.push({
        title: title[1].trim()
          .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'),
        url: url[1].trim(),
      });
    }
  }
  return entries;
}

// 把页面里的站内地址换算成 public/ 下的相对路径：先还原百分号编码，再去掉站点根路径，目录地址补上 index.html。
// 中文地址在页面和搜索索引里是百分号编码的（如 %E6%95%99%E7%A8%8B 对应“教程”），而磁盘上的目录名是中文，所以必须先还原。
// 编码不合法（例如孤立的 %）时返回 null，由调用方记为失败项。
function toPublicPath(root, url) {
  let decoded;
  try {
    decoded = decodeURI(url);
  } catch (error) {
    // 只把编码错误转成失败项；其他异常照常抛出，不吞掉
    if (!(error instanceof URIError)) {
      throw error;
    }
    return null;
  }
  let rel = decoded.slice(root.length);
  if (rel === '' || rel.endsWith('/')) {
    rel += 'index.html';
  }
  return rel;
}

// 列出页面中引用的站内地址：href、src、srcset 属性，以及样式里的 url(...)，只要它以站点根路径开头
function listInternalUrls(html, root) {
  const rootPattern = root.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  const attributePattern = new RegExp(`(href|src|srcset)=["'](${rootPattern}[^"']+)["']`, 'g');
  const cssPattern = new RegExp(`url\\(["']?(${rootPattern}[^"')]+)["']?\\)`, 'g');
  const urls = [];
  for (const found of html.matchAll(attributePattern)) {
    if (found[1] === 'srcset') {
      // srcset 可以有多个候选，用逗号分隔，每个候选是“地址 描述”
      for (const candidate of found[2].split(',')) {
        urls.push(candidate.trim().split(/\s+/)[0]);
      }
    } else {
      urls.push(found[2].split(/[?#]/)[0]);
    }
  }
  for (const found of html.matchAll(cssPattern)) {
    urls.push(found[1].trim());
  }
  return urls;
}

// 判断一个站内地址在 public/ 下是否有对应的文件
function urlExists(publicDir, root, url) {
  const rel = toPublicPath(root, url);
  if (rel === null) {
    return false;
  }
  const file = join(publicDir, rel);
  if (!existsSync(file)) {
    return false;
  }
  return statSync(file).isFile() || existsSync(join(file, 'index.html'));
}

/**
 * 对站点目录执行自检。
 * Implements: AC-10、AC-11、AC-17；并为 AC-04、AC-06、AC-08 提供部分证据（这些条目的其余部分由人工验证）
 * @param {{ siteDir: string }} options 站点目录，需包含 _config.yml、source/、public/、package-lock.json
 * @returns {{ passed: number, failures: string[] }} 通过的检查项数量与全部失败说明
 */
export function runChecks({ siteDir }) {
  const root = readSetting(siteDir, 'root');
  const author = readSetting(siteDir, 'author');
  let passed = 0;
  const failures = [];
  const check = (ok, message) => {
    if (ok) {
      passed += 1;
    } else {
      failures.push(message);
    }
  };
  const publicDir = join(siteDir, 'public');
  const publicFile = (rel) => join(publicDir, rel);
  const doubledRoot = root + root.slice(1);

  // V-08：依赖地址全部来自公共源（允许清单，脚本本身不记录任何内网地址）
  const lockFile = join(siteDir, 'package-lock.json');
  if (!existsSync(lockFile)) {
    failures.push('缺少文件: package-lock.json');
  } else {
    const lock = JSON.parse(readFileSync(lockFile, 'utf8'));
    for (const [name, info] of Object.entries(lock.packages || {})) {
      const resolved = info && info.resolved;
      if (typeof resolved === 'string' && !resolved.startsWith(PUBLIC_REGISTRY)) {
        failures.push(`package-lock.json 中 ${name} 的包地址不是公共源: ${resolved}`);
      }
    }
  }

  // V-01：必需的页面都存在
  for (const rel of REQUIRED_PAGES) {
    check(existsSync(publicFile(rel)), `缺少文件: public/${rel}`);
  }

  // V-06：每篇文章都能在搜索索引中找到，并且有对应的文章页
  const searchIndex = publicFile('local-search.xml');
  const entries = existsSync(searchIndex)
    ? readSearchEntries(readFileSync(searchIndex, 'utf8'))
    : [];
  const postPages = [];
  for (const post of readPosts(siteDir)) {
    const entry = entries.find((item) => item.title === post.title);
    if (!entry) {
      failures.push(`搜索索引 public/local-search.xml 中缺少文章: ${post.title}`);
      continue;
    }
    if (!entry.url.startsWith(root)) {
      failures.push(`搜索索引中的地址缺少根路径 ${root}: ${post.title}（${entry.url}）`);
      continue;
    }
    const rel = toPublicPath(root, entry.url);
    if (rel === null) {
      failures.push(`搜索索引中的地址编码不合法: ${post.title}（${entry.url}）`);
      continue;
    }
    if (!existsSync(publicFile(rel))) {
      failures.push(`缺少文章页: public/${rel}`);
      continue;
    }
    postPages.push({ post, rel });
  }

  // V-02：首页有搜索入口与站点访问量标记，且没有重复的根路径
  const home = 'index.html';
  if (existsSync(publicFile(home))) {
    const html = readFileSync(publicFile(home), 'utf8');
    check(html.includes(SEARCH_MARKER), `首页 public/${home} 缺少搜索入口标记 ${SEARCH_MARKER}`);
    check(html.includes(SITE_PV_MARKER), `首页 public/${home} 缺少站点访问量标记 ${SITE_PV_MARKER}`);
    check(!html.includes(doubledRoot), `首页 public/${home} 出现重复的根路径 ${doubledRoot}`);
  }

  // 关于页显示的名称应是站点作者，而不是主题自带的名称
  if (existsSync(publicFile(ABOUT_PAGE))) {
    const html = readFileSync(publicFile(ABOUT_PAGE), 'utf8');
    const name = html.match(/<div class="about-name">([^<]*)<\/div>/);
    check(name !== null && name[1].trim() === author, `关于页 public/${ABOUT_PAGE} 显示的名称不是站点作者「${author}」`);
  }

  // V-03：全部必需页面与各文章页引用的站内地址都有对应的文件
  const pages = [...REQUIRED_PAGES, ...postPages.map((item) => item.rel)]
    .filter((rel) => existsSync(publicFile(rel)));
  for (const rel of pages) {
    const html = readFileSync(publicFile(rel), 'utf8');
    for (const url of listInternalUrls(html, root)) {
      check(urlExists(publicDir, root, url), `站内地址不存在: ${url}（引用于 public/${rel}）`);
    }
  }

  // V-04、V-05、V-07：文章页的评论标记与文件头的设置一致，并且有阅读数标记
  for (const { post, rel } of postPages) {
    const html = readFileSync(publicFile(rel), 'utf8');
    const hasComments = html.includes(COMMENT_MARKER);
    if (post.comments) {
      check(hasComments, `文章页 public/${rel} 缺少评论标记 ${COMMENT_MARKER}`);
    } else {
      check(!hasComments, `文章页 public/${rel} 已关闭评论，却仍有评论标记 ${COMMENT_MARKER}`);
    }
    check(html.includes(PAGE_PV_MARKER), `文章页 public/${rel} 缺少阅读数标记 ${PAGE_PV_MARKER}`);
  }

  return { passed, failures };
}

// 命令行入口：只在文件被直接执行时运行，被 import 时不运行
function main() {
  const siteDir = resolve(process.argv[2] || '.');
  let result;
  try {
    result = runChecks({ siteDir });
  } catch (error) {
    console.error(`自检无法进行: ${error.message}`);
    process.exitCode = 1;
    return;
  }
  if (result.failures.length === 0) {
    console.log(`自检通过: ${result.passed} 项检查全部通过`);
    return;
  }
  console.error(`自检失败: ${result.failures.length} 项未通过（另有 ${result.passed} 项通过）`);
  for (const failure of result.failures) {
    console.error(`  - ${failure}`);
  }
  process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
