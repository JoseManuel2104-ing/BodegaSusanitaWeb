const express = require("express");
const cors = require("cors");
const path = require("path");
const { Pool } = require("pg");
const { construirXlsx } = require("./lib/xlsx");
require("dotenv").config();

const app = express();
app.use(cors());
app.use(express.json());
// Solo se publican la página y sus recursos (no el código del servidor, ni /db, ni /lib)
app.use("/css", express.static(path.join(__dirname, "css")));
app.use("/js", express.static(path.join(__dirname, "js")));
app.get("/", (req, res) => res.sendFile(path.join(__dirname, "index.html")));

const pool = new Pool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: String(process.env.DB_PASSWORD)
});


// ---------------------------------------------------------------------------
// Preparación de la base de datos al arrancar (no borra ni cambia datos existentes)
// ---------------------------------------------------------------------------
async function prepararBase() {
    const paso = async (nombre, sql) => { try { await pool.query(sql); } catch (e) { console.error(`No se pudo preparar ${nombre}:`, e.message); } };

    // RUC en proveedores
    await paso("la columna RUC", "ALTER TABLE proveedores ADD COLUMN IF NOT EXISTS ruc VARCHAR(11)");
    await paso("el índice del RUC", "CREATE UNIQUE INDEX IF NOT EXISTS proveedores_ruc_uq ON proveedores (ruc)");

    // Stock mínimo + movimientos de stock
    await paso("el stock mínimo", "ALTER TABLE productos ADD COLUMN IF NOT EXISTS stock_minimo NUMERIC NOT NULL DEFAULT 0");
    await paso("movimientos", `CREATE TABLE IF NOT EXISTS movimientos (
        id SERIAL PRIMARY KEY,
        producto_id INTEGER REFERENCES productos(id) ON DELETE SET NULL,
        producto_nombre VARCHAR(200) NOT NULL,
        tipo VARCHAR(10) NOT NULL CHECK (tipo IN ('entrada','salida','ajuste')),
        cantidad NUMERIC NOT NULL,
        stock_anterior NUMERIC NOT NULL,
        stock_nuevo NUMERIC NOT NULL,
        motivo VARCHAR(200),
        usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
        creado_en TIMESTAMP NOT NULL DEFAULT now()
    )`);
    await paso("el índice de movimientos", "CREATE INDEX IF NOT EXISTS movimientos_producto_idx ON movimientos (producto_id, creado_en DESC)");

    // Lotes (FEFO: primero en vencer, primero en salir) y datos extra para el kardex
    await paso("lotes", `CREATE TABLE IF NOT EXISTS lotes (
        id SERIAL PRIMARY KEY,
        producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
        codigo VARCHAR(40) NOT NULL,
        cantidad NUMERIC NOT NULL DEFAULT 0 CHECK (cantidad >= 0),
        costo_unitario NUMERIC NOT NULL DEFAULT 0,
        fecha_vencimiento DATE NOT NULL,
        creado_en TIMESTAMP NOT NULL DEFAULT now(),
        UNIQUE (producto_id, codigo)
    )`);
    await paso("el índice FEFO", "CREATE INDEX IF NOT EXISTS lotes_fefo_idx ON lotes (producto_id, fecha_vencimiento, id)");
    await paso("kardex (lote)", "ALTER TABLE movimientos ADD COLUMN IF NOT EXISTS lote_id INTEGER REFERENCES lotes(id) ON DELETE SET NULL");
    await paso("kardex (código de lote)", "ALTER TABLE movimientos ADD COLUMN IF NOT EXISTS lote_codigo VARCHAR(40)");
    await paso("kardex (vencimiento)", "ALTER TABLE movimientos ADD COLUMN IF NOT EXISTS vence_lote DATE");
    await paso("kardex (costo)", "ALTER TABLE movimientos ADD COLUMN IF NOT EXISTS costo_unitario NUMERIC");
    await paso("kardex (documento)", "ALTER TABLE movimientos ADD COLUMN IF NOT EXISTS documento VARCHAR(20)");
    await paso("la secuencia de documentos", "CREATE SEQUENCE IF NOT EXISTS documento_seq");

    // Productos que ya existían sin lotes: se les crea un lote inicial con su stock y vencimiento actuales,
    // y un movimiento de "Inventario inicial" para que el kardex cuadre con el stock real.
    await paso("la migración a lotes", `
        WITH nuevos AS (
            INSERT INTO lotes (producto_id, codigo, cantidad, costo_unitario, fecha_vencimiento)
            SELECT p.id, 'L-INICIAL', p.cantidad, p.precio_unitario, p.fecha_vencimiento
            FROM productos p
            WHERE p.cantidad > 0 AND NOT EXISTS (SELECT 1 FROM lotes l WHERE l.producto_id = p.id)
            RETURNING id, producto_id, cantidad, costo_unitario, fecha_vencimiento
        )
        INSERT INTO movimientos (producto_id, producto_nombre, tipo, cantidad, stock_anterior, stock_nuevo, motivo,
                                 usuario_id, creado_en, lote_id, lote_codigo, vence_lote, costo_unitario, documento)
        SELECT n.producto_id, p.nombre, 'entrada', n.cantidad - COALESCE(d.delta, 0), 0, n.cantidad - COALESCE(d.delta, 0),
               'Inventario inicial', NULL, COALESCE(d.primero, now()) - interval '1 second',
               n.id, 'L-INICIAL', n.fecha_vencimiento, n.costo_unitario, 'INI-' || lpad(nextval('documento_seq')::text, 6, '0')
        FROM nuevos n
        JOIN productos p ON p.id = n.producto_id
        LEFT JOIN (SELECT producto_id, min(creado_en) AS primero,
                          sum(CASE tipo WHEN 'entrada' THEN cantidad WHEN 'salida' THEN -cantidad ELSE stock_nuevo - stock_anterior END) AS delta
                   FROM movimientos GROUP BY producto_id) d ON d.producto_id = n.producto_id
        WHERE n.cantidad - COALESCE(d.delta, 0) > 0`);

    // Productos repetidos (mismo nombre y unidad) → un solo producto con varios lotes
    await unificarDuplicados();
}

// Mismo nombre + misma unidad = mismo producto. Cada compra con otro costo o vencimiento es un LOTE del mismo producto.
const norm = t => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/\s+/g, " ");

// Une los productos que quedaron repetidos (por ejemplo, dos veces "Aceite vegetal 5 L"): conserva el más antiguo,
// le pasa los lotes y el historial del kardex del repetido, y borra el repetido. Así FEFO ve todos los lotes juntos.
async function unificarDuplicados() {
    const cn = await pool.connect();
    try {
        const P = (await cn.query("SELECT id, nombre, unidad, stock_minimo FROM productos ORDER BY id")).rows, grupos = new Map();
        P.forEach(p => { const k = norm(p.nombre) + "|" + norm(p.unidad); grupos.set(k, [...(grupos.get(k) || []), p]); });
        for (const g of grupos.values()) {
            if (g.length < 2) continue;
            const [keep, ...otros] = g;
            await cn.query("BEGIN");
            for (const o of otros) {
                await cn.query(
                    `UPDATE lotes l SET producto_id = $1,
                        codigo = CASE WHEN EXISTS (SELECT 1 FROM lotes x WHERE x.producto_id = $1 AND lower(x.codigo) = lower(l.codigo)) THEN l.codigo || '-' || ($2::int)::text ELSE l.codigo END
                     WHERE l.producto_id = $2::int`, [keep.id, o.id]);
                await cn.query("UPDATE movimientos SET producto_id = $1, producto_nombre = $3 WHERE producto_id = $2", [keep.id, o.id, keep.nombre]);
                await cn.query("UPDATE productos SET stock_minimo = GREATEST(stock_minimo, $2) WHERE id = $1", [keep.id, Number(o.stock_minimo) || 0]);
                await cn.query("DELETE FROM productos WHERE id = $1", [o.id]);
            }
            await sincronizar(cn, keep.id);
            await cn.query("COMMIT");
            console.log(`Productos repetidos unificados: "${keep.nombre}" (${g.length} → 1, ahora con todos sus lotes juntos)`);
        }
    } catch (e) { await cn.query("ROLLBACK").catch(() => {}); console.error("No se pudieron unificar los productos repetidos:", e.message); }
    finally { cn.release(); }
}

const SELECT_PRODUCTOS = `
    SELECT p.id, p.nombre, c.nombre AS categoria,
           p.proveedor_id AS "proveedorId", pr.nombre AS proveedor,
           p.cantidad, p.unidad, p.precio_unitario AS precio, p.stock_minimo AS "stockMinimo",
           to_char(p.fecha_vencimiento, 'YYYY-MM-DD') AS vence,
           (SELECT count(*) FROM lotes l WHERE l.producto_id = p.id AND l.cantidad > 0)::int AS lotes
    FROM productos p
    INNER JOIN categorias c ON c.id = p.categoria_id
    LEFT JOIN proveedores pr ON pr.id = p.proveedor_id`;

const ok = (res, fn) => fn().catch(e => {
    console.error(e);
    if (e.code === "23505") return res.status(400).json({ error: "Ya existe un registro con ese valor" });
    if (e.code === "23503") return res.status(400).json({ error: "No se puede eliminar: está en uso" });
    if (e.code === "22007" || e.code === "22008") return res.status(400).json({ error: "La fecha no es válida" });
    if (e.code === "22P02") return res.status(400).json({ error: "Hay un dato con formato no válido" });
    res.status(500).json({ error: e.message });
});

// Control de acceso por cargo: administrador / jefe de almacén / operario
const tipo = c => /admin/i.test(c) ? "admin" : /jefe/i.test(c) ? "jefe" : "operario";
const solo = (...roles) => async (req, res, next) => {
    try {
        const id = Number(req.headers["x-usuario-id"]);
        const q = id ? await pool.query("SELECT cargo FROM usuarios WHERE id = $1", [id]) : { rows: [] };
        if (!q.rows.length) return res.status(401).json({ error: "Sesión no válida" });
        req.rol = tipo(q.rows[0].cargo); req.uid = id;
        if (roles.length && !roles.includes(req.rol)) return res.status(403).json({ error: "No tienes permiso para esta acción" });
        next();
    } catch (e) { res.status(500).json({ error: e.message }); }
};

// ---------------------------------------------------------------------------
// Utilidades de inventario por lotes
// ---------------------------------------------------------------------------
// El stock total y la fecha de vencimiento del producto se recalculan a partir de sus lotes:
//   cantidad = suma de los lotes · vencimiento = el del lote más próximo a vencer que aún tiene stock.
const sincronizar = (cn, productoId) => cn.query(
    `UPDATE productos p SET
        cantidad = COALESCE((SELECT SUM(cantidad) FROM lotes WHERE producto_id = p.id), 0),
        fecha_vencimiento = COALESCE((SELECT MIN(fecha_vencimiento) FROM lotes WHERE producto_id = p.id AND cantidad > 0), p.fecha_vencimiento)
     WHERE p.id = $1`, [productoId]);

const PREFIJO_DOC = { entrada: "ENT", salida: "SAL", ajuste: "AJU", baja: "BAJ" };
async function nuevoDocumento(cn, clave) {
    const r = await cn.query("SELECT nextval('documento_seq') AS n");
    return PREFIJO_DOC[clave] + "-" + String(r.rows[0].n).padStart(6, "0");
}

// Código automático de lote: L20261203-01, L20261203-02...
async function codigoLoteAuto(cn, productoId) {
    const r = await cn.query(
        `SELECT to_char(CURRENT_DATE, 'YYYYMMDD') AS f,
                (SELECT count(*) FROM lotes WHERE producto_id = $1 AND codigo LIKE 'L' || to_char(CURRENT_DATE, 'YYYYMMDD') || '-%')::int AS n`, [productoId]);
    return `L${r.rows[0].f}-${String(r.rows[0].n + 1).padStart(2, "0")}`;
}

// Un renglón del kardex (movimiento) con su lote, costo y documento
const registrar = (cn, m) => cn.query(
    `INSERT INTO movimientos (producto_id, producto_nombre, tipo, cantidad, stock_anterior, stock_nuevo, motivo,
                              usuario_id, lote_id, lote_codigo, vence_lote, costo_unitario, documento)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [m.productoId, m.nombre, m.tipo, m.cantidad, m.anterior, m.nuevo, m.motivo || null, m.uid || null,
     m.lote?.id ?? null, m.lote?.codigo ?? null, m.lote?.vence ?? null, m.costo ?? null, m.documento]);

// Ingresa un lote nuevo a un producto que ya existe (mismo nombre y unidad): queda en el kardex con su costo y vencimiento
async function agregarLote(cn, { pid, nombre, cant, vence, costo, codigo, uid, motivo }) {
    const stock0 = Number((await cn.query("SELECT COALESCE(sum(cantidad),0) AS s FROM lotes WHERE producto_id = $1", [pid])).rows[0].s);
    codigo = codigo || await codigoLoteAuto(cn, pid);
    const ex = await cn.query("SELECT id, cantidad, costo_unitario, to_char(fecha_vencimiento,'YYYY-MM-DD') AS vence FROM lotes WHERE producto_id = $1 AND lower(codigo) = lower($2) FOR UPDATE", [pid, codigo]);
    let loteId;
    if (ex.rows.length) {
        const l = ex.rows[0];
        if (l.vence !== vence) throw Object.assign(new Error(`El lote ${codigo} ya existe con otra fecha de vencimiento (${l.vence})`), { status: 400 });
        const q0 = Number(l.cantidad), prom = (q0 * Number(l.costo_unitario) + cant * costo) / (q0 + cant);
        await cn.query("UPDATE lotes SET cantidad = cantidad + $1, costo_unitario = $2 WHERE id = $3", [cant, prom, l.id]);
        loteId = l.id;
    } else {
        loteId = (await cn.query("INSERT INTO lotes (producto_id, codigo, cantidad, costo_unitario, fecha_vencimiento) VALUES ($1,$2,$3,$4,$5) RETURNING id", [pid, codigo, cant, costo, vence])).rows[0].id;
    }
    const documento = await nuevoDocumento(cn, "entrada");
    await registrar(cn, { productoId: pid, nombre, tipo: "entrada", cantidad: cant, anterior: stock0, nuevo: stock0 + cant, motivo, uid, lote: { id: loteId, codigo, vence }, costo, documento });
    await sincronizar(cn, pid);
    return { codigo, documento, stock: stock0 + cant };
}

// Probar conexión con la BD
app.get("/api/prueba", (req, res) => ok(res, async () => {
    const r = await pool.query("SELECT current_database() AS base_datos, current_user AS usuario, inet_server_port() AS puerto");
    res.json({ mensaje: "Conexión correcta con PostgreSQL", datos: r.rows[0] });
}));

// Login (usa pgcrypto: crypt)
app.post("/api/login", (req, res) => ok(res, async () => {
    const { correo, clave } = req.body;
    const r = await pool.query(
        `SELECT id, nombre, correo, cargo, (clave_hash = crypt($2, clave_hash)) AS correcta
         FROM usuarios WHERE correo = $1`, [correo, clave]);
    if (!r.rows.length || !r.rows[0].correcta)
        return res.status(401).json({ error: "Correo o contraseña incorrectos" });
    const u = r.rows[0];
    res.json({ usuario: { id: u.id, nombre: u.nombre, correo: u.correo, cargo: u.cargo } });
}));

app.use("/api", solo());   // todo lo de abajo exige sesión

app.get("/api/categorias", (req, res) => ok(res, async () => {
    res.json((await pool.query("SELECT c.id, c.nombre, count(p.id)::int AS productos FROM categorias c LEFT JOIN productos p ON p.categoria_id = c.id GROUP BY c.id ORDER BY c.nombre")).rows);
}));

app.get("/api/proveedores", (req, res) => ok(res, async () => {
    res.json((await pool.query("SELECT pr.id, pr.nombre, pr.ruc, pr.telefono, pr.correo, count(p.id)::int AS productos FROM proveedores pr LEFT JOIN productos p ON p.proveedor_id = pr.id GROUP BY pr.id ORDER BY pr.nombre")).rows);
}));

app.get("/api/productos", (req, res) => ok(res, async () => {
    res.json((await pool.query(SELECT_PRODUCTOS + " ORDER BY p.fecha_vencimiento, p.id")).rows);
}));

// Validar y convertir los datos del formulario (al editar no se tocan stock ni vencimiento: eso se maneja por lotes)
async function datosProducto(b, nuevo) {
    if (!b.nombre || !b.categoria || !b.unidad || b.precio === "" || b.precio == null)
        return { error: "Faltan datos del producto" };
    if (nuevo && (!(Number(b.cantidad) > 0) || !b.vence)) return { error: "Faltan datos del producto" };
    if (!(Number(b.precio) >= 0)) return { error: "El precio no es válido" };
    const c = await pool.query("SELECT id FROM categorias WHERE nombre = $1", [b.categoria]);
    if (!c.rows.length) return { error: "La categoría no existe en la base de datos" };
    let prov = null;
    if (b.proveedorId && Number(b.proveedorId) > 0) {
        const p = await pool.query("SELECT id FROM proveedores WHERE id = $1", [Number(b.proveedorId)]);
        if (!p.rows.length) return { error: "El proveedor no existe en la base de datos" };
        prov = Number(b.proveedorId);
    }
    const minimo = b.stockMinimo === "" || b.stockMinimo == null ? 0 : Number(b.stockMinimo);
    if (!(minimo >= 0)) return { error: "El stock mínimo no es válido" };
    return { cat: c.rows[0].id, prov, minimo };
}

app.post("/api/productos", (req, res) => ok(res, async () => {
    const b = req.body, d = await datosProducto(b, true);
    if (d.error) return res.status(400).json({ error: d.error });
    const cn = await pool.connect();
    try {
        await cn.query("BEGIN");
        const todos = (await cn.query("SELECT id, nombre, unidad, stock_minimo FROM productos ORDER BY id")).rows;
        const ya = todos.find(p => norm(p.nombre) === norm(b.nombre) && norm(p.unidad) === norm(b.unidad));
        // ---- el producto ya existe: lo que se agrega es un LOTE nuevo (con su costo y vencimiento), no un producto repetido ----
        if (ya) {
            if (!(await cn.query("SELECT $1::date >= CURRENT_DATE AS ok", [b.vence])).rows[0].ok) { await cn.query("ROLLBACK"); return res.status(400).json({ error: "No se puede ingresar un lote ya vencido" }); }
            await cn.query("SELECT 1 FROM productos WHERE id = $1 FOR UPDATE", [ya.id]);
            const r = await agregarLote(cn, { pid: ya.id, nombre: ya.nombre, cant: Number(b.cantidad), vence: b.vence, costo: Number(b.precio),
                codigo: (b.lote || "").trim().slice(0, 40), uid: req.uid, motivo: "Nuevo lote (compra)" });
            await cn.query("UPDATE productos SET precio_unitario = $1, stock_minimo = GREATEST(stock_minimo, $2) WHERE id = $3", [Number(b.precio), d.minimo, ya.id]);
            await cn.query("COMMIT");
            const p = await pool.query(SELECT_PRODUCTOS + " WHERE p.id = $1", [ya.id]);
            return res.status(201).json({ mensaje: `"${ya.nombre}" ya existía: se agregó como lote nuevo ${r.codigo} (stock ahora ${r.stock} ${ya.unidad})`, nuevoLote: true, lote: r.codigo, documento: r.documento, producto: p.rows[0] });
        }
        const r = await cn.query(
            `INSERT INTO productos (nombre, categoria_id, proveedor_id, cantidad, unidad, precio_unitario, fecha_vencimiento, stock_minimo)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
            [b.nombre.trim(), d.cat, d.prov, Number(b.cantidad), b.unidad.trim(), Number(b.precio), b.vence, d.minimo]);
        const id = r.rows[0].id, codigo = (b.lote || "").trim().slice(0, 40) || await codigoLoteAuto(cn, id);
        // El stock inicial entra como el primer lote y queda registrado en el kardex
        const l = await cn.query(
            `INSERT INTO lotes (producto_id, codigo, cantidad, costo_unitario, fecha_vencimiento) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
            [id, codigo, Number(b.cantidad), Number(b.precio), b.vence]);
        await registrar(cn, { productoId: id, nombre: b.nombre.trim(), tipo: "entrada", cantidad: Number(b.cantidad), anterior: 0, nuevo: Number(b.cantidad),
            motivo: "Alta del producto", uid: req.uid, lote: { id: l.rows[0].id, codigo, vence: b.vence }, costo: Number(b.precio), documento: await nuevoDocumento(cn, "entrada") });
        await cn.query("COMMIT");
        const p = await pool.query(SELECT_PRODUCTOS + " WHERE p.id = $1", [id]);
        res.status(201).json({ mensaje: "Producto guardado", producto: p.rows[0] });
    } catch (e) {
        await cn.query("ROLLBACK").catch(() => {});
        if (e.status) return res.status(e.status).json({ error: e.message });
        throw e;
    } finally { cn.release(); }
}));

app.put("/api/productos/:id", (req, res) => ok(res, async () => {
    const b = req.body, d = await datosProducto(b, false);
    if (d.error) return res.status(400).json({ error: d.error });
    const otros = (await pool.query("SELECT nombre, unidad FROM productos WHERE id <> $1", [req.params.id])).rows;
    if (otros.some(p => norm(p.nombre) === norm(b.nombre) && norm(p.unidad) === norm(b.unidad)))
        return res.status(400).json({ error: "Ya existe otro producto con ese nombre y unidad. Para sumar stock, usa Movimientos → Entrada." });
    await pool.query(
        `UPDATE productos SET nombre=$1, categoria_id=$2, proveedor_id=$3, unidad=$4, precio_unitario=$5, stock_minimo=$6 WHERE id=$7`,
        [b.nombre.trim(), d.cat, d.prov, b.unidad.trim(), Number(b.precio), d.minimo, req.params.id]);
    res.json({ mensaje: "Producto actualizado" });
}));

// Eliminar: los lotes vencidos que tenían stock se registran como pérdida
app.delete("/api/productos/:id", solo("admin", "jefe"), (req, res) => ok(res, async () => {
    const usuarioId = Number(req.headers["x-usuario-id"]) || null;
    await pool.query(
        `INSERT INTO perdidas (producto_nombre, cantidad, unidad, monto_perdido, fecha_vencimiento, eliminado_por)
         SELECT p.nombre, l.cantidad, p.unidad, l.cantidad * l.costo_unitario, l.fecha_vencimiento, $2
         FROM lotes l JOIN productos p ON p.id = l.producto_id
         WHERE l.producto_id = $1 AND l.cantidad > 0 AND l.fecha_vencimiento < CURRENT_DATE`, [req.params.id, usuarioId]);
    await pool.query("DELETE FROM productos WHERE id = $1", [req.params.id]);
    res.json({ mensaje: "Producto eliminado" });
}));

app.get("/api/perdidas", solo("admin", "jefe"), (req, res) => ok(res, async () => {
    const r = await pool.query(
        `SELECT l.id, l.producto_nombre AS nombre, l.cantidad, l.unidad, l.monto_perdido AS monto,
                to_char(l.fecha_vencimiento,'YYYY-MM-DD') AS vence,
                to_char(l.eliminado_en,'YYYY-MM-DD') AS eliminado, u.nombre AS usuario
         FROM perdidas l LEFT JOIN usuarios u ON u.id = l.eliminado_por
         ORDER BY l.eliminado_en DESC`);
    res.json(r.rows);
}));

// ---- Lotes (FEFO) ----
// Lotes con stock, en orden FEFO: el que vence primero va primero
const SELECT_LOTES = `
    SELECT l.id, l.producto_id AS "productoId", p.nombre AS producto, c.nombre AS categoria, p.unidad, l.codigo,
           l.cantidad, l.costo_unitario AS costo, to_char(l.fecha_vencimiento, 'YYYY-MM-DD') AS vence,
           to_char(l.creado_en, 'YYYY-MM-DD') AS ingreso
    FROM lotes l
    JOIN productos p ON p.id = l.producto_id
    JOIN categorias c ON c.id = p.categoria_id
    WHERE l.cantidad > 0`;

app.get("/api/lotes", (req, res) => ok(res, async () => {
    const id = Number(req.query.productoId);
    const r = id ? await pool.query(SELECT_LOTES + " AND l.producto_id = $1 ORDER BY l.fecha_vencimiento, l.id", [id])
                 : await pool.query(SELECT_LOTES + " ORDER BY l.fecha_vencimiento, l.id");
    res.json(r.rows);
}));

// Dar de baja un lote vencido: sale del stock, queda en el kardex y se registra como pérdida
app.post("/api/lotes/:id/baja", solo("admin", "jefe"), (req, res) => ok(res, async () => {
    const cn = await pool.connect();
    try {
        await cn.query("BEGIN");
        const l = await cn.query(
            `SELECT l.id, l.producto_id, l.codigo, l.cantidad, l.costo_unitario, to_char(l.fecha_vencimiento,'YYYY-MM-DD') AS vence,
                    (l.fecha_vencimiento < CURRENT_DATE) AS vencido, p.nombre, p.unidad
             FROM lotes l JOIN productos p ON p.id = l.producto_id WHERE l.id = $1 FOR UPDATE OF l`, [Number(req.params.id)]);
        if (!l.rows.length) { await cn.query("ROLLBACK"); return res.status(404).json({ error: "El lote no existe" }); }
        const x = l.rows[0], cant = Number(x.cantidad);
        if (!x.vencido) { await cn.query("ROLLBACK"); return res.status(400).json({ error: "Solo se pueden dar de baja lotes vencidos" }); }
        if (!(cant > 0)) { await cn.query("ROLLBACK"); return res.status(400).json({ error: "El lote ya no tiene stock" }); }
        const total = Number((await cn.query("SELECT COALESCE(sum(cantidad),0) AS s FROM lotes WHERE producto_id = $1", [x.producto_id])).rows[0].s);
        await cn.query("UPDATE lotes SET cantidad = 0 WHERE id = $1", [x.id]);
        await registrar(cn, { productoId: x.producto_id, nombre: x.nombre, tipo: "salida", cantidad: cant, anterior: total, nuevo: total - cant,
            motivo: "Baja por vencimiento", uid: req.uid, lote: { id: x.id, codigo: x.codigo, vence: x.vence }, costo: Number(x.costo_unitario), documento: await nuevoDocumento(cn, "baja") });
        await cn.query(
            `INSERT INTO perdidas (producto_nombre, cantidad, unidad, monto_perdido, fecha_vencimiento, eliminado_por) VALUES ($1,$2,$3,$4,$5,$6)`,
            [x.nombre, cant, x.unidad, cant * Number(x.costo_unitario), x.vence, req.uid]);
        await sincronizar(cn, x.producto_id);
        await cn.query("COMMIT");
        res.json({ mensaje: `Lote ${x.codigo} dado de baja (${cant} ${x.unidad})` });
    } catch (e) { await cn.query("ROLLBACK").catch(() => {}); throw e; }
    finally { cn.release(); }
}));

// ---- Movimientos de stock (entradas, salidas FEFO y ajustes) ----
app.get("/api/movimientos", (req, res) => ok(res, async () => {
    const r = await pool.query(
        `SELECT m.id, m.producto_id AS "productoId", m.producto_nombre AS producto, m.tipo, m.cantidad,
                m.stock_anterior AS anterior, m.stock_nuevo AS nuevo, m.motivo,
                to_char(m.creado_en, 'YYYY-MM-DD HH24:MI') AS fecha, COALESCE(u.nombre, 'Sistema') AS usuario,
                pr.unidad, m.lote_codigo AS lote, to_char(m.vence_lote, 'YYYY-MM-DD') AS vence, m.documento
         FROM movimientos m
         LEFT JOIN usuarios u ON u.id = m.usuario_id
         LEFT JOIN productos pr ON pr.id = m.producto_id
         ORDER BY m.creado_en DESC, m.id DESC LIMIT 300`);
    res.json(r.rows);
}));

app.post("/api/movimientos", (req, res) => ok(res, async () => {
    const { productoId, tipo, motivo } = req.body;
    const cant = Number(req.body.cantidad), nota = (motivo || "").trim().slice(0, 200);
    if (!["entrada", "salida", "ajuste"].includes(tipo)) return res.status(400).json({ error: "Tipo de movimiento no válido" });
    if (tipo === "ajuste" && req.rol === "operario") return res.status(403).json({ error: "Solo administrador o jefe de almacén pueden hacer ajustes" });
    if (!Number(productoId)) return res.status(400).json({ error: "Elige un producto" });
    if (!(cant >= 0) || (tipo !== "ajuste" && !(cant > 0))) return res.status(400).json({ error: "La cantidad debe ser mayor que 0" });
    const pid = Number(productoId), cn = await pool.connect();
    const falla = async (codigo, error) => { await cn.query("ROLLBACK"); return res.status(codigo).json({ error }); };
    try {
        await cn.query("BEGIN");
        const p = await cn.query("SELECT nombre, unidad, precio_unitario FROM productos WHERE id = $1 FOR UPDATE", [pid]);
        if (!p.rows.length) return await falla(404, "El producto no existe");
        const prod = p.rows[0];
        let stock = Number((await cn.query("SELECT COALESCE(sum(cantidad),0) AS s FROM lotes WHERE producto_id = $1", [pid])).rows[0].s);
        const base = { productoId: pid, nombre: prod.nombre, motivo: nota, uid: req.uid };
        let documento, detalle = [];

        if (tipo === "entrada") {
            // Cada entrada va a un lote con su propio vencimiento
            const vence = String(req.body.vence || "").slice(0, 10);
            if (!/^\d{4}-\d{2}-\d{2}$/.test(vence)) return await falla(400, "Indica la fecha de vencimiento del lote");
            if (!(await cn.query("SELECT $1::date >= CURRENT_DATE AS ok", [vence])).rows[0].ok) return await falla(400, "No se puede ingresar un lote ya vencido");
            const costo = req.body.costo === "" || req.body.costo == null ? Number(prod.precio_unitario) : Number(req.body.costo);
            if (!(costo >= 0)) return await falla(400, "El costo unitario no es válido");
            const codigo = (req.body.lote || "").trim().slice(0, 40) || await codigoLoteAuto(cn, pid);
            const ex = await cn.query("SELECT id, cantidad, costo_unitario, to_char(fecha_vencimiento,'YYYY-MM-DD') AS vence FROM lotes WHERE producto_id = $1 AND lower(codigo) = lower($2) FOR UPDATE", [pid, codigo]);
            let loteId;
            if (ex.rows.length) {
                const l = ex.rows[0];
                if (l.vence !== vence) return await falla(400, `El lote ${codigo} ya existe con otra fecha de vencimiento (${l.vence})`);
                const q0 = Number(l.cantidad), nuevoCosto = (q0 * Number(l.costo_unitario) + cant * costo) / (q0 + cant);   // costo promedio del lote
                await cn.query("UPDATE lotes SET cantidad = cantidad + $1, costo_unitario = $2 WHERE id = $3", [cant, nuevoCosto, l.id]);
                loteId = l.id;
            } else {
                loteId = (await cn.query("INSERT INTO lotes (producto_id, codigo, cantidad, costo_unitario, fecha_vencimiento) VALUES ($1,$2,$3,$4,$5) RETURNING id", [pid, codigo, cant, costo, vence])).rows[0].id;
            }
            documento = await nuevoDocumento(cn, "entrada");
            await registrar(cn, { ...base, tipo, cantidad: cant, anterior: stock, nuevo: stock + cant, lote: { id: loteId, codigo, vence }, costo, documento });
            detalle.push({ lote: codigo, vence, cantidad: cant });
            stock += cant;

        } else if (tipo === "salida") {
            // FEFO: se descuenta del lote que vence primero. Los lotes vencidos no se venden: se dan de baja.
            const lotes = await cn.query(
                `SELECT id, codigo, cantidad, costo_unitario, to_char(fecha_vencimiento,'YYYY-MM-DD') AS vence
                 FROM lotes WHERE producto_id = $1 AND cantidad > 0 AND fecha_vencimiento >= CURRENT_DATE
                 ORDER BY fecha_vencimiento, id FOR UPDATE`, [pid]);
            const disponible = lotes.rows.reduce((a, l) => a + Number(l.cantidad), 0);
            if (cant > disponible + 1e-9) {
                const vencido = stock - disponible;
                return await falla(400, `Stock disponible insuficiente: hay ${disponible} ${prod.unidad} sin vencer` + (vencido > 0 ? ` y ${vencido} ${prod.unidad} vencido(s) que deben darse de baja` : ""));
            }
            documento = await nuevoDocumento(cn, "salida");
            let falta = cant;
            for (const l of lotes.rows) {
                if (falta <= 1e-9) break;
                const toma = Math.min(falta, Number(l.cantidad));
                await cn.query("UPDATE lotes SET cantidad = cantidad - $1 WHERE id = $2", [toma, l.id]);
                await registrar(cn, { ...base, tipo, cantidad: toma, anterior: stock, nuevo: stock - toma, lote: { id: l.id, codigo: l.codigo, vence: l.vence }, costo: Number(l.costo_unitario), documento });
                detalle.push({ lote: l.codigo, vence: l.vence, cantidad: toma });
                stock -= toma; falta -= toma;
            }

        } else {   // ajuste: conteo real de un lote
            let lid = Number(req.body.loteId);
            if (!lid) {
                const unico = await cn.query("SELECT id FROM lotes WHERE producto_id = $1 AND cantidad > 0", [pid]);
                if (unico.rows.length !== 1) return await falla(400, "Elige el lote que vas a ajustar");
                lid = unico.rows[0].id;
            }
            const l = await cn.query("SELECT id, codigo, cantidad, costo_unitario, to_char(fecha_vencimiento,'YYYY-MM-DD') AS vence FROM lotes WHERE id = $1 AND producto_id = $2 FOR UPDATE", [lid, pid]);
            if (!l.rows.length) return await falla(400, "El lote no pertenece a ese producto");
            const antes = Number(l.rows[0].cantidad), delta = cant - antes;
            if (delta === 0) return await falla(400, `El lote ${l.rows[0].codigo} ya tiene ${antes} ${prod.unidad}`);
            await cn.query("UPDATE lotes SET cantidad = $1 WHERE id = $2", [cant, lid]);
            documento = await nuevoDocumento(cn, "ajuste");
            await registrar(cn, { ...base, tipo, cantidad: Math.abs(delta), anterior: stock, nuevo: stock + delta,
                lote: { id: lid, codigo: l.rows[0].codigo, vence: l.rows[0].vence }, costo: Number(l.rows[0].costo_unitario), documento });
            detalle.push({ lote: l.rows[0].codigo, vence: l.rows[0].vence, cantidad: cant });
            stock += delta;
        }

        await sincronizar(cn, pid);
        await cn.query("COMMIT");
        res.status(201).json({ mensaje: "Movimiento registrado", stock, documento, detalle });
    } catch (e) {
        await cn.query("ROLLBACK").catch(() => {});
        throw e;
    } finally { cn.release(); }
}));

// ---------------------------------------------------------------------------
// KARDEX valorizado (entradas, salidas y saldo con cantidad, costo unitario y total)
// ---------------------------------------------------------------------------
const FECHA_OK = f => typeof f === "string" && /^\d{4}-\d{2}-\d{2}$/.test(f);
const ETIQUETA_TIPO = { entrada: "Entrada", salida: "Salida", ajuste: "Ajuste" };

async function datosKardex(q) {
    const pid = Number(q.productoId) || null;
    const desde = FECHA_OK(q.desde) ? q.desde : null, hasta = FECHA_OK(q.hasta) ? q.hasta : null;
    const r = await pool.query(
        `SELECT m.id, m.producto_id, m.producto_nombre, m.tipo, m.cantidad, m.stock_anterior, m.stock_nuevo, m.motivo,
                m.lote_codigo, to_char(m.vence_lote,'YYYY-MM-DD') AS vence, m.costo_unitario, m.documento,
                to_char(m.creado_en,'YYYY-MM-DD') AS dia, to_char(m.creado_en,'HH24:MI') AS hora,
                COALESCE(u.nombre,'Sistema') AS usuario, pr.unidad, pr.precio_unitario AS precio
         FROM movimientos m
         LEFT JOIN usuarios u ON u.id = m.usuario_id
         LEFT JOIN productos pr ON pr.id = m.producto_id
         ${pid ? "WHERE m.producto_id = $1" : ""}
         ORDER BY m.creado_en, m.id`, pid ? [pid] : []);

    // Se recorre TODO el historial para arrastrar el saldo; después se recorta por fechas.
    const saldos = new Map();   // por producto: { q: cantidad, v: valor }
    const todas = [];
    for (const m of r.rows) {
        const clave = m.producto_id ?? "n:" + m.producto_nombre;
        const s = saldos.get(clave) || { q: 0, v: 0, ultimo: null };
        const cant = Number(m.cantidad);
        const delta = m.tipo === "entrada" ? cant : m.tipo === "salida" ? -cant : Number(m.stock_nuevo) - Number(m.stock_anterior);
        // Costo: el del lote; en registros antiguos sin costo se usa el precio (entradas) o el promedio vigente (salidas)
        const costo = m.costo_unitario != null ? Number(m.costo_unitario)
            : delta > 0 ? Number(m.precio || 0) : s.q > 0 ? s.v / s.q : Number(m.precio || 0);
        s.q += delta; s.v += delta * costo;
        if (s.q <= 1e-9) { s.q = Math.max(0, s.q); s.v = 0; }
        s.ultimo = { cant: s.q, total: s.v };
        saldos.set(clave, s);
        const abs = Math.abs(delta);
        todas.push({
            id: m.id, clave, dia: m.dia, hora: m.hora, documento: m.documento || "—", productoId: m.producto_id, producto: m.producto_nombre,
            unidad: m.unidad || "", lote: m.lote_codigo || "—", vence: m.vence || null, tipo: m.tipo,
            detalle: m.motivo || ETIQUETA_TIPO[m.tipo], usuario: m.usuario,
            entrada: delta > 0 ? { cant: abs, cu: costo, total: abs * costo } : null,
            salida: delta < 0 ? { cant: abs, cu: costo, total: abs * costo } : null,
            saldo: { cant: s.q, cu: s.q > 0 ? s.v / s.q : 0, total: s.v },
        });
    }
    // Saldo inicial del periodo = último saldo de cada producto antes de "desde"
    const previo = new Map();
    for (const f of todas) if (desde && f.dia < desde) previo.set(f.clave, f.saldo);
    const inicial = { cant: 0, total: 0 };
    previo.forEach(s => { inicial.cant += s.cant; inicial.total += s.total; });
    const filas = todas.filter(f => (!desde || f.dia >= desde) && (!hasta || f.dia <= hasta));
    const tot = { entradas: { cant: 0, total: 0 }, salidas: { cant: 0, total: 0 } };
    filas.forEach(f => {
        if (f.entrada) { tot.entradas.cant += f.entrada.cant; tot.entradas.total += f.entrada.total; }
        if (f.salida) { tot.salidas.cant += f.salida.cant; tot.salidas.total += f.salida.total; }
    });
    // Saldo final = último saldo de cada producto dentro del periodo (o el inicial si no hubo movimientos)
    const ultimos = new Map(previo);
    filas.forEach(f => ultimos.set(f.clave, f.saldo));
    const final = { cant: 0, total: 0 };
    ultimos.forEach(s => { final.cant += s.cant; final.total += s.total; });

    let producto = null;
    if (pid) {
        const p = await pool.query("SELECT id, nombre, unidad FROM productos WHERE id = $1", [pid]);
        producto = p.rows[0] || { id: pid, nombre: todas[0]?.producto || "Producto eliminado", unidad: "" };
    }
    return { modo: pid ? "producto" : "todos", producto, desde, hasta, inicial, filas, totales: tot, final };
}

app.get("/api/kardex", (req, res) => ok(res, async () => { res.json(await datosKardex(req.query)); }));

// Descargar el kardex en Excel (hoja "Kardex" + hoja "Lotes FEFO")
app.get("/api/kardex/excel", (req, res) => ok(res, async () => {
    const k = await datosKardex(req.query), uno = k.modo === "producto";
    const quien = (await pool.query("SELECT nombre FROM usuarios WHERE id = $1", [req.uid])).rows[0]?.nombre || "";
    const lotes = await pool.query(SELECT_LOTES + (uno ? " AND l.producto_id = $1" : "") + " ORDER BY l.fecha_vencimiento, l.id", uno ? [k.producto.id] : []);
    const fecha = s => s ? new Date(s + "T00:00:00") : "";
    const ahora = new Date();

    // ----- estilos -----
    const VERDE = "3730A3", GRIS = "64748B";
    const cab = { b: true, color: "FFFFFF", bg: VERDE, borde: true, h: "center", wrap: true };
    const grupo = bg => ({ b: true, color: "FFFFFF", bg, borde: true, h: "center" });
    const MONEDA = '"S/ "#,##0.00';
    const fondoE = "F0FDFA", fondoS = "FFF1F2", fondoSaldo = "EEF2FF";
    const celda = (v, extra = {}) => ({ v, s: { borde: true, ...extra } });

    // ----- hoja 1: Kardex -----
    const nCol = uno ? 14 : 15, off = uno ? 0 : 1;   // en el kardex general se agrega la columna Producto
    const titulos = ["Fecha", "Documento", ...(uno ? [] : ["Producto"]), "Lote", "Vence", "Detalle"];
    const cE = titulos.length;   // primera columna de ENTRADAS
    const fila = n => Array(n).fill("");
    const f1 = fila(nCol), f2 = fila(nCol), f3 = fila(nCol), f5 = fila(nCol), f6 = fila(nCol);
    f1[0] = { v: uno ? "KARDEX VALORIZADO DE INVENTARIO" : "KARDEX GENERAL DE INVENTARIO", s: { b: true, tam: 16, color: VERDE } };
    f2[0] = { v: "Bodega Susanita · Método FEFO (primero en vencer, primero en salir) · Valorizado en soles (S/)", s: { i: true, color: GRIS } };
    f3[0] = { v: uno ? `Producto: ${k.producto.nombre}   ·   Unidad: ${k.producto.unidad || "—"}` : "Todos los productos", s: { b: true } };
    f3[cE + 3] = { v: `Periodo: ${k.desde || "inicio"} al ${k.hasta || "hoy"}   ·   Emitido por ${quien} el ${ahora.toLocaleDateString("es-PE")} ${ahora.toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" })}`, s: { color: GRIS } };
    titulos.forEach((t, i) => { f5[i] = { v: t, s: cab }; f6[i] = { v: "", s: cab }; });
    [["ENTRADAS", "0F766E", cE], ["SALIDAS", "BE123C", cE + 3], ["SALDO", "3730A3", cE + 6]].forEach(([t, bg, c]) => {
        f5[c] = { v: t, s: grupo(bg) }; f5[c + 1] = { v: "", s: grupo(bg) }; f5[c + 2] = { v: "", s: grupo(bg) };
        ["Cantidad", "C. unitario", "Total"].forEach((s, i) => f6[c + i] = { v: s, s: cab });
    });
    const filas = [f1, f2, f3, fila(nCol), f5, f6];
    const primera = filas.length + 1;   // primera fila de datos (1-based)

    const bloque = (b, bg, ultima) => b
        ? [celda(b.cant, { bg, h: "right" }), celda(b.cu, { bg, fmt: MONEDA }), celda(b.total, { bg, fmt: MONEDA })]
        : [celda("", { bg }), celda("", { bg }), celda("", { bg })];
    if (uno) {   // saldo inicial del periodo
        const f = fila(nCol).map(() => celda("", { bg: fondoSaldo }));
        f[cE - 1] = celda("Saldo inicial", { bg: fondoSaldo, b: true });
        f[cE + 6] = celda(k.inicial.cant, { bg: fondoSaldo, b: true, h: "right" });
        f[cE + 7] = celda(k.inicial.cant > 0 ? k.inicial.total / k.inicial.cant : 0, { bg: fondoSaldo, b: true, fmt: MONEDA });
        f[cE + 8] = celda(k.inicial.total, { bg: fondoSaldo, b: true, fmt: MONEDA });
        filas.push(f);
    }
    k.filas.forEach(m => {
        filas.push([
            celda(fecha(m.dia), { h: "center", fmt: "dd/mm/yyyy" }), celda(m.documento, { h: "center" }),
            ...(uno ? [] : [celda(m.producto)]),
            celda(m.lote, { h: "center" }), m.vence ? celda(fecha(m.vence), { h: "center", fmt: "dd/mm/yyyy" }) : celda("—", { h: "center" }),
            celda(m.detalle),
            ...bloque(m.entrada, fondoE), ...bloque(m.salida, fondoS),
            celda(m.saldo.cant, { bg: fondoSaldo, h: "right", b: true }), celda(m.saldo.cu, { bg: fondoSaldo, fmt: MONEDA }), celda(m.saldo.total, { bg: fondoSaldo, fmt: MONEDA, b: true }),
        ]);
    });
    const ultima = filas.length;   // última fila de datos (1-based)
    // fila de totales con fórmulas SUM
    const T = { b: true, borde: "total", bg: "E2E8F0" };
    const tot = fila(nCol).map(() => ({ v: "", s: T }));
    tot[cE - 1] = { v: "TOTALES DEL PERIODO", s: { ...T, h: "right" } };
    const col = n => { let s = ""; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
    const suma = (c, v, fmt) => ({ f: `SUM(${col(c)}${primera}:${col(c)}${ultima})`, v, s: { ...T, h: "right", ...(fmt ? { fmt } : {}) } });
    if (uno) { tot[cE] = suma(cE, k.totales.entradas.cant); tot[cE + 3] = suma(cE + 3, k.totales.salidas.cant); }
    tot[cE + 2] = suma(cE + 2, k.totales.entradas.total, MONEDA);
    tot[cE + 5] = suma(cE + 5, k.totales.salidas.total, MONEDA);
    if (uno) tot[cE + 6] = { v: k.final.cant, s: { ...T, h: "right" } };
    tot[cE + 8] = { v: k.final.total, s: { ...T, fmt: MONEDA } };
    filas.push(tot);

    const hojaKardex = {
        nombre: "Kardex", congelar: 6, filas, altos: { 0: 26, 5: 22 },
        combinar: ["A1:" + col(nCol - 1) + "1", "A2:" + col(nCol - 1) + "2", `${col(cE)}5:${col(cE + 2)}5`, `${col(cE + 3)}5:${col(cE + 5)}5`, `${col(cE + 6)}5:${col(cE + 8)}5`,
            ...Array.from({ length: cE }, (_, i) => `${col(i)}5:${col(i)}6`)],
        anchos: uno ? [12, 13, 13, 12, 34, 10, 12, 13, 10, 12, 13, 10, 12, 13] : [12, 13, 34, 13, 12, 34, 10, 12, 13, 10, 12, 13, 10, 12, 13],
    };
    // el encabezado "Fecha, Documento..." ocupa 2 filas: se combinan y la celda superior lleva el texto

    // ----- hoja 2: Lotes FEFO -----
    const hoy = new Date(new Date().toDateString());
    const dias = s => Math.round((new Date(s + "T00:00:00") - hoy) / 864e5);
    const rango = new Map();   // posición FEFO por producto entre lotes no vencidos
    const L = [
        [{ v: "LOTES CON STOCK · ORDEN FEFO", s: { b: true, tam: 16, color: VERDE } }],
        [{ v: "Prioridad 1 = el lote que debe salir primero. Los lotes vencidos no se venden: se dan de baja.", s: { i: true, color: GRIS } }],
        [],
        ["Prioridad FEFO", "Producto", "Lote", "Ingreso", "Vence", "Días", "Stock", "Unidad", "Costo unit.", "Valor", "Estado"].map(t => ({ v: t, s: cab })),
    ];
    const p0 = L.length + 1;
    lotes.rows.forEach(l => {
        const d = dias(l.vence), est = d < 0 ? "Vencido" : d <= 15 ? "Por vencer" : "Vigente";
        const bg = d < 0 ? "FEE2E2" : d <= 15 ? "FEF3C7" : "DCFCE7", color = d < 0 ? "B91C1C" : d <= 15 ? "B45309" : "15803D";
        let pr = "Baja";
        if (d >= 0) { pr = (rango.get(l.productoId) || 0) + 1; rango.set(l.productoId, pr); }
        L.push([
            celda(pr, { h: "center", b: pr === 1 }), celda(l.producto), celda(l.codigo, { h: "center" }), celda(fecha(l.ingreso), { h: "center", fmt: "dd/mm/yyyy" }),
            celda(fecha(l.vence), { h: "center", fmt: "dd/mm/yyyy" }), celda(d, { h: "center" }), celda(Number(l.cantidad), { h: "right" }), celda(l.unidad, { h: "center" }),
            celda(Number(l.costo), { fmt: MONEDA }), { f: `G${L.length + 1}*I${L.length + 1}`, v: Number(l.cantidad) * Number(l.costo), s: { borde: true, fmt: MONEDA } },
            celda(est, { h: "center", b: true, bg, color }),
        ]);
    });
    const p1 = L.length;
    const valorTotal = lotes.rows.reduce((a, l) => a + Number(l.cantidad) * Number(l.costo), 0);
    const tl = Array(11).fill(0).map(() => ({ v: "", s: T }));
    tl[1] = { v: "VALOR TOTAL EN LOTES", s: { ...T, h: "right" } };
    tl[9] = { f: `SUM(J${p0}:J${p1})`, v: valorTotal, s: { ...T, fmt: MONEDA } };
    L.push(tl);
    const hojaLotes = { nombre: "Lotes FEFO", congelar: 4, filas: L, altos: { 0: 26 }, anchos: [14, 34, 16, 12, 12, 8, 10, 10, 12, 14, 13], autofiltro: lotes.rows.length ? `A4:K${p1}` : undefined, combinar: ["A1:K1", "A2:K2"] };

    const buf = construirXlsx([hojaKardex, hojaLotes], { titulo: "Kardex " + (uno ? k.producto.nombre : "general") });
    const limpio = (uno ? k.producto.nombre : "general").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "kardex";
    const sello = ahora.toISOString().slice(0, 10).replace(/-/g, "");
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="kardex_${limpio}_${sello}.xlsx"`);
    res.send(buf);
}));

// ---- Proveedores ----
app.post("/api/proveedores", solo("admin", "jefe"), (req, res) => ok(res, async () => {
    const { nombre, ruc, telefono, correo } = req.body;
    if (!nombre || !nombre.trim()) return res.status(400).json({ error: "Falta el nombre" });
    const rucLimpio = String(ruc || "").trim();
    if (!/^\d{11}$/.test(rucLimpio)) return res.status(400).json({ error: "El RUC debe tener 11 dígitos numéricos" });
    try {
        await pool.query("INSERT INTO proveedores (nombre, ruc, telefono, correo) VALUES ($1,$2,$3,$4)", [nombre.trim(), rucLimpio, telefono || null, correo || null]);
    } catch (e) {
        if (e.code === "23505") return res.status(400).json({ error: "Ya existe un proveedor con ese RUC" });
        throw e;
    }
    res.status(201).json({ mensaje: "Proveedor agregado" });
}));
app.put("/api/proveedores/:id", solo("admin", "jefe"), (req, res) => ok(res, async () => {
    const { nombre, ruc, telefono, correo } = req.body;
    if (!nombre || !nombre.trim()) return res.status(400).json({ error: "Falta el nombre" });
    const rucLimpio = String(ruc || "").trim();
    if (!/^\d{11}$/.test(rucLimpio)) return res.status(400).json({ error: "El RUC debe tener 11 dígitos numéricos" });
    try {
        const r = await pool.query("UPDATE proveedores SET nombre=$1, ruc=$2, telefono=$3, correo=$4 WHERE id=$5", [nombre.trim(), rucLimpio, telefono || null, correo || null, req.params.id]);
        if (!r.rowCount) return res.status(404).json({ error: "El proveedor no existe" });
    } catch (e) {
        if (e.code === "23505") return res.status(400).json({ error: "Ya existe un proveedor con ese RUC" });
        throw e;
    }
    res.json({ mensaje: "Proveedor actualizado" });
}));
app.delete("/api/proveedores/:id", solo("admin"), (req, res) => ok(res, async () => {
    await pool.query("DELETE FROM proveedores WHERE id = $1", [req.params.id]);   // sus productos quedan "sin proveedor"
    res.json({ mensaje: "Proveedor eliminado" });
}));



app.post("/api/categorias", solo("admin"), (req, res) => ok(res, async () => {
    const nombre = (req.body.nombre || "").trim();
    if (!nombre) return res.status(400).json({ error: "Falta el nombre" });
    await pool.query("INSERT INTO categorias (nombre) VALUES ($1)", [nombre]);
    res.status(201).json({ mensaje: "Categoría agregada" });
}));
app.delete("/api/categorias/:id", solo("admin"), (req, res) => ok(res, async () => {
    const n = await pool.query("SELECT count(*)::int AS n FROM productos WHERE categoria_id = $1", [req.params.id]);
    if (n.rows[0].n) return res.status(400).json({ error: "No se puede eliminar: hay productos en esa categoría" });
    await pool.query("DELETE FROM categorias WHERE id = $1", [req.params.id]);
    res.json({ mensaje: "Categoría eliminada" });
}));



app.get("/api/usuarios", solo("admin"), (req, res) => ok(res, async () => {
    res.json((await pool.query("SELECT id, nombre, correo, cargo, to_char(creado_en,'YYYY-MM-DD') AS creado FROM usuarios ORDER BY id")).rows);
}));
app.post("/api/usuarios", solo("admin"), (req, res) => ok(res, async () => {
    const { nombre, correo, clave, cargo } = req.body;
    if (!nombre || !correo || !clave || clave.length < 6) return res.status(400).json({ error: "Completa todo (clave mínimo 6 caracteres)" });
    if (!["Administrador", "Jefe de almacén", "Operario"].includes(cargo)) return res.status(400).json({ error: "Cargo no válido" });
    await pool.query("INSERT INTO usuarios (nombre, correo, clave_hash, cargo) VALUES ($1,$2,crypt($3, gen_salt('bf')),$4)", [nombre.trim(), correo.trim(), clave, cargo]);
    res.status(201).json({ mensaje: "Usuario creado" });
}));
app.delete("/api/usuarios/:id", solo("admin"), (req, res) => ok(res, async () => {
    if (Number(req.params.id) === req.uid) return res.status(400).json({ error: "No puedes eliminar tu propio usuario" });
    await pool.query("DELETE FROM usuarios WHERE id = $1", [req.params.id]);
    res.json({ mensaje: "Usuario eliminado" });
}));

app.post("/api/perfil/clave", (req, res) => ok(res, async () => {
    const { actual, nueva } = req.body;
    if (!nueva || nueva.length < 6) return res.status(400).json({ error: "La nueva clave debe tener mínimo 6 caracteres" });
    const r = await pool.query("SELECT (clave_hash = crypt($1, clave_hash)) AS ok FROM usuarios WHERE id = $2", [actual || "", req.uid]);
    if (!r.rows[0].ok) return res.status(400).json({ error: "La contraseña actual es incorrecta" });
    await pool.query("UPDATE usuarios SET clave_hash = crypt($1, gen_salt('bf')) WHERE id = $2", [nueva, req.uid]);
    res.json({ mensaje: "Contraseña actualizada" });
}));

const PORT = process.env.PORT || 3000;
prepararBase().catch(e => console.error("Error al preparar la base:", e.message)).then(() => {
    app.listen(PORT, () => {
        console.log("----------------------------------------");
        console.log("SERVIDOR INICIADO CORRECTAMENTE");
        console.log(`Servidor: http://localhost:${PORT}`);
        console.log("----------------------------------------");
    });
});
