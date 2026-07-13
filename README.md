# OnlyPDF

"Everything You Need for PDFs, All in One Place."

OnlyPDF is a modern, fast, and professional PDF toolkit that allows users to edit, convert, organize, compress, merge, split, secure, and manage PDF documents through a beautiful and intuitive interface.

Built with **Python**, **Flask**, **PyMuPDF**, **ReportLab**, and **Vanilla ES6 CSS3/JS**.

This application is designed to run completely locally, meaning **no file leaves your computer**. It features a modern, high-fidelity UI inspired by Apple, Notion, and Linear, complete with glassmorphism, responsive drawer navigation, progress bars, a visual page inspector, system-wide dark/light theme options, and a background cleanup engine for temporary files.

---

## Features

### 1. File Management
- **Recent Files & Favorites**: Star your most important files for quick access.
- **Search & Sort**: Find files instantly and sort by name, date, or size in list or grid view.
- **File Inspector**: Display comprehensive file properties, fonts, version, and page count.

### 2. Page Manipulation
- **OnlyPDF Merge**: Combine multiple PDF files, change order with a drag-and-drop list.
- **OnlyPDF Split**: Split by specific ranges, every page, or every N pages into a ZIP.
- **OnlyPDF Compress**: Downsample PDFs with Low, Medium, or High compression.
- **OnlyPDF Rotate**: Clockwise page rotation (all pages or selective pages only).
- **OnlyPDF Delete**: Delete specific pages visually or via ranges.
- **OnlyPDF Extract**: Pull out a subset of pages into a new PDF.
- **OnlyPDF Rearrange**: Visually reorder pages using draggable page cards.

### 3. Converters
- **Images to PDF**: Convert PNG, JPEG, WEBP, BMP, TIFF with custom layout, margins, and paper sizes.
- **PDF to Images**: Export PDF pages to PNG, JPEG, WEBP at up to 600 DPI.

### 4. Advanced Operations
- **OnlyPDF Edit**: Drawing pen markup, text overlay, shape annotation (rect, circle, arrow), and signatures.
- **OnlyPDF Security**: Encrypt documents with owner/user passwords and permissions, or decrypt by removing security.
- **OnlyPDF OCR**: Extract raw text or convert scanned PDFs to searchable PDFs using Tesseract OCR.
- **OnlyPDF Metadata**: Edit Title, Author, Subject, and Keywords.

---

## Installation & Setup

1. **Activate Environment**:
   ```bash
   python -m venv .venv
   source .venv/bin/activate  # macOS/Linux
   # Or on Windows:
   .venv\Scripts\Activate.ps1
   ```

2. **Install Dependencies**:
   ```bash
   pip install -r requirements.txt
   ```

3. **Launch Server**:
   ```bash
   python app.py
   ```

4. **Navigate to**:
   [http://127.0.0.1:5000](http://127.0.0.1:5000)

---

## Production Docker Deployment

Deploying OnlyPDF in a containerized environment (e.g. Render, Railway):
```bash
docker build -t onlypdf .
docker run -p 10000:10000 onlypdf
```

---

© 2026 OnlyPDF. All rights reserved.
