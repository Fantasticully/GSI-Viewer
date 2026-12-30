(() => {
  'use strict';

  const state = {
    files: [], // Array of parsed GSI objects with tabMode: 'original' | 'editing' | 'preview'
    activeIndex: -1,
    activeTab: 'table', // 'table' | 'preview' | 'raw'
    previewFormat: 'csv', // 'csv' | 'txt'
    searchQuery: '',
    rowFilter: 'all',
    txtDelimiter: 'aligned',
    includeMetaCols: true,
    sortCol: null,
    sortDir: 'asc',
    pendingEditSourceIndex: -1,
  };

  // DOM Elements
  const folderInput = document.getElementById('folderInput');
  const fileInput = document.getElementById('fileInput');
  const clearAllBtn = document.getElementById('clearAllBtn');
  const fileListEl = document.getElementById('fileList');
  const fileCountBadge = document.getElementById('fileCountBadge');
  const batchExportPanel = document.getElementById('batchExportPanel');

  const dropZone = document.getElementById('dropZone');
  const viewerSection = document.getElementById('viewerSection');

  const statFileName = document.getElementById('statFileName');
  const modeBadge = document.getElementById('modeBadge');
  const modifiedBadge = document.getElementById('modifiedBadge');
  const statEquipment = document.getElementById('statEquipment');
  const statEquipmentSource = document.getElementById('statEquipmentSource');
  const statInstrument = document.getElementById('statInstrument');
  const statFormat = document.getElementById('statFormat');
  const statRecords = document.getElementById('statRecords');

  const searchInput = document.getElementById('searchInput');
  const rowFilterSelect = document.getElementById('rowFilterSelect');
  const txtDelimiterSelect = document.getElementById('txtDelimiterSelect');
  const includeMetaColsCheckbox = document.getElementById('includeMetaColsCheckbox');
  const includeMetaColsWrap = document.getElementById('includeMetaColsWrap');

  const startEditBtn = document.getElementById('startEditBtn');
  const saveEditBtn = document.getElementById('saveEditBtn');
  const exportGsiBtn = document.getElementById('exportGsiBtn');
  const exportGsiBtnLabel = document.getElementById('exportGsiBtnLabel');
  const exportCsvBtn = document.getElementById('exportCsvBtn');
  const exportTxtBtn = document.getElementById('exportTxtBtn');
  const resetFileBtn = document.getElementById('resetFileBtn');
  const copyBtn = document.getElementById('copyBtn');

  const exportAllCsvBtn = document.getElementById('exportAllCsvBtn');
  const exportAllTxtBtn = document.getElementById('exportAllTxtBtn');
  const exportCombinedCsvBtn = document.getElementById('exportCombinedCsvBtn');
  const exportCombinedTxtBtn = document.getElementById('exportCombinedTxtBtn');

  const tabButtons = Array.from(document.querySelectorAll('.tab'));
  const previewTabBtn = document.getElementById('previewTabBtn');
  const tabTable = document.getElementById('tabTable');
  const tabRaw = document.getElementById('tabRaw');
  const tabPreview = document.getElementById('tabPreview');

  const tableHintBar = document.getElementById('tableHintBar');
  const tableHead = document.getElementById('tableHead');
  const tableBody = document.getElementById('tableBody');
  const tableFooter = document.getElementById('tableFooter');
  const rawInspector = document.getElementById('rawInspector');
  const exportEditor = document.getElementById('exportEditor');
  const editorNotice = document.getElementById('editorNotice');
  const previewCsvBtn = document.getElementById('previewCsvBtn');
  const previewTxtBtn = document.getElementById('previewTxtBtn');
  const applyTextEditsBtn = document.getElementById('applyTextEditsBtn');
  const revertTextEditsBtn = document.getElementById('revertTextEditsBtn');

  // Caution Modal Elements
  const editCautionModal = document.getElementById('editCautionModal');
  const cautionFileName = document.getElementById('cautionFileName');
  const cautionEditingTabName = document.getElementById('cautionEditingTabName');
  const cautionOutputFileName = document.getElementById('cautionOutputFileName');
  const cancelEditModalBtn = document.getElementById('cancelEditModalBtn');
  const confirmEditModalBtn = document.getElementById('confirmEditModalBtn');

  const toastEl = document.getElementById('toast');
  let toastTimer = null;

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add('hidden');
    }, 3200);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function stripGsiExtension(fileName) {
    return fileName.replace(/\.gsi$/i, '');
  }

  function getBaseName(pf) {
    if (pf.baseName) return pf.baseName;
    return stripGsiExtension(pf.fileName);
  }

  function getExportStem(pf) {
    const base = getBaseName(pf);
    return pf.tabMode === 'original' ? base : `${base}-Edited`;
  }

  function triggerDownload(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function getActiveFile() {
    if (state.activeIndex < 0 || state.activeIndex >= state.files.length) return null;
    return state.files[state.activeIndex];
  }

  // File & Folder Loading
  async function loadFileList(fileObjects) {
    const gsiFiles = Array.from(fileObjects)
      .filter((f) => /\.gsi$/i.test(f.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    if (gsiFiles.length === 0) {
      showToast('No .GSI files found in the selection.');
      return;
    }

    const parsedResults = [];
    for (const file of gsiFiles) {
      const text = await file.text();
      const parsed = parseGSIFile(file.name, text);
      parsed.relativePath = file.webkitRelativePath || file.name;
      parsed.baseName = stripGsiExtension(file.name);
      parsed.tabMode = 'original';
      parsedResults.push(parsed);
    }

    const existingByPath = new Map(
      state.files
        .map((f, idx) => (f.tabMode === 'original' ? [f.relativePath, idx] : null))
        .filter(Boolean)
    );

    parsedResults.forEach((pf) => {
      if (existingByPath.has(pf.relativePath)) {
        state.files[existingByPath.get(pf.relativePath)] = pf;
      } else {
        state.files.push(pf);
      }
    });

    if (state.activeIndex === -1 && state.files.length > 0) {
      state.activeIndex = 0;
    }

    renderAll();
    showToast(`Loaded ${parsedResults.length} .GSI file${parsedResults.length > 1 ? 's' : ''} (Read-Only).`);
  }

  // Recursively read dropped directories via FileSystemEntry API
  async function readEntryRecursively(entry) {
    if (entry.isFile) {
      return new Promise((resolve) => {
        entry.file(
          (file) => resolve([file]),
          () => resolve([])
        );
      });
    }
    if (entry.isDirectory) {
      const reader = entry.createReader();
      const allEntries = [];
      const readBatch = () =>
        new Promise((resolve) => {
          reader.readEntries(
            (entries) => {
              if (!entries.length) {
                resolve();
              } else {
                allEntries.push(...entries);
                readBatch().then(resolve);
              }
            },
            () => resolve()
          );
        });
      await readBatch();
      const nested = await Promise.all(allEntries.map(readEntryRecursively));
      return nested.flat();
    }
    return [];
  }

  // Caution Modal & Editing / Preview Tab Lifecycle
  function openEditCautionModal(targetIndex) {
    const target = state.files[targetIndex];
    if (!target || target.tabMode === 'editing') return;

    const base = getBaseName(target);
    const editingTabName = `${base}-Editing`;

    // If clicking Edit GSI on an original file that already has an active Editing tab, switch to it
    if (target.tabMode === 'original') {
      const existingEditingIdx = state.files.findIndex(
        (f) => f.tabMode === 'editing' && f.sourceRelativePath === target.relativePath
      );
      if (existingEditingIdx !== -1) {
        state.activeIndex = existingEditingIdx;
        renderAll();
        showToast(`Switched to existing ${editingTabName} tab.`);
        return;
      }

      // If a Preview tab already exists for this original file, target that preview tab for re-editing
      const existingPreviewIdx = state.files.findIndex(
        (f) => f.tabMode === 'preview' && f.sourceRelativePath === target.relativePath
      );
      if (existingPreviewIdx !== -1) {
        state.pendingEditSourceIndex = existingPreviewIdx;
      } else {
        state.pendingEditSourceIndex = targetIndex;
      }
    } else {
      // Target is a Preview tab — re-entering editing mode on it
      state.pendingEditSourceIndex = targetIndex;
    }

    cautionFileName.textContent = target.fileName;
    cautionEditingTabName.textContent = editingTabName;
    cautionOutputFileName.textContent = `${base}-Edited.GSI`;
    editCautionModal.classList.remove('hidden');
    confirmEditModalBtn.focus();
  }

  function closeEditCautionModal() {
    editCautionModal.classList.add('hidden');
    state.pendingEditSourceIndex = -1;
  }

  function confirmStartEditing() {
    const idx = state.pendingEditSourceIndex;
    const src = state.files[idx];
    closeEditCautionModal();
    if (!src) return;

    const base = getBaseName(src);
    const editingTabName = `${base}-Editing`;

    if (src.tabMode === 'preview') {
      // Switch the existing Preview tab directly back into Editing mode (preserving its edited data)
      src.tabMode = 'editing';
      src.fileName = editingTabName;
      state.activeIndex = idx;
      renderAll();
      showToast(`Re-opened "${editingTabName}" for editing. Click Save when done.`);
      return;
    }

    // Create a new temporary Editing tab right below the original file
    const copy = parseGSIFile(editingTabName, src.originalContent);
    copy.baseName = base;
    copy.sourceFileName = src.fileName;
    copy.sourceRelativePath = src.relativePath;
    copy.relativePath = `${src.relativePath}::working`;
    copy.tabMode = 'editing';
    copy.pristineOriginalContent = src.originalContent;

    const insertIdx = idx + 1;
    state.files.splice(insertIdx, 0, copy);
    state.activeIndex = insertIdx;
    state.sortCol = null;
    state.sortDir = 'asc';

    renderAll();
    showToast(`Created temporary editing tab "${editingTabName}". Original file remains read-only.`);
  }

  function saveEditingToPreview() {
    const pf = getActiveFile();
    if (!pf || pf.tabMode !== 'editing') return;

    // If user is currently in the Edit CSV / TXT tab, apply any pending textarea edits first
    if (state.activeTab === 'preview') {
      const result = applyEditedTableText(pf, exportEditor.value, {
        format: state.previewFormat,
        txtDelimiter: state.txtDelimiter,
        rowFilter: state.rowFilter,
      });
      if (result.error) {
        showToast(result.error);
        return;
      }
    }

    const base = getBaseName(pf);
    const previewTabName = `${base}-Preview`;
    const savedGsiText = serializeGSIFile(pf);

    // Re-parse the saved GSI text so the Preview tab behaves identically to a freshly imported .GSI file
    const previewObj = parseGSIFile(previewTabName, savedGsiText);
    previewObj.baseName = base;
    previewObj.sourceFileName = pf.sourceFileName;
    previewObj.sourceRelativePath = pf.sourceRelativePath;
    previewObj.relativePath = pf.relativePath;
    previewObj.tabMode = 'preview';
    previewObj.pristineOriginalContent = pf.pristineOriginalContent || pf.originalContent;
    previewObj.savedGsiContent = savedGsiText;

    // Replace XXXX-Editing in place with XXXX-Preview
    state.files[state.activeIndex] = previewObj;
    state.sortCol = null;
    state.sortDir = 'asc';

    renderAll();
    showToast(`Saved as "${previewTabName}" (Read-Only). You can now download ${base}-Edited.GSI.`);
  }

  function closeWorkingTab(tabIndex) {
    const target = state.files[tabIndex];
    if (!target || target.tabMode === 'original') return;

    const tabName = target.fileName;
    state.files.splice(tabIndex, 1);

    if (state.activeIndex === tabIndex) {
      state.activeIndex = Math.max(0, tabIndex - 1);
    } else if (state.activeIndex > tabIndex) {
      state.activeIndex -= 1;
    }
    if (state.files.length === 0) {
      state.activeIndex = -1;
    }

    renderAll();
    showToast(`Closed temporary tab "${tabName}".`);
  }

  // Rendering
  function renderAll() {
    const hasFiles = state.files.length > 0;
    const originalFilesCount = state.files.filter((f) => f.tabMode === 'original').length;
    clearAllBtn.disabled = !hasFiles;
    fileCountBadge.textContent = String(state.files.length);

    if (!hasFiles) {
      dropZone.classList.remove('hidden');
      viewerSection.classList.add('hidden');
      batchExportPanel.classList.add('hidden');
      fileListEl.innerHTML =
        '<div class="sidebar-empty">No <code>.GSI</code> files loaded yet. Choose a folder or drag &amp; drop files here.</div>';
      return;
    }

    dropZone.classList.add('hidden');
    viewerSection.classList.remove('hidden');
    batchExportPanel.classList.toggle('hidden', originalFilesCount < 2);

    renderSidebar();
    renderSummary();
    renderActiveTab();
  }

  function renderSidebar() {
    fileListEl.innerHTML = '';
    state.files.forEach((pf, idx) => {
      const item = document.createElement('div');
      const modeClass =
        pf.tabMode === 'editing'
          ? ' file-item-editing'
          : pf.tabMode === 'preview'
            ? ' file-item-preview'
            : '';
      item.className = `file-item${idx === state.activeIndex ? ' active' : ''}${modeClass}`;
      item.setAttribute('role', 'button');
      item.setAttribute('tabindex', '0');

      const tagClass =
        pf.instrumentCategory === 'Total Station'
          ? 'tag-ts'
          : pf.instrumentCategory === 'Digital Level'
            ? 'tag-level'
            : 'tag-general';

      let statusTag = '<span class="tag tag-readonly">Original</span>';
      if (pf.tabMode === 'editing') {
        statusTag = `<span class="tag tag-editing">Editing</span>${pf.isModified ? '<span class="tag tag-modified">Modified</span>' : ''}`;
      } else if (pf.tabMode === 'preview') {
        statusTag = '<span class="tag tag-saved">Preview</span>';
      }

      const closeBtnHtml =
        pf.tabMode !== 'original'
          ? '<button type="button" class="file-item-close" title="Close temporary tab" aria-label="Close temporary tab">&times;</button>'
          : '';

      item.innerHTML = `
        <div class="file-item-top">
          <span class="file-item-name">${escapeHtml(pf.fileName)}</span>
          ${closeBtnHtml}
        </div>
        <span class="file-item-meta">
          ${statusTag}
          <span class="tag ${tagClass}">${escapeHtml(pf.instrumentCategory)}</span>
          <span class="tag tag-count">${pf.totalRecords} rows</span>
        </span>
      `;

      const selectTab = () => {
        state.activeIndex = idx;
        state.sortCol = null;
        state.sortDir = 'asc';
        renderSidebar();
        renderSummary();
        renderActiveTab();
      };

      item.addEventListener('click', (e) => {
        if (e.target.closest('.file-item-close')) {
          e.stopPropagation();
          closeWorkingTab(idx);
          return;
        }
        selectTab();
      });

      item.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectTab();
        }
      });

      fileListEl.appendChild(item);
    });
  }

  function renderSummary() {
    const pf = getActiveFile();
    if (!pf) return;

    const isEditing = pf.tabMode === 'editing';
    const isPreview = pf.tabMode === 'preview';

    statFileName.textContent = pf.fileName;
    statFileName.title =
      pf.tabMode === 'original'
        ? pf.relativePath || pf.fileName
        : `${isPreview ? 'Read-only preview' : 'Temporary editing copy'} of ${pf.sourceFileName}`;

    if (isEditing) {
      modeBadge.textContent = 'Editing';
      modeBadge.className = 'tag tag-editing';
    } else if (isPreview) {
      modeBadge.textContent = 'Preview (Read-Only)';
      modeBadge.className = 'tag tag-saved';
    } else {
      modeBadge.textContent = 'Read-Only';
      modeBadge.className = 'tag tag-readonly';
    }

    modifiedBadge.classList.toggle('hidden', !isEditing || !pf.isModified);

    // Toolbar buttons by mode:
    // - Original: Edit GSI, Download .CSV, Download .TXT, Copy
    // - Editing:  Save, Download .CSV, Download .TXT, Reset, Copy
    // - Preview:  Edit GSI, Download XXX-Edited.GSI, Download .CSV, Download .TXT, Copy
    startEditBtn.classList.toggle('hidden', isEditing);
    saveEditBtn.classList.toggle('hidden', !isEditing);
    exportGsiBtn.classList.toggle('hidden', !isPreview);
    if (isPreview) {
      exportGsiBtnLabel.textContent = `Download ${getBaseName(pf)}-Edited.GSI`;
    }
    resetFileBtn.classList.toggle('hidden', !isEditing);

    previewTabBtn.textContent = isEditing ? 'Edit CSV / TXT' : 'CSV / TXT Preview';

    statEquipment.textContent = pf.equipment?.name || 'Not specified';
    statEquipment.title = pf.equipment?.name || '';
    statEquipmentSource.textContent =
      pf.equipment?.source && pf.equipment.source !== 'None'
        ? `Detected via ${pf.equipment.source}`
        : '';

    statInstrument.textContent = pf.instrumentCategory;
    statFormat.textContent = pf.formatVersion;
    statRecords.textContent = `${pf.totalRecords} (${pf.measurementCount} meas / ${pf.headerCount} hdr)`;
  }

  function getFilteredRecords(pf) {
    const q = state.searchQuery.trim().toLowerCase();
    let rows = pf.records.filter((r) => {
      if (state.rowFilter !== 'all' && r.rowType !== state.rowFilter) return false;
      if (!q) return true;
      if (String(r.blockNumber).includes(q)) return true;
      if (r.rawLine.toLowerCase().includes(q)) return true;
      return Object.values(r.fields).some((v) => String(v).toLowerCase().includes(q));
    });

    if (state.sortCol) {
      const colKey = state.sortCol;
      const dir = state.sortDir === 'asc' ? 1 : -1;
      rows = [...rows].sort((a, b) => {
        if (colKey === '__block') return (a.blockNumber - b.blockNumber) * dir;
        if (colKey === '__type') return a.rowType.localeCompare(b.rowType) * dir;
        const va = a.fields[colKey] || '';
        const vb = b.fields[colKey] || '';
        const na = parseFloat(va);
        const nb = parseFloat(vb);
        if (!Number.isNaN(na) && !Number.isNaN(nb) && /^-?\d+(\.\d+)?$/.test(va) && /^-?\d+(\.\d+)?$/.test(vb)) {
          return (na - nb) * dir;
        }
        return va.localeCompare(vb, undefined, { numeric: true }) * dir;
      });
    }

    return rows;
  }

  function renderActiveTab() {
    tabTable.classList.toggle('hidden', state.activeTab !== 'table');
    tabRaw.classList.toggle('hidden', state.activeTab !== 'raw');
    tabPreview.classList.toggle('hidden', state.activeTab !== 'preview');

    tabButtons.forEach((btn) => {
      const active = btn.dataset.tab === state.activeTab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    if (state.activeTab === 'table') renderTable();
    else if (state.activeTab === 'raw') renderRawInspector();
    else if (state.activeTab === 'preview') renderExportEditor();
  }

  function renderTable() {
    const pf = getActiveFile();
    if (!pf) return;

    const isEditing = pf.tabMode === 'editing';
    const isPreview = pf.tabMode === 'preview';

    tableHintBar.classList.toggle('is-editing', isEditing);
    tableHintBar.classList.toggle('is-preview', isPreview);

    if (isEditing) {
      tableHintBar.innerHTML = `<span><strong>Editing Mode (${escapeHtml(pf.fileName)}):</strong> Click any value cell to edit, then click <strong>Save</strong>. <span class="text-danger">⚠ Edit with extreme caution — data manipulation must be avoided at all costs.</span></span>`;
    } else if (isPreview) {
      tableHintBar.innerHTML = `<span><strong>Preview Mode (${escapeHtml(pf.fileName)} — Read-Only):</strong> Review all changes carefully (<span class="text-danger">data manipulation must be avoided at all costs</span>), then click <strong>Download ${escapeHtml(getBaseName(pf))}-Edited.GSI</strong> or <strong>Edit GSI</strong>.</span>`;
    } else {
      tableHintBar.innerHTML = '<span><strong>Read-Only View:</strong> Original data is protected from accidental edits. Click <strong>Edit GSI</strong> to create a temporary editable copy.</span>';
    }

    const rows = getFilteredRecords(pf);
    const activeColumns = pf.columns.filter((col) =>
      rows.some((r) => r.fields[col.key] !== undefined && r.fields[col.key] !== '')
    );

    const sortIndicator = (key) => {
      if (state.sortCol !== key) return '';
      return state.sortDir === 'asc' ? ' ▲' : ' ▼';
    };

    const headCells = [
      `<th data-sort="__block">Block${sortIndicator('__block')}</th>`,
      `<th data-sort="__type">Type${sortIndicator('__type')}</th>`,
      ...activeColumns.map((col) => {
        const unitStr = col.unit ? ` (${col.unit})` : '';
        return `<th data-sort="${escapeHtml(col.key)}" title="${escapeHtml(col.label)}">
          ${escapeHtml(col.shortLabel + unitStr)}<span class="th-wi">WI ${escapeHtml(col.key)}</span>${sortIndicator(col.key)}
        </th>`;
      }),
    ];
    tableHead.innerHTML = `<tr>${headCells.join('')}</tr>`;

    tableHead.querySelectorAll('th[data-sort]').forEach((th) => {
      th.addEventListener('click', () => {
        const key = th.dataset.sort;
        if (state.sortCol === key) {
          state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          state.sortCol = key;
          state.sortDir = 'asc';
        }
        renderTable();
      });
    });

    if (rows.length === 0) {
      tableBody.innerHTML = `<tr><td colspan="${activeColumns.length + 2}" style="text-align:center; padding: 28px; color: var(--text-muted);">No matching records found.</td></tr>`;
    } else {
      tableBody.innerHTML = '';
      rows.forEach((r) => {
        const tr = document.createElement('tr');
        if (r.rowType === 'header') tr.className = 'row-header';

        const typeLabel =
          r.rowType === 'measurement' ? 'Meas' : r.rowType === 'header' ? 'Header' : 'Other';

        const tdBlock = document.createElement('td');
        tdBlock.className = 'cell-mono';
        tdBlock.textContent = String(r.blockNumber);
        tr.appendChild(tdBlock);

        const tdType = document.createElement('td');
        tdType.innerHTML = `<span class="row-type-pill row-type-${r.rowType}">${typeLabel}</span>`;
        tr.appendChild(tdType);

        activeColumns.forEach((col) => {
          const td = document.createElement('td');
          const val = r.fields[col.key] !== undefined ? r.fields[col.key] : '';
          const word = r.words.find((w) => w.extWi === col.key);
          const isNum = col.type === 'distance' || col.type === 'coord' || col.type === 'angle';
          const baseCls = isNum ? 'cell-num' : col.type === 'id' || col.type === 'datetime' ? 'cell-mono' : '';
          td.className = `${baseCls}${isEditing ? ' cell-editable' : ''}${isEditing && word?.modified ? ' cell-modified' : ''}`;
          td.textContent = val;

          if (isEditing) {
            td.title = 'Click to edit value';
            td.addEventListener('click', () => startInlineCellEdit(td, pf, r, col.key));
          }
          tr.appendChild(td);
        });

        tableBody.appendChild(tr);
      });
    }

    const modeFooter = isEditing
      ? 'Temporary editing copy'
      : isPreview
        ? 'Read-only edited preview'
        : 'Read-only original';
    tableFooter.innerHTML = `
      <span>Showing <strong>${rows.length}</strong> of <strong>${pf.totalRecords}</strong> records</span>
      <span>${activeColumns.length} active columns • ${modeFooter}</span>
    `;
  }

  function startInlineCellEdit(td, pf, record, extWi) {
    if (pf.tabMode !== 'editing' || td.querySelector('input')) return;
    const originalVal = record.fields[extWi] !== undefined ? record.fields[extWi] : '';

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'cell-editor-input';
    input.value = originalVal;
    td.textContent = '';
    td.appendChild(input);
    input.focus();
    input.select();

    let finished = false;
    const commit = () => {
      if (finished) return;
      finished = true;
      const newVal = input.value;
      const changed = updateGSICell(pf, record, extWi, newVal);
      if (changed) {
        renderSidebar();
        renderSummary();
        renderTable();
        showToast(`Updated Block ${record.blockNumber} (WI ${extWi}) — click Save when ready.`);
      } else {
        td.textContent = originalVal;
      }
    };

    const cancel = () => {
      if (finished) return;
      finished = true;
      td.textContent = originalVal;
    };

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        cancel();
      }
    });

    input.addEventListener('blur', commit);
  }

  function getTokenClass(word) {
    if (word.wi === '11' || word.wi === '41') return 'tok-id';
    if (word.type === 'angle') return 'tok-angle';
    if (word.type === 'distance') return 'tok-dist';
    if (word.type === 'coord') return 'tok-coord';
    return 'tok-other';
  }

  function renderRawInspector() {
    const pf = getActiveFile();
    if (!pf) return;

    const rows = getFilteredRecords(pf);
    const html = rows
      .map((r) => {
        const tokensHtml = r.words
          .map((w) => {
            const unitPart = w.unit ? ` ${w.unit}` : '';
            const modNote = pf.tabMode === 'editing' && w.modified ? ' (Modified)' : '';
            const tooltip = `WI ${w.extWi} (${w.label}) → ${w.value}${unitPart}${modNote}`;
            const modClass = pf.tabMode === 'editing' && w.modified ? ' tok-modified' : '';
            return `<span class="gsi-token ${getTokenClass(w)}${modClass}" title="${escapeHtml(tooltip)}">${escapeHtml(w.raw)}</span>`;
          })
          .join('');
        return `
          <div class="raw-line">
            <span class="raw-line-num">${r.lineNumber}</span>
            <div class="raw-tokens">${tokensHtml}</div>
          </div>
        `;
      })
      .join('');

    rawInspector.innerHTML = html || '<div style="color: var(--text-muted); padding: 16px;">No matching lines.</div>';
  }

  function getCurrentExportOptions(formatOverride) {
    return {
      format: formatOverride || state.previewFormat,
      txtDelimiter: state.txtDelimiter,
      includeMetaCols: state.includeMetaCols,
      rowFilter: state.rowFilter,
    };
  }

  function renderExportEditor() {
    const pf = getActiveFile();
    if (!pf) return;

    const isEditing = pf.tabMode === 'editing';
    const isPreview = pf.tabMode === 'preview';

    previewCsvBtn.textContent = isEditing ? 'Edit .CSV' : 'Preview .CSV';
    previewTxtBtn.textContent = isEditing ? 'Edit .TXT' : 'Preview .TXT';

    previewCsvBtn.className = `btn btn-sm ${state.previewFormat === 'csv' ? 'btn-primary' : 'btn-secondary'}`;
    previewTxtBtn.className = `btn btn-sm ${state.previewFormat === 'txt' ? 'btn-primary' : 'btn-secondary'}`;

    exportEditor.readOnly = !isEditing;
    applyTextEditsBtn.classList.toggle('hidden', !isEditing);
    revertTextEditsBtn.classList.toggle('hidden', !isEditing);
    includeMetaColsWrap.classList.remove('hidden');

    editorNotice.classList.toggle('is-editing', isEditing);

    if (isEditing) {
      editorNotice.innerHTML =
        'Edit the <strong>.' +
        state.previewFormat.toUpperCase() +
        '</strong> text below and click <strong>Apply Edits to .GSI</strong> or <strong>Save</strong>. <span class="text-danger">⚠ Edit .GSI data with extreme caution — data manipulation must be avoided at all costs.</span>';
    } else if (isPreview) {
      editorNotice.innerHTML =
        '<strong>Read-Only Preview (' +
        escapeHtml(pf.fileName) +
        '):</strong> Verify all values carefully (<span class="text-danger">data manipulation must be avoided at all costs</span>), then click <strong>Download ' +
        escapeHtml(getBaseName(pf)) +
        '-Edited.GSI</strong> or <strong>Edit GSI</strong>.';
    } else {
      editorNotice.innerHTML =
        '<strong>Read-Only Preview:</strong> To edit this .' +
        state.previewFormat.toUpperCase() +
        ' and generate a modified <code>.GSI</code> file, click <strong>Edit GSI</strong> in the toolbar.';
    }

    exportEditor.value = exportGSIData(pf, getCurrentExportOptions(state.previewFormat));
  }

  // Event Listeners
  folderInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files.length > 0) {
      loadFileList(e.target.files);
      folderInput.value = '';
    }
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files.length > 0) {
      loadFileList(e.target.files);
      fileInput.value = '';
    }
  });

  clearAllBtn.addEventListener('click', () => {
    state.files = [];
    state.activeIndex = -1;
    state.searchQuery = '';
    searchInput.value = '';
    renderAll();
    showToast('Cleared all loaded files.');
  });

  // Edit GSI button, Save button & Caution Modal
  startEditBtn.addEventListener('click', () => {
    if (state.activeIndex >= 0) {
      openEditCautionModal(state.activeIndex);
    }
  });

  saveEditBtn.addEventListener('click', saveEditingToPreview);

  cancelEditModalBtn.addEventListener('click', closeEditCautionModal);
  confirmEditModalBtn.addEventListener('click', confirmStartEditing);

  editCautionModal.addEventListener('click', (e) => {
    if (e.target === editCautionModal) {
      closeEditCautionModal();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !editCautionModal.classList.contains('hidden')) {
      closeEditCautionModal();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      const pf = getActiveFile();
      if (pf && pf.tabMode === 'editing') {
        e.preventDefault();
        saveEditingToPreview();
      }
    }
  });

  // Drag and drop on whole document / dropzone
  ['dragenter', 'dragover'].forEach((evt) => {
    document.addEventListener(evt, (e) => {
      e.preventDefault();
      dropZone.classList.add('drag-over');
    });
  });

  ['dragleave', 'drop'].forEach((evt) => {
    document.addEventListener(evt, (e) => {
      e.preventDefault();
      if (evt === 'drop' || e.target === document.documentElement) {
        dropZone.classList.remove('drag-over');
      }
    });
  });

  document.addEventListener('drop', async (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');

    const items = e.dataTransfer?.items;
    if (items && items.length > 0 && typeof items[0].webkitGetAsEntry === 'function') {
      const entries = Array.from(items)
        .map((item) => item.webkitGetAsEntry())
        .filter(Boolean);
      const files = (await Promise.all(entries.map(readEntryRecursively))).flat();
      if (files.length > 0) {
        await loadFileList(files);
        return;
      }
    }

    if (e.dataTransfer?.files?.length) {
      await loadFileList(e.dataTransfer.files);
    }
  });

  // Tabs
  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeTab = btn.dataset.tab;
      renderActiveTab();
    });
  });

  // Filters & Controls
  searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderActiveTab();
  });

  rowFilterSelect.addEventListener('change', (e) => {
    state.rowFilter = e.target.value;
    renderActiveTab();
  });

  txtDelimiterSelect.addEventListener('change', (e) => {
    state.txtDelimiter = e.target.value;
    if (state.activeTab === 'preview') renderExportEditor();
  });

  includeMetaColsCheckbox.addEventListener('change', (e) => {
    state.includeMetaCols = e.target.checked;
    if (state.activeTab === 'preview') renderExportEditor();
  });

  previewCsvBtn.addEventListener('click', () => {
    state.previewFormat = 'csv';
    renderExportEditor();
  });

  previewTxtBtn.addEventListener('click', () => {
    state.previewFormat = 'txt';
    renderExportEditor();
  });

  // Apply CSV / TXT editor changes back to temporary editing copy
  applyTextEditsBtn.addEventListener('click', () => {
    const pf = getActiveFile();
    if (!pf || pf.tabMode !== 'editing') return;

    const result = applyEditedTableText(pf, exportEditor.value, {
      format: state.previewFormat,
      txtDelimiter: state.txtDelimiter,
      rowFilter: state.rowFilter,
    });

    if (result.error) {
      showToast(result.error);
      return;
    }

    if (result.updatedCells === 0) {
      showToast('No changes detected.');
      return;
    }

    renderSidebar();
    renderSummary();
    renderExportEditor();
    showToast(
      `Applied ${result.updatedCells} cell edit${result.updatedCells > 1 ? 's' : ''} — click Save to switch to ${getBaseName(pf)}-Preview.`
    );
  });

  revertTextEditsBtn.addEventListener('click', () => {
    renderExportEditor();
    showToast('Discarded unsaved editor draft.');
  });

  // Reset temporary editing copy back to untouched original
  resetFileBtn.addEventListener('click', () => {
    const pf = getActiveFile();
    if (!pf || pf.tabMode !== 'editing') return;
    const pristine = pf.pristineOriginalContent || pf.originalContent;
    const fresh = parseGSIFile(pf.fileName, pristine);
    fresh.baseName = pf.baseName;
    fresh.sourceFileName = pf.sourceFileName;
    fresh.sourceRelativePath = pf.sourceRelativePath;
    fresh.relativePath = pf.relativePath;
    fresh.tabMode = 'editing';
    fresh.pristineOriginalContent = pristine;
    state.files[state.activeIndex] = fresh;
    renderSidebar();
    renderSummary();
    renderActiveTab();
    showToast(`Reset "${pf.fileName}" back to original untouched data.`);
  });

  // Single-file Exports
  exportCsvBtn.addEventListener('click', () => {
    const pf = getActiveFile();
    if (!pf) return;
    const csv = exportGSIData(pf, getCurrentExportOptions('csv'));
    const outName = `${getExportStem(pf)}.csv`;
    triggerDownload(outName, csv, 'text/csv;charset=utf-8');
    showToast(`Downloaded ${outName}`);
  });

  exportTxtBtn.addEventListener('click', () => {
    const pf = getActiveFile();
    if (!pf) return;
    const txt = exportGSIData(pf, getCurrentExportOptions('txt'));
    const outName = `${getExportStem(pf)}.txt`;
    triggerDownload(outName, txt, 'text/plain;charset=utf-8');
    showToast(`Downloaded ${outName}`);
  });

  // Download Edited .GSI is ONLY available on a XXXX-Preview tab
  exportGsiBtn.addEventListener('click', () => {
    const pf = getActiveFile();
    if (!pf || pf.tabMode !== 'preview') return;
    const gsiText = pf.savedGsiContent || serializeGSIFile(pf);
    const outName = `${getBaseName(pf)}-Edited.GSI`;
    triggerDownload(outName, gsiText, 'text/plain;charset=utf-8');
    showToast(`Downloaded ${outName} (original ${pf.sourceFileName} untouched).`);
  });

  copyBtn.addEventListener('click', async () => {
    const pf = getActiveFile();
    if (!pf) return;
    const fmt = state.activeTab === 'preview' ? state.previewFormat : 'csv';
    const text = exportGSIData(pf, getCurrentExportOptions(fmt));
    try {
      await navigator.clipboard.writeText(text);
      showToast(`Copied ${fmt.toUpperCase()} data to clipboard.`);
    } catch {
      showToast('Clipboard copy blocked by browser.');
    }
  });

  // Batch Exports (original loaded files)
  exportAllCsvBtn.addEventListener('click', () => {
    const originals = state.files.filter((f) => f.tabMode === 'original');
    originals.forEach((pf, idx) => {
      const csv = exportGSIData(pf, getCurrentExportOptions('csv'));
      setTimeout(() => {
        triggerDownload(`${getBaseName(pf)}.csv`, csv, 'text/csv;charset=utf-8');
      }, idx * 180);
    });
    showToast(`Exporting ${originals.length} .CSV files...`);
  });

  exportAllTxtBtn.addEventListener('click', () => {
    const originals = state.files.filter((f) => f.tabMode === 'original');
    originals.forEach((pf, idx) => {
      const txt = exportGSIData(pf, getCurrentExportOptions('txt'));
      setTimeout(() => {
        triggerDownload(`${getBaseName(pf)}.txt`, txt, 'text/plain;charset=utf-8');
      }, idx * 180);
    });
    showToast(`Exporting ${originals.length} .TXT files...`);
  });

  exportCombinedCsvBtn.addEventListener('click', () => {
    const originals = state.files.filter((f) => f.tabMode === 'original');
    if (originals.length === 0) return;
    const csv = exportCombinedGSIData(originals, getCurrentExportOptions('csv'));
    triggerDownload('GSI_Combined.csv', csv, 'text/csv;charset=utf-8');
    showToast('Downloaded GSI_Combined.csv');
  });

  exportCombinedTxtBtn.addEventListener('click', () => {
    const originals = state.files.filter((f) => f.tabMode === 'original');
    if (originals.length === 0) return;
    const txt = exportCombinedGSIData(originals, getCurrentExportOptions('txt'));
    triggerDownload('GSI_Combined.txt', txt, 'text/plain;charset=utf-8');
    showToast('Downloaded GSI_Combined.txt');
  });
})();
