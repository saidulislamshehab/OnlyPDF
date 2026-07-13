/**
 * Premium PDF Toolkit - Settings Script
 */

document.addEventListener('DOMContentLoaded', () => {
    loadSettingsFields();
    setupAccentSelectors();
});

function loadSettingsFields() {
    // 1. Theme
    const currentTheme = localStorage.getItem('theme') || 'auto';
    const themeSelect = document.getElementById('settingsTheme');
    if (themeSelect) {
        themeSelect.value = currentTheme;
    }
    
    // 2. Default Configs
    const defaultPageSize = localStorage.getItem('default_page_size') || 'A4';
    const pageSizeSelect = document.getElementById('settingsPageSize');
    if (pageSizeSelect) {
        pageSizeSelect.value = defaultPageSize;
    }
    
    const defaultDpi = localStorage.getItem('default_dpi') || '150';
    const dpiSelect = document.getElementById('settingsDpi');
    if (dpiSelect) {
        dpiSelect.value = defaultDpi;
    }
    
    const defaultCompression = localStorage.getItem('default_compression') || 'medium';
    const compSelect = document.getElementById('settingsCompression');
    if (compSelect) {
        compSelect.value = defaultCompression;
    }
}

function setupAccentSelectors() {
    const currentAccent = localStorage.getItem('accent') || 'blue';
    const options = document.querySelectorAll('.accent-color-option');
    
    options.forEach(opt => {
        const colorName = opt.dataset.color;
        if (colorName === currentAccent) {
            opt.classList.add('active');
        }
        
        opt.addEventListener('click', () => {
            options.forEach(o => o.classList.remove('active'));
            opt.classList.add('active');
            localStorage.setItem('accent', colorName);
            document.documentElement.setAttribute('data-accent', colorName);
            showToast(`Theme accent changed to ${colorName}.`, "info");
        });
    });
}

function saveSettings() {
    // Theme
    const theme = document.getElementById('settingsTheme').value;
    localStorage.setItem('theme', theme);
    
    if (theme === 'auto') {
        const sysTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', sysTheme);
    } else {
        document.documentElement.setAttribute('data-theme', theme);
    }
    
    // Default configs
    const pageSize = document.getElementById('settingsPageSize').value;
    localStorage.setItem('default_page_size', pageSize);
    
    const dpi = document.getElementById('settingsDpi').value;
    localStorage.setItem('default_dpi', dpi);
    
    const compression = document.getElementById('settingsCompression').value;
    localStorage.setItem('default_compression', compression);
    
    showToast("Application settings saved successfully.", "success");
}

function clearLocalCache() {
    if (!confirm("Are you sure you want to clear your local preferences, favorite tags, and activity logs? Uploaded files on the disk will NOT be deleted.")) {
        return;
    }
    
    localStorage.removeItem('theme');
    localStorage.removeItem('accent');
    localStorage.removeItem('fm_favorites');
    localStorage.removeItem('pdf_activity');
    localStorage.removeItem('default_page_size');
    localStorage.removeItem('default_dpi');
    localStorage.removeItem('default_compression');
    
    showToast("Local preferences and caches cleared.", "info");
    
    // Reload after a short timeout to apply default variables
    setTimeout(() => {
        location.reload();
    }, 1000);
}
