# GPU Price Ledger — backlog (retired 2026-12-23)

Retired from the portfolio catalogue (main page and realm/deep mode) at the owner's request. The static sheet stays available only by direct link at `/gpu-price-ledger/` (`portfolio/shell/public/gpu-price-ledger/index.html`); nothing in the catalogue links to it.

To reactivate:
1. Move this `gpu-price-ledger/` folder back to `portfolio/projects/gpu-price-ledger/`.
2. Move `GpuCenterMark.tsx` back to `portfolio/shell/src/shell/`, restore its import and `gpu:` entries in `ProjectArtwork.tsx` (`CENTER_MARKS` and `INCUMBENT_MARKS`), and restore `"gpu"` in `ProjectCenter` (`portfolio/contracts/project-presentation.ts`).
3. Keep the `.project-artwork-center.center-gpu` rules in `portfolio/shell/src/styles.css`.
4. Run portfolio typecheck and `presentation.test.mjs`.
