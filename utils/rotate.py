import fitz
import os

def rotate_pdf(input_path, output_path, rotation_degree, selected_pages=None):
    """
    Rotates all or selected pages of a PDF.
    
    :param input_path: Path to the input PDF.
    :param output_path: Path to save the rotated PDF.
    :param rotation_degree: Degree to rotate (90, 180, 270).
    :param selected_pages: List of 1-indexed page numbers to rotate. If None or empty, all pages are rotated.
    """
    if not os.path.exists(input_path):
        raise FileNotFoundError(f"Input file not found: {input_path}")
    if rotation_degree not in (90, 180, 270):
        raise ValueError("Rotation degree must be 90, 180, or 270.")
        
    doc = fitz.open(input_path)
    try:
        total_pages = len(doc)
        if total_pages == 0:
            raise ValueError("Input PDF is empty.")
            
        # Parse selected pages
        if selected_pages:
            # Clean and map to 0-indexed indices
            indices = []
            for p in selected_pages:
                try:
                    val = int(p) - 1
                    if 0 <= val < total_pages:
                        indices.append(val)
                except ValueError:
                    continue
        else:
            indices = list(range(total_pages))
            
        for idx in indices:
            page = doc[idx]
            current_rotation = page.rotation
            new_rotation = (current_rotation + rotation_degree) % 360
            page.set_rotation(new_rotation)
            
        doc.save(output_path, garbage=4, deflate=True)
    finally:
        doc.close()
