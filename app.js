const DB_NAME = "cross_border_cost_db";
const DB_VERSION = 1;
const RECORD_STORE = "records";
const SETTINGS_STORE = "settings";
const SETTINGS_KEY = "current";

const DEFAULT_SETTINGS = {
  exchangeRate: 7.2,
  domesticVolumeRate: 220,
  firstMileRate: 18,
  afterSalesRate: 0.12,
  usdIncrement: 0.1,
};

const TARGET_FIELDS = [
  { key: "productName", label: "产品名", aliases: ["产品名", "产品名称", "product", "product name", "name"] },
  { key: "sku", label: "SKU", aliases: ["sku", "货号", "商品编码"] },
  { key: "supplier", label: "供应商", aliases: ["供应商", "supplier", "供应商名称"] },
  { key: "purchaseRmb", label: "采购价 RMB", aliases: ["采购价", "采购价rmb", "采购成本", "purchase", "purchase rmb"] },
  { key: "lengthCm", label: "包装长 cm", aliases: ["包装长", "长", "长度", "length", "length cm"] },
  { key: "widthCm", label: "包装宽 cm", aliases: ["包装宽", "宽", "宽度", "width", "width cm"] },
  { key: "heightCm", label: "包装高 cm", aliases: ["包装高", "高", "高度", "height", "height cm"] },
  { key: "weightG", label: "单件重量 g", aliases: ["单件重量", "重量", "重量g", "weight", "weight g"] },
  { key: "domesticRmb", label: "国内运费 RMB", aliases: ["国内运费", "国内运费rmb", "domestic shipping"] },
  { key: "firstMileRmb", label: "头程 RMB", aliases: ["头程", "头程rmb", "first mile"] },
  { key: "overseasFeeUsd", label: "海外仓操作/上架费 USD", aliases: ["海外仓操作/上架费", "海外仓操作费", "上架费", "overseas fee"] },
  { key: "lastMileUsd", label: "尾程费 USD", aliases: ["尾程费", "尾程", "last mile"] },
  { key: "afterSalesUsd", label: "售后预留成本 USD", aliases: ["售后预留成本usd", "售后成本usd", "after sales usd"] },
  { key: "afterSalesRate", label: "售后预留率", aliases: ["售后预留率", "售后率", "after sales rate"] },
  { key: "afterSalesRmb", label: "售后预留成本 RMB", aliases: ["售后预留成本", "售后成本", "after sales cost"] },
  { key: "rmbTotal", label: "人民币成本总计 RMB", aliases: ["人民币成本总计", "人民币总计", "成本总计", "rmb total"] },
  { key: "historicalExchangeRate", label: "历史汇率 RMB/USD", aliases: ["历史汇率", "汇率", "人民币兑美元", "exchange rate"] },
  { key: "historicalDomesticVolumeRate", label: "历史体积单价 RMB/m³", aliases: ["历史体积单价", "国内体积单价", "体积单价", "volume rate"] },
  { key: "historicalFirstMileRate", label: "历史头程单价 RMB/kg", aliases: ["历史头程单价", "头程单价", "first mile rate"] },
  { key: "historicalAfterSalesRate", label: "历史售后预留率", aliases: ["历史售后预留率", "历史售后率"] },
  { key: "historicalUsdIncrement", label: "历史美元进位基数 USD", aliases: ["历史美元进位基数", "美元进位基数", "进位基数", "usd increment"] },
  { key: "usdCost", label: "美元成本 USD", aliases: ["美元成本", "美元总成本", "usd cost"] },
  { key: "salePriceUsd", label: "售价 USD", aliases: ["售价", "售价usd", "销售价", "sale price"] },
  { key: "profitUsd", label: "利润 USD", aliases: ["利润", "利润usd", "profit"] },
  { key: "margin", label: "利润率", aliases: ["利润率", "毛利率", "margin"] },
  { key: "createdAt", label: "记录时间", aliases: ["记录时间", "创建时间", "日期", "created at", "date"] },
];

const state = {
  db: null,
  records: [],
  settings: { ...DEFAULT_SETTINGS },
  importRows: [],
  importHeaders: [],
  importMapping: {},
  validImportRows: [],
};

const $ = (id) => document.getElementById(id);
const moneyRmb = (value) => `¥${number(value).toFixed(2)}`;
const moneyUsd = (value) => `$${number(value).toFixed(2)}`;
const number = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
const nullableNumber = (value) => value === "" || value === null || value === undefined || Number.isNaN(Number(value)) ? null : Number(value);
const safeText = (value) => value === null || value === undefined ? "" : String(value).trim();
const formatPercent = (value) => `${(number(value) * 100).toFixed(1)}%`;
const formatDate = (value) => value ? new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(value)) : "—";
const ceilToIncrement = (value, increment) => {
  const step = number(increment);
  return step > 0 ? Math.ceil((number(value) - 1e-9) / step) * step : number(value);
};

function notify(message, type = "normal") {
  const toast = $("toast");
  toast.textContent = message;
  toast.className = `toast show ${type}`;
  window.clearTimeout(notify.timer);
  notify.timer = window.setTimeout(() => { toast.className = "toast"; }, 2800);
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      const records = db.objectStoreNames.contains(RECORD_STORE) ? request.transaction.objectStore(RECORD_STORE) : db.createObjectStore(RECORD_STORE, { keyPath: "id" });
      if (!records.indexNames.contains("sku")) records.createIndex("sku", "sku", { unique: false });
      if (!records.indexNames.contains("supplier")) records.createIndex("supplier", "supplier", { unique: false });
      if (!records.indexNames.contains("createdAt")) records.createIndex("createdAt", "createdAt", { unique: false });
      if (!db.objectStoreNames.contains(SETTINGS_STORE)) db.createObjectStore(SETTINGS_STORE, { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function storeRequest(store, method, value) {
  return new Promise((resolve, reject) => {
    const request = store[method](value);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readAllRecords() {
  const tx = state.db.transaction(RECORD_STORE, "readonly");
  return storeRequest(tx.objectStore(RECORD_STORE), "getAll");
}

async function saveRecord(record) {
  const tx = state.db.transaction(RECORD_STORE, "readwrite");
  await storeRequest(tx.objectStore(RECORD_STORE), "put", record);
}

async function saveSettings() {
  const tx = state.db.transaction(SETTINGS_STORE, "readwrite");
  await storeRequest(tx.objectStore(SETTINGS_STORE), "put", { key: SETTINGS_KEY, ...state.settings });
}

async function readSettings() {
  const tx = state.db.transaction(SETTINGS_STORE, "readonly");
  const saved = await storeRequest(tx.objectStore(SETTINGS_STORE), "get", SETTINGS_KEY);
  return saved ? { ...DEFAULT_SETTINGS, ...saved } : { ...DEFAULT_SETTINGS };
}

function readCurrentSettings() {
  return {
    exchangeRate: number($("exchangeRate").value),
    domesticVolumeRate: number($("domesticVolumeRate").value),
    firstMileRate: number($("firstMileRate").value),
    afterSalesRate: number($("afterSalesRate").value) / 100,
    usdIncrement: number($("usdIncrement").value),
  };
}

function writeSettings(settings) {
  state.settings = { ...DEFAULT_SETTINGS, ...settings };
  $("exchangeRate").value = state.settings.exchangeRate;
  $("domesticVolumeRate").value = state.settings.domesticVolumeRate;
  $("firstMileRate").value = state.settings.firstMileRate;
  $("afterSalesRate").value = (state.settings.afterSalesRate * 100).toFixed(1).replace(/\.0$/, "");
  $("usdIncrement").value = state.settings.usdIncrement;
}

function readProductForm() {
  const get = (id) => $(id).value;
  return {
    productName: safeText(get("productName")),
    sku: safeText(get("sku")),
    supplier: safeText(get("supplier")),
    purchaseRmb: number(get("purchaseRmb")),
    lengthCm: number(get("lengthCm")),
    widthCm: number(get("widthCm")),
    heightCm: number(get("heightCm")),
    weightG: number(get("weightG")),
    overseasFeeUsd: number(get("overseasFeeUsd")),
    lastMileUsd: number(get("lastMileUsd")),
    salePriceUsd: number(get("salePriceUsd")),
  };
}

function calculate(product, settings) {
  const domesticRmb = product.lengthCm * product.widthCm * product.heightCm * settings.domesticVolumeRate / 1000000;
  const firstMileRmb = product.weightG / 1000 * settings.firstMileRate;
  const rmbBase = product.purchaseRmb + domesticRmb + firstMileRmb;
  const purchaseUsd = settings.exchangeRate > 0 ? product.purchaseRmb / settings.exchangeRate : 0;
  const domesticUsd = settings.exchangeRate > 0 ? domesticRmb / settings.exchangeRate : 0;
  const firstMileUsd = settings.exchangeRate > 0 ? firstMileRmb / settings.exchangeRate : 0;
  const rmbConvertedUsd = purchaseUsd + domesticUsd + firstMileUsd;
  const usdBaseBeforeAfterSales = rmbConvertedUsd + product.overseasFeeUsd;
  const afterSalesUsd = usdBaseBeforeAfterSales * settings.afterSalesRate;
  const afterSalesRmb = afterSalesUsd * settings.exchangeRate;
  const rmbTotal = rmbBase + afterSalesRmb;
  const usdFees = product.overseasFeeUsd + product.lastMileUsd;
  const rawUsdCost = usdBaseBeforeAfterSales + afterSalesUsd + product.lastMileUsd;
  const usdCost = ceilToIncrement(rawUsdCost, settings.usdIncrement);
  const profitUsd = product.salePriceUsd - usdCost;
  const margin = product.salePriceUsd > 0 ? profitUsd / product.salePriceUsd : 0;
  return { domesticRmb, domesticUsd, firstMileRmb, firstMileUsd, purchaseUsd, afterSalesUsd, afterSalesRmb, rmbBase, rmbTotal, rmbConvertedUsd, usdBaseBeforeAfterSales, usdFees, rawUsdCost, usdCost, profitUsd, margin };
}

function renderCalculation() {
  state.settings = readCurrentSettings();
  const product = readProductForm();
  const result = calculate(product, state.settings);
  $("domesticRmbOut").textContent = moneyUsd(result.domesticUsd);
  $("firstMileRmbOut").textContent = moneyUsd(result.firstMileUsd);
  $("afterSalesRmbOut").textContent = moneyUsd(result.afterSalesUsd);
  $("rmbTotalOut").textContent = moneyUsd(result.rawUsdCost);
  $("usdCostOut").textContent = moneyUsd(result.usdCost);
  $("profitOut").textContent = moneyUsd(result.profitUsd);
  $("marginOut").textContent = `利润率 ${formatPercent(result.margin)}`;
  $("rmbToUsdOut").textContent = `采购 + 国内 + 头程 RMB ÷ ${state.settings.exchangeRate.toFixed(2)} = ${moneyUsd(result.rmbConvertedUsd)}`;
  $("usdFeesOut").textContent = `${moneyUsd(result.usdFees)}（海外仓 + 尾程）`;
  return { product, settings: { ...state.settings }, result };
}

function clearProductForm() {
  document.querySelectorAll("[data-product-field]").forEach((input) => { input.value = ""; });
  renderCalculation();
}

function fillSample() {
  const sample = { productName: "可视挖耳勺 Y18", sku: "Y18-SAMPLE", supplier: "示例供应商", purchaseRmb: 35, lengthCm: 20, widthCm: 20, heightCm: 10, weightG: 400, overseasFeeUsd: 1.2, lastMileUsd: 3.5, salePriceUsd: 19.99 };
  Object.entries(sample).forEach(([key, value]) => { $(key).value = value; });
  writeSettings(DEFAULT_SETTINGS);
  renderCalculation();
  notify("样例已填入，国内运费应为 ¥0.88，头程应为 ¥7.20");
}

function makeManualRecord(calculation) {
  const { product, settings, result } = calculation;
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    batchId: `B${now.replace(/\D/g, "").slice(0, 14)}`,
    createdAt: now,
    source: "manual",
    sourceLabel: "手工录入",
    historyParamsKnown: true,
    ...product,
    domesticRmb: result.domesticRmb,
    firstMileRmb: result.firstMileRmb,
    afterSalesUsd: result.afterSalesUsd,
    afterSalesRate: settings.afterSalesRate,
    afterSalesRmb: result.afterSalesRmb,
    rmbTotal: result.rmbTotal,
    historicalExchangeRate: settings.exchangeRate,
    historicalDomesticVolumeRate: settings.domesticVolumeRate,
    historicalFirstMileRate: settings.firstMileRate,
    historicalAfterSalesRate: settings.afterSalesRate,
    historicalUsdIncrement: settings.usdIncrement,
    usdCost: result.usdCost,
    profitUsd: result.profitUsd,
    margin: result.margin,
  };
}

function renderMetricValue(value, unit = "") {
  return `${number(value).toFixed(2)}${unit}`;
}

function uniqueValues(key) {
  return [...new Set(state.records.map((record) => safeText(record[key])).filter(Boolean))].sort((a, b) => a.localeCompare(b, "zh-CN"));
}

function refreshFilters() {
  const currentSku = $("skuFilter").value;
  const currentSupplier = $("supplierFilter").value;
  const build = (id, values, current) => {
    const select = $(id);
    select.innerHTML = `<option value="">全部${id === "skuFilter" ? " SKU" : "供应商"}</option>${values.map((value) => `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`).join("")}`;
    if (values.includes(current)) select.value = current;
  };
  build("skuFilter", uniqueValues("sku"), currentSku);
  build("supplierFilter", uniqueValues("supplier"), currentSupplier);
}

function filteredRecords() {
  const query = safeText($("searchInput").value).toLowerCase();
  const sku = $("skuFilter").value;
  const supplier = $("supplierFilter").value;
  return state.records.filter((record) => {
    const haystack = [record.productName, record.sku, record.supplier].join(" ").toLowerCase();
    return (!query || haystack.includes(query)) && (!sku || record.sku === sku) && (!supplier || record.supplier === supplier);
  }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function renderRecords() {
  refreshFilters();
  const rows = filteredRecords();
  $("recordCount").textContent = state.records.length;
  $("resultSummary").textContent = `${rows.length} 条记录`;
  const body = $("recordsBody");
  if (!rows.length) {
    body.innerHTML = `<tr><td colspan="8" class="empty-state">${state.records.length ? "没有匹配的记录。" : "还没有保存记录，先在“成本计算”中保存一条。"}</td></tr>`;
    return;
  }
  body.innerHTML = rows.map((record) => {
    const unknown = !record.historyParamsKnown;
    return `<tr>
      <td class="product-cell"><strong>${escapeHtml(record.productName || "未命名产品")}</strong><span>${escapeHtml(record.sku || "无 SKU")}</span></td>
      <td>${escapeHtml(record.supplier || "—")}</td>
      <td class="money"><strong>${record.usdCost === null || record.usdCost === undefined ? "—" : moneyUsd(record.usdCost)}</strong><br><small>源采购 ${record.purchaseRmb === null || record.purchaseRmb === undefined ? "—" : moneyRmb(record.purchaseRmb)}</small></td>
      <td class="money"><strong>${record.usdCost === null || record.usdCost === undefined ? "—" : moneyUsd(record.usdCost)}</strong></td>
      <td class="money">${record.salePriceUsd === null || record.salePriceUsd === undefined ? "—" : moneyUsd(record.salePriceUsd)}<br><small>${record.profitUsd === null || record.profitUsd === undefined ? "利润 —" : `利润 ${moneyUsd(record.profitUsd)}`}</small></td>
      <td><span class="status-badge ${unknown ? "unknown" : ""}">${unknown ? "历史导入 / 参数未知" : "参数已锁定"}</span></td>
      <td>${formatDate(record.createdAt)}</td>
      <td><div class="row-actions"><button class="link-button" data-detail-id="${record.id}" type="button">详情</button><button class="link-button" data-history-sku="${escapeHtml(record.sku || "")}" type="button">历史</button></div></td>
    </tr>`;
  }).join("");
}

function escapeHtml(value) {
  return safeText(value).replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]));
}

function openDetail(record) {
  if (!record) return;
  $("detailTitle").textContent = `${record.productName || "未命名产品"} · ${record.sku || "无 SKU"}`;
  const items = [
    ["供应商", record.supplier || "—"], ["批次", record.batchId || "—"], ["记录时间", formatDate(record.createdAt)], ["采购价（源值）", record.purchaseRmb == null ? "—" : moneyRmb(record.purchaseRmb)], ["包装尺寸", `${record.lengthCm || 0} × ${record.widthCm || 0} × ${record.heightCm || 0} cm`], ["单件重量", renderMetricValue(record.weightG, " g")], ["国内运费（折 USD）", record.domesticRmb == null || record.historicalExchangeRate == null ? "—" : moneyUsd(record.domesticRmb / record.historicalExchangeRate)], ["头程（折 USD）", record.firstMileRmb == null || record.historicalExchangeRate == null ? "—" : moneyUsd(record.firstMileRmb / record.historicalExchangeRate)], ["售后预留", record.afterSalesUsd != null ? `${moneyUsd(record.afterSalesUsd)} · ${formatPercent(record.afterSalesRate)}` : record.afterSalesRmb == null ? "—" : `${moneyRmb(record.afterSalesRmb)} · ${formatPercent(record.afterSalesRate)}`], ["成本总计（USD）", record.usdCost == null ? "—" : moneyUsd(record.usdCost)], ["海外仓操作 / 上架费", record.overseasFeeUsd == null ? "—" : moneyUsd(record.overseasFeeUsd)], ["尾程费", record.lastMileUsd == null ? "—" : moneyUsd(record.lastMileUsd)], ["售价", record.salePriceUsd == null ? "—" : moneyUsd(record.salePriceUsd)], ["利润", record.profitUsd == null ? "—" : `${moneyUsd(record.profitUsd)} · ${formatPercent(record.margin)}`],
  ];
  const params = [["汇率 RMB/USD", record.historicalExchangeRate], ["国内体积单价 RMB/m³", record.historicalDomesticVolumeRate], ["头程单价 RMB/kg", record.historicalFirstMileRate], ["售后预留率", record.historicalAfterSalesRate === null ? "—" : formatPercent(record.historicalAfterSalesRate)], ["美元进位基数", record.historicalUsdIncrement]];
  $("detailContent").innerHTML = `<div class="detail-section"><h4>成本明细（USD）</h4><div class="detail-grid">${items.map(([label, value]) => `<div class="detail-item"><span>${label}</span><strong>${escapeHtml(value)}</strong></div>`).join("")}</div></div><div class="detail-section"><h4>记录参数</h4><div class="detail-grid">${params.map(([label, value]) => `<div class="detail-item"><span>${label}</span><strong>${escapeHtml(value === null || value === undefined ? "—" : String(value))}</strong></div>`).join("")}</div><p class="muted" style="margin-top:15px">来源：${escapeHtml(record.sourceLabel || "历史导入 / 参数未知")}</p>`;
  $("detailDialog").showModal();
}

function openHistory(sku) {
  const history = state.records.filter((record) => record.sku === sku).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  if (!history.length) return;
  $("detailTitle").textContent = `${sku || "无 SKU"} · 历史批次（${history.length}）`;
  $("detailContent").innerHTML = `<div class="detail-section"><div class="table-wrap"><table><thead><tr><th>记录时间</th><th>成本（USD）</th><th>售价</th><th>参数状态</th><th></th></tr></thead><tbody>${history.map((record) => `<tr><td>${formatDate(record.createdAt)}</td><td>${record.usdCost === null ? "—" : moneyUsd(record.usdCost)}</td><td>${record.salePriceUsd === null ? "—" : moneyUsd(record.salePriceUsd)}</td><td>${record.historyParamsKnown ? "参数已锁定" : "参数未知"}</td><td><button class="link-button" data-detail-id="${record.id}" type="button">查看</button></td></tr>`).join("")}</tbody></table></div></div>`;
  $("detailDialog").showModal();
}

function rowToExport(record) {
  return [record.productName, record.sku, record.supplier, record.purchaseRmb, record.lengthCm, record.widthCm, record.heightCm, record.weightG, record.domesticRmb, record.firstMileRmb, record.overseasFeeUsd, record.lastMileUsd, record.afterSalesUsd, record.afterSalesRate, record.afterSalesRmb, record.rmbTotal, record.historicalExchangeRate, record.historicalDomesticVolumeRate, record.historicalFirstMileRate, record.historicalAfterSalesRate, record.historicalUsdIncrement, record.usdCost, record.salePriceUsd, record.profitUsd, record.margin, record.createdAt, record.sourceLabel];
}

const EXPORT_HEADERS = TARGET_FIELDS.map((field) => field.label).concat("来源");

function exportRows() {
  return [EXPORT_HEADERS, ...state.records.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).map((record) => rowToExport(record))];
}

function csvEscape(value) {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportCsv() {
  const csv = exportRows().map((row) => row.map(csvEscape).join(",")).join("\r\n");
  downloadBlob(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }), `跨境成本台账-${dateStamp()}.csv`);
  notify("CSV 备份已下载");
}

function dateStamp() { return new Date().toISOString().slice(0, 10); }

function xmlEscape(value) { return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;"); }

function columnName(index) {
  let name = "";
  let value = index + 1;
  while (value > 0) { const remainder = (value - 1) % 26; name = String.fromCharCode(65 + remainder) + name; value = Math.floor((value - 1) / 26); }
  return name;
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0); }
  return (crc ^ 0xffffffff) >>> 0;
}

function u16(value) { return new Uint8Array([value & 255, (value >>> 8) & 255]); }
function u32(value) { return new Uint8Array([value & 255, (value >>> 8) & 255, (value >>> 16) & 255, (value >>> 24) & 255]); }
function concatBytes(...parts) { const total = parts.reduce((sum, part) => sum + part.length, 0); const output = new Uint8Array(total); let offset = 0; parts.forEach((part) => { output.set(part, offset); offset += part.length; }); return output; }

function makeZip(entries) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  entries.forEach(([name, content]) => {
    const nameBytes = encoder.encode(name);
    const data = typeof content === "string" ? encoder.encode(content) : content;
    const crc = crc32(data);
    const local = concatBytes(u32(0x04034b50), u16(20), u16(0), u16(0), u16(0), u16(0), u32(crc), u32(data.length), u32(data.length), u16(nameBytes.length), u16(0), nameBytes, data);
    localParts.push(local);
    const central = concatBytes(u32(0x02014b50), u16(20), u16(20), u16(0), u16(0), u16(0), u16(0), u32(crc), u32(data.length), u32(data.length), u16(nameBytes.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), nameBytes);
    centralParts.push(central);
    offset += local.length;
  });
  const central = concatBytes(...centralParts);
  const locals = concatBytes(...localParts);
  const end = concatBytes(u32(0x06054b50), u16(0), u16(0), u16(entries.length), u16(entries.length), u32(central.length), u32(locals.length), u16(0));
  return concatBytes(locals, central, end);
}

function createXlsx(rows) {
  const strings = [];
  const stringIndex = new Map();
  rows.flat().forEach((value) => { const text = String(value ?? ""); if (!stringIndex.has(text)) { stringIndex.set(text, strings.length); strings.push(text); } });
  const sheetRows = rows.map((row, rowIndex) => `<row r="${rowIndex + 1}">${row.map((value, colIndex) => `<c r="${columnName(colIndex)}${rowIndex + 1}" t="s"><v>${stringIndex.get(String(value ?? ""))}</v></c>`).join("")}</row>`).join("");
  const entries = [
    ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="成本台账" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ["xl/worksheets/sheet1.xml", `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`],
    ["xl/sharedStrings.xml", `<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${rows.flat().length}" uniqueCount="${strings.length}">${strings.map((text) => `<si><t xml:space="preserve">${xmlEscape(text)}</t></si>`).join("")}</sst>`],
    ["xl/styles.xml", `<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="1"><fill><patternFill patternType="none"/></fill></fills><borders count="1"><border/></borders><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellXfs></styleSheet>`],
  ];
  return makeZip(entries);
}

function exportXlsx() {
  downloadBlob(new Blob([createXlsx(exportRows())], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `跨境成本台账-${dateStamp()}.xlsx`);
  notify("XLSX 备份已下载");
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { cell += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { row.push(cell); cell = ""; }
    else if (char === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += char;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((current) => current.some((value) => safeText(value)));
}

function findZipEntry(bytes, targetName) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let offset = 0; offset < bytes.length - 4; offset += 1) {
    if (view.getUint32(offset, true) !== 0x02014b50) continue;
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const name = new TextDecoder().decode(bytes.slice(offset + 46, offset + 46 + nameLength));
    if (name !== targetName) { offset += 45 + nameLength + extraLength + commentLength; continue; }
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const localOffset = view.getUint32(offset + 42, true);
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const start = localOffset + 30 + localNameLength + localExtraLength;
    return { method, data: bytes.slice(start, start + compressedSize) };
  }
  return null;
}

async function readZipEntry(bytes, name) {
  const entry = findZipEntry(bytes, name);
  if (!entry) return null;
  if (entry.method === 0) return entry.data;
  if (entry.method === 8 && "DecompressionStream" in window) {
    const stream = new Blob([entry.data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  throw new Error("当前浏览器不支持读取压缩 XLSX，请改用 CSV");
}

async function parseXlsx(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sharedBytes = await readZipEntry(bytes, "xl/sharedStrings.xml");
  const sheetBytes = await readZipEntry(bytes, "xl/worksheets/sheet1.xml");
  if (!sheetBytes) throw new Error("未找到 XLSX 的第一个工作表");
  const sharedDoc = sharedBytes ? new DOMParser().parseFromString(new TextDecoder().decode(sharedBytes), "application/xml") : null;
  const shared = sharedDoc ? [...sharedDoc.getElementsByTagName("si")].map((si) => [...si.getElementsByTagName("t")].map((node) => node.textContent).join("")) : [];
  const sheetDoc = new DOMParser().parseFromString(new TextDecoder().decode(sheetBytes), "application/xml");
  return [...sheetDoc.getElementsByTagName("row")].map((row) => [...row.getElementsByTagName("c")].map((cell) => {
    const valueNode = cell.getElementsByTagName("v")[0];
    const inlineNode = cell.getElementsByTagName("t")[0];
    const raw = inlineNode ? inlineNode.textContent : valueNode ? valueNode.textContent : "";
    return cell.getAttribute("t") === "s" ? shared[Number(raw)] || "" : raw;
  }));
}

async function readTabularFile(file) {
  if (file.name.toLowerCase().endsWith(".xlsx")) return parseXlsx(file);
  return parseCsv(await file.text());
}

function normalizeHeader(value) { return safeText(value).toLowerCase().replace(/[\s_\-（）()\/]/g, ""); }
function autoMapField(field, headers) {
  const aliases = [field.label, ...field.aliases].map(normalizeHeader);
  return headers.findIndex((header) => aliases.includes(normalizeHeader(header)) || aliases.some((alias) => alias && normalizeHeader(header).includes(alias) || alias && alias.includes(normalizeHeader(header))));
}

function parseImportNumber(value, key) {
  const text = safeText(value).replace(/[,¥$￥]/g, "");
  if (!text) return null;
  const parsed = Number(text.replace(/%$/, ""));
  if (!Number.isFinite(parsed)) return null;
  const isPercent = key === "margin" || key === "afterSalesRate" || key === "historicalAfterSalesRate";
  if (isPercent) return text.endsWith("%") || parsed > 1 ? parsed / 100 : parsed;
  return parsed;
}

function getMappedValue(row, key) {
  const index = state.importMapping[key];
  return index === undefined || index < 0 ? "" : row[index] ?? "";
}

function buildImportedRecord(row, rowIndex) {
  const value = (key) => getMappedValue(row, key);
  const text = (key) => safeText(value(key));
  const numeric = (key) => parseImportNumber(value(key), key);
  const historyParams = [numeric("historicalExchangeRate"), numeric("historicalDomesticVolumeRate"), numeric("historicalFirstMileRate"), numeric("historicalUsdIncrement")];
  const historyParamsKnown = historyParams.every((item) => item !== null);
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(), batchId: `IMPORT-${dateStamp()}-${String(rowIndex + 1).padStart(3, "0")}`, createdAt: text("createdAt") || now, source: "import", sourceLabel: historyParamsKnown ? "历史导入" : "历史导入/参数未知", historyParamsKnown,
    productName: text("productName"), sku: text("sku"), supplier: text("supplier"), purchaseRmb: numeric("purchaseRmb"), lengthCm: numeric("lengthCm"), widthCm: numeric("widthCm"), heightCm: numeric("heightCm"), weightG: numeric("weightG"), domesticRmb: numeric("domesticRmb"), firstMileRmb: numeric("firstMileRmb"), overseasFeeUsd: numeric("overseasFeeUsd"), lastMileUsd: numeric("lastMileUsd"), afterSalesUsd: numeric("afterSalesUsd"), afterSalesRate: numeric("afterSalesRate"), afterSalesRmb: numeric("afterSalesRmb"), rmbTotal: numeric("rmbTotal"), historicalExchangeRate: numeric("historicalExchangeRate"), historicalDomesticVolumeRate: numeric("historicalDomesticVolumeRate"), historicalFirstMileRate: numeric("historicalFirstMileRate"), historicalAfterSalesRate: numeric("historicalAfterSalesRate"), historicalUsdIncrement: numeric("historicalUsdIncrement"), usdCost: numeric("usdCost"), salePriceUsd: numeric("salePriceUsd"), profitUsd: numeric("profitUsd"), margin: numeric("margin"),
  };
}

function renderImportMapping() {
  $("mappingEmpty").classList.add("hidden");
  $("mappingContent").classList.remove("hidden");
  const mappingRows = TARGET_FIELDS.map((field) => `<tr><td>${field.label}</td><td><select data-map-key="${field.key}"><option value="-1">— 不导入 —</option>${state.importHeaders.map((header, index) => `<option value="${index}">${escapeHtml(header || `第 ${index + 1} 列`)}</option>`).join("")}</select></td></tr>`).join("");
  const previewHeaders = state.importHeaders.map((header) => `<th>${escapeHtml(header)}</th>`).join("");
  const previewRows = state.importRows.slice(0, 6).map((row) => `<tr>${state.importHeaders.map((_, index) => `<td>${escapeHtml(row[index] ?? "")}</td>`).join("")}</tr>`).join("");
  $("mappingContent").innerHTML = `<table class="mapping-table"><thead><tr><th>目标字段</th><th>源表列</th></tr></thead><tbody>${mappingRows}</tbody></table><div class="mapping-preview"><h4>源表预览（前 6 行）</h4><div class="table-wrap"><table class="preview-table"><thead><tr>${previewHeaders}</tr></thead><tbody>${previewRows}</tbody></table></div></div>`;
  TARGET_FIELDS.forEach((field) => {
    const select = document.querySelector(`[data-map-key="${field.key}"]`);
    const auto = autoMapField(field, state.importHeaders);
    select.value = auto >= 0 ? auto : -1;
    state.importMapping[field.key] = auto;
    select.addEventListener("change", () => { state.importMapping[field.key] = Number(select.value); validateImport(); });
  });
  validateImport();
}

function validateImport() {
  const records = state.importRows.map((row, index) => buildImportedRecord(row, index));
  const seen = new Set(state.records.map((record) => record.sku).filter(Boolean));
  const policy = $("duplicatePolicy").value;
  const missingSku = records.filter((record) => !record.sku).length;
  const duplicateCount = records.filter((record) => record.sku && seen.has(record.sku)).length;
  state.validImportRows = records.filter((record) => record.sku && !(policy === "skip" && seen.has(record.sku)));
  const skipped = records.length - state.validImportRows.length;
  const summary = $("validationSummary");
  summary.className = `validation-summary ${missingSku || skipped ? "warn" : "good"}`;
  summary.textContent = `共 ${records.length} 行 · 可导入 ${state.validImportRows.length} 行 · 缺少 SKU ${missingSku} 行 · 已存在 SKU ${duplicateCount} 行${policy === "skip" ? ` · 将跳过 ${skipped} 行` : " · 默认新增历史记录"}`;
  $("importRecordsBtn").disabled = state.validImportRows.length === 0;
}

function downloadTemplate() {
  const rows = [EXPORT_HEADERS, ["可视挖耳勺 Y18", "Y18-DEMO", "示例供应商", 35, 20, 20, 10, 400, 0.88, 7.2, 1.2, 3.5, 0.862, 0.12, 6.206, 49.286, 7.2, 220, 18, 0.12, 0.1, 11.6, 19.99, 8.39, 0.4197, new Date().toISOString(), "历史导入"]];
  downloadBlob(new Blob([createXlsx(rows)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "跨境成本台账-导入模板.xlsx");
  notify("导入模板已下载");
}

async function importValidRecords() {
  for (const record of state.validImportRows) await saveRecord(record);
  state.records = await readAllRecords();
  renderRecords();
  notify(`已导入 ${state.validImportRows.length} 条历史记录`);
  $("importFile").value = "";
  state.importRows = [];
  $("mappingContent").classList.add("hidden");
  $("mappingEmpty").classList.remove("hidden");
  $("validationSummary").className = "validation-summary";
  $("validationSummary").textContent = "等待选择文件";
  $("importRecordsBtn").disabled = true;
}

function switchTab(tab) {
  document.querySelectorAll(".tab-button").forEach((button) => button.classList.toggle("active", button.dataset.tab === tab));
  document.querySelectorAll(".tab-panel").forEach((panel) => panel.classList.toggle("active", panel.id === `${tab}Panel`));
  if (tab === "database") renderRecords();
}

async function init() {
  try {
    state.db = await openDatabase();
    state.settings = await readSettings();
    writeSettings(state.settings);
    state.records = await readAllRecords();
    renderCalculation();
    renderRecords();
  } catch (error) {
    console.error(error);
    notify("本机数据库初始化失败，请检查浏览器权限", "warn");
  }

  document.querySelectorAll(".tab-button").forEach((button) => button.addEventListener("click", () => switchTab(button.dataset.tab)));
  ["exchangeRate", "domesticVolumeRate", "firstMileRate", "afterSalesRate", "usdIncrement"].forEach((id) => $(id).addEventListener("input", () => { state.settings = readCurrentSettings(); renderCalculation(); saveSettings(); }));
  document.querySelectorAll("[data-product-field]").forEach((input) => input.addEventListener("input", renderCalculation));
  $("fillSampleBtn").addEventListener("click", fillSample);
  $("resetSettingsBtn").addEventListener("click", () => { writeSettings(DEFAULT_SETTINGS); renderCalculation(); saveSettings(); notify("参数已恢复为示例值"); });
  $("saveRecordBtn").addEventListener("click", async () => {
    const calculation = renderCalculation();
    if (!calculation.product.productName || !calculation.product.sku) { notify("请先填写产品名和 SKU", "warn"); return; }
    await saveRecord(makeManualRecord(calculation));
    state.records = await readAllRecords();
    renderRecords();
    notify("成本记录已保存，历史参数已锁定");
    clearProductForm();
  });
  ["searchInput", "skuFilter", "supplierFilter"].forEach((id) => $(id).addEventListener("input", renderRecords));
  $("recordsBody").addEventListener("click", (event) => {
    const detailId = event.target.dataset.detailId;
    const historySku = event.target.dataset.historySku;
    if (detailId) openDetail(state.records.find((record) => record.id === detailId));
    else if (historySku !== undefined) openHistory(historySku);
  });
  $("detailContent").addEventListener("click", (event) => { const detailId = event.target.dataset.detailId; if (detailId) openDetail(state.records.find((record) => record.id === detailId)); });
  $("closeDialogBtn").addEventListener("click", () => $("detailDialog").close());
  $("exportCsvBtn").addEventListener("click", exportCsv);
  $("exportXlsxBtn").addEventListener("click", exportXlsx);
  $("downloadTemplateBtn").addEventListener("click", downloadTemplate);
  $("duplicatePolicy").addEventListener("change", validateImport);
  $("importFile").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const rows = await readTabularFile(file);
      if (rows.length < 2) throw new Error("文件至少需要一行表头和一行数据");
      state.importHeaders = rows[0].map((header, index) => safeText(header) || `第 ${index + 1} 列`);
      state.importRows = rows.slice(1);
      state.importMapping = {};
      renderImportMapping();
      notify(`已读取 ${state.importRows.length} 行，等待确认导入`);
    } catch (error) {
      console.error(error);
      notify(error.message || "文件读取失败", "warn");
    }
  });
  $("importRecordsBtn").addEventListener("click", importValidRecords);
}

init();
