import fitz

def read_pdf_metadata(pdf_path):
    """
    Reads detailed PDF properties, fonts, and embedded images.
    """
    doc = fitz.open(pdf_path)
    try:
        # Standard metadata dict
        meta = doc.metadata or {}
        
        # Gather fonts and image details across all pages
        fonts = set()
        image_count = 0
        
        for page_idx in range(len(doc)):
            page = doc[page_idx]
            
            # Fonts
            page_fonts = page.get_fonts() # list of tuples: (xref, name, type, ...)
            for f in page_fonts:
                fonts.add(f[3] if len(f) > 3 else f[1]) # font name
                
            # Images
            page_images = page.get_images()
            image_count += len(page_images)
            
        # Serialize metadata structure
        properties = {
            "title": meta.get("title", ""),
            "author": meta.get("author", ""),
            "subject": meta.get("subject", ""),
            "keywords": meta.get("keywords", ""),
            "creator": meta.get("creator", ""),
            "producer": meta.get("producer", ""),
            "creation_date": meta.get("creationDate", ""),
            "modified_date": meta.get("modDate", ""),
            "pdf_version": meta.get("format", ""),
            "encryption": meta.get("encryption", "None") if meta.get("encryption") else "None",
            "is_encrypted": doc.is_encrypted,
            "page_count": len(doc),
            "fonts": sorted(list(fonts)),
            "image_count": image_count
        }
    finally:
        doc.close()
        
    return properties

def write_pdf_metadata(input_path, output_path, new_metadata):
    """
    Writes updated Title, Author, Subject, and Keywords to the PDF.
    
    :param new_metadata: Dict with keys: title, author, subject, keywords
    """
    doc = fitz.open(input_path)
    try:
        # Fetch current metadata as baseline
        meta = doc.metadata or {}
        
        # Merge updates
        meta["title"] = new_metadata.get("title", meta.get("title", ""))
        meta["author"] = new_metadata.get("author", meta.get("author", ""))
        meta["subject"] = new_metadata.get("subject", meta.get("subject", ""))
        meta["keywords"] = new_metadata.get("keywords", meta.get("keywords", ""))
        
        doc.set_metadata(meta)
        doc.save(output_path, garbage=4, deflate=True)
    finally:
        doc.close()
