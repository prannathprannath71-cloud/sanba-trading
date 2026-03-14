const path = require("path");
const express = require("express");
const sqlite3 = require("sqlite3").verbose();

const app = express();
const PORT = process.env.PORT || 3000;

// Basic middleware
app.use(express.json());

// Serve static frontend
const publicDir = path.join(__dirname, "public");
app.use(express.static(publicDir));

// --- SQLite database setup ---
const dbPath = path.join(__dirname, "db", "veg-trade.db");
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT,
      price REAL NOT NULL,
      unit TEXT NOT NULL,
      image_url TEXT,
      is_active INTEGER NOT NULL DEFAULT 1
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      datetime TEXT NOT NULL,
      total_amount REAL NOT NULL,
      payment_method TEXT,
      note TEXT
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      item_id INTEGER,
      name TEXT NOT NULL,
      price REAL NOT NULL,
      quantity REAL NOT NULL,
      line_total REAL NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id),
      FOREIGN KEY (item_id) REFERENCES items(id)
    )
  `);
});

// Helper to run DB queries with Promise
function run(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) return reject(err);
      resolve(this);
    });
  });
}

function all(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

function get(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });
}

// --- API routes ---

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

// Menu CRUD
app.get("/api/items", async (req, res) => {
  try {
    const includeInactive = req.query.includeInactive === "1";
    const rows = await all(
      db,
      `SELECT id, name, category, price, unit, image_url AS imageUrl, is_active AS isActive
       FROM items
       ${includeInactive ? "" : "WHERE is_active = 1"}
       ORDER BY name ASC`
    );
    res.json(rows);
  } catch (err) {
    console.error("GET /api/items error", err);
    res.status(500).json({ error: "Failed to load items" });
  }
});

app.post("/api/items", async (req, res) => {
  try {
    const { name, category, price, unit, imageUrl, isActive = 1 } = req.body;
    if (!name || !unit || typeof price !== "number") {
      return res.status(400).json({ error: "Invalid item data" });
    }

    const result = await run(
      db,
      `
      INSERT INTO items (name, category, price, unit, image_url, is_active)
      VALUES (?, ?, ?, ?, ?, ?)
    `,
      [name, category || null, price, unit, imageUrl || null, isActive ? 1 : 0]
    );

    const created = await get(
      db,
      `SELECT id, name, category, price, unit, image_url AS imageUrl, is_active AS isActive
       FROM items WHERE id = ?`,
      [result.lastID]
    );
    res.status(201).json(created);
  } catch (err) {
    console.error("POST /api/items error", err);
    res.status(500).json({ error: "Failed to create item" });
  }
});

app.put("/api/items/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { name, category, price, unit, imageUrl, isActive = 1 } = req.body;
    if (!name || !unit || typeof price !== "number" || !Number.isFinite(id)) {
      return res.status(400).json({ error: "Invalid item data" });
    }

    await run(
      db,
      `
      UPDATE items
      SET name = ?, category = ?, price = ?, unit = ?, image_url = ?, is_active = ?
      WHERE id = ?
    `,
      [name, category || null, price, unit, imageUrl || null, isActive ? 1 : 0, id]
    );

    const updated = await get(
      db,
      `SELECT id, name, category, price, unit, image_url AS imageUrl, is_active AS isActive
       FROM items WHERE id = ?`,
      [id]
    );
    res.json(updated);
  } catch (err) {
    console.error("PUT /api/items/:id error", err);
    res.status(500).json({ error: "Failed to update item" });
  }
});

// Soft delete: mark as inactive
app.delete("/api/items/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      return res.status(400).json({ error: "Invalid id" });
    }
    await run(db, `UPDATE items SET is_active = 0 WHERE id = ?`, [id]);
    res.status(204).end();
  } catch (err) {
    console.error("DELETE /api/items/:id error", err);
    res.status(500).json({ error: "Failed to delete item" });
  }
});

// Orders / billing
app.post("/api/orders", async (req, res) => {
  const { items, totalAmount, paymentMethod = "QR", note = "" } = req.body || {};

  if (!Array.isArray(items) || !items.length || typeof totalAmount !== "number") {
    return res.status(400).json({ error: "Invalid order data" });
  }

  const datetime = new Date().toISOString();

  db.serialize(async () => {
    try {
      await run(db, "BEGIN TRANSACTION");

      const orderResult = await run(
        db,
        `
        INSERT INTO orders (datetime, total_amount, payment_method, note)
        VALUES (?, ?, ?, ?)
      `,
        [datetime, totalAmount, paymentMethod, note]
      );

      const orderId = orderResult.lastID;

      for (const item of items) {
        const { itemId = null, name, price, quantity, lineTotal } = item;
        if (!name || typeof price !== "number" || typeof quantity !== "number") {
          throw new Error("Invalid order item");
        }
        await run(
          db,
          `
          INSERT INTO order_items (order_id, item_id, name, price, quantity, line_total)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
          [orderId, itemId, name, price, quantity, lineTotal ?? price * quantity]
        );
      }

      await run(db, "COMMIT");

      const savedOrder = await get(
        db,
        `SELECT id, datetime, total_amount AS totalAmount, payment_method AS paymentMethod, note
         FROM orders WHERE id = ?`,
        [orderId]
      );
      const savedItems = await all(
        db,
        `SELECT id, order_id AS orderId, item_id AS itemId, name, price, quantity, line_total AS lineTotal
         FROM order_items WHERE order_id = ?`,
        [orderId]
      );

      res.status(201).json({ ...savedOrder, items: savedItems });
    } catch (err) {
      console.error("POST /api/orders error", err);
      try {
        await run(db, "ROLLBACK");
      } catch {
        // ignore rollback errors
      }
      res.status(500).json({ error: "Failed to create order" });
    }
  });
});

// Orders listing by month (optional helper)
app.get("/api/orders", async (req, res) => {
  try {
    const { month } = req.query; // YYYY-MM
    let sql =
      "SELECT id, datetime, total_amount AS totalAmount, payment_method AS paymentMethod, note FROM orders";
    const params = [];
    if (month) {
      sql += " WHERE substr(datetime, 1, 7) = ?";
      params.push(month);
    }
    sql += " ORDER BY datetime DESC";

    const orders = await all(db, sql, params);
    res.json(orders);
  } catch (err) {
    console.error("GET /api/orders error", err);
    res.status(500).json({ error: "Failed to load orders" });
  }
});

// Monthly report
app.get("/api/reports/monthly", async (req, res) => {
  try {
    const { month } = req.query; // YYYY-MM
    if (!month) {
      return res.status(400).json({ error: "month=YYYY-MM is required" });
    }

    const summary = await get(
      db,
      `
      SELECT
        COUNT(*) AS totalBills,
        COALESCE(SUM(total_amount), 0) AS totalSales
      FROM orders
      WHERE substr(datetime, 1, 7) = ?
    `,
      [month]
    );

    const items = await all(
      db,
      `
      SELECT
        name,
        SUM(quantity) AS totalQuantity,
        SUM(line_total) AS totalRevenue
      FROM order_items
      WHERE order_id IN (
        SELECT id FROM orders WHERE substr(datetime, 1, 7) = ?
      )
      GROUP BY name
      ORDER BY totalRevenue DESC
    `,
      [month]
    );

    res.json({
      month,
      totalBills: summary.totalBills,
      totalSales: summary.totalSales,
      items,
    });
  } catch (err) {
    console.error("GET /api/reports/monthly error", err);
    res.status(500).json({ error: "Failed to load report" });
  }
});

// Fallback to index.html for root
app.get("*", (_req, res) => {
  res.sendFile(path.join(publicDir, "index.html"));
});

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});

