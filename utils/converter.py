import os
import io
import fitz
from PIL import Image as PILImage
from reportlab.lib.pagesizes import A4, letter, legal
from reportlab.pdfgen import canvas

def hex_to_rgb_255(hex_str):
    """Converts #RRGGBB to a tuple of integers (0-255)."""
    if not hex_str:
        return (255, 255, 255)
    hex_str = hex_str.lstrip('#')
    if len(hex_str) == 3:
        hex_str = ''.join([c*2 for c in hex_str])
    if len(hex_str) != 6:
        return (255, 255, 255)
    return (int(hex_str[0:2], 16), int(hex_str[2:4], 16), int(hex_str[4:6], 16))

def images_to_pdf(image_paths, output_path, page_size_name="A4", orientation="Portrait", margin=36, bg_color="#FFFFFF", auto_fit=True):
    """
    Converts a list of images into a single PDF using ReportLab and Pillow.
    
    :param image_paths: List of absolute image paths.
    :param output_path: Destination path for the generated PDF.
    :param page_size_name: 'A4', 'Letter', or 'Legal'.
    :param orientation: 'Portrait' or 'Landscape'.
    :param margin: Margin size in points (72 points = 1 inch).
    :param bg_color: Page background color hex code.
    :param auto_fit: If True, scales images to fit printable area. Otherwise draws at original DPI.
    """
    if not image_paths:
        raise ValueError("No images provided to convert.")
        
    # Standard dimensions in points
    sizes = {
        "A4": A4,
        "LETTER": letter,
        "LEGAL": legal
    }
    
    base_size = sizes.get(page_size_name.upper(), A4)
    
    if orientation.lower() == "landscape":
        width, height = base_size[1], base_size[0]
    else:
        width, height = base_size[0], base_size[1]
        
    c = canvas.Canvas(output_path, pagesize=(width, height))
    
    r, g, b = hex_to_rgb_255(bg_color)
    
    for img_path in image_paths:
        if not os.path.exists(img_path):
            continue
            
        try:
            # Set background color
            c.setFillColorRGB(r/255.0, g/255.0, b/255.0)
            c.rect(0, 0, width, height, fill=1, stroke=0)
            
            # Get original image dimensions
            with PILImage.open(img_path) as img:
                img_w, img_h = img.size
                
            # Compute available printable dimensions
            printable_w = width - (2 * margin)
            printable_h = height - (2 * margin)
            
            if img_w == 0 or img_h == 0 or printable_w <= 0 or printable_h <= 0:
                continue
                
            if auto_fit:
                # Maintain aspect ratio scaling to fit printable area
                scale = min(printable_w / img_w, printable_h / img_h)
                new_w = img_w * scale
                new_h = img_h * scale
            else:
                # Keep original resolution but clamp if it exceeds boundaries
                scale_w = printable_w / img_w
                scale_h = printable_h / img_h
                scale = min(1.0, scale_w, scale_h)
                new_w = img_w * scale
                new_h = img_h * scale
                
            # Centering coordinates
            x = margin + (printable_w - new_w) / 2
            y = margin + (printable_h - new_h) / 2
            
            c.drawImage(img_path, x, y, width=new_w, height=new_h, preserveAspectRatio=True)
            c.showPage()
        except Exception as e:
            print(f"Error adding image {img_path} to PDF: {e}")
            continue
            
    c.save()

def pdf_to_images(pdf_path, output_dir, img_format="PNG", dpi=150):
    """
    Converts all PDF pages into images and saves them in the output directory.
    Supports PNG, JPEG, WEBP, TIFF, BMP.
    """
    if not os.path.exists(pdf_path):
        raise FileNotFoundError(f"PDF file not found: {pdf_path}")
        
    os.makedirs(output_dir, exist_ok=True)
    created_files = []
    
    doc = fitz.open(pdf_path)
    try:
        total_pages = len(doc)
        if total_pages == 0:
            raise ValueError("Input PDF is empty.")
            
        scale = dpi / 72.0
        matrix = fitz.Matrix(scale, scale)
        
        for idx in range(total_pages):
            page = doc[idx]
            pix = page.get_pixmap(matrix=matrix)
            
            # Save using Pillow for safety across all formats
            img_data = pix.tobytes("png")
            with PILImage.open(io.BytesIO(img_data)) as pil_img:
                ext = img_format.lower()
                if ext == "jpeg":
                    ext = "jpg"
                filename = f"page_{idx+1}.{ext}"
                out_path = os.path.join(output_dir, filename)
                
                # Handle JPEG background (if image has alpha channel)
                if img_format.upper() in ("JPEG", "JPG") and pil_img.mode in ("RGBA", "P"):
                    bg = PILImage.new("RGB", pil_img.size, (255, 255, 255))
                    bg.paste(pil_img, mask=pil_img.split()[3] if pil_img.mode == "RGBA" else None)
                    pil_img = bg
                elif img_format.upper() == "BMP" and pil_img.mode in ("RGBA", "P"):
                    # BMP doesn't support alpha transparency well in standard viewers
                    bg = PILImage.new("RGB", pil_img.size, (255, 255, 255))
                    bg.paste(pil_img, mask=pil_img.split()[3] if pil_img.mode == "RGBA" else None)
                    pil_img = bg
                    
                pil_img.save(out_path, format=img_format.upper())
                created_files.append(out_path)
    finally:
        doc.close()
        
    return created_files

def pdf_to_text(pdf_path, output_path):
    """
    Extracts all text from a PDF and saves it as a text file.
    """
    doc = fitz.open(pdf_path)
    try:
        text_content = []
        for page_idx in range(len(doc)):
            text_content.append(f"--- Page {page_idx + 1} ---")
            text_content.append(doc[page_idx].get_text("text"))
        
        with open(output_path, "w", encoding="utf-8") as f:
            f.write("\n\n".join(text_content))
    finally:
        doc.close()

def pdf_to_html(pdf_path, output_path):
    """
    Converts PDF pages into HTML format.
    """
    doc = fitz.open(pdf_path)
    try:
        html_content = [
            "<!DOCTYPE html>",
            "<html>",
            "<head>",
            "<meta charset='utf-8'>",
            "<title>Converted PDF</title>",
            "<style>body { font-family: sans-serif; margin: 30px; } .page { margin-bottom: 50px; border-bottom: 1px solid #ccc; padding-bottom: 20px; }</style>",
            "</head>",
            "<body>"
        ]
        
        for page_idx in range(len(doc)):
            html_content.append(f"<div class='page' id='page-{page_idx + 1}'>")
            html_content.append(f"<h2>Page {page_idx + 1}</h2>")
            html_content.append(doc[page_idx].get_text("html"))
            html_content.append("</div>")
            
        html_content.append("</body></html>")
        
        with open(output_path, "w", encoding="utf-8") as f:
            f.write("\n".join(html_content))
    finally:
        doc.close()

def pdf_to_markdown(pdf_path, output_path):
    """
    Converts PDF pages into basic Markdown format.
    """
    doc = fitz.open(pdf_path)
    try:
        md_content = []
        for page_idx in range(len(doc)):
            md_content.append(f"# Page {page_idx + 1}\n")
            
            # Retrieve text blocks
            blocks = doc[page_idx].get_text("blocks")
            # Sort blocks by vertical then horizontal position
            blocks.sort(key=lambda b: (b[1], b[0]))
            
            for b in blocks:
                text = b[4].strip()
                if not text:
                    continue
                # If text looks like a heading (e.g. single line, capital letters, or short)
                if len(text) < 60 and not text.endswith(('.', ',', ';')):
                    md_content.append(f"## {text}\n")
                else:
                    # Clean newlines inside paragraphs
                    clean_text = text.replace('\n', ' ')
                    md_content.append(f"{clean_text}\n")
                    
            md_content.append("\n---\n")
            
        with open(output_path, "w", encoding="utf-8") as f:
            f.write("\n".join(md_content))
    finally:
        doc.close()
