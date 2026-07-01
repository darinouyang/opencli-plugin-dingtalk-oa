/**
 * dtoa apps-stats <appId> — 单应用使用统计
 *
 * 策略：COOKIE_API (page.fetchJson)
 *
 * v0.1 说明：使用统计接口未定位。占位。
 */

import { cli, Strategy } from '@jackwener/opencli/registry';
import { ArgumentError, CommandExecutionError } from '@jackwener/opencli/errors';

cli({
  site: 'dtoa',
  name: 'apps-stats',
  access: 'read',
  description: '钉钉 OA · 单应用使用统计（v0.1 占位，接口未落定）',
  domain: 'oa.dingtalk.com',
  strategy: Strategy.COOKIE_API,
  browser: true,
  example: 'opencli dtoa apps-stats 269652012',
  args: [
    { name: 'appId', type: 'string', positional: true, required: true, help: '应用 ID' },
  ],
  columns: ['metric', 'value'],
  func: async (_page, args) => {
    const appId = String(args.appId ?? '').trim();
    if (!/^\d+$/.test(appId)) throw new ArgumentError('appId 必须是数值');
    throw new CommandExecutionError(
      `apps-stats 尚未在 v0.1 支持：需要先在网页 https://oa.dingtalk.com/#/microApp/microAppInfo?id=${appId} 的"统计"tab 里定位数据接口路径。`,
    );
  },
});
