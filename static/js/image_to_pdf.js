/**
 * PDF Toolkit - Images to PDF Frontend
 */

let uploadedImages = []; // Array of { saved_name, original_name, size }

document.addEventListener('DOMContentLoaded', () => {
    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('fileInput');
    
    setupDragAndDrop(dropzone, fileInput, (files) => {
        handleUpload(files);
    });

    const convertBtn = document.getElementById('convertBtn');
    convertBtn.addEventListener('click', processConvert);
});

function handleUpload(files) {
    const allowed = ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'tiff'];
    const images = Array.from(files).filter(f => {
        const ext = f.name.split('.').pop().toLowerCase();
        return allowed.includes(ext);
    });
    
    if (images.length === 0) {
        showToast("Please select valid image files.", "warning");
        return;
    }

    const queue = document.getElementById('uploadQueue');
    queue.style.display = 'flex';
    
    images.forEach(file => {
        const itemIndex = uploadedImages.length + Math.random().toString(36).substr(2, 9);
        const item = document.createElement('div');
        item.className = 'queue-item';
        item.id = `upload-${itemIndex}`;
        item.innerHTML = `
            <i class="fa-solid fa-image file-icon"></i>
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
        
        // AJAX upload
        uploadFilesAjax([file],
            (percent) => {
                const bar = document.getElementById(`progress-${itemIndex}`);
                if (bar) bar.style.width = `${percent}%`;
            },
            (response) => {
                const bar = document.getElementById(`progress-${itemIndex}`);
                if (bar) bar.style.width = '100%';
                
                const fileInfo = response.files[0];
                uploadedImages.push(fileInfo);
                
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
    
    uploadedImages.forEach((img, index) => {
        const card = document.createElement('div');
        card.className = 'queue-item draggable-item';
        card.draggable = true;
        card.dataset.filename = img.saved_name;
        
        // Show image preview using Flask's static folder
        card.innerHTML = `
            <i class="fa-solid fa-grip-vertical drag-handle" style="cursor: grab; color: var(--text-muted)"></i>
            <div style="width: 48px; height: 48px; border-radius: var(--border-radius-sm); overflow: hidden; border: 1px solid var(--border-color); display: flex; align-items: center; justify-content: center; background-color: var(--input-bg);">
                <img src="/static/uploads/${img.saved_name}" style="width: 100%; height: 100%; object-fit: cover;">
            </div>
            <div class="file-details">
                <div class="file-name">${img.original_name}</div>
                <div class="file-info-row">
                    <span>${img.size}</span>
                </div>
            </div>
            <button class="remove-file-btn" onclick="removeUploadedImage(${index})">
                <i class="fa-solid fa-xmark"></i>
            </button>
        `;
        
        queue.appendChild(card);
    });
    
    addSortingListeners(queue);
    
    // Toggle options
    const options = document.getElementById('convertOptions');
    if (uploadedImages.length >= 1) {
        options.style.display = 'block';
    } else {
        options.style.display = 'none';
    }
}

function removeUploadedImage(index) {
    uploadedImages.splice(index, 1);
    renderSortableQueue();
    showToast("Image removed.", "info");
}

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
            
            // Rebuild list based on DOM order
            const currentItems = Array.from(container.querySelectorAll('.draggable-item'));
            const newOrder = currentItems.map(el => {
                const fn = el.dataset.filename;
                return uploadedImages.find(item => item.saved_name === fn);
            });
            uploadedImages = newOrder;
            renderSortableQueue();
        });
    });
}

function processConvert() {
    if (uploadedImages.length === 0) {
        showToast("Please upload at least one image.", "warning");
        return;
    }
    
    const convertBtn = document.getElementById('convertBtn');
    convertBtn.disabled = true;
    convertBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Converting to PDF...';
    
    const page_size = document.getElementById('pageSize').value;
    const orientation = document.getElementById('orientation').value;
    const margin = parseInt(document.getElementById('marginSize').value);
    
    fetch('/api/image-to-pdf', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            files: uploadedImages.map(img => img.saved_name),
            page_size: page_size,
            orientation: orientation,
            margin: margin
        })
    })
    .then(res => res.json())
    .then(data => {
        convertBtn.disabled = false;
        convertBtn.innerHTML = '<i class="fa-solid fa-file-pdf"></i> Convert Images to PDF';
        
        if (data.error) {
            showToast(data.error, "danger");
        } else {
            // Success
            document.querySelector('.uploader-wrapper').style.display = 'none';
            document.getElementById('convertOptions').style.display = 'none';
            
            const resultsArea = document.getElementById('resultsArea');
            resultsArea.style.display = 'flex';
            
            document.getElementById('statImagesConverted').textContent = uploadedImages.length;
            document.getElementById('resultsDesc').textContent = `Created a new PDF containing ${uploadedImages.length} images.`;
            
            const downloadBtn = document.getElementById('downloadBtn');
            downloadBtn.href = data.download_url;
            
            // Register download
            const outName = data.download_url.split('/').pop();
            registerActivity(outName, 'Images to PDF', data.download_url);
            showToast("Images converted to PDF successfully!", "success");
        }
    })
    .catch(err => {
        convertBtn.disabled = false;
        convertBtn.innerHTML = '<i class="fa-solid fa-file-pdf"></i> Convert Images to PDF';
        showToast("An error occurred during image conversion.", "danger");
    });
}

function resetPage() {
    uploadedImages = [];
    document.querySelector('.uploader-wrapper').style.display = 'block';
    document.getElementById('uploadQueue').innerHTML = '';
    document.getElementById('uploadQueue').style.display = 'none';
    document.getElementById('convertOptions').style.display = 'none';
    document.getElementById('resultsArea').style.display = 'none';
    document.getElementById('fileInput').value = '';
    
    // Reset inputs
    document.getElementById('pageSize').value = 'A4';
    document.getElementById('orientation').value = 'Portrait';
    document.getElementById('marginSize').value = '36';
}
