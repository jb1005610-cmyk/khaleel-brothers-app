// ==========================================
// 1. CONSTANTS & ADMIN CREDENTIALS
// ==========================================
const CATALOG_KEY = "khaleel_brothers_catalog_v2";
const LEDGER_KEY = "khaleel_brothers_ledger_v3";
const SAVED_BILLS_KEY = "khaleel_brothers_saved_bills_v1";
const ADMIN_CREDS_KEY = "khaleel_brothers_admin_creds_v1";

const DEFAULT_ADMIN_CREDENTIALS = {
  id: "admin",
  password: "1234"
};

const DEFAULT_CATALOG = [
  { id: "cat_brick_a1", item: "Brick", category: "A1", unit: "Brick", rate: 25, minStock: 1000 },
  { id: "cat_cement_bw", item: "Cement", category: "Bestway", unit: "Bag", rate: 1350, minStock: 40 },
  { id: "cat_sand_ag", item: "Sand", category: "A-Grade", unit: "CFT", rate: 120, minStock: 200 }
];

async function hashSecret(text) {
  const raw = String(text || "");
  if (window.crypto && window.crypto.subtle && window.TextEncoder) {
    const data = new TextEncoder().encode(raw);
    const digest = await window.crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return `plain:${raw}`;
}

function getAdminCredentials() {
  try {
    const saved = JSON.parse(localStorage.getItem(ADMIN_CREDS_KEY) || "null");
    if (
      saved &&
      typeof saved.id === "string" &&
      saved.id.trim() &&
      ((typeof saved.passwordHash === "string" && saved.passwordHash) ||
        (typeof saved.password === "string" && saved.password))
    ) {
      return {
        id: saved.id.trim(),
        password: saved.password || "",
        passwordHash: saved.passwordHash || ""
      };
    }
  } catch {
    // Fallback to default credentials
  }
  return { ...DEFAULT_ADMIN_CREDENTIALS, passwordHash: "" };
}

async function saveAdminCredentials(newId, newPassword) {
  const cleanId = String(newId || "").trim();
  const cleanPass = String(newPassword || "");
  const passwordHash = await hashSecret(cleanPass);
  localStorage.setItem(
    ADMIN_CREDS_KEY,
    JSON.stringify({ id: cleanId, passwordHash })
  );
}

async function verifyAdminCredentialPair(enteredId, enteredPass) {
  const cleanId = String(enteredId || "").trim();
  const cleanPass = String(enteredPass || "");
  const activeCreds = getAdminCredentials();

  if (cleanId !== activeCreds.id) return false;

  if (activeCreds.passwordHash) {
    const candidateHash = await hashSecret(cleanPass);
    return candidateHash === activeCreds.passwordHash;
  }

  return cleanPass === activeCreds.password;
}

// ==========================================
// 2. APPLICATION STATE & TOASTS
// ==========================================
let isAdminLoggedIn = false;
let isSubmittingBill = false;
let lastGeneratedBill = null;
let useBackendApi = false;
let memoryState = { catalog: [], ledger: [] };
let currentBillItems = [];
let savedBills = [];
let pendingVerifyResolve = null;

function showToast(message, type = "info") {
  const container = document.getElementById("toastContainer");
  if (!container) return;
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transform = "translateY(-6px)";
    el.style.transition = "all 0.25s ease";
    setTimeout(() => el.remove(), 260);
  }, 3200);
}

// ==========================================
// 3. DOM ELEMENT REFERENCES
// ==========================================
const adminStatusBadge = document.getElementById("adminStatusBadge");
const openLoginBtn = document.getElementById("openLoginBtn");
const logoutAdminBtn = document.getElementById("logoutAdminBtn");
const cancelLoginBtn = document.getElementById("cancelLoginBtn");
const adminLoginSection = document.getElementById("adminLoginSection");
const adminCatalogSection = document.getElementById("adminCatalogSection");
const loginForm = document.getElementById("loginForm");
const loginPassInput = document.getElementById("adminPass");
const toggleLoginPassBtn = document.getElementById("toggleLoginPassBtn");

const adminVerifyModal = document.getElementById("adminVerifyModal");
const verifyModalDesc = document.getElementById("verifyModalDesc");
const adminVerifyForm = document.getElementById("adminVerifyForm");
const verifyAdminIdInput = document.getElementById("verifyAdminId");
const verifyAdminPassInput = document.getElementById("verifyAdminPass");
const toggleVerifyPassBtn = document.getElementById("toggleVerifyPassBtn");
const closeVerifyModalBtn = document.getElementById("closeVerifyModalBtn");
const cancelVerifyModalBtn = document.getElementById("cancelVerifyModalBtn");

const adminCredsForm = document.getElementById("adminCredsForm");
const newAdminIdInput = document.getElementById("newAdminId");
const newAdminPassInput = document.getElementById("newAdminPass");

const catalogForm = document.getElementById("catalogForm");
const catalogFormTitle = document.getElementById("catalogFormTitle");
const editingCatalogId = document.getElementById("editingCatalogId");
const newItemNameInput = document.getElementById("newItemName");
const newCategoryInput = document.getElementById("newCategory");
const newUnitInput = document.getElementById("newUnit");
const newRateInput = document.getElementById("newRate");
const newMinStockInput = document.getElementById("newMinStock");
const saveCatalogBtn = document.getElementById("saveCatalogBtn");
const cancelEditCatalogBtn = document.getElementById("cancelEditCatalogBtn");
const catalogBody = document.getElementById("catalogBody");
const existingItemsList = document.getElementById("existingItemsList");
const existingPartiesList = document.getElementById("existingPartiesList");

const salesMonthFilter = document.getElementById("salesMonthFilter");
const partyStatementSelect = document.getElementById("partyStatementSelect");
const partyStatementBody = document.getElementById("partyStatementBody");

const billForm = document.getElementById("billForm");
const billFormTitle = document.getElementById("billFormTitle");
const cancelEditBillBtn = document.getElementById("cancelEditBillBtn");
const editingLedgerId = document.getElementById("editingLedgerId");
const saveBillBtn = document.getElementById("saveBillBtn");

const billType = document.getElementById("billType");
const billParty = document.getElementById("billParty");
const billVehicle = document.getElementById("billVehicle");
const billItem = document.getElementById("billItem");
const billCategory = document.getElementById("billCategory");
const billUnitLabel = document.getElementById("billUnitLabel");
const billQty = document.getElementById("billQty");
const billRate = document.getElementById("billRate");
const addItemToBillBtn = document.getElementById("addItemToBillBtn");
const billItemsBody = document.getElementById("billItemsBody");

const billTransport = document.getElementById("billTransport");
const billDiscount = document.getElementById("billDiscount");
const billPaymentMethod = document.getElementById("billPaymentMethod");
const billPaid = document.getElementById("billPaid");
const billDate = document.getElementById("billDate");

const calcGross = document.getElementById("calcGross");
const calcTransport = document.getElementById("calcTransport");
const calcDiscount = document.getElementById("calcDiscount");
const calcTotal = document.getElementById("calcTotal");
const calcPrevDue = document.getElementById("calcPrevDue");
const calcBalance = document.getElementById("calcBalance");
const calcTotalWithPrev = document.getElementById("calcTotalWithPrev");

const billSlipSection = document.getElementById("billSlipSection");
const slipMeta = document.getElementById("slipMeta");
const slipBody = document.getElementById("slipBody");
const printLastBillBtn = document.getElementById("printLastBillBtn");
const closeSlipBtn = document.getElementById("closeSlipBtn");

const ledgerBody = document.getElementById("ledgerBody");
const ledgerFilter = document.getElementById("ledgerFilter");
const ledgerSearch = document.getElementById("ledgerSearch");
const summaryCards = document.getElementById("summaryCards");

const savedBillsFromDate = document.getElementById("savedBillsFromDate");
const savedBillsToDate = document.getElementById("savedBillsToDate");
const savedBillsSearch = document.getElementById("savedBillsSearch");
const savedBillsBody = document.getElementById("savedBillsBody");

billDate.valueAsDate = new Date();

// ==========================================
// 4. DATA NORMALIZATION & STORAGE LAYER
// ==========================================
function normalizeCatalogEntry(raw) {
  const c = raw && typeof raw === "object" ? raw : {};
  return {
    id: String(c.id || "cat_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6)),
    item: String(c.item || "").trim(),
    category: String(c.category || "").trim(),
    unit: String(c.unit || "Unit").trim(),
    rate: Math.max(0, Number(c.rate) || 0),
    minStock: Math.max(0, Number(c.minStock) || 0)
  };
}

function normalizeLedgerEntry(raw) {
  const safeRaw = raw && typeof raw === "object" ? raw : {};
  const items =
    Array.isArray(safeRaw.items) && safeRaw.items.length
      ? safeRaw.items.map((it) => {
          const qty = Math.max(0, Number(it.qty) || 0);
          const rate = Math.max(0, Number(it.rate) || 0);
          return {
            item: String(it.item || "").trim(),
            category: String(it.category || "").trim(),
            unit: String(it.unit || "").trim(),
            qty,
            rate,
            amount: Number(it.amount) >= 0 ? Number(it.amount) : qty * rate
          };
        })
      : [
          {
            item: String(safeRaw.item || "").trim(),
            category: String(safeRaw.category || "").trim(),
            unit: String(safeRaw.unit || "").trim(),
            qty: Math.max(0, Number(safeRaw.qty) || 0),
            rate: Math.max(0, Number(safeRaw.rate) || 0),
            amount:
              Number(safeRaw.gross) >= 0
                ? Number(safeRaw.gross)
                : Math.max(0, Number(safeRaw.qty) || 0) *
                  Math.max(0, Number(safeRaw.rate) || 0)
          }
        ];

  const gross =
    safeRaw.gross !== undefined
      ? Math.max(0, Number(safeRaw.gross) || 0)
      : items.reduce((sum, it) => sum + (Number(it.amount) || 0), 0);
  const transport = Math.max(0, Number(safeRaw.transport) || 0);
  const discount = Math.max(0, Number(safeRaw.discount) || 0);
  const total = Math.max(0, gross + transport - discount);
  const paid = Math.max(0, Number(safeRaw.paid) || 0);
  const balance = total - paid;
  const prevDue = Math.max(0, Number(safeRaw.prevDue) || 0);
  const paymentMethod =
    safeRaw.paymentMethod === "Online" ? "Online" : "Cash";
  const payments = Array.isArray(safeRaw.payments) ? safeRaw.payments : [];
  const type = safeRaw.type === "IN" ? "IN" : "OUT";

  return {
    ...safeRaw,
    id: String(safeRaw.id || "bill_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6)),
    billNo: String(safeRaw.billNo || "KB-" + String(Date.now()).slice(-6)),
    date: String(safeRaw.date || new Date().toISOString().slice(0, 10)),
    type,
    party: String(safeRaw.party || "").trim(),
    vehicle: String(safeRaw.vehicle || "").trim(),
    items,
    gross,
    transport,
    discount,
    total,
    paid,
    balance,
    prevDue,
    paymentMethod,
    payments
  };
}

function persistSavedBills() {
  localStorage.setItem(SAVED_BILLS_KEY, JSON.stringify(savedBills));
}

function loadSavedBillsFromStorage() {
  const rawSavedBills = localStorage.getItem(SAVED_BILLS_KEY);
  if (!rawSavedBills) {
    localStorage.setItem(SAVED_BILLS_KEY, JSON.stringify([]));
  }
  try {
    const parsed = JSON.parse(localStorage.getItem(SAVED_BILLS_KEY) || "[]");
    savedBills = Array.isArray(parsed)
      ? parsed.map(normalizeLedgerEntry).filter((b) => b.type === "OUT")
      : [];
  } catch {
    savedBills = [];
  }
}

async function initDataLayer() {
  loadSavedBillsFromStorage();

  if (window.location.protocol.startsWith("http")) {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        useBackendApi = true;
        memoryState = {
          catalog: Array.isArray(data.catalog)
            ? data.catalog.map(normalizeCatalogEntry)
            : [],
          ledger: Array.isArray(data.ledger)
            ? data.ledger.map(normalizeLedgerEntry)
            : []
        };
        return;
      }
    } catch {
      useBackendApi = false;
    }
  }

  if (!localStorage.getItem(CATALOG_KEY)) {
    localStorage.setItem(CATALOG_KEY, JSON.stringify(DEFAULT_CATALOG));
  }
  if (!localStorage.getItem(LEDGER_KEY)) {
    localStorage.setItem(LEDGER_KEY, JSON.stringify([]));
  }

  memoryState = {
    catalog: JSON.parse(localStorage.getItem(CATALOG_KEY) || "[]").map(
      normalizeCatalogEntry
    ),
    ledger: JSON.parse(localStorage.getItem(LEDGER_KEY) || "[]").map(
      normalizeLedgerEntry
    )
  };
}

function getCatalog() {
  return memoryState.catalog || [];
}

function getLedger() {
  return memoryState.ledger || [];
}

async function persistCatalogEntry(entry, isUpdate) {
  const cleanEntry = normalizeCatalogEntry(entry);
  if (useBackendApi) {
    if (isUpdate) {
      await fetch(`/api/catalog/${encodeURIComponent(cleanEntry.id)}`, {
        method: "DELETE"
      });
    }
    await fetch("/api/catalog", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cleanEntry)
    });
    const res = await fetch("/api/state", { cache: "no-store" });
    const data = await res.json();
    memoryState.catalog = (data.catalog || []).map(normalizeCatalogEntry);
  } else {
    const current = getCatalog();
    const idx = current.findIndex((c) => c.id === cleanEntry.id);
    if (idx >= 0) {
      current[idx] = cleanEntry;
    } else {
      current.push(cleanEntry);
    }
    memoryState.catalog = current;
    localStorage.setItem(CATALOG_KEY, JSON.stringify(current));
  }
}

async function removeCatalogEntry(id) {
  if (useBackendApi) {
    await fetch(`/api/catalog/${encodeURIComponent(id)}`, { method: "DELETE" });
    const res = await fetch("/api/state", { cache: "no-store" });
    const data = await res.json();
    memoryState.catalog = (data.catalog || []).map(normalizeCatalogEntry);
  } else {
    const updated = getCatalog().filter((c) => c.id !== id);
    memoryState.catalog = updated;
    localStorage.setItem(CATALOG_KEY, JSON.stringify(updated));
  }
}

async function persistLedgerEntry(entry) {
  const normalized = normalizeLedgerEntry(entry);
  if (useBackendApi) {
    await fetch("/api/ledger", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(normalized)
    });
    const res = await fetch("/api/state", { cache: "no-store" });
    const data = await res.json();
    memoryState.ledger = (data.ledger || []).map(normalizeLedgerEntry);
  } else {
    const updated = [normalized, ...getLedger()];
    memoryState.ledger = updated;
    localStorage.setItem(LEDGER_KEY, JSON.stringify(updated));
  }
}

async function updateLedgerEntry(updatedEntry) {
  const normalized = normalizeLedgerEntry(updatedEntry);
  if (useBackendApi) {
    await fetch(`/api/ledger/${encodeURIComponent(normalized.id)}`, {
      method: "DELETE"
    });
    await fetch("/api/ledger", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(normalized)
    });
    const res = await fetch("/api/state", { cache: "no-store" });
    const data = await res.json();
    memoryState.ledger = (data.ledger || []).map(normalizeLedgerEntry);
  } else {
    const current = getLedger().map((r) =>
      r.id === normalized.id ? normalized : r
    );
    memoryState.ledger = current;
    localStorage.setItem(LEDGER_KEY, JSON.stringify(current));
  }
}

async function removeLedgerEntry(id) {
  if (useBackendApi) {
    await fetch(`/api/ledger/${encodeURIComponent(id)}`, { method: "DELETE" });
    const res = await fetch("/api/state", { cache: "no-store" });
    const data = await res.json();
    memoryState.ledger = (data.ledger || []).map(normalizeLedgerEntry);
  } else {
    const updated = getLedger().filter((r) => r.id !== id);
    memoryState.ledger = updated;
    localStorage.setItem(LEDGER_KEY, JSON.stringify(updated));
  }
}

async function persistRestoredState(catalogArr, ledgerArr) {
  const cleanCatalog = catalogArr.map(normalizeCatalogEntry);
  const normalizedLedger = ledgerArr.map(normalizeLedgerEntry);
  if (useBackendApi) {
    await fetch("/api/restore", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ catalog: cleanCatalog, ledger: normalizedLedger })
    });
    const res = await fetch("/api/state", { cache: "no-store" });
    const data = await res.json();
    memoryState = {
      catalog: (data.catalog || []).map(normalizeCatalogEntry),
      ledger: (data.ledger || []).map(normalizeLedgerEntry)
    };
  } else {
    memoryState = { catalog: cleanCatalog, ledger: normalizedLedger };
    localStorage.setItem(CATALOG_KEY, JSON.stringify(cleanCatalog));
    localStorage.setItem(LEDGER_KEY, JSON.stringify(normalizedLedger));
  }
}

// ==========================================
// 5. ADMIN AUTH, MODAL GATE & CREDENTIALS
// ==========================================
function syncAdminCredsInputs() {
  if (!newAdminIdInput || !newAdminPassInput) return;
  const creds = getAdminCredentials();
  newAdminIdInput.value = creds.id;
  newAdminPassInput.value = "";
}

function syncAdminUI() {
  if (isAdminLoggedIn) {
    adminStatusBadge.textContent = "Role: Admin (Unlocked)";
    adminStatusBadge.className = "status-badge unlocked";
    openLoginBtn.classList.add("hidden");
    logoutAdminBtn.classList.remove("hidden");
    adminLoginSection.classList.add("hidden");
    adminCatalogSection.classList.remove("hidden");
    syncAdminCredsInputs();
  } else {
    adminStatusBadge.textContent = "Role: Billing / Staff";
    adminStatusBadge.className = "status-badge locked";
    openLoginBtn.classList.remove("hidden");
    logoutAdminBtn.classList.add("hidden");
    adminCatalogSection.classList.add("hidden");
    resetCatalogForm();
  }
  renderCatalogTable();
}

if (toggleLoginPassBtn && loginPassInput) {
  toggleLoginPassBtn.addEventListener("click", () => {
    const isPassword = loginPassInput.type === "password";
    loginPassInput.type = isPassword ? "text" : "password";
    toggleLoginPassBtn.textContent = isPassword ? "Hide" : "Show";
  });
}

if (toggleVerifyPassBtn && verifyAdminPassInput) {
  toggleVerifyPassBtn.addEventListener("click", () => {
    const isPassword = verifyAdminPassInput.type === "password";
    verifyAdminPassInput.type = isPassword ? "text" : "password";
    toggleVerifyPassBtn.textContent = isPassword ? "Hide" : "Show";
  });
}

function closeVerifyModal(result = false) {
  adminVerifyModal.classList.add("hidden");
  adminVerifyForm.reset();
  if (verifyAdminPassInput && toggleVerifyPassBtn) {
    verifyAdminPassInput.type = "password";
    toggleVerifyPassBtn.textContent = "Show";
  }
  if (pendingVerifyResolve) {
    const resolveFn = pendingVerifyResolve;
    pendingVerifyResolve = null;
    resolveFn(result);
  }
}

closeVerifyModalBtn.addEventListener("click", () => closeVerifyModal(false));
cancelVerifyModalBtn.addEventListener("click", () => closeVerifyModal(false));

adminVerifyModal.addEventListener("click", (e) => {
  if (e.target === adminVerifyModal) {
    closeVerifyModal(false);
  }
});

adminVerifyForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const idVal = verifyAdminIdInput.value.trim();
  const passVal = verifyAdminPassInput.value;
  const ok = await verifyAdminCredentialPair(idVal, passVal);
  if (ok) {
    closeVerifyModal(true);
  } else {
    showToast("Invalid Admin ID or Password! Action cancelled.", "error");
    verifyAdminPassInput.value = "";
    verifyAdminPassInput.focus();
  }
});

async function verifyAdminAction(actionLabel = "perform this action") {
  if (isAdminLoggedIn) {
    return true;
  }

  return new Promise((resolve) => {
    pendingVerifyResolve = resolve;
    verifyModalDesc.textContent = `Admin ID and password are required to ${actionLabel}.`;
    adminVerifyModal.classList.remove("hidden");
    verifyAdminIdInput.value = "";
    verifyAdminPassInput.value = "";
    verifyAdminIdInput.focus();
  });
}

if (adminCredsForm) {
  adminCredsForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!isAdminLoggedIn) {
      showToast("Please login as Admin first.", "warn");
      return;
    }

    const updatedId = newAdminIdInput.value.trim();
    const updatedPass = newAdminPassInput.value;

    if (!updatedId || !updatedPass || updatedPass.length < 4) {
      showToast("Enter valid Admin ID and a password (min 4 characters).", "warn");
      return;
    }

    await saveAdminCredentials(updatedId, updatedPass);
    newAdminPassInput.value = "";
    showToast("Admin ID and Password updated securely!", "info");
  });
}

openLoginBtn.addEventListener("click", () => {
  adminLoginSection.classList.remove("hidden");
  adminLoginSection.scrollIntoView({ behavior: "smooth", block: "nearest" });
  document.getElementById("adminId").focus();
});

cancelLoginBtn.addEventListener("click", () => {
  adminLoginSection.classList.add("hidden");
  loginForm.reset();
  if (loginPassInput && toggleLoginPassBtn) {
    loginPassInput.type = "password";
    toggleLoginPassBtn.textContent = "Show";
  }
});

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const idVal = document.getElementById("adminId").value.trim();
  const passVal = document.getElementById("adminPass").value;
  const ok = await verifyAdminCredentialPair(idVal, passVal);

  if (ok) {
    isAdminLoggedIn = true;
    loginForm.reset();
    if (loginPassInput && toggleLoginPassBtn) {
      loginPassInput.type = "password";
      toggleLoginPassBtn.textContent = "Show";
    }
    syncAdminUI();
    showToast("Admin panel unlocked.", "info");
  } else {
    showToast("Invalid Admin ID or Password!", "error");
  }
});

logoutAdminBtn.addEventListener("click", () => {
  isAdminLoggedIn = false;
  syncAdminUI();
  showToast("Signed out from Admin panel.", "info");
});

// ==========================================
// 6. CATALOG MANAGEMENT (ADMIN SIDE)
// ==========================================
function resetCatalogForm() {
  editingCatalogId.value = "";
  catalogForm.reset();
  newMinStockInput.value = 0;
  catalogFormTitle.textContent = "Catalog — Items, Qualities & Rates";
  saveCatalogBtn.textContent = "Save Item / Rate";
  cancelEditCatalogBtn.classList.add("hidden");
}

cancelEditCatalogBtn.addEventListener("click", resetCatalogForm);

catalogForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!isAdminLoggedIn) {
    showToast("Please login as Admin first.", "warn");
    return;
  }

  const item = newItemNameInput.value.trim();
  const category = newCategoryInput.value.trim();
  const unit = newUnitInput.value.trim();
  const rate = parseFloat(newRateInput.value);
  const minStock = Math.max(0, parseFloat(newMinStockInput.value) || 0);

  if (!item || !category || !unit || isNaN(rate) || rate < 0) return;

  const existingId = editingCatalogId.value;
  const catalog = getCatalog();

  const duplicateMatch = catalog.find(
    (entry) =>
      entry.id !== existingId &&
      entry.item.toLowerCase() === item.toLowerCase() &&
      entry.category.toLowerCase() === category.toLowerCase()
  );

  const finalId =
    existingId || (duplicateMatch ? duplicateMatch.id : "cat_" + Date.now());
  const isUpdate = Boolean(existingId || duplicateMatch);

  await persistCatalogEntry(
    { id: finalId, item, category, unit, rate, minStock },
    isUpdate
  );

  resetCatalogForm();
  refreshBillingDropdowns();
  renderCatalogTable();
  renderAll();
  showToast(isUpdate ? "Catalog item updated." : "New item added to catalog.", "info");
});

function startEditCatalogEntry(id) {
  if (!isAdminLoggedIn) return;
  const target = getCatalog().find((c) => c.id === id);
  if (!target) return;

  editingCatalogId.value = target.id;
  newItemNameInput.value = target.item;
  newCategoryInput.value = target.category;
  newUnitInput.value = target.unit;
  newRateInput.value = target.rate;
  newMinStockInput.value = target.minStock || 0;

  catalogFormTitle.textContent = "Catalog — Edit Item / Quality / Rate";
  saveCatalogBtn.textContent = "Update Item / Rate";
  cancelEditCatalogBtn.classList.remove("hidden");
  newRateInput.focus();
}

async function deleteCatalogEntry(id) {
  if (!isAdminLoggedIn) return;
  if (!confirm("Remove this item category?")) return;
  await removeCatalogEntry(id);
  if (editingCatalogId.value === id) {
    resetCatalogForm();
  }
  refreshBillingDropdowns();
  renderCatalogTable();
  showToast("Catalog item removed.", "warn");
}

function renderCatalogTable() {
  const catalog = getCatalog();
  const uniqueItems = [...new Set(catalog.map((c) => c.item).filter(Boolean))];
  existingItemsList.innerHTML = uniqueItems
    .map((i) => `<option value="${escapeAttr(i)}">`)
    .join("");

  catalogBody.innerHTML = "";
  if (!catalog.length) {
    catalogBody.innerHTML = `<tr><td colspan="6">No items configured yet. Add items above.</td></tr>`;
    return;
  }

  catalog.forEach((c) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(c.item)}</td>
      <td>${escapeHtml(c.category)}</td>
      <td>${escapeHtml(c.unit)}</td>
      <td>${Number(c.rate).toLocaleString()} PKR</td>
      <td>${
        Number(c.minStock || 0) > 0 ? Number(c.minStock).toLocaleString() : "-"
      }</td>
      <td>
        <div class="action-btns">
          <button type="button" class="btn-edit" onclick="startEditCatalogEntry('${escapeAttr(
            c.id
          )}')">Edit</button>
          <button type="button" class="btn-delete" onclick="deleteCatalogEntry('${escapeAttr(
            c.id
          )}')">Remove</button>
        </div>
      </td>
    `;
    catalogBody.appendChild(tr);
  });
}

// ==========================================
// 7. BILLING, PROTECTED EDIT, MULTI-ITEM & SLIP
// ==========================================
function refreshPartySuggestions() {
  const parties = [
    ...new Set(
      getLedger()
        .map((r) => (r.party || "").trim())
        .filter(Boolean)
    )
  ].sort((a, b) => a.localeCompare(b));

  existingPartiesList.innerHTML = parties
    .map((p) => `<option value="${escapeAttr(p)}">`)
    .join("");

  if (partyStatementSelect) {
    const prevParty = partyStatementSelect.value;
    partyStatementSelect.innerHTML =
      `<option value="">-- Select Party to Inspect --</option>` +
      parties
        .map(
          (p) =>
            `<option value="${escapeAttr(p)}">${escapeHtml(p)}</option>`
        )
        .join("");

    if (parties.includes(prevParty)) {
      partyStatementSelect.value = prevParty;
    }
  }
}

function renderPartyStatement() {
  if (!partyStatementSelect || !partyStatementBody) return;
  const selectedParty = partyStatementSelect.value;
  if (!selectedParty) {
    partyStatementBody.innerHTML = `<p class="hint-text">Select a customer or supplier above to inspect total billed amount, total paid, and net pending balance.</p>`;
    return;
  }

  const rows = getLedger()
    .map(normalizeLedgerEntry)
    .filter(
      (r) => (r.party || "").trim().toLowerCase() === selectedParty.toLowerCase()
    );

  if (!rows.length) {
    partyStatementBody.innerHTML = `<p class="hint-text">No entries found for ${escapeHtml(
      selectedParty
    )}.</p>`;
    return;
  }

  let totalBilled = 0;
  let totalPaid = 0;
  let totalBalance = 0;

  rows.forEach((r) => {
    totalBilled += Number(r.total) || 0;
    totalPaid += Number(r.paid) || 0;
    totalBalance += Number(r.balance) || 0;
  });

  const miniRows = rows
    .slice(0, 8)
    .map(
      (r) => `
      <tr>
        <td>${escapeHtml(r.date)}</td>
        <td>${r.type === "IN" ? '<span class="badge-in">Purchase</span>' : '<span class="badge-out">Bill / Out</span>'}</td>
        <td>${escapeHtml(r.billNo || "-")}</td>
        <td>${Number(r.total).toLocaleString()} PKR</td>
        <td>${Number(r.paid).toLocaleString()} PKR (${escapeHtml(r.paymentMethod)})</td>
        <td>${
          Number(r.balance) > 0
            ? `<span class="due-text">${Number(r.balance).toLocaleString()} PKR</span>`
            : `${Number(r.balance).toLocaleString()} PKR`
        }</td>
      </tr>
    `
    )
    .join("");

  partyStatementBody.innerHTML = `
    <div class="party-metrics-grid">
      <div class="party-metric-item">
        <span>Party Name</span>
        <strong>${escapeHtml(selectedParty)}</strong>
      </div>
      <div class="party-metric-item">
        <span>Total Entries</span>
        <strong>${rows.length}</strong>
      </div>
      <div class="party-metric-item">
        <span>Total Billed / Purchased</span>
        <strong>${totalBilled.toLocaleString()} PKR</strong>
      </div>
      <div class="party-metric-item">
        <span>Total Paid / Received</span>
        <strong>${totalPaid.toLocaleString()} PKR</strong>
      </div>
      <div class="party-metric-item">
        <span>Net Balance</span>
        <strong class="${totalBalance > 0 ? "due-text" : ""}">${totalBalance.toLocaleString()} PKR</strong>
      </div>
    </div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Type</th>
            <th>Bill #</th>
            <th>Total</th>
            <th>Paid</th>
            <th>Balance</th>
          </tr>
        </thead>
        <tbody>${miniRows}</tbody>
      </table>
    </div>
  `;
}

if (partyStatementSelect) {
  partyStatementSelect.addEventListener("change", renderPartyStatement);
}

function refreshMonthOptions(ledger) {
  const monthsSet = new Set();
  ledger.forEach((r) => {
    if (typeof r.date === "string" && r.date.length >= 7) {
      monthsSet.add(r.date.slice(0, 7));
    }
  });
  const currentMonth = new Date().toISOString().slice(0, 7);
  monthsSet.add(currentMonth);

  const sortedMonths = [...monthsSet].sort().reverse();
  const prevSelection = salesMonthFilter.value || "ALL";

  salesMonthFilter.innerHTML =
    `<option value="ALL">All Months</option>` +
    sortedMonths
      .map((m) => `<option value="${escapeAttr(m)}">${escapeHtml(m)}</option>`)
      .join("");

  if ([...salesMonthFilter.options].some((opt) => opt.value === prevSelection)) {
    salesMonthFilter.value = prevSelection;
  }
}

salesMonthFilter.addEventListener("change", () => renderSummary(getLedger()));

function getPreviousDueForParty(partyName, entryType = "OUT", excludeId = "") {
  const cleanName = (partyName || "").trim().toLowerCase();
  if (!cleanName) return 0;

  return getLedger()
    .map(normalizeLedgerEntry)
    .filter(
      (r) =>
        r.id !== excludeId &&
        r.type === entryType &&
        (r.party || "").trim().toLowerCase() === cleanName &&
        r.balance > 0
    )
    .reduce((sum, r) => sum + r.balance, 0);
}

function resetBillFormMode() {
  editingLedgerId.value = "";
  currentBillItems = [];
  renderBillItemsTable();
  billForm.reset();
  billDate.valueAsDate = new Date();
  billTransport.value = 0;
  billDiscount.value = 0;
  billPaymentMethod.value = "Cash";
  billPaid.value = 0;
  billFormTitle.textContent = "Billing & Stock Entry";
  saveBillBtn.textContent = "Generate & Save Bill";
  cancelEditBillBtn.classList.add("hidden");
  applySelectedCategoryRate();
}

cancelEditBillBtn.addEventListener("click", () => {
  resetBillFormMode();
  showToast("Edit cancelled.", "info");
});

async function startEditLedgerEntry(id) {
  const authorized = await verifyAdminAction("edit this entry");
  if (!authorized) return;

  const target = getLedger().find((r) => r.id === id);
  if (!target) return;
  const entry = normalizeLedgerEntry(target);

  editingLedgerId.value = entry.id;
  billType.value = entry.type;
  billParty.value = entry.party || "";
  billVehicle.value = entry.vehicle || "";
  billDate.value = entry.date || new Date().toISOString().slice(0, 10);
  currentBillItems = entry.items.map((it) => ({ ...it }));
  renderBillItemsTable();

  billTransport.value = entry.transport || 0;
  billDiscount.value = entry.discount || 0;
  billPaymentMethod.value = entry.paymentMethod || "Cash";
  billPaid.value = entry.paid || 0;

  billFormTitle.textContent = `Edit Entry (${entry.billNo || entry.id})`;
  saveBillBtn.textContent = "Save Changes";
  cancelEditBillBtn.classList.remove("hidden");
  updateBillCalc();
  document
    .getElementById("billingSection")
    .scrollIntoView({ behavior: "smooth", block: "start" });
}

function refreshBillingDropdowns() {
  const catalog = getCatalog();
  const uniqueItems = [...new Set(catalog.map((c) => c.item).filter(Boolean))];

  if (!uniqueItems.length) {
    billItem.innerHTML = `<option value="">-- Add Item in Admin First --</option>`;
    billCategory.innerHTML = `<option value="">-- No Category --</option>`;
    billRate.value = 0;
    billUnitLabel.textContent = "Unit";
    updateBillCalc();
    return;
  }

  const prevItem = billItem.value;
  billItem.innerHTML = uniqueItems
    .map(
      (item) =>
        `<option value="${escapeAttr(item)}">${escapeHtml(item)}</option>`
    )
    .join("");

  if (uniqueItems.includes(prevItem)) {
    billItem.value = prevItem;
  }

  updateCategoriesForSelectedItem();
}

function updateCategoriesForSelectedItem() {
  const catalog = getCatalog();
  const selectedItem = billItem.value;
  const matching = catalog.filter((c) => c.item === selectedItem);

  billCategory.innerHTML = matching
    .map(
      (c) =>
        `<option value="${escapeAttr(c.id)}" data-rate="${escapeAttr(
          c.rate
        )}" data-unit="${escapeAttr(c.unit)}" data-category="${escapeAttr(
          c.category
        )}">${escapeHtml(c.category)} — Rs ${Number(
          c.rate
        ).toLocaleString()} / ${escapeHtml(c.unit)}</option>`
    )
    .join("");

  applySelectedCategoryRate();
}

function applySelectedCategoryRate() {
  const selectedOption = billCategory.options[billCategory.selectedIndex];
  if (!selectedOption || !selectedOption.value) {
    billRate.value = 0;
    billUnitLabel.textContent = "Unit";
    updateBillCalc();
    return;
  }

  const rateVal = parseFloat(selectedOption.dataset.rate) || 0;
  const unitVal = selectedOption.dataset.unit || "Unit";
  billRate.value = rateVal;
  billUnitLabel.textContent = unitVal;
  updateBillCalc();
}

function readPendingItemRow() {
  const selectedOption = billCategory.options[billCategory.selectedIndex];
  const item = billItem.value;
  const qty = parseFloat(billQty.value);
  const rate = parseFloat(billRate.value);

  if (!item || !selectedOption || !selectedOption.value) {
    return { error: "Please select a configured item and category first." };
  }
  if (isNaN(qty) || qty <= 0) {
    return { error: "Please enter a valid quantity greater than 0." };
  }
  if (isNaN(rate) || rate < 0) {
    return { error: "Please enter a valid rate." };
  }

  const category =
    selectedOption.dataset.category || selectedOption.textContent.split(" — ")[0];
  const unit = selectedOption.dataset.unit || "Unit";
  const amount = qty * rate;

  return {
    lineItem: {
      item,
      category,
      unit,
      qty,
      rate,
      amount
    }
  };
}

addItemToBillBtn.addEventListener("click", () => {
  const { lineItem, error } = readPendingItemRow();
  if (error) {
    showToast(error, "warn");
    return;
  }

  currentBillItems.push(lineItem);
  billQty.value = "";
  renderBillItemsTable();
  updateBillCalc();
  billQty.focus();
});

function removeBillLineItem(index) {
  currentBillItems.splice(index, 1);
  renderBillItemsTable();
  updateBillCalc();
}

function renderBillItemsTable() {
  if (!currentBillItems.length) {
    billItemsBody.innerHTML = `<tr><td colspan="6">No items added to this bill yet.</td></tr>`;
    return;
  }

  billItemsBody.innerHTML = currentBillItems
    .map(
      (it, idx) => `
      <tr>
        <td>${escapeHtml(it.item)}</td>
        <td>${escapeHtml(it.category)}</td>
        <td>${Number(it.qty).toLocaleString()} ${escapeHtml(it.unit)}</td>
        <td>${Number(it.rate).toLocaleString()}</td>
        <td><strong>${Number(it.amount).toLocaleString()}</strong></td>
        <td><button type="button" class="btn-delete" onclick="removeBillLineItem(${idx})">Remove</button></td>
      </tr>
    `
    )
    .join("");
}

function getEffectiveBillItems() {
  if (currentBillItems.length > 0) {
    return currentBillItems;
  }
  const { lineItem } = readPendingItemRow();
  return lineItem ? [lineItem] : [];
}

function updateBillCalc() {
  const items = getEffectiveBillItems();
  const gross = items.reduce((sum, it) => sum + (Number(it.amount) || 0), 0);
  const transport = Math.max(0, parseFloat(billTransport.value) || 0);
  const discount = Math.max(0, parseFloat(billDiscount.value) || 0);
  const paid = Math.max(0, parseFloat(billPaid.value) || 0);

  const netTotal = Math.max(0, gross + transport - discount);
  const prevDue = getPreviousDueForParty(
    billParty.value,
    billType.value,
    editingLedgerId.value
  );
  const billBalance = netTotal - paid;
  const totalWithPrev = billBalance + prevDue;

  calcGross.textContent = gross.toLocaleString();
  calcTransport.textContent = transport.toLocaleString();
  calcDiscount.textContent = discount.toLocaleString();
  calcTotal.textContent = netTotal.toLocaleString();
  calcPrevDue.textContent = prevDue.toLocaleString();
  calcBalance.textContent = billBalance.toLocaleString();
  if (calcTotalWithPrev) {
    calcTotalWithPrev.textContent = totalWithPrev.toLocaleString();
  }
}

billItem.addEventListener("change", updateCategoriesForSelectedItem);
billCategory.addEventListener("change", applySelectedCategoryRate);
billParty.addEventListener("input", updateBillCalc);
billType.addEventListener("change", updateBillCalc);
[billQty, billRate, billTransport, billDiscount, billPaid].forEach((el) =>
  el.addEventListener("input", updateBillCalc)
);

billForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (isSubmittingBill) return;

  const items = getEffectiveBillItems();
  if (!items.length) {
    showToast("Please add at least one item with valid quantity.", "warn");
    return;
  }

  const type = billType.value;
  const party = billParty.value.trim();
  const vehicle = billVehicle.value.trim();
  const transport = Math.max(0, parseFloat(billTransport.value) || 0);
  const discount = Math.max(0, parseFloat(billDiscount.value) || 0);
  const paymentMethod =
    billPaymentMethod.value === "Online" ? "Online" : "Cash";
  const paid = Math.max(0, parseFloat(billPaid.value) || 0);
  const date = billDate.value || new Date().toISOString().slice(0, 10);

  if (!party || isNaN(paid)) {
    showToast("Enter customer/supplier name and valid paid amount.", "warn");
    return;
  }

  isSubmittingBill = true;
  saveBillBtn.disabled = true;

  try {
    const gross = items.reduce((sum, it) => sum + (Number(it.amount) || 0), 0);
    const total = Math.max(0, gross + transport - discount);
    const prevDue = getPreviousDueForParty(party, type, editingLedgerId.value);
    const balance = total - paid;

    const firstItem = items[0];
    const itemSummaryText = items
      .map(
        (it) =>
          `${it.item} (${it.category}): ${it.qty} ${it.unit} @ ${Number(
            it.rate
          ).toLocaleString()}`
      )
      .join(" | ");

    const existingId = editingLedgerId.value;
    const existingRecord = existingId
      ? getLedger().find((r) => r.id === existingId)
      : null;

    let paymentsArr = [];
    if (existingRecord && Array.isArray(existingRecord.payments)) {
      paymentsArr = [...existingRecord.payments];
      const prevPaidSum = paymentsArr.reduce(
        (s, p) => s + (Number(p.amount) || 0),
        0
      );
      if (paid !== prevPaidSum) {
        paymentsArr =
          paid > 0
            ? [
                {
                  amount: paid,
                  date,
                  method: paymentMethod,
                  note:
                    type === "IN"
                      ? "Updated supplier payment"
                      : "Updated bill payment"
                }
              ]
            : [];
      }
    } else if (paid > 0) {
      paymentsArr = [
        {
          amount: paid,
          date,
          method: paymentMethod,
          note: type === "IN" ? "Paid to supplier" : "Initial payment"
        }
      ];
    }

    const entry = normalizeLedgerEntry({
      id: existingId || "bill_" + Date.now(),
      billNo:
        (existingRecord && existingRecord.billNo) ||
        "KB-" + String(Date.now()).slice(-6),
      date,
      type,
      items,
      itemSummary: itemSummaryText,
      item:
        items.length > 1
          ? `${firstItem.item} (+${items.length - 1} more)`
          : firstItem.item,
      category: items.length > 1 ? "Multiple" : firstItem.category,
      unit: items.length > 1 ? "" : firstItem.unit,
      party,
      vehicle,
      qty: items.reduce((sum, it) => sum + (Number(it.qty) || 0), 0),
      rate: items.length === 1 ? firstItem.rate : 0,
      gross,
      transport,
      discount,
      total,
      prevDue,
      paymentMethod,
      paid,
      balance,
      payments: paymentsArr
    });

    if (existingId) {
      await updateLedgerEntry(entry);
      showToast(`Entry ${entry.billNo} updated.`, "info");
    } else {
      await persistLedgerEntry(entry);
      showToast(
        entry.type === "OUT"
          ? `Bill ${entry.billNo} generated & archived.`
          : `Stock purchase ${entry.billNo} saved.`,
        "info"
      );
    }

    lastGeneratedBill = entry;
    if (entry.type === "OUT") {
      showBillSlip(entry);
    } else {
      savedBills = savedBills.filter((b) => b.id !== entry.id);
      persistSavedBills();
    }

    resetBillFormMode();
    renderAll();
  } finally {
    isSubmittingBill = false;
    saveBillBtn.disabled = false;
  }
});

function showBillSlip(rawEntry) {
  const entry = normalizeLedgerEntry(rawEntry);
  const statusLabel =
    entry.balance <= 0
      ? "PAID"
      : entry.paid > 0
      ? "PARTIAL DUE"
      : "UNPAID";

  slipMeta.innerHTML = `
    <div><strong>Bill #:</strong> ${escapeHtml(entry.billNo)}</div>
    <div><strong>Date:</strong> ${escapeHtml(entry.date)}</div>
    <div><strong>Status:</strong> <strong>${statusLabel}</strong></div>
  `;

  const rowsHtml = entry.items
    .map(
      (it) => `
      <tr>
        <td>${escapeHtml(it.item)}</td>
        <td>${escapeHtml(it.category)}</td>
        <td>${Number(it.qty).toLocaleString()} ${escapeHtml(it.unit)}</td>
        <td>${Number(it.rate).toLocaleString()} PKR</td>
        <td><strong>${Number(it.amount).toLocaleString()} PKR</strong></td>
      </tr>
    `
    )
    .join("");

  const totalDueWithPrev =
    Number(entry.balance || 0) + Number(entry.prevDue || 0);

  slipBody.innerHTML = `
    <div class="slip-summary-row" style="margin-top:0;margin-bottom:14px;">
      <div><strong>Type:</strong> ${
        entry.type === "OUT" ? "Customer Sale Bill" : "Stock Purchase"
      }</div>
      <div><strong>Party:</strong> ${escapeHtml(entry.party)}</div>
      <div><strong>Vehicle:</strong> ${escapeHtml(entry.vehicle || "-")}</div>
      <div><strong>Payment Mode:</strong> ${escapeHtml(
        entry.paymentMethod || "Cash"
      )}</div>
    </div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th>Category / Quality</th>
            <th>Quantity</th>
            <th>Rate</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
    <div class="slip-summary-row">
      <div><strong>Gross Amount:</strong> ${Number(
        entry.gross
      ).toLocaleString()} PKR</div>
      <div><strong>Transport / Loading:</strong> ${Number(
        entry.transport || 0
      ).toLocaleString()} PKR</div>
      <div><strong>Discount:</strong> ${Number(
        entry.discount || 0
      ).toLocaleString()} PKR</div>
      <div><strong>Net Bill Total:</strong> ${Number(
        entry.total
      ).toLocaleString()} PKR</div>
      <div><strong>Paid Amount:</strong> ${Number(
        entry.paid
      ).toLocaleString()} PKR</div>
      <div><strong>This Bill Balance:</strong> <span class="due-text">${Number(
        entry.balance
      ).toLocaleString()} PKR</span></div>
      <div><strong>Previous Due:</strong> ${Number(
        entry.prevDue || 0
      ).toLocaleString()} PKR</div>
      <div><strong>Total Due w/ Prev:</strong> <span class="due-text">${totalDueWithPrev.toLocaleString()} PKR</span></div>
    </div>
  `;
  billSlipSection.classList.remove("hidden");
  archiveGeneratedBill(entry);
}

function viewLedgerBillSlip(id) {
  const target = getLedger().find((r) => r.id === id);
  if (!target) return;
  const normalized = normalizeLedgerEntry(target);
  lastGeneratedBill = normalized;
  showBillSlip(normalized);
  billSlipSection.scrollIntoView({ behavior: "smooth", block: "start" });
}

function printCurrentSlip() {
  document.body.classList.add("printing-slip");
  window.print();
}

window.addEventListener("afterprint", () => {
  document.body.classList.remove("printing-slip");
});

printLastBillBtn.addEventListener("click", () => {
  const targetBill =
    lastGeneratedBill || (getLedger().length ? getLedger()[0] : null);
  if (!targetBill) {
    showToast("No bill available to print.", "warn");
    return;
  }
  showBillSlip(targetBill);
  printCurrentSlip();
});

closeSlipBtn.addEventListener("click", () => {
  document.body.classList.remove("printing-slip");
  billSlipSection.classList.add("hidden");
});

// ==========================================
// 8. SAVED BILLS ARCHIVE (PAST CUSTOMER BILLS)
// ==========================================
function archiveGeneratedBill(rawEntry) {
  const normalized = normalizeLedgerEntry(rawEntry);
  if (normalized.type !== "OUT") return;

  const filtered = savedBills.filter((b) => b.id !== normalized.id);
  savedBills = [normalized, ...filtered];
  persistSavedBills();
  renderSavedBillsArchive();
}

function reopenSavedBill(id) {
  const target =
    savedBills.find((b) => b.id === id) || getLedger().find((r) => r.id === id);
  if (!target) {
    showToast("Saved bill not found.", "warn");
    return;
  }
  const normalized = normalizeLedgerEntry(target);
  lastGeneratedBill = normalized;
  showBillSlip(normalized);
  billSlipSection.scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderSavedBillsArchive() {
  if (!savedBillsBody) return;
  const q = (savedBillsSearch ? savedBillsSearch.value : "")
    .trim()
    .toLowerCase();
  const fromDate = savedBillsFromDate ? savedBillsFromDate.value : "";
  const toDate = savedBillsToDate ? savedBillsToDate.value : "";

  const list = savedBills.map(normalizeLedgerEntry).filter((b) => {
    if (fromDate && b.date < fromDate) return false;
    if (toDate && b.date > toDate) return false;

    const itemsText = b.items
      .map((it) => `${it.item} ${it.category} ${it.qty} ${it.unit}`)
      .join(" ")
      .toLowerCase();

    return (
      String(b.billNo || "").toLowerCase().includes(q) ||
      String(b.date || "").toLowerCase().includes(q) ||
      String(b.party || "").toLowerCase().includes(q) ||
      String(b.vehicle || "").toLowerCase().includes(q) ||
      itemsText.includes(q)
    );
  });

  savedBillsBody.innerHTML = "";
  if (!list.length) {
    savedBillsBody.innerHTML = `<tr><td colspan="9">No matching saved customer bills found. Generated customer bills appear here automatically.</td></tr>`;
    return;
  }

  list.forEach((b) => {
    const tr = document.createElement("tr");
    const summaryText = b.items
      .map(
        (it) =>
          `${escapeHtml(it.item)} (${escapeHtml(it.category)}): ${Number(
            it.qty
          ).toLocaleString()} ${escapeHtml(it.unit)}`
      )
      .join(", ");

    const bal = Number(b.balance) || 0;
    const balHtml =
      bal > 0
        ? `<span class="due-text">${bal.toLocaleString()} PKR</span>`
        : `${bal.toLocaleString()} PKR`;

    const methodClass =
      b.paymentMethod === "Online" ? "method-pill online" : "method-pill";

    tr.innerHTML = `
      <td><strong>${escapeHtml(b.billNo || "-")}</strong></td>
      <td>${escapeHtml(b.date)}</td>
      <td>${escapeHtml(b.party)}</td>
      <td>${escapeHtml(b.vehicle || "-")}</td>
      <td>${summaryText}</td>
      <td><strong>${Number(b.total).toLocaleString()} PKR</strong></td>
      <td><strong>${Number(b.paid).toLocaleString()}</strong><span class="${methodClass}">${escapeHtml(
      b.paymentMethod || "Cash"
    )}</span></td>
      <td>${balHtml}</td>
      <td>
        <button type="button" class="btn-edit" onclick="reopenSavedBill('${escapeAttr(
          b.id
        )}')">View / Print</button>
      </td>
    `;
    savedBillsBody.appendChild(tr);
  });
}

if (savedBillsSearch) {
  savedBillsSearch.addEventListener("input", renderSavedBillsArchive);
}
if (savedBillsFromDate) {
  savedBillsFromDate.addEventListener("change", renderSavedBillsArchive);
}
if (savedBillsToDate) {
  savedBillsToDate.addEventListener("change", renderSavedBillsArchive);
}

// ==========================================
// 9. PAYMENT SETTLEMENT & SUMMARY CARDS
// ==========================================
async function receivePendingPayment(id) {
  const target = getLedger().find((r) => r.id === id);
  if (!target) return;

  const entry = normalizeLedgerEntry(target);
  if (entry.balance <= 0) {
    showToast("No pending balance remaining on this entry.", "info");
    return;
  }

  const isSupplierPurchase = entry.type === "IN";
  const promptTitle = isSupplierPurchase
    ? `Supplier: ${entry.party}\nAmount Payable to Supplier: ${Number(
        entry.balance
      ).toLocaleString()} PKR\n\nEnter amount paid to supplier now (PKR):`
    : `Customer: ${entry.party}\nPending Balance: ${Number(
        entry.balance
      ).toLocaleString()} PKR\n\nEnter amount received from customer now (PKR):`;

  const inputVal = prompt(promptTitle, String(entry.balance));
  if (inputVal === null) return;

  const amountVal = parseFloat(inputVal);
  if (isNaN(amountVal) || amountVal <= 0) {
    showToast("Please enter a valid amount greater than 0.", "warn");
    return;
  }

  const methodInput = prompt(
    "Payment Method (type Cash or Online):",
    entry.paymentMethod || "Cash"
  );
  if (methodInput === null) return;
  const methodVal =
    methodInput.trim().toLowerCase() === "online" ? "Online" : "Cash";

  const payDateInput = prompt(
    "Payment Date (YYYY-MM-DD):",
    new Date().toISOString().slice(0, 10)
  );
  if (payDateInput === null) return;
  const payDate = payDateInput.trim() || new Date().toISOString().slice(0, 10);

  const defaultNote = isSupplierPurchase ? "Paid to supplier" : "Settlement";
  const noteInput = prompt("Note (optional):", defaultNote) ?? "";
  const newPaid = entry.paid + amountVal;
  const updatedPayments = [
    ...entry.payments,
    { amount: amountVal, date: payDate, method: methodVal, note: noteInput.trim() }
  ];

  const updated = normalizeLedgerEntry({
    ...entry,
    paymentMethod: methodVal,
    paid: newPaid,
    balance: entry.total - newPaid,
    payments: updatedPayments
  });

  await updateLedgerEntry(updated);

  if (updated.type === "OUT") {
    archiveGeneratedBill(updated);
  }

  if (lastGeneratedBill && lastGeneratedBill.id === updated.id) {
    lastGeneratedBill = updated;
    showBillSlip(updated);
  }

  renderAll();
  showToast("Payment recorded and ledger updated.", "info");
}

function renderSummary(ledger) {
  refreshMonthOptions(ledger);
  const selectedMonth = salesMonthFilter.value || "ALL";

  const stockByItem = {};
  const minStockByItem = {};
  let totalSales = 0;
  let cashSales = 0;
  let onlineSales = 0;
  let totalReceivable = 0;
  let totalPayable = 0;

  getCatalog().forEach((c) => {
    if (c.item) {
      if (!stockByItem[c.item]) {
        stockByItem[c.item] = { qty: 0, unit: c.unit || "" };
      }
      const minVal = Number(c.minStock) || 0;
      if (minVal > 0) {
        minStockByItem[c.item] = Math.max(minStockByItem[c.item] || 0, minVal);
      }
    }
  });

  ledger.forEach((rawRow) => {
    const row = normalizeLedgerEntry(rawRow);
    const factor = row.type === "IN" ? 1 : -1;

    row.items.forEach((it) => {
      const qty = Number(it.qty) || 0;
      if (!it.item) return;
      if (!stockByItem[it.item]) {
        stockByItem[it.item] = { qty: 0, unit: it.unit || "" };
      }
      if (it.unit && !stockByItem[it.item].unit) {
        stockByItem[it.item].unit = it.unit;
      }
      stockByItem[it.item].qty += qty * factor;
    });

    const bal = Number(row.balance) || 0;
    const matchesMonth =
      selectedMonth === "ALL" ||
      (typeof row.date === "string" && row.date.startsWith(selectedMonth));

    if (row.type === "OUT") {
      if (matchesMonth) {
        const saleAmt = Number(row.total) || 0;
        totalSales += saleAmt;
        if (row.paymentMethod === "Online") {
          onlineSales += saleAmt;
        } else {
          cashSales += saleAmt;
        }
      }
      if (bal > 0) totalReceivable += bal;
    } else if (row.type === "IN") {
      if (bal > 0) totalPayable += bal;
    }
  });

  const itemCardsHtml = Object.entries(stockByItem)
    .map(([name, info]) => {
      const rawQty = Number(info.qty) || 0;
      const isNegative = rawQty < 0;
      const displayQty = Math.max(0, rawQty);
      const threshold = minStockByItem[name] || 0;
      const isLowStock = isNegative || (threshold > 0 && displayQty <= threshold);

      return `
      <div class="card ${isLowStock ? "card-warning" : ""}">
        <h3>${escapeHtml(name)}</h3>
        <p>${displayQty.toLocaleString(undefined, { maximumFractionDigits: 2 })} <span style="font-size:13px;font-weight:500;">${escapeHtml(
        info.unit
      )}</span></p>
        ${
          isNegative
            ? `<span class="low-stock-tag">Over-billed (${rawQty.toFixed(1)})</span>`
            : isLowStock
            ? `<span class="low-stock-tag">Low Stock (Min: ${threshold})</span>`
            : ""
        }
      </div>
    `;
    })
    .join("");

  const monthTag = selectedMonth === "ALL" ? "All Months" : selectedMonth;

  summaryCards.innerHTML = `
    ${itemCardsHtml}
    <div class="card">
      <h3>Total Sales (${escapeHtml(monthTag)})</h3>
      <p>${totalSales.toLocaleString()} <span style="font-size:13px;font-weight:500;">PKR</span></p>
    </div>
    <div class="card card-cash">
      <h3>Cash Sales (${escapeHtml(monthTag)})</h3>
      <p>${cashSales.toLocaleString()} <span style="font-size:13px;font-weight:500;">PKR</span></p>
    </div>
    <div class="card card-online">
      <h3>Online Sales (${escapeHtml(monthTag)})</h3>
      <p>${onlineSales.toLocaleString()} <span style="font-size:13px;font-weight:500;">PKR</span></p>
    </div>
    <div class="card card-warning">
      <h3>Total Receivable / Due (PKR)</h3>
      <p>${totalReceivable.toLocaleString()}</p>
    </div>
    <div class="card card-warning">
      <h3>Total Payable to Suppliers (PKR)</h3>
      <p>${totalPayable.toLocaleString()}</p>
    </div>
  `;
}

// ==========================================
// 10. LEDGER TABLE, PROTECTED DELETE & EXPORTS
// ==========================================
async function deleteLedgerEntry(id) {
  const authorized = await verifyAdminAction("delete this entry");
  if (!authorized) return;

  if (!confirm("Delete this entry from ledger?")) return;
  await removeLedgerEntry(id);

  const beforeArchiveLen = savedBills.length;
  savedBills = savedBills.filter((b) => b.id !== id);
  if (savedBills.length !== beforeArchiveLen) {
    persistSavedBills();
  }

  if (editingLedgerId.value === id) {
    resetBillFormMode();
  }
  renderAll();
  showToast("Ledger entry deleted.", "warn");
}

function renderLedger(ledger) {
  const query = ledgerSearch.value.trim().toLowerCase();
  const filterVal = ledgerFilter.value;

  const filtered = ledger.map(normalizeLedgerEntry).filter((r) => {
    const itemsBlob = r.items
      .map((it) => `${it.item} ${it.category} ${it.qty} ${it.unit} ${it.rate}`)
      .join(" ")
      .toLowerCase();

    const textMatch =
      itemsBlob.includes(query) ||
      (r.party || "").toLowerCase().includes(query) ||
      (r.vehicle || "").toLowerCase().includes(query) ||
      (r.billNo || "").toLowerCase().includes(query) ||
      (r.paymentMethod || "").toLowerCase().includes(query);

    if (!textMatch) return false;
    if (filterVal === "OUT") return r.type === "OUT";
    if (filterVal === "IN") return r.type === "IN";
    if (filterVal === "CASH") return r.paymentMethod === "Cash";
    if (filterVal === "ONLINE") return r.paymentMethod === "Online";
    if (filterVal === "DUE") return Number(r.balance) > 0;
    return true;
  });

  ledgerBody.innerHTML = "";
  if (!filtered.length) {
    ledgerBody.innerHTML = `<tr><td colspan="12">No matching ledger records found.</td></tr>`;
    return;
  }

  filtered.forEach((rec) => {
    const tr = document.createElement("tr");
    const badge =
      rec.type === "IN"
        ? '<span class="badge-in">Stock In</span>'
        : '<span class="badge-out">Bill / Out</span>';

    const bal = Number(rec.balance) || 0;
    const balHtml =
      bal > 0
        ? `<span class="due-text">${bal.toLocaleString()}</span>`
        : bal.toLocaleString();

    const itemsLinesHtml = rec.items
      .map(
        (it) =>
          `<div><strong>${escapeHtml(it.item)}</strong> (${escapeHtml(
            it.category
          )}) — ${Number(it.qty).toLocaleString()} ${escapeHtml(
            it.unit
          )} × ${Number(it.rate).toLocaleString()} = <strong>${Number(
            it.amount
          ).toLocaleString()}</strong></div>`
      )
      .join("");

    const historyHtml =
      Array.isArray(rec.payments) && rec.payments.length > 0
        ? `<div class="pay-history-list">${rec.payments
            .map(
              (p) =>
                `• ${escapeHtml(p.date)}: ${Number(
                  p.amount
                ).toLocaleString()} [${escapeHtml(
                  p.method || rec.paymentMethod || "Cash"
                )}]${p.note ? ` (${escapeHtml(p.note)})` : ""}`
            )
            .join("<br>")}</div>`
        : "";

    const methodClass =
      rec.paymentMethod === "Online" ? "method-pill online" : "method-pill";
    const actionLabel = rec.type === "IN" ? "Pay Supplier" : "Receive Payment";
    const payBtnHtml =
      bal > 0
        ? `<button type="button" class="btn-edit" onclick="receivePendingPayment('${escapeAttr(
            rec.id
          )}')">${actionLabel}</button>`
        : "";

    tr.innerHTML = `
      <td>${escapeHtml(rec.date)}</td>
      <td>${badge}</td>
      <td>${itemsLinesHtml}</td>
      <td>${escapeHtml(rec.party)}</td>
      <td>${escapeHtml(rec.vehicle || "-")}</td>
      <td>${Number(rec.gross || rec.total).toLocaleString()}</td>
      <td>${Number(rec.transport || 0).toLocaleString()}</td>
      <td>${Number(rec.discount || 0).toLocaleString()}</td>
      <td><strong>${Number(rec.total).toLocaleString()}</strong></td>
      <td><div><strong>${Number(
        rec.paid
      ).toLocaleString()}</strong><span class="${methodClass}">${escapeHtml(
      rec.paymentMethod || "Cash"
    )}</span></div>${historyHtml}</td>
      <td>${balHtml}</td>
      <td>
        <div class="action-btns">
          ${payBtnHtml}
          <button type="button" class="btn-edit" onclick="startEditLedgerEntry('${escapeAttr(
            rec.id
          )}')">Edit</button>
          <button type="button" class="btn-edit" onclick="viewLedgerBillSlip('${escapeAttr(
            rec.id
          )}')">Slip</button>
          <button type="button" class="btn-delete" onclick="deleteLedgerEntry('${escapeAttr(
            rec.id
          )}')">Delete</button>
        </div>
      </td>
    `;
    ledgerBody.appendChild(tr);
  });
}

ledgerFilter.addEventListener("change", renderAll);
ledgerSearch.addEventListener("input", renderAll);

document.getElementById("backupDbBtn").addEventListener("click", () => {
  const payload = {
    catalog: getCatalog(),
    ledger: getLedger(),
    savedBills: savedBills
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json"
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `khaleel-brothers-full-db-${new Date()
    .toISOString()
    .slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast("Full database backup (.json) downloaded.", "info");
});

const restoreFileInput = document.getElementById("restoreFileInput");
document
  .getElementById("restoreDbBtn")
  .addEventListener("click", () => restoreFileInput.click());

restoreFileInput.addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (ev) => {
    try {
      const parsed = JSON.parse(ev.target.result);
      if (Array.isArray(parsed.catalog) && Array.isArray(parsed.ledger)) {
        await persistRestoredState(parsed.catalog, parsed.ledger);
        savedBills = Array.isArray(parsed.savedBills)
          ? parsed.savedBills
              .map(normalizeLedgerEntry)
              .filter((b) => b.type === "OUT")
          : [];
        persistSavedBills();
        refreshBillingDropdowns();
        renderCatalogTable();
        renderAll();
        showToast("Database restored successfully!", "info");
      } else {
        throw new Error("Invalid backup structure");
      }
    } catch {
      showToast("Invalid JSON backup file.", "error");
    }
    restoreFileInput.value = "";
  };
  reader.readAsText(file);
});

document.getElementById("exportCsvBtn").addEventListener("click", () => {
  const ledger = getLedger().map(normalizeLedgerEntry);
  if (!ledger.length) {
    showToast("No records to export.", "warn");
    return;
  }
  const headers = [
    "BillNo",
    "Date",
    "Type",
    "Items",
    "Party",
    "Vehicle",
    "Gross",
    "Transport",
    "Discount",
    "NetTotal",
    "PaymentMethod",
    "Paid",
    "Balance"
  ];
  const rows = ledger.map((r) => {
    const summary = r.items
      .map(
        (it) =>
          `${it.item} (${it.category}) ${it.qty} ${it.unit} @ ${it.rate}`
      )
      .join(" | ");
    return [
      r.billNo || "",
      r.date,
      r.type,
      `"${summary.replace(/"/g, '""')}"`,
      `"${String(r.party || "").replace(/"/g, '""')}"`,
      `"${String(r.vehicle || "").replace(/"/g, '""')}"`,
      r.gross || r.total,
      r.transport || 0,
      r.discount || 0,
      r.total,
      r.paymentMethod || "Cash",
      r.paid,
      r.balance
    ];
  });
  const csv =
    "\uFEFF" +
    [headers.join(","), ...rows.map((row) => row.join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `khaleel-brothers-ledger-${new Date()
    .toISOString()
    .slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast("CSV ledger exported.", "info");
});

// ==========================================
// 11. HELPERS & APPLICATION BOOT
// ==========================================
function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(val) {
  return escapeHtml(val).replace(/'/g, "&#39;");
}

function renderAll() {
  const ledger = getLedger();
  refreshPartySuggestions();
  renderPartyStatement();
  renderSummary(ledger);
  renderLedger(ledger);
  renderSavedBillsArchive();
}

(async function bootApp() {
  await initDataLayer();
  syncAdminUI();
  refreshBillingDropdowns();
  renderBillItemsTable();
  renderAll();
})();