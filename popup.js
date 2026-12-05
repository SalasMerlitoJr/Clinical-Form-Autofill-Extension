const $ = (id) => document.getElementById(id);
let columns = [];
let record = {};
let activeTab = "patient";
let examTextValue = "";
let pinHyphens = false;
let priceList = [];
let priceEdits = {};
let consultDate = "";
let consultTier = "T1";
let consultCaravan = "SCHOOL CARAVAN";
const DEFAULT_EXAM = "Essentially normal";
const DEFAULT_CARAVAN = "SCHOOL CARAVAN";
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
    "PX_PIN",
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
    "IS_MENOPAUSE",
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
const MENSTRUAL_RECORD_KEYS = [
  "MENARCHE_PERIOD",
  "LAST_MENS_PERIOD",
  "PERIOD_DURATION",
  "MENS_INTERVAL",
  "PADS_PER_DAY",
  "ONSET_SEX_IC",
  "BIRTH_CTRL_METHOD",
  "IS_MENOPAUSE",
  "MENOPAUSE_AGE",
];
const PREGNANCY_RECORD_KEYS = [
  "PREG_CNT",
  "DELIVERY_CNT",
  "DELIVERY_TYP",
  "FULL_TERM_CNT",
  "PREMATURE_CNT",
  "ABORTION_CNT",
  "LIV_CHILDREN_CNT",
];
const titles = {
  patient: "PATIENT INFO",
  consultation: "CONSULTATION",
  vitals: "VITAL SIGNS",
  obgyn: "MENS & PREG",
  exam: "PHY & SYS",
  orders: "DOCTOR'S ORDER",
  soap: "SOAP",
  meds: "MEDICINE",
  credits: "CREDITS",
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
      pinHyphens,
      priceEdits,
      consultDate,
      consultTier,
      consultCaravan,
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
      record[key] = keepNewlines.has(key)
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
function isZeroish(v) {
  const t = String(v ?? "")
    .trim()
    .toLowerCase();
  if (!t) return true;
  if (/^(n\/?a|none|null|nil|no|false|n|-+)$/.test(t)) return true;
  const nums = t.match(/\d+(?:[.,]\d+)?/g);
  if (!nums) return false;
  return nums.every((n) => parseFloat(n.replace(",", ".")) === 0);
}
function allZeroish(keys) {
  return keys.every((k) => isZeroish(record[k]));
}
function isMale() {
  const sex = String(record.PX_SEX || "")
    .trim()
    .toLowerCase();
  return sex === "m" || sex === "male";
}

/* ---------- Click-to-copy for preview values ---------- */
let copyStatusClassTimer;
async function copyToClipboard(text) {
  const value = String(text || "").trim();
  if (!value || value === "Empty") return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch (e) {
    console.warn("Clipboard API failed, using fallback", e);
  }
  // Fallback for browsers that block the async Clipboard API in popups.
  try {
    const temp = document.createElement("textarea");
    temp.value = value;
    temp.setAttribute("readonly", "");
    temp.style.position = "fixed";
    temp.style.top = "0";
    temp.style.left = "-9999px";
    document.body.append(temp);
    temp.select();
    temp.setSelectionRange(0, temp.value.length);
    const ok = document.execCommand("copy");
    temp.remove();
    return ok;
  } catch (e) {
    console.error(e);
    return false;
  }
}
function flashCopied(line) {
  line.classList.remove("just-copied");
  void line.offsetWidth; // restart the highlight animation
  line.classList.add("just-copied");
  setTimeout(() => line.classList.remove("just-copied"), 700);
}
function makeCopyable(line, textEl, label) {
  line.classList.add("copyable");
  line.title = `Click to copy ${label}`;
  line.addEventListener("click", async (e) => {
    if (e.target.closest("button")) return; // keep the PIN hyphen toggle working
    const text = String(textEl.textContent || "").trim();
    const status = $("status");
    if (!text || text === "Empty") {
      if (status) status.textContent = "NOTHING TO COPY";
      return;
    }
    const ok = await copyToClipboard(text);
    if (ok) {
      flashCopied(line);
      if (status) {
        status.textContent = `COPIED ${label.toUpperCase()}`;
        status.classList.add("copied-status");
        clearTimeout(copyStatusClassTimer);
        copyStatusClassTimer = setTimeout(
          () => status.classList.remove("copied-status"),
          900,
        );
      }
    } else if (status) {
      status.textContent = "COPY FAILED";
    }
  });
}
function addInfoLine(parent, label, value, copyable = false) {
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
  if (copyable) makeCopyable(line, val, label);
  parent.append(line);
}
function pinSource() {
  return String(record.PX_PIN || record.PX_PIN_CEC || "").trim();
}
function formatPin(value) {
  return pinHyphens ? value : value.replace(/-/g, "");
}
function addPinLine(parent) {
  const raw = pinSource();
  const line = document.createElement("div");
  line.className = "info-line";
  const name = document.createElement("span");
  name.className = "info-label";
  name.textContent = "PIN";
  const val = document.createElement("span");
  val.className = "info-value pin-value";
  const text = document.createElement("span");
  text.className = "pin-text";
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "pin-toggle";
  toggle.title = "Toggle hyphens in PIN";
  const update = () => {
    const shown = formatPin(raw);
    text.textContent = shown || "Empty";
    text.classList.toggle("alert", isBad(shown));
    toggle.textContent = pinHyphens ? "HYPHENS ON" : "HYPHENS OFF";
    toggle.setAttribute("aria-pressed", String(pinHyphens));
  };
  toggle.addEventListener("click", () => {
    pinHyphens = !pinHyphens;
    update();
    saveState();
  });
  update();
  val.append(text, toggle);
  line.append(name, val);
  makeCopyable(line, text, "PIN");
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
  addPinLine(card);
  addInfoLine(card, "First Name", record.PX_FNAME, true);
  addInfoLine(card, "Middle Name", record.PX_MNAME, true);
  addInfoLine(card, "Last Name", record.PX_LNAME, true);
  addInfoLine(card, "Ext Name", record.PX_EXTNAME, true);
  addInfoLine(card, "Birthday", record.PX_DOB, true);
  addInfoLine(card, "Sex", record.PX_SEX, true);
  addInfoLine(card, "Age", record.AGE, true);
  addInfoLine(card, "Blood Type", record.BLOOD_TPYE, true);
  addInfoLine(card, "Barangay", record.BARANGAY, true);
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
  addInfoLine(card, "ICD Code", record.ICD_CODE, true);
  addInfoLine(card, "ICD Description", record.ICD_DESC, true);
  addInfoLine(card, "Doctor", record.DOCTOR, true);
  panel.append(card);
}

/* ---------- Consultation tab ---------- */
const CONSULT_FIELD_NAMES = {
  GENERAL: "General checkbox",
  YAKAP: "Yakap checkbox",
  CONSENT: "Patient Consent - Yes radio",
  DATE: "Consultation date",
  HEIGHT: "Height",
  WEIGHT: "Weight",
  CHIEF_COMPLAIN: "Chief complaint",
  DOCTOR: "Name of Attending Provider",
};
function todayLocal() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function buildChiefComplaint() {
  return [
    consultTier,
    String(consultCaravan || "").trim(),
    String(record.ICD_DESC || "").trim(),
  ]
    .filter(Boolean)
    .join(" - ");
}
function saveDefaultButton(label, onSave) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "save-default";
  btn.textContent = label;
  btn.addEventListener("click", onSave);
  return btn;
}
function renderConsultation(panel) {
  const stack = document.createElement("div");
  stack.className = "consult-stack";

  const caravan = document.createElement("section");
  caravan.className = "section";
  const caravanCard = document.createElement("section");
  caravanCard.className = "compact-info";

  const preview = document.createElement("div");
  preview.className = "consult-preview";
  preview.textContent = `Chief complaint: ${buildChiefComplaint()}`;

  // Date, moved here from Consultation Details
  const dateRow = document.createElement("div");
  dateRow.className = "consult-setting";
  const dateLabel = document.createElement("label");
  dateLabel.textContent = "Date";
  dateLabel.htmlFor = "consultDate";
  const dateInput = document.createElement("input");
  dateInput.id = "consultDate";
  dateInput.type = "date";
  dateInput.className = "consult-input";
  dateInput.value = consultDate;
  dateInput.addEventListener("input", () => {
    consultDate = dateInput.value;
    saveState();
  });
  dateRow.append(
    dateLabel,
    dateInput,
    saveDefaultButton("Save as default", async () => {
      if (!consultDate) {
        $("status").textContent = "ENTER DATE FIRST";
        return;
      }
      await chrome.storage.local.set({ consultDateDefault: consultDate });
      $("status").textContent = "DATE DEFAULT SAVED";
    }),
  );

  const tierRow = document.createElement("div");
  tierRow.className = "consult-setting tier-row";
  const tierLabel = document.createElement("label");
  tierLabel.textContent = "Type";
  const tierToggle = document.createElement("div");
  tierToggle.className = "tier-toggle";
  const tierButtons = {};
  ["T1", "T2"].forEach((tier) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tier-btn";
    btn.textContent = tier;
    btn.classList.toggle("active", consultTier === tier);
    btn.setAttribute("aria-pressed", String(consultTier === tier));
    btn.addEventListener("click", () => {
      consultTier = tier;
      Object.entries(tierButtons).forEach(([key, b]) => {
        b.classList.toggle("active", key === tier);
        b.setAttribute("aria-pressed", String(key === tier));
      });
      preview.textContent = `Chief complaint: ${buildChiefComplaint()}`;
      saveState();
    });
    tierButtons[tier] = btn;
    tierToggle.append(btn);
  });
  tierRow.append(tierLabel, tierToggle);

  const caravanRow = document.createElement("div");
  caravanRow.className = "consult-setting";
  const caravanLabel = document.createElement("label");
  caravanLabel.textContent = "Caravan Name";
  caravanLabel.htmlFor = "consultCaravan";
  const caravanInput = document.createElement("input");
  caravanInput.id = "consultCaravan";
  caravanInput.type = "text";
  caravanInput.className = "consult-input";
  caravanInput.value = consultCaravan;
  caravanInput.placeholder = DEFAULT_CARAVAN;
  caravanInput.addEventListener("input", () => {
    consultCaravan = caravanInput.value;
    preview.textContent = `Chief complaint: ${buildChiefComplaint()}`;
    saveState();
  });
  caravanRow.append(
    caravanLabel,
    caravanInput,
    saveDefaultButton("Save as default", async () => {
      const value = String(consultCaravan || "").trim();
      if (!value) {
        $("status").textContent = "ENTER CARAVAN NAME FIRST";
        return;
      }
      await chrome.storage.local.set({ consultCaravanDefault: value });
      $("status").textContent = "CARAVAN DEFAULT SAVED";
    }),
  );

  caravanCard.append(dateRow, tierRow, caravanRow, preview);
  caravan.append(caravanCard);

  stack.append(caravan);
  panel.append(stack);
}
async function fillConsultation() {
  try {
    const tab = await ensureContent();
    const chief = buildChiefComplaint();
    const values = { checkboxes: ["General", "Yakap"], consent: true };
    if (String(consultDate || "").trim())
      values.date = String(consultDate).trim();
    ["HEIGHT", "WEIGHT"].forEach((key) => {
      const v = record[key];
      if (v !== undefined && String(v).trim() !== "")
        values[key] = String(v).trim();
    });
    if (chief) values.CHIEF_COMPLAIN = chief;
    if (String(record.DOCTOR || "").trim())
      values.DOCTOR = String(record.DOCTOR).trim();

    const responses = await sendToFrames(tab, {
      type: "PATIENT_AUTOFILL_CONSULT",
      values,
    });
    const filled = new Set(responses.flatMap((r) => r.filledKeys || []));
    const expected = [];
    values.checkboxes.forEach((name) => expected.push(name.toUpperCase()));
    if (values.consent) expected.push("CONSENT");
    if (values.date) expected.push("DATE");
    ["HEIGHT", "WEIGHT", "CHIEF_COMPLAIN", "DOCTOR"].forEach((k) => {
      if (values[k]) expected.push(k);
    });
    const missing = expected.filter((k) => !filled.has(k));
    $("status").textContent = missing.length
      ? `FILLED ${filled.size} · MISSING ${missing.length}`
      : `FILLED ${filled.size}`;
    if (missing.length)
      console.warn(
        "Consultation fields not found:",
        missing.map((k) => CONSULT_FIELD_NAMES[k]),
      );
  } catch (e) {
    $("status").textContent = "FILL FAILED";
    console.error(e);
  }
}

/* ---------- Credits tab ---------- */
// Edit these details to personalise the credits page.
const CREDITS = {
  developer: "ジュビリー",
  users: ["セラフィム", "ユネコ", "ケンジ", "ジョン", "クリス"],
  // role: "Developer & Designer",
  // note: "",
  links: [
    // { label: "Facebook", url: "https://facebook.com/your.profile" },
    // { label: "Email", url: "mailto:you@example.com" },
  ],
  year: new Date().getFullYear(),
};
function renderCredits(panel) {
  const card = document.createElement("section");
  card.className = "credits-card";
  const manifest = chrome.runtime.getManifest();
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };
  const logo = el("img", "credits-logo");
  logo.src = "icons/icon128.png";
  logo.alt = "";
  card.append(
    logo,
    el("div", "credits-app", manifest.name),
    el("div", "credits-ver", `VERSION ${manifest.version}`),
    el("div", "credits-divider"),
    el("div", "credits-role", "Developed by"),
    el("div", "credits-name gradient-text glow", CREDITS.developer),
    // el("div", "credits-role", CREDITS.role),
    // el("div", "credits-note", CREDITS.note),
  );
  if (CREDITS.users.length) {
    card.append(el("div", "credits-divider"), el("div", "credits-role", "Top Demanding Amputa"));
    const list = el("div", "credits-users");
    CREDITS.users.forEach((u, i) => {
      const chip = el("span", "credits-user");
      chip.style.setProperty("--i", i);
      const txt = el("span", "gradient-text glow", u);
      txt.style.animationDuration = `${4 + i * 0.4}s`;
      chip.append(txt);
      list.append(chip);
    });
    card.append(list);
  }
  if (CREDITS.links.length) {
    const links = el("div", "credits-links");
    CREDITS.links.forEach((l) => {
      const a = el("a", "", l.label);
      a.href = l.url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      links.append(a);
    });
    card.append(links);
  }
  card.append(
    el("div", "credits-divider"),
    el("div", "credits-foot", `© ${CREDITS.year}. Baby boys sa DMITS`),
  );
  panel.append(card);
}

/* ---------- SOAP tab ---------- */
const SOAP_ADVICE_TEXT = "N/A";
const SOAP_FIELD_NAMES = {
  SOAP_LAB: "Prescribed Laboratory - Not Applicable checkbox",
  SOAP_MGMT: "Management Record - Not Applicable dropdown",
  SOAP_ADVICE: "Doctor's Advice - remarks box",
};
function renderSoap(panel) {
  const card = document.createElement("section");
  card.className = "compact-info orders";
  addInfoLine(card, "Prescribed Lab", '"Not Applicable"');
  addInfoLine(card, "Management", '"Not Applicable"');
  addInfoLine(card, "Doctor's Advice", `"${SOAP_ADVICE_TEXT}"`);
  const note = document.createElement("div");
  note.className = "exam-status";
  note.id = "soapStatusMsg";
  note.textContent =
    "Fill all does these three on the SOAP page. The advice box is only filled when it is empty.";
  card.append(note);
  panel.append(card);
}
async function fillSoap() {
  try {
    const tab = await ensureContent();
    const responses = await sendToFrames(tab, {
      type: "PATIENT_AUTOFILL_SOAP",
      advice: SOAP_ADVICE_TEXT,
    });
    const filled = new Set(responses.flatMap((r) => r.filledKeys || []));
    const skipped = new Set(responses.flatMap((r) => r.skippedKeys || []));
    const missing = Object.keys(SOAP_FIELD_NAMES).filter(
      (k) => !filled.has(k) && !skipped.has(k),
    );
    let msg = missing.length
      ? `FILLED ${filled.size} · MISSING ${missing.length}`
      : `FILLED ${filled.size}`;
    if (skipped.size) msg += "\nADVICE ALREADY HAS TEXT";
    $("status").textContent = msg;
    if (missing.length)
      console.warn(
        "SOAP fields not found:",
        missing.map((k) => SOAP_FIELD_NAMES[k]),
      );
  } catch (e) {
    $("status").textContent = "FILL FAILED";
    console.error(e);
  }
}

/* ---------- Medicine tab ---------- */
const STOP_WORDS = new Set(["acid", "and", "with", "the", "for"]);
const FORM_WORDS = [
  "tablet",
  "capsule",
  "syrup",
  "suspension",
  "drops",
  "cream",
  "ointment",
  "solution",
  "powder",
  "granules",
  "inhaler",
  "injection",
  "gel",
  "lotion",
];
const parsePrice = (s) => parseFloat(String(s || "").replace(/[^0-9.]/g, ""));
const normText = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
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
  return FORM_WORDS.filter(
    (w) =>
      t.includes(w) ||
      (w === "tablet" && /\btab\b/.test(t)) ||
      (w === "capsule" && /\bcap\b/.test(t)),
  );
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
  String(v || "")
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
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
  const count = Math.max(
    names.length,
    strengths.length,
    freqs.length,
    qtys.length,
  );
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
  "₱" +
  cents(n).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const wholeOnly = (n) => String(Math.trunc(cents(n))); // decimals dropped, never rounded up
const parseQty = (q) => {
  const m = String(q || "")
    .replace(/,/g, "")
    .match(/\d+(?:\.\d+)?/);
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
  MED_DATE: "Date of Medicine Dispensed",
  MED_DISPENSED: "If Medicine Dispensed - Yes radio",
  INS_FREQUENCY: "Frequency",
  DOCTOR: "Dispensing Personnel",
};
async function fillMedRow(btn, row, price, total) {
  const values = { MED_DISPENSED: "YES" };
  const qty = parseQty(row.qty);
  if (!isNaN(qty)) values.MED_QTY = wholeOnly(qty);
  if (!isNaN(price)) values.MED_PRICE = wholeOnly(price);
  if (!isNaN(total)) values.MED_TOTAL = wholeOnly(total);
  if (row.freq.trim()) values.INS_FREQUENCY = row.freq.trim();
  if (String(record.DOCTOR || "").trim())
    values.DOCTOR = String(record.DOCTOR).trim();
  let savedConsultDate = "";
  try {
    const saved = await chrome.storage.local.get("consultDateDefault");
    savedConsultDate = saved.consultDateDefault || "";
  } catch (e) {
    console.warn("Could not read consultation date default", e);
  }
  const dispenseDate = String(savedConsultDate || consultDate || "").trim();
  if (dispenseDate) values.MED_DATE = dispenseDate;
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
    "<colgroup>" +
    widths.map((w) => `<col style="width:${w}%">`).join("") +
    "</colgroup>" +
    '<thead><tr><th>Name</th><th>Strength</th><th>Freq</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Total</th><th class="act">Action</th></tr></thead>';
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
      state.total = isNaN(state.price) || isNaN(qty) ? NaN : state.price * qty;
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
function makeField(key) {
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
  return item;
}
function makeFieldGrid(keys) {
  const wrap = document.createElement("div");
  wrap.className = "fields";
  keys.forEach((key) => wrap.append(makeField(key)));
  return wrap;
}
function renderObgyn(panel) {
  if (isMale()) {
    const card = document.createElement("section");
    card.className = "compact-info";
    emptyNote(card, "Unavailable for this gender");
    panel.append(card);
    return;
  }
  [
    [
      "Menstrual History",
      [
        "MENARCHE_PERIOD",
        "LAST_MENS_PERIOD",
        "PERIOD_DURATION",
        "MENS_INTERVAL",
        "PADS_PER_DAY",
        "ONSET_SEX_IC",
        "BIRTH_CTRL_METHOD",
        "IS_MENOPAUSE",
        "MENOPAUSE_AGE",
      ],
    ],
    [
      "Pregnancy History",
      [
        "PREG_CNT",
        "DELIVERY_CNT",
        "DELIVERY_TYP",
        "FULL_TERM_CNT",
        "PREMATURE_CNT",
        "ABORTION_CNT",
        "LIV_CHILDREN_CNT",
      ],
    ],
  ].forEach(([title, keys]) => {
    const section = document.createElement("section");
    section.className = "section";
    const heading = document.createElement("h2");
    heading.className = "section-title";
    heading.textContent = title;
    section.append(heading, makeFieldGrid(keys));
    panel.append(section);
  });
}
function render() {
  const panel = $("fieldPanel");
  panel.innerHTML = `<div class="panel-title">${titles[activeTab]}</div>`;
  panel.scrollTop = 0;
  const hasFillAll =
    activeTab === "vitals" ||
    activeTab === "obgyn" ||
    activeTab === "patient" ||
    activeTab === "consultation" ||
    activeTab === "exam" ||
    activeTab === "soap";
  $("fillBtn").hidden = !hasFillAll;
  const footer = document.querySelector(".footer");
  if (footer) footer.hidden = !hasFillAll;
  if (hasFillAll) $("fillBtn").disabled = activeTab === "obgyn" && isMale();
  if (activeTab === "patient") {
    renderPatient(panel);
    return;
  }
  if (activeTab === "consultation") {
    renderConsultation(panel);
    return;
  }
  if (activeTab === "orders") {
    renderOrders(panel);
    return;
  }
  if (activeTab === "soap") {
    renderSoap(panel);
    return;
  }
  if (activeTab === "meds") {
    renderMeds(panel);
    return;
  }
  if (activeTab === "credits") {
    renderCredits(panel);
    return;
  }
  if (activeTab === "obgyn") {
    renderObgyn(panel);
    return;
  }
  if (activeTab === "exam") {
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
    const statusBox = document.createElement("div");
    statusBox.id = "examStatus";
    statusBox.className = "exam-status";
    statusBox.innerHTML =
      '<div id="examStatusMsg">Fill all enters the text in empty fields and selects matching checkboxes and radios.</div>';
    card.append(label, input, saveRow, statusBox);
    panel.append(card);
    return;
  }
  panel.append(makeFieldGrid(groups[activeTab]));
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
async function fillExam() {
  const text = ($("examText")?.value || "").trim();
  if (!text) {
    $("status").textContent = "ENTER TEXT FIRST";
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
    const summary = `${response.textFilled} text · ${response.checkboxSelected} check · ${response.radioSelected} radio`;
    const statusMsg = $("examStatusMsg");
    if (response.doctorMatched === false) {
      $("status").textContent = `DOCTOR NOT FOUND\n${summary}`;
      if (statusMsg)
        statusMsg.textContent = `Doctor "${doctor}" was not found in Administered By or Name of Attending Provider.`;
    } else {
      $("status").textContent = `FILLED ${response.textFilled}\n${summary}`;
      if (statusMsg)
        statusMsg.textContent =
          "Fill all enters the text in empty fields and selects matching checkboxes and radios.";
    }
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
  $("rowInput").value = "";
  $("parseInfo").textContent = "No row loaded";
  $("status").textContent = "CLEARED";
  await chrome.storage.local.remove("patientAutofillState");
  const consultDefaults = await chrome.storage.local.get([
    "consultDateDefault",
    "consultCaravanDefault",
  ]);
  consultDate = consultDefaults.consultDateDefault || todayLocal();
  consultTier = "T1";
  consultCaravan = consultDefaults.consultCaravanDefault || DEFAULT_CARAVAN;
  activeTab = "patient";
  document.querySelector(".tab.active")?.classList.remove("active");
  document.querySelector('[data-tab="patient"]').classList.add("active");
  render();
});
$("fillBtn").addEventListener("click", async () => {
  if (activeTab === "exam") {
    await fillExam();
    return;
  }
  if (activeTab === "soap") {
    await fillSoap();
    return;
  }
  if (activeTab === "consultation") {
    await fillConsultation();
    return;
  }
  if (activeTab === "obgyn" && isMale()) {
    $("status").textContent = "UNAVAILABLE FOR THIS GENDER";
    return;
  }
  try {
    const tab = await ensureContent();
    const values = {};
    const isInfo = activeTab === "patient";
    const keysToFill = isInfo
      ? INFO_KEYS
      : activeTab === "obgyn"
        ? groups.obgyn.filter((k) => k !== "IS_MENOPAUSE")
        : [...groups.vitals, "DOCTOR"];
    keysToFill.forEach((k) => {
      const v = record[k];
      if (v !== undefined && String(v).trim() !== "")
        values[k] = String(v).trim();
    });
    if (activeTab === "obgyn") {
      const sex = String(record.PX_SEX || "")
        .trim()
        .toLowerCase();
      const female = sex === "f" || sex === "female";
      if (female) {
        values.MENSTRUAL_APPLICABLE = allZeroish(MENSTRUAL_RECORD_KEYS)
          ? "NO"
          : "YES";
        values.PREG_APPLICABLE = allZeroish(PREGNANCY_RECORD_KEYS)
          ? "NO"
          : "YES";
      }
    }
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
    "consultDateDefault",
    "consultCaravanDefault",
  ]);
  const state = saved.patientAutofillState || {};
  $("rowInput").value = state.rawRow || "";
  record = state.record || {};
  priceEdits = state.priceEdits || {};
  examTextValue = state.examText ?? saved.examDefault ?? DEFAULT_EXAM;
  pinHyphens = state.pinHyphens ?? false;
  consultDate = state.consultDate || saved.consultDateDefault || todayLocal();
  consultTier = state.consultTier || "T1";
  consultCaravan =
    state.consultCaravan || saved.consultCaravanDefault || DEFAULT_CARAVAN;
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

