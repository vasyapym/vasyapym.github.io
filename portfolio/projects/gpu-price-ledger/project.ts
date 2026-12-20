import type { ProjectModule } from "../../contracts/project-module";

export const sheetHref = "/gpu-price-ledger/";

const gpuPriceLedger: ProjectModule = {
  id: "gpu-price-ledger",
  title: "GPU Price Ledger",
  tag: "tool",
  eyebrow: "Moscow · graphics card prices",
  description: "Selected graphics cards, compared across Moscow stores.",
  technologies: ["TypeScript", "PostgreSQL"],
  status: "in-progress",
  accent: "amber",
  staticHref: sheetHref,
  presentation: {
    className: "presentation-gpu-price-ledger",
    motion: "stack",
    centerLabel: "GPU",
    centerMark: "gpu",
    note: "the Moscow price sheet",
    motionLabel: "two fans, one board",
    instruction: "Compare the same graphics card across two stores.",
    parts: [],
  },
  loadPage: () => import("./web/GpuPriceLedgerPage"),
};

export default gpuPriceLedger;
