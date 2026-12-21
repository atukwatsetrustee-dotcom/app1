import type { Business, Customer, Data, Expense, Mode, NewProduct, Product, Sale, SaleItem, SellInput } from '../types';
import { MODES } from './modes';
import { dayOff, receiptNo, sum, today, uid } from './util';
import { supabase } from './supabase';

export interface Backend {
  kind: 'cloud' | 'local';
  load(): Promise<Data>;
  addProduct(p: NewProduct): Promise<void>;
  removeProduct(id: string): Promise<void>;
  adjustStock(id: string, change: number, type: string, reason: string): Promise<void>;
  addExpense(e: { title: string; category: string; amount: number; date: string }): Promise<void>;
  addCustomer(c: { name: string; phone: string }): Promise<void>;
  sell(i: SellInput): Promise<string>;
  pay(saleId: string, amount: number, method: string): Promise<void>;
  updateBusiness(patch: { name: string; phone: string }): Promise<void>;
}
const skuFor = (n: string) => `${n.replace(/[^a-z0-9]/gi, '').slice(0, 3).toUpperCase() || 'ITM'}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

/* ---------------- Cloud (Supabase) ---------------- */
const sb = () => { if (!supabase) throw new Error('Supabase is not configured'); return supabase; };
const ok = <T,>(r: { data: T | null; error: { message: string } | null }): T => { if (r.error) throw new Error(r.error.message); return r.data as T; };
const toBusiness = (r: any): Business => ({ id: r.id, name: r.name, type: (r.business_type in MODES ? r.business_type : 'retail') as Mode, phone: r.phone || '', currency: r.currency_code || 'UGX' });

export async function cloudList(): Promise<Business[]> {
  return ok(await sb().from('businesses').select('id,name,business_type,phone,currency_code').order('created_at')).map(toBusiness);
}
export async function cloudCreate(name: string, type: Mode, phone: string, sample: boolean): Promise<Business> {
  const id = ok(await sb().rpc('create_business', { p_name: name, p_type: type, p_phone: phone || null })) as unknown as string;
  if (sample) {
    const rows = MODES[type].sample.map(([n, c, p, s, r]) => ({ business_id: id, name: n, sku: skuFor(n), cost_price: c, selling_price: p, quantity_on_hand: 0, reorder_level: r, track_stock: s !== null }));
    const made = ok(await sb().from('products').insert(rows).select('id,track_stock')) as any[];
    await Promise.all(made.map((m, i) => { const s = MODES[type].sample[i][3]; return m.track_stock && s ? sb().rpc('adjust_stock', { p_product_id: m.id, p_change: s, p_type: 'opening', p_reason: 'Opening stock' }) : Promise.resolve(); }));
  }
  return (await cloudList()).find(b => b.id === id)!;
}
export function cloudBackend(b: Business): Backend {
  const id = b.id;
  return {
    kind: 'cloud',
    async load() {
      const since = new Date(Date.now() - 90 * 864e5).toISOString();
      const [bz, pr, cu, sa, ex] = await Promise.all([
        sb().from('businesses').select('id,name,business_type,phone,currency_code').eq('id', id).single(),
        sb().from('products').select('*').eq('business_id', id).eq('is_active', true).order('name'),
        sb().from('customers').select('id,name,phone').eq('business_id', id).order('name'),
        sb().from('sales').select('*').eq('business_id', id).gte('sold_at', since).order('sold_at', { ascending: false }).limit(500),
        sb().from('expenses').select('*').eq('business_id', id).gte('expense_date', since.slice(0, 10)).order('expense_date', { ascending: false }).limit(500),
      ]);
      const products: Product[] = (ok(pr) as any[]).map(p => ({ id: p.id, name: p.name, sku: p.sku, cost: Number(p.cost_price), price: Number(p.selling_price), stock: Number(p.quantity_on_hand), reorder: Number(p.reorder_level), track: p.track_stock !== false }));
      const customers: Customer[] = (ok(cu) as any[]).map(c => ({ id: c.id, name: c.name, phone: c.phone || '' }));
      const rows = ok(sa) as any[];
      const items: any[] = [];
      for (let i = 0; i < rows.length; i += 100) items.push(...(ok(await sb().from('sale_items').select('sale_id,product_id,product_name_snapshot,quantity,unit_price,unit_cost').eq('business_id', id).in('sale_id', rows.slice(i, i + 100).map(r => r.id))) as any[]));
      const sales: Sale[] = rows.map(r => ({
        id: r.id, receipt: r.receipt_number, date: String(r.sold_at).slice(0, 10), customerId: r.customer_id, customer: customers.find(c => c.id === r.customer_id)?.name || 'Walk-in',
        items: items.filter(i => i.sale_id === r.id).map((i): SaleItem => ({ productId: i.product_id, name: i.product_name_snapshot, qty: Number(i.quantity), price: Number(i.unit_price), cost: Number(i.unit_cost) })),
        total: Number(r.total), paid: Number(r.amount_paid), method: r.payment_method || 'Cash', status: r.status,
      }));
      const expenses: Expense[] = (ok(ex) as any[]).map(e => ({ id: e.id, title: e.title, category: e.category, amount: Number(e.amount), date: e.expense_date }));
      return { business: toBusiness(ok(bz)), products, customers, sales, expenses };
    },
    async addProduct(p) {
      const row = ok(await sb().from('products').insert({ business_id: id, name: p.name, sku: skuFor(p.name), cost_price: p.cost, selling_price: p.price, quantity_on_hand: 0, reorder_level: p.reorder, track_stock: p.stock !== null }).select('id').single()) as any;
      if (p.stock) ok(await sb().rpc('adjust_stock', { p_product_id: row.id, p_change: p.stock, p_type: 'opening', p_reason: 'Opening stock' }));
    },
    async removeProduct(pid) { ok(await sb().from('products').update({ is_active: false }).eq('id', pid).eq('business_id', id)); },
    async adjustStock(pid, change, type, reason) { ok(await sb().rpc('adjust_stock', { p_product_id: pid, p_change: change, p_type: type, p_reason: reason || null })); },
    async addExpense(e) { const u = (await sb().auth.getUser()).data.user; ok(await sb().from('expenses').insert({ business_id: id, title: e.title, category: e.category, amount: e.amount, expense_date: e.date, recorded_by: u?.id })); },
    async addCustomer(c) { ok(await sb().from('customers').insert({ business_id: id, name: c.name, phone: c.phone || null })); },
    async sell(i) {
      const no = receiptNo();
      ok(await sb().rpc('create_sale', { p_business_id: id, p_receipt_number: no, p_items: i.items.map(x => ({ product_id: x.productId, quantity: x.qty })), p_customer_id: i.customerId, p_amount_paid: i.paid, p_payment_method: i.method, p_discount: 0, p_tax: 0 }));
      return no;
    },
    async pay(saleId, amount, method) { ok(await sb().rpc('record_payment', { p_sale_id: saleId, p_amount: amount, p_method: method })); },
    async updateBusiness(p) { ok(await sb().from('businesses').update({ name: p.name, phone: p.phone || null }).eq('id', id)); },
  };
}

/* ---------------- Local demo (browser only) ---------------- */
const LK = 't-biz-local-v2';
const read = (): Data | null => { try { return JSON.parse(localStorage.getItem(LK) || 'null'); } catch { return null; } };
const write = (d: Data) => localStorage.setItem(LK, JSON.stringify(d));
export const localList = (): Business[] => { const d = read(); return d ? [d.business] : []; };
export const localReset = () => localStorage.removeItem(LK);
export function localCreate(name: string, type: Mode, phone: string, sample: boolean): Business {
  const business: Business = { id: uid(), name, type, phone, currency: 'UGX' };
  const products: Product[] = sample ? MODES[type].sample.map(([n, c, p, s, r]) => ({ id: uid(), name: n, sku: skuFor(n), cost: c, price: p, stock: s ?? 0, reorder: r, track: s !== null })) : [];
  const customers: Customer[] = sample ? [{ id: uid(), name: 'Alex Kato', phone: '+256 772 000111' }] : [];
  const sales: Sale[] = []; const expenses: Expense[] = [];
  if (sample) {
    let r = 7; const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
    for (let d = 13; d >= 0; d--) {
      for (let j = 0, k = 1 + Math.floor(rnd() * 3); j < k; j++) {
        const p = products[Math.floor(rnd() * products.length)]; const q = 1 + Math.floor(rnd() * 3);
        sales.push({ id: uid(), receipt: `TB-${14 - d}${j}`, date: dayOff(-d), customerId: null, customer: 'Walk-in', items: [{ productId: p.id, name: p.name, qty: q, price: p.price, cost: p.cost }], total: p.price * q, paid: p.price * q, method: ['Cash', 'Mobile Money', 'Card'][Math.floor(rnd() * 3)], status: 'paid' });
      }
      if (d % 7 === 0) expenses.push({ id: uid(), title: MODES[type].expenseCats[2], category: MODES[type].expenseCats[2], amount: 60000, date: dayOff(-d) });
      if (d % 3 === 0) expenses.push({ id: uid(), title: 'Transport', category: 'Transport', amount: 15000 + 5000 * Math.floor(rnd() * 3), date: dayOff(-d) });
    }
    const p = products[1];
    sales.push({ id: uid(), receipt: 'TB-ALEX', date: today(), customerId: customers[0].id, customer: 'Alex Kato', items: [{ productId: p.id, name: p.name, qty: 1, price: p.price, cost: p.cost }], total: p.price, paid: Math.round(p.price * 0.6), method: 'Mobile Money', status: 'partial' });
  }
  const db: Data = { business, products, customers, sales: sales.reverse(), expenses };
  write(db); return business;
}
export function localBackend(): Backend {
  const mut = async (f: (d: Data) => void) => { const d = read()!; f(d); write(d); };
  return {
    kind: 'local',
    async load() { return read()!; },
    addProduct: p => mut(d => { d.products.unshift({ id: uid(), name: p.name, sku: skuFor(p.name), cost: p.cost, price: p.price, stock: p.stock ?? 0, reorder: p.reorder, track: p.stock !== null }); }),
    removeProduct: pid => mut(d => { d.products = d.products.filter(p => p.id !== pid); }),
    adjustStock: (pid, change) => mut(d => { const p = d.products.find(x => x.id === pid); if (!p || !p.track) throw new Error('This item does not track stock'); if (p.stock + change < 0) throw new Error('Stock cannot go below zero'); p.stock += change; }),
    addExpense: e => mut(d => { d.expenses.unshift({ id: uid(), ...e }); }),
    addCustomer: c => mut(d => { d.customers.push({ id: uid(), ...c }); }),
    async sell(i) {
      const no = receiptNo();
      await mut(d => {
        const items: SaleItem[] = i.items.map(x => { const p = d.products.find(y => y.id === x.productId); if (!p) throw new Error('Item not found'); if (p.track && p.stock < x.qty) throw new Error(`Not enough stock for ${p.name}`); return { productId: p.id, name: p.name, qty: x.qty, price: p.price, cost: p.cost }; });
        const total = sum(items, t => t.price * t.qty);
        if (i.paid > total) throw new Error('Payment exceeds the sale total');
        if (!i.customerId && i.paid < total) throw new Error('Choose a customer for credit or part-paid sales');
        items.forEach(t => { const p = d.products.find(y => y.id === t.productId)!; if (p.track) p.stock -= t.qty; });
        d.sales.unshift({ id: uid(), receipt: no, date: today(), customerId: i.customerId, customer: d.customers.find(c => c.id === i.customerId)?.name || 'Walk-in', items, total, paid: i.paid, method: i.method, status: i.paid >= total ? 'paid' : i.paid > 0 ? 'partial' : 'unpaid' });
      });
      return no;
    },
    pay: (saleId, amount) => mut(d => { const s = d.sales.find(x => x.id === saleId); if (!s) throw new Error('Sale not found'); if (amount <= 0 || s.paid + amount > s.total) throw new Error('Invalid payment amount'); s.paid += amount; s.status = s.paid >= s.total ? 'paid' : 'partial'; }),
    updateBusiness: p => mut(d => { d.business.name = p.name; d.business.phone = p.phone; }),
  };
}
