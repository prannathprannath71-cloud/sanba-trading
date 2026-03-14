// Simple vegetable trading web app
// - Menu with images
// - Cart & billing with GST
// - Pay Now (QR) + save bill
// - Print bill
// - Clear cart
// - Manage menu (CRUD)
// - Monthly sales report

const STORAGE_KEYS = {
  VEG_MENU: "veg_menu",
  SALES: "veg_sales_history",
};

const TAX_RATE = 0.05;

// Default starter menu
const defaultVegetables = [
  {
    id: crypto.randomUUID(),
    name: "Tomato",
    price: 40,
    unit: "kg",
    category: "Fruit vegetable",
    image:
      "https://images.pexels.com/photos/8390/food-wood-tomatoes.jpg?auto=compress&cs=tinysrgb&w=600",
  },
  {
    id: crypto.randomUUID(),
    name: "Potato",
    price: 30,
    unit: "kg",
    category: "Root",
    image:
      "https://images.pexels.com/photos/7070890/pexels-photo-7070890.jpeg?auto=compress&cs=tinysrgb&w=600",
  },
  {
    id: crypto.randomUUID(),
    name: "Onion",
    price: 35,
    unit: "kg",
    category: "Bulb",
    image:
      "https://images.pexels.com/photos/143133/pexels-photo-143133.jpeg?auto=compress&cs=tinysrgb&w=600",
  },
  {
    id: crypto.randomUUID(),
    name: "Coriander",
    price: 15,
    unit: "bunch",
    category: "Leafy",
    image:
      "https://images.pexels.com/photos/1431333/pexels-photo-1431333.jpeg?auto=compress&cs=tinysrgb&w=600",
  },
  {
    id: crypto.randomUUID(),
    name: "Carrot",
    price: 50,
    unit: "kg",
    category: "Root",
    image:
      "https://images.pexels.com/photos/65174/pexels-photo-65174.jpeg?auto=compress&cs=tinysrgb&w=600",
  },
  {
    id: crypto.randomUUID(),
    name: "Cabbage",
    price: 28,
    unit: "kg",
    category: "Leafy",
    image:
      "https://images.pexels.com/photos/2652954/pexels-photo-2652954.jpeg?auto=compress&cs=tinysrgb&w=600",
  },
];

let vegetables = [];
let cart = [];

// DOM
const sectionButtons = document.querySelectorAll(".nav-btn");
const sections = document.querySelectorAll(".section");

const vegListEl = document.getElementById("vegList");
const searchInputEl = document.getElementById("searchInput");

const cartItemsEl = document.getElementById("cartItems");
const subtotalValueEl = document.getElementById("subtotalValue");
const taxValueEl = document.getElementById("taxValue");
const grandTotalValueEl = document.getElementById("grandTotalValue");

const clearCartBtn = document.getElementById("clearCartBtn");
const printBillBtn = document.getElementById("printBillBtn");
const payNowBtn = document.getElementById("payNowBtn");

const qrModalEl = document.getElementById("qrModal");
const closeQrModalBtn = document.getElementById("closeQrModalBtn");
const completePaymentBtn = document.getElementById("completePaymentBtn");

// Manage menu DOM
const vegForm = document.getElementById("vegForm");
const vegIdInput = document.getElementById("vegId");
const vegNameInput = document.getElementById("vegName");
const vegPriceInput = document.getElementById("vegPrice");
const vegUnitInput = document.getElementById("vegUnit");
const vegImageInput = document.getElementById("vegImage");
const vegCategoryInput = document.getElementById("vegCategory");
const resetVegFormBtn = document.getElementById("resetVegFormBtn");
const manageVegListEl = document.getElementById("manageVegList");

// Report DOM
const reportMonthInput = document.getElementById("reportMonth");
const refreshReportBtn = document.getElementById("refreshReportBtn");
const reportTotalSalesEl = document.getElementById("reportTotalSales");
const reportTotalBillsEl = document.getElementById("reportTotalBills");
const reportItemsEl = document.getElementById("reportItems");

// Helpers
const currency = (v) => `₹${v.toFixed(2)}`;

function loadMenu() {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.VEG_MENU);
    if (stored) {
      vegetables = JSON.parse(stored);
    } else {
      vegetables = defaultVegetables;
      localStorage.setItem(
        STORAGE_KEYS.VEG_MENU,
        JSON.stringify(vegetables)
      );
    }
  } catch {
    vegetables = defaultVegetables;
  }
}

function saveMenu() {
  localStorage.setItem(STORAGE_KEYS.VEG_MENU, JSON.stringify(vegetables));
}

function loadSales() {
  try {
    const stored = localStorage.getItem(STORAGE_KEYS.SALES);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

function saveSales(sales) {
  localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify(sales));
}

// UI: navigation
sectionButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.section;
    sectionButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");

    sections.forEach((sec) => {
      sec.classList.toggle("active", sec.id === target);
    });
  });
});

// UI: menu
function renderMenu(filter = "") {
  const query = filter.trim().toLowerCase();
  const items = vegetables.filter((v) => {
    if (!query) return true;
    return (
      v.name.toLowerCase().includes(query) ||
      (v.category && v.category.toLowerCase().includes(query))
    );
  });

  vegListEl.innerHTML = "";
  if (!items.length) {
    vegListEl.innerHTML =
      '<p style="color:#9ca3af;font-size:0.85rem;">No items found.</p>';
    return;
  }

  for (const veg of items) {
    const card = document.createElement("article");
    card.className = "veg-card";
    card.innerHTML = `
      <div class="veg-image-wrapper">
        <img class="veg-image" src="${veg.image || ""}" alt="${veg.name}" onerror="this.style.display='none'" />
        <div class="veg-overlay"></div>
      </div>
      <div class="veg-body">
        <div class="veg-title">
          <span>${veg.name}</span>
          <span>${currency(veg.price)} / ${veg.unit}</span>
        </div>
        <div class="veg-meta">
          ${veg.category || ""}
        </div>
        <div class="veg-actions">
          <span class="pill">Tap to add</span>
          <button class="primary-btn add-to-cart-btn" data-id="${veg.id}">Add</button>
        </div>
      </div>
    `;
    vegListEl.appendChild(card);
  }

  vegListEl
    .querySelectorAll(".add-to-cart-btn")
    .forEach((btn) =>
      btn.addEventListener("click", () => addToCart(btn.dataset.id))
    );
}

searchInputEl.addEventListener("input", (e) => {
  renderMenu(e.target.value);
});

// Cart
function addToCart(vegId) {
  const veg = vegetables.find((v) => v.id === vegId);
  if (!veg) return;

  const existing = cart.find((c) => c.id === vegId);
  if (existing) {
    existing.qty += 1;
  } else {
    cart.push({
      id: veg.id,
      name: veg.name,
      price: veg.price,
      unit: veg.unit,
      qty: 1,
    });
  }
  renderCart();
}

function updateCartQty(vegId, qty) {
  const item = cart.find((c) => c.id === vegId);
  if (!item) return;
  const value = Number(qty);
  if (!Number.isFinite(value) || value <= 0) {
    removeFromCart(vegId);
    return;
  }
  item.qty = value;
  renderCart();
}

function removeFromCart(vegId) {
  cart = cart.filter((c) => c.id !== vegId);
  renderCart();
}

function clearCart() {
  cart = [];
  renderCart();
}

function calculateTotals() {
  const subtotal = cart.reduce(
    (sum, item) => sum + item.price * item.qty,
    0
  );
  const tax = subtotal * TAX_RATE;
  const grandTotal = subtotal + tax;
  return { subtotal, tax, grandTotal };
}

function renderCart() {
  cartItemsEl.innerHTML = "";
  if (!cart.length) {
    cartItemsEl.innerHTML =
      '<tr><td colspan="5" style="text-align:center;color:#9ca3af;font-size:0.8rem;">Cart is empty</td></tr>';
  } else {
    for (const item of cart) {
      const row = document.createElement("tr");
      row.innerHTML = `
        <td>${item.name}</td>
        <td>
          <input class="qty-input" type="number" min="1" step="1" value="${item.qty}" data-id="${item.id}" />
        </td>
        <td>${currency(item.price)}</td>
        <td>${currency(item.price * item.qty)}</td>
        <td>
          <button class="small-icon-btn danger" data-id="${item.id}">✕</button>
        </td>
      `;
      cartItemsEl.appendChild(row);
    }
  }

  const { subtotal, tax, grandTotal } = calculateTotals();
  subtotalValueEl.textContent = currency(subtotal);
  taxValueEl.textContent = currency(tax);
  grandTotalValueEl.textContent = currency(grandTotal);

  cartItemsEl
    .querySelectorAll(".qty-input")
    .forEach((input) =>
      input.addEventListener("change", () =>
        updateCartQty(input.dataset.id, input.value)
      )
    );

  cartItemsEl
    .querySelectorAll(".small-icon-btn.danger")
    .forEach((btn) =>
      btn.addEventListener("click", () => removeFromCart(btn.dataset.id))
    );
}

clearCartBtn.addEventListener("click", () => {
  if (!cart.length) return;
  const ok = confirm("Clear all items from cart?");
  if (ok) clearCart();
});

printBillBtn.addEventListener("click", () => {
  if (!cart.length) {
    alert("Cart is empty.");
    return;
  }
  window.print();
});

// QR modal + payment
function openQrModal() {
  if (!cart.length) {
    alert("Cart is empty.");
    return;
  }
  qrModalEl.classList.remove("hidden");
}

function closeQrModal() {
  qrModalEl.classList.add("hidden");
}

payNowBtn.addEventListener("click", openQrModal);
closeQrModalBtn.addEventListener("click", closeQrModal);

qrModalEl.addEventListener("click", (e) => {
  if (e.target === qrModalEl) {
    closeQrModal();
  }
});

completePaymentBtn.addEventListener("click", () => {
  if (!cart.length) return;
  const { subtotal, tax, grandTotal } = calculateTotals();
  const now = new Date();

  const bill = {
    id: crypto.randomUUID(),
    createdAt: now.toISOString(),
    items: cart.map((c) => ({ ...c })),
    subtotal,
    tax,
    total: grandTotal,
  };

  const sales = loadSales();
  sales.push(bill);
  saveSales(sales);

  closeQrModal();
  clearCart();
  alert("Payment saved. Bill recorded in monthly report.");

  // Auto-jump to report for convenience
  const monthStr = now.toISOString().slice(0, 7);
  reportMonthInput.value = monthStr;
  showSection("report-section");
  renderReport();
});

function showSection(id) {
  sections.forEach((sec) => {
    sec.classList.toggle("active", sec.id === id);
  });
  sectionButtons.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.section === id);
  });
}

// Manage menu (CRUD)
function resetVegForm() {
  vegIdInput.value = "";
  vegNameInput.value = "";
  vegPriceInput.value = "";
  vegUnitInput.value = "";
  vegImageInput.value = "";
  vegCategoryInput.value = "";
}

resetVegFormBtn.addEventListener("click", resetVegForm);

vegForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const id = vegIdInput.value || crypto.randomUUID();
  const name = vegNameInput.value.trim();
  const price = Number(vegPriceInput.value);
  const unit = vegUnitInput.value.trim();
  const image = vegImageInput.value.trim();
  const category = vegCategoryInput.value.trim();

  if (!name || !unit || !Number.isFinite(price) || price < 0) {
    alert("Please enter valid name, unit and price.");
    return;
  }

  const existingIndex = vegetables.findIndex((v) => v.id === id);
  const vegObj = { id, name, price, unit, image, category };

  if (existingIndex >= 0) {
    vegetables[existingIndex] = vegObj;
  } else {
    vegetables.push(vegObj);
  }

  saveMenu();
  resetVegForm();
  renderMenu(searchInputEl.value);
  renderManageList();
});

function renderManageList() {
  manageVegListEl.innerHTML = "";
  if (!vegetables.length) {
    manageVegListEl.innerHTML =
      '<tr><td colspan="5" style="text-align:center;color:#9ca3af;font-size:0.8rem;">No items in menu.</td></tr>';
    return;
  }

  for (const veg of vegetables) {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${veg.name}</td>
      <td>${currency(veg.price)}</td>
      <td>${veg.unit}</td>
      <td>${veg.category || ""}</td>
      <td style="text-align:right;">
        <button class="small-icon-btn" data-id="${veg.id}" data-action="edit">Edit</button>
        <button class="small-icon-btn danger" data-id="${veg.id}" data-action="delete">Delete</button>
      </td>
    `;
    manageVegListEl.appendChild(row);
  }

  manageVegListEl.querySelectorAll("button").forEach((btn) => {
    const id = btn.dataset.id;
    const action = btn.dataset.action;
    if (action === "edit") {
      btn.addEventListener("click", () => editVeg(id));
    } else if (action === "delete") {
      btn.addEventListener("click", () => deleteVeg(id));
    }
  });
}

function editVeg(id) {
  const veg = vegetables.find((v) => v.id === id);
  if (!veg) return;
  vegIdInput.value = veg.id;
  vegNameInput.value = veg.name;
  vegPriceInput.value = veg.price;
  vegUnitInput.value = veg.unit;
  vegImageInput.value = veg.image || "";
  vegCategoryInput.value = veg.category || "";
  showSection("manage-section");
}

function deleteVeg(id) {
  const veg = vegetables.find((v) => v.id === id);
  if (!veg) return;
  const ok = confirm(`Delete "${veg.name}" from menu?`);
  if (!ok) return;
  vegetables = vegetables.filter((v) => v.id !== id);
  saveMenu();
  renderMenu(searchInputEl.value);
  renderManageList();
}

// Reports
function renderReport() {
  const monthValue = reportMonthInput.value;
  const sales = loadSales();

  let filtered = sales;
  if (monthValue) {
    filtered = sales.filter((bill) =>
      bill.createdAt.startsWith(monthValue)
    );
  }

  const totalBills = filtered.length;
  const totalSales = filtered.reduce((sum, bill) => sum + bill.total, 0);

  reportTotalBillsEl.textContent = String(totalBills);
  reportTotalSalesEl.textContent = currency(totalSales);

  const itemMap = new Map();
  for (const bill of filtered) {
    for (const item of bill.items) {
      if (!itemMap.has(item.name)) {
        itemMap.set(item.name, { name: item.name, qty: 0, revenue: 0 });
      }
      const entry = itemMap.get(item.name);
      entry.qty += item.qty;
      entry.revenue += item.qty * item.price;
    }
  }

  const items = Array.from(itemMap.values()).sort(
    (a, b) => b.revenue - a.revenue
  );

  reportItemsEl.innerHTML = "";
  if (!items.length) {
    reportItemsEl.innerHTML =
      '<tr><td colspan="3" style="text-align:center;color:#9ca3af;font-size:0.8rem;">No sales yet.</td></tr>';
    return;
  }
  for (const item of items) {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${item.name}</td>
      <td>${item.qty}</td>
      <td>${currency(item.revenue)}</td>
    `;
    reportItemsEl.appendChild(row);
  }
}

refreshReportBtn.addEventListener("click", renderReport);

// Initialise
function init() {
  loadMenu();
  renderMenu();
  renderCart();
  renderManageList();

  // Default report month = current month
  const now = new Date();
  reportMonthInput.value = now.toISOString().slice(0, 7);
  renderReport();
}

document.addEventListener("DOMContentLoaded", init);

