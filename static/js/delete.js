/**
 * PDF Toolkit - Delete Pages Frontend
 */

let uploadedFile = null;
let deletedPages = new Set(); // Set of 1-indexed page numbers to delete
let isSyncingInput = false;

document.addEventListener('DOMContentLoaded', () => {
    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('fileInput');
    
    setupDragAndDrop(dropzone, fileInput, (files) => {
        handleUpload(files[0]);
    });

    const deleteBtn = document.getElementById('deleteBtn');
    deleteBtn.addEventListener('click', processDelete);
    
    // Double bind the input box to page selection
    const deleteInput = document.getElementById('deleteInput');
    deleteInput.addEventListener('input', (e) => {
        if (isSyncingInput || !uploadedFile) return;
        
        const val = e.target.value;
        const parsed = parseRangeString(val, uploadedFile.page_count);
        
        deletedPages = parsed;
        updateCardStates();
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
    document.getElementById('deleteOptions').style.display = 'block';
    
    fetch(`/api/preview/${filename}`)
        .then(res => res.json())
        .then(data => {
            pagesGrid.innerHTML = '';
            
            data.pages.forEach(page => {
                const card = document.createElement('div');
                card.className = 'thumbnail-card';
                card.id = `page-card-${page.page_num}`;
                card.dataset.pagenum = page.page_num;
                
                card.innerHTML = `
                    <div class="page-checkbox-wrapper">
                        <input type="checkbox" class="page-checkbox" data-pagenum="${page.page_num}">
                    </div>
                    <div class="thumbnail-img-wrapper">
                        <img src="${page.thumbnail}" class="thumbnail-img">
                    </div>
                    <div class="thumbnail-footer">
                        <span>Page ${page.page_num}</span>
                    </div>
                `;
                
                card.addEventListener('click', (e) => {
                    if (e.target.tagName === 'INPUT') return;
                    togglePageDeletion(page.page_num);
                });
                
                pagesGrid.appendChild(card);
            });
            
            // Checkbox events
            document.querySelectorAll('.page-checkbox').forEach(cb => {
                cb.addEventListener('change', (e) => {
                    const pageNum = parseInt(e.target.dataset.pagenum);
                    if (e.target.checked) {
                        deletedPages.add(pageNum);
                    } else {
                        deletedPages.delete(pageNum);
                    }
                    syncInputBox();
                    updateCardStates();
                });
            });
        })
        .catch(err => {
            showToast("Failed to generate page thumbnails.", "warning");
            pagesGrid.innerHTML = '<p style="grid-column: 1/-1; text-align: center; color: var(--text-muted);">Visual preview unavailable. Enter page numbers manually above.</p>';
        });
}

function togglePageDeletion(pageNum) {
    const cb = document.querySelector(`.page-checkbox[data-pagenum="${pageNum}"]`);
    if (!cb) return;
    
    cb.checked = !cb.checked;
    if (cb.checked) {
        deletedPages.add(pageNum);
    } else {
        deletedPages.delete(pageNum);
    }
    
    syncInputBox();
    updateCardStates();
}

function updateCardStates() {
    document.querySelectorAll('.thumbnail-card').forEach(card => {
        const pageNum = parseInt(card.dataset.pagenum);
        const cb = card.querySelector('.page-checkbox');
        
        if (deletedPages.has(pageNum)) {
            card.classList.add('selected');
            if (cb) cb.checked = true;
        } else {
            card.classList.remove('selected');
            if (cb) cb.checked = false;
        }
    });
}

function syncInputBox() {
    isSyncingInput = true;
    const sorted = Array.from(deletedPages).sort((a, b) => a - b);
    
    // Group consecutive numbers into ranges for beautiful clean input strings
    const ranges = [];
    if (sorted.length > 0) {
        let start = sorted[0];
        let prev = sorted[0];
        
        for (let i = 1; i < sorted.length; i++) {
            if (sorted[i] === prev + 1) {
                prev = sorted[i];
            } else {
                ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
                start = sorted[i];
                prev = sorted[i];
            }
        }
        ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
    }
    
    document.getElementById('deleteInput').value = ranges.join(', ');
    isSyncingInput = false;
}

function parseRangeString(str, totalPages) {
    const pages = new Set();
    const parts = str.split(',');
    
    parts.forEach(part => {
        part = part.trim();
        if (!part) return;
        
        if (part.includes('-')) {
            const range = part.split('-');
            const start = parseInt(range[0]);
            const end = parseInt(range[1]);
            if (!isNaN(start) && !isNaN(end)) {
                const s = Math.max(1, Math.min(start, end));
                const e = Math.min(totalPages, Math.max(start, end));
                for (let i = s; i <= e; i++) {
                    pages.add(i);
                }
            }
        } else {
            const val = parseInt(part);
            if (!isNaN(val) && val >= 1 && val <= totalPages) {
                pages.add(val);
            }
        }
    });
    
    return pages;
}

function processDelete() {
    if (!uploadedFile) {
        showToast("Please upload a file first.", "warning");
        return;
    }
    
    const deleteStr = document.getElementById('deleteInput').value.trim();
    if (!deleteStr) {
        showToast("Please select at least one page to delete.", "warning");
        return;
    }
    
    // Check if user is attempting to delete all pages
    const parsedCount = parseRangeString(deleteStr, uploadedFile.page_count).size;
    if (parsedCount >= uploadedFile.page_count) {
        showToast("Cannot delete all pages of the PDF. At least one page must remain.", "warning");
        return;
    }
    
    const deleteBtn = document.getElementById('deleteBtn');
    deleteBtn.disabled = true;
    deleteBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Deleting Pages...';
    
    fetch('/api/delete', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            file: uploadedFile.saved_name,
            delete_str: deleteStr
        })
    })
    .then(res => res.json())
    .then(data => {
        deleteBtn.disabled = false;
        deleteBtn.innerHTML = '<i class="fa-solid fa-trash-can"></i> Delete Pages';
        
        if (data.error) {
            showToast(data.error, "danger");
        } else {
            // Success
            document.querySelector('.uploader-wrapper').style.display = 'none';
            document.getElementById('deleteOptions').style.display = 'none';
            
            const resultsArea = document.getElementById('resultsArea');
            resultsArea.style.display = 'flex';
            
            const deletedCount = parsedCount;
            const remainingCount = uploadedFile.page_count - deletedCount;
            
            document.getElementById('statPagesDeleted').textContent = deletedCount;
            document.getElementById('statRemainingPages').textContent = remainingCount;
            document.getElementById('resultsDesc').textContent = `Removed ${deletedCount} pages. Created a new PDF with ${remainingCount} pages.`;
            
            const downloadBtn = document.getElementById('downloadBtn');
            downloadBtn.href = data.download_url;
            
            // Register download
            const outName = data.download_url.split('/').pop();
            registerActivity(outName, 'Delete Pages', data.download_url);
            showToast("Pages deleted successfully!", "success");
        }
    })
    .catch(err => {
        deleteBtn.disabled = false;
        deleteBtn.innerHTML = '<i class="fa-solid fa-trash-can"></i> Delete Pages';
        showToast("An error occurred while deleting the pages.", "danger");
    });
}

function resetPage() {
    uploadedFile = null;
    deletedPages.clear();
    isSyncingInput = false;
    
    document.querySelector('.uploader-wrapper').style.display = 'block';
    document.getElementById('uploadQueue').innerHTML = '';
    document.getElementById('uploadQueue').style.display = 'none';
    document.getElementById('deleteOptions').style.display = 'none';
    document.getElementById('resultsArea').style.display = 'none';
    document.getElementById('pagesGrid').innerHTML = '';
    document.getElementById('fileInput').value = '';
    document.getElementById('deleteInput').value = '';
}
