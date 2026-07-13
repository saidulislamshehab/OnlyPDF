/**
 * Premium PDF Toolkit - OCR Script
 */

let uploadedOcrFiles = [];
let ocrAvailable = true;

document.addEventListener('DOMContentLoaded', () => {
    checkOcrStatus();
    populateFilesDropdown();
});

function checkOcrStatus() {
    // Check OCR status on backend
    fetch('/api/ocr/status')
        .then(res => res.json())
        .then(data => {
            const banner = document.getElementById('ocrStatusBanner');
            const runBtn = document.getElementById('runOcrBtn');
            
            ocrAvailable = data.available;
            if (!ocrAvailable) {
                if (banner) banner.style.display = 'block';
                if (runBtn) runBtn.disabled = true;
            } else {
                if (banner) banner.style.display = 'none';
                if (runBtn) runBtn.disabled = false;
            }
        })
        .catch(() => {
            ocrAvailable = false;
            const banner = document.getElementById('ocrStatusBanner');
            const runBtn = document.getElementById('runOcrBtn');
            if (banner) banner.style.display = 'block';
            if (runBtn) runBtn.disabled = true;
        });
}

function populateFilesDropdown() {
    const dropdown = document.getElementById('ocrFileSelect');
    if (!dropdown) return;
    
    dropdown.innerHTML = '<option value="">-- Choose an uploaded file --</option>';
    
    fetch('/api/files/list')
        .then(res => res.json())
        .then(data => {
            uploadedOcrFiles = data.files || [];
            
            uploadedOcrFiles.forEach(file => {
                const opt = document.createElement('option');
                opt.value = file.saved_name;
                opt.textContent = `${file.original_name} (${file.size})`;
                dropdown.appendChild(opt);
            });
        });
}

function handleNewUpload(input) {
    const files = input.files;
    if (files.length === 0) return;
    
    const file = files[0];
    const allowed = ['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.bmp', '.tiff'];
    const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
    
    if (!allowed.includes(ext)) {
        showToast("Unsupported file format.", "warning");
        return;
    }
    
    showToast("Uploading file...", "info");
    
    uploadFilesAjax([file], 
        (percent) => {},
        (response) => {
            showToast("Upload completed successfully.", "success");
            const fileInfo = response.files[0];
            
            populateFilesDropdown();
            
            setTimeout(() => {
                const dropdown = document.getElementById('ocrFileSelect');
                if (dropdown) {
                    dropdown.value = fileInfo.saved_name;
                    onFileSelected();
                }
            }, 600);
        },
        (errorMsg) => {
            showToast(errorMsg, "danger");
        }
    );
}

function onFileSelected() {
    const dropdown = document.getElementById('ocrFileSelect');
    const workspace = document.getElementById('ocrWorkspace');
    const emptyState = document.getElementById('ocrEmptyState');
    
    if (!dropdown || !workspace || !emptyState) return;
    
    const filename = dropdown.value;
    if (!filename) {
        workspace.style.display = 'none';
        emptyState.style.display = 'flex';
        return;
    }
    
    workspace.style.display = 'flex';
    emptyState.style.display = 'none';
    
    // Reset output block
    document.getElementById('ocrOutputBox').style.display = 'none';
    document.getElementById('ocrOutputText').value = '';
    
    // Find file info
    const file = uploadedOcrFiles.find(f => f.saved_name === filename);
    if (file) {
        document.getElementById('ocrSelName').textContent = file.original_name;
        document.getElementById('ocrSelType').textContent = file.is_pdf ? 'PDF Document' : 'Image File';
        document.getElementById('ocrSelSize').textContent = file.size;
        document.getElementById('ocrSelPages').textContent = file.is_pdf ? file.page_count : '1 Page';
    }
}

function runOcr() {
    if (!ocrAvailable) {
        showToast("OCR features are currently unavailable. Please install Tesseract.", "warning");
        return;
    }
    
    const dropdown = document.getElementById('ocrFileSelect');
    if (!dropdown || !dropdown.value) {
        showToast("Please select a file first.", "warning");
        return;
    }
    
    const filename = dropdown.value;
    const mode = document.querySelector('input[name="ocrMode"]:checked').value;
    const lang = document.getElementById('ocrLanguage').value;
    
    const runBtn = document.getElementById('runOcrBtn');
    runBtn.disabled = true;
    runBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Running OCR Scanner...';
    
    showToast("Starting OCR recognition. This may take a moment...", "info");
    
    fetch('/api/ocr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            file: filename,
            mode: mode,
            lang: lang
        })
    })
    .then(res => res.json())
    .then(data => {
        runBtn.disabled = false;
        runBtn.innerHTML = '<i class="fa-solid fa-expand"></i> Run OCR Recognition';
        
        if (data.error) {
            showToast(data.error, "danger");
        } else {
            showToast("OCR processing completed successfully!", "success");
            
            // 1. Download result file
            const a = document.createElement('a');
            a.href = data.download_url;
            a.download = mode === 'text' ? 'extracted_ocr.txt' : `searchable_${filename.split('_', 1)[0].length === 32 ? filename.split('_', 1)[1] : filename}`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            
            // 2. Show text if text mode
            if (mode === 'text' && data.text) {
                const outputBox = document.getElementById('ocrOutputBox');
                const outputText = document.getElementById('ocrOutputText');
                outputBox.style.display = 'flex';
                outputText.value = data.text;
                outputText.scrollIntoView({ behavior: 'smooth' });
            }
            
            registerActivity(filename, 'OCR Recognition', data.download_url);
        }
    })
    .catch(err => {
        runBtn.disabled = false;
        runBtn.innerHTML = '<i class="fa-solid fa-expand"></i> Run OCR Recognition';
        showToast("Network error occurred during OCR recognition.", "danger");
    });
}

function copyOcrText() {
    const textEl = document.getElementById('ocrOutputText');
    if (!textEl || !textEl.value) return;
    
    textEl.select();
    document.execCommand('copy');
    showToast("Extracted text copied to clipboard.", "success");
}
