// Visor web de documentos de permisos. Los enlaces se solicitan al abrir el permiso.
qa2PermitDocument = async function (folio) {
  return window.DoctorDirect.dispatch('permissionFileLink', token, { id: folio });
};

qa2PaintPermitDocument = async function (folio) {
  const role = state?.user?.accessRole || state?.user?.role;
  if (!['admin', 'monitoreo'].includes(role)) return;
  const body = document.getElementById('modal-body');
  if (!body || body.querySelector('[data-qa2-permit-document]')) return;
  const session = token, revision = modalRevision;
  const box = document.createElement('section');
  box.className = 'qa2-permit-document';
  box.dataset.qa2PermitDocument = folio;
  box.innerHTML = '<h3>Documento de respaldo</h3><p role="status">Consultando documento…</p>';
  const actions = body.querySelector('.admin-record-delete-toolbar,.modal-foot');
  if (actions) actions.before(box); else body.append(box);
  const active = () => token === session && modalRevision === revision && box.isConnected &&
    ['admin', 'monitoreo'].includes(state?.user?.accessRole || state?.user?.role);
  let loading;
  try {
    const file = await qa2PermitDocument(folio);
    if (!active()) return;
    box.innerHTML = '<h3>Documento de respaldo</h3>';
    if (!file?.available) {
      const p = document.createElement('p');
      p.textContent = 'Este permiso no tiene un documento adjunto.';
      box.append(p);
      return;
    }
    const url = new URL(file.url);
    if (url.protocol !== 'https:' || url.hostname !== 'ypkfumskgcdfhofzjjbm.supabase.co')
      throw Error('La dirección del documento no es válida.');
    const preview = document.createElement('div');
    preview.style.cssText = 'max-width:100%;overflow:auto;margin:10px 0';
    const open = document.createElement('a');
    open.className = 'outline button';
    open.href = url.href;
    open.target = '_blank';
    open.rel = 'noopener noreferrer';
    open.textContent = 'Abrir documento de incapacidad';
    box.append(preview, open);
    if (file.mime?.startsWith('image/')) {
      const image = document.createElement('img');
      image.alt = 'Vista previa del documento de respaldo';
      image.style.cssText = 'max-width:100%;height:auto';
      image.onerror = () => { preview.textContent = 'No se pudo mostrar la imagen. Abre el documento.'; };
      image.src = url.href;
      preview.append(image);
      return;
    }
    if (file.mime !== 'application/pdf') throw Error('Formato de documento no compatible.');
    preview.textContent = 'Preparando vista previa del PDF…';
    const base = new URL('vendor/pdfjs/', document.baseURI);
    const pdfjs = await import(new URL('pdf.min.mjs', base).href);
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', base).href;
    const response = await fetch(url.href, { credentials: 'omit' });
    if (!response.ok) throw Error('No se pudo descargar la vista previa.');
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!active()) return;
    loading = pdfjs.getDocument({ data: bytes, isEvalSupported: false });
    const pdf = await loading.promise;
    if (!active()) { await loading.destroy(); return; }
    let pageNumber = 1, renderVersion = 0, rendering = null;
    const controls = document.createElement('div');
    const previous = document.createElement('button'), next = document.createElement('button');
    const count = document.createElement('span');
    previous.type = next.type = 'button';
    previous.textContent = 'Anterior'; next.textContent = 'Siguiente';
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'display:block;max-width:100%;height:auto;background:white';
    controls.style.cssText = 'display:flex;align-items:center;gap:12px;margin:8px 0';
    controls.append(previous, count, next);
    preview.replaceChildren(canvas, controls);
    async function renderPage() {
      const version = ++renderVersion;
      if (rendering) { rendering.cancel(); rendering = null; }
      previous.disabled = pageNumber <= 1;
      next.disabled = pageNumber >= pdf.numPages;
      count.textContent = 'Página ' + pageNumber + ' de ' + pdf.numPages;
      const page = await pdf.getPage(pageNumber);
      if (!active() || version !== renderVersion) return;
      const natural = page.getViewport({ scale: 1 });
      const scale = Math.min(2, Math.max(0.5, (preview.clientWidth || 600) / natural.width));
      const viewport = page.getViewport({ scale });
      canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
      rendering = page.render({ canvasContext: canvas.getContext('2d'), viewport });
      try { await rendering.promise; } catch (error) { if (error.name !== 'RenderingCancelledException') throw error; }
    }
    previous.onclick = () => { if (pageNumber > 1) { pageNumber--; void renderPage().catch(() => {}); } };
    next.onclick = () => { if (pageNumber < pdf.numPages) { pageNumber++; void renderPage().catch(() => {}); } };
    document.getElementById('modal')?.addEventListener('close', () => { void loading.destroy(); }, { once: true });
    await renderPage();
  } catch (error) {
    if (loading) void loading.destroy();
    if (active()) {
      const p = document.createElement('p');
      p.textContent = error.message || 'No se pudo mostrar la vista previa.';
      box.append(p);
    }
  }
};
