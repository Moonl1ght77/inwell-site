// 生成「产品录入模板.xlsx」——给不懂技术的客户/Joe 填 170+ 款产品用。
// 跑法：node scripts/import/make-template.js
import ExcelJS from "exceljs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_PATH = path.join(__dirname, "产品录入模板.xlsx");

const PRODUCT_HEADERS = [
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
];

// 15 个分类：中文分类名 → 内部标签（顺序照任务给定）
const CATEGORIES = [
  ["运动休闲套装面料", "cat:sport-set"],
  ["商务休闲polo系列", "cat:polo"],
  ["T恤面料", "cat:tshirt"],
  ["瑜伽面料", "cat:yoga"],
  ["泳装面料", "cat:swim"],
  ["防晒面料", "cat:sun-protect"],
  ["美体面料", "cat:body-shape"],
  ["功能性面料", "cat:functional"],
  ["保暖套装面料", "cat:warm-set"],
  ["保暖内衣面料", "cat:thermal"],
  ["床上用品系列", "cat:bedding"],
  ["运动系列", "cat:sport"],
  ["商务防晒系列", "cat:biz-sun"],
  ["商务系列", "cat:business"],
  ["印花系列", "cat:print"],
];

const FUNCTION_TAGS = ["速干", "四面弹", "防晒", "透气", "保暖", "吸湿排汗", "抗菌", "凉感"];

// 3 行示例（面料行业风格）
const SAMPLE_ROWS = [
  {
    货号: "IW-8021",
    名称EN: "AeroFlex Knit",
    名称ZH: "轻速干针织面料",
    分类: "运动休闲套装面料",
    成分: "80% Nylon 20% Spandex",
    克重gsm: 220,
    幅宽cm: 150,
    功能标签: "速干,四面弹,吸湿排汗",
    应用场景: "运动套装、瑜伽裤",
    MOQ: 300,
    图片文件名: "IW-8021-1.jpg;IW-8021-2.jpg",
    描述EN: "Lightweight quick-dry knit with excellent 4-way stretch, ideal for active sportswear sets.",
  },
  {
    货号: "IW-3312",
    名称EN: "SunGuard Pique",
    名称ZH: "防晒珠地布",
    分类: "商务防晒系列",
    成分: "95% Polyester 5% Spandex",
    克重gsm: 180,
    幅宽cm: 155,
    功能标签: "防晒,透气,抗菌",
    应用场景: "商务防晒外套、Polo衫",
    MOQ: 500,
    图片文件名: "IW-3312-1.jpg",
    描述EN: "UPF50+ pique fabric combining sun protection with breathable comfort for business-casual wear.",
  },
  {
    货号: "IW-5507",
    名称EN: "ThermaCore Fleece",
    名称ZH: "保暖抓绒内衬布",
    分类: "保暖内衣面料",
    成分: "100% Polyester",
    克重gsm: 320,
    幅宽cm: 160,
    功能标签: "保暖,透气",
    应用场景: "保暖内衣、冬季套装内衬",
    MOQ: 300,
    图片文件名: "IW-5507-1.jpg;IW-5507-2.jpg;IW-5507-3.jpg",
    描述EN: "Brushed fleece fabric offering superior warmth retention with a soft, breathable hand feel.",
  },
];

async function main() {
  const wb = new ExcelJS.Workbook();
  wb.creator = "InWELL";
  wb.created = new Date();

  // ---- Sheet1 产品 ----
  const wsProduct = wb.addWorksheet("产品");
  wsProduct.columns = PRODUCT_HEADERS.map((h) => ({ header: h, key: h, width: 20 }));
  const headerRow = wsProduct.getRow(1);
  headerRow.font = { bold: true };
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFDCE6F1" },
    };
  });

  for (const row of SAMPLE_ROWS) {
    wsProduct.addRow(row);
  }

  // 分类列数据验证下拉，引用 Sheet3 的中文分类名列（B2:B16 见下方 Sheet3 布局）
  const catColLetter = "D"; // 分类是第 4 列
  for (let r = 2; r <= 500; r++) {
    wsProduct.getCell(`${catColLetter}${r}`).dataValidation = {
      type: "list",
      allowBlank: false,
      formulae: ["分类对照!$A$2:$A$16"],
      showErrorMessage: true,
      errorTitle: "分类不在列表内",
      error: "请从下拉列表选择一个分类（对应 Sheet3 分类对照 的中文分类名）",
    };
  }

  // ---- Sheet2 填表说明 ----
  const wsNote = wb.addWorksheet("填表说明");
  wsNote.columns = [{ width: 100 }];
  const noteLines = [
    "填表说明",
    "",
    "1. 【分类】列只能填「分类对照」Sheet 里的中文分类名（已做下拉，点单元格右侧箭头选择即可）。",
    "",
    `2. 【功能标签】用中文逗号或英文逗号分隔，可选值（可多选）：${FUNCTION_TAGS.join("、")}。`,
    "   例：速干,四面弹,防晒",
    "",
    "3. 【图片文件名】填实际图片文件名（含后缀，如 IW-8021-1.jpg），多张图用分号 ; 分隔。",
    "   所有图片统一放一个文件夹，和这份 Excel 一起发回。",
    "",
    "4. 【货号】必填且不能重复，以后会变成网址的一部分，只能用字母、数字和连字符「-」，不能用中文、空格、下划线。",
    "   例：IW-8021（正确），IW 8021 / 货号1号（错误）",
    "",
    "5. 【名称EN】【分类】【成分】【克重gsm】这 4 列必填，其余列可以先留空，后续再补。",
    "",
    "6. 有拿不准的地方直接标红或写在旁边留白列，不用自己瞎猜。",
    "",
    "7. 【应用场景】多个值用逗号分隔，建议填英文（英文站直接显示）。",
  ];
  noteLines.forEach((line, i) => {
    const cell = wsNote.getCell(`A${i + 1}`);
    cell.value = line;
    if (i === 0) cell.font = { bold: true, size: 14 };
  });

  // ---- Sheet3 分类对照 ----
  const wsCat = wb.addWorksheet("分类对照");
  wsCat.columns = [
    { header: "中文分类名", key: "zh", width: 24 },
    { header: "内部标签", key: "tag", width: 24 },
  ];
  const catHeaderRow = wsCat.getRow(1);
  catHeaderRow.font = { bold: true };
  catHeaderRow.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFDCE6F1" },
    };
  });
  for (const [zh, tag] of CATEGORIES) {
    wsCat.addRow({ zh, tag });
  }

  await wb.xlsx.writeFile(OUT_PATH);
  console.log(`已生成: ${OUT_PATH}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
