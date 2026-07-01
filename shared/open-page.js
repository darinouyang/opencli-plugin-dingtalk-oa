/**
 * shared helpers — 打开钉钉 OA 并通过拦截 SPA 自身 XHR 获取数据
 *
 * 策略变更日志：
 *   v0.1a COOKIE_API + page.fetchJson → 失败（HttpOnly cookie 不随 eval fetch 走）
 *   v0.1b INTERCEPT + goto → 失败（goto 创建新 execution context，wipe 掉拦截器）
 *   v0.1c （当前）INTERCEPT + hash-change：
 *     1. goto 到 oa.dingtalk.com/#/welcome 完成 SSO
 *     2. installInterceptor 注入 fetch/XHR patch
 *     3. evaluate('location.hash=...') 触发 SPA 路由（不刷新上下文，patch 保留）
 *     4. waitForCapture / getInterceptedRequests 取回 SPA 自己发出的 API 数据
 *
 * 为什么这样行得通：
 *   - SPA hash-change 不触发 Page.navigate → execution context 不变 → interceptor 存活
 *   - SPA 自己的 fetch/XHR 用的是 page context 的 credentials，HttpOnly cookie 全带
 */

import { AuthRequiredError, CommandExecutionError, EmptyResultError } from '@jackwener/opencli/errors';

const BASE = 'https://oa.dingtalk.com';

/**
 * 确保 tab 在 oa.dingtalk.com 并已登录。
 * 如果当前已在 oa.dingtalk.com 则跳过 goto（保留 interceptor 上下文）。
 */
async function ensureOnOa(page) {
  let currentUrl;
  try {
    currentUrl = await page.evaluate('() => window.location.href');
  } catch (_) {
    currentUrl = '';
  }

  const alreadyOnOa = typeof currentUrl === 'string' && currentUrl.startsWith(BASE);

  if (!alreadyOnOa) {
    try {
      await page.goto(`${BASE}/#/welcome`);
    } catch (_) {}
    // 等 SSO 重定向完成
    await page.wait(3);

    // 重新检测
    try {
      currentUrl = await page.evaluate('() => window.location.href');
    } catch (_) {
      currentUrl = '';
    }
  }

  if (typeof currentUrl === 'string' && /login|passport|dingtalk\.com\/sso/i.test(currentUrl)) {
    throw new AuthRequiredError(
      'oa.dingtalk.com',
      '钉钉 OA 后台未登录，请先在浏览器登录 https://oa.dingtalk.com 并选择组织',
    );
  }

  return currentUrl;
}

/**
 * 通过拦截器模式拉取 API 数据：
 *   installInterceptor → hash-change → waitForCapture → getInterceptedRequests
 *
 * @param {object} page
 * @param {string} interceptPattern - URL 子串匹配，如 'get_org_app'
 * @param {string} targetHash - 要导航到的 hash 路由，如 '#/microApp/microAppList'
 * @param {object} [opts]
 * @param {number} [opts.timeoutSec=15] - 等待捕获超时秒数
 * @param {string} [opts.bounceHash] - 先跳到此 hash 再跳回 targetHash，强制 SPA 重新请求
 */
export async function interceptViaHash(page, interceptPattern, targetHash, opts = {}) {
  const { timeoutSec = 15, bounceHash = '#/welcome' } = opts;

  await ensureOnOa(page);

  // 安装拦截器
  await page.installInterceptor(interceptPattern);

  // 检测当前 hash，如果已经在目标 hash 则先跳走再跳回（强制 SPA 重新请求数据）
  const curHash = await page.evaluate('() => window.location.hash');
  if (curHash === targetHash || `#${curHash}` === targetHash) {
    await page.evaluate(`() => { window.location.hash = '${bounceHash}'; }`);
    await page.wait(0.5);
  }

  // 导航到目标 hash（触发 SPA 路由 → API 请求）
  await page.evaluate(`() => { window.location.hash = '${targetHash}'; }`);

  // 等待拦截器捕获到数据
  try {
    await page.waitForCapture(timeoutSec);
  } catch (e) {
    throw new CommandExecutionError(
      `等待 ${interceptPattern} 响应超时(${timeoutSec}s)。可能页面未触发对应请求。`,
    );
  }

  // 读取并返回捕获的数据
  const captured = await page.getInterceptedRequests();
  if (!captured || captured.length === 0) {
    throw new EmptyResultError('interceptViaHash', `拦截器未捕获到匹配 "${interceptPattern}" 的响应`);
  }

  return captured;
}

/**
 * 拉取应用管理清单（已剔除 appStatus=3 推广位）
 */
export async function fetchAppList(page) {
  const captured = await interceptViaHash(
    page,
    'get_org_app',
    '#/microApp/microAppList',
    { timeoutSec: 15 },
  );

  // captured 是 JSON body 数组，取第一个匹配的
  const data = captured.find((d) => d && d.success && Array.isArray(d.result));
  if (!data) {
    throw new EmptyResultError('fetchAppList', '未在拦截数据中找到 get_org_app 有效响应');
  }

  const raw = data.result;
  return raw.filter((app) => app?.appStatus !== 3);
}

/**
 * 从已拉取的应用列表中按 ID 查找单个应用
 */
export async function fetchAppDetail(page, appId) {
  const apps = await fetchAppList(page);
  const app = apps.find((a) => String(a.id) === String(appId));
  if (!app) {
    throw new EmptyResultError('fetchAppDetail', `未找到应用 ID=${appId}`);
  }
  return app;
}

/**
 * 通过 Angular $injector 调用 SPA 自身的 request service 发起写操作。
 *
 * 原理：
 *   admin-panel 的 AngularJS 运行时暴露在 #oa-micro-app-container 的 $injector 上，
 *   request(name, config) 自动走 apiList 映射 + auth 拦截器（加 csrf token + form 编码）。
 *
 * @param {object} page
 * @param {string} apiName - apiList 键名，如 'delete_micro_app', 'open_micro_app', 'edit_micro_app'
 * @param {object} formData - 将作为 urlFormData 传给 request service
 * @param {object} [opts]
 * @param {number} [opts.timeoutMs=15000]
 */
export async function callWriteApi(page, apiName, formData = {}, opts = {}) {
  const { timeoutMs = 15000 } = opts;

  await ensureOnOa(page);

  // 确保 Angular 子应用已加载（需要先导航到 microAppList 页面）
  await ensureAngularLoaded(page);

  // 构造 evaluate 脚本：获取 $injector → 调用 request service
  const script = `
    () => {
      return new Promise((resolve, reject) => {
        const container = document.querySelector('#oa-micro-app-container');
        if (!container) return reject(new Error('找不到 #oa-micro-app-container，子应用未加载'));
        const $injector = angular.element(container).injector();
        if (!$injector) return reject(new Error('Angular $injector 不可用，子应用未初始化'));
        const request = $injector.get('request');
        if (!request) return reject(new Error('request service 不可用'));

        const config = {
          method: 'POST',
          urlFormData: ${JSON.stringify(formData)},
        };

        const promise = request('${apiName}', config);
        if (!promise || !promise.then) return reject(new Error('request() 未返回 promise'));

        const timer = setTimeout(() => reject(new Error('请求超时 ${timeoutMs}ms')), ${timeoutMs});

        promise.then(
          (resp) => { clearTimeout(timer); resolve(resp.data || resp); },
          (err) => { clearTimeout(timer); reject(new Error(err?.data?.error_description || err?.statusText || String(err))); }
        );
      });
    }
  `;

  let result;
  try {
    result = await page.evaluate(script);
  } catch (e) {
    const msg = e?.message || String(e);
    if (/登录|14002|csrf/i.test(msg)) {
      throw new AuthRequiredError('oa.dingtalk.com', `写操作认证失败: ${msg}`);
    }
    throw new CommandExecutionError(`callWriteApi(${apiName}) 失败: ${msg}`);
  }

  // 检查返回结构
  if (result && typeof result === 'object') {
    if (result.success === false || result.error) {
      const errMsg = result.error_description || result.message || JSON.stringify(result);
      throw new CommandExecutionError(`${apiName} 返回错误: ${errMsg}`);
    }
  }

  return result;
}

/**
 * 确保 Angular 子应用已经加载（#oa-micro-app-container 有 $injector）。
 * 如果没有，先 hash-change 到 microAppList 触发子应用挂载。
 */
async function ensureAngularLoaded(page) {
  const hasInjector = await page.evaluate(`
    () => {
      const el = document.querySelector('#oa-micro-app-container');
      if (!el) return false;
      try { return !!angular.element(el).injector(); } catch(_) { return false; }
    }
  `);

  if (hasInjector) return;

  // 导航到 microAppList 触发子应用加载
  await page.evaluate(`() => { window.location.hash = '#/microApp/microAppList'; }`);
  await page.wait(3);

  // 再次验证
  const loaded = await page.evaluate(`
    () => {
      const el = document.querySelector('#oa-micro-app-container');
      if (!el) return false;
      try { return !!angular.element(el).injector(); } catch(_) { return false; }
    }
  `);

  if (!loaded) {
    throw new CommandExecutionError('Angular 子应用加载超时，#oa-micro-app-container 上无 $injector');
  }
}

export { BASE, ensureOnOa };
