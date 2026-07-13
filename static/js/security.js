/**
 * Premium PDF Toolkit - Security Script
 */

let uploadedPdfFiles = [];

document.addEventListener('DOMContentLoaded', () => {
    populateFilesDropdown();
});

function populateFilesDropdown() {
    const dropdown = document.getElementById('securityFileSelect');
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
            
            // Re-populate dropdown and select it
            populateFilesDropdown();
            
            setTimeout(() => {
                const dropdown = document.getElementById('securityFileSelect');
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
    const dropdown = document.getElementById('securityFileSelect');
    const workspace = document.getElementById('securityWorkspace');
    const emptyState = document.getElementById('securityEmptyState');
    
    if (!dropdown || !workspace || !emptyState) return;
    
    const filename = dropdown.value;
    if (!filename) {
        workspace.style.display = 'none';
        emptyState.style.display = 'flex';
        return;
    }
    
    workspace.style.display = 'grid';
    emptyState.style.display = 'none';
    
    // Clear passwords
    document.getElementById('userPassword').value = '';
    document.getElementById('ownerPassword').value = '';
    document.getElementById('decryptPassword').value = '';
    
    // Fetch file encryption status
    fetch(`/api/files/details/${filename}`)
        .then(res => res.json())
        .then(data => {
            const decryptRequired = document.getElementById('decryptRequired');
            const decryptNotNeeded = document.getElementById('decryptNotNeeded');
            
            if (data.is_encrypted) {
                decryptRequired.style.display = 'flex';
                decryptNotNeeded.style.display = 'none';
            } else {
                decryptRequired.style.display = 'none';
                decryptNotNeeded.style.display = 'block';
            }
        })
        .catch(err => {
            showToast("Failed to fetch file encryption details.", "danger");
        });
}

function encryptFile() {
    const dropdown = document.getElementById('securityFileSelect');
    if (!dropdown || !dropdown.value) {
        showToast("Please select a file first.", "warning");
        return;
    }
    
    const filename = dropdown.value;
    const userPassword = document.getElementById('userPassword').value;
    const ownerPassword = document.getElementById('ownerPassword').value;
    const allowPrint = document.getElementById('allowPrinting').checked;
    const allowCopy = document.getElementById('allowCopying').checked;
    const allowEdit = document.getElementById('allowEditing').checked;
    
    if (!userPassword) {
        showToast("Please provide at least a Document Open Password.", "warning");
        return;
    }
    
    showToast("Applying security settings...", "info");
    
    fetch('/api/security/protect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            file: filename,
            password: userPassword,
            owner_password: ownerPassword,
            allow_printing: allowPrint,
            allow_copying: allowCopy,
            allow_editing: allowEdit
        })
    })
    .then(res => res.json())
    .then(data => {
        if (data.error) {
            showToast(data.error, "danger");
        } else {
            showToast("PDF encrypted successfully! Downloading...", "success");
            
            const a = document.createElement('a');
            a.href = data.download_url;
            a.download = `secured_${filename.split('_', 1)[0].length === 32 ? filename.split('_', 1)[1] : filename}`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            
            registerActivity(filename, 'Encrypt PDF', data.download_url);
            onFileSelected(); // Reload state
        }
    })
    .catch(err => {
        showToast("Network error occurred during encryption.", "danger");
    });
}

function decryptFile() {
    const dropdown = document.getElementById('securityFileSelect');
    if (!dropdown || !dropdown.value) {
        showToast("Please select a file first.", "warning");
        return;
    }
    
    const filename = dropdown.value;
    const password = document.getElementById('decryptPassword').value;
    
    if (!password) {
        showToast("Please enter the decryption password.", "warning");
        return;
    }
    
    showToast("Decrypting PDF...", "info");
    
    fetch('/api/security/remove', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            file: filename,
            password: password
        })
    })
    .then(res => res.json())
    .then(data => {
        if (data.error) {
            showToast(data.error, "danger");
        } else {
            showToast("Password removed successfully! Downloading unlocked PDF...", "success");
            
            const a = document.createElement('a');
            a.href = data.download_url;
            a.download = `unlocked_${filename.split('_', 1)[0].length === 32 ? filename.split('_', 1)[1] : filename}`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            
            registerActivity(filename, 'Decrypt PDF', data.download_url);
            
            // Re-authenticate state
            setTimeout(() => {
                onFileSelected();
            }, 600);
        }
    })
    .catch(err => {
        showToast("Network error occurred during decryption.", "danger");
    });
}
