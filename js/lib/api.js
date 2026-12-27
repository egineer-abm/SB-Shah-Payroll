import { supabase } from './supabase.js';
import { errorMessage } from './format.js';

export async function rpc(name, params = {}) {
  const { data, error } = await supabase.rpc(name, params);
  if (error) throw new Error(errorMessage(error));
  return data;
}

export async function fetchRows(table, { select = '*', orderBy = null, ascending = true, filters = {}, limit = null } = {}) {
  let query = supabase.from(table).select(select);
  for (const [column, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) query = query.in(column, value);
    else query = query.eq(column, value);
  }
  if (orderBy) query = query.order(orderBy, { ascending });
  if (limit) query = query.limit(limit);
  const { data, error } = await query;
  if (error) throw new Error(errorMessage(error));
  return data || [];
}

export async function fetchOne(table, { select = '*', filters = {} } = {}) {
  let query = supabase.from(table).select(select).limit(1);
  for (const [column, value] of Object.entries(filters)) {
    query = query.eq(column, value);
  }
  const { data, error } = await query;
  if (error) throw new Error(errorMessage(error));
  return data && data.length ? data[0] : null;
}

export function newRequestId() {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

export async function logExport(reportName, filters, rowCount) {
  try {
    await rpc('log_report_export', { p_report: reportName, p_filters: filters || {}, p_row_count: rowCount });
  } catch {
    // Export is still useful if audit logging fails; the download continues.
  }
}
