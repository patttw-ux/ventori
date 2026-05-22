/**
 * SKU prefix → showroom collection bucket for analytics (orders + breakdown).
 */

export type SkuCollectionBucketId =
  | "1089"
  | "1800"
  | "2800"
  | "8000"
  | "SP"
  | "FR"
  | "other";

export type SkuCollectionInfo = {
  bucketId: SkuCollectionBucketId;
  displayName: string;
};

const PREFIX_ORDER: readonly { prefix: string; id: SkuCollectionBucketId; name: string }[] =
  [
    { prefix: "1089-", id: "1089", name: "1089 Collection" },
    { prefix: "1800-", id: "1800", name: "1800 Collection" },
    { prefix: "2800-", id: "2800", name: "2800 Collection" },
    { prefix: "8000-", id: "8000", name: "8000 Collection" },
    { prefix: "SP-", id: "SP", name: "SP Collection" },
    { prefix: "FR-", id: "FR", name: "FR Collection" },
  ] as const;

export function skuToCollection(sku: string): SkuCollectionInfo {
  const trimmed = sku.trim();
  for (const { prefix, id, name } of PREFIX_ORDER) {
    if (trimmed.startsWith(prefix)) {
      return { bucketId: id, displayName: name };
    }
  }
  return { bucketId: "other", displayName: "Other / Parts" };
}
