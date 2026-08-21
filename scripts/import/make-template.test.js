// 验证 产品录入模板.xlsx 结构：跑法 npm test（或 node --test）
// 前提：先跑一次 node make-template.js 产出 xlsx
import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE = path.join(__dirname, "产品录入模板.xlsx");

test("产品录入模板.xlsx 结构正确", async () => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(FILE);

  const sheetNames = wb.worksheets.map((ws) => ws.name);
  assert.deepEqual(sheetNames, ["产品", "填表说明", "分类对照"]);

  const wsProduct = wb.getWorksheet("产品");
  const headers = wsProduct.getRow(1).values.slice(1); // ExcelJS values[0] 是空
  assert.equal(headers.length, 12, "表头应为 12 列");
  assert.deepEqual(headers, [
    "货号",
    "名称EN",
    "名称ZH",
    "分类",
    "成分",
    "克重gsm",
    "幅宽cm",
    "功能标签",
    "应用场景",
    "MOQ",
    "图片文件名",
    "描述EN",
  ]);

  // 示例数据 3 行（第 2~4 行）——数据验证下拉铺到了 500 行，rowCount 不能直接用，按货号列非空计数
  let dataRowCount = 0;
  for (let r = 2; r <= wsProduct.rowCount; r++) {
    if (wsProduct.getCell(`A${r}`).value) dataRowCount++;
  }
  assert.equal(dataRowCount, 3, "产品 Sheet 应有 3 行示例数据");

  const wsCat = wb.getWorksheet("分类对照");
  const catRowCount = wsCat.rowCount - 1;
  assert.equal(catRowCount, 15, "分类对照应有 15 行");

  // 示例行的分类值必须真的在分类对照表里
  const validCats = new Set();
  for (let r = 2; r <= wsCat.rowCount; r++) {
    const v = wsCat.getCell(`A${r}`).value;
    if (v) validCats.add(v);
  }
  for (let r = 2; r <= 4; r++) {
    const cat = wsProduct.getCell(`D${r}`).value;
    assert.ok(validCats.has(cat), `示例行第 ${r} 行的分类「${cat}」应在分类对照表里`);
  }

  const wsNote = wb.getWorksheet("填表说明");
  assert.ok(wsNote.rowCount > 0, "填表说明应有内容");
});
