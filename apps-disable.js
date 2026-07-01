/**
 * dtoa apps-disable <appId> — 停用应用（逻辑删除，可通过 apps-enable 恢复）
 *
 * 策略：INTERCEPT（通过 Angular $injector 调用 delete_micro_app → /omp/api/micro_app/delete）
 *
 * 注意：delete_micro_app 接受 isPhysical 参数：
 *   - isPhysical=false（默认）→ 逻辑停用，appStatus 置为 0，可 restore
 *   - isPhysical=true → 物理删除，不可恢复（本命令不提供此选项，由 apps-uninstall 处理）
 */

import { cli, Strategy } from '@jackwener/opencli/registry';
import { ArgumentError, EmptyResultError } from '@jackwener/opencli/errors';
import { fetchAppDetail, callWriteApi } from './shared/open-page.js';
import { statusLabel } from './shared/enums.js';

cli({
  site: 'dtoa',
  name: 'apps-disable',
  access: 'write',
  description: '钉钉 OA · 停用应用（逻辑删除，可恢复）',
  domain: 'oa.dingtalk.com',
  strategy: Strategy.INTERCEPT,
  browser: true,
  example: 'opencli dtoa apps-disable 269652012',
  args: [
    { name: 'appId', type: 'string', positional: true, required: true, help: '应用 ID（数值）' },
    { name: 'dry-run', type: 'bool', default: true, help: '仅展示将要执行的操作，不实际执行（默认 true）' },
  ],
  columns: ['field', 'value'],
  func: async (page, args) => {
    const appId = String(args.appId ?? '').trim();
    if (!/^\d+$/.test(appId)) throw new ArgumentError('appId 必须是数值');

    const dryRun = args['dry-run'] !== false && args['dry-run'] !== 'false';

    // 先查确认应用存在
    const app = await fetchAppDetail(page, appId);
    const currentStatus = statusLabel(app.appStatus);

    if (app.appStatus === 0) {
      return [
        { field: 'action', value: 'no-op' },
        { field: 'reason', value: `应用 ${app.name}（${appId}）已经是 disabled 状态，无需操作` },
      ];
    }

    if (!app.canDelete) {
      return [
        { field: 'action', value: 'blocked' },
        { field: 'reason', value: `应用 ${app.name}（${appId}）canDelete=false，无权停用` },
      ];
    }

    if (dryRun) {
      return [
        { field: 'action', value: 'disable (DRY-RUN)' },
        { field: 'appId', value: appId },
        { field: 'name', value: app.name },
        { field: 'currentStatus', value: currentStatus },
        { field: 'targetStatus', value: 'disabled' },
        { field: 'api', value: 'delete_micro_app → /omp/api/micro_app/delete (isPhysical=false)' },
        { field: 'reversible', value: 'true（可通过 apps-enable 恢复）' },
        { field: 'hint', value: '加 --dry-run=false 实际执行' },
      ];
    }

    // 实际执行：逻辑删除（停用）
    const result = await callWriteApi(page, 'delete_micro_app', {
      id: appId,
      isPhysical: false,
    });

    return [
      { field: 'action', value: 'disable' },
      { field: 'appId', value: appId },
      { field: 'name', value: app.name },
      { field: 'previousStatus', value: currentStatus },
      { field: 'newStatus', value: 'disabled' },
      { field: 'reversible', value: 'true' },
      { field: 'success', value: String(result?.success ?? true) },
    ];
  },
});
