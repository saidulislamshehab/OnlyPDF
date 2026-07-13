import fitz
import os
import math

def hex_to_rgb(hex_str):
    """Converts #RRGGBB or #RGB to a tuple of floats between 0 and 1."""
    if not hex_str:
        return (0, 0, 0)
    hex_str = hex_str.lstrip('#')
    if len(hex_str) == 3:
        hex_str = ''.join([c*2 for c in hex_str])
    if len(hex_str) != 6:
        return (0, 0, 0)
    r = int(hex_str[0:2], 16) / 255.0
    g = int(hex_str[2:4], 16) / 255.0
    b = int(hex_str[4:6], 16) / 255.0
    return (r, g, b)

def apply_pdf_edits(input_path, output_path, edits_by_page, global_edits=None):
    """
    Applies text, images, shapes, and annotations to a PDF.
    
    :param input_path: Source PDF path.
    :param output_path: Output PDF path.
    :param edits_by_page: Dict mapping 0-based page index to list of edits.
                          Each edit has a 'type' (text, image, drawing, highlight, shape, etc.)
    :param global_edits: Dict of page numbers, watermarks, headers/footers to apply to all pages.
    """
    doc = fitz.open(input_path)
    try:
        total_pages = len(doc)
        
        # Apply page-specific edits
        for page_num_str, edits in edits_by_page.items():
            page_idx = int(page_num_str)
            if page_idx < 0 or page_idx >= total_pages:
                continue
            
            page = doc[page_idx]
            page_width = page.rect.width
            page_height = page.rect.height
            
            for edit in edits:
                edit_type = edit.get('type')
                color = hex_to_rgb(edit.get('color', '#000000'))
                
                if edit_type == 'text':
                    # Text inserts
                    x = edit.get('x', 50)
                    y = edit.get('y', 50)
                    text = edit.get('text', '')
                    size = edit.get('size', 12)
                    font = edit.get('font', 'helv') # standard PDF fonts: helv, times, cour
                    
                    page.insert_text(fitz.Point(x, y), text, fontsize=size, color=color, fontname=font)
                    
                elif edit_type == 'image' or edit_type == 'signature':
                    # Image inserts (including signature images)
                    img_path = edit.get('image_path')
                    if img_path and os.path.exists(img_path):
                        x = edit.get('x', 50)
                        y = edit.get('y', 50)
                        w = edit.get('w', 100)
                        h = edit.get('h', 100)
                        rect = fitz.Rect(x, y, x + w, y + h)
                        page.insert_image(rect, filename=img_path)
                        
                elif edit_type == 'highlight' or edit_type == 'underline' or edit_type == 'strikeout':
                    # Text style annotations over coordinates
                    x = edit.get('x', 50)
                    y = edit.get('y', 50)
                    w = edit.get('w', 100)
                    h = edit.get('h', 15)
                    rect = fitz.Rect(x, y, x + w, y + h)
                    
                    if edit_type == 'highlight':
                        annot = page.add_highlight_annot(rect)
                    elif edit_type == 'underline':
                        annot = page.add_underline_annot(rect)
                    else:
                        annot = page.add_strikeout_annot(rect)
                    
                    if annot:
                        annot.set_colors(stroke=color)
                        annot.update()
                        
                elif edit_type == 'sticky':
                    # Comment/Sticky Notes
                    x = edit.get('x', 50)
                    y = edit.get('y', 50)
                    text = edit.get('text', '')
                    annot = page.add_text_annot(fitz.Point(x, y), text, icon="Comment")
                    if annot:
                        annot.set_colors(stroke=color)
                        annot.update()
                        
                elif edit_type == 'shape':
                    # Rectangle, Circle, Line, Arrow
                    shape_kind = edit.get('kind', 'rect')
                    x = edit.get('x', 50)
                    y = edit.get('y', 50)
                    w = edit.get('w', 100)
                    h = edit.get('h', 100)
                    thickness = edit.get('thickness', 2)
                    
                    rect = fitz.Rect(x, y, x + w, y + h)
                    
                    if shape_kind == 'rect':
                        annot = page.add_rect_annot(rect)
                        if annot:
                            annot.set_colors(stroke=color)
                            annot.set_border(width=thickness)
                            annot.update()
                    elif shape_kind == 'circle':
                        annot = page.add_circle_annot(rect)
                        if annot:
                            annot.set_colors(stroke=color)
                            annot.set_border(width=thickness)
                            annot.update()
                    elif shape_kind == 'line' or shape_kind == 'arrow':
                        x2 = edit.get('x2', x + w)
                        y2 = edit.get('y2', y + h)
                        p1 = fitz.Point(x, y)
                        p2 = fitz.Point(x2, y2)
                        
                        annot = page.add_line_annot(p1, p2)
                        if annot:
                            annot.set_colors(stroke=color)
                            annot.set_border(width=thickness)
                            if shape_kind == 'arrow':
                                annot.set_line_ends(fitz.PDF_LINE_END_NONE, fitz.PDF_LINE_END_CLOSEDARROW)
                            annot.update()
                            
                elif edit_type == 'drawing':
                    # Freehand drawing paths (pencil tool)
                    paths = edit.get('paths', []) # list of lists of [x, y] coordinates
                    thickness = edit.get('thickness', 2)
                    
                    if paths:
                        point_paths = []
                        for path in paths:
                            points = [fitz.Point(pt[0], pt[1]) for pt in path]
                            point_paths.append(points)
                            
                        annot = page.add_ink_annot(point_paths)
                        if annot:
                            annot.set_colors(stroke=color)
                            annot.set_border(width=thickness)
                            annot.update()
                            
        # Apply global edits (Headers, Footers, Page Numbers, Watermarks)
        if global_edits:
            watermark_text = global_edits.get('watermark_text')
            header_text = global_edits.get('header_text')
            footer_text = global_edits.get('footer_text')
            page_numbers = global_edits.get('page_numbers', False)
            pn_location = global_edits.get('page_number_location', 'bottom_center') # bottom_left, bottom_center, bottom_right
            
            for page_idx in range(total_pages):
                page = doc[page_idx]
                page_width = page.rect.width
                page_height = page.rect.height
                
                # 1. Watermark
                if watermark_text:
                    # Insert diagonal, semi-transparent watermark text
                    # Standard size, rot, etc.
                    wm_color = hex_to_rgb(global_edits.get('watermark_color', '#cccccc'))
                    # We can use insert_text with a rotation angle
                    # Center of page
                    cx = page_width / 2
                    cy = page_height / 2
                    page.insert_text(
                        fitz.Point(cx - 150, cy),
                        watermark_text,
                        fontsize=48,
                        color=wm_color,
                        rotate=0,
                        fontname="helv",
                        stroke_opacity=0.3,
                        fill_opacity=0.3
                    )
                    
                # 2. Header
                if header_text:
                    h_color = hex_to_rgb(global_edits.get('header_color', '#666666'))
                    page.insert_text(
                        fitz.Point(50, 36),
                        header_text,
                        fontsize=9,
                        color=h_color,
                        fontname="helv"
                    )
                    
                # 3. Footer
                if footer_text:
                    f_color = hex_to_rgb(global_edits.get('footer_color', '#666666'))
                    page.insert_text(
                        fitz.Point(50, page_height - 36),
                        footer_text,
                        fontsize=9,
                        color=f_color,
                        fontname="helv"
                    )
                    
                # 4. Page Numbers
                if page_numbers:
                    pn_text = f"{page_idx + 1} of {total_pages}"
                    pn_color = hex_to_rgb(global_edits.get('page_number_color', '#666666'))
                    
                    y_pos = page_height - 36
                    if pn_location.startswith('top'):
                        y_pos = 36
                        
                    if 'left' in pn_location:
                        x_pos = 50
                    elif 'right' in pn_location:
                        # Est length
                        x_pos = page_width - 80
                    else: # center
                        x_pos = (page_width / 2) - 20
                        
                    page.insert_text(
                        fitz.Point(x_pos, y_pos),
                        pn_text,
                        fontsize=9,
                        color=pn_color,
                        fontname="helv"
                    )
                    
        doc.save(output_path, garbage=4, deflate=True)
    finally:
        doc.close()
