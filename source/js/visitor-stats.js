// 访问统计：向 VerCount 的公开数据接口上报并读取访问量，填入主题在页面上生成的三个位置
// （本站访客数、本站总浏览量、文章的浏览量）。
//
// 为什么不直接用 VerCount 自己提供的脚本地址（https://cn.vercount.one/js）：
//   存放那个脚本的主机在部分网络下经常超时（2026-12-14 实测 4 次请求中 2 次失败），
//   而它的数据接口很稳定（同日实测 6 次全部成功）。所以这里由站点自己发请求，只依赖数据接口。
//   接口不返回或出错时填入横线，页面上不会留下一直转动的加载图标。
//
// 这个脚本会留下一个本地 Cookie（一年有效），只用来判断读者是不是新的访客，不作其他用途。
(function () {
  'use strict';

  var API = 'https://events.vercount.one/api/v2/log';
  var KEYS = ['site_pv', 'site_uv', 'page_pv'];
  // 接口在本机的实测耗时在 1 秒到 8 秒多之间波动，所以等待上限设为 15 秒
  var TIMEOUT_MS = 15000;
  var UNAVAILABLE = '访问统计服务暂时不可用';
  // 标记里带上站点域名，避免本地预览与线上互相影响
  var MARKER = 'visitor_seen_' + (location.host || 'unknown-host').replace(/[^a-zA-Z0-9_-]/g, '_');

  function element(key) {
    return document.getElementById('busuanzi_value_' + key);
  }

  function hasMarker() {
    return document.cookie.split('; ').indexOf(MARKER + '=1') !== -1;
  }

  function leaveMarker() {
    document.cookie = MARKER + '=1; path=/; max-age=31536000; samesite=lax';
  }

  function showDash() {
    KEYS.forEach(function (key) {
      var el = element(key);
      if (el) {
        el.textContent = '—';
        el.title = UNAVAILABLE;
      }
    });
  }

  function showCounts(data) {
    KEYS.forEach(function (key) {
      var el = element(key);
      if (el) {
        el.textContent = String(data[key] || 0);
      }
    });
  }

  function count() {
    // 用 file:// 等方式打开时不统计
    if (location.href.indexOf('http') !== 0) {
      return;
    }
    var isNewVisitor = !hasMarker();
    if (isNewVisitor) {
      leaveMarker();
    }
    var controller = new AbortController();
    var timer = setTimeout(function () {
      controller.abort();
    }, TIMEOUT_MS);
    fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: location.href, isNewUv: isNewVisitor }),
      signal: controller.signal
    }).then(function (response) {
      clearTimeout(timer);
      if (!response.ok) {
        throw new Error('HTTP ' + response.status);
      }
      return response.json();
    }).then(function (result) {
      return result && result.data ? result.data : null;
    }).then(function (data) {
      if (data) {
        showCounts(data);
      } else {
        showDash();
      }
    }).catch(function () {
      clearTimeout(timer);
      showDash();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', count, { once: true });
  } else {
    count();
  }
})();
