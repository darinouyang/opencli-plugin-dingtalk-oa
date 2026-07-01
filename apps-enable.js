/**
 * dtoa apps-enable <appId> — 启用（恢复）已停用的应用
 *
 * 策略：INTERCEPT（通过 Angular $injector 调用 open_micro_app → /omp/api/micro_app/restore）
 */

import { cli, Strategy } from '@jackwener/opencli/registry';
import { ArgumentError, EmptyResultError } from '@jackwener/opencli/errors';
import { fetchAppDetail, callWriteApi } from './shared/open-page.js';
import { statusLabel } from './shared/enums.js';

cli({
  site: 'dtoa',
  name: 'apps-enable',
  access: 'write',
  description: '钉钉 OA · 启用（恢复）已停用的应用',
  domain: 'oa.dingtalk.com',
  strategy: Strategy.INTERCEPT,
  browser: true,
  example: 'opencli dtoa apps-enable 269652012',
  args: [
    { name: 'appId', type: 'string', positional: true, required: true, help: '应用 ID（数值）' },
    { name: 'dry-run', type: 'bool', default: true, help: '仅展示将要执行的操作，不实际执行（默认 true）' },
  ],
  columns: ['field', 'value'],
  func: async (page, args) => {
    const appId = String(args.appId ?? '').trim();
    if (!/^\d+$/.test(appId)) throw new ArgumentError('appId 必须是数值');

    const dryRun = args['dry-run'] !== false && args['dry-run'] !== 'false';

    // 先查确认应用存在且确实是 disabled
    const app = await fetchAppDetail(page, appId);
    const currentStatus = statusLabel(app.appStatus);

    if (app.appStatus === 1) {
      return [
        { field: 'action', value: 'no-op' },
        { field: 'reason', value: `应用 ${app.name}（${appId}）已经是 enabled 状态，无需操作` },
      ];
    }

    if (dryRun) {
      return [
        { field: 'action', value: 'enable (DRY-RUN)' },
        { field: 'appId', value: appId },
        { field: 'name', value: app.name },
        { field: 'currentStatus', value: currentStatus },
        { field: 'targetStatus', value: 'enabled' },
        { field: 'api', value: 'open_micro_app → /omp/api/micro_app/restore' },
        { field: 'hint', value: '加 --dry-run=false 实际执行' },
      ];
    }

    // 实际执行：调 open_micro_app (restore)
    const result = await callWriteApi(page, 'open_micro_app', { id: appId });

    return [
      { field: 'action', value: 'enable' },
      { field: 'appId', value: appId },
      { field: 'name', value: app.name },
      { field: 'previousStatus', value: currentStatus },
      { field: 'newStatus', value: 'enabled' },
      { field: 'success', value: String(result?.success ?? true) },
    ];
  },
});
