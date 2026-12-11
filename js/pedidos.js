/* ==========================================================================
   ELDOSTORE — Sección PEDIDOS en la tienda pública (js/pedidos.js) · migración 022
   Productos SIN STOCK que ELDOSTORE consigue por encargo.

   - Lee todo con la función pública pedidos_tienda(). Solo lectura: no escribe
     nada en la base. Si la función no existe o no hay productos publicados,
     la sección no se muestra y la tienda queda exactamente como antes.
   - Está SEPARADA del catálogo y de las Tiendas asociadas: estos productos no
     están en «Todos los productos», ni en el buscador, ni en el carrito, ni
     tocan stock, ventas o caja. Cada publicación solo ofrece CONSULTAR POR
     WHATSAPP al número de siempre de la tienda (ELDOSTORE_CONFIG.whatsapp).
   - Sin precio → «CONSULTAR PRECIO» (nunca $0).
   - Direcciones (el botón Atrás funciona):
       #pedidos            todos los productos por pedido
       #pedidos/<id>       ficha de un producto
   ========================================================================== */
(function () {
  "use strict";
  const CFG = window.ELDOSTORE_CONFIG || {};
  const $ = s => document.querySelector(s);
  const fmt = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
  const money = n => fmt.format(n).replace(/\u00a0/g, " ");
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = v => String(v == null ? "" : v).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const foto = u => (typeof u === "string" && /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/productos-fotos\/[^\s"'<>]+$/i.test(u)) ? u : "";
  const uuid = v => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || "")) ? String(v) : "";
  const numeroWa = () => { const n = String(CFG.whatsapp || "").replace(/\D/g, ""); return n.length >= 10 && n.length <= 15 ? n : ""; };
  const WA_SVG = $("#waFab svg") ? $("#waFab svg").outerHTML : "";
  const ATRAS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  const CAMION = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6.5h11v9h-11zM13.5 9.5h4l3.5 3.5v2.5h-7.5"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/></svg>';
  const AVISO = "Producto por encargo. Consultá disponibilidad, precio final y plazo de entrega antes de confirmar.";

  /* ---------- Datos ---------- */
  const D = { categorias: [], productos: [], porId: new Map(), listo: false };
  let sb = null;
  async function cargar() {
    if (!CFG.supabaseUrl || !CFG.supabaseKey || !window.supabase) return;
    try {
      sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
      const r = await sb.rpc("pedidos_tienda");
      if (r.error || !r.data) return;   // sin la migración 022 → nada cambia
      const cats = Array.isArray(r.data.categorias) ? r.data.categorias : [];
      D.categorias = cats.filter(c => uuid(c && c.id) && c.nombre).map(c => ({ id: c.id, nombre: String(c.nombre).slice(0, 60) }));
      const nombreCat = new Map(D.categorias.map(c => [c.id, c.nombre]));
      D.productos = (Array.isArray(r.data.productos) ? r.data.productos : []).filter(p => p && uuid(p.id) && p.nombre).map(p => {
        const precio = Number(p.precio);
        return { id: p.id, nombre: String(p.nombre).slice(0, 120), descripcion: String(p.descripcion || "").slice(0, 2000),
          categoriaId: uuid(p.categoria_id), categoria: nombreCat.get(p.categoria_id) || "",
          precio: Number.isFinite(precio) && precio > 0 ? precio : 0,   // 0 = «Consultar precio», nunca gratis
          entrega: String(p.entrega || "").trim().slice(0, 60) || "7 a 15 días",
          fotos: (Array.isArray(p.fotos) ? p.fotos : []).map(foto).filter(Boolean).slice(0, 10) };
      });
      D.porId = new Map(D.productos.map(p => [p.id, p]));
    } catch (e) { return; }
    D.listo = true;
    portada();
    enrutar();
  }

  /* ---------- Textos compartidos ---------- */
  const precioHTML = (p, clase) => p.precio ? `<p class="${clase}">${money(p.precio)}</p>` : `<p class="${clase} pd-consultar">Consultar precio</p>`;
  const entregaHTML = p => `<p class="pd-entrega">${CAMION}<span>Entrega estimada: <b>${esc(p.entrega)}</b></span></p>`;
  function enlace(p) {
    const base = /^https?:$/.test(location.protocol) ? location.origin + location.pathname : (CFG.sitioOficial || "https://eldostore.com.ar/");
    return base + "#pedidos/" + p.id;
  }
  function mensaje(p) {
    return ["Hola ELDOSTORE, quiero consultar por este producto POR PEDIDO:",
      "",
      "• Producto: " + p.nombre,
      "• Categoría: " + (p.categoria || "Sin categoría"),
      "• Precio: " + (p.precio ? money(p.precio) + " (precio publicado)" : "quiero consultar el precio"),
      "• Entrega estimada: " + p.entrega,
      "",
      "¿Está disponible? ¿Cuál sería el precio final y el plazo de entrega?",
      enlace(p)].join("\n");
  }
  function botonWa(p, clase) {
    const n = numeroWa();
    if (!n) return `<span class="${clase} pd-wa-off">WhatsApp no configurado</span>`;
    return `<a class="${clase}" href="https://wa.me/${n}?text=${encodeURIComponent(mensaje(p))}" target="_blank" rel="noopener noreferrer">${WA_SVG}<span>Consultar por WhatsApp</span></a>`;
  }
  function cardHTML(p) {
    const href = "#pedidos/" + p.id;
    return `<article class="pd-card" data-id="${esc(p.id)}">
      <a class="pd-pic" href="${href}" aria-label="Ver ${esc(p.nombre)}"><span class="pd-tag">Por pedido</span>
        ${p.fotos[0] ? `<img src="${esc(p.fotos[0])}" alt="${esc(p.nombre)}" loading="lazy" decoding="async">` : '<span class="pd-ph">ELDOSTORE</span>'}</a>
      <div class="pd-body">
        ${p.categoria ? `<p class="pd-cat">${esc(p.categoria)}</p>` : ""}
        <h3 class="pd-name"><a href="${href}">${esc(p.nombre)}</a></h3>
        ${p.descripcion ? `<p class="pd-desc">${esc(p.descripcion)}</p>` : ""}
        ${precioHTML(p, "pd-price")}
        ${entregaHTML(p)}
        <p class="pd-nota">${AVISO}</p>
        ${botonWa(p, "pd-wa")}
      </div>
    </article>`;
  }

  /* ---------- Bloque en la portada ---------- */
  function portada() {
    const sec = $("#pedidosEncargo"), lista = $("#pdLista"), link = $("#pdLinkMenu"), acceso = $("#pdAcceso"), mini = $("#pdAccesoFotos");
    const hay = D.productos.length > 0;
    if (link) link.hidden = !hay;
    if (acceso) acceso.hidden = !hay;
    if (mini) mini.innerHTML = D.productos.filter(p => p.fotos[0]).slice(0, 3).map(p => `<img src="${esc(p.fotos[0])}" alt="" loading="lazy" decoding="async">`).join("");
    if (!sec || !lista) return;
    sec.hidden = !hay;
    if (!hay) return;
    const n = D.productos.length;
    lista.innerHTML = D.productos.slice(0, 8).map(cardHTML).join("");
    const ver = $("#pdVer"); if (ver) ver.innerHTML = `Ver ${n > 1 ? "los " + n + " productos" : "la sección"} <span aria-hidden="true">›</span>`;
  }

  /* ---------- Página propia (superpuesta) ---------- */
  const pag = document.createElement("section");
  pag.className = "pdp"; pag.id = "pdPagina"; pag.hidden = true;
  pag.setAttribute("aria-label", "Pedidos: productos por encargo");
  document.body.appendChild(pag);
  const titulo0 = document.title;
  let ruta = null, foco = null, desdeTienda = false, catSel = "", texto = "", yLista = 0, fotoI = 0;

  function leerRuta() {
    const h = location.hash;
    if (h === "#pedidos") return { id: "" };
    if (!h.startsWith("#pedidos/")) return null;
    let id = ""; try { id = decodeURIComponent(h.slice(9)); } catch (e) { /* inválido */ }
    return { id: id.slice(0, 40) };
  }
  const barra = t => `<div class="f-bar pd-bar">
      <button type="button" class="f-back" data-pd="volver" aria-label="Volver">${ATRAS}<span>Volver</span></button>
      <span class="pd-bar-t"><b>PEDIDOS</b>${t ? " · " + esc(t) : ""}</span><span class="pd-bar-sp"></span></div>`;

  function filtrados() {
    const t = norm(texto);
    return D.productos.filter(p => (!catSel || p.categoriaId === catSel) && (!t || norm(p.nombre + " " + p.categoria + " " + p.descripcion).includes(t)));
  }
  function gridHTML() {
    const l = filtrados();
    return l.length ? l.map(cardHTML).join("") : `<div class="state"><b>No encontramos productos por pedido${texto ? " con «" + esc(texto) + "»" : ""}.</b>Escribinos igual: si no está publicado, lo buscamos por vos.
      ${numeroWa() ? `<br><a class="cta" href="https://wa.me/${numeroWa()}?text=${encodeURIComponent("Hola ELDOSTORE, quiero consultar por un producto POR PEDIDO" + (texto ? ": " + texto : "") + ".")}" target="_blank" rel="noopener noreferrer">Consultar por WhatsApp</a>` : ""}</div>`;
  }
  function dibujarLista() {
    if (catSel && !D.categorias.some(c => c.id === catSel)) catSel = "";
    pag.innerHTML = barra("") + `
      <header class="pd-hero"><div class="pd-hero-in">
        <p class="pd-sello">${CAMION}<span>Productos por encargo</span></p>
        <h1 class="pd-h1" id="pdTitulo" tabindex="-1">PEDIDOS</h1>
        <p class="pd-intro">Productos que <b>no tenemos en stock</b> pero conseguimos por encargo. Elegí, consultanos por WhatsApp y te confirmamos
          disponibilidad, precio final y plazo de entrega <b>antes de que confirmes</b>.</p>
      </div></header>
      <div class="f-wrap pd-wrap">
        <div class="pd-tools">
          <label class="pd-buscar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
            <span class="sr">Buscar en pedidos</span><input id="pdBuscar" type="search" placeholder="Buscar en pedidos…" autocomplete="off" value="${esc(texto)}"></label>
          ${D.categorias.length ? `<div class="pd-cats" role="group" aria-label="Categorías de pedidos">
            <button type="button" class="pd-chip" data-pd="cat" data-c="" aria-pressed="${!catSel}">Todos</button>
            ${D.categorias.map(c => `<button type="button" class="pd-chip" data-pd="cat" data-c="${esc(c.id)}" aria-pressed="${catSel === c.id}">${esc(c.nombre)}</button>`).join("")}</div>` : ""}
        </div>
        <div class="pd-grid" id="pdGrid">${gridHTML()}</div>
      </div>`;
    const c = D.categorias.find(x => x.id === catSel);
    document.title = (c ? c.nombre + " | " : "") + "Pedidos por encargo | ELDOSTORE";
  }
  function galeriaHTML(p) {
    const n = p.fotos.length;
    if (fotoI >= n) fotoI = 0;
    if (!n) return '<div class="pd-gal"><div class="pd-main"><span class="pd-tag">Por pedido</span><span class="pd-ph">ELDOSTORE</span></div></div>';
    return `<div class="pd-gal"><div class="pd-main"><span class="pd-tag">Por pedido</span>
        <div class="pd-track" id="pdTrack" tabindex="0" aria-label="Fotos de ${esc(p.nombre)}">${p.fotos.map((u, i) =>
          `<div class="pd-slide"><img src="${esc(u)}" alt="${esc(p.nombre)}${n > 1 ? ", foto " + (i + 1) + " de " + n : ""}" decoding="async" ${i ? 'loading="lazy"' : ""}></div>`).join("")}</div>
        ${n > 1 ? `<button type="button" class="pd-nav prev" data-pd="foto" data-d="-1" aria-label="Foto anterior">‹</button>
          <button type="button" class="pd-nav next" data-pd="foto" data-d="1" aria-label="Foto siguiente">›</button>
          <span class="pd-count" aria-hidden="true"><b>${fotoI + 1}</b> / ${n}</span>` : ""}</div>
      ${n > 1 ? `<div class="pd-thumbs">${p.fotos.map((u, i) => `<button type="button" class="pd-th" data-pd="ir" data-i="${i}" aria-label="Ver foto ${i + 1}" aria-current="${i === fotoI}"><img src="${esc(u)}" alt="" loading="lazy"></button>`).join("")}</div>` : ""}</div>`;
  }
  function dibujarFicha(p) {
    pag.innerHTML = barra(p.nombre) + `<div class="f-wrap pd-wrap"><div class="pd-ficha">
      ${galeriaHTML(p)}
      <div class="pd-info">
        <p class="pd-sello claro">Por pedido${p.categoria ? " · " + esc(p.categoria) : ""}</p>
        <h1 class="pd-h1 chico" id="pdTitulo" tabindex="-1">${esc(p.nombre)}</h1>
        ${precioHTML(p, "pd-price grande")}
        ${entregaHTML(p)}
        <p class="pd-aviso" role="note">${AVISO}</p>
        ${botonWa(p, "pd-wa grande")}
        ${p.descripcion ? `<div class="pd-texto"><h2>Descripción</h2><p>${esc(p.descripcion).replace(/\n/g, "<br>")}</p></div>` : ""}
        <p class="pd-legal">La consulta no es una compra: no se cobra nada ni se reserva stock. Te respondemos por WhatsApp.</p>
      </div></div></div>`;
    document.title = p.nombre + " | Pedidos por encargo | ELDOSTORE";
    const t = pag.querySelector("#pdTrack");
    if (t) {
      if (fotoI) t.scrollLeft = fotoI * t.clientWidth;
      t.addEventListener("scroll", () => {
        const i = Math.round(t.scrollLeft / Math.max(1, t.clientWidth));
        if (i !== fotoI && i >= 0 && i < p.fotos.length) { fotoI = i; marcarFoto(); }
      }, { passive: true });
    }
  }
  function marcarFoto() {
    const c = pag.querySelector(".pd-count b"); if (c) c.textContent = fotoI + 1;
    pag.querySelectorAll(".pd-th").forEach((b, i) => b.setAttribute("aria-current", String(i === fotoI)));
  }
  function irFoto(i) {
    const t = pag.querySelector("#pdTrack"), n = t ? t.children.length : 0; if (!n) return;
    fotoI = (i + n) % n; marcarFoto();
    t.scrollTo({ left: fotoI * t.clientWidth, behavior: "smooth" });
  }

  function mostrar(r, anterior) {
    if (r.id) {
      const p = D.porId.get(r.id);
      if (p) dibujarFicha(p);
      else pag.innerHTML = barra("") + `<div class="f-wrap"><div class="state"><b>Este producto ya no está publicado.</b>Puede que ya no lo estemos ofreciendo por encargo.<br><a class="cta" href="#pedidos">Ver los productos por pedido</a></div></div>`;
      pag.scrollTop = 0;
    } else {
      dibujarLista();
      pag.scrollTop = anterior && anterior.id ? yLista : 0;   // al volver de una ficha, en el mismo lugar
    }
    const h = pag.querySelector("#pdTitulo") || pag.querySelector(".f-back");
    if (h && !(anterior && anterior.id && !r.id)) h.focus({ preventScroll: true });
  }
  function enrutar() {
    const r = leerRuta();
    if (!r) { ocultar(); return; }
    if (!D.listo) return;   // se muestra al terminar de cargar
    const anterior = ruta;
    if (anterior && !anterior.id && r.id) yLista = pag.scrollTop;
    if (!anterior || anterior.id !== r.id) fotoI = 0;
    if (pag.hidden) { const a = document.activeElement; foco = a && a !== document.body ? a : null; }
    ruta = r;
    mostrar(r, anterior);
    pag.hidden = false;
    document.body.classList.add("pd-open");
    document.documentElement.classList.add("lock");
  }
  function ocultar() {
    if (pag.hidden) return;
    pag.hidden = true; pag.innerHTML = ""; ruta = null;
    document.body.classList.remove("pd-open");
    const b = document.body.classList;
    if (!b.contains("ficha-open") && !b.contains("asp-open") && !b.contains("panel-open")) document.documentElement.classList.remove("lock");
    document.title = titulo0;
    if (foco && document.body.contains(foco)) foco.focus({ preventScroll: true });
    foco = null;
  }
  function volver() {
    if (desdeTienda && history.length > 1) { history.back(); return; }
    if (ruta && ruta.id) location.hash = "#pedidos";
    else { history.replaceState(null, "", location.pathname + location.search + "#pedidosEncargo"); ocultar(); }
  }
  window.addEventListener("hashchange", () => { if (leerRuta()) desdeTienda = true; enrutar(); });

  pag.addEventListener("click", e => {
    const b = e.target.closest("[data-pd]"); if (!b) return;
    const a = b.dataset.pd;
    if (a === "volver") volver();
    else if (a === "cat") {
      catSel = b.dataset.c || "";
      pag.querySelectorAll(".pd-chip").forEach(x => x.setAttribute("aria-pressed", String((x.dataset.c || "") === catSel)));
      const g = pag.querySelector("#pdGrid"); if (g) g.innerHTML = gridHTML();
      const c = D.categorias.find(x => x.id === catSel);
      document.title = (c ? c.nombre + " | " : "") + "Pedidos por encargo | ELDOSTORE";
    }
    else if (a === "foto") irFoto(fotoI + Number(b.dataset.d || 0));
    else if (a === "ir") irFoto(Number(b.dataset.i || 0));
  });
  pag.addEventListener("input", e => {
    if (e.target.id !== "pdBuscar") return;
    texto = e.target.value.slice(0, 60);
    const g = pag.querySelector("#pdGrid"); if (g) g.innerHTML = gridHTML();
  });
  pag.addEventListener("keydown", e => {
    if (e.key === "Escape") { volver(); return; }
    if (e.target.id === "pdTrack" && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { e.preventDefault(); irFoto(fotoI + (e.key === "ArrowRight" ? 1 : -1)); }
  });

  if (leerRuta()) desdeTienda = false;   // llegó directo con el enlace: «Volver» lleva a la portada
  cargar();
})();
