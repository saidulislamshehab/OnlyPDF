/**
 * Premium PDF Toolkit - PDF Editor Script
 */

let editFilename = '';
let editFiles = [];
let editPageCount = 0;
let editCurrentPage = 0;
let editZoom = 1.0;
let editPageData = null; // Contains metadata about page widths/heights in points

// State for active drawing tool
let activeTool = 'select'; // select, text, drawing, rect, circle, arrow, highlight, sticky, signature
let drawingState = {
    isDrawing: false,
    startX: 0,
    startY: 0,
    currentPath: []
};

// Edits storage by page index
let pageEdits = {}; // e.g. { "0": [ {type: 'text', x: 10, y: 20, text: 'hello', color: '#000000', size: 12} ] }
let undoStack = [];
let redoStack = [];

// Canvas context
let mainCanvas = null;
let mainCtx = null;
let loadedImageWidth = 0;
let loadedImageHeight = 0;
let pdfPointsWidth = 0;
let pdfPointsHeight = 0;

// Signature temp canvas state
let sigCanvas = null;
let sigCtx = null;
let sigDrawing = false;
let savedSignatureDataUrl = localStorage.getItem('signature_data') || '';

document.addEventListener('DOMContentLoaded', () => {
    populateFilesDropdown();
    setupCanvasEvents();
    setupSignatureCanvas();
    setupInspectors();
});

function populateFilesDropdown() {
    const dropdown = document.getElementById('editFileSelect');
    if (!dropdown) return;
    
    dropdown.innerHTML = '<option value="">-- Choose an uploaded file --</option>';
    
    fetch('/api/files/list')
        .then(res => res.json())
        .then(data => {
            editFiles = (data.files || []).filter(f => f.is_pdf);
            
            editFiles.forEach(file => {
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
            
            populateFilesDropdown();
            
            setTimeout(() => {
                const dropdown = document.getElementById('editFileSelect');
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
    const dropdown = document.getElementById('editFileSelect');
    const selectorSection = document.getElementById('editorFileSelectorSection');
    const container = document.getElementById('editorContainer');
    
    if (!dropdown || !container) return;
    
    editFilename = dropdown.value;
    if (!editFilename) {
        container.style.display = 'none';
        selectorSection.style.display = 'block';
        return;
    }
    
    showToast("Loading document in editor...", "info");
    
    fetch(`/api/preview/${editFilename}`)
        .then(res => res.json())
        .then(data => {
            if (data.error) {
                showToast(data.error, "danger");
                return;
            }
            
            editPageData = data;
            editPageCount = data.page_count;
            editCurrentPage = 0;
            pageEdits = {};
            undoStack = [];
            redoStack = [];
            
            container.style.display = 'grid';
            selectorSection.style.display = 'none';
            
            renderSidebarThumbnails();
            loadActivePage();
            updateHistoryButtons();
        })
        .catch(err => {
            showToast("Failed to load PDF preview in editor.", "danger");
        });
}

function renderSidebarThumbnails() {
    const sidebar = document.getElementById('editorSidebar');
    if (!sidebar) return;
    
    sidebar.innerHTML = '';
    
    for (let i = 0; i < editPageCount; i++) {
        const item = document.createElement('div');
        item.className = `editor-thumb-item ${i === editCurrentPage ? 'active' : ''}`;
        item.id = `thumb-${i}`;
        item.onclick = () => selectPage(i);
        
        item.innerHTML = `
            <img src="/api/page-image/${editFilename}/${i+1}?dpi=75" alt="Page ${i+1}">
            <div class="editor-thumb-num">${i+1}</div>
        `;
        sidebar.appendChild(item);
    }
}

function selectPage(pageIdx) {
    if (pageIdx < 0 || pageIdx >= editPageCount || pageIdx === editCurrentPage) return;
    
    // Save text edits or clean up edit overlays
    saveActiveTextOverlays();
    
    // Switch active state
    document.getElementById(`thumb-${editCurrentPage}`)?.classList.remove('active');
    editCurrentPage = pageIdx;
    document.getElementById(`thumb-${editCurrentPage}`)?.classList.add('active');
    
    loadActivePage();
}

function loadActivePage() {
    const pageImg = document.getElementById('editorPageImage');
    const container = document.getElementById('canvasContainer');
    const display = document.getElementById('editorPageNumDisplay');
    
    if (!pageImg || !container) return;
    
    display.textContent = `Page ${editCurrentPage + 1} of ${editPageCount}`;
    
    // Clear dynamic overlays
    const overlays = container.querySelectorAll('.editor-text-overlay');
    overlays.forEach(el => el.remove());
    
    // Render standard page image at DPI 150
    pageImg.src = `/api/page-image/${editFilename}/${editCurrentPage + 1}?dpi=150`;
    pageImg.onload = () => {
        loadedImageWidth = pageImg.naturalWidth;
        loadedImageHeight = pageImg.naturalHeight;
        
        // Get actual PDF dimensions in points
        pdfPointsWidth = editPageData.width || 595;  // Default A4 width
        pdfPointsHeight = editPageData.height || 842; // Default A4 height
        
        // Scale canvas container
        container.style.width = `${loadedImageWidth * editZoom}px`;
        container.style.height = `${loadedImageHeight * editZoom}px`;
        
        setupCanvasDimensions();
        redrawCanvas();
        renderTextEdits();
    };
}

function changeZoom(factor) {
    const nextZoom = editZoom + factor;
    if (nextZoom < 0.5 || nextZoom > 2.5) return;
    
    editZoom = nextZoom;
    document.getElementById('editorZoomDisplay').textContent = `${Math.round(editZoom * 100)}%`;
    
    const container = document.getElementById('canvasContainer');
    if (container) {
        container.style.width = `${loadedImageWidth * editZoom}px`;
        container.style.height = `${loadedImageHeight * editZoom}px`;
    }
    
    setupCanvasDimensions();
    redrawCanvas();
    renderTextEdits();
}

function prevPage() {
    selectPage(editCurrentPage - 1);
}

function nextPage() {
    selectPage(editCurrentPage + 1);
}

// --- Canvas Controls & Dimensions ---
function setupCanvasDimensions() {
    mainCanvas = document.getElementById('editorOverlayCanvas');
    if (!mainCanvas) return;
    
    // Set internal canvas coordinates to natural image size
    mainCanvas.width = loadedImageWidth;
    mainCanvas.height = loadedImageHeight;
    
    mainCtx = mainCanvas.getContext('2d');
}

function setupCanvasEvents() {
    const canvas = document.getElementById('editorOverlayCanvas');
    if (!canvas) return;
    
    canvas.addEventListener('mousedown', (e) => {
        if (activeTool === 'select') return;
        
        const pt = getCanvasCoordinates(e);
        drawingState.isDrawing = true;
        drawingState.startX = pt.x;
        drawingState.startY = pt.y;
        drawingState.currentPath = [[pt.x, pt.y]];
        
        if (activeTool === 'drawing') {
            mainCtx.beginPath();
            mainCtx.moveTo(pt.x, pt.y);
        }
    });
    
    canvas.addEventListener('mousemove', (e) => {
        if (!drawingState.isDrawing) return;
        
        const pt = getCanvasCoordinates(e);
        const color = document.getElementById('toolColor').value;
        const thickness = parseInt(document.getElementById('toolThickness').value);
        
        if (activeTool === 'drawing') {
            // Freehand
            mainCtx.strokeStyle = color;
            mainCtx.lineWidth = thickness;
            mainCtx.lineCap = 'round';
            mainCtx.lineJoin = 'round';
            mainCtx.lineTo(pt.x, pt.y);
            mainCtx.stroke();
            drawingState.currentPath.push([pt.x, pt.y]);
        } else {
            // Shapes previewing (redraws everything first)
            redrawCanvas();
            mainCtx.strokeStyle = color;
            mainCtx.lineWidth = thickness;
            
            const dx = pt.x - drawingState.startX;
            const dy = pt.y - drawingState.startY;
            
            if (activeTool === 'rect' || activeTool === 'highlight') {
                if (activeTool === 'highlight') {
                    mainCtx.fillStyle = hexToRgba(color, 0.4);
                    mainCtx.fillRect(drawingState.startX, drawingState.startY, dx, dy);
                } else {
                    mainCtx.strokeRect(drawingState.startX, drawingState.startY, dx, dy);
                }
            } else if (activeTool === 'circle') {
                mainCtx.beginPath();
                const radius = Math.sqrt(dx * dx + dy * dy);
                mainCtx.arc(drawingState.startX, drawingState.startY, radius, 0, 2 * Math.PI);
                mainCtx.stroke();
            } else if (activeTool === 'arrow') {
                drawArrowOnCtx(mainCtx, drawingState.startX, drawingState.startY, pt.x, pt.y, color, thickness);
            }
        }
    });
    
    canvas.addEventListener('mouseup', (e) => {
        if (!drawingState.isDrawing) return;
        drawingState.isDrawing = false;
        
        const pt = getCanvasCoordinates(e);
        const color = document.getElementById('toolColor').value;
        const thickness = parseInt(document.getElementById('toolThickness').value);
        
        const dx = pt.x - drawingState.startX;
        const dy = pt.y - drawingState.startY;
        
        let newEdit = null;
        
        // Convert to points
        const scaleX = pdfPointsWidth / loadedImageWidth;
        const scaleY = pdfPointsHeight / loadedImageHeight;
        
        if (activeTool === 'drawing') {
            // Translate all points in drawing path to points
            const pointPath = drawingState.currentPath.map(p => [p[0] * scaleX, p[1] * scaleY]);
            newEdit = {
                type: 'drawing',
                paths: [pointPath],
                color: color,
                thickness: thickness
            };
        } else if (activeTool === 'rect' || activeTool === 'highlight') {
            const rx = Math.min(drawingState.startX, pt.x);
            const ry = Math.min(drawingState.startY, pt.y);
            const rw = Math.abs(dx);
            const rh = Math.abs(dy);
            
            if (rw > 2 || rh > 2) {
                if (activeTool === 'highlight') {
                    newEdit = {
                        type: 'highlight',
                        x: rx * scaleX,
                        y: ry * scaleY,
                        w: rw * scaleX,
                        h: rh * scaleY,
                        color: color
                    };
                } else {
                    newEdit = {
                        type: 'shape',
                        kind: 'rect',
                        x: rx * scaleX,
                        y: ry * scaleY,
                        w: rw * scaleX,
                        h: rh * scaleY,
                        color: color,
                        thickness: thickness
                    };
                }
            }
        } else if (activeTool === 'circle') {
            const rx = Math.min(drawingState.startX, pt.x);
            const ry = Math.min(drawingState.startY, pt.y);
            const rw = Math.abs(dx);
            const rh = Math.abs(dy);
            if (rw > 2 || rh > 2) {
                newEdit = {
                    type: 'shape',
                    kind: 'circle',
                    x: rx * scaleX,
                    y: ry * scaleY,
                    w: rw * scaleX,
                    h: rh * scaleY,
                    color: color,
                    thickness: thickness
                };
            }
        } else if (activeTool === 'arrow') {
            if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
                newEdit = {
                    type: 'shape',
                    kind: 'arrow',
                    x: drawingState.startX * scaleX,
                    y: drawingState.startY * scaleY,
                    x2: pt.x * scaleX,
                    y2: pt.y * scaleY,
                    w: dx * scaleX,
                    h: dy * scaleY,
                    color: color,
                    thickness: thickness
                };
            }
        } else if (activeTool === 'text') {
            // Click to create editable text field overlay
            createNewTextOverlay(pt.x, pt.y);
        } else if (activeTool === 'sticky') {
            const comment = prompt("Enter comments for this Sticky Note:");
            if (comment) {
                newEdit = {
                    type: 'sticky',
                    x: pt.x * scaleX,
                    y: pt.y * scaleY,
                    text: comment,
                    color: color
                };
            }
        } else if (activeTool === 'signature') {
            if (!savedSignatureDataUrl) {
                openSigModal();
            } else {
                // Place signature
                newEdit = {
                    type: 'signature',
                    x: (pt.x - 75) * scaleX,
                    y: (pt.y - 30) * scaleY,
                    w: 150 * scaleX,
                    h: 60 * scaleY,
                    image_data_url: savedSignatureDataUrl
                };
            }
        }
        
        if (newEdit) {
            pushEdit(newEdit);
            redrawCanvas();
        }
    });
}

function getCanvasCoordinates(e) {
    const rect = mainCanvas.getBoundingClientRect();
    // Scale client mouse event back to natural canvas width/height coordinates
    const x = ((e.clientX - rect.left) / rect.width) * mainCanvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * mainCanvas.height;
    return { x, y };
}

function drawArrowOnCtx(ctx, fromx, fromy, tox, toy, color, thickness) {
    // Draw line
    ctx.beginPath();
    ctx.moveTo(fromx, fromy);
    ctx.lineTo(tox, toy);
    ctx.stroke();
    
    // Draw arrow head
    const angle = Math.atan2(toy - fromy, tox - fromx);
    ctx.beginPath();
    ctx.moveTo(tox, toy);
    ctx.lineTo(tox - thickness * 5 * Math.cos(angle - Math.PI / 6), toy - thickness * 5 * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(tox - thickness * 5 * Math.cos(angle + Math.PI / 6), toy - thickness * 5 * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
}

function redrawCanvas() {
    if (!mainCtx) return;
    
    // Clear canvas
    mainCtx.clearRect(0, 0, mainCanvas.width, mainCanvas.height);
    
    const edits = pageEdits[editCurrentPage] || [];
    const scaleX = loadedImageWidth / pdfPointsWidth;
    const scaleY = loadedImageHeight / pdfPointsHeight;
    
    edits.forEach(edit => {
        mainCtx.strokeStyle = edit.color || '#000000';
        mainCtx.lineWidth = edit.thickness || 2;
        
        if (edit.type === 'drawing') {
            edit.paths.forEach(path => {
                if (path.length < 2) return;
                mainCtx.beginPath();
                mainCtx.moveTo(path[0][0] * scaleX, path[0][1] * scaleY);
                for (let k = 1; k < path.length; k++) {
                    mainCtx.lineTo(path[k][0] * scaleX, path[k][1] * scaleY);
                }
                mainCtx.stroke();
            });
        } else if (edit.type === 'shape') {
            const sx = edit.x * scaleX;
            const sy = edit.y * scaleY;
            const sw = edit.w * scaleX;
            const sh = edit.h * scaleY;
            
            if (edit.kind === 'rect') {
                mainCtx.strokeRect(sx, sy, sw, sh);
            } else if (edit.kind === 'circle') {
                mainCtx.beginPath();
                const radius = Math.sqrt(sw * sw + sh * sh);
                mainCtx.arc(sx, sy, radius, 0, 2 * Math.PI);
                mainCtx.stroke();
            } else if (edit.kind === 'arrow') {
                drawArrowOnCtx(mainCtx, sx, sy, edit.x2 * scaleX, edit.y2 * scaleY, edit.color, edit.thickness);
            }
        } else if (edit.type === 'highlight') {
            mainCtx.fillStyle = hexToRgba(edit.color, 0.4);
            mainCtx.fillRect(edit.x * scaleX, edit.y * scaleY, edit.w * scaleX, edit.h * scaleY);
        } else if (edit.type === 'sticky') {
            // Draw a yellow sticky note icon
            const sx = edit.x * scaleX;
            const sy = edit.y * scaleY;
            mainCtx.fillStyle = '#fef08a';
            mainCtx.strokeStyle = '#ca8a04';
            mainCtx.lineWidth = 1;
            mainCtx.fillRect(sx, sy, 18, 18);
            mainCtx.strokeRect(sx, sy, 18, 18);
            
            // Draw comments line icon
            mainCtx.strokeStyle = '#ca8a04';
            mainCtx.beginPath();
            mainCtx.moveTo(sx + 3, sy + 5);
            mainCtx.lineTo(sx + 15, sy + 5);
            mainCtx.moveTo(sx + 3, sy + 9);
            mainCtx.lineTo(sx + 12, sy + 9);
            mainCtx.moveTo(sx + 3, sy + 13);
            mainCtx.lineTo(sx + 9, sy + 13);
            mainCtx.stroke();
        } else if (edit.type === 'signature' && edit.image_data_url) {
            // Render signature image
            const img = new Image();
            img.src = edit.image_data_url;
            img.onload = () => {
                mainCtx.drawImage(img, edit.x * scaleX, edit.y * scaleY, edit.w * scaleX, edit.h * scaleY);
            };
        }
    });
}

function hexToRgba(hex, alpha = 1.0) {
    hex = hex.replace('#', '');
    let r = parseInt(hex.substring(0, 2), 16);
    let g = parseInt(hex.substring(2, 4), 16);
    let b = parseInt(hex.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// --- Text Overlay Handling ---
function createNewTextOverlay(x, y) {
    const container = document.getElementById('canvasContainer');
    const color = document.getElementById('toolColor').value;
    const size = parseInt(document.getElementById('toolFontSize').value);
    
    // x, y are coordinates relative to display size
    const displayX = x * editZoom;
    const displayY = y * editZoom;
    
    const div = document.createElement('div');
    div.className = 'editor-text-overlay';
    div.contentEditable = true;
    div.style.left = `${displayX}px`;
    div.style.top = `${displayY}px`;
    div.style.color = color;
    div.style.fontSize = `${size * editZoom}px`;
    div.style.fontWeight = 'bold';
    
    container.appendChild(div);
    div.focus();
    
    div.addEventListener('blur', () => {
        const text = div.textContent.trim();
        if (text) {
            // Scale coords to points
            const scaleX = pdfPointsWidth / loadedImageWidth;
            const scaleY = pdfPointsHeight / loadedImageHeight;
            
            const ptX = (displayX / editZoom) * scaleX;
            const ptY = (displayY / editZoom) * scaleY;
            
            pushEdit({
                type: 'text',
                x: ptX,
                y: ptY + size, // offset text baseline slightly
                text: text,
                color: color,
                size: size
            });
        }
        div.remove();
        redrawCanvas();
    });
    
    div.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            div.blur();
        }
    });
}

function renderTextEdits() {
    // Clear and redraw text overlays if needed
    // (We render static text directly onto the canvas in redrawCanvas on the server, 
    // but on the client we can draw temporary markers or just draw them on the canvas).
    // Let's draw text on client canvas to keep it uniform!
    const edits = pageEdits[editCurrentPage] || [];
    const scaleX = loadedImageWidth / pdfPointsWidth;
    const scaleY = loadedImageHeight / pdfPointsHeight;
    
    edits.forEach(edit => {
        if (edit.type === 'text') {
            mainCtx.fillStyle = edit.color || '#000000';
            mainCtx.font = `bold ${edit.size * scaleY}px Helvetica`;
            mainCtx.fillText(edit.text, edit.x * scaleX, edit.y * scaleY);
        }
    });
}

function saveActiveTextOverlays() {
    const overlays = document.querySelectorAll('.editor-text-overlay');
    overlays.forEach(el => el.blur());
}

// --- Active Tool Settings ---
function setActiveTool(tool) {
    activeTool = tool;
    
    const btns = document.querySelectorAll('.editor-tool-btn');
    btns.forEach(b => b.classList.remove('active'));
    document.getElementById(`tool-${tool}`)?.classList.add('active');
    
    // Configure Inspector settings
    const thicknessRow = document.getElementById('propThicknessRow');
    const fontSizeRow = document.getElementById('propFontSizeRow');
    
    if (tool === 'text') {
        thicknessRow.style.display = 'none';
        fontSizeRow.style.display = 'block';
    } else if (tool === 'select' || tool === 'sticky' || tool === 'signature') {
        thicknessRow.style.display = 'none';
        fontSizeRow.style.display = 'none';
    } else {
        thicknessRow.style.display = 'block';
        fontSizeRow.style.display = 'none';
    }
}

function setupInspectors() {
    // Color Input Sync
    const inputColor = document.getElementById('toolColor');
    const textHex = document.getElementById('toolColorHex');
    
    if (inputColor && textHex) {
        inputColor.addEventListener('input', () => {
            textHex.value = inputColor.value.toUpperCase();
        });
        textHex.addEventListener('input', () => {
            if (/^#[0-9A-F]{6}$/i.test(textHex.value)) {
                inputColor.value = textHex.value;
            }
        });
    }
    
    // Thickness Slider
    const thickness = document.getElementById('toolThickness');
    const valThickness = document.getElementById('valThickness');
    if (thickness && valThickness) {
        thickness.addEventListener('input', () => {
            valThickness.textContent = thickness.value;
        });
    }
    
    // Font Size Slider
    const fontSize = document.getElementById('toolFontSize');
    const valFontSize = document.getElementById('valFontSize');
    if (fontSize && valFontSize) {
        fontSize.addEventListener('input', () => {
            valFontSize.textContent = fontSize.value;
        });
    }
    
    // Global Page Numbers show settings
    const gpCheckbox = document.getElementById('globalPageNumbers');
    const gpSettings = document.getElementById('pageNumberSettings');
    if (gpCheckbox && gpSettings) {
        gpCheckbox.addEventListener('change', () => {
            gpSettings.style.display = gpCheckbox.checked ? 'flex' : 'none';
        });
    }
}

// --- Undo / Redo engine ---
function pushEdit(edit) {
    if (!pageEdits[editCurrentPage]) {
        pageEdits[editCurrentPage] = [];
    }
    
    // Push current page state to undoStack
    const currentState = JSON.parse(JSON.stringify(pageEdits));
    undoStack.push(currentState);
    if (undoStack.length > 30) undoStack.shift();
    
    // Clear redoStack
    redoStack = [];
    
    pageEdits[editCurrentPage].push(edit);
    updateHistoryButtons();
}

function undo() {
    if (undoStack.length === 0) return;
    
    const nextState = JSON.parse(JSON.stringify(pageEdits));
    redoStack.push(nextState);
    
    pageEdits = undoStack.pop();
    updateHistoryButtons();
    redrawCanvas();
    renderTextEdits();
}

function redo() {
    if (redoStack.length === 0) return;
    
    const prevState = JSON.parse(JSON.stringify(pageEdits));
    undoStack.push(prevState);
    
    pageEdits = redoStack.pop();
    updateHistoryButtons();
    redrawCanvas();
    renderTextEdits();
}

function updateHistoryButtons() {
    document.getElementById('undoBtn').disabled = (undoStack.length === 0);
    document.getElementById('redoBtn').disabled = (redoStack.length === 0);
}

// --- Signature Drawing Canvas ---
function setupSignatureCanvas() {
    sigCanvas = document.getElementById('signatureCanvas');
    if (!sigCanvas) return;
    
    sigCtx = sigCanvas.getContext('2d');
    
    sigCanvas.addEventListener('mousedown', (e) => {
        sigDrawing = true;
        const rect = sigCanvas.getBoundingClientRect();
        sigCtx.beginPath();
        sigCtx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    });
    
    sigCanvas.addEventListener('mousemove', (e) => {
        if (!sigDrawing) return;
        const rect = sigCanvas.getBoundingClientRect();
        sigCtx.strokeStyle = '#000000';
        sigCtx.lineWidth = 3;
        sigCtx.lineCap = 'round';
        sigCtx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
        sigCtx.stroke();
    });
    
    sigCanvas.addEventListener('mouseup', () => {
        sigDrawing = false;
    });
    
    sigCanvas.addEventListener('mouseleave', () => {
        sigDrawing = false;
    });
}

function openSigModal() {
    document.getElementById('sigModal').style.display = 'flex';
    clearSignatureCanvas();
}

function closeSigModal() {
    document.getElementById('sigModal').style.display = 'none';
}

function clearSignatureCanvas() {
    if (sigCtx && sigCanvas) {
        sigCtx.clearRect(0, 0, sigCanvas.width, sigCanvas.height);
    }
}

function saveSignatureAndPlace() {
    savedSignatureDataUrl = sigCanvas.toDataURL();
    localStorage.setItem('signature_data', savedSignatureDataUrl);
    closeSigModal();
    
    // Auto place signature in center of current viewport
    const scaleX = pdfPointsWidth / loadedImageWidth;
    const scaleY = pdfPointsHeight / loadedImageHeight;
    
    pushEdit({
        type: 'signature',
        x: (loadedImageWidth / 2 - 75) * scaleX,
        y: (loadedImageHeight / 2 - 30) * scaleY,
        w: 150 * scaleX,
        h: 60 * scaleY,
        image_data_url: savedSignatureDataUrl
    });
    
    redrawCanvas();
}

// --- Submit & Save JSON edits ---
function saveEdits() {
    saveActiveTextOverlays();
    
    showToast("Processing PDF and applying edits...", "info");
    
    // Read global overlays
    const watermark = document.getElementById('globalWatermark').value.trim();
    const header = document.getElementById('globalHeader').value.trim();
    const footer = document.getElementById('globalFooter').value.trim();
    const addPageNums = document.getElementById('globalPageNumbers').checked;
    const pnLocation = document.getElementById('pnLocation').value;
    
    const body = {
        file: editFilename,
        edits: pageEdits,
        global_edits: {
            watermark_text: watermark,
            header_text: header,
            footer_text: footer,
            page_numbers: addPageNums,
            page_number_location: pnLocation
        }
    };
    
    fetch('/api/edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    })
    .then(res => res.json())
    .then(data => {
        if (data.error) {
            showToast(data.error, "danger");
        } else {
            showToast("PDF edited successfully! Downloading...", "success");
            
            const a = document.createElement('a');
            a.href = data.download_url;
            a.download = `edited_${editFilename.split('_', 1)[0].length === 32 ? editFilename.split('_', 1)[1] : editFilename}`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            
            registerActivity(editFilename, 'Edit PDF', data.download_url);
        }
    })
    .catch(err => {
        showToast("Error occurred while saving PDF edits.", "danger");
    });
}
