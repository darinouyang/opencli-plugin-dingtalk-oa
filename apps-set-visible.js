/**
 * dtoa apps-set-visible <appId> --scope <all|depts|users> [--deptIds x,y] [--userIds a,b]
 *
 * 策略：INTERCEPT（通过 Angular $injector 调用 edit_micro_app → /omp/api/micro_app/edit）
 *
 * edit_micro_app 是一个通用编辑接口，可修改名称/描述/可见范围等。
 * 本命令仅修改可见范围（scopeType + visibleScopes）。
 */

import { cli, Strategy } from '@jackwener/opencli/registry';
import { ArgumentError, CommandExecutionError } from '@jackwener/opencli/errors';
import { fetchAppDetail, callWriteApi } from './shared/open-page.js';
import { scopeLabel, summarizeScopes } from './shared/enums.js';

cli({
  site: 'dtoa',
  name: 'apps-set-visible',
  access: 'write',
  description: '钉钉 OA · 设置应用可见范围（全体/部门/成员）',
  domain: 'oa.dingtalk.com',
  strategy: Strategy.INTERCEPT,
  browser: true,
  example: 'opencli dtoa apps-set-visible 269652012 --scope depts --deptIds 123,456',
  args: [
    { name: 'appId', type: 'string', positional: true, required: true, help: '应用 ID（数值）' },
    { name: 'scope', type: 'string', required: true, help: '可见范围类型：all / depts / users' },
    { name: 'deptIds', type: 'string', default: '', help: '部门 ID 列表（逗号分隔），scope=depts 时必填' },
    { name: 'userIds', type: 'string', default: '', help: '成员 uid 列表（逗号分隔），scope=users 时必填' },
    { name: 'dry-run', type: 'bool', default: true, help: '仅展示将要执行的操作，不实际执行（默认 true）' },
  ],
  columns: ['field', 'value'],
  func: async (page, args) => {
    const appId = String(args.appId ?? '').trim();
    if (!/^\d+$/.test(appId)) throw new ArgumentError('appId 必须是数值');

    const scope = String(args.scope ?? '').trim().toLowerCase();
    if (!['all', 'depts', 'users'].includes(scope)) {
      throw new ArgumentError('--scope 必须是 all / depts / users');
    }

    const deptIds = String(args.deptIds ?? '').split(',').map(s => s.trim()).filter(Boolean);
    const userIds = String(args.userIds ?? '').split(',').map(s => s.trim()).filter(Boolean);

    if (scope === 'depts' && deptIds.length === 0) {
      throw new ArgumentError('scope=depts 时必须提供 --deptIds');
    }
    if (scope === 'users' && userIds.length === 0) {
      throw new ArgumentError('scope=users 时必须提供 --userIds');
    }

    const dryRun = args['dry-run'] !== false && args['dry-run'] !== 'false';

    // 查应用当前状态
    const app = await fetchAppDetail(page, appId);

    // 构造 visibleScopes 和 scopeType
    let newScopeType;
    let newVisibleScopes;

    if (scope === 'all') {
      newScopeType = 'all';
      newVisibleScopes = [];
    } else if (scope === 'depts') {
      newScopeType = 'partials';
      newVisibleScopes = deptIds.map(id => ({ deptId: Number(id) }));
    } else {
      // users
      newScopeType = 'partials';
      newVisibleScopes = userIds.map(id => ({ uid: id }));
    }

    if (dryRun) {
      return [
        { field: 'action', value: 'set-visible (DRY-RUN)' },
        { field: 'appId', value: appId },
        { field: 'name', value: app.name },
        { field: 'currentScope', value: `${scopeLabel(app.scopeType)} (${summarizeScopes(app.visibleScopes)})` },
        { field: 'targetScope', value: scope === 'all' ? 'all' : `partials (${scope === 'depts' ? '部门×' + deptIds.length : '成员×' + userIds.length})` },
        { field: 'api', value: 'edit_micro_app → /omp/api/micro_app/edit' },
        { field: 'hint', value: '加 --dry-run=false 实际执行' },
      ];
    }

    // 实际执行（edit_micro_app 是全量更新，必须带上应用所有必填字段）
    // 映射：API 参数名 ← app 对象字段名
    const formData = {
      agentId: appId,
      name: app.name,
      desc: app.appDesc || '',
      appIcon: app.appIcon || '',
      homepageUrl: app.ompLink || '',
      scopeType: newScopeType,
      visibleScopes: JSON.stringify(newVisibleScopes),
    };

    const result = await callWriteApi(page, 'edit_micro_app', formData);

    return [
      { field: 'action', value: 'set-visible' },
      { field: 'appId', value: appId },
      { field: 'name', value: app.name },
      { field: 'previousScope', value: `${scopeLabel(app.scopeType)} (${summarizeScopes(app.visibleScopes)})` },
      { field: 'newScope', value: scope === 'all' ? 'all' : `partials (${scope === 'depts' ? '部门×' + deptIds.length : '成员×' + userIds.length})` },
      { field: 'success', value: String(result?.success ?? true) },
    ];
  },
});
