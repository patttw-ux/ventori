import { CatalogUpload } from "@/components/inventory/catalog-upload";
import { NeedsAttentionSection } from "@/components/inventory/needs-attention-section";
import { ProductCatalogSection } from "@/components/inventory/product-catalog-section";
import { DashboardHomeError } from "@/components/dashboard/dashboard-home-error";
import { loadInventoryCatalogData } from "@/lib/inventory/server-data";

export async function InventoryAttentionSlot() {
  const data = await loadInventoryCatalogData();
  if (!data.ok || data.productCount === 0) {
    return null;
  }
  return <NeedsAttentionSection items={data.attentionItems} />;
}

export async function InventoryCatalogSlot() {
  const data = await loadInventoryCatalogData();
  if (!data.ok || data.productCount === 0) {
    return null;
  }
  return (
    <ProductCatalogSection
      rows={data.catalogRows}
      productCount={data.productCount}
      attentionItems={data.attentionItems}
    />
  );
}

export async function InventoryGateSlot() {
  const data = await loadInventoryCatalogData();

  if (!data.ok) {
    return <DashboardHomeError reason={data.reason} message={data.message} />;
  }

  if (data.productCount === 0) {
    return (
      <div className="flex-1 space-y-8 px-10 py-10">
        <p className="text-center text-[15px] font-normal leading-relaxed text-[#6B6960]">
          Import your first sales report to populate your catalog
        </p>
        <CatalogUpload storeId={data.storeId} embedded />
      </div>
    );
  }

  return (
    <div className="mx-10 mt-12 border-t border-[#E5E3DC] pt-10 pb-10">
      <h2 className="text-[13px] font-medium uppercase tracking-[0.06em] text-[#9E9B92]">
        Import sales data
      </h2>
      <p className="mt-1 max-w-2xl text-[14px] font-normal leading-relaxed text-[#6B6960]">
        Upload a QuickBooks export to update your catalog and generate purchase order recommendations
      </p>
      <div className="mt-6">
        <CatalogUpload storeId={data.storeId} embedded />
      </div>
    </div>
  );
}
