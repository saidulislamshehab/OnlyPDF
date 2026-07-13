/**
 * PDF Toolkit - Core Javascript
 * Global functionality: theme control, responsive navigation, notifications, 
 * and upload utils.
 */

document.addEventListener('DOMContentLoaded', () => {
    initThemeControl();
    initMobileNav();
    initSystemTime();
    initAccentControl();
});

function initAccentControl() {
    const accent = localStorage.getItem('accent') || 'blue';
    document.documentElement.setAttribute('data-accent', accent);
}

// --- Theme Controller ---
function initThemeControl() {
    const themeBtn = document.getElementById('themeToggleBtn');
    if (!themeBtn) return;

    const themes = ['light', 'dark'];
    
    themeBtn.addEventListener('click', () => {
        const currentTheme = document.documentElement.getAttribute('data-theme');
        let nextTheme = 'light';
        
        if (currentTheme === 'light') {
            nextTheme = 'dark';
        }
        
        document.documentElement.setAttribute('data-theme', nextTheme);
        localStorage.setItem('theme', nextTheme);
        
        showToast(`Switched to ${nextTheme} mode`, 'info');
    });
}

// --- Responsive Sidebar Nav ---
function initMobileNav() {
    const sidebar = document.getElementById('sidebar');
    const toggleBtn = document.getElementById('mobileToggleBtn');
    const closeBtn = document.getElementById('mobileCloseBtn');
    
    if (!sidebar) return;
    
    if (toggleBtn) {
        toggleBtn.addEventListener('click', () => {
            sidebar.classList.add('open');
        });
    }
    
    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            sidebar.classList.remove('open');
        });
    }
    
    // Close sidebar on tapping backdrop outside
    document.addEventListener('click', (e) => {
        if (window.innerWidth <= 768 && sidebar.classList.contains('open')) {
            if (!sidebar.contains(e.target) && !toggleBtn.contains(e.target)) {
                sidebar.classList.remove('open');
            }
        }
    });
}

// --- Live clock in Navbar ---
function initSystemTime() {
    const clockEl = document.getElementById('systemTime');
    if (!clockEl) return;
    
    const updateTime = () => {
        const now = new Date();
        clockEl.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    };
    
    updateTime();
    setInterval(updateTime, 1000);
}

// --- Global Toast Notification System ---
/**
 * Triggers a beautiful toast notification.
 * @param {string} message - Text message to show.
 * @param {'success'|'warning'|'danger'|'info'} type - Type of toast alert.
 * @param {number} duration - Delay in ms before toast expires.
 */
function showToast(message, type = 'info', duration = 4000) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    let iconClass = 'fa-info-circle';
    if (type === 'success') iconClass = 'fa-circle-check';
    if (type === 'warning') iconClass = 'fa-triangle-exclamation';
    if (type === 'danger') iconClass = 'fa-circle-exclamation';
    
    toast.innerHTML = `
        <i class="fa-solid ${iconClass} toast-icon"></i>
        <div class="toast-message">${message}</div>
    `;
    
    container.appendChild(toast);
    
    // Auto remove
    setTimeout(() => {
        toast.style.animation = 'toast-in 0.3s reverse forwards';
        toast.addEventListener('animationend', () => {
            toast.remove();
        });
    }, duration);
}

// --- Global AJAX Upload Handler ---
/**
 * Uploads a list of files to the backend.
 * @param {FileList|File[]} files - Files to upload.
 * @param {function} onProgress - Callback for progress events: (percent).
 * @param {function} onSuccess - Callback when finished: (data).
 * @param {function} onError - Callback when failed: (errorMsg).
 */
function uploadFilesAjax(files, onProgress, onSuccess, onError) {
    if (files.length === 0) return;
    
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    
    for (let i = 0; i < files.length; i++) {
        formData.append('files', files[i]);
    }
    
    xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable) {
            const percent = Math.round((e.loaded / e.total) * 100);
            if (onProgress) onProgress(percent);
        }
    });
    
    xhr.addEventListener('readystatechange', () => {
        if (xhr.readyState === XMLHttpRequest.DONE) {
            const status = xhr.status;
            if (status >= 200 && status < 300) {
                try {
                    const data = JSON.parse(xhr.responseText);
                    if (onSuccess) onSuccess(data);
                } catch (e) {
                    if (onError) onError("Failed to parse server response.");
                }
            } else {
                try {
                    const errorResponse = JSON.parse(xhr.responseText);
                    if (onError) onError(errorResponse.error || "Server error occurred during upload.");
                } catch (e) {
                    if (onError) onError("An error occurred during file upload.");
                }
            }
        }
    });
    
    xhr.open('POST', '/api/upload');
    xhr.send(formData);
}

// --- Local Storage Activity Logging ---
function registerActivity(name, type, url) {
    try {
        let activity = JSON.parse(localStorage.getItem('pdf_activity') || '[]');
        activity.unshift({
            name: name,
            type: type,
            url: url,
            timestamp: new Date().getTime()
        });
        if (activity.length > 10) {
            activity.pop();
        }
        localStorage.setItem('pdf_activity', JSON.stringify(activity));
    } catch (e) {
        console.error("Failed to log activity: ", e);
    }
}

// --- Drag & Drop UI Helpers ---
function setupDragAndDrop(dropzoneEl, fileInputEl, onFilesSelected) {
    if (!dropzoneEl || !fileInputEl) return;
    
    // Clicking the dropzone opens file input selector
    dropzoneEl.addEventListener('click', () => {
        fileInputEl.click();
    });
    
    fileInputEl.addEventListener('change', () => {
        if (fileInputEl.files.length > 0) {
            onFilesSelected(fileInputEl.files);
        }
    });
    
    // Drag events
    ['dragenter', 'dragover'].forEach(eventName => {
        dropzoneEl.addEventListener(eventName, (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropzoneEl.classList.add('dragover');
        }, false);
    });
    
    ['dragleave', 'drop'].forEach(eventName => {
        dropzoneEl.addEventListener(eventName, (e) => {
            e.preventDefault();
            e.stopPropagation();
            dropzoneEl.classList.remove('dragover');
        }, false);
    });
    
    dropzoneEl.addEventListener('drop', (e) => {
        const dt = e.dataTransfer;
        const files = dt.files;
        if (files.length > 0) {
            onFilesSelected(files);
        }
    }, false);
}

// --- Choose from Existing Files Selector ---
function setupExistingFilesSelect(callback) {
    const dropzone = document.getElementById('dropzone');
    if (!dropzone) return;
    
    // Fetch file list
    fetch('/api/files/list')
        .then(res => res.json())
        .then(data => {
            const fileInput = document.getElementById('fileInput');
            const acceptAttr = fileInput ? fileInput.getAttribute('accept') || '' : '';
            const isPdfOnly = acceptAttr.includes('.pdf') && !acceptAttr.includes('image');
            const isImageOnly = acceptAttr.includes('image') && !acceptAttr.includes('.pdf');
            
            let files = data.files || [];
            if (isPdfOnly) {
                files = files.filter(f => f.is_pdf);
            } else if (isImageOnly) {
                files = files.filter(f => !f.is_pdf);
            }
            
            if (files.length === 0) return;
            
            const container = document.createElement('div');
            container.className = 'existing-files-select-container';
            container.style.marginTop = '16px';
            container.style.display = 'flex';
            container.style.flexDirection = 'column';
            container.style.alignItems = 'center';
            container.style.gap = '8px';
            container.style.width = '100%';
            
            const label = document.createElement('label');
            label.className = 'form-label';
            label.style.margin = '0';
            label.style.fontSize = '0.85rem';
            label.style.color = 'var(--text-secondary)';
            label.textContent = 'Or select a previously uploaded file:';
            
            const select = document.createElement('select');
            select.className = 'form-control';
            select.style.width = 'auto';
            select.style.minWidth = '280px';
            select.style.padding = '8px 12px';
            select.style.fontSize = '0.875rem';
            select.style.background = 'var(--input-bg)';
            select.style.border = '1px solid var(--border-color)';
            select.style.borderRadius = 'var(--border-radius-sm)';
            select.style.color = 'var(--text-primary)';
            
            const defaultOption = document.createElement('option');
            defaultOption.value = '';
            defaultOption.textContent = '-- Select file --';
            select.appendChild(defaultOption);
            
            files.forEach(f => {
                const opt = document.createElement('option');
                opt.value = JSON.stringify(f);
                opt.textContent = `${f.original_name} (${f.size})`;
                select.appendChild(opt);
            });
            
            select.addEventListener('change', (e) => {
                if (e.target.value) {
                    const fileInfo = JSON.parse(e.target.value);
                    callback(fileInfo);
                    select.value = ''; // Reset selection
                }
            });
            
            container.appendChild(label);
            container.appendChild(select);
            
            // Insert after the dropzone element
            dropzone.parentNode.insertBefore(container, dropzone.nextSibling);
        })
        .catch(err => {
            console.error("Error setting up existing files selector: ", err);
        });
}

// --- Dynamic Hook for Existing File Selectors on Tool Pages ---
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        const dropzone = document.getElementById('dropzone');
        if (!dropzone) return;
        
        // 1. Merge page
        if (typeof window.uploadedFiles !== 'undefined' && typeof window.renderSortableQueue === 'function') {
            setupExistingFilesSelect((fileInfo) => {
                window.uploadedFiles.push(fileInfo);
                window.renderSortableQueue();
            });
        }
        // 2. Split page
        else if (typeof window.showSplitOptions === 'function') {
            setupExistingFilesSelect((fileInfo) => {
                const sel = document.querySelector('.existing-files-select-container');
                if (sel) sel.style.display = 'none';
                window.uploadedFile = fileInfo;
                window.showSplitOptions(fileInfo);
            });
        }
        // 3. PDF to Image page
        else if (typeof window.showConvertOptions === 'function') {
            setupExistingFilesSelect((fileInfo) => {
                const sel = document.querySelector('.existing-files-select-container');
                if (sel) sel.style.display = 'none';
                window.uploadedFile = fileInfo;
                window.showConvertOptions(fileInfo);
            });
        }
        // 4. Rotate/Delete/Extract/Rearrange pages
        else if (typeof window.loadPdfPreview === 'function') {
            setupExistingFilesSelect((fileInfo) => {
                const sel = document.querySelector('.existing-files-select-container');
                if (sel) sel.style.display = 'none';
                window.uploadedFile = fileInfo;
                window.loadPdfPreview(fileInfo);
            });
        }
    }, 150);
});
