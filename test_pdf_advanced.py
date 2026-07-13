import os
import shutil
import sys
from reportlab.pdfgen import canvas

# Ensure we can load utils relative to workspace root
sys.path.append(os.path.abspath(os.path.dirname(__file__)))

from utils.delete_special import delete_blank_pages, delete_duplicate_pages
from utils.security import encrypt_pdf, decrypt_pdf, is_pdf_encrypted
from utils.editor import apply_pdf_edits
from utils.metadata import read_pdf_metadata, write_pdf_metadata
from utils.converter import pdf_to_text, pdf_to_html, pdf_to_markdown
from utils.search import search_text_in_pdf
from utils.ocr import is_ocr_available

def create_dummy_pdf(filename, pages=3, include_blank=False, include_text=True):
    """
    Creates a dummy PDF file for testing advanced features.
    """
    c = canvas.Canvas(filename)
    for i in range(pages):
        if include_text:
            c.drawString(100, 750, f"This is test page {i+1} content.")
            c.drawString(100, 700, "Keyphrase: Antigravity AI Engine.")
        else:
            # Drawing only
            c.rect(100, 100, 200, 200, fill=1)
        c.showPage()
    
    if include_blank:
        # Add a blank page
        c.showPage()
        
    c.save()

def test_advanced_pipeline():
    print("=== Starting Advanced PDF Utilities Verification ===")
    
    test_dir = os.path.join(os.path.dirname(__file__), 'test_run_advanced')
    os.makedirs(test_dir, exist_ok=True)
    
    dummy_text = os.path.join(test_dir, 'dummy_text.pdf')
    dummy_blank = os.path.join(test_dir, 'dummy_blank.pdf')
    
    create_dummy_pdf(dummy_text, pages=3, include_blank=False)
    create_dummy_pdf(dummy_blank, pages=2, include_blank=True) # 2 content pages + 1 blank page = 3 pages
    
    # 1. Test Delete Blank Pages
    cleaned_blank = os.path.join(test_dir, 'cleaned_blank.pdf')
    deleted_count = delete_blank_pages(dummy_blank, cleaned_blank)
    assert deleted_count == 1, f"Expected 1 blank page deleted, got {deleted_count}"
    print("[OK] Delete Blank Pages verified successfully.")
    
    # 2. Test Metadata Read/Write
    meta = read_pdf_metadata(dummy_text)
    assert meta['page_count'] == 3, f"Expected 3 pages, got {meta['page_count']}"
    
    edited_meta_pdf = os.path.join(test_dir, 'edited_meta.pdf')
    write_pdf_metadata(dummy_text, edited_meta_pdf, {
        'title': 'Advanced Test Book',
        'author': 'Antigravity developer',
        'subject': 'Unit Testing',
        'keywords': 'pdf; test; advanced'
    })
    
    new_meta = read_pdf_metadata(edited_meta_pdf)
    assert new_meta['title'] == 'Advanced Test Book', f"Title mismatch: {new_meta['title']}"
    assert new_meta['author'] == 'Antigravity developer', f"Author mismatch: {new_meta['author']}"
    print("[OK] Metadata Reader & Editor verified successfully.")
    
    # 3. Test Search Text
    coords = search_text_in_pdf(dummy_text, "Antigravity")
    assert len(coords) > 0, "Expected search matches for keyword 'Antigravity'"
    print("[OK] Text Search coordinate extraction verified successfully.")
    
    # 4. Test PDF Encryption & Decryption
    encrypted_pdf = os.path.join(test_dir, 'secured.pdf')
    encrypt_pdf(dummy_text, encrypted_pdf, "openpass", "ownerpass", allow_printing=False)
    assert is_pdf_encrypted(encrypted_pdf), "Expected file to be encrypted"
    
    decrypted_pdf = os.path.join(test_dir, 'unlocked.pdf')
    decrypt_pdf(encrypted_pdf, decrypted_pdf, "openpass")
    assert not is_pdf_encrypted(decrypted_pdf), "Expected file to be decrypted"
    print("[OK] Security (Encryption/Decryption) verified successfully.")
    
    # 5. Test PDF to Text/HTML/Markdown Converter
    txt_file = os.path.join(test_dir, 'converted.txt')
    pdf_to_text(dummy_text, txt_file)
    with open(txt_file, 'r', encoding='utf-8') as f:
        txt_content = f.read()
    assert "Antigravity" in txt_content, "Expected text to contain 'Antigravity'"
    
    html_file = os.path.join(test_dir, 'converted.html')
    pdf_to_html(dummy_text, html_file)
    with open(html_file, 'r', encoding='utf-8') as f:
        html_content = f.read()
    assert "<html>" in html_content.lower(), "Expected HTML structure"
    
    md_file = os.path.join(test_dir, 'converted.md')
    pdf_to_markdown(dummy_text, md_file)
    with open(md_file, 'r', encoding='utf-8') as f:
        md_content = f.read()
    assert "#" in md_content or "page" in md_content.lower(), "Expected Markdown format"
    print("[OK] PDF Converters (Text, HTML, Markdown) verified successfully.")
    
    # 6. Test Editor (Drawings, Text overlays, Watermarks)
    edited_pdf = os.path.join(test_dir, 'visual_edits.pdf')
    edits = {
        "0": [
            {"type": "text", "x": 100, "y": 200, "text": "Burned-in Editor Text", "color": "#ff0000", "size": 14},
            {"type": "shape", "kind": "rect", "x": 50, "y": 50, "w": 200, "h": 100, "color": "#00ff00", "thickness": 2}
        ]
    }
    global_edits = {
        "watermark_text": "CONFIDENTIAL",
        "header_text": "Antigravity Suite",
        "footer_text": "Page footer",
        "page_numbers": True,
        "page_number_location": "bottom_center"
    }
    
    apply_pdf_edits(dummy_text, edited_pdf, edits, global_edits)
    assert os.path.exists(edited_pdf), "Expected visual edits output PDF to exist"
    print("[OK] Advanced Page Markup Editor verified successfully.")
    
    # 7. Test OCR Status (Checking graceful handle)
    print(f"OCR Availability on System: {is_ocr_available()}")
    
    # Clean up test files
    def robust_rmtree(path, max_attempts=5):
        import time
        for attempt in range(max_attempts):
            try:
                shutil.rmtree(path)
                return
            except OSError:
                import gc
                gc.collect()
                time.sleep(0.2)
        shutil.rmtree(path)
        
    robust_rmtree(test_dir)
    print("[OK] Cleaned up verification temporary files.")
    
    print("=== All Advanced Verification Tests Passed Successfully! ===")

if __name__ == '__main__':
    try:
        test_advanced_pipeline()
    except AssertionError as e:
        print(f"[FAIL] Advanced Verification failed: {e}")
        sys.exit(1)
    except Exception as e:
        print(f"[FAIL] Advanced Verification failed with exception: {e}")
        sys.exit(1)
