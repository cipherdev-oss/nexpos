import type { Product, ProductVariant } from './firebase';

export function filterPOSProducts(products: Product[], category: string, search: string) {
  const query = search.trim();
  const term = query.toLowerCase();
  return products.filter(product => {
    if (category !== 'all' && product.category !== category) return false;
    if (!term || product.name.toLowerCase().includes(term) ||
        product.sku?.toLowerCase().includes(term) || product.barcode === query) return true;
    return product.hasVariants && product.variants?.some(variant =>
      variant.name?.toLowerCase().includes(term) || variant.sku?.toLowerCase().includes(term) || variant.barcode === query
    );
  });
}

export function findScannedProduct(products: Product[], search: string): { product: Product; variant?: ProductVariant } | undefined {
  const query = search.trim();
  if (!query) return;
  const term = query.toLowerCase();
  const matches = (item: Product | ProductVariant) => item.barcode === query || item.sku?.toLowerCase() === term;
  // A variant barcode takes precedence even if an earlier parent shares the code.
  for (const product of products) {
    const variant = product.hasVariants && product.variants?.find(matches);
    if (variant) return { product, variant };
  }
  const product = products.find(matches);
  if (product) return { product };
}
