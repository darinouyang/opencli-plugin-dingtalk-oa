/**
 * 应用 appStatus 语义映射
 *
 * 根据用户澄清：
 *   0 → disabled  已停用
 *   1 → enabled   已启用
 *   3 → 推广位（不属于应用管理，已在 open-page.js 层过滤掉）
 */

export const STATUS_LABEL = {
  0: 'disabled',
  1: 'enabled',
};

export function statusLabel(appStatus) {
  return STATUS_LABEL[appStatus] ?? `unknown(${appStatus})`;
}

/**
 * scopeType 语义映射
 *   'all'      → 全体成员可见
 *   'partials' → 部分可见（部门/成员）
 *   ''         → 无可见范围（通常 disabled 应用）
 */
export function scopeLabel(scopeType) {
  if (scopeType === 'all') return 'all';
  if (scopeType === 'partials') return 'partials';
  if (!scopeType) return 'none';
  return scopeType;
}

/**
 * appType 语义映射（观测到 1=H5微应用 / 6/7/8=其他）
 */
export function appTypeLabel(appType) {
  if (appType === 1) return 'h5';
  return `type${appType}`;
}

/**
 * 把 visibleScopes 打平成便于阅读的字符串
 * 部门条目 => {deptId, name}，个人条目 => {uid, staffId, name}
 */
export function summarizeScopes(visibleScopes) {
  if (!Array.isArray(visibleScopes) || visibleScopes.length === 0) return '';
  const depts = visibleScopes.filter((s) => s.deptId != null);
  const users = visibleScopes.filter((s) => s.uid != null);
  const parts = [];
  if (depts.length) parts.push(`部门×${depts.length}`);
  if (users.length) parts.push(`成员×${users.length}`);
  return parts.join(' + ');
}
