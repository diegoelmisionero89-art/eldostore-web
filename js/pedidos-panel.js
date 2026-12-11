/* ==========================================================================
   ELDOSTORE — Panel: «Administrar pedidos» (migración 022)
   Productos POR ENCARGO (sin stock) que se muestran en la sección PEDIDOS de la
   tienda. Los carga y administra SOLO el administrador.
   - Productos: nombre, fotos (una o varias), descripción, categoría, precio
     opcional (vacío = «Consultar precio»), tiempo estimado de entrega
     (por defecto «7 a 15 días»), publicado sí/no y orden.
   - Categorías propias, separadas de las del catálogo: crear, renombrar,
     ocultar, ordenar y eliminar (eliminar NUNCA elimina productos: quedan
     «sin categoría»).
   - Fotos: la misma compresión y subida de siempre (optimizarImagen +
     subirImagenOptimizada de js/imagenes.js, depósito productos-fotos).
   - No toca stock, inventario, ventas, caja, carrito ni Tiendas asociadas.
   - Sin la migración 022, el menú «Administrar pedidos» no aparece.
   ========================================================================== */
const PED = { disponible: false, categorias: [], productos: [], tab: 'productos', filtroCat: '', q: '' };
const PED_MAX_FOTOS = 10;
const PED_ENTREGA = '7 a 15 días';
let PED_FOTOS = null;   // { lista: [urls], subiendo }

async function iniciarPedidosAdmin() {
  PED.disponible = false;
  if (typeof soyAdministrador === 'function' && !soyAdministrador()) { document.body.classList.remove('modo-pedidos'); return; }
  try { await cargarPedidosAdmin(); PED.disponible = true; }
  catch (e) { if (!funcionInexistente(e)) console.warn('Pedidos:', e.message); }
  document.body.classList.toggle('modo-pedidos', PED.disponible);
}
async function cargarPedidosAdmin() {
  const d = await rpcCuentas('pedidos_panel', {});
  PED.categorias = (d && d.categorias) || [];
  PED.productos = (d && d.productos) || [];
}
const catPed = id => PED.categorias.find(c => c.id === id);
const precioPed = p => p.precio != null && Number(p.precio) > 0 ? fmt(p.precio).replace(/,00$/, '') : 'Consultar precio';

function renderPedidosAdmin() {
  const el = document.getElementById('pedidosAdminContenido'); if (!el) return;
  if (!PED.disponible) {
    el.innerHTML = `<div class="panel"><h3>Sección del administrador</h3>
      <p class="muted-sm">«Administrar pedidos» la usa solo el administrador. Desde tu usuario seguís usando el resto del panel como siempre.</p></div>`;
    return;
  }
  const pub = PED.productos.filter(p => p.publicado).length;
  el.innerHTML = `<div class="tabs" role="tablist">
      ${[['productos', `Productos por pedido (${PED.productos.length})`], ['categorias', `Categorías (${PED.categorias.length})`]].map(([k, t]) =>
        `<button type="button" role="tab" class="tab${PED.tab === k ? ' on' : ''}" aria-selected="${PED.tab === k}" onclick="PED.tab='${k}';renderPedidosAdmin()">${t}</button>`).join('')}
    </div>
    <div class="notice ped-aviso">Productos <b>sin stock que se consiguen por encargo</b>. Se muestran en la sección <b>PEDIDOS</b> de la tienda,
      separados del catálogo y de las Tiendas asociadas. Son solo consultas por WhatsApp: <b>no descuentan stock, no registran ventas
      ni movimientos de caja y no van al carrito</b>. ${pub ? `Publicados: <b>${pub}</b>.` : 'Todavía no hay productos publicados.'}
      <a href="index.html#pedidos" target="_blank" rel="noopener">Ver la sección en la tienda ↗</a></div>
    ${PED.tab === 'categorias' ? htmlCategoriasPed() : htmlProductosPed()}`;
}

/* ------------------------------- Productos ------------------------------- */
function htmlProductosPed() {
  const t = PED.q.trim().toLowerCase();
  const lista = PED.productos.filter(p => (!PED.filtroCat || (PED.filtroCat === '-' ? !p.categoria_id : p.categoria_id === PED.filtroCat))
    && (!t || (p.nombre + ' ' + p.descripcion).toLowerCase().includes(t)));
  const ordenable = !PED.filtroCat && !t;
  return `<div class="panel">
    <div class="toolbar"><h3 style="margin:0">Productos por pedido</h3><div class="spacer"></div>
      <button class="btn btn-primary btn-sm" onclick="abrirProductoPed()">+ Nuevo producto</button></div>
    <div class="toolbar">
      <input type="search" placeholder="Buscar…" value="${esc(PED.q)}" oninput="PED.q=this.value;clearTimeout(PED._t);PED._t=setTimeout(()=>{renderPedidosAdmin();const i=document.querySelector('#pedidosAdminContenido input[type=search]');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},250)" aria-label="Buscar productos por pedido">
      <select onchange="PED.filtroCat=this.value;renderPedidosAdmin()" aria-label="Categoría">
        <option value="">Todas las categorías</option>
        ${PED.categorias.map(c => `<option value="${c.id}" ${PED.filtroCat === c.id ? 'selected' : ''}>${esc(c.nombre)}${c.visible ? '' : ' (oculta)'}</option>`).join('')}
        <option value="-" ${PED.filtroCat === '-' ? 'selected' : ''}>Sin categoría</option>
      </select>
    </div>
    ${ordenable || !PED.productos.length ? '' : '<p class="muted-sm">Para cambiar el orden, quitá el filtro y la búsqueda.</p>'}
    <div class="ped-lista">${lista.map((p, i) => {
      const c = catPed(p.categoria_id);
      return `<div class="ped-item${p.publicado ? '' : ' ped-off'}">
        <div class="ped-foto">${p.fotos[0] ? `<img src="${esc(p.fotos[0])}" alt="" loading="lazy">` : '<span>Sin foto</span>'}</div>
        <div class="ped-datos">
          <b class="ped-nombre">${esc(p.nombre)}</b>
          <span class="muted-sm">${c ? esc(c.nombre) + (c.visible ? '' : ' · categoría oculta') : 'Sin categoría'} · ${p.fotos.length} foto${p.fotos.length === 1 ? '' : 's'}</span>
          <span class="ped-precio${p.precio ? '' : ' ped-consultar'}">${precioPed(p)}</span>
          <span class="muted-sm">🚚 Entrega estimada: ${esc(p.entrega)}</span>
          <span>${p.publicado ? '<span class="badge badge-ok">Publicado</span>' : '<span class="badge badge-warn">No publicado</span>'}</span>
        </div>
        <div class="ped-acc">
          ${ordenable ? `<button class="btn btn-sm" onclick="moverProductoPed('${p.id}',-1)" ${i ? '' : 'disabled'} aria-label="Subir ${esc(p.nombre)}">▲</button>
          <button class="btn btn-sm" onclick="moverProductoPed('${p.id}',1)" ${i < lista.length - 1 ? '' : 'disabled'} aria-label="Bajar ${esc(p.nombre)}">▼</button>` : ''}
          <button class="btn btn-sm" onclick="publicarProductoPed('${p.id}',${!p.publicado})">${p.publicado ? 'Ocultar' : 'Publicar'}</button>
          <button class="btn btn-sm" onclick="abrirProductoPed('${p.id}')">Editar</button>
          <button class="btn btn-sm btn-danger" onclick="eliminarProductoPed('${p.id}')">Eliminar</button>
        </div>
      </div>`; }).join('') || `<p class="empty-state">${PED.productos.length ? 'No hay productos con ese filtro.' : 'Todavía no cargaste productos por pedido. Tocá «+ Nuevo producto».'}</p>`}
    </div></div>`;
}

function abrirProductoPed(id) {
  const p = id ? PED.productos.find(x => x.id === id) : null;
  PED_FOTOS = { lista: p ? p.fotos.slice() : [], subiendo: 0 };
  openModal(`
    <h3>${p ? 'Editar producto por pedido' : 'Nuevo producto por pedido'}</h3>
    <div class="field"><label for="pd_nombre">Nombre del producto</label><input id="pd_nombre" maxlength="120" value="${p ? esc(p.nombre) : ''}"></div>
    <div class="field"><label>Fotos (hasta ${PED_MAX_FOTOS}; la primera es la portada)</label><div id="pdFotos"></div></div>
    <div class="field"><label for="pd_desc">Descripción</label><textarea id="pd_desc" rows="4" maxlength="2000">${p ? esc(p.descripcion) : ''}</textarea></div>
    <div class="two-col">
      <div class="field"><label for="pd_cat">Categoría</label><select id="pd_cat"><option value="">Sin categoría</option>
        ${PED.categorias.map(c => `<option value="${c.id}" ${p && p.categoria_id === c.id ? 'selected' : ''}>${esc(c.nombre)}${c.visible ? '' : ' (oculta)'}</option>`).join('')}</select>
        <small>Se administran en la pestaña «Categorías».</small></div>
      <div class="field"><label for="pd_precio">Precio (opcional)</label><input id="pd_precio" type="number" min="1" step="1" inputmode="numeric" placeholder="Vacío = «Consultar precio»" value="${p && p.precio ? Number(p.precio) : ''}">
        <small>Si lo dejás vacío, la tienda muestra <b>CONSULTAR PRECIO</b> (nunca $0).</small></div>
    </div>
    <div class="field"><label for="pd_entrega">Tiempo estimado de entrega</label><input id="pd_entrega" maxlength="60" value="${esc(p ? p.entrega : PED_ENTREGA)}" placeholder="${PED_ENTREGA}">
      <small>Se muestra como «Entrega estimada: …». Vacío = ${PED_ENTREGA}.</small></div>
    <label class="check-row"><input type="checkbox" id="pd_pub" ${!p || p.publicado ? 'checked' : ''}> Publicado (se ve en la sección PEDIDOS de la tienda)</label>
    <div class="modal-actions">
      <button class="btn btn-sm" onclick="closeModal()">Cancelar</button>
      <button class="btn btn-primary btn-sm" id="pdBtn" onclick="guardarProductoPed('${p ? p.id : ''}')">Guardar</button>
    </div>`, true);
  dibujarFotosPed();
}

function dibujarFotosPed() {
  const g = document.getElementById('pdFotos'); if (!g || !PED_FOTOS) return;
  const f = PED_FOTOS.lista, n = f.length, lleno = n + PED_FOTOS.subiendo >= PED_MAX_FOTOS;
  g.innerHTML = `<div class="fp-grid">${f.map((u, i) => `
      <div class="fp-foto${i === 0 ? ' fp-portada' : ''}">
        ${i === 0 ? '<span class="fp-badge">Portada</span>' : ''}
        <img src="${esc(u)}" alt="Foto ${i + 1}" loading="lazy">
        <div class="fp-acc">
          <button type="button" class="btn btn-sm" onclick="moverFotoPed(${i},-1)" ${i ? '' : 'disabled'} aria-label="Mover la foto ${i + 1} antes">◀</button>
          <button type="button" class="btn btn-sm" onclick="moverFotoPed(${i},1)" ${i < n - 1 ? '' : 'disabled'} aria-label="Mover la foto ${i + 1} después">▶</button>
          ${i ? `<button type="button" class="btn btn-sm" onclick="portadaFotoPed(${i})">Portada</button>` : ''}
          <button type="button" class="btn btn-sm btn-danger" onclick="quitarFotoPed(${i})" aria-label="Quitar la foto ${i + 1}">Quitar</button>
        </div>
      </div>`).join('')}
      ${Array.from({ length: PED_FOTOS.subiendo }, () => '<div class="fp-foto fp-cargando"><span>Optimizando y subiendo…</span></div>').join('')}
    </div>
    <div class="fp-pie">
      <label class="btn btn-sm${lleno ? ' disabled' : ''}" for="pdArchivos">+ Agregar fotos</label>
      <input type="file" id="pdArchivos" accept="image/jpeg,image/png,image/webp" multiple hidden ${lleno ? 'disabled' : ''} onchange="agregarFotosPed(this.files); this.value = ''">
      <small class="muted-sm">${n} de ${PED_MAX_FOTOS} fotos · podés elegir varias a la vez · se optimizan solas antes de subir (máx. 1200 px).</small>
      <p class="fp-error" id="pdFotoError" role="alert" hidden></p>
    </div>`;
  const b = document.getElementById('pdBtn');
  if (b && b.textContent !== 'Guardando...') b.disabled = PED_FOTOS.subiendo > 0;
}
async function agregarFotosPed(archivos) {
  const est = PED_FOTOS; if (!est) return;
  const lugar = PED_MAX_FOTOS - est.lista.length - est.subiendo;
  const lista = Array.from(archivos || []).slice(0, Math.max(0, lugar));
  const errores = [];
  if ((archivos || []).length > lista.length) errores.push(`Cada producto puede tener hasta ${PED_MAX_FOTOS} fotos.`);
  await Promise.all(lista.map(async archivo => {
    est.subiendo++; dibujarFotosPed();
    try {
      const img = await optimizarImagen(archivo, 'producto');      // la compresión de siempre (js/imagenes.js)
      const url = await subirImagenOptimizada(img, 'producto');   // la subida de siempre (productos-fotos)
      if (PED_FOTOS === est) est.lista.push(url);
    } catch (e) { errores.push(e && e.message ? e.message : 'No se pudo subir una foto.'); }
    finally { est.subiendo--; if (PED_FOTOS === est) dibujarFotosPed(); }
  }));
  const e = document.getElementById('pdFotoError');
  if (e && PED_FOTOS === est) { e.textContent = errores.join(' '); e.hidden = !errores.length; }
}
function moverFotoPed(i, d) { const f = PED_FOTOS.lista, j = i + d; if (j < 0 || j >= f.length) return; [f[i], f[j]] = [f[j], f[i]]; dibujarFotosPed(); }
function portadaFotoPed(i) { const f = PED_FOTOS.lista; f.unshift(f.splice(i, 1)[0]); dibujarFotosPed(); }
function quitarFotoPed(i) { PED_FOTOS.lista.splice(i, 1); dibujarFotosPed(); }

async function guardarProductoPed(id) {
  const v = s => document.getElementById(s).value;
  const nombre = v('pd_nombre').trim();
  if (!nombre) { showToast('Escribí el nombre del producto.'); document.getElementById('pd_nombre').focus(); return; }
  if (PED_FOTOS.subiendo) { showToast('Esperá a que terminen de subir las fotos.'); return; }
  const precio = v('pd_precio').trim();
  if (precio && !(Number(precio) > 0)) { showToast('El precio tiene que ser mayor a 0, o dejalo vacío para «Consultar precio».'); return; }
  const b = document.getElementById('pdBtn'); b.disabled = true; b.textContent = 'Guardando...';
  try {
    await rpcCuentas('pedidos_guardar_producto', { p_id: id || null, p_datos: {
      nombre, descripcion: v('pd_desc').trim(), categoria_id: v('pd_cat') || null, precio: precio || null,
      entrega: v('pd_entrega').trim() || PED_ENTREGA, publicado: document.getElementById('pd_pub').checked, fotos: PED_FOTOS.lista } });
    await cargarPedidosAdmin(); closeModal(); renderPedidosAdmin(); showToast('Producto guardado.');
  } catch (e) { showError(e); b.disabled = false; b.textContent = 'Guardar'; }
}
async function publicarProductoPed(id, publicar) {
  try { await rpcCuentas('pedidos_publicar', { p_id: id, p_publicado: publicar }); await cargarPedidosAdmin(); renderPedidosAdmin();
    showToast(publicar ? 'Publicado: ya se ve en la sección PEDIDOS.' : 'Oculto: ya no se ve en la tienda.'); }
  catch (e) { showError(e); }
}
async function eliminarProductoPed(id) {
  const p = PED.productos.find(x => x.id === id); if (!p) return;
  if (!confirm(`¿Eliminar «${p.nombre}» de los productos por pedido? Deja de verse en la tienda. No afecta el catálogo, el stock ni las ventas.`)) return;
  try { await rpcCuentas('pedidos_eliminar_producto', { p_id: id }); await cargarPedidosAdmin(); renderPedidosAdmin(); showToast('Producto eliminado.'); }
  catch (e) { showError(e); }
}
async function moverProductoPed(id, d) {
  const ids = PED.productos.map(p => p.id), i = ids.indexOf(id), j = i + d;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  try { await rpcCuentas('pedidos_ordenar_productos', { p_ids: ids }); await cargarPedidosAdmin(); renderPedidosAdmin(); }
  catch (e) { showError(e); }
}

/* ------------------------------- Categorías ------------------------------ */
function htmlCategoriasPed() {
  const n = PED.categorias.length;
  return `<div class="panel">
    <div class="toolbar"><h3 style="margin:0">Categorías de PEDIDOS</h3><div class="spacer"></div>
      <button class="btn btn-primary btn-sm" onclick="abrirCategoriaPed()">+ Nueva categoría</button></div>
    <p class="muted-sm">Son independientes de las categorías del catálogo. Una categoría oculta no se ve en la tienda (ni sus productos).
      En la tienda solo aparecen las categorías que tienen productos publicados. Eliminar una categoría <b>no elimina sus productos</b>: quedan «sin categoría».</p>
    <div class="ped-lista">${PED.categorias.map((c, i) => `<div class="ped-item ped-cat${c.visible ? '' : ' ped-off'}">
        <div class="ped-datos"><b class="ped-nombre">${esc(c.nombre)}</b>
          <span class="muted-sm">${c.productos} producto${c.productos === 1 ? '' : 's'}</span>
          <span>${c.visible ? '<span class="badge badge-ok">Visible</span>' : '<span class="badge badge-warn">Oculta</span>'}</span></div>
        <div class="ped-acc">
          <button class="btn btn-sm" onclick="moverCategoriaPed('${c.id}',-1)" ${i ? '' : 'disabled'} aria-label="Subir ${esc(c.nombre)}">▲</button>
          <button class="btn btn-sm" onclick="moverCategoriaPed('${c.id}',1)" ${i < n - 1 ? '' : 'disabled'} aria-label="Bajar ${esc(c.nombre)}">▼</button>
          <button class="btn btn-sm" onclick="visibleCategoriaPed('${c.id}',${!c.visible})">${c.visible ? 'Ocultar' : 'Mostrar'}</button>
          <button class="btn btn-sm" onclick="abrirCategoriaPed('${c.id}')">Editar</button>
          <button class="btn btn-sm btn-danger" onclick="eliminarCategoriaPed('${c.id}')">Eliminar</button>
        </div></div>`).join('') || '<p class="empty-state">No hay categorías. Tocá «+ Nueva categoría».</p>'}</div></div>`;
}
function abrirCategoriaPed(id) {
  const c = id ? catPed(id) : null;
  openModal(`<h3>${c ? 'Editar categoría' : 'Nueva categoría'}</h3>
    <div class="field"><label for="pc_nombre">Nombre</label><input id="pc_nombre" maxlength="60" value="${c ? esc(c.nombre) : ''}"></div>
    <label class="check-row"><input type="checkbox" id="pc_vis" ${!c || c.visible ? 'checked' : ''}> Visible en la tienda</label>
    <div class="modal-actions"><button class="btn btn-sm" onclick="closeModal()">Cancelar</button>
      <button class="btn btn-primary btn-sm" id="pcBtn" onclick="guardarCategoriaPed('${c ? c.id : ''}')">Guardar</button></div>`);
  setTimeout(() => { const i = document.getElementById('pc_nombre'); if (i) i.focus(); }, 0);
}
async function guardarCategoriaPed(id) {
  const nombre = document.getElementById('pc_nombre').value.trim();
  if (!nombre) { showToast('Escribí el nombre de la categoría.'); return; }
  const b = document.getElementById('pcBtn'); b.disabled = true;
  try { await rpcCuentas('pedidos_guardar_categoria', { p_id: id || null, p_nombre: nombre, p_visible: document.getElementById('pc_vis').checked });
    await cargarPedidosAdmin(); closeModal(); renderPedidosAdmin(); showToast('Categoría guardada.'); }
  catch (e) { showError(e); b.disabled = false; }
}
async function visibleCategoriaPed(id, visible) {
  const c = catPed(id); if (!c) return;
  try { await rpcCuentas('pedidos_guardar_categoria', { p_id: id, p_nombre: c.nombre, p_visible: visible }); await cargarPedidosAdmin(); renderPedidosAdmin();
    showToast(visible ? 'Categoría visible.' : 'Categoría oculta: no se ve en la tienda.'); }
  catch (e) { showError(e); }
}
async function moverCategoriaPed(id, d) {
  const ids = PED.categorias.map(c => c.id), i = ids.indexOf(id), j = i + d;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  try { await rpcCuentas('pedidos_ordenar_categorias', { p_ids: ids }); await cargarPedidosAdmin(); renderPedidosAdmin(); }
  catch (e) { showError(e); }
}
async function eliminarCategoriaPed(id) {
  const c = catPed(id); if (!c) return;
  if (!confirm(`¿Eliminar la categoría «${c.nombre}»?${c.productos ? ` Sus ${c.productos} producto${c.productos === 1 ? '' : 's'} NO se eliminan: quedan «sin categoría».` : ''}`)) return;
  try { const n = await rpcCuentas('pedidos_eliminar_categoria', { p_id: id }); await cargarPedidosAdmin(); renderPedidosAdmin();
    showToast(n ? `Categoría eliminada. ${n} producto${n === 1 ? '' : 's'} quedaron sin categoría.` : 'Categoría eliminada.'); }
  catch (e) { showError(e); }
}
