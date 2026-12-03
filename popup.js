const $ = (id) => document.getElementById(id);
let columns = [];
let record = {};
let activeTab = "patient";
let lastPreview = { text: 0, checkbox: 0, radio: 0 };
let examTextValue = "";
let examPreviewReady = false;
let examPreviewPhrase = "";
let priceList = [];
let priceEdits = {};
const DEFAULT_EXAM = "Essentially normal";
const INFO_KEYS = [
  "PX_FNAME",
  "PX_MNAME",
  "PX_LNAME",
  "PX_EXTNAME",
  "PX_DOB",
  "PX_SEX",
  "BARANGAY",
  "BLOOD_TPYE",
];

const groups = {
  patient: [
    "PX_PIN_CEC",
    "PX_LNAME",
    "PX_FNAME",
    "PX_MNAME",
    "PX_EXTNAME",
    "PX_DOB",
    "PX_SEX",
    "AGE",
    "BLOOD_TPYE",
    "BARANGAY",
  ],
  vitals: [
    "SYSTOLIC",
    "DIASTOLIC",
    "HR",
    "RR",
    "HEIGHT",
    "WEIGHT",
    "TEMPERATURE",
    "BMI",
  ],
  obgyn: [
    "MENARCHE_PERIOD",
    "LAST_MENS_PERIOD",
    "PERIOD_DURATION",
    "MENS_INTERVAL",
    "PADS_PER_DAY",
    "ONSET_SEX_IC",
    "BIRTH_CTRL_METHOD",
    "MENOPAUSE_AGE",
    "PREG_CNT",
    "DELIVERY_CNT",
    "DELIVERY_TYP",
    "FULL_TERM_CNT",
    "PREMATURE_CNT",
    "ABORTION_CNT",
    "LIV_CHILDREN_CNT",
  ],
  orders: ["ICD_CODE", "ICD_DESC", "DOCTOR"],
  meds: ["MED_NAME", "MED_QTY", "INS_STRENGTH", "INS_FREQUENCY"],
};
const titles = {
  patient: "PATIENT INFO",
  vitals: "VITAL SIGNS",
  obgyn: "MENSTRUAL & PREGNANCY HISTORY",
  exam: "PHYSICAL EXAM & SYSTEM REVIEW",
  orders: "DOCTOR'S ORDER",
  meds: "MEDICINE",
};
const pretty = (key) =>
  ({
    SYSTOLIC: "Blood Pressure Systolic",
    DIASTOLIC: "Blood Pressure Diastolic",
    HR: "Heart Rate",
    RR: "Respiratory Rate",
    TEMPERATURE: "Body Temperature",
    MENARCHE_PERIOD: "Menarche",
    LAST_MENS_PERIOD: "Date of Last Menstrual Period",
    PERIOD_DURATION: "Duration of Last Menstrual Period",
    MENS_INTERVAL: "Interval or Cycle of Menstruation",
    PADS_PER_DAY: "Number of Pads Used per Day",
    ONSET_SEX_IC: "Onset of Sexual Intercourse",
    BIRTH_CTRL_METHOD: "Birth Control Method Used",
    IS_MENOPAUSE: "Is Menopause",
    MENOPAUSE_AGE: "Age of Menopause",
    PREG_CNT: "Gravidity (Pregnancies)",
    DELIVERY_CNT: "Parity (Deliveries)",
    DELIVERY_TYP: "Type of Delivery",
    FULL_TERM_CNT: "Full Term Pregnancy",
    PREMATURE_CNT: "Premature Pregnancy",
    ABORTION_CNT: "Abortion",
    LIV_CHILDREN_CNT: "Living Children",
  })[key] ||
  key
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());

async function loadColumns() {
  columns = await (await fetch("columns.json")).json();
}
async function loadPrices() {
  try {
    const data = await (await fetch("priceofmeds.json")).json();
    priceList = (data.medicines || []).map((m) => ({
      ...m,
      num: parsePrice(m.price),
      nameTokens: nameTokens(m.name),
      alt: altName(m.name),
      strengths: strengthTokens(m.dosage),
      nums: numberTokens(m.dosage),
      forms: formWords(m.dosage),
    }));
  } catch (e) {
    console.error("Could not load priceofmeds.json", e);
  }
}
async function saveState() {
  await chrome.storage.local.set({
    patientAutofillState: {
      rawRow: $("rowInput").value,
      record,
      activeTab,
      examText: examTextValue,
      priceEdits,
    },
  });
}
function parseTSV(text) {
  const rows = [];
  let row = [],
    cell = "",
    i = 0;
  const n = text.length;
  while (i < n) {
    const ch = text[i];
    if (ch === '"' && cell === "") {
      let j = i + 1,
        val = "",
        closed = false;
      while (j < n) {
        if (text[j] === '"') {
          if (text[j + 1] === '"') {
            val += '"';
            j += 2;
            continue;
          }
          closed = true;
          j++;
          break;
        }
        val += text[j++];
      }
      if (closed && (j >= n || text[j] === "\t" || text[j] === "\n")) {
        cell = val;
        i = j;
        continue;
      }
      cell += ch;
      i++;
      continue;
    }
    if (ch === "\t") {
      row.push(cell);
      cell = "";
      i++;
      continue;
    }
    if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      i++;
      continue;
    }
    cell += ch;
    i++;
  }
  row.push(cell);
  rows.push(row);
  return rows;
}
function splitRow(raw) {
  const text = raw.replace(/\r/g, "");
  if (text.includes("\t")) {
    const rows = parseTSV(text).filter(
      (r) =>
        r.some((c) => c.trim() !== "") &&
        r.filter((c) => columns.includes(c.trim())).length < 5,
    );
    let cells = rows[0] || [];
    for (let k = 1; k < rows.length && cells.length < columns.length; k++) {
      const next = rows[k];
      cells = [
        ...cells.slice(0, -1),
        cells[cells.length - 1] + "\n" + next[0],
        ...next.slice(1),
      ];
    }
    return cells.map((c) =>
      c
        .replace(/[ \t]+/g, " ")
        .replace(/\s*\n\s*/g, "\n")
        .trim(),
    );
  }
  const line = text.split("\n").find((x) => x.trim()) || "";
  if (line.includes("|") && line.split("|").length > 10)
    return line
      .split("|")
      .slice(1, -1)
      .map((x) => x.trim());
  return [];
}
async function parse() {
  if (!$("rowInput").value.trim()) {
    record = {};
    $("parseInfo").textContent = "No row loaded";
    $("status").textContent = "READY";
    await saveState();
    render();
    return;
  }
  const cells = splitRow($("rowInput").value);
  if (cells.length < 10) {
    $("parseInfo").textContent = "Paste one complete Excel row (tab-separated)";
    $("status").textContent = "CHECK ROW";
    return;
  }
  record = {};
  priceEdits = {};
  const needed = new Set([
    ...groups.patient,
    ...groups.vitals,
    ...groups.obgyn,
    ...groups.orders,
    ...groups.meds,
  ]);
  const keepNewlines = new Set(groups.meds);
  columns.forEach((key, i) => {
    if (key && needed.has(key) && i < cells.length)
      record[key] =
        keepNewlines.has(key)
          ? cells[i].trim()
          : cells[i].replace(/\n/g, " ").trim();
  });

  const doctorFromColumn = String(record.DOCTOR || "").trim();
  if (!doctorFromColumn) {
    const doctorCell = cells.find((value) =>
      /^DR\.?\s+/i.test(String(value || "").trim()),
    );
    if (doctorCell) record.DOCTOR = String(doctorCell).trim();
  }
  const selected = Object.keys(record).filter((k) => record[k] !== "").length;
  $("parseInfo").textContent =
    `${cells.length} columns read · ${selected} needed values kept`;
  $("status").textContent = "ROW SORTED";
  await saveState();
  render();
}
const isZero = (v) => /^0+([.,]0+)?$/.test(String(v || "").trim());
const isBad = (v) => !String(v || "").trim() || isZero(v);
function addInfoLine(parent, label, value) {
  const text = String(value || "").trim();
  const line = document.createElement("div");
  line.className = "info-line";
  const name = document.createElement("span");
  name.className = "info-label";
  name.textContent = label;
  const val = document.createElement("span");
  val.className = "info-value";
  val.textContent = text || "Empty";
  if (isBad(text)) val.classList.add("alert");
  line.append(name, val);
  parent.append(line);
}
function emptyNote(card, text) {
  const empty = document.createElement("div");
  empty.className = "empty-note";
  empty.textContent = text;
  card.append(empty);
}
function renderPatient(panel) {
  const card = document.createElement("section");
  card.className = "compact-info";
  if (!Object.keys(record).length) {
    emptyNote(card, "Paste an Excel row to preview patient information.");
    panel.append(card);
    return;
  }
  addInfoLine(card, "First Name", record.PX_FNAME);
  addInfoLine(card, "Middle Name", record.PX_MNAME);
  addInfoLine(card, "Last Name", record.PX_LNAME);
  addInfoLine(card, "Ext Name", record.PX_EXTNAME);
  addInfoLine(card, "Member PIN", record.PX_PIN_CEC);
  addInfoLine(card, "Birthday", record.PX_DOB);
  addInfoLine(card, "Sex", record.PX_SEX);
  addInfoLine(card, "Age", record.AGE);
  addInfoLine(card, "Blood Type", record.BLOOD_TPYE);
  addInfoLine(card, "Barangay", record.BARANGAY);
  panel.append(card);
}
function renderOrders(panel) {
  const card = document.createElement("section");
  card.className = "compact-info orders";
  if (!Object.keys(record).length) {
    emptyNote(card, "Paste an Excel row to preview the doctor's order.");
    panel.append(card);
    return;
  }
  addInfoLine(card, "ICD Code", record.ICD_CODE);
  addInfoLine(card, "ICD Description", record.ICD_DESC);
  addInfoLine(card, "Doctor", record.DOCTOR);
  panel.append(card);
}

/* ---------- Medicine tab ---------- */
const STOP_WORDS = new Set(["acid", "and", "with", "the", "for"]);
const FORM_WORDS = [
  "tablet", "capsule", "syrup", "suspension", "drops", "cream", "ointment",
  "solution", "powder", "granules", "inhaler", "injection", "gel", "lotion",
];
const parsePrice = (s) => parseFloat(String(s || "").replace(/[^0-9.]/g, ""));
const normText = (s) =>
  String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
function nameTokens(name) {
  return normText(String(name).replace(/\(.*?\)/g, " "))
    .split(/[^a-z]+/)
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
}
function altName(name) {
  const m = String(name).match(/\(([^)]*)\)/);
  return m ? normText(m[1]) : "";
}
function strengthTokens(s) {
  const out = [];
  const re = /(\d+(?:[.,]\d+)?)\s*(mg|mcg|µg|ug|g|ml|iu|%|units?)/gi;
  let m;
  while ((m = re.exec(String(s || "")))) {
    const n = String(parseFloat(m[1].replace(",", ".")));
    let u = m[2].toLowerCase();
    if (u === "µg" || u === "ug") u = "mcg";
    if (u.startsWith("unit")) u = "units";
    out.push(n + u);
  }
  return out;
}
function numberTokens(s) {
  return (String(s || "").match(/\d+(?:\.\d+)?/g) || []).map((n) =>
    String(parseFloat(n)),
  );
}
function formWords(s) {
  const t = normText(s);
  return FORM_WORDS.filter((w) => t.includes(w) || (w === "tablet" && /\btab\b/.test(t)) || (w === "capsule" && /\bcap\b/.test(t)));
}
function findPrice(name, strength) {
  if (!priceList.length || !normText(name)) return null;
  const text = normText(name + " " + strength);
  let best = [];
  let bestScore = 0;
  for (const m of priceList) {
    const hit = m.nameTokens.filter((t) => text.includes(t)).length;
    const ratio = m.nameTokens.length ? hit / m.nameTokens.length : 0;
    const altHit = m.alt && text.includes(m.alt);
    if (!altHit && (hit < 1 || ratio < 0.6)) continue;
    const score = altHit ? 100 : hit + ratio;
    if (score > bestScore + 1e-9) {
      bestScore = score;
      best = [m];
    } else if (Math.abs(score - bestScore) < 1e-9) best.push(m);
  }
  if (!best.length) return null;

  let rowStrengths = strengthTokens(strength + " " + name);
  let useBare = false;
  if (!rowStrengths.length) {
    rowStrengths = numberTokens(strength);
    useBare = rowStrengths.length > 0;
  }
  let scored = best.map((m) => {
    const pool = useBare ? m.nums : m.strengths;
    const matched = rowStrengths.filter((t) => pool.includes(t)).length;
    return {
      m,
      full: rowStrengths.length === 0 || matched === rowStrengths.length,
      closeness: rowStrengths.length
        ? -Math.abs(pool.length - rowStrengths.length)
        : 0,
      form: m.forms.filter((f) => text.includes(f)).length,
    };
  });
  if (rowStrengths.length) scored = scored.filter((s) => s.full);
  if (!scored.length) return null;
  const top = (key) => Math.max(...scored.map((s) => s[key]));
  scored = scored.filter((s) => s.form === top("form"));
  scored = scored.filter((s) => s.closeness === top("closeness"));
  const prices = new Set(scored.map((s) => s.m.num));
  if (prices.size !== 1) return null; // ambiguous - let the user type it
  return scored[0].m;
}
const splitLines = (v) =>
  String(v || "").split("\n").map((x) => x.trim()).filter(Boolean);
function buildMedRows() {
  const rawNames = splitLines(record.MED_NAME);
  const seen = new Set();
  const keep = [];
  rawNames.forEach((n, i) => {
    const k = normText(n);
    if (k && !seen.has(k)) {
      seen.add(k);
      keep.push(i);
    }
  });
  const pick = (cell, tokenSplit) => {
    let arr = splitLines(cell);
    if (tokenSplit && arr.length === 1 && rawNames.length > 1) {
      const t = arr[0].split(/\s+/);
      if (t.length === rawNames.length || t.length === keep.length) arr = t;
    }
    if (arr.length === rawNames.length && keep.length !== rawNames.length)
      return keep.map((i) => arr[i]);
    return arr;
  };
  const names = keep.map((i) => rawNames[i]);
  const strengths = pick(record.INS_STRENGTH, false);
  const freqs = pick(record.INS_FREQUENCY, false);
  const qtys = pick(record.MED_QTY, true);
  const count = Math.max(names.length, strengths.length, freqs.length, qtys.length);
  const rows = [];
  for (let i = 0; i < count; i++)
    rows.push({
      name: names[i] || "",
      strength: strengths[i] || "",
      freq: freqs[i] || "",
      qty: qtys[i] || "",
    });
  return rows;
}
const cents = (n) => Math.round(n * 100) / 100; // clears float noise only
const fmtMoney = (n) =>
  "₱" + cents(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const wholeOnly = (n) => String(Math.trunc(cents(n))); // decimals dropped, never rounded up
const parseQty = (q) => {
  const m = String(q || "").replace(/,/g, "").match(/\d+(?:\.\d+)?/);
  return m ? parseFloat(m[0]) : NaN;
};
function scrollCell(td, text) {
  const box = document.createElement("div");
  box.className = "cell-scroll";
  const t = String(text || "").trim();
  box.textContent = t || "Empty";
  if (!t) box.classList.add("alert");
  else box.title = t;
  box.addEventListener(
    "wheel",
    (e) => {
      if (box.scrollWidth > box.clientWidth && e.deltaY) {
        box.scrollLeft += e.deltaY;
        e.preventDefault();
      }
    },
    { passive: false },
  );
  td.append(box);
  return box;
}
const MED_FIELD_NAMES = {
  MED_QTY: "Number of Medicines",
  MED_PRICE: "Drug Price",
  MED_TOTAL: "Total Amount",
  INS_FREQUENCY: "Frequency",
  DOCTOR: "Dispensing Personnel",
};
async function fillMedRow(btn, row, price, total) {
  const values = {};
  const qty = parseQty(row.qty);
  if (!isNaN(qty)) values.MED_QTY = wholeOnly(qty);
  if (!isNaN(price)) values.MED_PRICE = wholeOnly(price);
  if (!isNaN(total)) values.MED_TOTAL = wholeOnly(total);
  if (row.freq.trim()) values.INS_FREQUENCY = row.freq.trim();
  if (String(record.DOCTOR || "").trim())
    values.DOCTOR = String(record.DOCTOR).trim();
  if (!Object.keys(values).length) {
    $("status").textContent = "NO VALUES TO FILL";
    return;
  }
  btn.disabled = true;
  try {
    const tab = await ensureContent();
    const responses = await sendToFrames(tab, {
      type: "PATIENT_AUTOFILL_MED",
      values,
    });
    const filled = new Set(responses.flatMap((r) => r.filledKeys || []));
    const missing = Object.keys(values).filter((k) => !filled.has(k));
    $("status").textContent = missing.length
      ? `FILLED ${filled.size} · MISSING ${missing.length}`
      : `FILLED ${filled.size}`;
    if (missing.length)
      console.warn(
        "Medicine fields not found:",
        missing.map((k) => MED_FIELD_NAMES[k]),
      );
    btn.textContent = missing.length ? "Retry" : "Done ✓";
    setTimeout(() => (btn.textContent = "Fill"), 1500);
  } catch (e) {
    $("status").textContent = "FILL FAILED";
    console.error(e);
  } finally {
    btn.disabled = false;
  }
}
function renderMeds(panel) {
  const card = document.createElement("section");
  if (!Object.keys(record).length || !buildMedRows().length) {
    card.className = "compact-info";
    emptyNote(
      card,
      Object.keys(record).length
        ? "No medicines found in this row."
        : "Paste an Excel row to preview medicines.",
    );
    panel.append(card);
    return;
  }
  const rows = buildMedRows();
  card.className = "med-table-wrap";
  const table = document.createElement("table");
  table.className = "med-table";
  const widths = [22, 16, 15, 7, 13, 16, 11];
  table.innerHTML =
    "<colgroup>" + widths.map((w) => `<col style="width:${w}%">`).join("") + "</colgroup>" +
    '<thead><tr><th>Name</th><th>Strength</th><th>Frequency</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Total Price</th><th class="act">Action</th></tr></thead>';
  const tbody = document.createElement("tbody");

  rows.forEach((r, i) => {
    const tr = document.createElement("tr");
    const tdName = document.createElement("td");
    const tdStr = document.createElement("td");
    const tdFreq = document.createElement("td");
    scrollCell(tdName, r.name);
    scrollCell(tdStr, r.strength);
    scrollCell(tdFreq, r.freq);

    const tdQty = document.createElement("td");
    tdQty.className = "num";
    const qtyBox = scrollCell(tdQty, r.qty);
    if (isBad(r.qty)) qtyBox.classList.add("alert");

    const tdPrice = document.createElement("td");
    tdPrice.className = "num";
    const input = document.createElement("input");
    input.className = "price-input";
    input.type = "text";
    input.inputMode = "decimal";
    input.placeholder = "—";
    const key = i + "|" + normText(r.name);
    const match = findPrice(r.name, r.strength);
    const edited = priceEdits[key];
    input.value =
      edited !== undefined ? edited : match ? match.num.toFixed(2) : "0";
    input.title = match
      ? `${match.name} — ${match.dosage} (${match.price})`
      : "Not in the price list — set to 0, type the price if needed";

    const tdTotal = document.createElement("td");
    tdTotal.className = "num";
    const totalBox = document.createElement("div");
    totalBox.className = "cell-scroll total";
    tdTotal.append(totalBox);

    const tdAct = document.createElement("td");
    tdAct.className = "act";
    const fill = document.createElement("button");
    fill.type = "button";
    fill.className = "row-fill";
    fill.textContent = "Fill";

    const state = { price: NaN, total: NaN };
    const recalc = () => {
      state.price = parseFloat(String(input.value).replace(/,/g, ""));
      const qty = parseQty(r.qty);
      input.classList.toggle("empty", isNaN(state.price));
      input.classList.toggle("zero", state.price === 0);
      state.total =
        isNaN(state.price) || isNaN(qty) ? NaN : state.price * qty;
      totalBox.textContent = isNaN(state.total) ? "—" : fmtMoney(state.total);
      totalBox.classList.toggle("alert", isNaN(state.total));
    };
    input.addEventListener("input", () => {
      priceEdits[key] = input.value;
      recalc();
      saveState();
    });
    fill.addEventListener("click", () =>
      fillMedRow(fill, r, state.price, state.total),
    );
    tdPrice.append(input);
    tdAct.append(fill);
    recalc();
    tr.append(tdName, tdStr, tdFreq, tdQty, tdPrice, tdTotal, tdAct);
    tbody.append(tr);
  });
  table.append(tbody);
  card.append(table);
  panel.append(card);
}
function render() {
  const panel = $("fieldPanel");
  panel.innerHTML = `<div class="panel-title">${titles[activeTab]}</div>`;
  const hasFillAll =
    activeTab === "vitals" || activeTab === "obgyn" || activeTab === "patient";
  $("fillBtn").hidden = !hasFillAll;
  if (hasFillAll) $("fillBtn").disabled = false;
  if (activeTab === "patient") {
    renderPatient(panel);
    return;
  }
  if (activeTab === "orders") {
    renderOrders(panel);
    return;
  }
  if (activeTab === "meds") {
    renderMeds(panel);
    return;
  }
  if (activeTab === "exam") {
    $("fillBtn").hidden = true;
    const card = document.createElement("section");
    card.className = "exam-card";
    const label = document.createElement("label");
    label.textContent = "Text to enter";
    label.htmlFor = "examText";
    const input = document.createElement("input");
    input.id = "examText";
    input.type = "text";
    input.className = "exam-input";
    input.placeholder = "Essentially normal";
    input.value = examTextValue || DEFAULT_EXAM;
    input.autocomplete = "off";
    input.addEventListener("input", () => {
      examTextValue = input.value;
      examPreviewReady = false;
      examPreviewPhrase = "";
      const apply = $("examApply");
      if (apply) apply.disabled = true;
      const note = $("reviewNote");
      if (note) note.textContent = "Preview matches again.";
      const statusBox = $("examStatus");
      if (statusBox && !statusBox.querySelector(".result"))
        statusBox.textContent = "Preview matches again.";
      saveState();
    });
    const saveRow = document.createElement("div");
    saveRow.className = "exam-save-row";
    const save = document.createElement("button");
    save.className = "save-default";
    save.type = "button";
    save.textContent = "Save as default";
    save.addEventListener("click", async () => {
      const value = input.value.trim();
      if (!value) {
        $("status").textContent = "ENTER TEXT FIRST";
        return;
      }
      await chrome.storage.local.set({ examDefault: value });
      $("status").textContent = "DEFAULT SAVED";
      const statusBox = $("examStatus");
      if (statusBox)
        statusBox.textContent = `Saved "${value}" as your default.`;
    });
    saveRow.append(save);
    const actions = document.createElement("div");
    actions.className = "exam-actions";
    const preview = document.createElement("button");
    preview.className = "preview";
    preview.type = "button";
    preview.textContent = "Preview matches";
    const apply = document.createElement("button");
    apply.id = "examApply";
    apply.className = "exam-apply";
    apply.type = "button";
    apply.textContent = "Fill all";
    apply.disabled =
      !examPreviewReady ||
      examPreviewPhrase !== (examTextValue || DEFAULT_EXAM).trim();
    preview.addEventListener("click", previewMatches);
    apply.addEventListener("click", () => fillExam());
    actions.append(preview, apply);
    const statusBox = document.createElement("div");
    statusBox.id = "examStatus";
    statusBox.className = "exam-status";
    statusBox.innerHTML =
      '<div class="match-box" id="matchBox" hidden><div class="match-title" id="matchTitle">Matches on this page</div><div class="counts"><div class="count"><strong id="textCount">0</strong><span>Empty text fields</span></div><div class="count"><strong id="checkboxCount">0</strong><span>Matching checkboxes</span></div><div class="count"><strong id="radioCount">0</strong><span>Matching radios</span></div></div><div class="review-note" id="reviewNote">Preview the matches, then fill.</div></div><div id="examStatusMsg">Preview the matches, then fill.</div>';
    card.append(label, input, saveRow, actions, statusBox);
    panel.append(card);
    return;
  }
  const wrap = document.createElement("div");
  wrap.className = "fields";
  groups[activeTab].forEach((key) => {
    const item = document.createElement("div");
    item.className = "field";
    const label = document.createElement("label");
    label.textContent = pretty(key);
    const input = document.createElement("input");
    input.dataset.key = key;
    input.value = record[key] ?? "";
    input.placeholder = "Not provided";
    input.classList.toggle("empty", !input.value);
    input.classList.toggle("zero", isZero(input.value));
    input.addEventListener("input", () => {
      record[key] = input.value;
      input.classList.toggle("empty", !input.value);
      input.classList.toggle("zero", isZero(input.value));
      saveState();
    });
    item.append(label, input);
    wrap.append(item);
  });
  panel.append(wrap);
}
async function ensureContent() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error("No active tab");
  let frameIds = [0];
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      files: ["content.js"],
    });
    const ids = results.map((r) => r.frameId).filter((id) => id !== undefined);
    if (ids.length) frameIds = ids;
  } catch (e) {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content.js"],
    });
  }
  tab.frameIds = frameIds;
  return tab;
}
async function sendToFrames(tab, message) {
  const settled = await Promise.allSettled(
    tab.frameIds.map((frameId) =>
      chrome.tabs.sendMessage(tab.id, message, { frameId }),
    ),
  );
  return settled
    .filter((r) => r.status === "fulfilled" && r.value)
    .map((r) => r.value);
}
async function previewMatches() {
  const text = ($("examText")?.value || "").trim();
  if (!text) {
    $("status").textContent = "ENTER TEXT FIRST";
    return;
  }
  try {
    const tab = await ensureContent();
    const responses = await sendToFrames(tab, {
      type: "PATIENT_AUTOFILL_PREVIEW",
      text,
    });
    const result = { text: 0, checkbox: 0, radio: 0 };
    responses.forEach((r) => {
      result.text += r.text || 0;
      result.checkbox += r.checkbox || 0;
      result.radio += r.radio || 0;
    });
    const matchBox = $("matchBox");
    const statusMsg = $("examStatusMsg");
    if (matchBox) matchBox.hidden = false;
    if (statusMsg) statusMsg.hidden = true;
    $("textCount").textContent = result.text;
    $("checkboxCount").textContent = result.checkbox;
    $("radioCount").textContent = result.radio;
    $("reviewNote").textContent = "Review before filling.";
    $("matchTitle").textContent = "Matches on this page";
    lastPreview = result;
    examPreviewReady = true;
    examPreviewPhrase = text;
    const apply = $("examApply");
    if (apply) apply.disabled = false;
    $("status").textContent = "PREVIEW READY";
  } catch (e) {
    examPreviewReady = false;
    examPreviewPhrase = "";
    const apply = $("examApply");
    if (apply) apply.disabled = true;
    $("status").textContent = "PREVIEW FAILED";
    const statusMsg = $("examStatusMsg");
    if (statusMsg) {
      statusMsg.hidden = false;
      statusMsg.textContent =
        "Could not inspect this page. Refresh it and try again.";
    }
    const matchBox = $("matchBox");
    if (matchBox) matchBox.hidden = true;
    console.error(e);
  }
}
async function fillExam() {
  const text = ($("examText")?.value || "").trim();
  if (!text) {
    $("status").textContent = "ENTER TEXT FIRST";
    return;
  }
  if (!examPreviewReady || examPreviewPhrase !== text) {
    $("status").textContent = "PREVIEW FIRST";
    const statusMsg = $("examStatusMsg");
    if (statusMsg) {
      statusMsg.hidden = false;
      statusMsg.textContent = "Preview matches first.";
    }
    return;
  }
  try {
    const tab = await ensureContent();
    const doctor = String(record.DOCTOR || "").trim();
    const responses = await sendToFrames(tab, {
      type: "PATIENT_AUTOFILL_EXAM",
      text,
      doctor,
    });
    const response = {
      textFilled: 0,
      checkboxSelected: 0,
      radioSelected: 0,
      doctorMatched: null,
    };
    responses.forEach((r) => {
      response.textFilled += r.textFilled || 0;
      response.checkboxSelected += r.checkboxSelected || 0;
      response.radioSelected += r.radioSelected || 0;
      if (r.doctorMatched === true) response.doctorMatched = true;
      else if (r.doctorMatched === false && response.doctorMatched === null)
        response.doctorMatched = false;
    });
    $("matchTitle").textContent = "Filled";
    $("textCount").textContent = response.textFilled;
    $("checkboxCount").textContent = response.checkboxSelected;
    $("radioCount").textContent = response.radioSelected;
    if (response.doctorMatched === false) {
      $("status").textContent = "DOCTOR NOT FOUND";
      $("reviewNote").textContent =
        `Filled ${response.textFilled} empty text fields; selected ${response.checkboxSelected} checkboxes and ${response.radioSelected} radio buttons. Doctor "${doctor}" was not found in Administered By or Name of Attending Provider.`;
    } else {
      $("status").textContent = `FILLED ${response.textFilled}`;
      $("reviewNote").textContent =
        `Filled ${response.textFilled} empty text fields; selected ${response.checkboxSelected} checkboxes and ${response.radioSelected} radio buttons.`;
    }
    examPreviewReady = false;
    examPreviewPhrase = "";
    const apply = $("examApply");
    if (apply) apply.disabled = true;
  } catch (e) {
    $("status").textContent = "FILL FAILED";
    console.error(e);
  }
}
document.querySelectorAll(".tab").forEach((btn) =>
  btn.addEventListener("click", async () => {
    document.querySelector(".tab.active")?.classList.remove("active");
    btn.classList.add("active");
    activeTab = btn.dataset.tab;
    await saveState();
    render();
  }),
);
let parseTimer;
$("rowInput").addEventListener("input", () => {
  clearTimeout(parseTimer);
  parseTimer = setTimeout(parse, 150);
});
$("clearBtn").addEventListener("click", async () => {
  record = {};
  priceEdits = {};
  examTextValue = "";
  examPreviewReady = false;
  examPreviewPhrase = "";
  $("rowInput").value = "";
  $("parseInfo").textContent = "No row loaded";
  $("status").textContent = "CLEARED";
  await chrome.storage.local.remove("patientAutofillState");
  activeTab = "patient";
  document.querySelector(".tab.active")?.classList.remove("active");
  document.querySelector('[data-tab="patient"]').classList.add("active");
  render();
});
$("fillBtn").addEventListener("click", async () => {
  try {
    const tab = await ensureContent();
    const values = {};
    const isInfo = activeTab === "patient";
    const keysToFill = isInfo
      ? INFO_KEYS
      : activeTab === "obgyn"
        ? groups.obgyn
        : [...groups.vitals, "DOCTOR"];
    keysToFill.forEach((k) => {
      const v = record[k];
      if (v !== undefined && String(v).trim() !== "")
        values[k] = String(v).trim();
    });
    if (!Object.keys(values).length) {
      $("status").textContent = "NO VALUES TO FILL";
      return;
    }
    const responses = await sendToFrames(tab, {
      type: isInfo ? "PATIENT_AUTOFILL_INFO" : "PATIENT_AUTOFILL",
      values,
    });
    const filledKeys = new Set(responses.flatMap((r) => r.filledKeys || []));
    const missing = Object.keys(values).filter((k) => !filledKeys.has(k));
    $("status").textContent = missing.length
      ? `FILLED ${filledKeys.size} · MISSING ${missing.length}`
      : `FILLED ${filledKeys.size}`;
    if (missing.length) console.warn("Fields not found:", missing);
  } catch (e) {
    $("status").textContent = "FILL FAILED";
    console.error(e);
  }
});
async function init() {
  await loadColumns();
  await loadPrices();
  const saved = await chrome.storage.local.get([
    "patientAutofillState",
    "examDefault",
  ]);
  const state = saved.patientAutofillState || {};
  $("rowInput").value = state.rawRow || "";
  record = state.record || {};
  priceEdits = state.priceEdits || {};
  examTextValue = state.examText ?? saved.examDefault ?? DEFAULT_EXAM;
  activeTab = state.activeTab || "patient";
  const active = document.querySelector(`[data-tab="${activeTab}"]`);
  if (active) {
    document.querySelector(".tab.active")?.classList.remove("active");
    active.classList.add("active");
  } else activeTab = "patient";
  if ($("rowInput").value) {
    const cells = splitRow($("rowInput").value);
    const selected = Object.keys(record).filter((k) =>
      String(record[k] || "").trim(),
    ).length;
    $("parseInfo").textContent =
      `${cells.length} columns read · ${selected} needed values kept`;
    $("status").textContent = "RESTORED";
  }
  render();
}
init();
