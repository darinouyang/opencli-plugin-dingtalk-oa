/**
 * dtoa apps-list — 应用管理清单
 *
 * 策略：INTERCEPT
 * 源：GET /omp/api/micro_app/get_org_app （已剔除 appStatus=3 推广位）
 */

import { cli, Strategy } from '@jackwener/opencli/registry';
import { ArgumentError, EmptyResultError } from '@jackwener/opencli/errors';
import { fetchAppList } from './shared/open-page.js';
import { statusLabel, scopeLabel, appTypeLabel, summarizeScopes } from './shared/enums.js';

cli({
  site: 'dtoa',
  name: 'apps-list',
  access: 'read',
  description: '钉钉 OA 后台 · 工作台应用管理清单（已剔除推广位 appStatus=3）',
  domain: 'oa.dingtalk.com',
  strategy: Strategy.INTERCEPT,
  browser: true,
  example: 'opencli dtoa apps-list --status enabled --limit 20',
  args: [
    { name: 'status', type: 'string', default: 'all', help: '过滤状态：all / enabled / disabled' },
    { name: 'scope', type: 'string', default: 'all', help: '过滤可见范围：all / partials / none （all=不限）' },
    { name: 'type', type: 'string', default: 'all', help: '过滤类型：all / h5 （h5=appType=1）' },
    { name: 'q', type: 'string', default: '', help: '模糊搜索名称' },
    { name: 'limit', type: 'int', default: 50, help: '返回条数 (max 500)' },
  ],
  columns: ['id', 'name', 'status', 'scopeType', 'scopeSummary', 'appType', 'canUpdate', 'canDelete'],
  func: async (page, args) => {
    const limit = Number(args.limit ?? 50);
    if (!Number.isInteger(limit) || limit <= 0) throw new ArgumentError('limit must be a positive integer');
    if (limit > 500) throw new ArgumentError('limit must be <= 500');

    const wantStatus = String(args.status ?? 'all').toLowerCase();
    if (!['all', 'enabled', 'disabled'].includes(wantStatus)) {
      throw new ArgumentError(`--status must be one of: all / enabled / disabled`);
    }
    const wantScope = String(args.scope ?? 'all').toLowerCase();
    if (!['all', 'partials', 'none'].includes(wantScope)) {
      throw new ArgumentError(`--scope must be one of: all / partials / none`);
    }
    const wantType = String(args.type ?? 'all').toLowerCase();
    if (!['all', 'h5'].includes(wantType)) {
      throw new ArgumentError(`--type must be one of: all / h5`);
    }
    const q = String(args.q ?? '').trim().toLowerCase();

    const apps = await fetchAppList(page);

    const filtered = apps.filter((a) => {
      if (wantStatus === 'enabled' && a.appStatus !== 1) return false;
      if (wantStatus === 'disabled' && a.appStatus !== 0) return false;
      if (wantScope === 'partials' && a.scopeType !== 'partials') return false;
      if (wantScope === 'none' && a.scopeType !== '') return false;
      if (wantType === 'h5' && a.appType !== 1) return false;
      if (q && !(a.name || '').toLowerCase().includes(q)) return false;
      return true;
    });

    if (filtered.length === 0) {
      throw new EmptyResultError('dtoa apps-list', '没有匹配的应用');
    }

    return filtered.slice(0, limit).map((a) => ({
      id: a.id,
      name: a.name,
      status: statusLabel(a.appStatus),
      scopeType: scopeLabel(a.scopeType),
      scopeSummary: summarizeScopes(a.visibleScopes),
      appType: appTypeLabel(a.appType),
      canUpdate: !!a.canUpdate,
      canDelete: !!a.canDelete,
    }));
  },
});
