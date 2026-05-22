import { LockedAnalyticsSection } from "@/components/analytics/locked-analytics-section";

const sectionHeading =
  "text-[13px] font-medium uppercase tracking-[0.06em] text-[#9E9B92]";

export function AnalyticsExternalPlaceholders() {
  return (
    <div className="border-t border-[#E5E3DC] px-10 pb-14 pt-10 dark:border-[#333331]">
      <section className="space-y-10">
        <h2 className={sectionHeading}>External intelligence</h2>

        <div className="space-y-12">
          <LockedAnalyticsSection
            title="Vendor Catalog Intelligence"
            description="Upload catalogs from Quoizel, Hinkley, Kichler and more — Ventori reads them and tells you what's worth stocking based on your store's sales pattern."
            badgeLabel="Upload a catalog to unlock"
          >
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                "Coastal brass vanity lights trending in your region",
                "Matte black path lighting — velocity up vs last quarter",
                "Statement crystal clusters showing early adoption",
              ].map((line) => (
                <div
                  key={line}
                  className="rounded-[10px] border border-[#E5E3DC] bg-[#FAFAF8] px-4 py-3 text-[12px] leading-[1.45] text-[#6B6960] dark:border-[#333331] dark:bg-[#1C1C1A] dark:text-[#9E9B92]"
                >
                  {line}
                </div>
              ))}
            </div>
          </LockedAnalyticsSection>

          <LockedAnalyticsSection
            title="Lighting Industry Trends"
            description="Real-time intelligence on what styles, finishes, and fixtures are gaining momentum across the industry — cross-referenced with your inventory."
            badgeLabel="Coming soon"
          >
            <div className="flex flex-wrap gap-2">
              {[
                "Curved brass fixtures ↑",
                "Japandi pendants ↑",
                "Maximalist crystal ↑",
              ].map((label) => (
                <span
                  key={label}
                  className="rounded-full border border-[#E5E3DC] bg-[#F7F6F3] px-3 py-1.5 text-[12px] text-[#6B6960] dark:border-[#333331] dark:bg-[#1C1C1A] dark:text-[#9E9B92]"
                >
                  {label}
                </span>
              ))}
            </div>
          </LockedAnalyticsSection>

          <LockedAnalyticsSection
            title="Trade Show Assistant"
            description="Before your next show, Ventori analyzes your sales gaps and tells you exactly which product categories to explore — so you walk in with a plan, not a guess."
            badgeLabel="Coming soon"
          >
            <ul className="space-y-2 text-[13px] text-[#6B6960] dark:text-[#9E9B92]">
              <li className="flex items-center gap-2">
                <span className="size-4 rounded border border-[#E5E3DC] bg-[#FFFFFF] dark:border-[#333331] dark:bg-[#262624]" />
                Review coastal brass gaps vs competitors
              </li>
              <li className="flex items-center gap-2">
                <span className="size-4 rounded border border-[#E5E3DC] bg-[#FFFFFF] dark:border-[#333331] dark:bg-[#262624]" />
                Prioritize outdoor lanterns with warm LED
              </li>
              <li className="flex items-center gap-2">
                <span className="size-4 rounded border border-[#E5E3DC] bg-[#FFFFFF] dark:border-[#333331] dark:bg-[#262624]" />
                Schedule vendor meetings for crystal dining lines
              </li>
            </ul>
          </LockedAnalyticsSection>

          <LockedAnalyticsSection
            title="Vendor Performance"
            description="Track which vendors deliver on time, which have the best margins, and which products from each brand perform best in your store."
            badgeLabel="Coming soon"
          >
            <div className="space-y-2">
              {[
                { vendor: "Quoizel", fill: "92%", margin: "38%" },
                { vendor: "Hinkley", fill: "88%", margin: "41%" },
                { vendor: "Kichler", fill: "95%", margin: "36%" },
              ].map((row) => (
                <div
                  key={row.vendor}
                  className="flex items-center justify-between gap-4 rounded-[8px] border border-[#E5E3DC] bg-[#FAFAF8] px-4 py-2.5 text-[12px] text-[#6B6960] dark:border-[#333331] dark:bg-[#1C1C1A] dark:text-[#9E9B92]"
                >
                  <span className="font-medium text-[#1A1915] dark:text-[#F1EFE8]">
                    {row.vendor}
                  </span>
                  <span className="tabular-nums">
                    On-time {row.fill} · Margin {row.margin}
                  </span>
                </div>
              ))}
            </div>
          </LockedAnalyticsSection>
        </div>
      </section>
    </div>
  );
}
