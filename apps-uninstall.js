/**
 * dtoa apps-uninstall <appId> — 物理删除应用（不可恢复！）
 *
 * 策略：INTERCEPT（通过 Angular $injector 调用 delete_micro_app → /omp/api/micro_app/delete）
 *
 * 与 apps-disable 区别：isPhysical=true → 物理删除，不可逆。
 * 强制要求 --confirm=yes 才能执行。
 */

import { cli, Strategy } from '@jackwener/opencli/registry';
import { ArgumentError, CommandExecutionError } from '@jackwener/opencli/errors';
import { fetchAppDetail, callWriteApi } from './shared/open-page.js';
import { statusLabel } from './shared/enums.js';

cli({
  site: 'dtoa',
  name: 'apps-uninstall',
  access: 'write',
  description: '钉钉 OA · 物理删除应用（不可恢复，需 --confirm=yes）',
  domain: 'oa.dingtalk.com',
  strategy: Strategy.INTERCEPT,
  browser: true,
  example: 'opencli dtoa apps-uninstall 269652012 --confirm=yes',
  args: [
    { name: 'appId', type: 'string', positional: true, required: true, help: '应用 ID（数值）' },
    { name: 'confirm', type: 'string', default: '', help: '必须传 "yes" 才执行物理删除' },
    { name: 'dry-run', type: 'bool', default: true, help: '仅展示将要执行的操作，不实际执行（默认 true）' },
  ],
  columns: ['field', 'value'],
  func: async (page, args) => {
    const appId = String(args.appId ?? '').trim();
    if (!/^\d+$/.test(appId)) throw new ArgumentError('appId 必须是数值');

    const dryRun = args['dry-run'] !== false && args['dry-run'] !== 'false';
    const confirm = String(args.confirm ?? '').trim().toLowerCase();

    // 先查确认应用存在
    const app = await fetchAppDetail(page, appId);
    const currentStatus = statusLabel(app.appStatus);

    if (!app.canDelete) {
      return [
        { field: 'action', value: 'blocked' },
        { field: 'reason', value: `应用 ${app.name}（${appId}）canDelete=false，无权删除` },
      ];
    }

    if (dryRun) {
      return [
        { field: 'action', value: 'uninstall (DRY-RUN)' },
        { field: 'appId', value: appId },
        { field: 'name', value: app.name },
        { field: 'currentStatus', value: currentStatus },
        { field: 'api', value: 'delete_micro_app → /omp/api/micro_app/delete (isPhysical=true)' },
        { field: 'reversible', value: '⚠️  FALSE — 物理删除不可恢复' },
        { field: 'hint', value: '加 --dry-run=false --confirm=yes 实际执行' },
      ];
    }

    if (confirm !== 'yes') {
      throw new CommandExecutionError(
        `物理删除 ${app.name}（${appId}）需要 --confirm=yes 确认。此操作不可恢复！`,
      );
    }

    // 实际执行：物理删除
    const result = await callWriteApi(page, 'delete_micro_app', {
      id: appId,
      isPhysical: true,
    });

    return [
      { field: 'action', value: 'uninstall' },
      { field: 'appId', value: appId },
      { field: 'name', value: app.name },
      { field: 'previousStatus', value: currentStatus },
      { field: 'result', value: 'DELETED (不可恢复)' },
      { field: 'success', value: String(result?.success ?? true) },
    ];
  },
});
