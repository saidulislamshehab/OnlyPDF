/**
 * OnlyPDF - Merge PDF Frontend
 */

let uploadedFiles = []; // Array of saved file info objects: { saved_name, original_name, size }

document.addEventListener('DOMContentLoaded', () => {
    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('fileInput');
    
    setupDragAndDrop(dropzone, fileInput, (files) => {
        handleUpload(files);
    });

    const mergeBtn = document.getElementById('mergeBtn');
    mergeBtn.addEventListener('click', processMerge);
});

function handleUpload(files) {
    // Only allow PDFs for merging
    const pdfs = Array.from(files).filter(f => f.name.toLowerCase().endsWith('.pdf'));
    if (pdfs.length === 0) {
        showToast("Please select valid PDF files.", "warning");
        return;
    }

    const queue = document.getElementById('uploadQueue');
    queue.style.display = 'flex';
    
    // Create queue items for files with progress bars
    pdfs.forEach(file => {
        const itemIndex = uploadedFiles.length + Math.random().toString(36).substr(2, 9);
        const item = document.createElement('div');
        item.className = 'queue-item';
        item.id = `upload-${itemIndex}`;
        item.innerHTML = `
            <i class="fa-solid fa-file-pdf file-icon"></i>
            <div class="file-details">
                <div class="file-name">${file.name}</div>
                <div class="file-info-row">
                    <span class="file-size">${(file.size / (1024 * 1024)).toFixed(2)} MB</span>
                </div>
                <div class="upload-progress-container">
                    <div class="upload-progress-bar" id="progress-${itemIndex}"></div>
                </div>
            </div>
        `;
        queue.appendChild(item);
        
        // Start AJAX Upload
        uploadFilesAjax([file], 
            (percent) => {
                const bar = document.getElementById(`progress-${itemIndex}`);
                if (bar) bar.style.width = `${percent}%`;
            },
            (response) => {
                const bar = document.getElementById(`progress-${itemIndex}`);
                if (bar) bar.style.width = '100%';
                
                // Add to uploadedFiles
                const fileInfo = response.files[0];
                uploadedFiles.push(fileInfo);
                
                // Replace progress bar with visual cues
                setTimeout(() => {
                    renderSortableQueue();
                }, 500);
            },
            (errorMsg) => {
                showToast(errorMsg, "danger");
                const itemEl = document.getElementById(`upload-${itemIndex}`);
                if (itemEl) itemEl.remove();
            }
        );
    });
}

function renderSortableQueue() {
    const queue = document.getElementById('uploadQueue');
    queue.innerHTML = '';
    
    uploadedFiles.forEach((file, index) => {
        const item = document.createElement('div');
        item.className = 'queue-item draggable-item';
        item.draggable = true;
        item.dataset.filename = file.saved_name;
        item.dataset.index = index;
        
        item.innerHTML = `
            <i class="fa-solid fa-grip-vertical drag-handle" style="cursor: grab; color: var(--text-muted)"></i>
            <i class="fa-solid fa-file-pdf file-icon"></i>
            <div class="file-details">
                <div class="file-name">${file.original_name}</div>
                <div class="file-info-row">
                    <span>${file.size}</span>
                    <span>•</span>
                    <span>${file.page_count} Pages</span>
                </div>
            </div>
            <button class="remove-file-btn" onclick="removeUploadedFile(${index})">
                <i class="fa-solid fa-xmark"></i>
            </button>
        `;
        
        queue.appendChild(item);
    });
    
    // Add sorting listeners
    addSortingListeners(queue);
    
    // Toggle options
    const options = document.getElementById('mergeOptions');
    if (uploadedFiles.length >= 2) {
        options.style.display = 'block';
    } else {
        options.style.display = 'none';
    }
}

function removeUploadedFile(index) {
    uploadedFiles.splice(index, 1);
    renderSortableQueue();
    showToast("File removed.", "info");
}

// --- Drag & Drop Sort Engine ---
function addSortingListeners(container) {
    let dragEl = null;
    
    const items = container.querySelectorAll('.draggable-item');
    items.forEach(item => {
        item.addEventListener('dragstart', (e) => {
            dragEl = item;
            item.classList.add('dragging');
            e.dataTransfer.effectAllowed = 'move';
        });
        
        item.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            
            const target = e.target.closest('.draggable-item');
            if (target && target !== dragEl) {
                const rect = target.getBoundingClientRect();
                const next = (e.clientY - rect.top) / (rect.bottom - rect.top) > 0.5;
                container.insertBefore(dragEl, next ? target.nextSibling : target);
            }
        });
        
        item.addEventListener('dragend', () => {
            dragEl.classList.remove('dragging');
            
            // Rebuild uploadedFiles array based on DOM order
            const currentItems = Array.from(container.querySelectorAll('.draggable-item'));
            const newOrder = currentItems.map(el => {
                const fn = el.dataset.filename;
                return uploadedFiles.find(item => item.saved_name === fn);
            });
            uploadedFiles = newOrder;
            
            // Re-render to update removal indexes
            renderSortableQueue();
        });
    });
}

function processMerge() {
    if (uploadedFiles.length < 2) {
        showToast("Please upload at least 2 PDF files to merge.", "warning");
        return;
    }
    
    const mergeBtn = document.getElementById('mergeBtn');
    mergeBtn.disabled = true;
    mergeBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Merging PDFs...';
    
    const filesToMerge = uploadedFiles.map(f => f.saved_name);
    
    fetch('/api/merge', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ files: filesToMerge })
    })
    .then(res => res.json())
    .then(data => {
        mergeBtn.disabled = false;
        mergeBtn.innerHTML = '<i class="fa-solid fa-object-group"></i> Merge PDFs';
        
        if (data.error) {
            showToast(data.error, "danger");
        } else {
            // Success
            document.querySelector('.uploader-wrapper').style.display = 'none';
            document.getElementById('mergeOptions').style.display = 'none';
            
            const resultsArea = document.getElementById('resultsArea');
            resultsArea.style.display = 'flex';
            
            document.getElementById('statFilesMerged').textContent = filesToMerge.length;
            document.getElementById('resultsDesc').textContent = `Combined ${filesToMerge.length} PDFs into a single file.`;
            
            const downloadBtn = document.getElementById('downloadBtn');
            downloadBtn.href = data.download_url;
            
            // Register download in activity logger
            registerActivity(`merged_${new Date().getTime().toString().substr(-4)}.pdf`, 'Merge PDF', data.download_url);
            showToast("PDF merged successfully. Processed with OnlyPDF. Download is ready.", "success");
        }
    })
    .catch(err => {
        mergeBtn.disabled = false;
        mergeBtn.innerHTML = '<i class="fa-solid fa-object-group"></i> Merge PDFs';
        showToast("A network error occurred during merging.", "danger");
    });
}

function resetPage() {
    uploadedFiles = [];
    document.querySelector('.uploader-wrapper').style.display = 'block';
    document.getElementById('uploadQueue').innerHTML = '';
    document.getElementById('uploadQueue').style.display = 'none';
    document.getElementById('mergeOptions').style.display = 'none';
    document.getElementById('resultsArea').style.display = 'none';
    document.getElementById('fileInput').value = '';
}
