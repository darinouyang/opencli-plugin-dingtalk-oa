/**
 * dtoa apps-admins <appId> — 单应用管理员
 *
 * 策略：COOKIE_API (page.fetchJson)
 *
 * v0.1 说明：admins 接口尚未定位（get_org_app 无 admins 字段，且访问详情页时未在
 * 已抓 XHR 池里出现明显的管理员列表接口）。当前先返回占位 error，等下一轮
 * 在网页端手工观察后补上准确端点。
 */

import { cli, Strategy } from '@jackwener/opencli/registry';
import { ArgumentError, CommandExecutionError } from '@jackwener/opencli/errors';

cli({
  site: 'dtoa',
  name: 'apps-admins',
  access: 'read',
  description: '钉钉 OA · 单应用管理员列表（v0.1 占位，接口未落定）',
  domain: 'oa.dingtalk.com',
  strategy: Strategy.COOKIE_API,
  browser: true,
  example: 'opencli dtoa apps-admins 269652012',
  args: [
    { name: 'appId', type: 'string', positional: true, required: true, help: '应用 ID（数值）' },
  ],
  columns: ['uid', 'name', 'staffId', 'role'],
  func: async (_page, args) => {
    const appId = String(args.appId ?? '').trim();
    if (!/^\d+$/.test(appId)) throw new ArgumentError('appId 必须是数值');
    throw new CommandExecutionError(
      `apps-admins 尚未在 v0.1 支持：需要先在网页 https://oa.dingtalk.com/#/microApp/microAppInfo?id=${appId} 的 DevTools 里定位管理员接口路径。`,
    );
  },
});
