import fitz
import hashlib

def is_page_blank(page):
    """
    Checks if a PDF page is blank by analyzing its text, drawings, and images.
    """
    # 1. Check for text content
    text = page.get_text().strip()
    if text:
        return False
        
    # 2. Check for drawings/shapes
    drawings = page.get_drawings()
    if drawings:
        return False
        
    # 3. Check for images
    images = page.get_images()
    if images:
        return False
        
    return True

def delete_blank_pages(input_path, output_path):
    """
    Removes all blank pages from the PDF.
    """
    doc = fitz.open(input_path)
    try:
        pages_to_keep = []
        for i in range(len(doc)):
            if not is_page_blank(doc[i]):
                pages_to_keep.append(i)
                
        if len(pages_to_keep) == 0:
            raise ValueError("All pages in the PDF are blank. Cannot delete all pages.")
            
        # Create a new document with only non-blank pages
        new_doc = fitz.open()
        for pno in pages_to_keep:
            new_doc.insert_pdf(doc, from_page=pno, to_page=pno)
        new_doc.save(output_path, garbage=4, deflate=True)
        new_doc.close()
        return len(doc) - len(pages_to_keep)
    finally:
        doc.close()

def delete_duplicate_pages(input_path, output_path):
    """
    Removes duplicate pages based on a hash of their text and block layouts.
    Only preserves the first occurrence of each unique page.
    """
    doc = fitz.open(input_path)
    try:
        seen_hashes = set()
        pages_to_keep = []
        
        for i in range(len(doc)):
            # Create a structural representation of the page
            page = doc[i]
            blocks = page.get_text("blocks")
            images = page.get_images()
            
            # Create a simple hash key
            hasher = hashlib.md5()
            hasher.update(str(blocks).encode('utf-8'))
            hasher.update(str(len(images)).encode('utf-8'))
            
            # Also hash the drawings to catch visual differences
            drawings = page.get_drawings()
            hasher.update(str(len(drawings)).encode('utf-8'))
            
            page_hash = hasher.hexdigest()
            
            if page_hash not in seen_hashes:
                seen_hashes.add(page_hash)
                pages_to_keep.append(i)
                
        if len(pages_to_keep) == len(doc):
            # No duplicates found, copy input to output
            doc.save(output_path, garbage=4, deflate=True)
            return 0
            
        new_doc = fitz.open()
        for pno in pages_to_keep:
            new_doc.insert_pdf(doc, from_page=pno, to_page=pno)
        new_doc.save(output_path, garbage=4, deflate=True)
        new_doc.close()
        return len(doc) - len(pages_to_keep)
    finally:
        doc.close()
