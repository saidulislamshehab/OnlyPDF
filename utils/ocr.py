import os
import io
from PIL import Image

# Global status for pytesseract presence
PYTESSERACT_AVAILABLE = False
pytesseract = None

try:
    import pytesseract
    # Try calling get_tesseract_version to check if binary is installed
    pytesseract.get_tesseract_version()
    PYTESSERACT_AVAILABLE = True
except Exception:
    # pytesseract is either not installed, or tesseract binary is not on the PATH
    PYTESSERACT_AVAILABLE = False

def is_ocr_available():
    """Returns True if pytesseract and the Tesseract binary are installed and active."""
    return PYTESSERACT_AVAILABLE

def ocr_pdf_to_text(input_path, lang='eng'):
    """
    Runs OCR on all pages of a PDF and returns the aggregated text.
    """
    if not PYTESSERACT_AVAILABLE:
        raise RuntimeError(
            "Tesseract OCR is not installed or not configured on the server path. "
            "Please install the Tesseract-OCR binary and try again."
        )
    
    import fitz
    text_results = []
    
    doc = fitz.open(input_path)
    try:
        for page_num in range(len(doc)):
            page = doc[page_num]
            # Render page to high-quality image bytes
            pix = page.get_pixmap(matrix=fitz.Matrix(2, 2)) # 150+ DPI scale
            img_data = pix.tobytes("png")
            img = Image.open(io.BytesIO(img_data))
            
            # OCR text extraction
            page_text = pytesseract.image_to_string(img, lang=lang)
            text_results.append(f"--- Page {page_num + 1} ---\n{page_text}")
    finally:
        doc.close()
        
    return "\n\n".join(text_results)

def ocr_pdf_to_searchable_pdf(input_path, output_path, lang='eng'):
    """
    Converts a scanned PDF into a searchable PDF by running OCR on each page
    and overlaying the recognized text layer.
    """
    if not PYTESSERACT_AVAILABLE:
        raise RuntimeError(
            "Tesseract OCR is not installed or not configured on the server path. "
            "Please install the Tesseract-OCR binary and try again."
        )
        
    import fitz
    doc = fitz.open(input_path)
    
    searchable_pages_docs = []
    try:
        for page_num in range(len(doc)):
            page = doc[page_num]
            # Render to image
            pix = page.get_pixmap(matrix=fitz.Matrix(2, 2))
            img_data = pix.tobytes("png")
            img = Image.open(io.BytesIO(img_data))
            
            # Use pytesseract to generate searchable PDF bytes for this page
            pdf_page_bytes = pytesseract.image_to_pdf_or_hocr(img, extension='pdf', lang=lang)
            
            # Load the single page PDF bytes as a new document
            page_doc = fitz.open("pdf", pdf_page_bytes)
            searchable_pages_docs.append(page_doc)
            
        # Combine all single page docs
        merged_doc = fitz.open()
        for p_doc in searchable_pages_docs:
            merged_doc.insert_pdf(p_doc)
            p_doc.close()
            
        merged_doc.save(output_path, garbage=4, deflate=True)
        merged_doc.close()
    finally:
        doc.close()

def ocr_image_to_text(image_path, lang='eng'):
    """
    OCR a standalone image and returns the recognized text.
    """
    if not PYTESSERACT_AVAILABLE:
        raise RuntimeError(
            "Tesseract OCR is not installed or not configured on the server path."
        )
    img = Image.open(image_path)
    return pytesseract.image_to_string(img, lang=lang)
