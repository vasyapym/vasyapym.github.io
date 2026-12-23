import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("the project and fallback point to one static two-market price sheet", () => {
  const project = readFileSync(new URL("./project.ts", import.meta.url), "utf8");
  const fallback = readFileSync(new URL("./web/GpuPriceLedgerPage.tsx", import.meta.url), "utf8");
  assert.match(project, /export const sheetHref = "\/gpu-price-ledger\/";/);
  assert.match(project, /staticHref: sheetHref/);
  assert.match(project, /United States · Moscow/);
  assert.match(project, /one sheet, two markets/);
  assert.match(project, /exact part number, with direct links to each store/);
  assert.match(project, /Find a card\. Follow its price to the store\./);
  assert.match(fallback, /href=\{sheetHref\}/);
  assert.match(fallback, /Open the US and Moscow GPU price sheet/);
  assert.doesNotMatch(project + fallback, /two stores|the Moscow price sheet|across Moscow stores/);
  assert.doesNotMatch(fallback, /fetch\(|useEffect|useState|\$[0-9]|₽/);
});
