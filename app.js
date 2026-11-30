"use strict";

// Amounts are stored in haléře. Dates use UTC day arithmetic and local "today".
const dayLength = 86400000;
const storageKey = "vydajovy-kalendar-config-v1";
const maxAmountCents = 99999999999;
const currency = new Intl.NumberFormat("cs-CZ", { style: "currency", currency: "CZK" });
const shortDate = new Intl.DateTimeFormat("cs-CZ", { dateStyle: "medium", timeZone: "UTC" });
const dayLabel = new Intl.DateTimeFormat("cs-CZ", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const monthLabel = new Intl.DateTimeFormat("cs-CZ", { month: "long", timeZone: "UTC" });
const money = cents => currency.format(cents / 100);
const dateKey = timestamp => new Date(timestamp).toISOString().slice(0, 10);

function parseMoney(value) {
  const text = value.trim();
  if (!/^-?(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[,.]\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.replace(/[ \u00a0\u202f]/g, "").split(/[,.]/);
  const cents = Number(whole) * 100 + (text.startsWith("-") ? -1 : 1) * Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && Math.abs(cents) <= maxAmountCents ? cents : null;
}

function readDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && dateKey(timestamp) === value ? timestamp : null;
}

function followingMonth(month) {
  const next = new Date(month);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return next;
}

function monthDate(month, day, next = followingMonth(month)) {
  const lastDay = (next - month) / dayLength;
  return month.getTime() + (Math.min(day, lastDay) - 1) * dayLength;
}

function nextPayday(start, day) {
  const month = new Date(start);
  month.setUTCDate(1);
  const date = monthDate(month, day);
  return date > start ? date : monthDate(followingMonth(month), day);
}

function isIntegerBetween(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

function validateConfig(input) {
  if (input?.version !== 1) throw new Error("Konfigurace musí mít version: 1.");
  if (input.paydayDay !== null && !isIntegerBetween(input.paydayDay, 1, 31)) {
    throw new Error("paydayDay musí být číslo od 1 do 31 nebo null.");
  }
  if (typeof input.includeInvestments !== "boolean" || !Array.isArray(input.payments)) {
    throw new Error("Chybí přepínač includeInvestments nebo seznam payments.");
  }
  const ids = new Set();
  const payments = input.payments.map((rule, index) => {
    const invalid = reason => { throw new Error("Platba " + (index + 1) + ": " + reason); };
    if (!rule || typeof rule !== "object") invalid("očekávám záznam v JSON.");
    const { id, name, amountCents, day, month, enabled, investment } = rule;
    if (typeof id !== "string" || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(id) || ids.has(id)) {
      invalid("id musí být jedinečné a složené z malých písmen a–z, číslic a pomlček.");
    }
    if (typeof name !== "string" || !name.trim() || name.length > 120) invalid("název musí mít 1 až 120 znaků.");
    if (!isIntegerBetween(amountCents, 0, maxAmountCents)) invalid("amountCents musí být nezáporná celá částka v haléřích.");
    if (!isIntegerBetween(day, 1, 31)) invalid("day musí být číslo od 1 do 31.");
    if (month !== null && !isIntegerBetween(month, 1, 12)) invalid("month musí být číslo od 1 do 12 nebo null.");
    if (typeof enabled !== "boolean" || typeof investment !== "boolean") invalid("enabled a investment musí být true nebo false.");
    ids.add(id);
    return { id, name: name.trim(), amountCents, day, month, enabled, investment };
  });
  return { version: 1, paydayDay: input.paydayDay, includeInvestments: input.includeInvestments, payments };
}

function readSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved) {
      return {
        config: validateConfig(saved.config),
        skipped: Array.isArray(saved.skipped) ? saved.skipped.filter(key => typeof key === "string") : [],
      };
    }
  } catch {
    // A blank configuration is usable even when storage is unavailable.
  }
  return { config: { version: 1, paydayDay: null, includeInvestments: true, payments: [] }, skipped: [] };
}

function schedule(rules, start, end, investments, skipped) {
  if (start === null || end === null || end <= start) return [];
  const month = new Date(start);
  month.setUTCDate(1);
  const active = rules.filter(rule => rule.enabled && (investments || !rule.investment));
  const events = [];
  while (month.getTime() < end) {
    const nextMonth = followingMonth(month);
    for (const rule of active) {
      if (rule.month !== null && rule.month !== month.getUTCMonth() + 1) continue;
      const date = monthDate(month, rule.day, nextMonth);
      if (date < start || date >= end) continue;
      const key = rule.id + "@" + dateKey(date);
      events.push({ ...rule, date, key, skipped: skipped.has(key) });
    }
    month.setTime(nextMonth.getTime());
  }
  return events.sort((a, b) => a.date - b.date);
}

const $ = id => document.getElementById(id);
const balanceInput = $("balance");
const transferInput = $("transfer");
const startInput = $("start");
const paydayInput = $("payday");
const investmentsInput = $("investments");
const editor = $("editor");
const ruleForm = $("rule-form");
const paydayDayInput = $("payday-day");
const saved = readSettings();
let config = saved.config;
const skipped = new Set(saved.skipped);
let view = config.paydayDay === null ? "month" : "payday";
let paydayEdited = false;
let editingRuleId = null;

function saveSettings() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ config, skipped: [...skipped] }));
  } catch {
    $("storage-note").textContent = "Prohlížeč ukládání nepovolil. Nastavení můžeš stáhnout jako JSON.";
  }
}

function element(tag, text = "", className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}

function showInputState(start, payday, balance, transfer) {
  const invalidBalance = balance === null && balanceInput.value.trim() !== "";
  const invalidTransfer = transfer === null || transfer < 0;
  const invalidPayday = paydayInput.validity.badInput || (start !== null && payday !== null && payday < start);
  balanceInput.setAttribute("aria-invalid", invalidBalance);
  transferInput.setAttribute("aria-invalid", invalidTransfer);
  startInput.setAttribute("aria-invalid", start === null);
  paydayInput.setAttribute("aria-invalid", invalidPayday);

  const message = (start === null && "Zadej datum stavu účtu.") ||
    (invalidPayday && "Zadej datum výplaty v den stavu účtu nebo později.") ||
    (invalidBalance && "Zadej zůstatek jako částku v Kč.") ||
    (invalidTransfer && "Zadej převod jako nezápornou částku v Kč.");
  $("input-message").hidden = !message;
  $("input-message").textContent = message || "";
  return { validPeriod: start !== null && payday !== null && !invalidPayday, validAmount: balance !== null && !invalidTransfer };
}

function renderSummary(total, count, days, remaining) {
  $("scheduled").textContent = total === null ? "—" : money(total);
  $("scheduled-note").textContent = total === null ? "" : count === 0 ? "Žádné platby do výplaty" :
    count === 1 ? "1 platba do výplaty" : count + (count <= 4 ? " platby do výplaty" : " plateb do výplaty");
  $("remaining").textContent = remaining === null ? "—" : money(remaining);
  $("remaining-note").textContent = days === null ? "Zadej datum výplaty" : remaining === null ? "Zkontroluj údaje v kalkulačce" :
    remaining < 0 ? "Schodek do výplaty" : "Po plánovaných platbách a převodu";
  $("remaining").parentElement.classList.toggle("deficit", remaining !== null && remaining < 0);
  $("daily").textContent = remaining === null || days === 0 ? "—" : money(Math.max(0, Math.floor(remaining / days)));
  $("days").textContent = days === null ? "" : days === 1 ? "1 den v rozpočtu" : days + (days >= 2 && days <= 4 ? " dny v rozpočtu" : " dní v rozpočtu");
}

function renderPayment(event) {
  const row = element("div", "", event.skipped ? "payment skipped" : "payment");
  const name = element("div", event.name);
  const type = event.investment ? "Investice" : event.month ? "Roční platba" : "";
  if (type) name.append(element("span", type, "payment-type"));
  row.append(name, element("span", money(-event.amountCents), "payment-amount"));
  if (event.key) {
    const toggle = element("button", event.skipped ? "Započítat" : "Vynechat");
    toggle.type = "button";
    toggle.dataset.event = event.key;
    toggle.setAttribute("aria-label", toggle.textContent + " platbu " + event.name + " dne " + shortDate.format(event.date));
    row.append(toggle);
  }
  return row;
}

function totalExpenses(events) {
  return events.reduce((sum, event) => event.skipped ? sum : sum + event.amountCents, 0);
}

function renderTimeline(events, start, end, payday, available) {
  const timeline = $("timeline");
  timeline.replaceChildren();
  const hasPeriod = start !== null && end !== null && end >= start;
  $("period-total").hidden = !hasPeriod;
  if (!hasPeriod) {
    $("period").textContent = "";
    timeline.append(element("p", start === null ? "Zadej datum stavu účtu." : "Zadej datum výplaty v kalkulačce.", "empty"));
    return;
  }
  $("period-amount").textContent = money(totalExpenses(events));
  $("period").textContent = end === start ? "Výplata je v den stavu účtu." :
    shortDate.format(start) + " až " + shortDate.format(end - dayLength);
  if (!events.length) {
    timeline.append(element("p", config.payments.length ? "V tomto období nejsou naplánované žádné platby." :
      "V nastavení přidej první pravidelnou platbu nebo načti JSON.", "empty"));
    return;
  }
  const groups = new Map();
  for (const event of events) {
    if (!groups.has(event.date)) groups.set(event.date, []);
    groups.get(event.date).push(event);
  }
  let running = available;
  for (const [date, group] of groups) {
    const section = element("section", "", "date-group");
    section.append(element("h3", dayLabel.format(date)));
    for (const event of group) {
      section.append(renderPayment(event));
      if (running !== null && !event.skipped) running -= event.amountCents;
    }
    if (running !== null && date < payday) {
      section.append(element("p", "Po platbách " + money(running), running < 0 ? "day-balance negative" : "day-balance"));
    }
    timeline.append(section);
  }
}

function render() {
  const start = readDate(startInput.value);
  const payday = readDate(paydayInput.value);
  const balance = parseMoney(balanceInput.value);
  const transfer = transferInput.value.trim() === "" ? 0 : parseMoney(transferInput.value);
  const { validPeriod, validAmount } = showInputState(start, payday, balance, transfer);
  const days = validPeriod ? (payday - start) / dayLength : null;
  const toPayday = validPeriod ? schedule(config.payments, start, payday, config.includeInvestments, skipped) : [];
  const included = toPayday.filter(event => !event.skipped);
  const total = totalExpenses(included);
  const remaining = validPeriod && validAmount ? balance - transfer - total : null;
  renderSummary(validPeriod ? total : null, included.length, days, remaining);

  const end = view === "month" && start !== null ? start + 30 * dayLength : validPeriod ? payday : null;
  const visible = view === "month" ? schedule(config.payments, start, end, config.includeInvestments, skipped) : toPayday;
  if (start !== null && end !== null && transfer > 0) {
    visible.unshift({ name: "Jednorázový převod", amountCents: transfer, date: start });
  }
  renderTimeline(visible, start, end, validPeriod ? payday : null, validPeriod && validAmount ? balance : null);
}

function showConfigMessage(message, error = false) {
  const status = $("config-message");
  status.textContent = message;
  status.classList.toggle("input-message", error);
}

function formatMonth(month) {
  return monthLabel.format(Date.UTC(2000, month - 1, 1));
}

function showRuleForm(rule = null) {
  ruleForm.reset();
  $("rule-name").setCustomValidity("");
  $("rule-amount").setCustomValidity("");
  editingRuleId = rule?.id ?? null;
  $("rule-name").value = rule?.name ?? "";
  $("rule-amount").value = rule ? (rule.amountCents / 100).toFixed(2).replace(".", ",") : "";
  $("rule-day").value = rule?.day ?? "";
  $("rule-frequency").value = rule?.month ? "yearly" : "monthly";
  $("rule-month").value = rule?.month ?? 1;
  $("rule-month-field").hidden = !rule?.month;
  $("rule-enabled").checked = rule?.enabled ?? true;
  $("rule-investment").checked = rule?.investment ?? false;
  ruleForm.hidden = false;
  $("rule-name").focus();
}

function closeRuleForm() {
  editingRuleId = null;
  ruleForm.hidden = true;
}

function renderRules() {
  const container = $("rules");
  container.replaceChildren();
  if (!config.payments.length) {
    container.append(element("p", "Zatím tu nejsou žádné pravidelné platby.", "field-note"));
    return;
  }

  for (const rule of config.payments) {
    const row = element("div", "", "rule");
    const checkbox = element("input");
    checkbox.type = "checkbox";
    checkbox.checked = rule.enabled;
    checkbox.setAttribute("aria-label", "Započítat platbu " + rule.name);
    checkbox.addEventListener("change", () => {
      rule.enabled = checkbox.checked;
      saveSettings();
      render();
    });
    const date = rule.month ? rule.day + ". den · " + formatMonth(rule.month) : rule.day + ". den v měsíci";
    const details = element("div", "", "rule-details");
    details.append(element("strong", rule.name), element("p", money(rule.amountCents) + " · " + date + (rule.investment ? " · investice" : ""), "field-note"));
    const edit = element("button", "Upravit", "button");
    edit.type = "button";
    edit.setAttribute("aria-label", "Upravit platbu " + rule.name);
    edit.addEventListener("click", () => showRuleForm(rule));
    const remove = element("button", "Smazat", "button");
    remove.type = "button";
    remove.setAttribute("aria-label", "Smazat platbu " + rule.name);
    remove.addEventListener("click", () => {
      if (!window.confirm("Smazat platbu „" + rule.name + "“?")) return;
      config.payments = config.payments.filter(item => item.id !== rule.id);
      for (const key of skipped) {
        if (key.startsWith(rule.id + "@")) skipped.delete(key);
      }
      if (editingRuleId === rule.id) closeRuleForm();
      saveSettings();
      renderRules();
      render();
      $("add-rule").focus();
    });
    const actions = element("div", "", "rule-actions");
    actions.append(edit, remove);
    row.append(checkbox, details, actions);
    container.append(row);
  }
}

function syncPayday() {
  if (paydayEdited) return;
  const start = readDate(startInput.value);
  paydayInput.value = start === null || config.paydayDay === null ? "" : dateKey(nextPayday(start, config.paydayDay));
}

function setView(nextView) {
  view = nextView;
  for (const button of document.querySelectorAll("[data-view]")) {
    button.setAttribute("aria-pressed", button.dataset.view === view);
  }
}

function syncConfigControls() {
  paydayDayInput.value = config.paydayDay ?? "";
  paydayDayInput.removeAttribute("aria-invalid");
  investmentsInput.checked = config.includeInvestments;
  syncPayday();
}

async function importConfig(file) {
  let incoming;
  try {
    const source = await file.text();
    incoming = validateConfig(JSON.parse(source));
  } catch (error) {
    const message = error instanceof SyntaxError ? "Soubor neobsahuje platný JSON." : error.message;
    showConfigMessage("Načtení se nezdařilo. " + message, true);
    return;
  }
  if ((config.payments.length || config.paydayDay !== null || !config.includeInvestments || !ruleForm.hidden) &&
      !window.confirm("Načíst nový JSON a nahradit současné nastavení plateb?")) return;
  config = incoming;
  skipped.clear();
  closeRuleForm();
  syncConfigControls();
  saveSettings();
  renderRules();
  render();
  showConfigMessage("Konfigurace načtena. Počet plateb: " + config.payments.length + ".");
}

function exportConfig() {
  const data = new Blob([JSON.stringify(config, null, 2) + "\n"], { type: "application/json" });
  const url = URL.createObjectURL(data);
  const link = element("a");
  link.href = url;
  link.download = "vydajovy-kalendar.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const today = new Date();
startInput.value = [String(today.getFullYear()).padStart(4, "0"), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-");
for (let month = 1; month <= 12; month++) {
  const option = element("option", formatMonth(month));
  option.value = month;
  $("rule-month").append(option);
}
syncConfigControls();
setView(view);

$("scenario").addEventListener("submit", event => event.preventDefault());
$("scenario").addEventListener("input", event => {
  if (event.target === paydayInput) paydayEdited = paydayInput.value !== "" || paydayInput.validity.badInput;
  if (event.target === startInput) syncPayday();
  if (event.target === investmentsInput) {
    config.includeInvestments = investmentsInput.checked;
    saveSettings();
  }
  render();
});
for (const button of document.querySelectorAll("[data-view]")) {
  button.addEventListener("click", () => {
    setView(button.dataset.view);
    render();
  });
}
$("timeline").addEventListener("click", event => {
  const button = event.target.closest("button[data-event]");
  if (!button) return;
  const key = button.dataset.event;
  if (skipped.has(key)) skipped.delete(key);
  else skipped.add(key);
  saveSettings();
  render();
  document.querySelector('[data-event="' + key + '"]')?.focus();
});
$("edit").addEventListener("click", () => {
  showConfigMessage("");
  closeRuleForm();
  paydayDayInput.value = config.paydayDay ?? "";
  paydayDayInput.removeAttribute("aria-invalid");
  renderRules();
  editor.showModal();
});
$("close-editor").addEventListener("click", () => editor.close());
$("add-rule").addEventListener("click", () => showRuleForm());
$("cancel-rule").addEventListener("click", () => {
  closeRuleForm();
  $("add-rule").focus();
});
$("rule-frequency").addEventListener("change", event => {
  $("rule-month-field").hidden = event.target.value !== "yearly";
});
ruleForm.addEventListener("input", event => event.target.setCustomValidity(""));
ruleForm.addEventListener("submit", event => {
  event.preventDefault();
  const nameInput = $("rule-name");
  const amountInput = $("rule-amount");
  const name = nameInput.value.trim();
  const amountCents = parseMoney(amountInput.value);
  nameInput.setCustomValidity(name ? "" : "Zadej název platby.");
  amountInput.setCustomValidity(amountCents !== null && amountCents >= 0 ? "" : "Zadej nezápornou částku v Kč.");
  if (!ruleForm.reportValidity()) return;

  const values = {
    name, amountCents,
    day: Number($("rule-day").value),
    month: $("rule-frequency").value === "yearly" ? Number($("rule-month").value) : null,
    enabled: $("rule-enabled").checked,
    investment: $("rule-investment").checked,
  };
  const existing = config.payments.find(rule => rule.id === editingRuleId);
  if (existing) Object.assign(existing, values);
  else config.payments.push({ id: "platba-" + crypto.getRandomValues(new Uint32Array(4)).join("-"), ...values });
  closeRuleForm();
  saveSettings();
  renderRules();
  render();
  $("add-rule").focus();
});
paydayDayInput.addEventListener("input", () => {
  const day = paydayDayInput.valueAsNumber;
  const empty = paydayDayInput.value === "" && !paydayDayInput.validity.badInput;
  if (!empty && !isIntegerBetween(day, 1, 31)) {
    paydayDayInput.setAttribute("aria-invalid", "true");
    showConfigMessage("Obvyklý den výplaty musí být celé číslo od 1 do 31.", true);
    return;
  }
  paydayDayInput.removeAttribute("aria-invalid");
  showConfigMessage("");
  config.paydayDay = empty ? null : day;
  syncPayday();
  saveSettings();
  render();
});
$("import-config").addEventListener("click", () => $("config-file").click());
$("config-file").addEventListener("change", event => {
  const file = event.target.files[0];
  event.target.value = "";
  if (file) importConfig(file);
});
$("export-config").addEventListener("click", exportConfig);
render();
