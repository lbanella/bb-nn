(() => {
  'use strict';

  const STORAGE_KEY = 'babbo_natale_2k26_consegne_v1';
  const ROUTE_QUEUE_KEY = 'babbo_natale_2k26_giro_queue_v1';
  const API_URL = '/api/consegne';

  const SUPABASE_URL = 'https://mzvshquzdnbnromnmkjg.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_YwsQOP3rRlm-ioWuOoTZFA_KLol89qe';
  const supabaseClient =
    typeof window.supabase !== 'undefined' && SUPABASE_URL && SUPABASE_KEY
      ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
      : null;

  // Stato applicativo
  const state = {
    deliveries: [],
    editingId: null,
    pendingDeleteId: null,
    filter: 'all',
    search: '',
    sort: 'zona',
    storageMode: 'local', // 'supabase' | 'server' | 'file' | 'local'
    fileHandle: null,
    fileName: null,
    user: null,
    activeView: 'manage', // 'manage' | 'route'
    routeTab: 'citta', // 'citta' | 'campagna'
    queueEditMode: false,
    routeQueues: {
      citta: { order: [], done: [] },
      campagna: { order: [], done: [] },
    },
  };

  // Elementi DOM
  const els = {
    authScreen: document.getElementById('auth-screen'),
    appShell: document.getElementById('app-shell'),
    loginForm: document.getElementById('login-form'),
    loginEmail: document.getElementById('login-email'),
    loginPassword: document.getElementById('login-password'),
    loginError: document.getElementById('login-error'),
    loginSubmitBtn: document.getElementById('login-submit-btn'),
    logoutBtn: document.getElementById('logout-btn'),

    formPanel: document.querySelector('.form-panel'),
    form: document.getElementById('delivery-form'),
    formTitle: document.getElementById('form-title'),
    formSubtitle: document.getElementById('form-subtitle'),
    editingBadge: document.getElementById('editing-badge'),
    submitBtn: document.getElementById('submit-btn'),
    cancelBtn: document.getElementById('cancel-btn'),
    resetBtn: document.getElementById('reset-btn'),

    giro: document.getElementById('giro'),
    zona: document.getElementById('zona'),
    cognome: document.getElementById('cognome'),
    via: document.getElementById('via'),
    bambini: document.getElementById('bambini'),
    telefono: document.getElementById('telefono'),
    descrizionePacco: document.getElementById('descrizionePacco'),

    storagePill: document.getElementById('storage-pill'),
    storageLabel: document.getElementById('storage-label'),
    jsonBarText: document.getElementById('json-bar-text'),
    linkJsonBtn: document.getElementById('link-json-btn'),
    importJsonBtn: document.getElementById('import-json-btn'),
    importJsonInput: document.getElementById('import-json-input'),
    downloadJsonBtn: document.getElementById('download-json-btn'),

    statTotal: document.getElementById('stat-total'),
    statCitta: document.getElementById('stat-citta'),
    statCampagna: document.getElementById('stat-campagna'),
    exportCittaBtn: document.getElementById('export-citta-btn'),
    exportCampagnaBtn: document.getElementById('export-campagna-btn'),
    geminiCittaBtn: document.getElementById('gemini-citta-btn'),
    geminiCampagnaBtn: document.getElementById('gemini-campagna-btn'),

    filterButtons: Array.from(document.querySelectorAll('.filter-btn')),
    searchInput: document.getElementById('search-input'),
    sortSelect: document.getElementById('sort-select'),
    filteredCount: document.getElementById('filtered-count'),
    deliveryList: document.getElementById('delivery-list'),
    emptyState: document.getElementById('empty-state'),
    emptyTitle: document.getElementById('empty-title'),
    emptySubtitle: document.getElementById('empty-subtitle'),

    deleteModal: document.getElementById('delete-modal'),
    deleteModalText: document.getElementById('delete-modal-text'),
    deleteCancelBtn: document.getElementById('delete-cancel-btn'),
    deleteConfirmBtn: document.getElementById('delete-confirm-btn'),

    toastRegion: document.getElementById('toast-region'),

    viewNavButtons: Array.from(document.querySelectorAll('.view-nav-btn')),
    manageView: document.getElementById('manage-view'),
    routeView: document.getElementById('route-view'),
    routeTabButtons: Array.from(document.querySelectorAll('[data-route-tab]')),
    queueRemainingCount: document.getElementById('queue-remaining-count'),
    queueProgressText: document.getElementById('queue-progress-text'),
    queueEditToggleBtn: document.getElementById('queue-edit-toggle-btn'),
    queueSortZonaBtn: document.getElementById('queue-sort-zona-btn'),
    queueResetBtn: document.getElementById('queue-reset-btn'),
    queueList: document.getElementById('queue-list'),
    queueEmpty: document.getElementById('queue-empty'),
    queueEmptyTitle: document.getElementById('queue-empty-title'),
    queueEmptySubtitle: document.getElementById('queue-empty-subtitle'),
    queueDoneSection: document.getElementById('queue-done-section'),
    queueDoneCount: document.getElementById('queue-done-count'),
    queueDoneList: document.getElementById('queue-done-list'),
  };

  /* ---------------- Utilità ---------------- */

  function generateId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function normalizeText(value) {
    return String(value ?? '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function classifyGiro(giro) {
    const norm = normalizeText(giro);
    if (norm === 'campagna' || norm.includes('campagna')) return 'campagna';
    if (norm === 'citta' || norm.includes('citta')) return 'citta';
    return 'altro';
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast${type === 'error' ? ' is-error' : ''}`;
    toast.textContent = message;
    els.toastRegion.appendChild(toast);

    window.setTimeout(() => {
      toast.classList.add('is-out');
      toast.addEventListener('animationend', () => toast.remove(), { once: true });
    }, 3200);
  }

  function normalizeEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const now = new Date().toISOString();

    return {
      id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateId(),
      giro: String(raw.giro ?? '').trim(),
      zona: String(raw.zona ?? '').trim(),
      cognome: String(raw.cognome ?? '').trim(),
      via: String(raw.via ?? '').trim(),
      bambini: String(raw.bambini ?? raw.nomeBambini ?? raw.nome_bambini ?? '').trim(),
      telefono: String(raw.telefono ?? raw.numeroTelefono ?? raw.numero_telefono ?? '').trim(),
      descrizionePacco: String(
        raw.descrizionePacco ?? raw.descrizione_pacco ?? raw.descrizione ?? raw.pacco ?? ''
      ).trim(),
      creatoIl: typeof raw.creatoIl === 'string' && raw.creatoIl ? raw.creatoIl : now,
      aggiornatoIl: typeof raw.aggiornatoIl === 'string' && raw.aggiornatoIl ? raw.aggiornatoIl : now,
    };
  }

  function parseImportedJson(parsed) {
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && Array.isArray(parsed.consegne)
        ? parsed.consegne
        : null;

    if (!list) {
      throw new Error('Formato JSON non valido: è attesa una lista di consegne.');
    }

    return list
      .map(normalizeEntry)
      .filter((item) => item && (item.cognome || item.via || item.giro));
  }

  /* ---------------- Persistenza JSON / Local ---------------- */

  function saveToLocalStorage() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.deliveries));
    } catch (err) {
      console.warn('Impossibile salvare in localStorage:', err);
    }
  }

  function loadFromLocalStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      return parseImportedJson(JSON.parse(raw));
    } catch {
      return [];
    }
  }

  async function detectServerBackend() {
    if (window.location.protocol !== 'http:' && window.location.protocol !== 'https:') {
      return false;
    }

    try {
      const res = await fetch(API_URL, { cache: 'no-store' });
      if (!res.ok) return false;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return false;

      const data = await res.json();
      state.deliveries = parseImportedJson(data);
      state.storageMode = 'server';
      state.fileName = 'consegne.json';
      saveToLocalStorage();
      return true;
    } catch {
      return false;
    }
  }

  async function writeToLinkedFile() {
    if (!state.fileHandle) return false;
    const writable = await state.fileHandle.createWritable();
    await writable.write(JSON.stringify(state.deliveries, null, 2));
    await writable.close();
    return true;
  }

  async function persistDeliveries() {
    saveToLocalStorage();

    if (state.storageMode === 'server') {
      try {
        const res = await fetch(API_URL, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(state.deliveries, null, 2),
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
      } catch (err) {
        console.error(err);
        showToast('Errore nel salvataggio su consegne.json (dati tenuti nel browser).', 'error');
      }
      return;
    }

    if (state.storageMode === 'file' && state.fileHandle) {
      try {
        await writeToLinkedFile();
      } catch (err) {
        console.error(err);
        state.storageMode = 'local';
        state.fileHandle = null;
        updateStorageUI();
        showToast('Connessione al file JSON interrotta: salvataggio attivo nel browser.', 'error');
      }
    }
  }

  function toDbRow(entry) {
    return {
      id: entry.id,
      giro: entry.giro,
      zona: entry.zona,
      cognome: entry.cognome,
      via: entry.via,
      bambini: entry.bambini,
      telefono: entry.telefono,
      descrizione_pacco: entry.descrizionePacco,
      creato_il: entry.creatoIl,
      aggiornato_il: entry.aggiornatoIl,
    };
  }

  function fromDbRow(row) {
    return normalizeEntry({
      id: row.id,
      giro: row.giro,
      zona: row.zona,
      cognome: row.cognome,
      via: row.via,
      bambini: row.bambini,
      telefono: row.telefono,
      descrizionePacco: row.descrizione_pacco,
      creatoIl: row.creato_il,
      aggiornatoIl: row.aggiornato_il,
    });
  }

  async function loadFromSupabase() {
    const { data, error } = await supabaseClient
      .from('consegne')
      .select('*')
      .order('creato_il', { ascending: false });

    if (error) {
      throw error;
    }

    state.deliveries = (data || []).map(fromDbRow).filter(Boolean);
    state.storageMode = 'supabase';
    saveToLocalStorage();
  }

  function showAuthScreen(errorMessage = '') {
    els.appShell.hidden = true;
    els.authScreen.hidden = false;
    els.logoutBtn.hidden = true;
    if (errorMessage) {
      els.loginError.textContent = errorMessage;
      els.loginError.hidden = false;
    } else {
      els.loginError.hidden = true;
    }
  }

  function showAppShell() {
    els.authScreen.hidden = true;
    els.appShell.hidden = false;
    els.logoutBtn.hidden = !state.user;
  }

  async function handleLoginSubmit(event) {
    event.preventDefault();
    if (!supabaseClient) return;

    const email = els.loginEmail.value.trim();
    const password = els.loginPassword.value;
    els.loginError.hidden = true;
    els.loginSubmitBtn.disabled = true;
    els.loginSubmitBtn.textContent = 'Accesso...';

    try {
      const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
      if (error) throw error;

      state.user = data.user;
      els.loginPassword.value = '';
      await loadFromSupabase();
      showAppShell();
      updateStorageUI();
      render();
      showToast('Accesso effettuato.');
    } catch (err) {
      console.error(err);
      els.loginError.textContent =
        err && err.message ? err.message : 'Email o password non validi.';
      els.loginError.hidden = false;
    } finally {
      els.loginSubmitBtn.disabled = false;
      els.loginSubmitBtn.textContent = 'Accedi';
    }
  }

  async function handleLogout() {
    if (!supabaseClient) return;
    await supabaseClient.auth.signOut();
    state.user = null;
    state.deliveries = [];
    exitEditMode();
    showAuthScreen();
  }

  function updateStorageUI() {
    const supportsFilePicker = typeof window.showOpenFilePicker === 'function';
    if (els.linkJsonBtn) {
      els.linkJsonBtn.hidden =
        !supportsFilePicker || state.storageMode === 'server' || state.storageMode === 'supabase';
    }

    if (state.storageMode === 'supabase') {
      els.storagePill.classList.add('is-connected');
      els.storageLabel.textContent = state.user ? `Cloud · ${state.user.email}` : 'Supabase Cloud';
      if (els.jsonBarText) {
        els.jsonBarText.innerHTML =
          'Dati salvati sul cloud <strong>Supabase</strong> (condivisi su tutti i dispositivi). Puoi anche importare o scaricare un backup <code>.json</code>.';
      }
      return;
    }

    if (state.storageMode === 'server') {
      els.storagePill.classList.add('is-connected');
      els.storageLabel.textContent = 'File server: consegne.json';
      els.jsonBarText.innerHTML =
        'Sincronizzato automaticamente con <code>consegne.json</code> su disco.';
      return;
    }

    if (state.storageMode === 'file' && state.fileName) {
      els.storagePill.classList.add('is-connected');
      els.storageLabel.textContent = `Collegato: ${state.fileName}`;
      els.jsonBarText.innerHTML = `Ogni modifica viene salvata automaticamente in <code>${escapeHtml(state.fileName)}</code>.`;
      els.linkJsonBtn.textContent = 'Cambia file';
      return;
    }

    els.storagePill.classList.remove('is-connected');
    els.storageLabel.textContent = 'Archivio locale';
    els.jsonBarText.innerHTML = supportsFilePicker
      ? 'Salvataggio nel browser. Clicca <strong>Collega JSON</strong> per scrivere direttamente su <code>consegne.json</code>.'
      : 'Salvataggio nel browser. Usa <strong>Importa JSON</strong> e <strong>Scarica JSON</strong> per gestire il file.';
    els.linkJsonBtn.textContent = 'Collega JSON';
  }

  async function handleLinkJsonFile() {
    if (typeof window.showOpenFilePicker !== 'function') {
      showToast('Il browser non supporta il collegamento diretto: usa Scarica / Importa JSON.', 'error');
      return;
    }

    try {
      const [handle] = await window.showOpenFilePicker({
        multiple: false,
        types: [
          {
            description: 'File JSON',
            accept: { 'application/json': ['.json'] },
          },
        ],
      });

      const file = await handle.getFile();
      const text = (await file.text()).trim();
      const loaded = text ? parseImportedJson(JSON.parse(text)) : [];

      state.fileHandle = handle;
      state.fileName = file.name;
      state.storageMode = 'file';

      if (loaded.length === 0 && state.deliveries.length > 0) {
        // Il file collegato è vuoto ma ci sono dati locali: chiediamo di salvarli lì
        await writeToLinkedFile();
        showToast(`Collegato a ${file.name} e salvate ${state.deliveries.length} consegne.`);
      } else {
        state.deliveries = loaded;
        saveToLocalStorage();
        showToast(`Collegato a ${file.name} (${loaded.length} consegne caricate).`);
      }

      if (state.editingId && !state.deliveries.some((d) => d.id === state.editingId)) {
        exitEditMode();
      }

      updateStorageUI();
      render();
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      console.error(err);
      showToast(err.message || 'Impossibile aprire il file JSON.', 'error');
    }
  }

  async function handleImportJson(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!file) return;

    try {
      const text = (await file.text()).trim();
      const loaded = text ? parseImportedJson(JSON.parse(text)) : [];

      if (state.storageMode === 'supabase' && supabaseClient && loaded.length > 0) {
        const { error } = await supabaseClient.from('consegne').upsert(loaded.map(toDbRow));
        if (error) throw error;
        await loadFromSupabase();
      } else {
        state.deliveries = loaded;
        await persistDeliveries();
      }

      exitEditMode();
      render();
      showToast(`Importate ${loaded.length} consegne da ${file.name}.`);
    } catch (err) {
      console.error(err);
      showToast(err.message || 'File JSON non valido.', 'error');
    }
  }

  function downloadFile(content, filename, mimeType) {
    downloadBlob(new Blob([content], { type: mimeType }), filename);
  }

  function handleDownloadJson() {
    const json = JSON.stringify(state.deliveries, null, 2);
    downloadFile(json, 'consegne.json', 'application/json;charset=utf-8');
    showToast('File consegne.json scaricato.');
  }

  /* ---------------- Export Excel (.xlsx senza dipendenze) ---------------- */

  const CRC32_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i += 1) {
      let c = i;
      for (let k = 0; k < 8; k += 1) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i += 1) {
      crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function createZipBlob(files) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const file of files) {
      const nameBytes = encoder.encode(file.name);
      const dataBytes = typeof file.content === 'string' ? encoder.encode(file.content) : file.content;
      const checksum = crc32(dataBytes);

      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); // UTF-8
      lv.setUint16(8, 0, true); // Store
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0x0021, true);
      lv.setUint32(14, checksum, true);
      lv.setUint32(18, dataBytes.length, true);
      lv.setUint32(22, dataBytes.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);

      localParts.push(localHeader, dataBytes);

      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x0021, true);
      cv.setUint32(16, checksum, true);
      cv.setUint32(20, dataBytes.length, true);
      cv.setUint32(24, dataBytes.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      centralHeader.set(nameBytes, 46);

      centralParts.push(centralHeader);
      offset += localHeader.length + dataBytes.length;
    }

    const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, eocd], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  }

  function escapeXml(value) {
    return String(value ?? '')
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function columnLetter(index) {
    let n = index + 1;
    let out = '';
    while (n > 0) {
      const rem = (n - 1) % 26;
      out = String.fromCharCode(65 + rem) + out;
      n = Math.floor((n - 1) / 26);
    }
    return out;
  }

  function buildXlsxBlob(sheetName, headers, groupedRows, accentHex) {
    const safeSheetName = escapeXml(String(sheetName).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
    // Cambia in:
const colWidths = [18, 26, 22, 18, 15, 36];

    const colsXml = colWidths
      .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
      .join('');

        const allRows = [{ type: 'header', values: headers }, ...groupedRows];
    const lastCol = columnLetter(headers.length - 1);
    const lastRow = allRows.length;
    const mergeRefs = []; // Raccoglie gli intervalli di celle da unire

    const sheetDataXml = allRows
      .map((row, rIdx) => {
        const rowNum = rIdx + 1;
        if (row.type === 'spacer') {
          return `<row r="${rowNum}" ht="8" customHeight="1"></row>`;
        }
        if (row.type === 'group') {
          // Segna la riga della zona come unita da A a E (o fino all'ultima colonna)
          mergeRefs.push(`A${rowNum}:${lastCol}${rowNum}`);
        }
        const styleId = row.type === 'header' ? '1' : row.type === 'group' ? '3' : '2';
        const heightAttr = row.type === 'header' ? ' ht="22" customHeight="1"' : row.type === 'group' ? ' ht="20" customHeight="1"' : '';
        const cellsXml = row.values
          .map((cell, cIdx) => {
            const ref = `${columnLetter(cIdx)}${rowNum}`;
            return `<c r="${ref}" t="inlineStr" s="${styleId}"><is><t xml:space="preserve">${escapeXml(cell)}</t></is></c>`;
          })
          .join('');
        return `<row r="${rowNum}"${heightAttr}>${cellsXml}</row>`;
      })
      .join('');

    const mergeCellsXml = mergeRefs.length
      ? `<mergeCells count="${mergeRefs.length}">${mergeRefs.map((ref) => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells>`
      : '';


    const contentTypesXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '</Types>';

    const rootRelsXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>';

    const workbookXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets>' +
      `<sheet name="${safeSheetName}" sheetId="1" r:id="rId1"/>` +
      '</sheets>' +
      '</workbook>';

    const workbookRelsXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';

    const stylesXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="3">' +
      '<font><sz val="11"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +
      `<font><b/><sz val="11"/><color rgb="FF${accentHex}"/><name val="Calibri"/></font>` +
      '</fonts>' +
      '<fills count="4">' +
      '<fill><patternFill patternType="none"/></fill>' +
      '<fill><patternFill patternType="gray125"/></fill>' +
      `<fill><patternFill patternType="solid"><fgColor rgb="FF${accentHex}"/><bgColor indexed="64"/></patternFill></fill>` +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFF4F0E8"/><bgColor indexed="64"/></patternFill></fill>' +
      '</fills>' +
      '<borders count="2">' +
      '<border><left/><right/><top/><bottom/><diagonal/></border>' +
      '<border>' +
      '<left style="thin"><color rgb="FFE6E0D4"/></left>' +
      '<right style="thin"><color rgb="FFE6E0D4"/></right>' +
      '<top style="thin"><color rgb="FFE6E0D4"/></top>' +
      '<bottom style="thin"><color rgb="FFE6E0D4"/></bottom>' +
      '<diagonal/>' +
      '</border>' +
      '</borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="4">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>' +
      '</cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>';

       // Dopo (ordine corretto):
const worksheetXml =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  `<cols>${colsXml}</cols>` +
  `<sheetData>${sheetDataXml}</sheetData>` +
  `<autoFilter ref="A1:${lastCol}${lastRow}"/>` +
  mergeCellsXml +
  '</worksheet>';

    return createZipBlob([
      { name: '[Content_Types].xml', content: contentTypesXml },
      { name: '_rels/.rels', content: rootRelsXml },
      { name: 'xl/workbook.xml', content: workbookXml },
      { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
      { name: 'xl/styles.xml', content: stylesXml },
      { name: 'xl/worksheets/sheet1.xml', content: worksheetXml },
    ]);
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function handleExportExcel(routeKey) {
    const isCampagna = routeKey === 'campagna';
    const title = isCampagna ? 'Giro Campagna' : 'Giro Città';
    const filename = isCampagna ? 'giro-campagna-2k26.xlsx' : 'giro-citta-2k26.xlsx';
    const accentHex = isCampagna ? '1F4E3D' : '9A7228';

    const items = state.deliveries
      .filter((item) => classifyGiro(item.giro) === routeKey)
      .sort((a, b) => {
        const zA = normalizeText(a.zona || 'zzz');
        const zB = normalizeText(b.zona || 'zzz');
        if (zA !== zB) return zA.localeCompare(zB, 'it');
        const cA = normalizeText(a.cognome);
        const cB = normalizeText(b.cognome);
        if (cA !== cB) return cA.localeCompare(cB, 'it');
        return normalizeText(a.via).localeCompare(normalizeText(b.via), 'it');
      });

    if (items.length === 0) {
      showToast(`Nessuna consegna presente per il ${title.toLowerCase()}.`, 'error');
      return;
    }

    // Raggruppa per zona in ordine
    const groups = new Map();
    for (const item of items) {
      const zoneKey = normalizeText(item.zona) || '___senza_zona';
      const zoneLabel = item.zona ? item.zona.trim().toUpperCase() : 'SENZA ZONA';
      if (!groups.has(zoneKey)) {
        groups.set(zoneKey, { label: zoneLabel, entries: [] });
      }
      groups.get(zoneKey).entries.push(item);
    }

    const headers = ['Cognome', 'Via', 'Nome dei bambini', 'Numero di telefono', 'Numero pacco','Descrizione pacco'];
const groupedRows = [];
//jj
let isFirstGroup = true;
let numeroPacco = 1; // Usalo se vuoi la numerazione automatica

for (const { label, entries } of groups.values()) {
  if (!isFirstGroup) {
    groupedRows.push({ type: 'spacer' });
  }
  isFirstGroup = false;

  groupedRows.push({
    type: 'group',
    values: [`ZONA: ${label} (${entries.length})`, '', '', '', '', ''], // 6 celle totali
  });

  for (const entry of entries) {
    groupedRows.push({
      type: 'data',
      values: [
        
        entry.cognome,
        entry.via,
        entry.bambini,
        entry.telefono,
        '', // <-- Lascia '' per una colonna vuota, oppure scrivi String(numeroPacco++) per 1, 2, 3...
        entry.descrizionePacco,
      ],
    });
      }
    }

    const blob = buildXlsxBlob(title, headers, groupedRows, accentHex);
    downloadBlob(blob, filename);
    showToast(`Esportato ${filename}.`);
  }

  /* ---------------- Prompt percorso per Gemini ---------------- */

  function buildGeminiRoutePrompt(routeKey) {
    const isCampagna = routeKey === 'campagna';
    const routeTitle = isCampagna ? 'Giro Campagna' : 'Giro Città';

    const items = state.deliveries
      .filter((item) => classifyGiro(item.giro) === routeKey)
      .sort((a, b) => normalizeText(a.via).localeCompare(normalizeText(b.via), 'it'));

    if (items.length === 0) return null;

    const lines = [
      `Crea il percorso stradale più veloce e logico a Pila, Perugia (PG) per il ${routeTitle} di Babbo Natale, riducendo al minimo gli spostamenti a vuoto e i ritorni indietro.`,
      'Punto di partenza: Str. Castel del Piano - Pila, 38, 06132 Pila PG',
      'Restituisci l’elenco numerato delle fermate nell’ordine ottimale.',
      '',
      'Fermate da visitare:',
    ];

    for (const entry of items) {
      const details = [entry.via, entry.cognome ? `(${entry.cognome})` : ''].filter(Boolean).join(' ');
      lines.push(`- ${details}`);
    }

    return lines.join('\n');
  }

  async function copyToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }

  async function handleCopyGeminiPrompt(routeKey) {
    const isCampagna = routeKey === 'campagna';
    const title = isCampagna ? 'Giro Campagna' : 'Giro Città';
    const prompt = buildGeminiRoutePrompt(routeKey);

    if (!prompt) {
      showToast(`Nessuna consegna presente per il ${title.toLowerCase()}.`, 'error');
      return;
    }

    try {
      await copyToClipboard(prompt);
      showToast(`Prompt ${title} copiato! Incollalo su Gemini.`);
      window.open('https://gemini.google.com/app', '_blank', 'noopener,noreferrer');
    } catch (err) {
      console.error(err);
      showToast('Impossibile copiare il prompt negli appunti.', 'error');
    }
  }

  /* ---------------- CRUD Consegne ---------------- */

  function readFormValues() {
    return {
      giro: els.giro.value.trim(),
      zona: els.zona.value.trim(),
      cognome: els.cognome.value.trim(),
      via: els.via.value.trim(),
      bambini: els.bambini.value.trim(),
      telefono: els.telefono.value.trim(),
      descrizionePacco: els.descrizionePacco.value.trim(),
    };
  }

  function enterEditMode(item) {
    state.editingId = item.id;
    const giroKind = classifyGiro(item.giro);
    els.giro.value = giroKind === 'campagna' ? 'campagna' : giroKind === 'citta' ? 'città' : '';
    els.zona.value = item.zona;
    els.cognome.value = item.cognome;
    els.via.value = item.via;
    els.bambini.value = item.bambini;
    els.telefono.value = item.telefono;
    els.descrizionePacco.value = item.descrizionePacco;

    els.formPanel.classList.add('is-editing');
    els.formTitle.textContent = 'Modifica consegna';
    els.formSubtitle.textContent = `Aggiorna i dati della consegna per ${item.cognome || 'questa famiglia'}.`;
    els.editingBadge.hidden = false;
    els.submitBtn.textContent = 'Salva modifiche';
    els.cancelBtn.hidden = false;
    els.resetBtn.hidden = true;

    render();
    els.formPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    els.giro.focus();
  }

  function exitEditMode() {
    state.editingId = null;
    els.form.reset();
    els.formPanel.classList.remove('is-editing');
    els.formTitle.textContent = 'Nuova consegna';
    els.formSubtitle.textContent = 'Compila i campi per registrare un pacco nel giro.';
    els.editingBadge.hidden = true;
    els.submitBtn.textContent = 'Aggiungi consegna';
    els.cancelBtn.hidden = true;
    els.resetBtn.hidden = false;
  }

  async function handleFormSubmit(event) {
    event.preventDefault();
    const values = readFormValues();

    if (!values.giro || !values.cognome || !values.via) {
      showToast('Compila almeno Giro, Cognome e Via.', 'error');
      return;
    }

    const now = new Date().toISOString();

    if (state.editingId) {
      const idx = state.deliveries.findIndex((d) => d.id === state.editingId);
      if (idx !== -1) {
        const updated = {
          ...state.deliveries[idx],
          ...values,
          aggiornatoIl: now,
        };

        if (state.storageMode === 'supabase' && supabaseClient) {
          const { error } = await supabaseClient.from('consegne').upsert(toDbRow(updated));
          if (error) {
            console.error(error);
            showToast('Errore nel salvataggio su Supabase.', 'error');
            return;
          }
        }

        state.deliveries[idx] = updated;
        exitEditMode();
        await persistDeliveries();
        render();
        showToast(`Consegna di ${values.cognome} aggiornata.`);
        return;
      }
      exitEditMode();
    }

    const entry = {
      id: generateId(),
      ...values,
      creatoIl: now,
      aggiornatoIl: now,
    };

    if (state.storageMode === 'supabase' && supabaseClient) {
      const { error } = await supabaseClient.from('consegne').insert(toDbRow(entry));
      if (error) {
        console.error(error);
        showToast('Errore nel salvataggio su Supabase.', 'error');
        return;
      }
    }

    state.deliveries.unshift(entry);
    els.form.reset();
    await persistDeliveries();
    render();
    els.giro.focus();
    showToast(`Consegna di ${values.cognome} aggiunta.`);
  }

  function openDeleteModal(item) {
    state.pendingDeleteId = item.id;
    els.deleteModalText.textContent = `Vuoi davvero eliminare la consegna di ${item.cognome || 'questa famiglia'} (${item.via || 'senza via'})?`;
    els.deleteModal.hidden = false;
    els.deleteCancelBtn.focus();
  }

  function closeDeleteModal() {
    state.pendingDeleteId = null;
    els.deleteModal.hidden = true;
  }

  async function confirmDelete() {
    if (!state.pendingDeleteId) return;
    const idToDelete = state.pendingDeleteId;
    const target = state.deliveries.find((d) => d.id === idToDelete);

    if (state.storageMode === 'supabase' && supabaseClient) {
      const { error } = await supabaseClient.from('consegne').delete().eq('id', idToDelete);
      if (error) {
        console.error(error);
        closeDeleteModal();
        showToast('Errore durante l\'eliminazione su Supabase.', 'error');
        return;
      }
    }

    state.deliveries = state.deliveries.filter((d) => d.id !== idToDelete);

    if (state.editingId === idToDelete) {
      exitEditMode();
    }

    closeDeleteModal();
    await persistDeliveries();
    render();
    showToast(`Consegna di ${target ? target.cognome : 'famiglia'} eliminata.`);
  }

  /* ---------------- Filtro, Ordinamento & Render ---------------- */

  function getFilteredAndSorted() {
    const query = normalizeText(state.search);

    const filtered = state.deliveries.filter((item) => {
      if (state.filter !== 'all' && classifyGiro(item.giro) !== state.filter) {
        return false;
      }
      if (!query) return true;

      const haystack = normalizeText(
        [item.giro, item.zona, item.cognome, item.via, item.bambini, item.telefono, item.descrizionePacco].join(' ')
      );
      return haystack.includes(query);
    });

    filtered.sort((a, b) => {
      if (state.sort === 'recenti') {
        return new Date(b.creatoIl).getTime() - new Date(a.creatoIl).getTime();
      }
      if (state.sort === 'cognome') {
        return normalizeText(a.cognome).localeCompare(normalizeText(b.cognome), 'it');
      }
      // Ordina per zona (poi giro, poi cognome)
      const zA = normalizeText(a.zona || 'zzz');
      const zB = normalizeText(b.zona || 'zzz');
      if (zA !== zB) return zA.localeCompare(zB, 'it');
      const cA = normalizeText(a.cognome);
      const cB = normalizeText(b.cognome);
      return cA.localeCompare(cB, 'it');
    });

    return filtered;
  }

  function renderDeliveryCard(item) {
    const phoneHref = item.telefono ? `tel:${item.telefono.replace(/[^\d+]/g, '')}` : '';
    const isEditing = state.editingId === item.id;

    return `
      <article class="delivery-card${isEditing ? ' is-editing-row' : ''}" data-id="${escapeHtml(item.id)}">
        <div class="delivery-top">
          <div class="delivery-heading">
            <h3 class="delivery-surname">${escapeHtml(item.cognome || 'Senza cognome')}</h3>
          </div>
          <div class="delivery-actions">
            <button type="button" class="icon-btn edit-btn" data-action="edit">Modifica</button>
            <button type="button" class="icon-btn delete-btn" data-action="delete">Elimina</button>
          </div>
        </div>

        <div class="delivery-details">
          <div class="detail-item">
            <span class="detail-label">Bambini</span>
            <span class="detail-value">${item.bambini ? escapeHtml(item.bambini) : '<span class="detail-empty">—</span>'}</span>
          </div>

          <div class="detail-item">
            <span class="detail-label">Telefono</span>
            <span class="detail-value">
              ${
                item.telefono
                  ? `<a class="detail-link" href="${escapeHtml(phoneHref)}"><svg class="inline-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4.5 3.5h3l1.3 3.3-1.8 1.3a11 11 0 0 0 4.9 4.9l1.3-1.8 3.3 1.3v3a1.5 1.5 0 0 1-1.6 1.5A13 13 0 0 1 3 5.1 1.5 1.5 0 0 1 4.5 3.5Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>${escapeHtml(item.telefono)}</a>`
                  : '<span class="detail-empty">—</span>'
              }
            </span>
          </div>

          <div class="detail-item">
            <span class="detail-label">Via</span>
            <span class="detail-value">${
              item.via
                ? `<span class="detail-with-icon"><svg class="inline-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 17s5-4.7 5-8.5a5 5 0 1 0-10 0C5 12.3 10 17 10 17Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="10" cy="8.5" r="1.8" stroke="currentColor" stroke-width="1.5"/></svg>${escapeHtml(item.via)}</span>`
                : '<span class="detail-empty">—</span>'
            }</span>
          </div>

          <div class="detail-item full">
            <span class="detail-label">Descrizione pacco</span>
            <span class="detail-value">${
              item.descrizionePacco ? escapeHtml(item.descrizionePacco) : '<span class="detail-empty">Nessuna descrizione</span>'
            }</span>
          </div>
        </div>
      </article>
    `;
  }

  /* ---------------- Coda Giro in corso ---------------- */

  function loadRouteQueues() {
    try {
      const raw = localStorage.getItem(ROUTE_QUEUE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      for (const key of ['citta', 'campagna']) {
        if (parsed && parsed[key] && typeof parsed[key] === 'object') {
          state.routeQueues[key] = {
            order: Array.isArray(parsed[key].order) ? parsed[key].order.filter((id) => typeof id === 'string') : [],
            done: Array.isArray(parsed[key].done) ? parsed[key].done.filter((id) => typeof id === 'string') : [],
          };
        }
      }
    } catch {
      // ignora dati corrotti
    }
  }

  function saveRouteQueues() {
    try {
      localStorage.setItem(ROUTE_QUEUE_KEY, JSON.stringify(state.routeQueues));
    } catch (err) {
      console.warn('Impossibile salvare la coda del giro:', err);
    }
  }

  function sortItemsByZone(items) {
    return [...items].sort((a, b) => {
      const zA = normalizeText(a.zona || 'zzz');
      const zB = normalizeText(b.zona || 'zzz');
      if (zA !== zB) return zA.localeCompare(zB, 'it');
      return normalizeText(a.cognome).localeCompare(normalizeText(b.cognome), 'it');
    });
  }

  function syncRouteQueue(routeKey) {
    const routeItems = state.deliveries.filter((d) => classifyGiro(d.giro) === routeKey);
    const byId = new Map(routeItems.map((d) => [d.id, d]));
    const queue = state.routeQueues[routeKey];

    const validOrder = queue.order.filter((id) => byId.has(id));
    const orderSet = new Set(validOrder);
    const newItems = sortItemsByZone(routeItems.filter((d) => !orderSet.has(d.id)));
    queue.order = [...validOrder, ...newItems.map((d) => d.id)];
    queue.done = queue.done.filter((id) => byId.has(id));

    return { queue, byId };
  }

  function switchView(view) {
    state.activeView = view === 'route' ? 'route' : 'manage';
    for (const btn of els.viewNavButtons) {
      btn.classList.toggle('is-active', btn.dataset.view === state.activeView);
    }
    if (els.manageView) els.manageView.hidden = state.activeView !== 'manage';
    if (els.routeView) els.routeView.hidden = state.activeView !== 'route';
    if (state.activeView === 'route') {
      renderRouteQueue();
    }
  }

  function moveQueueItem(itemId, direction) {
    const routeKey = state.routeTab;
    const { queue } = syncRouteQueue(routeKey);
    const doneSet = new Set(queue.done);
    const pendingIds = queue.order.filter((id) => !doneSet.has(id));
    const idx = pendingIds.indexOf(itemId);
    const targetIdx = idx + direction;
    if (idx === -1 || targetIdx < 0 || targetIdx >= pendingIds.length) return;

    const swapped = [...pendingIds];
    [swapped[idx], swapped[targetIdx]] = [swapped[targetIdx], swapped[idx]];
    queue.order = [...swapped, ...queue.done];
    saveRouteQueues();
    renderRouteQueue();
  }

  function moveQueueItemToPosition(itemId, targetPosition) {
    const routeKey = state.routeTab;
    const { queue } = syncRouteQueue(routeKey);
    const doneSet = new Set(queue.done);
    const pendingIds = queue.order.filter((id) => !doneSet.has(id));
    const currentIndex = pendingIds.indexOf(itemId);

    if (!Number.isInteger(targetPosition) || targetPosition < 1 || targetPosition > pendingIds.length) {
      showToast(`Inserisci una posizione da 1 a ${pendingIds.length}.`, 'error');
      return;
    }
    if (currentIndex === -1 || currentIndex === targetPosition - 1) return;

    pendingIds.splice(currentIndex, 1);
    pendingIds.splice(targetPosition - 1, 0, itemId);
    queue.order = [...pendingIds, ...queue.done];
    saveRouteQueues();
    renderRouteQueue();
    showToast(`Consegna spostata alla posizione ${targetPosition}.`);
  }

  function toggleQueueEditMode() {
    state.queueEditMode = !state.queueEditMode;
    renderRouteQueue();
  }

  function markQueueItemDone(itemId) {
    const routeKey = state.routeTab;
    const { queue, byId } = syncRouteQueue(routeKey);
    if (!queue.done.includes(itemId)) {
      queue.done.push(itemId);
      saveRouteQueues();
      renderRouteQueue();
      const item = byId.get(itemId);
      showToast(`${item ? item.cognome : 'Consegna'} segnata come consegnata.`);
    }
  }

  function restoreQueueItem(itemId) {
    const routeKey = state.routeTab;
    const { queue, byId } = syncRouteQueue(routeKey);
    queue.done = queue.done.filter((id) => id !== itemId);
    saveRouteQueues();
    renderRouteQueue();
    const item = byId.get(itemId);
    showToast(`${item ? item.cognome : 'Consegna'} rimessa in coda.`);
  }

  function sortQueueByZone() {
    const routeKey = state.routeTab;
    const routeItems = state.deliveries.filter((d) => classifyGiro(d.giro) === routeKey);
    const sorted = sortItemsByZone(routeItems);
    state.routeQueues[routeKey].order = sorted.map((d) => d.id);
    saveRouteQueues();
    renderRouteQueue();
    showToast('Coda riordinata per zona.');
  }

  function resetQueue() {
    const routeKey = state.routeTab;
    state.routeQueues[routeKey].done = [];
    saveRouteQueues();
    renderRouteQueue();
    showToast('Coda ripristinata.');
  }

  function renderRouteQueueCard(item, index, totalPending) {
    const phoneHref = item.telefono ? `tel:${item.telefono.replace(/[^\d+]/g, '')}` : '';

    return `
      <article class="queue-card" data-id="${escapeHtml(item.id)}">
        <div class="queue-card-top">
          <div class="queue-card-heading">
            <span class="queue-pos">#${index + 1}</span>
            <h3 class="delivery-surname">${escapeHtml(item.cognome || 'Senza cognome')}</h3>
            ${item.zona ? `<span class="zona-tag">${escapeHtml(item.zona)}</span>` : ''}
          </div>
          <div class="queue-card-actions">
            ${state.queueEditMode ? '' : `
              <button type="button" class="queue-move-btn" data-queue-action="up" title="Sposta su" aria-label="Sposta su" ${index === 0 ? 'disabled' : ''}>↑</button>
              <button type="button" class="queue-move-btn" data-queue-action="down" title="Sposta giù" aria-label="Sposta giù" ${index === totalPending - 1 ? 'disabled' : ''}>↓</button>
            `}
            <button type="button" class="btn btn-primary btn-sm" data-queue-action="done">Consegnato</button>
          </div>
        </div>

        ${state.queueEditMode ? `
          <div class="queue-position-editor">
            <p class="queue-position-identity">
              <strong>Nome:</strong> ${escapeHtml(item.cognome || 'Senza nome')}
              <span><strong>Via:</strong> ${escapeHtml(item.via || 'Non specificata')}</span>
            </p>
            <label for="queue-position-${escapeHtml(item.id)}">Nuova posizione (1-${totalPending})</label>
            <input
              class="queue-position-input"
              id="queue-position-${escapeHtml(item.id)}"
              type="number"
              min="1"
              max="${totalPending}"
              step="1"
              value="${index + 1}"
              inputmode="numeric"
              aria-label="Nuova posizione per ${escapeHtml(item.cognome || 'Senza nome')}, ${escapeHtml(item.via || 'via non specificata')}"
            >
            <button type="button" class="btn btn-ghost btn-sm" data-queue-action="move-to-position">Sposta qui</button>
          </div>
        ` : ''}

        <div class="delivery-details">
          <div class="detail-item">
            <span class="detail-label">Bambini</span>
            <span class="detail-value">${item.bambini ? escapeHtml(item.bambini) : '<span class="detail-empty">—</span>'}</span>
          </div>

          <div class="detail-item">
            <span class="detail-label">Telefono</span>
            <span class="detail-value">
              ${
                item.telefono
                  ? `<a class="detail-link" href="${escapeHtml(phoneHref)}"><svg class="inline-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4.5 3.5h3l1.3 3.3-1.8 1.3a11 11 0 0 0 4.9 4.9l1.3-1.8 3.3 1.3v3a1.5 1.5 0 0 1-1.6 1.5A13 13 0 0 1 3 5.1 1.5 1.5 0 0 1 4.5 3.5Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>${escapeHtml(item.telefono)}</a>`
                  : '<span class="detail-empty">—</span>'
              }
            </span>
          </div>

          <div class="detail-item">
            <span class="detail-label">Via</span>
            <span class="detail-value">${
              item.via
                ? `<span class="detail-with-icon"><svg class="inline-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 17s5-4.7 5-8.5a5 5 0 1 0-10 0C5 12.3 10 17 10 17Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="10" cy="8.5" r="1.8" stroke="currentColor" stroke-width="1.5"/></svg>${escapeHtml(item.via)}</span>`
                : '<span class="detail-empty">—</span>'
            }</span>
          </div>

          <div class="detail-item full">
            <span class="detail-label">Descrizione pacco</span>
            <span class="detail-value">${
              item.descrizionePacco ? escapeHtml(item.descrizionePacco) : '<span class="detail-empty">Nessuna descrizione</span>'
            }</span>
          </div>
        </div>
      </article>
    `;
  }

  function renderRouteQueue() {
    if (!els.routeView) return;
    const routeKey = state.routeTab;
    const { queue, byId } = syncRouteQueue(routeKey);
    const doneSet = new Set(queue.done);

    const pendingItems = queue.order.filter((id) => !doneSet.has(id)).map((id) => byId.get(id)).filter(Boolean);
    const doneItems = queue.done.map((id) => byId.get(id)).filter(Boolean);

    for (const btn of els.routeTabButtons) {
      const active = btn.dataset.routeTab === routeKey;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    }

    if (els.queueRemainingCount) els.queueRemainingCount.textContent = String(pendingItems.length);
    if (els.queueProgressText) {
      els.queueProgressText.textContent = `${pendingItems.length} rimanenti · ${doneItems.length} consegnati`;
    }
    if (els.queueEditToggleBtn) {
      els.queueEditToggleBtn.textContent = state.queueEditMode ? 'Fine modifica' : 'Modifica coda';
      els.queueEditToggleBtn.setAttribute('aria-pressed', String(state.queueEditMode));
    }

    if (pendingItems.length === 0) {
      els.queueList.innerHTML = '';
      els.queueEmpty.hidden = false;
      if (doneItems.length === 0) {
        els.queueEmptyTitle.textContent = 'Nessuna consegna in questo giro';
        els.queueEmptySubtitle.textContent = 'Aggiungi consegne dalla schermata Gestione consegne.';
      } else {
        els.queueEmptyTitle.textContent = 'Giro completato';
        els.queueEmptySubtitle.textContent = 'Tutte le consegne di questo giro sono state completate (restano salvate nel database).';
      }
    } else {
      els.queueEmpty.hidden = true;
      els.queueList.innerHTML = pendingItems
        .map((item, idx) => renderRouteQueueCard(item, idx, pendingItems.length))
        .join('');
    }

    if (doneItems.length > 0) {
      els.queueDoneSection.hidden = false;
      els.queueDoneCount.textContent = String(doneItems.length);
      els.queueDoneList.innerHTML = doneItems
        .map(
          (item) => `
          <div class="queue-done-row" data-id="${escapeHtml(item.id)}">
            <div class="queue-done-info">
              <strong>${escapeHtml(item.cognome || 'Senza cognome')}</strong>
              ${item.via ? `<span>${escapeHtml(item.via)}</span>` : ''}
            </div>
            <button type="button" class="btn btn-ghost btn-sm" data-queue-action="restore">Rimetti in coda</button>
          </div>`
        )
        .join('');
    } else {
      els.queueDoneSection.hidden = true;
      els.queueDoneList.innerHTML = '';
    }
  }

  function render() {
    // Statistiche
    const total = state.deliveries.length;
    const cittaCount = state.deliveries.filter((d) => classifyGiro(d.giro) === 'citta').length;
    const campagnaCount = state.deliveries.filter((d) => classifyGiro(d.giro) === 'campagna').length;

    els.statTotal.textContent = String(total);
    els.statCitta.textContent = String(cittaCount);
    els.statCampagna.textContent = String(campagnaCount);

    // Filtri attivi
    for (const btn of els.filterButtons) {
      const active = btn.dataset.filter === state.filter;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    }

    // Lista filtrata
    const items = getFilteredAndSorted();
    els.filteredCount.textContent = String(items.length);

    if (items.length === 0) {
      els.deliveryList.innerHTML = '';
      els.emptyState.hidden = false;

      if (total === 0) {
        els.emptyTitle.textContent = 'Nessuna consegna in elenco';
        els.emptySubtitle.innerHTML =
          'Aggiungi il primo pacco dal modulo oppure importa un file <code>consegne.json</code>.';
      } else {
        els.emptyTitle.textContent = 'Nessun risultato';
        els.emptySubtitle.textContent = 'Prova a cambiare filtro o parola chiave nella ricerca.';
      }
      return;
    }

    els.emptyState.hidden = true;
    if (state.sort === 'zona') {
      const parts = [];
      let currentZoneKey = null;

      for (const item of items) {
        const zoneKey = normalizeText(item.zona) || '___senza_zona';
        if (zoneKey !== currentZoneKey) {
          currentZoneKey = zoneKey;
          const zoneLabel = item.zona ? item.zona.trim().toUpperCase() : 'SENZA ZONA';
          parts.push(`<div class="zona-group-header">${escapeHtml(zoneLabel)}</div>`);
        }
        parts.push(renderDeliveryCard(item));
      }

      els.deliveryList.innerHTML = parts.join('');
    } else {
      els.deliveryList.innerHTML = items.map(renderDeliveryCard).join('');
    }
  }

  /* ---------------- Event Listeners ---------------- */

  function bindEvents() {
    els.loginForm.addEventListener('submit', handleLoginSubmit);
    els.logoutBtn.addEventListener('click', handleLogout);
    els.form.addEventListener('submit', handleFormSubmit);

    els.cancelBtn.addEventListener('click', () => {
      exitEditMode();
      render();
    });

    if (els.linkJsonBtn) els.linkJsonBtn.addEventListener('click', handleLinkJsonFile);
    if (els.importJsonBtn && els.importJsonInput) {
      els.importJsonBtn.addEventListener('click', () => els.importJsonInput.click());
      els.importJsonInput.addEventListener('change', handleImportJson);
    }
    if (els.downloadJsonBtn) els.downloadJsonBtn.addEventListener('click', handleDownloadJson);

    els.exportCittaBtn.addEventListener('click', () => handleExportExcel('citta'));
    els.exportCampagnaBtn.addEventListener('click', () => handleExportExcel('campagna'));
    if (els.geminiCittaBtn) {
      els.geminiCittaBtn.addEventListener('click', () => handleCopyGeminiPrompt('citta'));
    }
    if (els.geminiCampagnaBtn) {
      els.geminiCampagnaBtn.addEventListener('click', () => handleCopyGeminiPrompt('campagna'));
    }

    for (const btn of els.viewNavButtons) {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    }

    for (const btn of els.routeTabButtons) {
      btn.addEventListener('click', () => {
        state.routeTab = btn.dataset.routeTab === 'campagna' ? 'campagna' : 'citta';
        renderRouteQueue();
      });
    }

    if (els.queueEditToggleBtn) els.queueEditToggleBtn.addEventListener('click', toggleQueueEditMode);
    if (els.queueSortZonaBtn) els.queueSortZonaBtn.addEventListener('click', sortQueueByZone);
    if (els.queueResetBtn) els.queueResetBtn.addEventListener('click', resetQueue);

    if (els.routeView) {
      els.routeView.addEventListener('click', (event) => {
        const btn = event.target.closest('button[data-queue-action]');
        if (!btn) return;
        const container = btn.closest('[data-id]');
        if (!container) return;
        const id = container.dataset.id;
        const action = btn.dataset.queueAction;
        if (action === 'up') moveQueueItem(id, -1);
        else if (action === 'down') moveQueueItem(id, 1);
        else if (action === 'move-to-position') {
          const positionInput = container.querySelector('.queue-position-input');
          moveQueueItemToPosition(id, Number(positionInput.value));
        } else if (action === 'done') markQueueItemDone(id);
        else if (action === 'restore') restoreQueueItem(id);
      });
    }

    for (const btn of els.filterButtons) {
      btn.addEventListener('click', () => {
        state.filter = btn.dataset.filter || 'all';
        render();
      });
    }

    els.searchInput.addEventListener('input', (event) => {
      state.search = event.target.value;
      render();
    });

    els.sortSelect.addEventListener('change', (event) => {
      state.sort = event.target.value;
      render();
    });

    els.deliveryList.addEventListener('click', (event) => {
      const btn = event.target.closest('button[data-action]');
      if (!btn) return;
      const card = btn.closest('.delivery-card');
      if (!card) return;
      const item = state.deliveries.find((d) => d.id === card.dataset.id);
      if (!item) return;

      if (btn.dataset.action === 'edit') {
        enterEditMode(item);
      } else if (btn.dataset.action === 'delete') {
        openDeleteModal(item);
      }
    });

    els.deleteCancelBtn.addEventListener('click', closeDeleteModal);
    els.deleteConfirmBtn.addEventListener('click', confirmDelete);
    els.deleteModal.addEventListener('click', (event) => {
      if (event.target === els.deleteModal) closeDeleteModal();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !els.deleteModal.hidden) {
        closeDeleteModal();
      }
    });
  }

  /* ---------------- Init ---------------- */

  async function init() {
    loadRouteQueues();
    bindEvents();

    if (supabaseClient) {
      const { data, error } = await supabaseClient.auth.getSession();
      if (!error && data && data.session && data.session.user) {
        state.user = data.session.user;
        try {
          await loadFromSupabase();
          showAppShell();
          updateStorageUI();
          render();
          return;
        } catch (err) {
          console.error(err);
          showAuthScreen('Sessione scaduta o tabella non trovata.');
          return;
        }
      }
      showAuthScreen();
      return;
    }

    const hasServer = await detectServerBackend();
    if (!hasServer) {
      state.deliveries = loadFromLocalStorage();
      state.storageMode = 'local';
    }
    showAppShell();
    updateStorageUI();
    render();
  }

  init();
})();
