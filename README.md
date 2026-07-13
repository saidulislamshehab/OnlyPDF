# Premium PDF Toolkit

A COMPLETE, professional-grade, fully functional PDF manipulation web application. Built with **Python 3.13**, **Flask**, **PyMuPDF**, **ReportLab**, and **Vanilla ES6 CSS3/JS**.

This application is designed to run completely locally, meaning **no file leaves your computer**. It features a modern, high-fidelity UI inspired by Apple, Notion, and Linear, complete with glassmorphism, responsive drawer navigation, progress bars, a visual page inspector, system-wide dark/light theme options, and a background cleanup engine for temporary files.

---

## Features

### 1. Merge PDF
- Upload multiple PDF files using a drag-and-drop zone.
- Interactively drag and drop list items to change their merge order.
- Download the consolidated PDF.

### 2. Split PDF
- **By Range**: Specify custom page numbers and ranges (e.g. `1-3, 5, 8-10`).
- **Every Page**: Break down the PDF so that every page becomes a separate file.
- **Every N Pages**: Chunk the document into smaller PDFs of N pages each.
- Automatic packaging of multiple output files into a ZIP archive.

### 3. Compress PDF
- Choose between **Low** (lossless optimization), **Medium** (downsample to 150 DPI, 70% quality), and **High** (downsample to 72 DPI, 45% quality) levels.
- View a delta statistics dashboard comparing original size vs compressed size and percentage saved.

### 4. Rotate PDF
- Rotate pages clockwise by **90°**, **180°**, or **270°**.
- Apply changes to all pages, or visually select page thumbnails to rotate specific pages only.
- Direct interactive quick-rotate overlays on each page card.

### 5. Delete Pages
- Delete one or multiple pages, or input ranges (e.g. `2, 4-6`).
- Double-bound page selection: click individual cards in the grid to mark them for deletion, or type ranges in the text box.

### 6. Extract Pages
- Pull out selected pages or ranges into a clean, new PDF.
- Grid checkboxes enable selecting pages visually.

### 7. Rearrange Pages
- Reorder pages visually using HTML5 drag-and-drop page cards.
- Instantly save the custom sequence as a new PDF.

### 8. Images ➔ PDF
- Convert image formats: **PNG, JPEG, WEBP, BMP, TIFF**.
- Drag to reorder image items before conversion.
- Customize layout settings: **Page size** (A4, Letter, Legal), **Orientation** (Portrait/Landscape), and **Margins** (None, Narrow, Normal, Wide).

### 9. PDF ➔ Images
- Convert pages of a PDF into high-quality images (**PNG, JPEG, WEBP**).
- Choose output resolutions: **100, 150, 300, or 600 DPI**.
- Downloads the converted images in a zipped folder.

### 10. PDF Previewer
- Scrollable visual page thumbnails.
- Toolbar controls: previous page, next page, zoom in, zoom out, reset zoom.
- Clean fullscreen mode.
- Instantly reads metadata: file name, file size, page count.

---

## Folder Structure

```text
pdf-toolkit/
├── app.py                  # Core Flask server and API endpoints
├── config.py               # Settings (Upload limits, formats, secret key)
├── requirements.txt        # Backend dependencies
├── README.md               # Documentation
│
├── static/
│   ├── css/
│   │   └── styles.css      # Core premium stylesheet (Variables, Glassmorphism, Dark Mode)
│   ├── js/
│   │   ├── main.js         # Theme toggle, AJAX upload, clock, toast notifications
│   │   ├── merge.js        # File reordering and merging logic
│   │   ├── split.js        # Range selectors and splitting actions
│   │   ├── compress.js     # Compression slider and delta calculations
│   │   ├── rotate.js       # Visual rotation controls
│   │   ├── delete.js       # Double-bound delete page grid
│   │   ├── extract.js      # Extract page checkboxes
│   │   ├── rearrange.js    # Draggable page cards reorder logic
│   │   ├── image_to_pdf.js # Image list sorting and layout options
│   │   ├── pdf_to_image.js # Output format and DPI settings
│   │   └── preview.js      # Navigation, Zoom, Fullscreen, and Metadata
│   └── uploads/            # (Auto-created) Cached upload folder
│
├── templates/              # HTML templates extending base.html
│   ├── base.html           # Shared layout wrapper (sidebar, headers, alerts)
│   ├── index.html          # Dashboard and activity logger
│   ├── merge.html
│   ├── split.html
│   ├── compress.html
│   ├── rotate.html
│   ├── delete.html
│   ├── extract.html
│   ├── rearrange.html
│   ├── image_to_pdf.html
│   ├── pdf_to_image.html
│   └── preview.html
│
└── utils/                  # Backend computational utilities
    ├── merge.py            # PyMuPDF-based merging
    ├── split.py            # Ranges, pages splitting & ZIP packaging
    ├── compress.py         # Image resizing and downsampling
    ├── rotate.py           # Page rotations
    ├── extract.py          # Page subset insertion
    ├── rearrange.py        # Custom order selectors and page deletes
    ├── converter.py        # ReportLab and Pillow converters
    └── preview.py          # Fast base64 thumbnails and metadata extraction
```

---

## Installation & Getting Started

### Prerequisites
- Python 3.13 installed.

### Setup Instructions

1. Clone or navigate to the workspace root:
   ```bash
   cd pdfs
   ```

2. Create a virtual environment and activate it:
   - **Windows (PowerShell)**:
     ```powershell
     python -m venv .venv
     .venv\Scripts\Activate.ps1
     ```
   - **macOS / Linux**:
     ```bash
     python3 -m venv .venv
     source .venv/bin/activate
     ```

3. Install required libraries:
   ```bash
   pip install -r requirements.txt
   ```

4. Launch the application:
   ```bash
   python app.py
   ```

5. Open your browser and navigate to:
   [http://127.0.0.1:5000](http://127.0.0.1:5000)

---

## Security & Performance Details

- **Local Storage Activity**: Processed files are recorded in the browser's `localStorage` for privacy and history tracking. No database is used.
- **Disk Clean-up Engine**: A background worker thread is initialized inside `app.py` at startup. It scans `static/uploads/` and `temp/` directories every 5 minutes and permanently deletes files older than 30 minutes.
- **DPI Rendering Speed**: PyMuPDF (`fitz`) handles pixel rendering. High-quality previews use dynamic rendering matrix scales, maintaining quick performance even on 100+ page documents.

---

## Future Improvements

- Add password encryption and decryption (locking/unlocking PDFs).
- Add watermarking tools (text or image overlays).
- Add OCR text extraction capabilities using Tesseract.
