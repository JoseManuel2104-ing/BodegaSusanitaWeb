const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const S = { user: null, prods: [], cats: [], provs: [], lotes: [], vista: "dashboard", filtro: "todos", q: "", edit: null, tab: "productos", kx: { desde: "", hasta: "" } };
const ICONOS = { Lácteos: "🥛", Abarrotes: "🛒", Bebidas: "🥤", Limpieza: "🧴", Trigos: "🌾", Carnes: "🥩", Cereales: "🌾", Snacks: "🍪", Legumbres: "🫘", Conservas: "🥫", Aceites: "🫒", Otros: "📦" };
const icoCat = n => ICONOS[n] || "📦";

// ---- íconos (trazos estilo Lucide) ----
const ICO = {
  dashboard: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
  inventario: '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
  productos: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  movimientos: '<path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/>',
  kardex: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M8 13h2"/><path d="M14 13h2"/><path d="M8 17h2"/><path d="M14 17h2"/>',
  proveedores: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  perdidas: '<polyline points="22 17 13.5 8.5 8.5 13.5 2 7"/><polyline points="16 17 22 17 22 11"/>',
  reportes: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  categorias: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
  usuarios: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  perfil: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  alerta: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  ok: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
  reloj: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  lotes: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  dinero: '<rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
  editar: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>',
  borrar: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  imprimir: '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
  descargar: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
  entrada: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
  salida: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
  ajuste: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  calendario: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  candado: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  campana: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  luna: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  ojo: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  flecha: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
};
const ico = (n, c = "") => `<svg class="i ${c}" viewBox="0 0 24 24">${ICO[n] || ""}</svg>`;

const api = async (url, op = {}) => {
  const r = await fetch(url, { headers: { "Content-Type": "application/json", "x-usuario-id": S.user?.id || "" }, ...op });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error || "Error");
  return d;
};

// ---- fechas, números y semáforo: rojo = vencido, amarillo = 15 días o menos, verde = el resto ----
const pad = n => String(n).padStart(2, "0");
const hoyISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const sumaDias = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const dias = p => Math.round((new Date(p.vence + "T00:00:00") - new Date(new Date().toDateString())) / 864e5);
const estadoDe = d => d < 0 ? "rojo" : d <= 15 ? "amarillo" : "verde";
const estado = p => estadoDe(dias(p));
const TAG = { rojo: ["t-red", "Vencido"], amarillo: ["t-warn", "Por vencer"], verde: ["t-ok", "Vigente"] };
const fmt = n => (+n).toLocaleString("es-PE", { maximumFractionDigits: 3 });
const soles = n => "S/ " + (+n).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fechaCorta = s => s ? s.split("-").reverse().join("/") : "—";
const cuando = d => d < 0 ? `Venció hace ${-d} d` : d === 0 ? "Vence hoy" : `${d} día(s)`;

// ---- permisos por cargo: administrador / jefe de almacén / operario ----
const rol = () => /admin/i.test(S.user.cargo) ? "admin" : /jefe/i.test(S.user.cargo) ? "jefe" : "operario";
const esAdmin = () => rol() === "admin";
const puedeBorrar = () => rol() !== "operario";
const PERMISOS = {
  admin: ["Dashboard", "Inventario y lotes FEFO", "Productos: agregar, editar y eliminar", "Movimientos: entradas, salidas FEFO y ajustes", "Kardex y descarga en Excel", "Proveedores: agregar, editar y eliminar", "Categorías", "Usuarios", "Pérdidas y baja de lotes vencidos", "Reportes"],
  jefe: ["Dashboard", "Inventario y lotes FEFO", "Productos: agregar, editar y eliminar", "Movimientos: entradas, salidas FEFO y ajustes", "Kardex y descarga en Excel", "Proveedores: agregar y editar", "Pérdidas y baja de lotes vencidos", "Reportes"],
  operario: ["Dashboard", "Inventario (solo ver)", "Productos: agregar y editar", "Movimientos: entradas y salidas FEFO", "Kardex y descarga en Excel"],
};
const MENU = () => [
  ["sec", "Principal"], ["dashboard", "Dashboard"], ["inventario", "Inventario"], ["productos", "Productos"], ["movimientos", "Movimientos"], ["kardex", "Kardex", "nuevo"],
  ...(puedeBorrar() ? [["sec", "Gestión"], ["proveedores", "Proveedores"], ["perdidas", "Pérdidas"], ["reportes", "Reportes"]] : []),
  ...(esAdmin() ? [["sec", "Administración"], ["categorias", "Categorías"], ["usuarios", "Usuarios"]] : []),
  ["sec", "Cuenta"], ["perfil", "Mi perfil"],
];
const TITULOS = { dashboard: "Dashboard", inventario: "Inventario", productos: "Productos", movimientos: "Movimientos de stock", kardex: "Kardex", proveedores: "Proveedores", perdidas: "Pérdidas", reportes: "Reportes", categorias: "Categorías", usuarios: "Usuarios", perfil: "Mi perfil" };

function menu() {
  $("nav").innerHTML = MENU().map(([k, t, extra]) =>
    k === "sec" ? `<div class="nav-sec">${t}</div>` : `<button class="nav-item ${S.vista === k ? "on" : ""}" data-v="${k}">${ico(k)}<span>${t}</span>${extra ? `<span class="nav-new">NUEVO</span>` : ""}</button>`).join("");
  $("nav").querySelectorAll("[data-v]").forEach(b => b.onclick = () => ir(b.dataset.v));
}
function ir(v, filtro, tab) {
  if (!MENU().some(m => m[0] === v)) v = "dashboard";
  S.vista = v; if (filtro) S.filtro = filtro; if (tab) S.tab = tab; S.edit = null;
  $("title").textContent = TITULOS[v];
  $("sub").textContent = new Date().toLocaleDateString("es-PE", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  cerrarMenu(); menu(); pintar(); scrollTo({ top: 0 });
}
const pintar = () => { ({ dashboard, inventario, productos, movimientos, kardex, proveedores, perdidas, reportes, categorias, usuarios, perfil }[S.vista])(); campana(); };
const cargando = () => { $("main").innerHTML = `<div class="grid4"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div><div class="skeleton" style="height:260px"></div>`; };

// ---- carga de datos ----
// PostgreSQL entrega los NUMERIC como texto: se convierten a número para poder sumarlos y compararlos
const numProd = p => ({ ...p, cantidad: +p.cantidad, precio: +p.precio, stockMinimo: +p.stockMinimo });
const numLote = l => ({ ...l, cantidad: +l.cantidad, costo: +l.costo });
async function cargar() {
  const [p, c, v, l] = await Promise.all([api("/api/productos"), api("/api/categorias"), api("/api/proveedores"), api("/api/lotes")]);
  S.prods = p.map(numProd); S.cats = c; S.provs = v; S.lotes = l.map(numLote);
}
async function refrescar() {
  const [p, l] = await Promise.all([api("/api/productos"), api("/api/lotes")]);
  S.prods = p.map(numProd); S.lotes = l.map(numLote); campana();
}

// Lotes en orden FEFO: dentro de cada producto, el que vence antes (y aún no venció) sale primero
function lotesFefo() {
  const rank = new Map();
  return S.lotes.map(l => {
    const d = dias(l); let ord = null;
    if (d >= 0) { ord = (rank.get(l.productoId) || 0) + 1; rank.set(l.productoId, ord); }
    return { ...l, d, ord, k: estadoDe(d) };
  });
}
// Valor del inventario = suma de (stock del lote × costo del lote), igual que el kardex
const valorProductos = () => { const m = new Map(); S.lotes.forEach(l => m.set(l.productoId, (m.get(l.productoId) || 0) + l.cantidad * l.costo)); return m; };

// ---- piezas reutilizables ----
const kpi = ({ t, v, sub, i, tono = "", f, n, m }) => `<div class="card kpi ${tono} ${f ? "click" : ""}" ${f ? `data-f="${f}"` : ""}><span class="kpi-ico">${ico(i)}</span><small>${t}</small><b ${n !== undefined ? `data-n="${n}" ${m ? 'data-m="1"' : ""}` : ""}>${v ?? 0}</b><span>${sub || ""}</span></div>`;
const buscador = (id, ph, val) => `<div class="buscador-wrap">${ico("search")}<input id="${id}" class="buscador" placeholder="${ph}" value="${esc(val)}" autocomplete="off"></div>`;
const vacio = (msg, i = "inventario") => `<div class="vacio">${ico(i)}${msg}</div>`;
const chips = (lista, actual, extra = "") => lista.map(([k, t, n]) => `<button class="chip ${actual === k ? "on" : ""}" data-k="${k}">${t}${n !== undefined ? `<span class="n">${n}</span>` : ""}</button>`).join("") + extra;

// ---- confirmación (reemplaza al confirm() del navegador) y avisos ----
function confirmar({ titulo, texto = "", boton = "Confirmar", peligro = true }) {
  return new Promise(res => {
    const d = document.createElement("div"); d.className = "modal-back";
    d.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><div class="m-ico ${peligro ? "" : "ok"}">${ico(peligro ? "alerta" : "ok")}</div><h4>${esc(titulo)}</h4>${texto ? `<p>${esc(texto)}</p>` : ""}<div class="m-btns"><button class="btn-ghost" data-r="0">Cancelar</button><button class="${peligro ? "btn-danger" : "btn"}" data-r="1">${esc(boton)}</button></div></div>`;
    const fin = v => { document.removeEventListener("keydown", tecla); d.remove(); res(v); };
    const tecla = e => { if (e.key === "Escape") fin(false); };
    document.addEventListener("keydown", tecla);
    d.onclick = e => { if (e.target === d) fin(false); const b = e.target.closest("[data-r]"); if (b) fin(b.dataset.r === "1"); };
    document.body.appendChild(d); d.querySelector('[data-r="1"]').focus();
  });
}
function toast(msg, tipo = "") {
  const t = document.createElement("div"); t.className = "toast " + tipo;
  t.innerHTML = `${ico(tipo === "ok" ? "ok" : "alerta")}<div>${msg}</div>`;
  t.onclick = () => t.remove(); $("toasts").appendChild(t); setTimeout(() => t.remove(), 7000);
}
const error = e => toast(esc(e.message || e), "");

// ---- DASHBOARD (números animados, semáforo y actualización automática) ----
function animar() {
  document.querySelectorAll("[data-n]").forEach(el => {
    const fin = +el.dataset.n, m = el.dataset.m, t0 = performance.now();
    const paso = t => { const k = Math.min(1, (t - t0) / 800), v = fin * (1 - Math.pow(1 - k, 3));
      el.textContent = m ? soles(v) : Math.round(v); if (k < 1) requestAnimationFrame(paso); };
    requestAnimationFrame(paso);
  });
  requestAnimationFrame(() => document.querySelectorAll("[data-w]").forEach(e => e.style.width = e.dataset.w));
}
function dashboard() {
  const c = { rojo: 0, amarillo: 0, verde: 0 }; S.prods.forEach(p => c[estado(p)]++);
  const valor = S.lotes.reduce((a, l) => a + l.cantidad * l.costo, 0), t = S.prods.length || 1;
  const aviso = c.rojo ? ["rojo", "alerta", `Tienes ${c.rojo} producto(s) vencido(s). Retíralos del almacén.`, "rojo"]
    : c.amarillo ? ["amarillo", "reloj", `${c.amarillo} producto(s) vencen en 15 días o menos.`, "amarillo"]
    : ["verde", "ok", "Todo el inventario está vigente.", "todos"];
  const porCat = {}; S.prods.forEach(p => porCat[p.categoria] = 0);
  S.lotes.forEach(l => porCat[l.categoria] = (porCat[l.categoria] || 0) + l.cantidad * l.costo);
  const cats = Object.entries(porCat).sort((x, y) => y[1] - x[1]).slice(0, 7), max = cats[0]?.[1] || 1;
  const prox = lotesFefo().slice(0, 6);
  const rap = rol() === "admin" ? [["plus", "Agregar producto", "productos"], ["movimientos", "Registrar movimiento", "movimientos"], ["kardex", "Ver kardex", "kardex"], ["proveedores", "Proveedores", "proveedores"]]
    : rol() === "jefe" ? [["plus", "Agregar producto", "productos"], ["movimientos", "Registrar movimiento", "movimientos"], ["kardex", "Ver kardex", "kardex"], ["reportes", "Reporte", "reportes"]]
    : [["movimientos", "Registrar movimiento", "movimientos"], ["kardex", "Ver kardex", "kardex"], ["inventario", "Ver inventario", "inventario"]];
  $("main").innerHTML = `
    <div class="aviso aviso-${aviso[0]}"><span>${ico(aviso[1])} ${aviso[2]}</span><button class="btn btn-sm" id="verAviso"><span>Ver productos</span></button></div>
    <div class="grid4">
      ${kpi({ t: "Total de productos", n: S.prods.length, sub: `${S.lotes.length} lote(s) con stock`, i: "productos", tono: "blue", f: "todos" })}
      ${kpi({ t: "Vencidos", n: c.rojo, sub: "Retirar ya", i: "alerta", tono: "red", f: "rojo" })}
      ${kpi({ t: "Por vencer (≤15 días)", n: c.amarillo, sub: "Vender pronto", i: "reloj", tono: "amber", f: "amarillo" })}
      ${kpi({ t: "Valor del inventario", n: valor, m: 1, sub: "Stock × costo de cada lote", i: "dinero" })}
    </div>
    <div class="grid2">
      <div class="card"><div class="card-h"><h4><span class="h-ico">${ico("reloj")}</span>Semáforo de vencimientos</h4></div>
        ${[["rojo", "Vencidos"], ["amarillo", "Por vencer (≤15 días)"], ["verde", "Vigentes"]].map(([k, tit]) => `<button class="sem ${k}" data-f="${k}"><div class="sem-top"><span>${tit}</span><b data-n="${c[k]}">0</b></div><div class="sem-track"><div class="sem-fill" data-w="${c[k] / t * 100}%"></div></div><small>${Math.round(c[k] / t * 100)}% del inventario</small></button>`).join("")}</div>
      <div class="card"><div class="card-h"><h4><span class="h-ico">${ico("dinero")}</span>Valor por categoría</h4></div>${cats.map(([n, v]) => `<div class="hfila"><span><span class="cat-ico">${icoCat(n)}</span><b>${esc(n)}</b></span><div class="hpista"><div class="hbar" data-w="${v / max * 100}%"></div></div><span class="hval">${soles(v)}</span></div>`).join("") || vacio("Sin datos")}</div>
    </div>
    <div class="card"><div class="card-h"><h4><span class="h-ico">${ico("lotes")}</span>Lotes que salen primero (FEFO)</h4><button class="btn-ghost btn-sm" data-go="lotes">Ver todos los lotes ${ico("flecha")}</button></div>
      ${prox.map(l => `<div class="prox" data-f="${l.k}"><div><span class="cat-ico">${icoCat(l.categoria)}</span><span><b>${esc(l.producto)}</b><small>Lote <span class="mono">${esc(l.codigo)}</span> · ${fmt(l.cantidad)} ${esc(l.unidad)} · vence ${fechaCorta(l.vence)}</small></span></div><span class="tag ${TAG[l.k][0]}">${cuando(l.d)}</span></div>`).join("") || vacio("Sin lotes con stock")}</div>
    <div class="rapidos">${rap.map(([i, t, v]) => `<button class="btn-ghost" data-go="${v}">${ico(i)} ${t}</button>`).join("")}</div>
    <p class="muted">Se actualiza solo cada 30 segundos.</p>`;
  $("verAviso").onclick = () => ir("inventario", aviso[3]);
  $("main").querySelectorAll("[data-f]").forEach(e => e.onclick = () => ir("inventario", e.dataset.f, "productos"));
  $("main").querySelectorAll("[data-go]").forEach(e => e.onclick = () => e.dataset.go === "lotes" ? ir("inventario", "todos", "lotes") : ir(e.dataset.go));
  animar();
}

// ---- INVENTARIO: por producto o por lote (orden FEFO) ----
function inventario() {
  const conteo = arr => { const c = { todos: arr.length, rojo: 0, amarillo: 0, verde: 0 }; arr.forEach(x => c[x.k]++); return c; };
  const prods = S.prods.map(p => ({ ...p, k: estado(p), d: dias(p) })), lotes = lotesFefo();
  const base = S.tab === "lotes" ? lotes : prods, cnt = conteo(base), valores = valorProductos();
  $("main").innerHTML = `
    <div class="filtros"><div class="seg"><button data-tab="productos" class="${S.tab === "productos" ? "on" : ""}">${ico("productos")} Por producto</button><button data-tab="lotes" class="${S.tab === "lotes" ? "on" : ""}">${ico("lotes")} Por lote · FEFO</button></div>
      ${buscador("bq", S.tab === "lotes" ? "Buscar producto o lote..." : "Buscar producto...", S.q)}
      <div class="filtros" id="chips">${chips([["todos", "Todos", cnt.todos], ["rojo", "Vencidos", cnt.rojo], ["amarillo", "Por vencer", cnt.amarillo], ["verde", "Vigentes", cnt.verde]], S.filtro)}</div></div>
    ${S.tab === "lotes" ? `<div class="hint-box fefo"><b>FEFO</b> — primero en vencer, primero en salir. La prioridad <span class="fefo-badge first">1</span> indica el lote que debe salir primero; los vencidos no se venden y se dan de baja.</div>` : ""}
    <div class="card flush"><div class="table-wrap" id="lista"></div></div>`;
  const lista = () => {
    const q = S.q.trim().toLowerCase();
    if (S.tab === "lotes") {
      const f = lotes.filter(l => (S.filtro === "todos" || l.k === S.filtro) && (!q || l.producto.toLowerCase().includes(q) || l.codigo.toLowerCase().includes(q)));
      $("lista").innerHTML = f.length ? `<table><thead><tr><th class="ctr">Prioridad</th><th>Producto</th><th>Lote</th><th class="num">Stock</th><th class="num">Costo</th><th class="num">Valor</th><th>Vence</th><th>Días</th><th>Estado</th>${puedeBorrar() ? "<th></th>" : ""}</tr></thead><tbody>
        ${f.map(l => `<tr class="${l.k === "rojo" ? "fila-rojo" : l.ord === 1 ? "fila-primero" : ""}"><td class="ctr">${l.ord ? `<span class="fefo-badge ${l.ord === 1 ? "first" : ""}" title="${l.ord === 1 ? "Sale primero" : "Orden de salida"}">${l.ord}</span>` : `<span class="fefo-badge baja">Baja</span>`}</td>
          <td><div class="cell-prod"><span class="cat-ico">${icoCat(l.categoria)}</span><div><b>${esc(l.producto)}</b><small>${esc(l.categoria)}</small></div></div></td><td><span class="lote-code">${esc(l.codigo)}</span></td>
          <td class="num">${fmt(l.cantidad)} ${esc(l.unidad)}</td><td class="num">${soles(l.costo)}</td><td class="num">${soles(l.cantidad * l.costo)}</td><td>${fechaCorta(l.vence)}</td><td>${l.d}</td><td><span class="tag ${TAG[l.k][0]}">${TAG[l.k][1]}</span></td>
          ${puedeBorrar() ? `<td>${l.d < 0 ? `<button class="btn-danger btn-sm" data-baja="${l.id}">Dar de baja</button>` : ""}</td>` : ""}</tr>`).join("")}</tbody></table>` : vacio("No hay lotes para mostrar.", "lotes");
      $("lista").querySelectorAll("[data-baja]").forEach(b => b.onclick = () => darDeBaja(+b.dataset.baja));
    } else {
      const f = prods.filter(p => (S.filtro === "todos" || p.k === S.filtro) && p.nombre.toLowerCase().includes(q)).sort((x, y) => x.d - y.d);
      $("lista").innerHTML = f.length ? `<table><thead><tr><th>Producto</th><th>Proveedor</th><th class="num">Stock</th><th class="num">Valor</th><th>Vence (1.er lote)</th><th>Días</th><th>Estado</th></tr></thead><tbody>
        ${f.map(p => `<tr class="fila-${p.k}"><td><div class="cell-prod"><span class="cat-ico">${icoCat(p.categoria)}</span><div><b>${esc(p.nombre)}</b><small>${esc(p.categoria)} · ${p.lotes} lote(s)</small></div></div></td><td>${esc(p.proveedor || "—")}</td>
          <td class="num">${fmt(p.cantidad)} ${esc(p.unidad)}${bajoStock(p) ? ` <span class="tag t-warn" title="Por debajo del stock mínimo">Stock bajo</span>` : ""}</td><td class="num">${soles(valores.get(p.id) ?? p.cantidad * p.precio)}</td><td>${fechaCorta(p.vence)}</td><td>${p.d}</td><td><span class="tag ${TAG[p.k][0]}">${TAG[p.k][1]}</span></td></tr>`).join("")}</tbody></table>` : vacio("No hay productos.");
    }
  };
  lista();
  $("bq").oninput = ev => { S.q = ev.target.value; lista(); };
  $("main").querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { S.tab = b.dataset.tab; inventario(); });
  $("chips").onclick = ev => { const b = ev.target.closest("[data-k]"); if (!b) return; S.filtro = b.dataset.k; $("chips").querySelectorAll(".chip").forEach(x => x.classList.toggle("on", x.dataset.k === S.filtro)); lista(); };
}
async function darDeBaja(id) {
  const l = S.lotes.find(x => x.id === id);
  if (!await confirmar({ titulo: `¿Dar de baja el lote ${l.codigo}?`, texto: `${l.producto}: ${fmt(l.cantidad)} ${l.unidad} vencidos saldrán del stock y se registrarán como pérdida (${soles(l.cantidad * l.costo)}).`, boton: "Dar de baja" })) return;
  try { const r = await api(`/api/lotes/${id}/baja`, { method: "POST" }); toast(esc(r.mensaje), "ok"); await refrescar(); pintar(); } catch (e) { error(e); }
}

// ---- PRODUCTOS ----
function productos() {
  const e = S.edit ? S.prods.find(p => p.id === S.edit) : null, v = e || {};
  const opt = (arr, sel, val) => arr.map(x => `<option value="${esc(val(x))}" ${sel == val(x) ? "selected" : ""}>${esc(x.nombre)}</option>`).join("");
  const cnt = { todos: S.prods.length, rojo: 0, amarillo: 0, verde: 0 }; S.prods.forEach(p => cnt[estado(p)]++);
  $("main").innerHTML = `
    <div class="card form-card ${e ? "editando" : ""}"><div class="card-h"><h4><span class="h-ico">${ico(e ? "editar" : "plus")}</span>${e ? `Editando: ${esc(e.nombre)}` : "Agregar producto"}</h4>${e ? `<span class="sub">El stock y los vencimientos se manejan por lotes en <b>Movimientos</b>.</span>` : `<span class="sub">La cantidad inicial entra como el primer lote.</span>`}</div>
      <form id="fp" class="form-grid">
        <div class="span2"><label>Nombre</label><input id="fn" list="dlProd" autocomplete="off" value="${esc(v.nombre)}" required><datalist id="dlProd">${[...new Set(S.prods.map(x => x.nombre))].map(n => `<option value="${esc(n)}">`).join("")}</datalist></div>
        <div><label>Categoría</label><select id="fc">${opt(S.cats, v.categoria, x => x.nombre)}</select></div>
        <div><label>Proveedor</label><select id="fv"><option value="">— Sin proveedor —</option>${opt(S.provs, v.proveedorId, x => x.id)}</select></div>
        ${e ? "" : `<div><label>Cantidad inicial</label><input id="fq" type="number" step="any" min="0.01" required></div>`}
        <div><label>Unidad</label><input id="fu" placeholder="kg, L, unid" value="${esc(v.unidad)}" required></div>
        <div><label>Precio / costo unitario</label><input id="fpz" type="number" step="any" min="0" value="${v.precio ?? ""}" required></div>
        ${e ? "" : `<div><label>Vence (lote inicial)</label><input id="fd" type="date" required></div><div><label>Código de lote <span class="muted">(opcional)</span></label><input id="fl" maxlength="40" placeholder="Automático"></div>`}
        <div><label>Stock mínimo</label><input id="fmin" type="number" step="any" min="0" placeholder="0 = sin alerta" value="${v.stockMinimo ?? ""}"></div>
        <div class="form-actions"><button class="btn" type="submit">${ico(e ? "ok" : "plus")} ${e ? "Actualizar" : "Guardar"}</button>${e ? `<button class="btn-ghost" type="button" id="fx">Cancelar</button>` : ""}</div>
      </form><div id="fdup" class="hint-box fefo" hidden></div><div id="fe" class="alert" hidden></div></div>
    <div class="filtros">${buscador("bq", "Buscar producto...", S.q)}<div class="filtros" id="chips">${chips([["todos", "Todos", cnt.todos], ["rojo", "Vencidos", cnt.rojo], ["amarillo", "Por vencer", cnt.amarillo], ["verde", "Vigentes", cnt.verde]], S.filtro)}</div></div>
    <div id="lista"></div>`;
  const lista = () => {
    const f = S.prods.filter(p => (S.filtro === "todos" || estado(p) === S.filtro) && p.nombre.toLowerCase().includes(S.q.toLowerCase()));
    $("lista").innerHTML = f.length ? `<div class="pgrid">${f.map(tarjeta).join("")}</div>` : `<div class="card">${vacio("No hay productos para mostrar.")}</div>`;
    $("lista").querySelectorAll("[data-e]").forEach(b => b.onclick = () => { S.edit = +b.dataset.e; productos(); scrollTo({ top: 0, behavior: "smooth" }); });
    $("lista").querySelectorAll("[data-d]").forEach(b => b.onclick = () => borrar(+b.dataset.d));
  };
  lista();
  $("fp").onsubmit = guardar;
  // Si el nombre y la unidad ya existen, lo que se agrega es un lote nuevo del mismo producto (no uno repetido)
  const avisoDup = () => {
    const box = $("fdup"); if (e) { box.hidden = true; return; }
    const n = sinTildes($("fn").value).trim().replace(/\s+/g, " "), u = sinTildes($("fu").value).trim();
    const ya = n && S.prods.find(x => sinTildes(x.nombre).trim().replace(/\s+/g, " ") === n && sinTildes(x.unidad).trim() === u);
    if (!ya) { box.hidden = true; return; }
    const ls = lotesFefo().filter(l => l.productoId === ya.id);
    box.hidden = false;
    box.innerHTML = `<b>«${esc(ya.nombre)}» ya existe</b> (${fmt(ya.cantidad)} ${esc(ya.unidad)} en ${ls.length} lote(s)). Se agregará como un <b>lote nuevo</b> con su costo y vencimiento, y las salidas seguirán por <b>FEFO</b>: ${ls.map(l => `<span class="lote-code">${esc(l.codigo)}</span> ${soles(l.costo)}`).join(" → ") || "—"}`;
  };
  if (!e) { $("fn").oninput = avisoDup; $("fu").oninput = avisoDup; $("fn").onchange = () => { const x = S.prods.find(q => q.nombre === $("fn").value); if (x && !$("fu").value) $("fu").value = x.unidad; avisoDup(); }; avisoDup(); }
  if (e) $("fx").onclick = () => { S.edit = null; productos(); };
  $("bq").oninput = ev => { S.q = ev.target.value; lista(); };
  $("chips").onclick = ev => { const b = ev.target.closest("[data-k]"); if (!b) return; S.filtro = b.dataset.k; $("chips").querySelectorAll(".chip").forEach(x => x.classList.toggle("on", x.dataset.k === S.filtro)); lista(); };
}
function tarjeta(p) {
  const k = estado(p), d = dias(p), [tc, tt] = TAG[k], vida = Math.max(0, Math.min(100, d / 90 * 100));
  return `<div class="pcard est-${k}">
    <div class="pcard-cab"><div class="pcard-icono">${icoCat(p.categoria)}</div><span class="tag ${tc}">${tt}</span></div>
    <div><h4>${esc(p.nombre)}</h4><div class="pcard-sub">${esc(p.categoria)} · ${esc(p.proveedor || "Sin proveedor")}</div></div>
    <div class="pcard-datos"><div><b>${fmt(p.cantidad)} ${esc(p.unidad)}</b><span>${bajoStock(p) ? "Stock bajo (mín. " + fmt(p.stockMinimo) + ")" : p.lotes + " lote(s)"}</span></div><div><b>${soles(p.precio)}</b><span>Precio unit.</span></div></div>
    <div class="vida"><div class="vida-bar" style="width:${vida}%"></div></div>
    <div class="pcard-fecha">${ico("calendario")} ${fechaCorta(p.vence)} · ${cuando(d)}</div>
    <div class="pcard-acc"><button class="btn-soft btn-sm" data-e="${p.id}">${ico("editar")} Editar</button>${puedeBorrar() ? `<button class="btn-danger btn-sm" data-d="${p.id}">${ico("borrar")} Eliminar</button>` : ""}</div></div>`;
}
async function guardar(ev) {
  ev.preventDefault(); $("fe").hidden = true;
  const nuevo = !S.edit, g = id => $(id)?.value ?? "";
  const body = JSON.stringify({ nombre: g("fn").trim(), categoria: g("fc"), proveedorId: g("fv"), cantidad: g("fq"), unidad: g("fu").trim(), precio: g("fpz"), vence: g("fd"), lote: g("fl").trim(), stockMinimo: g("fmin") });
  try {
    const r = nuevo ? await api("/api/productos", { method: "POST", body }) : await api("/api/productos/" + S.edit, { method: "PUT", body });
    S.edit = null; await refrescar(); toast(esc(r.mensaje || (nuevo ? "Producto guardado" : "Producto actualizado")), "ok"); productos();
  } catch (e) { $("fe").textContent = e.message; $("fe").hidden = false; }
}
async function borrar(id) {
  const p = S.prods.find(x => x.id === id);
  if (!await confirmar({ titulo: `¿Eliminar "${p.nombre}"?`, texto: estado(p) === "rojo" ? "Tiene lotes vencidos: se registrarán como pérdida." : "Se eliminarán también sus lotes.", boton: "Eliminar" })) return;
  try { await api("/api/productos/" + id, { method: "DELETE" }); await refrescar(); toast("Producto eliminado", "ok"); productos(); } catch (e) { error(e); }
}

// ---- MOVIMIENTOS DE STOCK (entrada → lote nuevo · salida → FEFO · ajuste → conteo de un lote) ----
const bajoStock = p => Number(p.stockMinimo) > 0 && Number(p.cantidad) <= Number(p.stockMinimo);
const TIPO_MOV = { entrada: ["t-ok", "Entrada"], salida: ["t-red", "Salida"], ajuste: ["t-blue", "Ajuste"] };
async function movimientos() {
  cargando();
  let M;
  try { M = await api("/api/movimientos"); } catch (e) { $("main").innerHTML = `<div class="card">${vacio(esc(e.message))}</div>`; return; }
  if (S.vista !== "movimientos") return;
  const bajos = S.prods.filter(bajoStock).sort((x, y) => x.cantidad / x.stockMinimo - y.cantidad / y.stockMinimo);
  const hoy = hoyISO(), deHoy = M.filter(m => m.fecha.startsWith(hoy) && !String(m.documento || "").startsWith("INI-")), sum = t => deHoy.filter(m => m.tipo === t).length;
  const vencidos = lotesFefo().filter(l => l.d < 0).length;
  $("main").innerHTML = `
    <div class="grid3">
      ${kpi({ t: "Movimientos hoy", v: deHoy.length, sub: `${sum("entrada")} entradas · ${sum("salida")} salidas`, i: "movimientos" })}
      ${kpi({ t: "Stock bajo el mínimo", v: bajos.length, sub: "producto(s) por reponer", i: "perdidas", tono: bajos.length ? "amber" : "" })}
      ${kpi({ t: "Lotes vencidos con stock", v: vencidos, sub: vencidos ? "Dar de baja en Inventario → Por lote" : "Todo en orden", i: "alerta", tono: vencidos ? "red" : "" })}
    </div>
    <div class="card form-card"><div class="card-h"><h4><span class="h-ico">${ico("movimientos")}</span>Registrar movimiento</h4><span class="sub">Las salidas descuentan solas por <b>FEFO</b>: primero el lote que vence antes.</span></div>
      <form id="fm" class="form-grid">
        <div class="span2"><label>Producto</label><select id="mp" required><option value="">— Elige un producto —</option>${[...S.prods].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")).map(p => `<option value="${p.id}">${esc(p.nombre)} (${fmt(p.cantidad)} ${esc(p.unidad)})</option>`).join("")}</select></div>
        <div><label>Tipo</label><select id="mt"><option value="entrada">Entrada (nuevo lote)</option><option value="salida">Salida (venta / consumo)</option>${rol() !== "operario" ? '<option value="ajuste">Ajuste (conteo de lote)</option>' : ""}</select></div>
        <div><label id="mcl">Cantidad</label><input id="mc" type="number" step="any" min="0" required></div>
        <div class="dyn" id="mx"></div>
        <div class="span2"><label>Motivo <span class="muted">(opcional)</span></label><input id="mm" maxlength="200" placeholder="Compra, venta, merma, conteo..."></div>
        <div class="form-actions"><button class="btn" type="submit">${ico("ok")} Registrar</button></div>
      </form><div id="mhint"></div><div id="me" class="alert" hidden></div></div>
    ${bajos.length ? `<div class="card flush"><div class="card-h"><h4><span class="h-ico">${ico("perdidas")}</span>Productos con stock bajo</h4></div><div class="table-wrap"><table><thead><tr><th>Producto</th><th>Proveedor</th><th class="num">Stock actual</th><th class="num">Mínimo</th><th></th></tr></thead><tbody>
      ${bajos.map(p => `<tr><td><b>${esc(p.nombre)}</b></td><td>${esc(p.proveedor || "—")}</td><td class="num"><span class="tag t-red">${fmt(p.cantidad)} ${esc(p.unidad)}</span></td><td class="num">${fmt(p.stockMinimo)} ${esc(p.unidad)}</td><td class="num"><button class="btn-soft btn-sm" data-rep="${p.id}">Registrar entrada</button></td></tr>`).join("")}</tbody></table></div></div>` : ""}
    <div class="filtros">${buscador("bm", "Buscar por producto, lote, documento o motivo...", S.qm || "")}<div class="filtros" id="chips">${chips([["todos", "Todos"], ["entrada", "Entradas"], ["salida", "Salidas"], ["ajuste", "Ajustes"]], S.tm || "todos")}</div></div>
    <div class="card flush"><div class="card-h"><h4 id="mTit"></h4></div><div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Documento</th><th>Producto</th><th>Tipo</th><th>Lote</th><th class="num">Cantidad</th><th class="num">Stock</th><th>Motivo</th><th>Usuario</th></tr></thead><tbody id="mBody"></tbody></table></div></div>`;

  const hist = () => {
    const q = (S.qm || "").trim().toLowerCase(), t = S.tm || "todos";
    const f = M.filter(m => (t === "todos" || m.tipo === t) && (!q || [m.producto, m.motivo, m.lote, m.documento].some(x => (x || "").toLowerCase().includes(q))));
    $("mTit").textContent = `Historial (${f.length})`;
    $("mBody").innerHTML = f.map(m => { const [c, l] = TIPO_MOV[m.tipo], u = esc(m.unidad || "");
      return `<tr><td class="mono">${m.fecha}</td><td><span class="doc-tag">${esc(m.documento || "—")}</span></td><td><b>${esc(m.producto)}</b></td><td><span class="tag ${c}">${l}</span></td><td>${m.lote ? `<span class="lote-code">${esc(m.lote)}</span>` : "—"}</td>
        <td class="num">${m.tipo === "entrada" ? "+" : m.tipo === "salida" ? "−" : "±"}${fmt(m.cantidad)} ${u}</td><td class="num">${fmt(m.anterior)} → <b>${fmt(m.nuevo)}</b></td><td>${esc(m.motivo || "—")}</td><td>${esc(m.usuario || "—")}</td></tr>`; }).join("")
      || `<tr><td colspan="9">${vacio("Aún no hay movimientos.", "movimientos")}</td></tr>`;
  };
  hist();
  $("bm").oninput = ev => { S.qm = ev.target.value; hist(); };
  $("chips").onclick = ev => { const b = ev.target.closest("[data-k]"); if (!b) return; S.tm = b.dataset.k; $("chips").querySelectorAll(".chip").forEach(x => x.classList.toggle("on", x.dataset.k === S.tm)); hist(); };

  // campos que cambian según el tipo de movimiento
  const prodSel = () => S.prods.find(x => x.id == $("mp").value);
  const campos = () => {
    const p = prodSel(), t = $("mt").value;
    $("mcl").textContent = t === "ajuste" ? "Nuevo stock del lote" : "Cantidad";
    let h = "";
    if (t === "entrada") h = `<div><label>Lote <span class="muted">(opcional)</span></label><input id="ml" maxlength="40" placeholder="Automático"></div>
      <div><label>Vence *</label><input id="mv" type="date" min="${hoyISO()}" required></div>
      <div><label>Costo unitario</label><input id="mk" type="number" step="any" min="0" placeholder="${p ? p.precio : "0.00"}"></div>`;
    else if (t === "ajuste") { const ls = S.lotes.filter(l => p && l.productoId === p.id);
      h = `<div class="span2"><label>Lote a ajustar</label><select id="ml" required>${ls.length !== 1 ? '<option value="">— Elige el lote —</option>' : ""}${ls.map(l => `<option value="${l.id}">${esc(l.codigo)} · vence ${fechaCorta(l.vence)} · ${fmt(l.cantidad)} ${esc(l.unidad)}</option>`).join("")}</select></div>`; }
    $("mx").innerHTML = h;
    ["ml", "mv", "mk"].forEach(i => $(i) && ($(i).oninput = hint, $(i).onchange = hint));
    hint();
  };
  // vista previa de lo que va a pasar (en salidas, el reparto FEFO por lote)
  const hint = () => {
    const p = prodSel(), t = $("mt").value, c = Number($("mc").value), hay = $("mc").value !== "", box = $("mhint");
    if (!p) { box.innerHTML = ""; return; }
    const stock = Number(p.cantidad), u = esc(p.unidad);
    const ls = lotesFefo().filter(l => l.productoId === p.id), vivos = ls.filter(l => l.d >= 0), venc = ls.filter(l => l.d < 0).reduce((a, l) => a + l.cantidad, 0);
    let h = `Stock actual: <b>${fmt(stock)} ${u}</b> en ${ls.length} lote(s)`, clase = "";
    if (t === "salida") {
      const disp = vivos.reduce((a, l) => a + l.cantidad, 0);
      if (hay && c > 0) {
        if (c > disp + 1e-9) { clase = "warn"; h = `Stock disponible sin vencer: <b>${fmt(disp)} ${u}</b>` + (venc ? ` (${fmt(venc)} ${u} vencido(s) no se pueden vender)` : "") + `. No alcanza para ${fmt(c)}.`; }
        else { let falta = c; const rep = []; for (const l of vivos) { if (falta <= 1e-9) break; const x = Math.min(falta, l.cantidad); rep.push(`<li><span class="fefo-badge ${l.ord === 1 ? "first" : ""}">${l.ord}</span> <span class="lote-code">${esc(l.codigo)}</span> vence ${fechaCorta(l.vence)} → <b>−${fmt(x)} ${u}</b></li>`); falta -= x; }
          clase = "fefo"; h = `<b>FEFO</b> · se descontará así y quedarán <b>${fmt(stock - c)} ${u}</b>:<ul>${rep.join("")}</ul>`; }
      } else if (vivos[0]) { clase = "fefo"; h = `<b>FEFO</b> · saldrá primero el lote <span class="lote-code">${esc(vivos[0].codigo)}</span> (vence ${fechaCorta(vivos[0].vence)}, ${fmt(vivos[0].cantidad)} ${u}).`; }
      else if (venc) { clase = "warn"; h = `Solo hay stock vencido (${fmt(venc)} ${u}). Dalo de baja en Inventario → Por lote.`; }
    } else if (t === "entrada") {
      if (hay) h += ` → quedará en <b>${fmt(stock + c)} ${u}</b>` + (Number(p.stockMinimo) > 0 && stock + c <= Number(p.stockMinimo) ? " (aún bajo el mínimo)" : "");
      h += `. Entra como un lote nuevo con su propio vencimiento.`;
    } else if (hay) {
      const l = S.lotes.find(x => x.id == $("ml")?.value);
      h = l ? `Lote <span class="lote-code">${esc(l.codigo)}</span>: ${fmt(l.cantidad)} → <b>${fmt(c)} ${u}</b> (${c - l.cantidad >= 0 ? "+" : ""}${fmt(c - l.cantidad)}).` : h;
    }
    box.innerHTML = `<div class="hint-box ${clase}">${h}</div>`;
  };
  ["mp", "mt"].forEach(i => { $(i).onchange = campos; });
  $("mc").oninput = hint;
  campos();
  $("main").querySelectorAll("[data-rep]").forEach(b => b.onclick = () => { $("mp").value = b.dataset.rep; $("mt").value = "entrada"; campos(); $("mc").focus(); scrollTo({ top: 0, behavior: "smooth" }); });
  $("fm").onsubmit = async ev => {
    ev.preventDefault(); $("me").hidden = true;
    const t = $("mt").value, body = { productoId: $("mp").value, tipo: t, cantidad: $("mc").value, motivo: $("mm").value };
    if (t === "entrada") Object.assign(body, { lote: $("ml").value, vence: $("mv").value, costo: $("mk").value });
    if (t === "ajuste") body.loteId = $("ml").value;
    try {
      const r = await api("/api/movimientos", { method: "POST", body: JSON.stringify(body) });
      const det = r.detalle.map(d => `${esc(d.lote)} (${fmt(d.cantidad)})`).join(" → ");
      await refrescar();
      toast(`<b>${esc(r.documento)}</b> registrado · stock: ${fmt(r.stock)}<br><small>${t === "salida" ? "FEFO: " : "Lote: "}${det}</small>`, "ok"); pintar();
    } catch (e) { $("me").textContent = e.message; $("me").hidden = false; }
  };
}

// ---- KARDEX valorizado (por producto o general) con descarga a Excel ----
async function kardex() {
  const K = S.kx;
  if (K.pid === undefined) {   // primera vez: se abre con el producto que se movió por última vez
    K.pid = "";
    try { const M = await api("/api/movimientos"); if (M[0]?.productoId) K.pid = String(M[0].productoId); } catch (e) {}
    if (S.vista !== "kardex") return;
  }
  const lista = [...S.prods].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  const rangos = [["todo", "Todo el historial", "", ""], ["hoy", "Hoy", hoyISO(), hoyISO()], ["7", "Últimos 7 días", sumaDias(-6), hoyISO()], ["30", "Últimos 30 días", sumaDias(-29), hoyISO()], ["mes", "Este mes", hoyISO().slice(0, 8) + "01", hoyISO()]];
  $("main").innerHTML = `
    <div class="card"><div class="kx-bar">
      <div><label>Producto</label><select id="kp"><option value="">Todos los productos (kardex general)</option>${lista.map(p => `<option value="${p.id}" ${K.pid == p.id ? "selected" : ""}>${esc(p.nombre)}</option>`).join("")}</select></div>
      <div><label>Desde</label><input id="kd" type="date" value="${K.desde}"></div>
      <div><label>Hasta</label><input id="kh" type="date" value="${K.hasta}"></div>
      <button class="btn-excel" id="kx">${ico("descargar")} Descargar Excel</button></div>
      <div class="kx-rapidos" id="kr"></div></div>
    <div class="grid4" id="kkpi"></div>
    <div id="klotes"></div>
    <div class="card flush"><div class="card-h"><h4 id="kTit"><span class="h-ico">${ico("kardex")}</span>Kardex</h4><span class="sub">Valorizado a costo de cada lote · salidas por FEFO</span></div><div id="kTabla"><div class="skeleton" style="margin:0 22px 22px"></div></div></div>`;
  const pintarRangos = () => { $("kr").innerHTML = rangos.map(([k, t, d, h]) => `<button class="chip ${K.desde === d && K.hasta === h ? "on" : ""}" data-r="${k}">${t}</button>`).join(""); };
  let ultima = 0;
  const cargarK = async () => {
    const id = ++ultima, qs = new URLSearchParams({ productoId: K.pid, desde: K.desde, hasta: K.hasta });
    pintarRangos();
    try {
      const k = await api("/api/kardex?" + qs);
      if (id !== ultima || S.vista !== "kardex") return;
      tablaKardex(k);
    } catch (e) { $("kTabla").innerHTML = vacio(esc(e.message), "kardex"); }
  };
  $("kp").onchange = e => { K.pid = e.target.value; cargarK(); };
  $("kd").onchange = e => { K.desde = e.target.value; cargarK(); };
  $("kh").onchange = e => { K.hasta = e.target.value; cargarK(); };
  $("kr").onclick = e => { const b = e.target.closest("[data-r]"); if (!b) return; const [, , d, h] = rangos.find(r => r[0] === b.dataset.r); K.desde = d; K.hasta = h; $("kd").value = d; $("kh").value = h; cargarK(); };
  $("kx").onclick = () => descargarKardex($("kx"));
  cargarK();
}
function tablaKardex(k) {
  const uno = k.modo === "producto", u = uno ? esc(k.producto.unidad || "") : "";
  $("kTit").innerHTML = `<span class="h-ico">${ico("kardex")}</span>${uno ? `Kardex de ${esc(k.producto.nombre)}` : "Kardex general"} <span class="tag t-gray nodot">${k.filas.length} movimiento(s)</span>`;
  const q = (n, un) => `${fmt(n)}${un ? " " + un : ""}`;
  $("kkpi").innerHTML = [
    { t: "Saldo inicial", v: soles(k.inicial.total), sub: uno ? q(k.inicial.cant, u) : "Valor al inicio del periodo", i: "inventario", tono: "blue" },
    { t: "Entradas", v: soles(k.totales.entradas.total), sub: uno ? q(k.totales.entradas.cant, u) : "Valor ingresado", i: "entrada" },
    { t: "Salidas", v: soles(k.totales.salidas.total), sub: uno ? q(k.totales.salidas.cant, u) : "Valor retirado", i: "salida", tono: "red" },
    { t: "Saldo final", v: soles(k.final.total), sub: uno ? q(k.final.cant, u) : "Valor del inventario", i: "dinero" },
  ].map(kpi).join("");
  // Stock actual por lote, en el orden en que va a salir (FEFO), con el costo de cada lote
  const KL = $("klotes");
  if (uno) {
    const ls = lotesFefo().filter(l => l.productoId === k.producto.id), tot = ls.reduce((a, l) => a + l.cantidad, 0), val = ls.reduce((a, l) => a + l.cantidad * l.costo, 0);
    KL.innerHTML = ls.length ? `<div class="card flush kx-lotes"><div class="card-h"><h4><span class="h-ico">${ico("lotes")}</span>Stock por lote · orden de salida FEFO</h4><span class="sub">${ls.length} lote(s) · ${fmt(tot)} ${u} · ${soles(val)}</span></div>
      <div class="kx-lotes-fila">${ls.map((l, i) => `<div class="kx-lote ${l.d < 0 ? "venc" : i === 0 ? "first" : ""}">
        <div class="kx-lote-top"><span class="fefo-badge ${l.ord === 1 ? "first" : l.d < 0 ? "baja" : ""}">${l.d < 0 ? "Vencido" : l.ord + "°"}</span><span class="lote-code">${esc(l.codigo)}</span></div>
        <div class="kx-lote-cu">${soles(l.costo)} <small>c/u</small></div>
        <div class="kx-lote-det"><b>${fmt(l.cantidad)} ${u}</b> · ${soles(l.cantidad * l.costo)}</div>
        <div class="kx-lote-bar"><span style="width:${tot ? l.cantidad / tot * 100 : 0}%"></span></div>
        <small class="muted">Vence ${fechaCorta(l.vence)} · ${cuando(l.d)}</small></div>`).join('<span class="kx-flecha">→</span>')}</div></div>` : "";
  } else KL.innerHTML = "";
  if (!k.filas.length && !(uno && k.inicial.cant)) { $("kTabla").innerHTML = vacio("No hay movimientos en este periodo.", "kardex"); return; }
  const c3 = (b, cl) => b ? `<td class="num ${cl}">${fmt(b.cant)}</td><td class="num ${cl}">${soles(b.cu)}</td><td class="num ${cl}">${soles(b.total)}</td>` : `<td class="${cl}"></td><td class="${cl}"></td><td class="${cl}"></td>`;
  const sub = ["Cant.", "C. unit.", "Total"];
  $("kTabla").innerHTML = `<div class="kx-scroll table-wrap"><table class="kx-table"><thead>
    <tr><th rowspan="2">Fecha</th><th rowspan="2">Documento</th>${uno ? "" : '<th rowspan="2">Producto</th>'}<th rowspan="2">Lote</th><th rowspan="2">Vence</th><th rowspan="2">Detalle</th><th colspan="3" class="g-ent">Entradas</th><th colspan="3" class="g-sal">Salidas</th><th colspan="3" class="g-sdo">Saldo</th></tr>
    <tr>${[0, 1, 2].map(() => sub.map(s => `<th class="num">${s}</th>`).join("")).join("")}</tr></thead><tbody>
    ${uno ? `<tr class="ini"><td colspan="${uno ? 5 : 6}">Saldo inicial del periodo</td><td colspan="6"></td><td class="num">${fmt(k.inicial.cant)}</td><td class="num">${soles(k.inicial.cant ? k.inicial.total / k.inicial.cant : 0)}</td><td class="num">${soles(k.inicial.total)}</td></tr>` : ""}
    ${k.filas.map(m => `<tr><td class="mono">${fechaCorta(m.dia)}<br><small class="muted">${m.hora}</small></td><td><span class="doc-tag">${esc(m.documento)}</span></td>${uno ? "" : `<td><b>${esc(m.producto)}</b></td>`}
      <td>${m.lote !== "—" ? `<span class="lote-code">${esc(m.lote)}</span>` : "—"}</td><td>${m.vence ? fechaCorta(m.vence) : "—"}</td><td>${esc(m.detalle)}<br><small class="muted">${esc(m.usuario)}</small></td>
      ${c3(m.entrada, "e")}${c3(m.salida, "s")}<td class="num sd">${fmt(m.saldo.cant)}</td><td class="num sd">${soles(m.saldo.cu)}</td><td class="num sd">${soles(m.saldo.total)}</td></tr>`).join("")}
    </tbody><tfoot><tr><td colspan="${uno ? 5 : 6}" class="num">TOTALES DEL PERIODO</td><td class="num">${uno ? fmt(k.totales.entradas.cant) : ""}</td><td></td><td class="num">${soles(k.totales.entradas.total)}</td><td class="num">${uno ? fmt(k.totales.salidas.cant) : ""}</td><td></td><td class="num">${soles(k.totales.salidas.total)}</td><td class="num">${uno ? fmt(k.final.cant) : ""}</td><td></td><td class="num">${soles(k.final.total)}</td></tr></tfoot></table></div>`;
  const sc = $("kTabla").querySelector(".kx-scroll"); sc.scrollTop = sc.scrollHeight;   // se abre en lo más reciente
}
async function descargarKardex(btn) {
  const K = S.kx, html = btn.innerHTML;
  btn.disabled = true; btn.innerHTML = `${ico("reloj")} Generando...`;
  try {
    const qs = new URLSearchParams({ productoId: K.pid, desde: K.desde, hasta: K.hasta });
    const r = await fetch("/api/kardex/excel?" + qs, { headers: { "x-usuario-id": S.user.id } });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "No se pudo generar el Excel");
    const blob = await r.blob(), nombre = /filename="([^"]+)"/.exec(r.headers.get("Content-Disposition") || "")?.[1] || "kardex.xlsx";
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast(`Excel descargado: <b>${esc(nombre)}</b>`, "ok");
  } catch (e) { error(e); }
  btn.disabled = false; btn.innerHTML = html;
}

// ---- PÉRDIDAS ----
async function perdidas() {
  cargando();
  let L; try { L = await api("/api/perdidas"); } catch (e) { $("main").innerHTML = `<div class="card">${vacio(esc(e.message))}</div>`; return; }
  const total = L.reduce((a, x) => a + Number(x.monto), 0);
  $("main").innerHTML = `<div class="grid4">${kpi({ t: "Pérdida total", v: soles(total), sub: `${L.length} registro(s)`, i: "perdidas", tono: "red" })}</div>
    <div class="card flush"><div class="card-h"><h4><span class="h-ico">${ico("perdidas")}</span>Productos y lotes dados de baja por vencimiento</h4></div>${L.length ? `<div class="table-wrap"><table><thead><tr><th>Producto</th><th class="num">Cantidad</th><th class="num">Monto perdido</th><th>Venció</th><th>Eliminado</th><th>Por</th></tr></thead><tbody>
    ${L.map(x => `<tr><td><b>${esc(x.nombre)}</b></td><td class="num">${fmt(x.cantidad)} ${esc(x.unidad)}</td><td class="num">${soles(x.monto)}</td><td>${fechaCorta(x.vence)}</td><td>${fechaCorta(x.eliminado)}</td><td>${esc(x.usuario || "—")}</td></tr>`).join("")}</tbody></table></div>` : vacio("Aún no hay pérdidas registradas.", "perdidas")}</div>`;
}

// ---- REPORTES ----
function reportes() {
  const f = S.filtro === "todos" ? S.prods : S.prods.filter(p => estado(p) === S.filtro), valores = valorProductos();
  $("main").innerHTML = `<div class="card"><div class="reporte-cab"><div><h4>Reporte de inventario</h4><span class="muted">${new Date().toLocaleDateString("es-PE")}</span></div>
    <div class="reporte-botones no-print">${chips([["todos", "Todos"], ["rojo", "Vencidos"], ["amarillo", "Por vencer"]], S.filtro)}<button class="btn" id="imp">${ico("imprimir")} Imprimir</button></div></div>
    <div class="reporte-resumen">${f.length} producto(s) · Valor: <b>${soles(f.reduce((a, p) => a + (valores.get(p.id) ?? p.cantidad * p.precio), 0))}</b></div>
    <div class="table-wrap"><table><thead><tr><th>Producto</th><th>Categoría</th><th>Proveedor</th><th class="num">Cantidad</th><th class="num">Precio</th><th>Vence</th><th>Estado</th></tr></thead><tbody>
    ${f.map(p => `<tr><td><b>${esc(p.nombre)}</b></td><td>${esc(p.categoria)}</td><td>${esc(p.proveedor || "—")}</td><td class="num">${fmt(p.cantidad)} ${esc(p.unidad)}</td><td class="num">${soles(p.precio)}</td><td>${fechaCorta(p.vence)}</td><td><span class="tag ${TAG[estado(p)][0]}">${TAG[estado(p)][1]}</span></td></tr>`).join("")}</tbody></table></div></div>`;
  $("imp").onclick = () => print();
  $("main").querySelectorAll("[data-k]").forEach(b => b.onclick = () => { S.filtro = b.dataset.k; reportes(); });
}

// ---- Utilidad para acciones con aviso de error ----
async function accion(fn) { try { await fn(); await cargar(); pintar(); } catch (e) { error(e); } }
const val = id => $(id).value.trim();

// ---- PROVEEDORES ----
const filaProv = x => `<tr><td><div class="cell-prod"><span class="cat-ico">${ico("proveedores")}</span><div><b>${esc(x.nombre)}</b></div></div></td><td class="mono">${esc(x.ruc || "—")}</td><td>${esc(x.telefono || "—")}</td><td>${esc(x.correo || "—")}</td><td class="num">${x.productos}</td><td class="num" style="white-space:nowrap"><button class="btn-soft btn-sm" data-e="${x.id}">${ico("editar")} Editar</button> ${esAdmin() ? `<button class="btn-danger btn-sm" data-d="${x.id}">${ico("borrar")}</button>` : ""}</td></tr>`;
// Busca por nombre o por RUC (sin distinguir mayúsculas ni tildes)
const sinTildes = t => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const filtrarProvs = q => { const t = sinTildes(q.trim()); return t ? S.provs.filter(x => sinTildes(x.nombre).includes(t) || String(x.ruc || "").includes(t)) : S.provs; };
function proveedores() {
  $("main").innerHTML = `<div class="card form-card" id="fpCard"><div class="card-h"><h4 id="fpTit"><span class="h-ico">${ico("plus")}</span>Agregar proveedor</h4></div><form id="fp" class="form-linea">
    <div><label>Nombre</label><input id="pn" required></div><div><label>RUC</label><input id="pr" required inputmode="numeric" maxlength="11" pattern="\\d{11}" title="11 dígitos numéricos" placeholder="20123456789"></div><div><label>Teléfono</label><input id="pt"></div><div><label>Correo</label><input id="pc" type="email"></div>
    <button class="btn" id="pg" style="flex:0 0 auto">Guardar</button><button type="button" class="btn-ghost" id="pcan" hidden style="flex:0 0 auto">Cancelar</button></form></div>
    <div class="filtros">${buscador("bp", "Buscar proveedor por RUC o nombre...", S.qp || "")}</div>
    <div class="card flush"><div class="card-h"><h4 id="provTit"></h4></div><div class="table-wrap"><table><thead><tr><th>Nombre</th><th>RUC</th><th>Teléfono</th><th>Correo</th><th class="num">Productos</th><th></th></tr></thead><tbody id="provBody"></tbody></table></div>
    ${esAdmin() ? "" : '<p class="muted" style="padding:14px 22px">Solo el administrador puede eliminar proveedores.</p>'}</div>`;
  let editId = null;
  const modo = x => {
    editId = x ? x.id : null;
    $("fpTit").innerHTML = `<span class="h-ico">${ico(x ? "editar" : "plus")}</span>${x ? "Editar proveedor" : "Agregar proveedor"}`;
    $("fpCard").classList.toggle("editando", !!x);
    $("pg").textContent = x ? "Actualizar" : "Guardar";
    $("pcan").hidden = !x;
    $("pn").value = x?.nombre || ""; $("pr").value = x?.ruc || ""; $("pt").value = x?.telefono || ""; $("pc").value = x?.correo || "";
    if (x) { window.scrollTo({ top: 0, behavior: "smooth" }); $("pn").focus(); }
  };
  const lista = () => {
    const f = filtrarProvs(S.qp || "");
    $("provTit").textContent = S.qp && S.qp.trim() ? `Proveedores (${f.length} de ${S.provs.length})` : `Proveedores (${S.provs.length})`;
    $("provBody").innerHTML = f.map(filaProv).join("") || `<tr><td colspan="6">${vacio("No se encontraron proveedores.", "proveedores")}</td></tr>`;
    $("provBody").querySelectorAll("[data-e]").forEach(b => b.onclick = () => modo(S.provs.find(v => v.id == b.dataset.e)));
    $("provBody").querySelectorAll("[data-d]").forEach(b => b.onclick = async () => {
      const x = S.provs.find(v => v.id == b.dataset.d);
      if (await confirmar({ titulo: `¿Eliminar a "${x.nombre}"?`, texto: x.productos ? `Sus ${x.productos} producto(s) quedarán sin proveedor.` : "", boton: "Eliminar" })) accion(() => api("/api/proveedores/" + x.id, { method: "DELETE" }));
    });
  };
  lista();
  $("pcan").onclick = () => modo(null);
  $("bp").oninput = ev => { S.qp = ev.target.value; lista(); };
  $("pr").oninput = ev => { ev.target.value = ev.target.value.replace(/\D/g, "").slice(0, 11); };
  $("fp").onsubmit = e => {
    e.preventDefault();
    if (!/^\d{11}$/.test(val("pr"))) return toast("El RUC debe tener 11 dígitos numéricos");
    const body = JSON.stringify({ nombre: val("pn"), ruc: val("pr"), telefono: val("pt"), correo: val("pc") });
    accion(() => editId ? api("/api/proveedores/" + editId, { method: "PUT", body }) : api("/api/proveedores", { method: "POST", body }));
  };
}

// ---- CATEGORÍAS (solo administrador) ----
function categorias() {
  $("main").innerHTML = `<div class="card form-card"><div class="card-h"><h4><span class="h-ico">${ico("plus")}</span>Agregar categoría</h4></div><form id="fk" class="form-linea">
    <div><label>Nombre</label><input id="kn" placeholder="Ej: Carnes, Limpieza, Frutas..." required></div><button class="btn" style="flex:0 0 auto">Guardar</button></form></div>
    <div class="card flush"><div class="card-h"><h4>Categorías (${S.cats.length})</h4></div><div class="table-wrap"><table><thead><tr><th>Categoría</th><th class="num">Productos</th><th></th></tr></thead><tbody>
    ${S.cats.map(x => `<tr><td><div class="cell-prod"><span class="cat-ico">${icoCat(x.nombre)}</span><b>${esc(x.nombre)}</b></div></td><td class="num">${x.productos}</td><td class="num"><button class="btn-danger btn-sm" data-d="${x.id}">${ico("borrar")} Eliminar</button></td></tr>`).join("")}</tbody></table></div></div>`;
  $("fk").onsubmit = e => { e.preventDefault(); accion(() => api("/api/categorias", { method: "POST", body: JSON.stringify({ nombre: val("kn") }) })); };
  $("main").querySelectorAll("[data-d]").forEach(b => b.onclick = async () => { if (await confirmar({ titulo: "¿Eliminar esta categoría?", boton: "Eliminar" })) accion(() => api("/api/categorias/" + b.dataset.d, { method: "DELETE" })); });
}

// ---- USUARIOS (solo administrador) ----
async function usuarios() {
  cargando();
  const U = await api("/api/usuarios");
  $("main").innerHTML = `<div class="card form-card"><div class="card-h"><h4><span class="h-ico">${ico("plus")}</span>Crear usuario</h4></div><form id="fu" class="form-linea">
    <div><label>Nombre</label><input id="un" required></div><div><label>Correo</label><input id="uc" type="email" required></div>
    <div><label>Contraseña</label><input id="up" type="password" minlength="6" required></div>
    <div><label>Cargo</label><select id="ur"><option>Jefe de almacén</option><option>Operario</option><option>Administrador</option></select></div>
    <button class="btn" style="flex:0 0 auto">Crear</button></form></div>
    <div class="card flush"><div class="card-h"><h4>Usuarios (${U.length})</h4></div><div class="table-wrap"><table><thead><tr><th>Nombre</th><th>Correo</th><th>Cargo</th><th>Creado</th><th></th></tr></thead><tbody>
    ${U.map(x => `<tr><td><div class="cell-prod"><span class="avatar" style="width:34px;height:34px">${esc(x.nombre[0].toUpperCase())}</span><b>${esc(x.nombre)}</b></div></td><td>${esc(x.correo)}</td><td><span class="tag t-blue">${esc(x.cargo)}</span></td><td>${fechaCorta(x.creado)}</td><td class="num">${x.id === S.user.id ? '<span class="muted">(tú)</span>' : `<button class="btn-danger btn-sm" data-d="${x.id}">${ico("borrar")} Eliminar</button>`}</td></tr>`).join("")}</tbody></table></div></div>`;
  $("fu").onsubmit = async e => { e.preventDefault(); try { await api("/api/usuarios", { method: "POST", body: JSON.stringify({ nombre: val("un"), correo: val("uc"), clave: $("up").value, cargo: $("ur").value }) }); toast("Usuario creado", "ok"); usuarios(); } catch (er) { error(er); } };
  $("main").querySelectorAll("[data-d]").forEach(b => b.onclick = async () => { if (!await confirmar({ titulo: "¿Eliminar este usuario?", boton: "Eliminar" })) return; try { await api("/api/usuarios/" + b.dataset.d, { method: "DELETE" }); usuarios(); } catch (er) { error(er); } });
}

// ---- PERFIL ----
function perfil() {
  const u = S.user;
  $("main").innerHTML = `<div class="card"><div class="perfil"><div class="perfil-avatar">${esc(u.nombre[0].toUpperCase())}</div>
    <div class="perfil-datos"><h4>${esc(u.nombre)}</h4><p>${esc(u.correo)}</p><span class="tag t-blue">${esc(u.cargo)}</span></div>
    <div class="perfil-permisos"><b>Lo que puedes hacer</b><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">${PERMISOS[rol()].map(p => `<span class="perm-chip">${ico("ok")} ${p}</span>`).join("")}</div></div></div></div>
    <div class="card form-card"><div class="card-h"><h4><span class="h-ico">${ico("candado")}</span>Cambiar contraseña</h4></div><form id="fc2" class="form-linea">
      <div><label>Contraseña actual</label><input id="ca" type="password" required></div><div><label>Nueva (mín. 6)</label><input id="cn" type="password" minlength="6" required></div>
      <div><label>Repetir nueva</label><input id="cr" type="password" required></div><button class="btn" style="flex:0 0 auto">Actualizar</button></form><div id="cm" class="alert" hidden></div></div>`;
  $("fc2").onsubmit = async e => { e.preventDefault(); const m = $("cm"); m.hidden = false; m.classList.remove("ok");
    if ($("cn").value !== $("cr").value) { m.textContent = "Las contraseñas nuevas no coinciden"; return; }
    try { await api("/api/perfil/clave", { method: "POST", body: JSON.stringify({ actual: $("ca").value, nueva: $("cn").value }) }); m.textContent = "Contraseña actualizada"; m.classList.add("ok"); e.target.reset(); }
    catch (er) { m.textContent = er.message; } };
}

// ---- NOTIFICACIONES (campana + aviso al entrar) ----
const alertas = () => lotesFefo().filter(l => l.k !== "verde");
function campana() {
  const n = alertas().length + S.prods.filter(bajoStock).length, rojos = S.lotes.filter(l => dias(l) < 0).length;
  $("bellN").textContent = n; $("bellN").hidden = !n; $("bell").classList.toggle("pulso", rojos > 0);
  if (!$("notifPanel").hidden) panel();
}
function panel() {
  const A = alertas(), B = S.prods.filter(bajoStock);
  $("notifPanel").innerHTML = `<h5>Notificaciones (${A.length + B.length})</h5>` + (A.map(l => `<div class="n-item" data-k="${l.k}"><span class="n-ico ${l.k === "rojo" ? "t-red" : "t-warn"}">${ico(l.k === "rojo" ? "alerta" : "reloj")}</span><div><b>${esc(l.producto)}</b><small>Lote ${esc(l.codigo)} · ${l.d < 0 ? "venció hace " + -l.d + " día(s)" : l.d === 0 ? "vence HOY" : "vence en " + l.d + " día(s)"} · ${fmt(l.cantidad)} ${esc(l.unidad)}</small></div></div>`).join("")
    + B.map(p => `<div class="n-item" data-m="1"><span class="n-ico t-warn">${ico("perdidas")}</span><div><b>${esc(p.nombre)}</b><small>Stock bajo: quedan ${fmt(p.cantidad)} ${esc(p.unidad)} (mínimo ${fmt(p.stockMinimo)})</small></div></div>`).join("")
    || vacio("Sin alertas", "ok"));
  $("notifPanel").querySelectorAll("[data-k]").forEach(e => e.onclick = () => { $("notifPanel").hidden = true; ir("inventario", e.dataset.k, "lotes"); });
  $("notifPanel").querySelectorAll("[data-m]").forEach(e => e.onclick = () => { $("notifPanel").hidden = true; ir("movimientos"); });
}
$("bell").onclick = ev => { ev.stopPropagation(); $("notifPanel").hidden = !$("notifPanel").hidden; if (!$("notifPanel").hidden) panel(); };
document.addEventListener("click", ev => { if (!$("notifPanel").contains(ev.target)) $("notifPanel").hidden = true; });
function avisoInicial() {
  const r = S.lotes.filter(l => dias(l) < 0).length, a = S.lotes.filter(l => { const d = dias(l); return d >= 0 && d <= 15; }).length, b = S.prods.filter(bajoStock).length;
  let t = 0; const poner = (m, tipo) => { setTimeout(() => toast(m, tipo), t); t += 700; };
  if (r) poner(`<b>${r} lote(s) ya vencido(s).</b> Revisa la campana.`, "");
  if (a) poner(`<b>${a} lote(s)</b> vencen en 15 días o menos.`, "amarillo");
  if (b) poner(`<b>${b} producto(s)</b> con stock por debajo del mínimo.`, "amarillo");
}
setInterval(async () => {   // refresco automático
  if (!S.user || document.hidden) return;
  try { await refrescar(); if (["dashboard", "inventario"].includes(S.vista) && !S.q) pintar(); } catch (e) {}
}, 30000);

// ---- tema claro / oscuro ----
function aplicarTema(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("tema", t); } catch (e) {}
  $("tema").innerHTML = ico(t === "dark" ? "sol" : "luna");
}
$("tema").onclick = () => aplicarTema(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
aplicarTema(document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));

// ---- menú móvil ----
const cerrarMenu = () => { $("sidebar").classList.remove("open"); $("scrim").classList.remove("show"); };
$("menuBtn").onclick = () => { $("sidebar").classList.toggle("open"); $("scrim").classList.toggle("show", $("sidebar").classList.contains("open")); };
$("scrim").onclick = cerrarMenu;

// ---- SESIÓN ----
async function entrar(u) {
  S.user = u; sessionStorage.setItem("u", JSON.stringify(u));
  $("login").hidden = true; $("app").hidden = false;
  $("uName").textContent = u.nombre; $("uRole").textContent = u.cargo; $("avatar").textContent = u.nombre[0].toUpperCase();
  try { await cargar(); } catch (e) { toast("No se pudo leer la base de datos: " + esc(e.message)); }
  ir("dashboard"); avisoInicial();
}
$("loginForm").onsubmit = async ev => {
  ev.preventDefault(); $("loginError").hidden = true;
  try { const d = await api("/api/login", { method: "POST", body: JSON.stringify({ correo: $("email").value.trim(), clave: $("password").value }) }); entrar(d.usuario); }
  catch (e) { $("loginError").textContent = e.message; $("loginError").hidden = false; }
};
$("verClave").onclick = () => { $("password").type = $("password").type === "password" ? "text" : "password"; };
document.querySelectorAll("[data-demo]").forEach(b => b.onclick = () => { const [c, p] = b.dataset.demo.split("|"); $("email").value = c; $("password").value = p; $("loginForm").requestSubmit(); });
$("logout").onclick = () => { sessionStorage.clear(); location.reload(); };
const guardado = sessionStorage.getItem("u"); if (guardado) entrar(JSON.parse(guardado));
