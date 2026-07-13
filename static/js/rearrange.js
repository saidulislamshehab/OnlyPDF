/**
 * PDF Toolkit - Rearrange Pages Frontend
 */

let uploadedFile = null;

document.addEventListener('DOMContentLoaded', () => {
    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('fileInput');
    
    setupDragAndDrop(dropzone, fileInput, (files) => {
        handleUpload(files[0]);
    });

    const rearrangeBtn = document.getElementById('rearrangeBtn');
    rearrangeBtn.addEventListener('click', processRearrange);
});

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
                queue.innerHTML = `
                    <div class="queue-item">
                        <i class="fa-solid fa-file-pdf file-icon"></i>
                        <div class="file-details">
                            <div class="file-name">${uploadedFile.original_name}</div>
                            <div class="file-info-row">
                                <span>${uploadedFile.size}</span>
                                <span>•</span>
                                <span>${uploadedFile.page_count} Pages</span>
                            </div>
                        </div>
                        <button class="remove-file-btn" onclick="resetPage()">
                            <i class="fa-solid fa-xmark"></i>
                        </button>
                    </div>
                `;
                
                fetchPagePreviews(uploadedFile.saved_name);
            }, 500);
        },
        (errorMsg) => {
            showToast(errorMsg, "danger");
            resetPage();
        }
    );
}

function fetchPagePreviews(filename) {
    const pagesGrid = document.getElementById('pagesGrid');
    pagesGrid.innerHTML = `
        <div class="skeleton" style="grid-column: 1 / -1; height: 180px; border-radius: var(--border-radius-lg);"></div>
    `;
    document.getElementById('rearrangeOptions').style.display = 'block';
    
    fetch(`/api/preview/${filename}`)
        .then(res => res.json())
        .then(data => {
            pagesGrid.innerHTML = '';
            
            data.pages.forEach(page => {
                const card = document.createElement('div');
                card.className = 'thumbnail-card draggable-page';
                card.draggable = true;
                card.dataset.pageindex = page.page_num - 1; // 0-based index for backend
                
                card.innerHTML = `
                    <div class="thumbnail-img-wrapper">
                        <img src="${page.thumbnail}" class="thumbnail-img">
                    </div>
                    <div class="thumbnail-footer">
                        <span><i class="fa-solid fa-grip-vertical" style="color: var(--text-muted); margin-right: 4px;"></i> Page ${page.page_num}</span>
                    </div>
                `;
                
                pagesGrid.appendChild(card);
            });
            
            setupGridSorting(pagesGrid);
        })
        .catch(err => {
            showToast("Failed to generate page previews.", "warning");
            pagesGrid.innerHTML = '<p style="grid-column: 1/-1; text-align: center; color: var(--text-muted);">Visual rearrange is unavailable because page previews failed to load.</p>';
        });
}

function setupGridSorting(container) {
    let dragEl = null;
    
    container.addEventListener('dragstart', (e) => {
        const target = e.target.closest('.draggable-page');
        if (target) {
            dragEl = target;
            target.classList.add('dragging');
            e.dataTransfer.effectAllowed = 'move';
        }
    });
    
    container.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        
        const target = e.target.closest('.draggable-page');
        if (target && target !== dragEl) {
            const rect = target.getBoundingClientRect();
            // Determine if mouse is past the middle of the hovered card (horizontal/vertical hybrid check)
            const midX = rect.left + rect.width / 2;
            const midY = rect.top + rect.height / 2;
            const next = e.clientX > midX || e.clientY > midY;
            
            container.insertBefore(dragEl, next ? target.nextSibling : target);
        }
    });
    
    container.addEventListener('dragend', () => {
        if (dragEl) {
            dragEl.classList.remove('dragging');
            dragEl = null;
        }
    });
}

function processRearrange() {
    if (!uploadedFile) {
        showToast("Please upload a file first.", "warning");
        return;
    }
    
    const cards = Array.from(document.querySelectorAll('.draggable-page'));
    if (cards.length === 0) {
        showToast("No pages found to rearrange.", "warning");
        return;
    }
    
    const pageOrder = cards.map(card => parseInt(card.dataset.pageindex));
    
    const rearrangeBtn = document.getElementById('rearrangeBtn');
    rearrangeBtn.disabled = true;
    rearrangeBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving PDF...';
    
    fetch('/api/rearrange', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            file: uploadedFile.saved_name,
            order: pageOrder
        })
    })
    .then(res => res.json())
    .then(data => {
        rearrangeBtn.disabled = false;
        rearrangeBtn.innerHTML = '<i class="fa-solid fa-arrow-down-up-lock"></i> Save Reordered PDF';
        
        if (data.error) {
            showToast(data.error, "danger");
        } else {
            // Success
            document.querySelector('.uploader-wrapper').style.display = 'none';
            document.getElementById('rearrangeOptions').style.display = 'none';
            
            const resultsArea = document.getElementById('resultsArea');
            resultsArea.style.display = 'flex';
            
            document.getElementById('resultsDesc').textContent = `Rearranged ${pageOrder.length} pages into your custom order.`;
            
            const downloadBtn = document.getElementById('downloadBtn');
            downloadBtn.href = data.download_url;
            
            // Register download
            const outName = data.download_url.split('/').pop();
            registerActivity(outName, 'Rearrange Pages', data.download_url);
            showToast("PDF rearranged successfully!", "success");
        }
    })
    .catch(err => {
        rearrangeBtn.disabled = false;
        rearrangeBtn.innerHTML = '<i class="fa-solid fa-arrow-down-up-lock"></i> Save Reordered PDF';
        showToast("An error occurred while saving the rearranged PDF.", "danger");
    });
}

function resetPage() {
    uploadedFile = null;
    document.querySelector('.uploader-wrapper').style.display = 'block';
    document.getElementById('uploadQueue').innerHTML = '';
    document.getElementById('uploadQueue').style.display = 'none';
    document.getElementById('rearrangeOptions').style.display = 'none';
    document.getElementById('resultsArea').style.display = 'none';
    document.getElementById('pagesGrid').innerHTML = '';
    document.getElementById('fileInput').value = '';
}
