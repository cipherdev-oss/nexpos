import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

// Use the app's TypeScript loader without starting an HTTP server or Firebase.
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());
const { summarizeSales } = await vite.ssrLoadModule('/src/lib/salesSummary.ts');
const { filterPOSProducts, findScannedProduct } = await vite.ssrLoadModule('/src/lib/catalogSearch.ts');

test('recorded revenue, line margins, and daily totals remain distinct', () => {
  const timestamp = { toDate: () => new Date(2026, 11, 1, 12) };
  const coffee = { productId: 'beans', name: 'Beans', quantity: 2, price: 10, cost: 4, total: 20 };
  const sales = [
    { items: [coffee], total: 19.8, paymentMethod: 'cash', createdAt: timestamp },
    { items: [{ ...coffee, quantity: 1, total: 10 }], total: 11, paymentMethod: 'card', createdAt: timestamp },
    { items: [{ productId: 'old', name: 'Old item', price: 3, quantity: 1, total: 3 }], total: 3, paymentMethod: 'voucher', createdAt: null },
  ];
  const summary = summarizeSales(sales);
  assert.equal(summary.revenue, 33.8);
  assert.equal(summary.cost, 12);
  assert.equal(summary.itemProfit, 21);
  assert.deepEqual(summary.byDay.get('2026-12-01'), { total: 30.8, profit: 18 });
  assert.equal(summary.byDay.size, 1);
  assert.deepEqual(summary.products[0], { productId: 'beans', name: 'Beans', quantity: 3, total: 30, profit: 18 });
  assert.deepEqual(Object.fromEntries(summary.payments), { cash: 1, card: 1, voucher: 1 });
});

test('empty reporting periods retain zero-count payment categories', () => {
  const summary = summarizeSales([]);
  assert.deepEqual(summary.products, []);
  assert.equal(summary.byDay.size, 0);
  assert.equal(summary.revenue, 0);
  assert.deepEqual(Object.fromEntries(summary.payments), { cash: 0, card: 0 });
});

test('legacy sale totals are added numerically and do not invalidate a chart day', () => {
  const sale = { items: [], paymentMethod: 'cash', createdAt: { toDate: () => new Date(2026, 0, 1, 12) } };
  const summary = summarizeSales(['4.50', 3, undefined].map(total => ({ ...sale, total })));
  assert.equal(summary.revenue, 7.5);
  assert.equal(summary.byDay.get('2026-01-01').total, 7.5);
});

const old = { name: 'Coffee cup', category: 'Accessories' };
const bag = { name: 'Bag', category: 'Supplies', sku: '00123' };
const roast = { name: 'Medium roast', sku: 'BN-M', barcode: '00123' };
const beans = { name: 'Beans', category: 'Coffee', hasVariants: true, variants: [roast] };
const catalog = [old, bag, beans];

test('catalog filtering keeps records with missing identifiers and respects category', () => {
  assert.deepEqual(filterPOSProducts(catalog, 'all', ''), catalog);
  assert.deepEqual(filterPOSProducts(catalog, 'Coffee', 'ROAST'), [beans]);
  assert.deepEqual(filterPOSProducts(catalog, 'Accessories', '00123'), []);
  assert.deepEqual(filterPOSProducts(catalog, 'all', 'bn-m'), [beans]);
  assert.deepEqual(filterPOSProducts(catalog, 'all', 'cup'), [old]);
});

test('scanner prioritizes exact variant codes and preserves leading zeros', () => {
  assert.deepEqual(findScannedProduct(catalog, ' 00123 '), { product: beans, variant: roast });
  assert.deepEqual(findScannedProduct(catalog, 'bn-m'), { product: beans, variant: roast });
  assert.deepEqual(findScannedProduct([old, bag], '00123'), { product: bag });
  assert.equal(findScannedProduct(catalog, '123'), undefined);
  assert.equal(findScannedProduct(catalog, '   '), undefined);
});
