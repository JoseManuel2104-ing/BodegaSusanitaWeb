// Generador mínimo de archivos .xlsx (Excel) sin dependencias externas.
// Un .xlsx es un ZIP con XML; aquí se arma con el módulo "zlib" que ya trae Node.
//
// Uso:
//   const { construirXlsx } = require("./lib/xlsx");
//   const buffer = construirXlsx([{
//       nombre: "Kardex",
//       anchos: [12, 30, 14],                 // ancho de cada columna
//       congelar: 5,                          // inmoviliza las primeras 5 filas
//       combinar: ["A1:C1"],                  // celdas combinadas
//       autofiltro: "A5:C20",                 // filtros en la cabecera
//       filas: [ [ "texto", 12.5, new Date(), { v: "x", s: { b: true } }, { f: "SUM(B2:B3)", v: 25 } ] ]
//   }]);
//
// Estilo de una celda ({ v, s }): b (negrita), i (cursiva), tam, color, bg (hex sin #),
// borde (true | "total"), fmt (formato numérico), h (horizontal), v (vertical), wrap.

const zlib = require("zlib");

// ---------- ZIP ----------
const TABLA_CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        t[n] = c >>> 0;
    }
    return t;
})();
const crc32 = buf => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = TABLA_CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
};

function zip(archivos) {   // archivos: [{ ruta, datos: Buffer }]
    const ahora = new Date();
    const hora = (ahora.getHours() << 11) | (ahora.getMinutes() << 5) | (ahora.getSeconds() >> 1);
    const fecha = ((ahora.getFullYear() - 1980) << 9) | ((ahora.getMonth() + 1) << 5) | ahora.getDate();
    const partes = [], central = [];
    let pos = 0;
    for (const a of archivos) {
        const nombre = Buffer.from(a.ruta, "utf8"), crudo = a.datos, comp = zlib.deflateRawSync(crudo), crc = crc32(crudo);
        const cab = Buffer.alloc(30);
        cab.writeUInt32LE(0x04034b50, 0); cab.writeUInt16LE(20, 4); cab.writeUInt16LE(0x0800, 6); cab.writeUInt16LE(8, 8);
        cab.writeUInt16LE(hora, 10); cab.writeUInt16LE(fecha, 12); cab.writeUInt32LE(crc, 14);
        cab.writeUInt32LE(comp.length, 18); cab.writeUInt32LE(crudo.length, 22); cab.writeUInt16LE(nombre.length, 26); cab.writeUInt16LE(0, 28);
        partes.push(cab, nombre, comp);
        const ce = Buffer.alloc(46);
        ce.writeUInt32LE(0x02014b50, 0); ce.writeUInt16LE(20, 4); ce.writeUInt16LE(20, 6); ce.writeUInt16LE(0x0800, 8); ce.writeUInt16LE(8, 10);
        ce.writeUInt16LE(hora, 12); ce.writeUInt16LE(fecha, 14); ce.writeUInt32LE(crc, 16);
        ce.writeUInt32LE(comp.length, 20); ce.writeUInt32LE(crudo.length, 24); ce.writeUInt16LE(nombre.length, 28);
        ce.writeUInt32LE(pos, 42);
        central.push(ce, nombre);
        pos += 30 + nombre.length + comp.length;
    }
    const tamCentral = central.reduce((s, b) => s + b.length, 0);
    const fin = Buffer.alloc(22);
    fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(archivos.length, 8); fin.writeUInt16LE(archivos.length, 10);
    fin.writeUInt32LE(tamCentral, 12); fin.writeUInt32LE(pos, 16);
    return Buffer.concat([...partes, ...central, fin]);
}

// ---------- utilidades XML ----------
const xml = s => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const columna = n => { let s = ""; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
const serial = d => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(1899, 11, 30)) / 864e5);

const FORMATOS = { General: 0, "0": 1, "0.00": 2, "#,##0": 3, "#,##0.00": 4 };

// ---------- registro de estilos (se deduplican solos) ----------
function Estilos() {
    const fuentes = ['<font><sz val="11"/><color rgb="FF1E293B"/><name val="Calibri"/><family val="2"/></font>'];
    const rellenos = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
    const bordes = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
    const formatos = [];   // formatos personalizados (id desde 164)
    const xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
    const memo = new Map([["{}", 0]]);
    const idx = (lista, x) => { let i = lista.indexOf(x); if (i < 0) { lista.push(x); i = lista.length - 1; } return i; };

    const obtener = s => {
        if (!s) return 0;
        const clave = JSON.stringify(s);
        if (memo.has(clave)) return memo.get(clave);
        const f = `<font>${s.b ? "<b/>" : ""}${s.i ? "<i/>" : ""}<sz val="${s.tam || 11}"/><color rgb="FF${s.color || "1E293B"}"/><name val="Calibri"/><family val="2"/></font>`;
        const r = s.bg ? `<fill><patternFill patternType="solid"><fgColor rgb="FF${s.bg}"/><bgColor indexed="64"/></patternFill></fill>` : null;
        const lado = (n, st, col) => `<${n} style="${st}"><color rgb="FF${col}"/></${n}>`;
        const b = s.borde ? `<border>${lado("left", "thin", "D9DEE7")}${lado("right", "thin", "D9DEE7")}${s.borde === "total" ? lado("top", "thin", "334155") : lado("top", "thin", "D9DEE7")}${lado("bottom", "thin", "D9DEE7")}<diagonal/></border>` : null;
        let nf = 0;
        if (s.fmt) {
            if (s.fmt in FORMATOS) nf = FORMATOS[s.fmt];
            else nf = 164 + idx(formatos, s.fmt);
        }
        const al = s.h || s.v || s.wrap ? `<alignment${s.h ? ` horizontal="${s.h}"` : ""} vertical="${s.v || "center"}"${s.wrap ? ' wrapText="1"' : ""}/>` : "";
        const fi = idx(fuentes, f), ri = r ? idx(rellenos, r) : 0, bi = b ? idx(bordes, b) : 0;
        const xf = `<xf numFmtId="${nf}" fontId="${fi}" fillId="${ri}" borderId="${bi}" xfId="0" applyFont="1"${nf ? ' applyNumberFormat="1"' : ""}${ri ? ' applyFill="1"' : ""}${bi ? ' applyBorder="1"' : ""}${al ? ' applyAlignment="1">' + al + "</xf>" : "/>"}`;
        xfs.push(xf);
        memo.set(clave, xfs.length - 1);
        return xfs.length - 1;
    };
    const aXml = () => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${formatos.length ? `<numFmts count="${formatos.length}">${formatos.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${xml(f)}"/>`).join("")}</numFmts>` : ""}<fonts count="${fuentes.length}">${fuentes.join("")}</fonts><fills count="${rellenos.length}">${rellenos.join("")}</fills><borders count="${bordes.length}">${bordes.join("")}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    return { obtener, aXml };
}

// ---------- hojas ----------
function celdaXml(c, fila, col, estilos) {
    if (c === null || c === undefined || c === "") return "";
    let spec = c;
    if (typeof c !== "object" || c instanceof Date) spec = { v: c };
    const ref = columna(col) + (fila + 1);
    let v = spec.v, s = spec.s ? { ...spec.s } : {};
    if (v instanceof Date) { v = serial(v); if (!s.fmt) s.fmt = "dd/mm/yyyy"; if (!s.h) s.h = "center"; }
    const si = estilos.obtener(Object.keys(s).length ? s : null);
    const attr = si ? ` s="${si}"` : "";
    if (spec.f) return `<c r="${ref}"${attr}><f>${xml(spec.f)}</f>${v === undefined ? "" : `<v>${Number(v)}</v>`}</c>`;
    if (typeof v === "number" && Number.isFinite(v)) return `<c r="${ref}"${attr}><v>${v}</v></c>`;
    return `<c r="${ref}"${attr} t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
}

function hojaXml(h, estilos) {
    const filas = h.filas.map((fila, r) => {
        const alto = h.altos && h.altos[r] ? ` ht="${h.altos[r]}" customHeight="1"` : "";
        const celdas = fila.map((c, i) => celdaXml(c, r, i, estilos)).join("");
        return celdas || alto ? `<row r="${r + 1}"${alto}>${celdas}</row>` : "";
    }).join("");
    const ancho = h.anchos ? `<cols>${h.anchos.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>` : "";
    const panel = h.congelar ? `<pane ySplit="${h.congelar}" topLeftCell="A${h.congelar + 1}" activePane="bottomLeft" state="frozen"/>` : "";
    const comb = h.combinar && h.combinar.length ? `<mergeCells count="${h.combinar.length}">${h.combinar.map(m => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>` : "";
    const filtro = h.autofiltro ? `<autoFilter ref="${h.autofiltro}"/>` : "";
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0">${panel}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/>${ancho}<sheetData>${filas}</sheetData>${filtro}${comb}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}

function construirXlsx(hojas, { titulo = "Documento", autor = "Bodega Susanita" } = {}) {
    const estilos = Estilos();
    const nombres = hojas.map((h, i) => (h.nombre || "Hoja" + (i + 1)).replace(/[\\/?*[\]:]/g, " ").slice(0, 31));
    const xmlHojas = hojas.map(h => hojaXml(h, estilos));   // antes de styles.xml, porque registra los estilos usados
    const archivos = [
        { ruta: "[Content_Types].xml", datos: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${hojas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>` },
        { ruta: "_rels/.rels", datos: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>` },
        { ruta: "docProps/core.xml", datos: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(titulo)}</dc:title><dc:creator>${xml(autor)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, "Z")}</dcterms:created></cp:coreProperties>` },
        { ruta: "xl/workbook.xml", datos: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${nombres.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>` },
        { ruta: "xl/_rels/workbook.xml.rels", datos: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${hojas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
        { ruta: "xl/styles.xml", datos: estilos.aXml() },
        ...xmlHojas.map((x, i) => ({ ruta: `xl/worksheets/sheet${i + 1}.xml`, datos: x })),
    ].map(a => ({ ruta: a.ruta, datos: Buffer.from(a.datos, "utf8") }));
    return zip(archivos);
}

module.exports = { construirXlsx };
