/**
 * PDF Toolkit - Advanced PDF Previewer Frontend
 */

let uploadedFile = null;
let currentPage = 1;
let totalPages = 1;
let zoomLevel = 1.0;
let isFullscreen = false;
let rotationDegree = 0;
let pageLayoutMode = 'single'; // single, double

document.addEventListener('DOMContentLoaded', () => {
    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('fileInput');
    
    setupDragAndDrop(dropzone, fileInput, (files) => {
        handleUpload(files[0]);
    });

    // Toolbar binds
    document.getElementById('prevPageBtn').addEventListener('click', () => changePage(currentPage - (pageLayoutMode === 'double' ? 2 : 1)));
    document.getElementById('nextPageBtn').addEventListener('click', () => changePage(currentPage + (pageLayoutMode === 'double' ? 2 : 1)));
    
    document.getElementById('zoomInBtn').addEventListener('click', () => adjustZoom(0.2));
    document.getElementById('zoomOutBtn').addEventListener('click', () => adjustZoom(-0.2));
    document.getElementById('zoomResetBtn').addEventListener('click', () => resetZoom());
    
    document.getElementById('fullscreenBtn').addEventListener('click', toggleFullscreen);
    
    // Add dynamic premium toolbar controls (Rotate & Layout mode)
    injectPremiumControls();

    // Keyboard navigation
    document.addEventListener('keydown', (e) => {
        if (!uploadedFile) return;
        
        if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
            changePage(currentPage - (pageLayoutMode === 'double' ? 2 : 1));
        } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
            changePage(currentPage + (pageLayoutMode === 'double' ? 2 : 1));
        } else if (e.key === 'Escape' && isFullscreen) {
            toggleFullscreen();
        } else if (e.key === 'r' || e.key === 'R') {
            rotatePage();
        }
    });
});

function injectPremiumControls() {
    const fullscreenBtn = document.getElementById('fullscreenBtn');
    if (!fullscreenBtn) return;
    
    // Create Rotate Button
    const rotateBtn = document.createElement('button');
    rotateBtn.className = 'toolbar-btn';
    rotateBtn.id = 'rotateBtn';
    rotateBtn.title = 'Rotate Page Clockwise (R)';
    rotateBtn.innerHTML = '<i class="fa-solid fa-rotate"></i>';
    rotateBtn.addEventListener('click', rotatePage);
    
    // Create Layout Button
    const layoutBtn = document.createElement('button');
    layoutBtn.className = 'toolbar-btn';
    layoutBtn.id = 'layoutBtn';
    layoutBtn.title = 'Toggle Double Page View';
    layoutBtn.innerHTML = '<i class="fa-solid fa-book-open"></i>';
    layoutBtn.addEventListener('click', togglePageLayout);
    
    // Insert before fullscreen
    fullscreenBtn.parentNode.insertBefore(rotateBtn, fullscreenBtn);
    fullscreenBtn.parentNode.insertBefore(layoutBtn, fullscreenBtn);
}

function handleUpload(file) {
    if (!file.name.toLowerCase().endsWith('.pdf')) {
        showToast("Please upload a valid PDF file.", "warning");
        return;
    }

    const queue = document.getElementById('uploadQueue');
    queue.style.display = 'flex';
    queue.innerHTML = `
        <div class="queue-item">
            <i class="fa-solid fa-file-pdf file-icon"></i>
            <div class="file-details">
                <div class="file-name">${file.name}</div>
                <div class="file-info-row">
                    <span class="file-size">${(file.size / (1024 * 1024)).toFixed(2)} MB</span>
                </div>
                <div class="upload-progress-container">
                    <div class="upload-progress-bar" id="progressBar"></div>
                </div>
            </div>
        </div>
    `;
    
    uploadFilesAjax([file],
        (percent) => {
            document.getElementById('progressBar').style.width = `${percent}%`;
        },
        (response) => {
            document.getElementById('progressBar').style.width = '100%';
            uploadedFile = response.files[0];
            
            setTimeout(() => {
                document.getElementById('uploaderWrapper').style.display = 'none';
                initPreviewer(uploadedFile);
            }, 500);
        },
        (errorMsg) => {
            showToast(errorMsg, "danger");
            resetPage();
        }
    );
}

function initPreviewer(file) {
    document.getElementById('previewLayout').style.display = 'grid';
    
    document.getElementById('metaFileName').textContent = file.original_name;
    document.getElementById('metaFileName').title = file.original_name;
    document.getElementById('metaFileSize').textContent = file.size;
    
    const thumbnailsStrip = document.getElementById('previewThumbnailsStrip');
    thumbnailsStrip.innerHTML = `<div class="skeleton" style="height: 120px; width: 100%;"></div>`;
    
    fetch(`/api/preview/${file.saved_name}`)
        .then(res => res.json())
        .then(data => {
            totalPages = data.page_count;
            document.getElementById('totalPagesNum').textContent = totalPages;
            
            thumbnailsStrip.innerHTML = '';
            
            data.pages.forEach(page => {
                const thumb = document.createElement('div');
                thumb.className = `preview-thumb-card ${page.page_num === 1 ? 'active' : ''}`;
                thumb.id = `thumb-card-${page.page_num}`;
                thumb.innerHTML = `
                    <img src="${page.thumbnail}" class="preview-thumb-img">
                    <div style="font-size: 0.75rem; font-weight:600; margin-top:4px;">${page.page_num}</div>
                `;
                thumb.addEventListener('click', () => {
                    changePage(page.page_num);
                });
                thumbnailsStrip.appendChild(thumb);
            });
            
            changePage(1);
        })
        .catch(err => {
            showToast("Failed to generate PDF preview.", "danger");
            resetPage();
        });
}

function changePage(pageNum) {
    if (pageNum < 1) pageNum = 1;
    if (pageNum > totalPages) pageNum = totalPages;
    
    currentPage = pageNum;
    
    // Toggle active state in thumbnail strip
    document.querySelectorAll('.preview-thumb-card').forEach(el => el.classList.remove('active'));
    
    if (pageLayoutMode === 'double') {
        document.getElementById('currentPageNum').textContent = `${currentPage}-${Math.min(currentPage + 1, totalPages)}`;
        
        const activeThumb1 = document.getElementById(`thumb-card-${currentPage}`);
        const activeThumb2 = document.getElementById(`thumb-card-${Math.min(currentPage + 1, totalPages)}`);
        if (activeThumb1) activeThumb1.classList.add('active');
        if (activeThumb2) activeThumb2.classList.add('active');
        if (activeThumb1) activeThumb1.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else {
        document.getElementById('currentPageNum').textContent = currentPage;
        const activeThumb = document.getElementById(`thumb-card-${pageNum}`);
        if (activeThumb) {
            activeThumb.classList.add('active');
            activeThumb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }
    
    renderMainPage(currentPage);
}

function renderMainPage(pageNum) {
    const container = document.getElementById('canvasContainer');
    const wrapper = document.getElementById('canvasWrapper');
    
    container.style.opacity = '0.7';
    wrapper.innerHTML = '';
    
    // Reset rotation style
    wrapper.style.transform = `scale(${zoomLevel})`;
    
    if (pageLayoutMode === 'double') {
        // Double Page View Layout
        wrapper.style.display = 'flex';
        wrapper.style.gap = '16px';
        wrapper.style.justifyContent = 'center';
        wrapper.style.alignItems = 'center';
        
        // Page 1
        const img1 = document.createElement('img');
        img1.className = 'viewport-canvas';
        img1.style.transform = `rotate(${rotationDegree}deg)`;
        img1.style.maxWidth = '48%';
        img1.src = `/api/page-image/${uploadedFile.saved_name}/${pageNum}?dpi=150`;
        wrapper.appendChild(img1);
        
        // Page 2 (if exists)
        if (pageNum + 1 <= totalPages) {
            const img2 = document.createElement('img');
            img2.className = 'viewport-canvas';
            img2.style.transform = `rotate(${rotationDegree}deg)`;
            img2.style.maxWidth = '48%';
            img2.src = `/api/page-image/${uploadedFile.saved_name}/${pageNum + 1}?dpi=150`;
            wrapper.appendChild(img2);
        }
        
        img1.onload = () => { container.style.opacity = '1'; };
    } else {
        // Single Page View Layout
        wrapper.style.display = 'block';
        
        const img = document.createElement('img');
        img.className = 'viewport-canvas';
        img.id = 'viewportCanvas';
        img.style.transform = `rotate(${rotationDegree}deg)`;
        img.src = `/api/page-image/${uploadedFile.saved_name}/${pageNum}?dpi=150`;
        wrapper.appendChild(img);
        
        img.onload = () => { container.style.opacity = '1'; };
    }
}

function rotatePage() {
    rotationDegree = (rotationDegree + 90) % 360;
    const images = document.querySelectorAll('.viewport-canvas');
    images.forEach(img => {
        img.style.transform = `rotate(${rotationDegree}deg)`;
    });
    showToast(`Rotated page view to ${rotationDegree}°`, "info", 1000);
}

function togglePageLayout() {
    const layoutBtn = document.getElementById('layoutBtn');
    if (pageLayoutMode === 'single') {
        pageLayoutMode = 'double';
        layoutBtn.innerHTML = '<i class="fa-solid fa-file"></i>';
        layoutBtn.title = 'Toggle Single Page View';
        showToast("Switched to Double Page mode", "success");
    } else {
        pageLayoutMode = 'single';
        layoutBtn.innerHTML = '<i class="fa-solid fa-book-open"></i>';
        layoutBtn.title = 'Toggle Double Page View';
        showToast("Switched to Single Page mode", "success");
    }
    changePage(currentPage);
}

function adjustZoom(amount) {
    zoomLevel = Math.max(0.5, Math.min(3.0, zoomLevel + amount));
    updateZoom();
}

function resetZoom() {
    zoomLevel = 1.0;
    updateZoom();
}

function updateZoom() {
    const wrapper = document.getElementById('canvasWrapper');
    if (wrapper) {
        wrapper.style.transform = `scale(${zoomLevel})`;
    }
    document.getElementById('zoomPercent').textContent = `${Math.round(zoomLevel * 100)}%`;
}

function toggleFullscreen() {
    const layout = document.getElementById('previewLayout');
    const icon = document.querySelector('#fullscreenBtn i');
    
    isFullscreen = !isFullscreen;
    
    if (isFullscreen) {
        layout.classList.add('fullscreen');
        icon.className = 'fa-solid fa-compress';
        showToast("Press ESC to exit fullscreen mode", "info", 2000);
    } else {
        layout.classList.remove('fullscreen');
        icon.className = 'fa-solid fa-expand';
    }
}

function resetPage() {
    uploadedFile = null;
    currentPage = 1;
    totalPages = 1;
    zoomLevel = 1.0;
    isFullscreen = false;
    rotationDegree = 0;
    
    const layout = document.getElementById('previewLayout');
    layout.classList.remove('fullscreen');
    layout.style.display = 'none';
    
    document.getElementById('uploaderWrapper').style.display = 'block';
    document.getElementById('uploadQueue').innerHTML = '';
    document.getElementById('uploadQueue').style.display = 'none';
    document.getElementById('fileInput').value = '';
    
    document.getElementById('previewThumbnailsStrip').innerHTML = '';
    
    updateZoom();
}
