import { sheetHref } from "../project";

export default function GpuPriceLedgerPage() {
  return (
    <div className="section-shell gpu-sheet-entry">
      <a href={sheetHref}>
        Open the US and Moscow GPU price sheet <span aria-hidden="true">→</span>
      </a>
    </div>
  );
}
