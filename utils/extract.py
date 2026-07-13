import fitz
import os

def extract_pages(input_path, output_path, ranges_str):
    """
    Extracts specified pages or page ranges from a PDF.
    
    :param input_path: Path to the input PDF.
    :param output_path: Path to save the extracted PDF.
    :param ranges_str: Page ranges to extract, e.g. "1-3, 5, 8-10".
    """
    if not os.path.exists(input_path):
        raise FileNotFoundError(f"Input file not found: {input_path}")
        
    doc = fitz.open(input_path)
    try:
        total_pages = len(doc)
        if total_pages == 0:
            raise ValueError("Input PDF is empty.")
            
        pages_to_extract = []
        parts = [p.strip() for p in ranges_str.split(',') if p.strip()]
        
        for part in parts:
            if '-' in part:
                try:
                    start_str, end_str = part.split('-')
                    start = int(start_str.strip()) - 1
                    end = int(end_str.strip()) - 1
                    
                    # Clamp values
                    start = max(0, min(start, total_pages - 1))
                    end = max(0, min(end, total_pages - 1))
                    if start > end:
                        start, end = end, start
                        
                    pages_to_extract.extend(range(start, end + 1))
                except ValueError:
                    continue
            else:
                try:
                    idx = int(part.strip()) - 1
                    if 0 <= idx < total_pages:
                        pages_to_extract.append(idx)
                except ValueError:
                    continue
                    
        # Remove duplicates while maintaining order
        seen = set()
        unique_pages = []
        for p in pages_to_extract:
            if p not in seen:
                seen.add(p)
                unique_pages.append(p)
                
        if not unique_pages:
            raise ValueError("No valid pages selected for extraction.")
            
        out_doc = fitz.open()
        out_doc.insert_pdf(doc)
        out_doc.select(unique_pages)
        out_doc.save(output_path, garbage=4, deflate=True)
        out_doc.close()
    finally:
        doc.close()
