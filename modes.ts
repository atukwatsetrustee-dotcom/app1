import type { Mode } from '../types';
export type SampleItem = [string, number, number, number | null, number]; // name, cost, price, stock (null = service), reorder
export const MODES: Record<Mode, { label: string; noun: string; plural: string; blurb: string; expenseCats: string[]; methods: string[]; sample: SampleItem[] }> = {
  retail: { label: 'Retail shop', noun: 'Product', plural: 'Products', blurb: 'Clothes, groceries, hardware, general goods', expenseCats: ['Rent', 'Utilities', 'Transport', 'Salaries', 'Stock purchase', 'Marketing', 'Other'], methods: ['Cash', 'Mobile Money', 'Card', 'Credit'],
    sample: [['Classic T-Shirt', 18000, 30000, 42, 10], ['Slim Fit Trousers', 32000, 50000, 18, 8], ['Leather Belt', 12000, 22000, 6, 10], ['Canvas Sneakers', 45000, 75000, 24, 5], ['Baseball Cap', 9000, 16000, 3, 8]] },
  restaurant: { label: 'Restaurant / café', noun: 'Menu item', plural: 'Menu items', blurb: 'Food and drink with food-cost tracking', expenseCats: ['Ingredients', 'Rent', 'Utilities', 'Gas / charcoal', 'Salaries', 'Transport', 'Other'], methods: ['Cash', 'Mobile Money', 'Card', 'Credit'],
    sample: [['Chicken & Rice', 6000, 15000, 30, 8], ['Beef Stew', 7000, 16000, 25, 8], ['Chapati (2)', 800, 2000, 60, 15], ['Fresh Juice', 1500, 4000, 40, 10], ['Tea / Coffee', 500, 2000, 80, 20]] },
  salon: { label: 'Salon / services', noun: 'Service', plural: 'Services', blurb: 'Services plus a few retail products', expenseCats: ['Rent', 'Utilities', 'Supplies', 'Salaries', 'Marketing', 'Equipment', 'Other'], methods: ['Cash', 'Mobile Money', 'Card', 'Credit'],
    sample: [['Haircut', 2000, 15000, null, 0], ['Braiding', 8000, 60000, null, 0], ['Manicure', 3000, 20000, null, 0], ['Hair Treatment', 10000, 45000, null, 0], ['Shampoo (retail)', 6000, 12000, 12, 4]] },
  electronics: { label: 'Electronics shop', noun: 'Product', plural: 'Products', blurb: 'Phones, accessories and repairs', expenseCats: ['Rent', 'Utilities', 'Stock purchase', 'Repairs', 'Transport', 'Salaries', 'Other'], methods: ['Cash', 'Mobile Money', 'Card', 'Credit'],
    sample: [['Phone Charger', 5000, 12000, 30, 8], ['Earphones', 7000, 15000, 5, 8], ['Power Bank 10k', 35000, 55000, 14, 5], ['Smartphone A1', 320000, 420000, 6, 3], ['Phone Case', 3000, 10000, 40, 10]] },
  wholesale: { label: 'Wholesale / distribution', noun: 'Product', plural: 'Products', blurb: 'Bulk selling with customer credit', expenseCats: ['Rent', 'Transport', 'Fuel', 'Salaries', 'Utilities', 'Loading', 'Other'], methods: ['Cash', 'Mobile Money', 'Bank transfer', 'Credit'],
    sample: [['Sugar 50kg bag', 165000, 185000, 40, 10], ['Rice 25kg bag', 88000, 99000, 55, 12], ['Cooking oil 20L', 82000, 92000, 20, 6], ['Soap carton', 48000, 56000, 30, 8], ['Maize flour 25kg', 52000, 59000, 8, 10]] },
};
