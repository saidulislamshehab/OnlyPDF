import fitz
import os

def rearrange_pages(input_path, output_path, new_order):
    """
    Rearranges the pages of a PDF according to the list of 0-based page indices.
    
    :param input_path: Path to the input PDF.
    :param output_path: Path to save the rearranged PDF.
    :param new_order: List of 0-indexed integers representing the new order.
    """
    if not os.path.exists(input_path):
        raise FileNotFoundError(f"Input file not found: {input_path}")
    if not new_order:
        raise ValueError("Rearrange order list cannot be empty.")
        
    doc = fitz.open(input_path)
    try:
        total_pages = len(doc)
        if total_pages == 0:
            raise ValueError("Input PDF is empty.")
            
        # Validate indices
        validated_order = []
        for idx in new_order:
            try:
                val = int(idx)
                if 0 <= val < total_pages:
                    validated_order.append(val)
            except ValueError:
                continue
                
        if not validated_order:
            raise ValueError("No valid page indices provided for rearranging.")
            
        out_doc = fitz.open()
        out_doc.insert_pdf(doc)
        out_doc.select(validated_order)
        out_doc.save(output_path, garbage=4, deflate=True)
        out_doc.close()
    finally:
        doc.close()

def delete_pdf_pages(input_path, output_path, delete_str):
    """
    Deletes pages from a PDF based on page numbers or ranges (e.g. "2, 4-6").
    
    :param input_path: Path to the input PDF.
    :param output_path: Path to save the modified PDF.
    :param delete_str: Ranges of pages to delete, e.g. "3" or "2, 4-5".
    """
    if not os.path.exists(input_path):
        raise FileNotFoundError(f"Input file not found: {input_path}")
        
    doc = fitz.open(input_path)
    try:
        total_pages = len(doc)
        if total_pages == 0:
            raise ValueError("Input PDF is empty.")
            
        # Parse ranges to delete (0-based)
        deleted_indices = set()
        parts = [p.strip() for p in delete_str.split(',') if p.strip()]
        
        for part in parts:
            if '-' in part:
                try:
                    start_str, end_str = part.split('-')
                    start = int(start_str.strip()) - 1
                    end = int(end_str.strip()) - 1
                    
                    start = max(0, min(start, total_pages - 1))
                    end = max(0, min(end, total_pages - 1))
                    if start > end:
                        start, end = end, start
                        
                    deleted_indices.update(range(start, end + 1))
                except ValueError:
                    continue
            else:
                try:
                    idx = int(part.strip()) - 1
                    if 0 <= idx < total_pages:
                        deleted_indices.add(idx)
                except ValueError:
                    continue
                    
        # Keep everything else
        keep_indices = [i for i in range(total_pages) if i not in deleted_indices]
        
        if not keep_indices:
            raise ValueError("Cannot delete all pages of the PDF. At least one page must remain.")
            
        out_doc = fitz.open()
        out_doc.insert_pdf(doc)
        out_doc.select(keep_indices)
        out_doc.save(output_path, garbage=4, deflate=True)
        out_doc.close()
    finally:
        doc.close()
