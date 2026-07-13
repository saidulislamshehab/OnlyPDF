/**
 * PDF Toolkit - Split PDF Frontend
 */

let uploadedFile = null; // Object: { saved_name, original_name, size, page_count }

document.addEventListener('DOMContentLoaded', () => {
    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('fileInput');
    
    setupDragAndDrop(dropzone, fileInput, (files) => {
        handleUpload(files[0]);
    });

    // Option toggles
    const radios = document.querySelectorAll('input[name="splitMode"]');
    radios.forEach(radio => {
        radio.addEventListener('change', (e) => {
            const mode = e.target.value;
            
            // Manage dynamic fields
            document.getElementById('rangeInputGroup').style.display = (mode === 'range') ? 'flex' : 'none';
            document.getElementById('everyNInputGroup').style.display = (mode === 'every_n') ? 'flex' : 'none';
            
            // Manage UI selection classes
            document.querySelectorAll('.radio-card').forEach(card => card.classList.remove('selected'));
            e.target.closest('.radio-card').classList.add('selected');
        });
    });

    const splitBtn = document.getElementById('splitBtn');
    splitBtn.addEventListener('click', processSplit);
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
            
            // Show details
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
                document.getElementById('splitOptions').style.display = 'block';
            }, 500);
        },
        (errorMsg) => {
            showToast(errorMsg, "danger");
            resetPage();
        }
    );
}

function processSplit() {
    if (!uploadedFile) {
        showToast("Please upload a file first.", "warning");
        return;
    }
    
    const mode = document.querySelector('input[name="splitMode"]:checked').value;
    const params = {
        file: uploadedFile.saved_name,
        mode: mode
    };
    
    if (mode === 'range') {
        const range = document.getElementById('rangeInput').value.trim();
        if (!range) {
            showToast("Please specify the page range (e.g. 1-3, 5).", "warning");
            return;
        }
        params.range = range;
    } else if (mode === 'every_n') {
        const n = document.getElementById('everyNInput').value;
        if (!n || n <= 0) {
            showToast("N must be 1 or higher.", "warning");
            return;
        }
        params.n = parseInt(n);
    }
    
    const splitBtn = document.getElementById('splitBtn');
    splitBtn.disabled = true;
    splitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Splitting PDF...';
    
    fetch('/api/split', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(params)
    })
    .then(res => res.json())
    .then(data => {
        splitBtn.disabled = false;
        splitBtn.innerHTML = '<i class="fa-solid fa-scissors"></i> Split PDF';
        
        if (data.error) {
            showToast(data.error, "danger");
        } else {
            // Success
            document.querySelector('.uploader-wrapper').style.display = 'none';
            document.getElementById('splitOptions').style.display = 'none';
            
            const resultsArea = document.getElementById('resultsArea');
            resultsArea.style.display = 'flex';
            
            let label = "ZIP archive of split files";
            if (data.download_url.endsWith('.pdf')) {
                label = "split page range PDF";
            }
            
            document.getElementById('resultsDesc').textContent = `Document split complete. Served as a ${label}.`;
            
            const downloadBtn = document.getElementById('downloadBtn');
            downloadBtn.href = data.download_url;
            downloadBtn.textContent = data.download_url.endsWith('.zip') 
                ? 'Download Split ZIP Archive' 
                : 'Download Split PDF';
                
            // Register download
            const outName = data.download_url.split('/').pop();
            registerActivity(outName, 'Split PDF', data.download_url);
            showToast("PDF split completed successfully!", "success");
        }
    })
    .catch(err => {
        splitBtn.disabled = false;
        splitBtn.innerHTML = '<i class="fa-solid fa-scissors"></i> Split PDF';
        showToast("An error occurred while splitting the file.", "danger");
    });
}

function resetPage() {
    uploadedFile = null;
    document.querySelector('.uploader-wrapper').style.display = 'block';
    document.getElementById('uploadQueue').innerHTML = '';
    document.getElementById('uploadQueue').style.display = 'none';
    document.getElementById('splitOptions').style.display = 'none';
    document.getElementById('resultsArea').style.display = 'none';
    document.getElementById('fileInput').value = '';
    
    // Reset options
    document.getElementById('rangeInput').value = '';
    document.getElementById('everyNInput').value = '2';
    document.getElementById('lblRange').click();
}
