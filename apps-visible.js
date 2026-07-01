/**
 * dtoa apps-visible <appId> — 单应用可见范围明细
 *
 * 策略：INTERCEPT（从 get_org_app 抽 visibleScopes）
 */

import { cli, Strategy } from '@jackwener/opencli/registry';
import { ArgumentError, EmptyResultError } from '@jackwener/opencli/errors';
import { fetchAppList } from './shared/open-page.js';
import { scopeLabel } from './shared/enums.js';

cli({
  site: 'dtoa',
  name: 'apps-visible',
  access: 'read',
  description: '钉钉 OA · 单应用可见范围（部门/成员）',
  domain: 'oa.dingtalk.com',
  strategy: Strategy.INTERCEPT,
  browser: true,
  example: 'opencli dtoa apps-visible 269652012',
  args: [
    { name: 'appId', type: 'string', positional: true, required: true, help: '应用 ID（数值）' },
  ],
  columns: ['kind', 'id', 'name', 'extra'],
  func: async (page, args) => {
    const appId = String(args.appId ?? '').trim();
    if (!/^\d+$/.test(appId)) throw new ArgumentError('appId 必须是数值');

    const apps = await fetchAppList(page);
    const app = apps.find((a) => String(a.id) === appId);
    if (!app) {
      throw new EmptyResultError('dtoa apps-visible', `未找到 appId=${appId}`);
    }

    const scopeType = scopeLabel(app.scopeType);
    if (scopeType === 'all') {
      // 全体可见没有明细，返回一条 summary 行
      return [{ kind: 'meta', id: '', name: '全体成员', extra: 'scopeType=all' }];
    }
    if (scopeType === 'none') {
      throw new EmptyResultError('dtoa apps-visible', `应用 ${app.name}（${app.id}）无可见范围 / 已停用`);
    }

    const scopes = Array.isArray(app.visibleScopes) ? app.visibleScopes : [];
    if (scopes.length === 0) {
      throw new EmptyResultError('dtoa apps-visible', `应用 ${app.name}（${app.id}）visibleScopes 为空`);
    }

    return scopes.map((s) => {
      if (s.deptId != null) {
        return { kind: 'dept', id: String(s.deptId), name: s.name || '', extra: '' };
      }
      if (s.uid != null) {
        return { kind: 'user', id: String(s.uid), name: s.name || '', extra: s.staffId ? `staffId=${s.staffId}` : '' };
      }
      return { kind: 'other', id: '', name: s.name || '', extra: JSON.stringify(s) };
    });
  },
});
