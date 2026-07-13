import os
import shutil
import sys
from reportlab.pdfgen import canvas

# Ensure we can load utils relative to workspace root
sys.path.append(os.path.abspath(os.path.dirname(__file__)))

from utils.merge import merge_pdfs
from utils.split import split_pdf_by_ranges, split_pdf_every_page, split_pdf_every_n_pages
from utils.compress import compress_pdf
from utils.rotate import rotate_pdf
from utils.extract import extract_pages
from utils.rearrange import rearrange_pages, delete_pdf_pages
from utils.converter import images_to_pdf, pdf_to_images
from utils.preview import get_pdf_preview_data, get_single_page_image

def create_dummy_pdf(filename, pages=3):
    """
    Creates a dummy PDF file with a specified number of pages.
    """
    c = canvas.Canvas(filename)
    for i in range(pages):
        c.drawString(100, 750, f"This is page {i+1} of {pages} pages.")
        c.showPage()
    c.save()

def test_pipeline():
    print("=== Starting PDF Utilities Verification ===")
    
    # Setup test workspace
    test_dir = os.path.join(os.path.dirname(__file__), 'test_run')
    os.makedirs(test_dir, exist_ok=True)
    
    dummy1 = os.path.join(test_dir, 'dummy1.pdf')
    dummy2 = os.path.join(test_dir, 'dummy2.pdf')
    
    # 1. Create dummy files
    create_dummy_pdf(dummy1, pages=3)
    create_dummy_pdf(dummy2, pages=2)
    print("[OK] Generated dummy PDFs (dummy1: 3 pages, dummy2: 2 pages)")
    
    # 2. Test Merge
    merged = os.path.join(test_dir, 'merged.pdf')
    merge_pdfs([dummy1, dummy2], merged)
    preview = get_pdf_preview_data(merged, max_thumbnails=1)
    assert preview['page_count'] == 5, f"Expected 5 pages, got {preview['page_count']}"
    print("[OK] PDF Merge verified successfully. Output page count: 5")
    
    # 3. Test Split Range
    split_dir = os.path.join(test_dir, 'splits')
    os.makedirs(split_dir, exist_ok=True)
    splits = split_pdf_by_ranges(merged, "1-2, 4-5", split_dir)
    assert len(splits) == 2, f"Expected 2 split documents, got {len(splits)}"
    print("[OK] PDF Split Range verified successfully. Created 2 range files.")
    
    # 4. Test Split Every Page
    splits_all = split_pdf_every_page(dummy1, split_dir)
    assert len(splits_all) == 3, f"Expected 3 page files, got {len(splits_all)}"
    print("[OK] PDF Split Every Page verified successfully. Created 3 files.")
    
    # 5. Test Split Every N Pages
    splits_n = split_pdf_every_n_pages(merged, 2, split_dir)
    assert len(splits_n) == 3, f"Expected 3 chunk files, got {len(splits_n)}" # 5 pages split by 2 -> [2, 2, 1] -> 3 files
    print("[OK] PDF Split Every N Pages verified successfully. Created 3 files.")
    
    # 6. Test Compress
    compressed = os.path.join(test_dir, 'compressed.pdf')
    compress_pdf(dummy1, compressed, level='low')
    assert os.path.exists(compressed), "Compressed PDF file does not exist"
    print("[OK] PDF Compress verified successfully.")
    
    # 7. Test Rotate
    rotated = os.path.join(test_dir, 'rotated.pdf')
    rotate_pdf(dummy1, rotated, 90, selected_pages=["1", "3"])
    assert os.path.exists(rotated), "Rotated PDF file does not exist"
    print("[OK] PDF Rotate verified successfully.")
    
    # 8. Test Extract
    extracted = os.path.join(test_dir, 'extracted.pdf')
    extract_pages(merged, extracted, "1, 3, 5")
    preview_ext = get_pdf_preview_data(extracted, max_thumbnails=1)
    assert preview_ext['page_count'] == 3, f"Expected 3 extracted pages, got {preview_ext['page_count']}"
    print("[OK] PDF Extract verified successfully. Output page count: 3")
    
    # 9. Test Rearrange
    rearranged = os.path.join(test_dir, 'rearranged.pdf')
    rearrange_pages(dummy1, rearranged, [2, 0, 1]) # page 3, page 1, page 2
    preview_re = get_pdf_preview_data(rearranged, max_thumbnails=1)
    assert preview_re['page_count'] == 3, "Expected rearranged PDF to have 3 pages"
    print("[OK] PDF Rearrange verified successfully.")
    
    # 10. Test Delete
    deleted = os.path.join(test_dir, 'deleted.pdf')
    delete_pdf_pages(dummy1, deleted, "2") # Delete page 2 -> 2 pages left
    preview_del = get_pdf_preview_data(deleted, max_thumbnails=1)
    assert preview_del['page_count'] == 2, f"Expected 2 pages left, got {preview_del['page_count']}"
    print("[OK] PDF Delete verified successfully. Output page count: 2")
    
    # 11. Test PDF to Images
    conv_dir = os.path.join(test_dir, 'pdf_to_images')
    imgs = pdf_to_images(dummy1, conv_dir, 'PNG', dpi=100)
    assert len(imgs) == 3, f"Expected 3 images, got {len(imgs)}"
    print("[OK] PDF-to-Images conversion verified successfully.")
    
    # 12. Test Images to PDF
    imgs_to_pdf_out = os.path.join(test_dir, 'images_to_pdf.pdf')
    images_to_pdf(imgs, imgs_to_pdf_out, page_size_name="A4", orientation="Portrait", margin=36)
    preview_conv = get_pdf_preview_data(imgs_to_pdf_out, max_thumbnails=1)
    assert preview_conv['page_count'] == 3, f"Expected 3 image pages, got {preview_conv['page_count']}"
    print("[OK] Images-to-PDF conversion verified successfully.")
    
    # 13. Test Previewer rendering
    page_img_bytes = get_single_page_image(dummy1, 1, dpi=72)
    assert len(page_img_bytes) > 0, "Rendered page bytes are empty"
    print("[OK] Single-page rendering verified successfully.")
    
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
    
    print("=== All Verification Tests Passed Successfully! ===")

if __name__ == '__main__':
    try:
        test_pipeline()
    except AssertionError as e:
        print(f"[FAIL] Verification failed: {e}")
        sys.exit(1)
    except Exception as e:
        print(f"[FAIL] Verification failed with exception: {e}")
        sys.exit(1)
