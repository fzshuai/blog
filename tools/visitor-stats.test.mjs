// 访问统计脚本的测试。运行方式：node --test tools/visitor-stats.test.mjs
//
// 脚本运行在浏览器里，这里用最小的假环境驱动它：文档、地址、网络请求、计时器都可以按用例替换。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const API = 'https://events.vercount.one/api/v2/log';
const KEYS = ['site_pv', 'site_uv', 'page_pv'];
const SITE = 'https://fzshuai.github.io/blog/';

const scriptSource = readFileSync(new URL('../source/js/visitor-stats.js', import.meta.url), 'utf8');

// 等待脚本里的异步流程走完（接口回调需要几轮微任务）
const settle = () => new Promise((resolve) => setImmediate(resolve));

function createElement() {
  return { textContent: '', title: '' };
}

// 搭建假浏览器并执行脚本。返回页面元素、发出的请求、登记的计时器
function run(options = {}) {
  const href = options.href || SITE;
  const elements = Object.fromEntries(KEYS.map((key) => [`busuanzi_value_${key}`, createElement()]));
  const requests = [];
  const timers = [];
  const listeners = {};
  const document = {
    readyState: options.readyState || 'complete',
    cookie: options.cookie || '',
    getElementById: (id) => elements[id] || null,
    addEventListener: (type, handler) => {
      listeners[type] = handler;
    },
  };
  const location = { href, host: new URL(href).host };
  const record = (url, init) => {
    requests.push({ url, init, body: JSON.parse(init.body) });
  };
  const fetchImpl = options.fetch
    ? (url, init) => {
      record(url, init);
      return options.fetch(url, init);
    }
    : (url, init) => {
      record(url, init);
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ status: 'success', data: { site_pv: 5, site_uv: 2, page_pv: 1 } }) });
    };

  vm.runInNewContext(scriptSource, {
    document,
    location,
    fetch: fetchImpl,
    AbortController,
    setTimeout: (fn, ms) => {
      timers.push({ fn, ms });
      return timers.length;
    },
    clearTimeout: () => {},
    console: { warn() {}, error() {} },
  });

  return {
    elements,
    requests,
    timers,
    document,
    texts: () => KEYS.map((key) => elements[`busuanzi_value_${key}`].textContent),
    finishLoading: () => listeners.DOMContentLoaded && listeners.DOMContentLoaded(),
  };
}

test('接口成功时，把站点浏览量、访客数、文章阅读量填入对应的元素', async () => {
  const page = run();
  await settle();
  assert.deepEqual(page.texts(), ['5', '2', '1']);
  assert.equal(page.elements.busuanzi_value_site_pv.title, '');
});

test('只向 VerCount 的数据接口发送一次请求，内容是当前页面地址', async () => {
  const page = run();
  await settle();
  assert.equal(page.requests.length, 1);
  assert.equal(page.requests[0].url, API);
  assert.equal(page.requests[0].init.method, 'POST');
  assert.equal(page.requests[0].body.url, SITE);
});

test('首次访问会留下本地标记并按新访客上报；再次访问不再算新访客', async () => {
  const first = run();
  await settle();
  assert.equal(first.requests[0].body.isNewUv, true);
  // 标记名里把域名中的点号等字符换成下划线（Cookie 名不适合带点号），一年有效
  const marker = first.document.cookie;
  assert.match(marker, /^visitor_seen_fzshuai_github_io=1; path=\/; max-age=31536000; samesite=lax$/);

  const second = run({ cookie: 'other=1; visitor_seen_fzshuai_github_io=1' });
  await settle();
  assert.equal(second.requests[0].body.isNewUv, false);
  assert.equal(second.document.cookie, 'other=1; visitor_seen_fzshuai_github_io=1');
});

test('接口返回错误状态时，三个位置都填入横线', async () => {
  const page = run({ fetch: () => Promise.resolve({ ok: false, status: 502 }) });
  await settle();
  assert.deepEqual(page.texts(), ['—', '—', '—']);
  assert.equal(page.elements.busuanzi_value_site_pv.title, '访问统计服务暂时不可用');
});

test('网络异常时，三个位置都填入横线', async () => {
  const page = run({ fetch: () => Promise.reject(new TypeError('Failed to fetch')) });
  await settle();
  assert.deepEqual(page.texts(), ['—', '—', '—']);
});

test('返回内容里没有数据时，三个位置都填入横线', async () => {
  const page = run({ fetch: () => Promise.resolve({ ok: true, json: () => Promise.resolve({ status: 'error' }) }) });
  await settle();
  assert.deepEqual(page.texts(), ['—', '—', '—']);
});

test('接口迟迟不返回时，15 秒后放弃等待并填入横线', async () => {
  const page = run({
    fetch: (url, init) => new Promise((resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(new Error('aborted')));
    }),
  });
  await settle();
  // 接口还没返回，此时不应提前下结论
  assert.deepEqual(page.texts(), ['', '', '']);
  assert.equal(page.timers.length, 1);
  assert.equal(page.timers[0].ms, 15000);
  page.timers[0].fn();
  await settle();
  assert.deepEqual(page.texts(), ['—', '—', '—']);
});

test('接口成功返回后不再受超时计时器影响', async () => {
  const page = run();
  await settle();
  page.timers[0].fn();
  await settle();
  assert.deepEqual(page.texts(), ['5', '2', '1']);
});

test('页面还没加载完时，等加载完成再执行', async () => {
  const page = run({ readyState: 'loading' });
  await settle();
  assert.equal(page.requests.length, 0);
  page.finishLoading();
  await settle();
  assert.equal(page.requests.length, 1);
  assert.deepEqual(page.texts(), ['5', '2', '1']);
});

test('本地预览地址同样会统计', async () => {
  const page = run({ href: 'http://127.0.0.1:4193/blog/' });
  await settle();
  assert.equal(page.requests[0].body.url, 'http://127.0.0.1:4193/blog/');
});
