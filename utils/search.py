import fitz

def search_text_in_pdf(pdf_path, query, case_sensitive=False):
    """
    Searches for a text query inside a PDF and returns the page indexes and bounding boxes.
    
    :param pdf_path: Path to the PDF.
    :param query: Query string to search.
    :param case_sensitive: Whether the search should be case sensitive.
    :return: A list of dicts: [{"page": 0, "rects": [{"x0": 10, "y0": 20, ...}, ...]}]
    """
    if not query:
        return []
        
    doc = fitz.open(pdf_path)
    results = []
    
    try:
        for page_idx in range(len(doc)):
            page = doc[page_idx]
            rects = page.search_for(query)
            
            if rects:
                serialized_rects = []
                for rect in rects:
                    serialized_rects.append({
                        "x0": rect.x0,
                        "y0": rect.y0,
                        "x1": rect.x1,
                        "y1": rect.y1,
                        "w": rect.width,
                        "h": rect.height
                    })
                
                results.append({
                    "page": page_idx,
                    "rects": serialized_rects
                })
    finally:
        doc.close()
        
    return results
