import type { Data, Mode } from '../types';
export const today = () => new Date().toISOString().slice(0, 10);
export const dayOff = (o: number) => new Date(Date.now() + o * 864e5).toISOString().slice(0, 10);
export const money = (n: number, c = 'UGX') => `${c} ${Math.round(n).toLocaleString('en-US')}`;
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
export const receiptNo = () => `TB-${today().slice(2).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
export const sum = <T,>(a: T[], f: (x: T) => number) => a.reduce((n, x) => n + f(x), 0);
export const lowStock = (p: { track: boolean; stock: number; reorder: number }) => p.track && p.stock <= p.reorder;

export function stats(d: Data, days: number) {
  const from = dayOff(-(days - 1));
  const sales = d.sales.filter(s => s.status !== 'voided' && s.date >= from);
  const expenses = d.expenses.filter(e => e.date >= from);
  const series = Array.from({ length: days }, (_, i) => {
    const k = dayOff(-(days - 1 - i));
    return { day: k.slice(5), sales: sum(sales.filter(s => s.date === k), s => s.total), expenses: sum(expenses.filter(e => e.date === k), e => e.amount) };
  });
  const cogs = sum(sales, s => sum(s.items, i => i.cost * i.qty));
  const revenue = sum(sales, s => s.total);
  const spend = sum(expenses, e => e.amount);
  const byMethod: Record<string, number> = {}; const top: Record<string, number> = {};
  sales.forEach(s => { byMethod[s.method] = (byMethod[s.method] || 0) + s.total; s.items.forEach(i => { top[i.name] = (top[i.name] || 0) + i.price * i.qty; }); });
  const serviceIds = new Set(d.products.filter(p => !p.track).map(p => p.id));
  const serviceRev = sum(sales, s => sum(s.items.filter(i => serviceIds.has(i.productId)), i => i.price * i.qty));
  return {
    series, revenue, cogs, spend, gross: revenue - cogs, net: revenue - cogs - spend, count: sales.length,
    avgTicket: sales.length ? revenue / sales.length : 0,
    receivable: sum(d.sales.filter(s => s.status !== 'voided'), s => s.total - s.paid),
    methods: Object.entries(byMethod).map(([name, value]) => ({ name, value })),
    top: Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, value]) => ({ name, value })),
    serviceShare: revenue ? serviceRev / revenue : 0,
  };
}
export function modeInsights(mode: Mode, d: Data, s: ReturnType<typeof stats>): { label: string; value: string; hint: string }[] {
  const stockValue = sum(d.products.filter(p => p.track), p => p.stock * p.cost);
  const lows = d.products.filter(lowStock).length;
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const owing = new Set(d.sales.filter(x => x.total > x.paid).map(x => x.customerId)).size;
  const cur = d.business.currency;
  switch (mode) {
    case 'restaurant': return [{ label: 'Food cost %', value: pct(s.revenue ? s.cogs / s.revenue : 0), hint: 'Aim to keep this under about 35%' }, { label: 'Average ticket', value: money(s.avgTicket, cur), hint: 'Revenue per order' }, { label: 'Top dish', value: s.top[0]?.name || '—', hint: 'By revenue' }];
    case 'salon': return [{ label: 'Services share', value: pct(s.serviceShare), hint: 'Of revenue' }, { label: 'Average ticket', value: money(s.avgTicket, cur), hint: 'Revenue per visit' }, { label: 'Supplies to reorder', value: String(lows), hint: 'Retail items at reorder level' }];
    case 'electronics': return [{ label: 'Stock value (cost)', value: money(stockValue, cur), hint: 'Capital tied up on shelves' }, { label: 'Average margin', value: pct(s.revenue ? s.gross / s.revenue : 0), hint: 'Gross profit / revenue' }, { label: 'Low stock', value: String(lows), hint: 'Items to reorder' }];
    case 'wholesale': return [{ label: 'Receivables', value: money(s.receivable, cur), hint: 'Unpaid balances' }, { label: 'Customers owing', value: String(owing), hint: 'With open balances' }, { label: 'Average order', value: money(s.avgTicket, cur), hint: 'Revenue per sale' }];
    default: return [{ label: 'Stock value (cost)', value: money(stockValue, cur), hint: 'Capital tied up on shelves' }, { label: 'Average basket', value: money(s.avgTicket, cur), hint: 'Revenue per sale' }, { label: 'Low stock', value: String(lows), hint: 'Items to reorder' }];
  }
}
export function csv(rows: (string | number)[][]) { return rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n'); }
export function download(name: string, text: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })); a.download = name; a.click(); URL.revokeObjectURL(a.href); }
