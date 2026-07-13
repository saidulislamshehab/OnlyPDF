/**
 * PDF Toolkit - Compress PDF Frontend
 */

let uploadedFile = null;

document.addEventListener('DOMContentLoaded', () => {
    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('fileInput');
    
    setupDragAndDrop(dropzone, fileInput, (files) => {
        handleUpload(files[0]);
    });

    // Level toggles styling
    const radios = document.querySelectorAll('input[name="compressLevel"]');
    radios.forEach(radio => {
        radio.addEventListener('change', (e) => {
            document.querySelectorAll('.radio-card').forEach(card => card.classList.remove('selected'));
            e.target.closest('.radio-card').classList.add('selected');
        });
    });

    const compressBtn = document.getElementById('compressBtn');
    if (compressBtn) {
        compressBtn.addEventListener('click', processCompress);
    }
    
    // Choose from existing files
    setupExistingFilesSelect((fileInfo) => {
        showCompressOptions(fileInfo);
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
            setTimeout(() => {
                showCompressOptions(response.files[0]);
            }, 500);
        },
        (errorMsg) => {
            showToast(errorMsg, "danger");
            resetPage();
        }
    );
}

function showCompressOptions(fileInfo) {
    uploadedFile = fileInfo;
    const queue = document.getElementById('uploadQueue');
    queue.style.display = 'flex';
    queue.innerHTML = `
        <div class="queue-item">
            <i class="fa-solid fa-file-pdf file-icon"></i>
            <div class="file-details">
                <div class="file-name">${fileInfo.original_name}</div>
                <div class="file-info-row">
                    <span>Size: ${fileInfo.size}</span>
                    <span>•</span>
                    <span>Pages: ${fileInfo.page_count}</span>
                </div>
            </div>
            <button class="remove-file-btn" onclick="resetPage()">
                <i class="fa-solid fa-xmark"></i>
            </button>
        </div>
    `;
    document.getElementById('compressOptions').style.display = 'block';
    
    // Hide selector if visible
    const existingSel = document.querySelector('.existing-files-select-container');
    if (existingSel) existingSel.style.display = 'none';
}

function processCompress() {
    if (!uploadedFile) {
        showToast("Please upload a file first.", "warning");
        return;
    }
    
    const level = document.querySelector('input[name="compressLevel"]:checked').value;
    
    const compressBtn = document.getElementById('compressBtn');
    compressBtn.disabled = true;
    compressBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Compressing PDF... (This may take a moment)';
    
    fetch('/api/compress', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            file: uploadedFile.saved_name,
            level: level
        })
    })
    .then(res => res.json())
    .then(data => {
        compressBtn.disabled = false;
        compressBtn.innerHTML = '<i class="fa-solid fa-file-contract"></i> Compress PDF';
        
        if (data.error) {
            showToast(data.error, "danger");
        } else {
            // Success
            document.querySelector('.uploader-wrapper').style.display = 'none';
            document.getElementById('compressOptions').style.display = 'none';
            
            const resultsArea = document.getElementById('resultsArea');
            resultsArea.style.display = 'flex';
            
            // Calculate saving ratio
            const origBytes = data.original_size_bytes;
            const compBytes = data.compressed_size_bytes;
            const reduction = Math.max(0, ((origBytes - compBytes) / origBytes) * 100);
            
            document.getElementById('statOrigSize').textContent = data.original_size;
            document.getElementById('statCompSize').textContent = data.compressed_size;
            document.getElementById('statSavings').textContent = `${reduction.toFixed(0)}%`;
            
            document.getElementById('resultsDesc').textContent = `Successfully reduced file size by ${reduction.toFixed(0)}%!`;
            
            const downloadBtn = document.getElementById('downloadBtn');
            downloadBtn.href = data.download_url;
            
            // Register download
            const outName = data.download_url.split('/').pop();
            registerActivity(outName, 'Compress PDF', data.download_url);
            showToast("PDF compression complete!", "success");
        }
    })
    .catch(err => {
        compressBtn.disabled = false;
        compressBtn.innerHTML = '<i class="fa-solid fa-file-contract"></i> Compress PDF';
        showToast("An error occurred while compressing the file.", "danger");
    });
}

function resetPage() {
    uploadedFile = null;
    document.querySelector('.uploader-wrapper').style.display = 'block';
    document.getElementById('uploadQueue').innerHTML = '';
    document.getElementById('uploadQueue').style.display = 'none';
    document.getElementById('compressOptions').style.display = 'none';
    document.getElementById('resultsArea').style.display = 'none';
    document.getElementById('fileInput').value = '';
    
    // Show selector if hidden
    const existingSel = document.querySelector('.existing-files-select-container');
    if (existingSel) existingSel.style.display = 'flex';
    
    // Reset options
    document.getElementById('lblMedium').click();
}
