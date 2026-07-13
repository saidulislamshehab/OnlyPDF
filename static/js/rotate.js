/**
 * PDF Toolkit - Rotate PDF Frontend
 */

let uploadedFile = null;
let selectedPages = new Set();
let pageRotations = {}; // pageNum -> degrees rotated visually

document.addEventListener('DOMContentLoaded', () => {
    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('fileInput');
    
    setupDragAndDrop(dropzone, fileInput, (files) => {
        handleUpload(files[0]);
    });

    const rotateBtn = document.getElementById('rotateBtn');
    rotateBtn.addEventListener('click', processRotate);
    
    // Auto toggle scopes based on checked cards
    document.getElementById('applyScope').addEventListener('change', (e) => {
        const val = e.target.value;
        if (val === 'all') {
            document.querySelectorAll('.page-checkbox').forEach(cb => cb.checked = false);
            selectedPages.clear();
            updateGridSelectionStyles();
        }
    });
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
                
                // Fetch page previews for visual rotation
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
    document.getElementById('rotateOptions').style.display = 'block';
    
    fetch(`/api/preview/${filename}`)
        .then(res => res.json())
        .then(data => {
            pagesGrid.innerHTML = '';
            
            data.pages.forEach(page => {
                pageRotations[page.page_num] = 0;
                
                const card = document.createElement('div');
                card.className = 'thumbnail-card';
                card.id = `page-card-${page.page_num}`;
                card.dataset.pagenum = page.page_num;
                
                card.innerHTML = `
                    <div class="page-checkbox-wrapper">
                        <input type="checkbox" class="page-checkbox" data-pagenum="${page.page_num}">
                    </div>
                    <div class="thumbnail-rotate-overlay">
                        <button class="overlay-btn" onclick="quickRotate(${page.page_num}, 90); event.stopPropagation();" title="Rotate 90° CW">
                            <i class="fa-solid fa-rotate-right"></i>
                        </button>
                    </div>
                    <div class="thumbnail-img-wrapper">
                        <img src="${page.thumbnail}" class="thumbnail-img" id="thumb-img-${page.page_num}">
                    </div>
                    <div class="thumbnail-footer">
                        <span>Page ${page.page_num}</span>
                    </div>
                `;
                
                // Clicking card toggles selection (but skip if clicking button or checkbox)
                card.addEventListener('click', (e) => {
                    if (e.target.tagName === 'INPUT' || e.target.closest('.overlay-btn')) return;
                    togglePageSelection(page.page_num);
                });
                
                pagesGrid.appendChild(card);
            });
            
            // Set up checkbox event listeners
            document.querySelectorAll('.page-checkbox').forEach(cb => {
                cb.addEventListener('change', (e) => {
                    const pageNum = parseInt(e.target.dataset.pagenum);
                    if (e.target.checked) {
                        selectedPages.add(pageNum);
                    } else {
                        selectedPages.delete(pageNum);
                    }
                    updateGridSelectionStyles();
                });
            });
        })
        .catch(err => {
            showToast("Failed to generate page thumbnails.", "warning");
            pagesGrid.innerHTML = '<p style="grid-column: 1/-1; text-align: center; color: var(--text-muted);">Visual preview unavailable. You can still rotate the pages below.</p>';
        });
}

function togglePageSelection(pageNum) {
    const cb = document.querySelector(`.page-checkbox[data-pagenum="${pageNum}"]`);
    if (!cb) return;
    
    cb.checked = !cb.checked;
    if (cb.checked) {
        selectedPages.add(pageNum);
    } else {
        selectedPages.delete(pageNum);
    }
    
    updateGridSelectionStyles();
}

function updateGridSelectionStyles() {
    const applyScope = document.getElementById('applyScope');
    
    document.querySelectorAll('.thumbnail-card').forEach(card => {
        const pageNum = parseInt(card.dataset.pagenum);
        if (selectedPages.has(pageNum)) {
            card.classList.add('selected');
        } else {
            card.classList.remove('selected');
        }
    });
    
    if (selectedPages.size > 0) {
        applyScope.value = 'selected';
    } else {
        applyScope.value = 'all';
    }
}

// Visual helper to rotate on screen
function quickRotate(pageNum, degrees) {
    pageRotations[pageNum] = (pageRotations[pageNum] + degrees) % 360;
    const img = document.getElementById(`thumb-img-${pageNum}`);
    if (img) {
        img.style.transform = `rotate(${pageRotations[pageNum]}deg)`;
        img.style.transition = 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)';
    }
    
    // Auto select this page for rotation
    if (!selectedPages.has(pageNum)) {
        togglePageSelection(pageNum);
    }
}

function processRotate() {
    if (!uploadedFile) {
        showToast("Please upload a file first.", "warning");
        return;
    }
    
    const degree = parseInt(document.querySelector('input[name="rotateDegree"]:checked').value);
    const scope = document.getElementById('applyScope').value;
    
    const params = {
        file: uploadedFile.saved_name,
        degree: degree
    };
    
    if (scope === 'selected') {
        if (selectedPages.size === 0) {
            showToast("No pages selected. Please select pages or apply to 'All Pages'.", "warning");
            return;
        }
        params.pages = Array.from(selectedPages);
    }
    
    const rotateBtn = document.getElementById('rotateBtn');
    rotateBtn.disabled = true;
    rotateBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Rotating Pages...';
    
    fetch('/api/rotate', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(params)
    })
    .then(res => res.json())
    .then(data => {
        rotateBtn.disabled = false;
        rotateBtn.innerHTML = '<i class="fa-solid fa-rotate"></i> Apply Rotation & Save';
        
        if (data.error) {
            showToast(data.error, "danger");
        } else {
            // Success
            document.querySelector('.uploader-wrapper').style.display = 'none';
            document.getElementById('rotateOptions').style.display = 'none';
            
            const resultsArea = document.getElementById('resultsArea');
            resultsArea.style.display = 'flex';
            
            let rotatedDesc = scope === 'all' ? 'All pages rotated' : `${selectedPages.size} pages rotated`;
            document.getElementById('resultsDesc').textContent = `${rotatedDesc} by ${degree}°.`;
            
            const downloadBtn = document.getElementById('downloadBtn');
            downloadBtn.href = data.download_url;
            
            // Register download
            const outName = data.download_url.split('/').pop();
            registerActivity(outName, 'Rotate PDF', data.download_url);
            showToast("PDF rotated successfully!", "success");
        }
    })
    .catch(err => {
        rotateBtn.disabled = false;
        rotateBtn.innerHTML = '<i class="fa-solid fa-rotate"></i> Apply Rotation & Save';
        showToast("An error occurred during rotation.", "danger");
    });
}

function resetPage() {
    uploadedFile = null;
    selectedPages.clear();
    pageRotations = {};
    
    document.querySelector('.uploader-wrapper').style.display = 'block';
    document.getElementById('uploadQueue').innerHTML = '';
    document.getElementById('uploadQueue').style.display = 'none';
    document.getElementById('rotateOptions').style.display = 'none';
    document.getElementById('resultsArea').style.display = 'none';
    document.getElementById('pagesGrid').innerHTML = '';
    document.getElementById('fileInput').value = '';
    
    document.getElementById('applyScope').value = 'all';
    document.querySelectorAll('input[name="rotateDegree"]').forEach((rad, idx) => {
        rad.checked = idx === 0;
    });
}
