import fitz
from PIL import Image
import io
import os

def compress_pdf(input_path, output_path, level='medium', custom_scale=None, custom_quality=None, compress_images_only=True):
    """
    Compresses a PDF file.
    
    :param input_path: Path to the input PDF.
    :param output_path: Path to save the compressed PDF.
    :param level: Compression level - 'low', 'medium', 'high', or 'custom'.
    :param custom_scale: Scaling factor for images (0.1 to 1.0) if level is 'custom'.
    :param custom_quality: JPEG quality (1 to 100) if level is 'custom'.
    :param compress_images_only: If True, only image replacement is performed. Otherwise, metadata is deflated too.
    """
    if not os.path.exists(input_path):
        raise FileNotFoundError(f"Input file not found: {input_path}")
        
    doc = fitz.open(input_path)
    
    try:
        # Default optimization options
        garbage_level = 4
        deflate_val = not compress_images_only
        
        # Decide scaling and quality
        scale = 1.0
        quality = 100
        should_compress_images = True
        
        if level == 'low':
            should_compress_images = False
        elif level == 'medium':
            scale = 0.6
            quality = 70
        elif level == 'high':
            scale = 0.35
            quality = 45
        elif level == 'custom':
            scale = float(custom_scale) if custom_scale is not None else 0.6
            quality = int(custom_quality) if custom_quality is not None else 70
            scale = max(0.1, min(scale, 1.0))
            quality = max(1, min(quality, 100))
        
        if should_compress_images:
            processed_xrefs = set()
            
            for page_num in range(len(doc)):
                page = doc[page_num]
                image_list = page.get_images()
                
                for img in image_list:
                    xref = img[0]
                    if xref in processed_xrefs:
                        continue
                        
                    try:
                        base_image = doc.extract_image(xref)
                        if not base_image:
                            continue
                            
                        image_bytes = base_image["image"]
                        
                        # Load image in PIL
                        img_pil = Image.open(io.BytesIO(image_bytes))
                        w, h = img_pil.size
                        
                        # Resize if image is large enough and scale is less than 1.0
                        if scale < 1.0 and (w > 200 or h > 200):
                            new_w = max(1, int(w * scale))
                            new_h = max(1, int(h * scale))
                            img_pil = img_pil.resize((new_w, new_h), Image.Resampling.LANCZOS)
                            
                        # Handle transparency for JPEG conversion
                        if img_pil.mode in ("RGBA", "P", "LA"):
                            # Create a white background
                            bg = Image.new("RGB", img_pil.size, (255, 255, 255))
                            if img_pil.mode == "RGBA":
                                bg.paste(img_pil, mask=img_pil.split()[3])
                            elif img_pil.mode == "LA":
                                bg.paste(img_pil, mask=img_pil.split()[1])
                            else:
                                bg.paste(img_pil.convert("RGBA"))
                            img_pil = bg
                        elif img_pil.mode != "RGB":
                            img_pil = img_pil.convert("RGB")
                            
                        # Save to buffer
                        out_buf = io.BytesIO()
                        img_pil.save(out_buf, format="JPEG", quality=quality, optimize=True)
                        compressed_img_bytes = out_buf.getvalue()
                        
                        # Replace image
                        doc.replace_image(xref, stream=compressed_img_bytes)
                        processed_xrefs.add(xref)
                    except Exception as e:
                        print(f"Skipping image compression at xref {xref}: {e}")
                        continue
                        
        # Save output document with garbage collection and compression options
        doc.save(output_path, garbage=garbage_level, deflate=deflate_val or not compress_images_only)
    finally:
        doc.close()
