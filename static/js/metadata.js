/**
 * Premium PDF Toolkit - Metadata Script
 */

let uploadedPdfFiles = [];

document.addEventListener('DOMContentLoaded', () => {
    populateFilesDropdown();
});

function populateFilesDropdown() {
    const dropdown = document.getElementById('metaFileSelect');
    if (!dropdown) return;
    
    dropdown.innerHTML = '<option value="">-- Choose an uploaded file --</option>';
    
    fetch('/api/files/list')
        .then(res => res.json())
        .then(data => {
            uploadedPdfFiles = (data.files || []).filter(f => f.is_pdf);
            
            uploadedPdfFiles.forEach(file => {
                const opt = document.createElement('option');
                opt.value = file.saved_name;
                opt.textContent = `${file.original_name} (${file.size})`;
                dropdown.appendChild(opt);
            });
            
            // Set change event
            dropdown.addEventListener('change', (e) => {
                if (e.target.value) {
                    loadFileProperties(e.target.value);
                } else {
                    resetWorkspace();
                }
            });
        });
}

function handleNewUpload(input) {
    const files = input.files;
    if (files.length === 0) return;
    
    const file = files[0];
    if (!file.name.toLowerCase().endsWith('.pdf')) {
        showToast("Please upload a PDF file.", "warning");
        return;
    }
    
    showToast("Uploading PDF...", "info");
    
    uploadFilesAjax([file], 
        (percent) => {},
        (response) => {
            showToast("Upload completed successfully.", "success");
            const fileInfo = response.files[0];
            
            // Re-populate dropdown and auto select
            populateFilesDropdown();
            
            setTimeout(() => {
                const dropdown = document.getElementById('metaFileSelect');
                if (dropdown) {
                    dropdown.value = fileInfo.saved_name;
                    loadFileProperties(fileInfo.saved_name);
                }
            }, 600);
        },
        (errorMsg) => {
            showToast(errorMsg, "danger");
        }
    );
}

function loadFileProperties(filename) {
    const workspace = document.getElementById('metadataWorkspace');
    const emptyState = document.getElementById('metaEmptyState');
    
    if (!workspace || !emptyState) return;
    
    // Clear editable fields
    document.getElementById('editTitle').value = '';
    document.getElementById('editAuthor').value = '';
    document.getElementById('editSubject').value = '';
    document.getElementById('editKeywords').value = '';
    
    fetch(`/api/files/details/${filename}`)
        .then(res => res.json())
        .then(data => {
            if (data.error) {
                showToast(data.error, "danger");
                resetWorkspace();
                return;
            }
            
            // Show workspace
            workspace.style.display = 'grid';
            emptyState.style.display = 'none';
            
            // Display structural parameters
            document.getElementById('propVersion').textContent = data.pdf_version || 'Unknown';
            document.getElementById('propPages').textContent = data.page_count;
            document.getElementById('propEncryption').textContent = data.encryption || 'None';
            document.getElementById('propImages').textContent = data.image_count;
            document.getElementById('propCreated').textContent = parsePdfDate(data.creation_date);
            document.getElementById('propModified').textContent = parsePdfDate(data.modified_date);
            
            const fontsContainer = document.getElementById('propFonts');
            if (data.fonts && data.fonts.length > 0) {
                fontsContainer.textContent = data.fonts.join('\n');
            } else {
                fontsContainer.textContent = 'No embedded fonts found.';
            }
            
            // Pre-populate input edits
            document.getElementById('editTitle').value = data.title || '';
            document.getElementById('editAuthor').value = data.author || '';
            document.getElementById('editSubject').value = data.subject || '';
            document.getElementById('editKeywords').value = data.keywords || '';
        })
        .catch(err => {
            showToast("Failed to load PDF metadata.", "danger");
            resetWorkspace();
        });
}

function saveMetadata() {
    const dropdown = document.getElementById('metaFileSelect');
    if (!dropdown || !dropdown.value) {
        showToast("Please select a file first.", "warning");
        return;
    }
    
    const filename = dropdown.value;
    const title = document.getElementById('editTitle').value.trim();
    const author = document.getElementById('editAuthor').value.trim();
    const subject = document.getElementById('editSubject').value.trim();
    const keywords = document.getElementById('editKeywords').value.trim();
    
    const saveBtn = document.getElementById('saveMetaBtn');
    saveBtn.disabled = true;
    saveBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';
    
    fetch('/api/metadata/edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            file: filename,
            metadata: {
                title: title,
                author: author,
                subject: subject,
                keywords: keywords
            }
        })
    })
    .then(res => res.json())
    .then(data => {
        saveBtn.disabled = false;
        saveBtn.innerHTML = '<i class="fa-solid fa-cloud-arrow-down"></i> Save & Download';
        
        if (data.error) {
            showToast(data.error, "danger");
        } else {
            showToast("Metadata updated successfully! Downloading file...", "success");
            
            // Direct download link trigger
            const a = document.createElement('a');
            a.href = data.download_url;
            a.download = `meta_updated_${filename.split('_', 1)[0].length === 32 ? filename.split('_', 1)[1] : filename}`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            
            // Register Activity
            registerActivity(filename, 'Edit Metadata', data.download_url);
        }
    })
    .catch(err => {
        saveBtn.disabled = false;
        saveBtn.innerHTML = '<i class="fa-solid fa-cloud-arrow-down"></i> Save & Download';
        showToast("Network error occurred while saving.", "danger");
    });
}

function resetWorkspace() {
    const workspace = document.getElementById('metadataWorkspace');
    const emptyState = document.getElementById('metaEmptyState');
    if (workspace && emptyState) {
        workspace.style.display = 'none';
        emptyState.style.display = 'flex';
    }
}

function parsePdfDate(dateStr) {
    if (!dateStr) return 'Unknown';
    // Format is usually D:YYYYMMDDHHMMSS...
    if (dateStr.startsWith('D:')) {
        dateStr = dateStr.substr(2);
    }
    if (dateStr.length >= 8) {
        const y = dateStr.substr(0, 4);
        const m = dateStr.substr(4, 2);
        const d = dateStr.substr(6, 2);
        let h = '00', min = '00';
        if (dateStr.length >= 12) {
            h = dateStr.substr(8, 2);
            min = dateStr.substr(10, 2);
        }
        return `${d}/${m}/${y} ${h}:${min}`;
    }
    return dateStr;
}
