import type { ProjectModule } from "../../contracts/project-module";

export const sheetHref = "/gpu-price-ledger/";

const gpuPriceLedger: ProjectModule = {
  id: "gpu-price-ledger",
  title: "GPU Price Ledger",
  tag: "tool",
  eyebrow: "United States · Moscow",
  description: "Compare graphics card prices by exact part number, with direct links to each store.",
  technologies: ["TypeScript", "PostgreSQL"],
  status: "in-progress",
  accent: "amber",
  staticHref: sheetHref,
  presentation: {
    className: "presentation-gpu-price-ledger",
    motion: "stack",
    centerLabel: "GPU",
    centerMark: "gpu",
    note: "one sheet, two markets",
    motionLabel: "two fans, one board",
    instruction: "Find a card. Follow its price to the store.",
    parts: [],
  },
  loadPage: () => import("./web/GpuPriceLedgerPage"),
};

export default gpuPriceLedger;
