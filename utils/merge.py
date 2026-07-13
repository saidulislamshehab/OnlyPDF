import fitz
import os

def parse_page_range(range_str, total_pages):
    """
    Parses a page range string (e.g., '1-3, 5') into a list of 0-based page indices.
    """
    if not range_str or str(range_str).lower().strip() in ('', 'all'):
        return list(range(total_pages))
    
    pages = []
    parts = [p.strip() for p in str(range_str).split(',') if p.strip()]
    for part in parts:
        if '-' in part:
            try:
                start_str, end_str = part.split('-')
                start = int(start_str.strip()) - 1
                end = int(end_str.strip()) - 1
                start = max(0, min(start, total_pages - 1))
                end = max(0, min(end, total_pages - 1))
                if start <= end:
                    pages.extend(list(range(start, end + 1)))
                else:
                    pages.extend(list(range(start, end - 1, -1)))
            except ValueError:
                continue
        else:
            try:
                val = int(part.strip()) - 1
                if 0 <= val < total_pages:
                    pages.append(val)
            except ValueError:
                continue
    return pages

def merge_pdfs(pdf_configs, output_path, cover_page_path=None, preserve_bookmarks=True, preserve_metadata=True):
    """
    Merges a list of PDF files with advanced options.
    
    :param pdf_configs: List of dicts: [{"path": "...", "pages": "..."}] OR list of strings (file paths).
    :param output_path: Destination path.
    :param cover_page_path: Optional PDF or image path to insert as page 1.
    :param preserve_bookmarks: Whether to keep TOC/bookmarks.
    :param preserve_metadata: Whether to copy metadata from the first merged file.
    """
    if not pdf_configs:
        raise ValueError("No PDF configurations provided to merge.")
        
    merged_doc = fitz.open()
    try:
        # 1. Insert cover page if provided
        if cover_page_path and os.path.exists(cover_page_path):
            ext = cover_page_path.rsplit('.', 1)[-1].lower()
            if ext == 'pdf':
                with fitz.open(cover_page_path) as cover:
                    merged_doc.insert_pdf(cover)
            else:
                # Cover is an image, insert as image page
                img_doc = fitz.open()
                # Create a blank A4 page
                # A4: 595 x 842 points
                page = img_doc.new_page(width=595, height=842)
                page.insert_image(page.rect, filename=cover_page_path)
                merged_doc.insert_pdf(img_doc)
                img_doc.close()
                
        # 2. Insert each document pages
        first_metadata = None
        
        for config in pdf_configs:
            if isinstance(config, str):
                path = config
                pages_str = "all"
            else:
                path = config.get('path')
                pages_str = config.get('pages', 'all')
                
            if not path or not os.path.exists(path):
                raise FileNotFoundError(f"File not found: {path}")
                
            with fitz.open(path) as doc:
                if not first_metadata and len(doc) > 0:
                    first_metadata = doc.metadata
                    
                selected_pages = parse_page_range(pages_str, len(doc))
                if selected_pages:
                    if len(selected_pages) == len(doc) and selected_pages == list(range(len(doc))):
                        merged_doc.insert_pdf(doc)
                    else:
                        for pno in selected_pages:
                            merged_doc.insert_pdf(doc, from_page=pno, to_page=pno)
                    
        # 3. Preserve metadata if requested
        if preserve_metadata and first_metadata:
            merged_doc.set_metadata(first_metadata)
            
        # Optimize saving
        merged_doc.save(output_path, garbage=4, deflate=True)
    finally:
        merged_doc.close()
