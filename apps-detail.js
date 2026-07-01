/**
 * dtoa apps-detail <appId> — 单应用详情
 *
 * 策略：INTERCEPT（从 get_org_app 里定位单条）
 */

import { cli, Strategy } from '@jackwener/opencli/registry';
import { ArgumentError, EmptyResultError } from '@jackwener/opencli/errors';
import { fetchAppList } from './shared/open-page.js';
import { statusLabel, scopeLabel, appTypeLabel, summarizeScopes } from './shared/enums.js';

cli({
  site: 'dtoa',
  name: 'apps-detail',
  access: 'read',
  description: '钉钉 OA · 单应用详情（含图标、描述、可见范围概要、后台链接）',
  domain: 'oa.dingtalk.com',
  strategy: Strategy.INTERCEPT,
  browser: true,
  example: 'opencli dtoa apps-detail 269652012',
  args: [
    { name: 'appId', type: 'string', positional: true, required: true, help: '应用 ID（数值）' },
  ],
  columns: ['field', 'value'],
  func: async (page, args) => {
    const appId = String(args.appId ?? '').trim();
    if (!/^\d+$/.test(appId)) throw new ArgumentError('appId 必须是数值');

    const apps = await fetchAppList(page);
    const app = apps.find((a) => String(a.id) === appId);
    if (!app) {
      throw new EmptyResultError('dtoa apps-detail', `未找到 appId=${appId}（可能是推广位或已卸载）`);
    }

    return [
      { field: 'id', value: String(app.id) },
      { field: 'name', value: app.name || '' },
      { field: 'status', value: statusLabel(app.appStatus) },
      { field: 'scopeType', value: scopeLabel(app.scopeType) },
      { field: 'scopeSummary', value: summarizeScopes(app.visibleScopes) },
      { field: 'appType', value: appTypeLabel(app.appType) },
      { field: 'canUpdate', value: String(!!app.canUpdate) },
      { field: 'canDelete', value: String(!!app.canDelete) },
      { field: 'isHidden', value: String(!!app.isHidden) },
      { field: 'authType', value: app.authType || '' },
      { field: 'appDesc', value: app.appDesc || '' },
      { field: 'appIcon', value: app.appIcon || '' },
      { field: 'ompLink', value: app.ompLink || '' },
      { field: 'orgCorpId', value: app.orgCorpId || '' },
      { field: 'providerMicroAppId', value: String(app.providerMicroAppId ?? '') },
      { field: 'providerOrgId', value: String(app.providerOrgId ?? '') },
      { field: 'sourceLevel', value: String(app.sourceLevel ?? '') },
      { field: 'sortOrder', value: String(app.sortOrder ?? '') },
    ];
  },
});
