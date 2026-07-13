/**
 * PDF Toolkit - PDF to Images Frontend
 */

let uploadedFile = null;

document.addEventListener('DOMContentLoaded', () => {
    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('fileInput');
    
    setupDragAndDrop(dropzone, fileInput, (files) => {
        handleUpload(files[0]);
    });

    const convertBtn = document.getElementById('convertBtn');
    convertBtn.addEventListener('click', processConvert);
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
                document.getElementById('pdfToImageOptions').style.display = 'block';
            }, 500);
        },
        (errorMsg) => {
            showToast(errorMsg, "danger");
            resetPage();
        }
    );
}

function processConvert() {
    if (!uploadedFile) {
        showToast("Please upload a file first.", "warning");
        return;
    }
    
    const format = document.getElementById('imageFormat').value;
    const dpi = parseInt(document.getElementById('imageDpi').value);
    
    const convertBtn = document.getElementById('convertBtn');
    convertBtn.disabled = true;
    convertBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Converting PDF... (This may take a moment on large files)';
    
    fetch('/api/pdf-to-image', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            file: uploadedFile.saved_name,
            format: format,
            dpi: dpi
        })
    })
    .then(res => res.json())
    .then(data => {
        convertBtn.disabled = false;
        convertBtn.innerHTML = '<i class="fa-solid fa-image"></i> Convert PDF to Images';
        
        if (data.error) {
            showToast(data.error, "danger");
        } else {
            // Success
            document.querySelector('.uploader-wrapper').style.display = 'none';
            document.getElementById('pdfToImageOptions').style.display = 'none';
            
            const resultsArea = document.getElementById('resultsArea');
            resultsArea.style.display = 'flex';
            
            document.getElementById('statPagesConverted').textContent = uploadedFile.page_count;
            document.getElementById('resultsDesc').textContent = `Successfully rendered ${uploadedFile.page_count} PDF pages into ${format} images.`;
            
            const downloadBtn = document.getElementById('downloadBtn');
            downloadBtn.href = data.download_url;
            
            // Register download
            const outName = data.download_url.split('/').pop();
            registerActivity(outName, 'PDF to Images', data.download_url);
            showToast("PDF converted to images successfully!", "success");
        }
    })
    .catch(err => {
        convertBtn.disabled = false;
        convertBtn.innerHTML = '<i class="fa-solid fa-image"></i> Convert PDF to Images';
        showToast("An error occurred during PDF conversion.", "danger");
    });
}

function resetPage() {
    uploadedFile = null;
    document.querySelector('.uploader-wrapper').style.display = 'block';
    document.getElementById('uploadQueue').innerHTML = '';
    document.getElementById('uploadQueue').style.display = 'none';
    document.getElementById('pdfToImageOptions').style.display = 'none';
    document.getElementById('resultsArea').style.display = 'none';
    document.getElementById('fileInput').value = '';
    
    // Reset options
    document.getElementById('imageFormat').value = 'PNG';
    document.getElementById('imageDpi').value = '150';
}
