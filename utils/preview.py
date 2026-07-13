import fitz
import os
import base64

def format_file_size(size_bytes):
    """
    Formats a byte size into human readable string.
    """
    for unit in ['B', 'KB', 'MB', 'GB']:
        if size_bytes < 1024.0:
            return f"{size_bytes:.2f} {unit}"
        size_bytes /= 1024.0
    return f"{size_bytes:.2f} TB"

def get_pdf_preview_data(pdf_path, max_thumbnails=150):
    """
    Extracts PDF details and generates Base64 thumbnails for pages.
    
    :param pdf_path: Path to the PDF file.
    :param max_thumbnails: Cap on thumbnails to generate to prevent memory issues.
    :return: Dict containing metadata and page thumbnail data.
    """
    if not os.path.exists(pdf_path):
        raise FileNotFoundError(f"PDF not found: {pdf_path}")
        
    file_size_bytes = os.path.getsize(pdf_path)
    file_size_str = format_file_size(file_size_bytes)
    
    doc = fitz.open(pdf_path)
    try:
        page_count = len(doc)
        pages = []
        
        # Render thumbnails
        for i in range(min(page_count, max_thumbnails)):
            page = doc[i]
            rect = page.rect
            width = rect.width
            height = rect.height
            
            # Target width around 180px for preview tiles
            scale = 180.0 / width if width > 0 else 0.25
            matrix = fitz.Matrix(scale, scale)
            pix = page.get_pixmap(matrix=matrix)
            
            img_data = pix.tobytes("png")
            b64_data = base64.b64encode(img_data).decode('utf-8')
            
            pages.append({
                "page_num": i + 1,
                "width": int(width),
                "height": int(height),
                "thumbnail": f"data:image/png;base64,{b64_data}"
            })
    finally:
        doc.close()
        
    return {
        "file_name": os.path.basename(pdf_path),
        "file_size": file_size_str,
        "file_size_bytes": file_size_bytes,
        "page_count": page_count,
        "pages": pages
    }

def get_single_page_image(pdf_path, page_num, dpi=150):
    """
    Renders a single page as a high-quality PNG byte stream.
    
    :param pdf_path: Path to the PDF.
    :param page_num: 1-indexed page number.
    :param dpi: Resolution for rendering.
    :return: PNG bytes.
    """
    doc = fitz.open(pdf_path)
    try:
        total_pages = len(doc)
        if page_num < 1 or page_num > total_pages:
            raise ValueError(f"Page number {page_num} out of range (1-{total_pages}).")
            
        page = doc[page_num - 1]
        scale = dpi / 72.0
        matrix = fitz.Matrix(scale, scale)
        pix = page.get_pixmap(matrix=matrix)
        img_bytes = pix.tobytes("png")
    finally:
        doc.close()
        
    return img_bytes
