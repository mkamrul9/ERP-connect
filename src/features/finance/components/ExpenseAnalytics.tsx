'use client';

import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatMoney } from '@/shared/workspace';
interface Expense {
  amount?: number | string;
  expense_date?: string;
  expense_head?: string;
  company_name?: string;
}
function totalsBy(expenses: Expense[], key: (expense: Expense) => string, limit = 8) {
  const totals = new Map<string, number>();
  for (const expense of expenses) totals.set(key(expense), (totals.get(key(expense)) || 0) + Number(expense.amount || 0));
  const sorted = Array.from(totals, ([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  if (sorted.length <= limit) return sorted;
  return [...sorted.slice(0, limit - 1), { name: 'Everything else', value: sorted.slice(limit - 1).reduce((sum, item) => sum + item.value, 0) }];
}
function BarList({ title, items }: { title: string; items: { name: string; value: number }[] }) {
  const largest = Math.max(...items.map(item => item.value), 1);
  const total = items.reduce((sum, item) => sum + item.value, 0) || 1;
  return <section className="overview-panel"><div className="panel-heading"><h2>{title}</h2></div><ul className="bar-list">{items.map(item => <li key={item.name}><span>{item.name}</span><strong>{formatMoney(item.value, 0)}</strong><small>{Math.round(item.value / total * 100)}%</small><i style={{ width: `${Math.max(0, item.value / largest * 100)}%` }} /></li>)}</ul></section>;
}
export default function ExpenseAnalytics({ expenses, month }: { expenses: Expense[]; month: string }) {
  const days = useMemo(() => {
    const [year = 2000, number = 1] = month.split('-').map(Number);
    const totals = Array.from({ length: new Date(year, number, 0).getDate() }, (_, index) => ({ day: index + 1, value: 0 }));
    for (const expense of expenses) {
      const entry = totals[Number(String(expense.expense_date || '').slice(8, 10)) - 1];
      if (entry) entry.value += Number(expense.amount || 0);
    }
    return totals;
  }, [expenses, month]);
  if (!expenses.length) return <div className="empty-state"><strong>No spending this month</strong><p>Add an expense or choose another month.</p></div>;
  const name = new Date(`${month}-15T12:00:00`).toLocaleDateString('en-GB', { month: 'long' });
  return <div className="insights-grid">
    <section className="overview-panel insights-wide"><div className="panel-heading"><h2>Spending by day</h2></div><div className="overview-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={days} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} accessibilityLayer>
      <CartesianGrid stroke="var(--border)" vertical={false} />
      <XAxis dataKey="day" tickLine={false} axisLine={false} minTickGap={16} tick={{ fontSize: 12, fill: 'var(--muted)' }} />
      <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={value => new Intl.NumberFormat('en', { notation: 'compact' }).format(value)} tick={{ fontSize: 12, fill: 'var(--muted)' }} />
      <Tooltip cursor={{ fill: 'var(--hover, var(--bg))' }} formatter={value => [formatMoney(Number(value), 0), 'Spent']} labelFormatter={day => `${day} ${name}`} contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text)' }} itemStyle={{ color: 'var(--text)' }} />
      <Bar dataKey="value" fill="var(--primary)" radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
    </BarChart></ResponsiveContainer></div></section>
    <BarList title="Largest categories" items={totalsBy(expenses, expense => expense.expense_head || 'Other')} />
    <BarList title="By business or department" items={totalsBy(expenses, expense => expense.company_name || 'Not specified')} />
  </div>;
}
