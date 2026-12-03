(() => {
  if (window.__patientAutofillListenerV4) return;
  window.__patientAutofillListenerV4 = true;
  const aliases = {
    SYSTOLIC: ["blood pressure systolic", "systolic", "bp systolic", "sbp"],
    DIASTOLIC: ["blood pressure diastolic", "diastolic", "bp diastolic", "dbp"],
    RR: ["respiratory rate", "respiration rate", "rr"],
    TEMPERATURE: ["body temperature", "temperature", "temp"],
    HR: ["heart rate", "hr"],
    HEIGHT: ["height"],
    WEIGHT: ["weight"],
    BMI: ["bmi"],
    PX_LNAME: ["last name", "surname", "patient last name"],
    PX_FNAME: ["first name", "given name", "patient first name"],
    PX_MNAME: ["middle name"],
    PX_DOB: ["date of birth", "birth date", "dob"],
    PX_SEX: ["sex", "gender"],
    AGE: ["age"],
    PX_CONTACTNO: ["contact number", "mobile number", "phone number"],
    PX_PIN: ["patient pin", "member pin", "pin"],
    BLOOD_TPYE: ["blood type", "blood group"],
    PX_BIRTH_PLACE: ["place of birth", "birth place"],
    BARANGAY: ["barangay"],
    ADDRESS: ["address"],
    CHIEF_COMPLAIN: ["chief complaint", "chief complain", "complaint"],
    MEDICAL_HISTORY: ["medical history"],
    FAMILY_HISTORY: ["family history"],
    MENARCHE_PERIOD: ["menarche"],
    LAST_MENS_PERIOD: [
      "date of last menstrual period",
      "last menstrual period date",
      "last mens period",
    ],
    DELIVERY_TYP: ["type of delivery", "delivery type", "delivery typ"],
    PERIOD_DURATION: ["duration of last menstrual period", "period duration"],
    MENS_INTERVAL: [
      "interval or cycle of menstruation in number of days",
      "interval or cycle of menstruation",
      "mens interval",
      "menstrual cycle",
    ],
    PADS_PER_DAY: ["number of pads used per day", "pads per day"],
    ONSET_SEX_IC: ["onset of sexual intercourse"],
    BIRTH_CTRL_METHOD: ["birth control method used", "birth control method"],
    MENOPAUSE_AGE: ["age of menopause", "menopause age"],
    PREG_CNT: [
      "number of pregancy to date gravidity",
      "number of pregnancy to date gravidity",
      "gravidity",
      "preg cnt",
    ],
    DELIVERY_CNT: [
      "number of delivery to date parity",
      "parity",
      "delivery cnt",
    ],
    FULL_TERM_CNT: [
      "number of full term pregnancy",
      "full term pregnancy",
      "full term cnt",
    ],
    PREMATURE_CNT: [
      "number of premature pregancy",
      "number of premature pregnancy",
      "premature pregnancy",
      "premature cnt",
    ],
    ABORTION_CNT: ["number of abortion", "abortion cnt"],
    LIV_CHILDREN_CNT: [
      "numbber of living children",
      "number of living children",
      "living children",
      "liv children cnt",
    ],
    ICD_CODE: ["icd code", "diagnosis code"],
    ICD_DESC: ["diagnosis description", "icd description"],
    DOCTOR: [
      "administered by",
      "name of attending provider",
      "attending provider",
      "doctor",
      "physician",
    ],
    MED_NAME: ["medicine name", "medication name", "drug name"],
    MED_QTY: ["medicine quantity", "medication quantity", "quantity"],
    INS_QUANTITY: ["instruction quantity", "prescription quantity"],
    INS_STRENGTH: ["strength"],
    INS_FREQUENCY: ["frequency", "dosage frequency"],
  };
  const normalize = (s) =>
    String(s || "")
      .toLowerCase()
      .replace(/[*:：]/g, " ")
      .replace(/[_-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  function isHiddenByAncestor(el) {
    let cur = el;
    while (cur && cur !== document.documentElement) {
      const cs = getComputedStyle(cur);
      if (
        cs.display === "none" ||
        cs.visibility === "hidden" ||
        parseFloat(cs.opacity) === 0
      )
        return true;
      if (
        cur.hasAttribute("hidden") ||
        cur.getAttribute("aria-hidden") === "true"
      )
        return true;
      cur = cur.parentElement;
    }
    return false;
  }
  const visible = (el) =>
    !el.disabled &&
    !isHiddenByAncestor(el) &&
    (el.getClientRects().length > 0 ||
      el.offsetParent !== null ||
      !!el.closest('.modal.show,.modal.in,[role="dialog"]'));
  function getSearchRoots() {
    const modals = [
      ...document.querySelectorAll(
        '.modal.show,.modal.in,.modal[style*="display: block"],[role="dialog"]:not([aria-hidden="true"])',
      ),
    ].filter((el) => !isHiddenByAncestor(el));
    return modals.length ? [...modals, document] : [document];
  }
  function queryAllFromRoots(selector) {
    const seen = new Set();
    const out = [];
    for (const root of getSearchRoots()) {
      for (const el of root.querySelectorAll(selector)) {
        if (!seen.has(el)) {
          seen.add(el);
          out.push(el);
        }
      }
    }
    return out;
  }
  function labelText(el) {
    const parts = [];
    if (el.labels)
      [...el.labels].forEach((x) => parts.push(x.innerText || x.textContent));
    for (const a of ["aria-label", "placeholder", "name", "id", "title"])
      if (el.getAttribute(a)) parts.push(el.getAttribute(a));
    const own = el.closest("label");
    if (own) parts.push(own.innerText || own.textContent);
    const parent = el.closest(
      "tr,.form-group,.form-row,.field,.input-group,.question,fieldset",
    );
    if (parent) {
      [...parent.querySelectorAll("label,legend,th,td,span,p")]
        .slice(0, 12)
        .forEach((x) => {
          if (!x.contains(el)) parts.push(x.innerText || x.textContent);
        });
    }
    const td = el.closest("td");
    if (td && td.previousElementSibling)
      parts.push(
        td.previousElementSibling.innerText ||
          td.previousElementSibling.textContent,
      );
    return normalize(parts.join(" "));
  }
  function triggerChange(el) {
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
    if (window.jQuery) {
      window.jQuery(el).trigger("input").trigger("change").trigger("blur");
    }
  }
  function setValue(el, value) {
    const proto =
      el instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
    if (setter) setter.call(el, value);
    else el.value = value;
    triggerChange(el);
  }
  function score(el, terms) {
    let best = 0;
    const text = labelText(el);
    const cleanedText = text.replace(/[?*:]/g, "").trim();
    for (const term of terms) {
      const t = normalize(term);
      if (!t) continue;
      if (cleanedText === t) best = Math.max(best, 100);
      else if (cleanedText.startsWith(t + " ") || cleanedText.endsWith(" " + t))
        best = Math.max(best, 85);
      else if (cleanedText.includes(t)) best = Math.max(best, 75);
      else if (t.includes(cleanedText) && cleanedText.length > 4)
        best = Math.max(best, 45);
    }
    if (best >= 45 && el.closest('.modal.show,.modal.in,[role="dialog"]'))
      best += 10;
    return best;
  }

  const exactNames = {
    SYSTOLIC: ["pSystolic_PEPERT"],
    DIASTOLIC: ["pDiastolic_PEPERT"],
    HR: ["pHr_PEPERT"],
    RR: ["pRr_PEPERT"],
    TEMPERATURE: ["pTemp_PEPERT"],
    HEIGHT: ["pHeight_PEPERT"],
    WEIGHT: ["pWeight_PEPERT"],
    BMI: ["pBMI_PEPERT"],
    BLOOD_TPYE: ["pBloodType_BLOODTYPE"],
    MENARCHE_PERIOD: ["pMenarchePeriod_MENSHIST"],
    LAST_MENS_PERIOD: ["pLastMensPeriod_MENSHIST"],
    DELIVERY_TYP: ["pDeliveryTyp_PREGHIST"],
    PERIOD_DURATION: ["pPeriodDuration_MENSHIST"],
    MENS_INTERVAL: ["pMensInterval_MENSHIST"],
    PADS_PER_DAY: ["pPadsPerDay_MENSHIST"],
    ONSET_SEX_IC: ["pOnsetSexIc_MENSHIST"],
    BIRTH_CTRL_METHOD: ["pBirthCtrlMethod_MENSHIST"],
    MENOPAUSE_AGE: ["pMenopauseAge_MENSHIST"],
    PREG_CNT: ["pPregCnt_PREGHIST"],
    DELIVERY_CNT: ["pDeliveryCnt_PREGHIST"],
    FULL_TERM_CNT: ["pFullTermCnt_PREGHIST"],
    PREMATURE_CNT: ["pPrematureCnt_PREGHIST"],
    ABORTION_CNT: ["pAbortionCnt_PREGHIST"],
    LIV_CHILDREN_CNT: ["pLivChildrenCnt_PREGHIST"],
  };
  const nameTokens = {
    MENARCHE_PERIOD: "menarche",
    LAST_MENS_PERIOD: "lastmens",
    DELIVERY_TYP: "deliverytyp",
    PERIOD_DURATION: "perioddur",
    MENS_INTERVAL: "mensinterval",
    PADS_PER_DAY: "padsperday",
    ONSET_SEX_IC: "onsetsex",
    BIRTH_CTRL_METHOD: "birthctrl",
    MENOPAUSE_AGE: "menopauseage",
    PREG_CNT: "pregcnt",
    DELIVERY_CNT: "deliverycnt",
    FULL_TERM_CNT: "fulltermcnt",
    PREMATURE_CNT: "prematurecnt",
    ABORTION_CNT: "abortioncnt",
    LIV_CHILDREN_CNT: "livchildrencnt",
  };
  const flat = (s) =>
    String(s || "")
      .toLowerCase()
      .replace(/^e_/, "")
      .replace(/[^a-z0-9]/g, "");
  const isFillable = (el) => {
    const t = (el.getAttribute("type") || "text").toLowerCase();
    return (
      el.tagName === "SELECT" ||
      el.tagName === "TEXTAREA" ||
      ![
        "hidden",
        "submit",
        "button",
        "checkbox",
        "radio",
        "image",
        "reset",
        "file",
      ].includes(t)
    );
  };
  function isOnTop(el) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    const x = r.left + r.width / 2,
      y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false;
    const top = document.elementFromPoint(x, y);
    return !!top && (top === el || el.contains(top) || top.contains(el));
  }
  function pickBest(cands) {
    if (!cands.length) return null;
    const vis = cands.filter(visible);
    const pool = vis.length ? vis : cands;
    return (
      pool.find(isOnTop) ||
      pool.find((el) => el.closest('.modal.show,.modal.in,[role="dialog"]')) ||
      pool[pool.length - 1]
    );
  }
  function findExactTarget(key) {
    const names = exactNames[key];
    if (!names) return null;
    const wanted = names.map(flat);
    const token = nameTokens[key];
    const inputs = queryAllFromRoots("input, select, textarea").filter(
      isFillable,
    );
    const exact = inputs.filter(
      (el) =>
        wanted.includes(flat(el.getAttribute("name"))) ||
        wanted.includes(flat(el.getAttribute("id"))),
    );
    if (exact.length) return pickBest(exact);
    if (token) {
      const fuzzy = inputs.filter(
        (el) =>
          flat(el.getAttribute("name")).includes(token) ||
          flat(el.getAttribute("id")).includes(token),
      );
      if (fuzzy.length) return pickBest(fuzzy);
    }
    return null;
  }
  function nearLabel(el) {
    const td = el.closest("td,th");
    if (td && td.previousElementSibling)
      return normalize(
        td.previousElementSibling.innerText ||
          td.previousElementSibling.textContent,
      )
        .replace(/[?]/g, "")
        .trim();
    let prev = el.previousElementSibling;
    while (prev) {
      const txt = normalize(prev.innerText || prev.textContent);
      if (txt) return txt.replace(/[?]/g, "").trim();
      prev = prev.previousElementSibling;
    }
    const wrap = el.parentElement;
    if (wrap && wrap.previousElementSibling)
      return normalize(
        wrap.previousElementSibling.innerText ||
          wrap.previousElementSibling.textContent,
      )
        .replace(/[?]/g, "")
        .trim();
    return "";
  }
  function nearScore(el, terms) {
    const text = nearLabel(el);
    if (!text) return 0;
    let best = 0;
    for (const term of terms) {
      const t = normalize(term);
      if (!t) continue;
      if (text === t) best = Math.max(best, 110);
      else if (text.startsWith(t + " ") || text.endsWith(" " + t))
        best = Math.max(best, 90);
      else if (text.includes(t)) best = Math.max(best, 80);
    }
    return best;
  }
  function findTarget(terms) {
    const list = queryAllFromRoots("input,textarea,select")
      .filter(isFillable)
      .filter(visible);
    let best = null,
      bestScore = 0;
    for (const el of list) {
      const s = Math.max(score(el, terms), nearScore(el, terms));
      if (s > bestScore) {
        best = el;
        bestScore = s;
      }
    }
    return bestScore >= 60 ? best : null;
  }
  function formatDate(v) {
    const t = String(v || "").trim();
    const pad = (n) => String(n).padStart(2, "0");
    let m = t.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/);
    if (m) return `${pad(m[2])}/${pad(m[3])}/${m[1]}`;
    m = t.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/);
    if (m) {
      const y = m[3].length === 2 ? "20" + m[3] : m[3];
      return `${pad(m[1])}/${pad(m[2])}/${y}`;
    }
    const d = new Date(t);
    if (!isNaN(d))
      return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()}`;
    return t;
  }
  const deliverySynonyms = {
    NSD: ["normal spontaneous", "vaginal", "normal"],
    NORMAL: ["normal spontaneous", "vaginal", "normal"],
    VAGINAL: ["vaginal", "normal spontaneous", "normal"],
    CS: ["caesarean", "cesarean", "c section", "cs"],
    "C-SECTION": ["caesarean", "cesarean", "c section", "cs"],
    CESAREAN: ["caesarean", "cesarean", "c section", "cs"],
    CAESAREAN: ["caesarean", "cesarean", "c section", "cs"],
  };
  function matchDeliveryOption(target, value) {
    const options = [...target.options].filter(
      (o) =>
        String(o.value || "").trim() !== "" &&
        !normalize(o.textContent).startsWith("-- select"),
    );
    const direct = matchSelectOption(target, value);
    if (direct) return direct;
    const syn =
      deliverySynonyms[
        String(value || "")
          .trim()
          .toUpperCase()
      ] || [];
    for (const term of syn) {
      const found = options.find(
        (o) =>
          normalize(o.textContent).includes(term) ||
          normalize(o.value).includes(term),
      );
      if (found) return found;
    }
    return null;
  }
  function matchSelectOption(target, value) {
    const clean = (s) =>
      normalize(s)
        .replace(/^dr\.?\s+/i, "")
        .replace(/\(.*?\)/g, "")
        .replace(/[.,]/g, " ")
        .replace(/\b(md|jr|sr|ii|iii|iv)\b/gi, " ")
        .replace(/\s+/g, " ")
        .trim();
    const rawTarget = normalize(value);
    const cleanTarget = clean(value);
    if (!cleanTarget) return null;
    const words = cleanTarget.split(" ").filter(Boolean);
    const longWords = words.filter((w) => w.length > 1);
    const options = [...target.options].filter((o) => {
      const txt = normalize(o.textContent);
      return (
        String(o.value || "").trim() !== "" && !txt.startsWith("-- select")
      );
    });
    return (
      options.find(
        (o) =>
          normalize(o.textContent) === rawTarget ||
          normalize(o.value) === rawTarget,
      ) ||
      options.find(
        (o) =>
          clean(o.textContent) === cleanTarget ||
          clean(o.value) === cleanTarget,
      ) ||
      options.find((o) => {
        const opt = clean(o.textContent);
        if (opt.includes(cleanTarget) || cleanTarget.includes(opt)) return true;
        if (longWords.length >= 2 && longWords.every((w) => opt.includes(w)))
          return true;
        const last = words[words.length - 1];
        const first = words[0];
        return (
          words.length >= 2 &&
          last &&
          first &&
          opt.includes(last) &&
          opt.includes(first)
        );
      })
    );
  }
  function fillDoctorSelects(value) {
    const terms = [
      "administered by",
      "name of attending provider",
      "attending provider",
      "doctor",
      "physician",
    ];
    const docSelects = queryAllFromRoots("select").filter((el) => {
      if (!visible(el)) return false;
      if (el.id === "e_personnel_temp_id" || el.name === "personnel_temp_id")
        return true;
      if (score(el, terms) >= 45) return true;
      const row = el.closest(
        "tr,.form-group,.form-row,.field,.input-group,.question,fieldset",
      );
      const rowText = normalize(row?.innerText || row?.textContent || "");
      return terms.some((t) => rowText.includes(normalize(t)));
    });
    if (!docSelects.length) return null;
    let anyMatched = false;
    docSelects.forEach((sel) => {
      const opt = matchSelectOption(sel, value);
      if (opt) {
        sel.value = opt.value;
        triggerChange(sel);
        anyMatched = true;
      }
    });
    return anyMatched;
  }
  function getControlText(el) {
    const texts = [];
    if (el.labels) {
      for (const label of el.labels)
        texts.push(label.innerText || label.textContent);
    }
    const label = el.closest("label");
    if (label) texts.push(label.innerText || label.textContent);
    texts.push(el.getAttribute("aria-label"), el.getAttribute("title"));
    let parent = el.parentElement;
    for (let i = 0; parent && i < 4; i++) {
      const controls = parent.querySelectorAll(
        'input[type="checkbox"],input[type="radio"]',
      );
      if (controls.length > 1) break;
      if (controls.length === 1)
        texts.push(parent.innerText || parent.textContent);
      parent = parent.parentElement;
    }
    return texts.filter(Boolean);
  }
  function matchesPhrase(el, target) {
    return getControlText(el).some((t) => normalize(t) === target);
  }
  function radioGroupHasChecked(el) {
    if (!el.name) return el.checked;
    const root = el.form || document;
    return [...root.querySelectorAll('input[type="radio"]')].some(
      (r) => r.name === el.name && r.checked,
    );
  }
  function examTargets(phrase) {
    const target = normalize(phrase);
    const text = queryAllFromRoots(
      'input:not([type]),input[type="text"],textarea',
    ).filter(
      (el) =>
        !el.disabled &&
        !el.readOnly &&
        el.getClientRects().length > 0 &&
        !String(el.value || "").trim(),
    );
    const checkboxes = queryAllFromRoots('input[type="checkbox"]').filter(
      (el) => !el.disabled && !el.checked && matchesPhrase(el, target),
    );
    const radios = [];
    queryAllFromRoots('input[type="radio"]').forEach((el) => {
      if (el.disabled) return;
      if (radioGroupHasChecked(el)) return;
      if (!matchesPhrase(el, target)) return;
      const already =
        el.name && radios.some((r) => r.name === el.name && r.form === el.form);
      if (!already) radios.push(el);
    });
    return { text, checkboxes, radios };
  }

  // ---------- Patient Info tab: first/middle/last name, birthday, sex, barangay ----------
  const INFO_LABELS = {
    PX_FNAME: ["first name"],
    PX_MNAME: ["middle name"],
    PX_LNAME: ["last name"],
    PX_EXTNAME: ["suffix", "extension name", "ext name"],
    PX_DOB: ["birth date", "birthdate", "date of birth", "birthday"],
    PX_SEX: ["sex", "gender"],
    BARANGAY: ["barangay"],
    BLOOD_TPYE: ["blood type"],
  };
  const INFO_SELECT_KEYS = ["PX_EXTNAME", "BARANGAY", "BLOOD_TPYE"];
  const INFO_FIELD_SEL =
    'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="image"]):not([type="reset"]):not([type="file"]),select,textarea';
  function controlGroupCount(root) {
    const keys = new Set();
    root.querySelectorAll(INFO_FIELD_SEL).forEach((c) => {
      const t = (c.getAttribute("type") || "").toLowerCase();
      keys.add(
        (t === "radio" || t === "checkbox") && c.name ? t + ":" + c.name : c,
      );
    });
    return keys.size;
  }
  function textWithoutControls(root) {
    const clone = root.cloneNode(true);
    clone
      .querySelectorAll("select,option,textarea,input,script,style")
      .forEach((n) => n.remove());
    return normalize(clone.textContent);
  }
  // The text of the form row that holds only this control (e.g. "last name", "birth date mm/dd/yyyy")
  function rowLabelFor(el) {
    const explicit = [];
    if (el.labels) [...el.labels].forEach((l) => explicit.push(l.textContent));
    if (el.getAttribute("aria-label"))
      explicit.push(el.getAttribute("aria-label"));
    const ex = normalize(explicit.join(" "));
    if (ex) return ex;
    let cur = el.parentElement,
      label = "";
    while (cur && cur !== document.body && cur !== document.documentElement) {
      if (controlGroupCount(cur) !== 1) break;
      const t = textWithoutControls(cur);
      if (t) label = t;
      cur = cur.parentElement;
    }
    return label;
  }
  function infoScore(label, terms) {
    if (!label) return 0;
    let best = 0;
    for (const t of terms) {
      if (label === t) best = Math.max(best, 100);
      else if (label.startsWith(t + " ")) best = Math.max(best, 60);
    }
    return best;
  }
  function findInfoTarget(key) {
    const terms = INFO_LABELS[key];
    const sel = INFO_SELECT_KEYS.includes(key)
      ? "select"
      : 'input:not([type]),input[type="text"],input[type="date"],input[type="tel"]';
    const pool = queryAllFromRoots(sel).filter((el) => !el.disabled);
    let best = 0,
      cands = [];
    for (const el of pool) {
      const s = infoScore(rowLabelFor(el), terms);
      if (s > best) {
        best = s;
        cands = [el];
      } else if (s > 0 && s === best) cands.push(el);
    }
    return best ? pickInfo(cands) : null;
  }
  function pickInfo(cands) {
    const vis = cands.filter(visible);
    const pool = vis.length ? vis : cands;
    return (
      pool.find(isOnTop) ||
      pool.find((el) => el.closest('.modal.show,.modal.in,[role="dialog"]')) ||
      pool[0]
    );
  }
  function parseDOB(v) {
    const t = String(v || "").trim();
    if (!t) return null;
    const ok = (y, m, d) =>
      y >= 1900 && m >= 1 && m <= 12 && d >= 1 && d <= 31 ? { y, m, d } : null;
    let m = t.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/);
    if (m) return ok(+m[1], +m[2], +m[3]);
    m = t.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/);
    if (m) {
      let a = +m[1],
        b = +m[2],
        y = +m[3];
      if (m[3].length === 2)
        y += y > new Date().getFullYear() % 100 ? 1900 : 2000;
      return a > 12 && b <= 12 ? ok(y, b, a) : ok(y, a, b); // MM/DD/YYYY unless the first part can only be a day
    }
    if (/^\d{5}$/.test(t)) {
      // Excel date serial
      const d = new Date(Math.round((+t - 25569) * 86400000));
      return ok(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    }
    const d = new Date(t);
    return isNaN(d) ? null : ok(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }
  function matchBarangay(sel, value) {
    const key = (s) =>
      normalize(
        String(s || "")
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, ""),
      )
        .replace(/\(.*?\)/g, " ")
        .replace(/\b(barangay|brgy|brg|bgy)\b\.?/g, " ")
        .replace(/[.,]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    const t = key(value);
    if (!t) return null;
    const opts = [...sel.options].filter((o) => {
      const txt = normalize(o.textContent);
      return (
        String(o.value || "").trim() !== "" &&
        !txt.startsWith("-- select") &&
        !txt.startsWith("select")
      );
    });
    const exact = opts.find((o) => key(o.textContent) === t);
    if (exact) return exact;
    const wb = (a, b) =>
      new RegExp(
        "(^| )" + b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "( |$)",
      ).test(a);
    const part = opts.filter((o) => {
      const k = key(o.textContent);
      return k && (wb(k, t) || wb(t, k));
    });
    return part.length === 1 ? part[0] : null; // ambiguous or no match -> leave it for the user
  }
  const selectableOptions = (sel) =>
    [...sel.options].filter(
      (o) =>
        String(o.value || "").trim() !== "" &&
        !/^\s*-+\s*select/i.test(o.textContent),
    );
  function matchSuffix(sel, value) {
    const up = (s) =>
      String(s || "")
        .trim()
        .toUpperCase()
        .replace(/\s+/g, " ");
    const raw = up(value);
    if (!raw) return null;
    const opts = selectableOptions(sel);
    if (["N/A", "NA", "NONE", "NOT APPLICABLE"].includes(raw))
      return opts.find((o) => up(o.textContent) === "NOT APPLICABLE") || null;
    const nodots = (s) => s.replace(/\./g, "");
    // exact text first (so JR / JR. / JR II / JRA never get mixed up), then the same ignoring dots
    return (
      opts.find((o) => up(o.textContent) === raw) ||
      opts.find((o) => nodots(up(o.textContent)) === nodots(raw)) ||
      null
    );
  }
  function bloodKey(v) {
    let t = String(v || "")
      .toUpperCase()
      .replace(/[\u2212\u2013\u2014]/g, "-");
    t = t
      .replace(/POSITIVE|\bPOS\b/g, "+")
      .replace(/NEGATIVE|\bNEG\b/g, "-")
      .replace(/RH/g, "")
      .replace(/\s+/g, "")
      .replace(/([+-])VE$/, "$1");
    const m = t.match(/^(AB|A|B|O)([+-])$/);
    return m ? m[1] + m[2] : null; // "A" with no +/- is ambiguous -> null
  }
  function matchBloodType(sel, value) {
    const k = bloodKey(value);
    if (!k) return null;
    return (
      selectableOptions(sel).find((o) => bloodKey(o.textContent) === k) || null
    );
  }
  const INFO_SELECT_MATCHERS = {
    BARANGAY: matchBarangay,
    PX_EXTNAME: matchSuffix,
    BLOOD_TPYE: matchBloodType,
  };
  function radioTexts(r) {
    const out = [];
    if (r.labels) [...r.labels].forEach((l) => out.push(l.textContent));
    out.push(r.getAttribute("aria-label"), r.value);
    let n = r.nextSibling;
    while (n) {
      if (n.nodeType === 3) {
        if (n.textContent.trim()) {
          out.push(n.textContent);
          break;
        }
      } else if (n.nodeType === 1) {
        if (/^(INPUT|SELECT|TEXTAREA|BR)$/.test(n.tagName)) break;
        if ((n.textContent || "").trim()) {
          out.push(n.textContent);
          break;
        }
      }
      n = n.nextSibling;
    }
    return out.map(normalize).filter(Boolean);
  }
  const sexOfRadio = (r) => {
    const t = radioTexts(r);
    if (t.some((x) => x === "female" || x === "f")) return "F";
    if (t.some((x) => x === "male" || x === "m")) return "M";
    return null;
  };
  function normSex(v) {
    const t = normalize(v);
    if (t === "m" || t === "male") return "M";
    if (t === "f" || t === "female") return "F";
    return null;
  }
  function fillSex(value) {
    const want = normSex(value);
    if (!want) return false;
    const groups = [];
    for (const r of queryAllFromRoots('input[type="radio"]')) {
      if (r.disabled) continue;
      let g = r.name
        ? groups.find((x) => x.name === r.name && x.form === r.form)
        : null;
      if (!g) {
        g = { name: r.name, form: r.form, radios: [] };
        groups.push(g);
      }
      g.radios.push(r);
    }
    let best = 0,
      picks = [];
    for (const g of groups) {
      const kinds = g.radios.map(sexOfRadio);
      if (!kinds.includes("M") || !kinds.includes("F")) continue;
      const s = infoScore(rowLabelFor(g.radios[0]), INFO_LABELS.PX_SEX)
        ? 100
        : 10;
      const radio = g.radios[kinds.indexOf(want)];
      if (s > best) {
        best = s;
        picks = [radio];
      } else if (s === best) picks.push(radio);
    }
    if (!picks.length) return false;
    const radio = pickBest(picks);
    if (!radio.checked) radio.click();
    return radio.checked;
  }
  function fillInfoField(key, value) {
    if (key === "PX_SEX") return fillSex(value);
    const el = findInfoTarget(key);
    if (!el) return false;
    if (INFO_SELECT_MATCHERS[key]) {
      const opt = INFO_SELECT_MATCHERS[key](el, value);
      if (!opt) return false; // no safe match -> leave the dropdown alone
      el.selectedIndex = opt.index;
      triggerChange(el);
      return true;
    }
    if (key === "PX_DOB") {
      const d = parseDOB(value);
      if (!d) return false;
      const pad = (n) => String(n).padStart(2, "0");
      setValue(
        el,
        el.type === "date"
          ? `${d.y}-${pad(d.m)}-${pad(d.d)}`
          : `${pad(d.m)}/${pad(d.d)}/${d.y}`,
      );
      return true;
    }
    setValue(el, value);
    return true;
  }

  // ---- Medicine form (works inside modals; matched by the row's label text) ----
  const MED_LABELS = {
    MED_QTY: ["number of medicines prescribed"],
    MED_PRICE: ["drug actual price look", "drug actual price"],
    MED_TOTAL: ["total amount price of medicine issued"],
    INS_FREQUENCY: ["frequency of medicine per instruction"],
    DISPENSER: ["dispensing personnel"],
  };
  function findMedTarget(key) {
    const terms = MED_LABELS[key];
    const sel =
      key === "DISPENSER"
        ? "select"
        : 'input:not([type]),input[type="text"],input[type="number"],textarea';
    const pool = queryAllFromRoots(sel).filter((el) => !el.disabled);
    let best = 0,
      cands = [];
    for (const el of pool) {
      const s = infoScore(rowLabelFor(el), terms);
      if (s > best) {
        best = s;
        cands = [el];
      } else if (s > 0 && s === best) cands.push(el);
    }
    return best ? pickInfo(cands) : null;
  }
  function fillMedField(key, value) {
    const el = findMedTarget(key === "DOCTOR" ? "DISPENSER" : key);
    if (!el) return false;
    if (el.tagName === "SELECT") {
      const opt = matchSelectOption(el, value);
      if (!opt) return false;
      el.value = opt.value;
      triggerChange(el);
      return true;
    }
    setValue(el, String(value));
    return true;
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === "PATIENT_AUTOFILL_MED") {
      const filledKeys = [],
        missing = [];
      for (const [key, v] of Object.entries(msg.values || {})) {
        if (v === undefined || String(v).trim() === "") continue;
        let ok = false;
        try {
          ok = fillMedField(key, String(v).trim());
        } catch (e) {
          console.error(e);
        }
        (ok ? filledKeys : missing).push(key);
      }
      sendResponse({ filledKeys, missing });
      return true;
    }
    if (msg?.type === "PATIENT_AUTOFILL_INFO") {
      const values = msg.values || {};
      const filledKeys = [],
        missing = [];
      for (const key of Object.keys(INFO_LABELS)) {
        // only these six fields are ever touched
        const v = values[key];
        if (v === undefined || String(v).trim() === "") continue;
        let ok = false;
        try {
          ok = fillInfoField(key, String(v).trim());
        } catch (e) {
          console.error(e);
        }
        (ok ? filledKeys : missing).push(key);
      }
      sendResponse({ filled: filledKeys.length, missing, filledKeys });
      return true;
    }
    if (msg?.type === "PATIENT_AUTOFILL_PREVIEW_FIELDS") {
      const entries = msg.values || {};
      const report = [];

      for (const [key, value] of Object.entries(entries)) {
        if (key === "IS_MENOPAUSE") continue;

        if (key === "DOCTOR") {
          const terms = [
            "administered by",
            "name of attending provider",
            "attending provider",
            "doctor",
            "physician",
          ];
          const docSelects = queryAllFromRoots("select").filter((el) => {
            if (!visible(el)) return false;
            if (
              el.id === "e_personnel_temp_id" ||
              el.name === "personnel_temp_id"
            )
              return true;
            if (score(el, terms) >= 45) return true;
            const row = el.closest(
              "tr,.form-group,.form-row,.field,.input-group,.question,fieldset",
            );
            const rowText = normalize(row?.innerText || row?.textContent || "");
            return terms.some((t) => rowText.includes(normalize(t)));
          });
          report.push({
            key,
            found: docSelects.length > 0,
            name:
              docSelects.length > 0
                ? docSelects[0].name || docSelects[0].id
                : null,
          });
          continue;
        }

        const terms = aliases[key] || [key.replaceAll("_", " ").toLowerCase()];
        const target = findExactTarget(key) || findTarget(terms);

        if (target) {
          report.push({
            key,
            found: true,
            name: target.getAttribute("name") || target.id,
            type: target.tagName,
          });
        } else {
          report.push({ key, found: false });
        }
      }
      sendResponse({ report });
      return true;
    }
    if (msg?.type === "PATIENT_AUTOFILL") {
      let filled = 0;
      const missing = [];
      const filledKeys = [];
      const entries = msg.values || {};

      for (const [key, value] of Object.entries(entries)) {
        if (key === "IS_MENOPAUSE") continue;

        if (key === "DOCTOR") {
          const matched = fillDoctorSelects(value);
          if (matched) {
            filled++;
            filledKeys.push(key);
          } else missing.push(key);
          continue;
        }

        const terms = aliases[key] || [key.replaceAll("_", " ").toLowerCase()];
        const target = findExactTarget(key) || findTarget(terms);

        if (!target) {
          missing.push(key);
          continue;
        }

        if (target.tagName === "SELECT") {
          const option =
            key === "DELIVERY_TYP"
              ? matchDeliveryOption(target, value)
              : matchSelectOption(target, value);
          if (option) {
            target.value = option.value;
            triggerChange(target);
            filled++;
            filledKeys.push(key);
          } else missing.push(key);
        } else {
          setValue(
            target,
            key === "LAST_MENS_PERIOD" ? formatDate(value) : value,
          );
          filled++;
          filledKeys.push(key);
        }
      }
      sendResponse({ filled, missing, filledKeys });
      return true;
    }
    if (msg?.type === "PATIENT_AUTOFILL_PREVIEW") {
      const e = examTargets(msg.text || "");
      sendResponse({
        text: e.text.length,
        checkbox: e.checkboxes.length,
        radio: e.radios.length,
      });
      return true;
    }
    if (msg?.type === "PATIENT_AUTOFILL_EXAM") {
      const e = examTargets(msg.text || "");
      e.text.forEach((el) => setValue(el, msg.text));
      e.checkboxes.forEach((el) => {
        if (!el.checked) el.click();
      });
      e.radios.forEach((el) => {
        if (!el.checked) el.click();
      });
      const doctorMatched = msg.doctor ? fillDoctorSelects(msg.doctor) : null;
      sendResponse({
        textFilled: e.text.length,
        checkboxSelected: e.checkboxes.filter((el) => el.checked).length,
        radioSelected: e.radios.filter((el) => el.checked).length,
        doctorMatched,
      });
      return true;
    }
  });
})();
