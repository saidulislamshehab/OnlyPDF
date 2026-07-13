/**
 * Premium PDF Toolkit - File Manager Script
 */

let fmFiles = []; // Array of files fetched from server
let fmFavorites = JSON.parse(localStorage.getItem('fm_favorites') || '[]');

function initFileManager() {
    fetchFileList();
    
    // Register search listener
    const searchInput = document.getElementById('fmSearch');
    if (searchInput) {
        searchInput.addEventListener('input', renderFiles);
    }
    
    // Load layout preference
    const savedLayout = localStorage.getItem('fm_layout') || 'grid';
    toggleFmLayout(savedLayout);
}

function fetchFileList() {
    const container = document.getElementById('fmFilesContainer');
    if (!container) return;
    
    // Show skeleton loaders
    container.innerHTML = Array(4).fill(0).map(() => `
        <div class="file-item-card" style="pointer-events: none;">
            <div class="file-card-thumbnail skeleton" style="height: 120px; width: 100%;"></div>
            <div class="file-card-details">
                <div class="skeleton" style="height: 16px; width: 80%; margin-bottom: 6px;"></div>
                <div class="skeleton" style="height: 12px; width: 50%;"></div>
            </div>
        </div>
    `).join('');
    
    fetch('/api/files/list')
        .then(res => res.json())
        .then(data => {
            fmFiles = data.files || [];
            renderFiles();
        })
        .catch(err => {
            showToast("Failed to fetch files from server.", "danger");
            document.getElementById('fmFilesContainer').innerHTML = '';
            document.getElementById('fmEmptyState').style.display = 'flex';
        });
}

function toggleFmLayout(layout) {
    const container = document.getElementById('fmFilesContainer');
    const gridBtn = document.getElementById('fmViewGrid');
    const listBtn = document.getElementById('fmViewList');
    
    if (!container) return;
    
    localStorage.setItem('fm_layout', layout);
    
    if (layout === 'list') {
        container.className = 'files-list';
        if (gridBtn) gridBtn.classList.remove('active');
        if (listBtn) listBtn.classList.add('active');
    } else {
        container.className = 'files-grid';
        if (gridBtn) gridBtn.classList.add('active');
        if (listBtn) listBtn.classList.remove('active');
    }
    
    renderFiles();
}

function toggleFavorite(filename, e) {
    if (e) {
        e.stopPropagation();
        e.preventDefault();
    }
    
    const idx = fmFavorites.indexOf(filename);
    if (idx === -1) {
        fmFavorites.push(filename);
        showToast("Added to favorites.", "success");
    } else {
        fmFavorites.splice(idx, 1);
        showToast("Removed from favorites.", "info");
    }
    
    localStorage.setItem('fm_favorites', JSON.stringify(fmFavorites));
    renderFiles();
}

function onFmSortChange() {
    renderFiles();
}

function renderFiles() {
    const container = document.getElementById('fmFilesContainer');
    const emptyState = document.getElementById('fmEmptyState');
    if (!container) return;
    
    const searchQuery = document.getElementById('fmSearch')?.value.toLowerCase() || '';
    const sortBy = document.getElementById('fmSort')?.value || 'date_desc';
    const layout = localStorage.getItem('fm_layout') || 'grid';
    
    // 1. Filter
    let filtered = fmFiles.filter(file => {
        return file.original_name.toLowerCase().includes(searchQuery);
    });
    
    // 2. Sort
    filtered.sort((a, b) => {
        // Always place favorites on top
        const aFav = fmFavorites.includes(a.saved_name) ? 1 : 0;
        const bFav = fmFavorites.includes(b.saved_name) ? 1 : 0;
        if (aFav !== bFav) return bFav - aFav;
        
        if (sortBy === 'name_asc') {
            return a.original_name.localeCompare(b.original_name);
        } else if (sortBy === 'name_desc') {
            return b.original_name.localeCompare(a.original_name);
        } else if (sortBy === 'date_desc') {
            return b.created_at - a.created_at;
        } else if (sortBy === 'date_asc') {
            return a.created_at - b.created_at;
        } else if (sortBy === 'size_desc') {
            return b.size_bytes - a.size_bytes;
        } else if (sortBy === 'size_asc') {
            return a.size_bytes - b.size_bytes;
        }
        return 0;
    });
    
    if (filtered.length === 0) {
        container.innerHTML = '';
        emptyState.style.display = 'flex';
        return;
    }
    
    emptyState.style.display = 'none';
    container.innerHTML = '';
    
    filtered.forEach(file => {
        const isFav = fmFavorites.includes(file.saved_name);
        const starClass = isFav ? 'fa-solid' : 'fa-regular';
        
        if (layout === 'list') {
            // Render row item
            const row = document.createElement('div');
            row.className = 'file-item-row';
            row.onclick = () => openDetailsDrawer(file.saved_name);
            
            row.innerHTML = `
                <div class="file-row-info">
                    <i class="fa-solid ${isFav ? 'fa-star' : 'fa-file-pdf'} file-row-icon" style="${isFav ? 'color: #eab308;' : 'color: var(--danger);'}"></i>
                    <div class="file-row-name" title="${file.original_name}">${file.original_name}</div>
                </div>
                <div class="file-row-meta">
                    <span>${file.size}</span>
                    <span>•</span>
                    <span>${file.page_count} Pages</span>
                    <span>•</span>
                    <span>${new Date(file.created_at * 1000).toLocaleDateString()}</span>
                </div>
                <div class="file-row-actions" onclick="event.stopPropagation();">
                    <button class="file-card-btn" onclick="toggleFavorite('${file.saved_name}', event)" title="Favorite">
                        <i class="${starClass} fa-star" style="${isFav ? 'color: #eab308;' : ''}"></i>
                    </button>
                    <button class="file-card-btn" onclick="openRenameModal('${file.saved_name}', '${file.original_name}')" title="Rename">
                        <i class="fa-solid fa-pen"></i>
                    </button>
                    <button class="file-card-btn" onclick="duplicateFile('${file.saved_name}')" title="Duplicate">
                        <i class="fa-solid fa-copy"></i>
                    </button>
                    <button class="file-card-btn action-danger" onclick="deleteFile('${file.saved_name}')" title="Delete">
                        <i class="fa-solid fa-trash-can"></i>
                    </button>
                </div>
            `;
            container.appendChild(row);
        } else {
            // Render grid card
            const card = document.createElement('div');
            card.className = 'file-item-card';
            card.onclick = () => openDetailsDrawer(file.saved_name);
            
            // Get mini visual thumbnail if PDF
            let thumbnailContent = `<i class="fa-solid fa-file-pdf"></i>`;
            if (file.is_pdf) {
                // Fetch page-image as background or let it fallback to pdf icon
                thumbnailContent = `<img src="/api/page-image/${file.saved_name}/1?dpi=75" alt="Page 1 Preview" onerror="this.style.display='none'; this.nextElementSibling.style.display='block';"><i class="fa-solid fa-file-pdf" style="display:none;"></i>`;
            }
            
            card.innerHTML = `
                <i class="${starClass} fa-star file-favorite-indicator" onclick="toggleFavorite('${file.saved_name}', event)"></i>
                <div class="file-card-thumbnail">
                    ${thumbnailContent}
                </div>
                <div class="file-card-details">
                    <div class="file-card-name" title="${file.original_name}">${file.original_name}</div>
                    <div class="file-card-meta">
                        <span>${file.size}</span>
                        <span>${file.page_count} Pages</span>
                    </div>
                </div>
                <div class="file-card-actions" onclick="event.stopPropagation();">
                    <button class="file-card-btn" onclick="openRenameModal('${file.saved_name}', '${file.original_name}')" title="Rename">
                        <i class="fa-solid fa-pen"></i>
                    </button>
                    <button class="file-card-btn" onclick="duplicateFile('${file.saved_name}')" title="Duplicate">
                        <i class="fa-solid fa-copy"></i>
                    </button>
                    <button class="file-card-btn action-danger" onclick="deleteFile('${file.saved_name}')" title="Delete">
                        <i class="fa-solid fa-trash-can"></i>
                    </button>
                </div>
            `;
            container.appendChild(card);
        }
    });
}

// --- Drawer Open & Details ---
function openDetailsDrawer(filename) {
    const drawer = document.getElementById('detailsDrawer');
    const body = document.getElementById('drawerBody');
    if (!drawer || !body) return;
    
    drawer.classList.add('open');
    body.innerHTML = `
        <div style="display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 20px 0;">
            <i class="fa-solid fa-spinner fa-spin" style="font-size: 2rem; color: var(--accent-color);"></i>
            <span style="font-size: 0.85rem; color: var(--text-secondary);">Loading file details...</span>
        </div>
    `;
    
    fetch(`/api/files/details/${filename}`)
        .then(res => res.json())
        .then(data => {
            if (data.error) {
                body.innerHTML = `<div style="color: var(--danger); font-size: 0.875rem;">${data.error}</div>`;
                return;
            }
            
            let extraProperties = '';
            if (data.is_pdf !== false) {
                // PDF details
                extraProperties = `
                    <div class="drawer-meta-item">
                        <span class="drawer-meta-label">PDF Version</span>
                        <span class="drawer-meta-val">${data.pdf_version || 'Unknown'}</span>
                    </div>
                    <div class="drawer-meta-item">
                        <span class="drawer-meta-label">Pages</span>
                        <span class="drawer-meta-val">${data.page_count}</span>
                    </div>
                    <div class="drawer-meta-item">
                        <span class="drawer-meta-label">Author</span>
                        <span class="drawer-meta-val">${data.author || 'None'}</span>
                    </div>
                    <div class="drawer-meta-item">
                        <span class="drawer-meta-label">Encryption</span>
                        <span class="drawer-meta-val">${data.encryption || 'None'}</span>
                    </div>
                    <div class="drawer-meta-item">
                        <span class="drawer-meta-label">Embedded Images</span>
                        <span class="drawer-meta-val">${data.image_count}</span>
                    </div>
                    <div class="drawer-meta-item">
                        <span class="drawer-meta-label">Fonts Used</span>
                        <div class="drawer-meta-val" style="max-height: 100px; overflow-y: auto; font-family: monospace; font-size: 0.75rem;">
                            ${data.fonts && data.fonts.length > 0 ? data.fonts.join('<br>') : 'No embedded fonts'}
                        </div>
                    </div>
                `;
            } else {
                // Image details
                extraProperties = `
                    <div class="drawer-meta-item">
                        <span class="drawer-meta-label">Dimensions</span>
                        <span class="drawer-meta-val">${data.width} x ${data.height} px</span>
                    </div>
                    <div class="drawer-meta-item">
                        <span class="drawer-meta-label">Format</span>
                        <span class="drawer-meta-val">${data.format}</span>
                    </div>
                    <div class="drawer-meta-item">
                        <span class="drawer-meta-label">Color Mode</span>
                        <span class="drawer-meta-val">${data.mode}</span>
                    </div>
                `;
            }
            
            body.innerHTML = `
                <div class="drawer-meta-list">
                    <div class="drawer-meta-item">
                        <span class="drawer-meta-label">File Name</span>
                        <span class="drawer-meta-val" style="font-weight: 600;">${filename.split('_', 1)[0].length === 32 ? filename.split('_', 1)[1] : filename}</span>
                    </div>
                    <div class="drawer-meta-item">
                        <span class="drawer-meta-label">File Size</span>
                        <span class="drawer-meta-val">${data.size || formatBytes(data.size_bytes)}</span>
                    </div>
                    ${extraProperties}
                </div>
            `;
        })
        .catch(err => {
            body.innerHTML = `<div style="color: var(--danger); font-size: 0.875rem;">Failed to fetch file properties.</div>`;
        });
}

function closeDetailsDrawer() {
    const drawer = document.getElementById('detailsDrawer');
    if (drawer) drawer.classList.remove('open');
}

// --- Rename Operations ---
let fileToRename = '';
function openRenameModal(filename, currentName) {
    fileToRename = filename;
    const modal = document.getElementById('renameModal');
    const input = document.getElementById('renameInput');
    if (modal && input) {
        modal.style.display = 'flex';
        input.value = currentName.substring(0, currentName.lastIndexOf('.')) || currentName;
        input.focus();
    }
}

function closeRenameModal() {
    const modal = document.getElementById('renameModal');
    if (modal) modal.style.display = 'none';
}

function submitRename() {
    const newName = document.getElementById('renameInput').value.trim();
    if (!newName) {
        showToast("Please enter a valid name.", "warning");
        return;
    }
    
    fetch('/api/files/rename', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: fileToRename, new_name: newName })
    })
    .then(res => res.json())
    .then(data => {
        if (data.error) {
            showToast(data.error, "danger");
        } else {
            showToast("File renamed successfully.", "success");
            closeRenameModal();
            fetchFileList();
        }
    })
    .catch(err => {
        showToast("Error renaming file.", "danger");
    });
}

// --- Duplicate File ---
function duplicateFile(filename) {
    fetch('/api/files/duplicate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: filename })
    })
    .then(res => res.json())
    .then(data => {
        if (data.error) {
            showToast(data.error, "danger");
        } else {
            showToast("File duplicated.", "success");
            fetchFileList();
        }
    })
    .catch(err => {
        showToast("Error duplicating file.", "danger");
    });
}

// --- Delete File ---
function deleteFile(filename) {
    if (!confirm("Are you sure you want to permanently delete this file? This action is irreversible.")) {
        return;
    }
    
    fetch('/api/files/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: filename })
    })
    .then(res => res.json())
    .then(data => {
        if (data.error) {
            showToast(data.error, "danger");
        } else {
            showToast("File deleted.", "success");
            closeDetailsDrawer();
            
            // Remove from favorites if favorited
            const favIdx = fmFavorites.indexOf(filename);
            if (favIdx !== -1) {
                fmFavorites.splice(favIdx, 1);
                localStorage.setItem('fm_favorites', JSON.stringify(fmFavorites));
            }
            
            fetchFileList();
        }
    })
    .catch(err => {
        showToast("Error deleting file.", "danger");
    });
}

function formatBytes(bytes, decimals = 2) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}
