import { format } from 'date-fns';
import type { Sale } from './firebase';

interface ProductSales {
  productId: string;
  name: string;
  quantity: number;
  total: number;
  profit: number;
}

export function summarizeSales(sales: Sale[]) {
  const byProduct = new Map<string, ProductSales>();
  const byDay = new Map<string, { total: number; profit: number }>();
  const payments = new Map([['cash', 0], ['card', 0]]);
  let revenue = 0;
  let cost = 0;
  let itemProfit = 0;

  for (const sale of sales) {
    const amount = Number(sale.total);
    const total = Number.isFinite(amount) ? amount : 0;
    revenue += total;
    payments.set(sale.paymentMethod, (payments.get(sale.paymentMethod) ?? 0) + 1);
    let saleProfit = 0;
    for (const item of sale.items) {
      const unitCost = item.cost || 0;
      const profit = (item.price - unitCost) * item.quantity;
      const product = byProduct.get(item.productId) ?? {
        productId: item.productId, name: item.name, quantity: 0, total: 0, profit: 0,
      };
      product.quantity += item.quantity;
      product.total += item.total;
      product.profit += profit;
      byProduct.set(item.productId, product);
      cost += unitCost * item.quantity;
      saleProfit += profit;
    }
    itemProfit += saleProfit;
    if (sale.createdAt?.toDate) {
      const key = format(sale.createdAt.toDate(), 'yyyy-MM-dd');
      const day = byDay.get(key) ?? { total: 0, profit: 0 };
      day.total += total;
      day.profit += saleProfit;
      byDay.set(key, day);
    }
  }

  return { products: [...byProduct.values()], byDay, payments, revenue, cost, itemProfit };
}
