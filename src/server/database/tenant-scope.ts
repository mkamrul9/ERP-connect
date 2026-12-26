export function applyTenantScope(originalSql: string, originalParams: any[], tId?: number): {
  sql: string;
  params: any[];
} {
  // Workspace transport/Wi-Fi settings use the shared key/value schema.
  if (/\b(?:FROM|INTO|UPDATE)\s+settings\b/i.test(originalSql)) return {
    sql: originalSql,
    params: originalParams
  };
  if (!tId || originalSql.toLowerCase().includes('tenant_id') || originalSql.toLowerCase().includes('tenants')) {
    return {
      sql: originalSql,
      params: originalParams
    };
  }
  let sql = originalSql;
  let params = [...originalParams];
  if (/^\s*SELECT\b/i.test(sql)) {
    // Joined tables all carry tenant_id, so qualify the root table's column.
    const root = sql.match(/\bFROM\s+([a-z_]\w*)(?:\s+(?:AS\s+)?([a-z_]\w*))?/i);
    const candidate = root?.[2];
    const alias = candidate && !/^(WHERE|LEFT|RIGHT|INNER|OUTER|JOIN|ORDER|GROUP|LIMIT|ON|UNION|HAVING)$/i.test(candidate) ? candidate : root?.[1];
    const tenantColumn = alias ? `${alias}.tenant_id` : 'tenant_id';
    if (/\bWHERE\b/i.test(sql)) {
      const beforeWhere = sql.substring(0, sql.search(/\bWHERE\b/i));
      const qCount = (beforeWhere.match(/\?/g) || []).length;
      sql = sql.replace(/\bWHERE\b/i, `WHERE ${tenantColumn} = ? AND`);
      params.splice(qCount, 0, tId);
    } else {
      const match = sql.match(/\b(ORDER BY|GROUP BY|LIMIT)\b/i);
      if (match) {
        sql = sql.replace(match[0], `WHERE ${tenantColumn} = ? ${match[0]}`);
        const beforeMatch = sql.substring(0, sql.search(/\b(ORDER BY|GROUP BY|LIMIT)\b/i));
        const qCount = (beforeMatch.match(/\?/g) || []).length;
        params.splice(qCount, 0, tId);
      } else {
        sql = `${sql} WHERE ${tenantColumn} = ?`;
        params.push(tId);
      }
    }
  } else if (/^\s*UPDATE\b/i.test(sql)) {
    if (/\bWHERE\b/i.test(sql)) {
      const beforeWhere = sql.substring(0, sql.search(/\bWHERE\b/i));
      const qCount = (beforeWhere.match(/\?/g) || []).length;
      sql = sql.replace(/\bWHERE\b/i, 'WHERE tenant_id = ? AND');
      params.splice(qCount, 0, tId);
    } else {
      sql = `${sql} WHERE tenant_id = ?`;
      params.push(tId);
    }
  } else if (/^\s*DELETE\b/i.test(sql)) {
    if (/\bWHERE\b/i.test(sql)) {
      sql = sql.replace(/\bWHERE\b/i, 'WHERE tenant_id = ? AND');
      params.unshift(tId);
    } else {
      sql = `${sql} WHERE tenant_id = ?`;
      params.push(tId);
    }
  } else if (/^\s*INSERT\b/i.test(sql)) {
    sql = sql.replace(/\((.*?)\)/, '(tenant_id, $1)');
    sql = sql.replace(/VALUES\s*\((.*?)\)/i, 'VALUES (?, $1)');
    params.unshift(tId);
  }
  return {
    sql,
    params
  };
}
