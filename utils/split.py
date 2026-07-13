import fitz
import os
import zipfile

def split_pdf_by_ranges(input_path, ranges_str, output_dir):
    """
    Splits PDF by page ranges (e.g., '1-3, 5, 8-10').
    Creates one PDF file per range in the output directory.
    
    :param input_path: Path to the input PDF.
    :param ranges_str: String representing page ranges.
    :param output_dir: Directory where split PDFs should be saved.
    :return: List of absolute file paths created.
    """
    if not os.path.exists(input_path):
        raise FileNotFoundError(f"Input file not found: {input_path}")
        
    os.makedirs(output_dir, exist_ok=True)
    
    with fitz.open(input_path) as doc:
        total_pages = len(doc)
        if total_pages == 0:
            raise ValueError("Input PDF is empty.")
            
        created_files = []
        parts = [p.strip() for p in ranges_str.split(',') if p.strip()]
        
        for idx, part in enumerate(parts):
            try:
                if '-' in part:
                    start_str, end_str = part.split('-')
                    start = int(start_str.strip()) - 1
                    end = int(end_str.strip()) - 1
                else:
                    start = int(part.strip()) - 1
                    end = start
                
                # Check range bounds and clamp
                start = max(0, min(start, total_pages - 1))
                end = max(0, min(end, total_pages - 1))
                if start > end:
                    start, end = end, start
                
                out_doc = fitz.open()
                out_doc.insert_pdf(doc, from_page=start, to_page=end)
                
                # Filename scheme
                range_name = f"{start+1}_to_{end+1}" if start != end else f"{start+1}"
                filename = f"split_{idx+1}_range_{range_name}.pdf"
                out_path = os.path.join(output_dir, filename)
                
                out_doc.save(out_path, garbage=4, deflate=True)
                out_doc.close()
                created_files.append(out_path)
            except Exception as e:
                # Log error or continue to next range
                print(f"Error parsing split range '{part}': {e}")
                continue
                
    return created_files

def split_pdf_every_page(input_path, output_dir):
    """
    Splits every page of the PDF into a separate PDF file.
    
    :param input_path: Path to the input PDF.
    :param output_dir: Directory to save the files.
    :return: List of absolute file paths created.
    """
    if not os.path.exists(input_path):
        raise FileNotFoundError(f"Input file not found: {input_path}")
        
    os.makedirs(output_dir, exist_ok=True)
    
    created_files = []
    with fitz.open(input_path) as doc:
        total_pages = len(doc)
        for i in range(total_pages):
            out_doc = fitz.open()
            out_doc.insert_pdf(doc, from_page=i, to_page=i)
            out_path = os.path.join(output_dir, f"page_{i+1}.pdf")
            out_doc.save(out_path, garbage=4, deflate=True)
            out_doc.close()
            created_files.append(out_path)
            
    return created_files

def split_pdf_every_n_pages(input_path, n, output_dir):
    """
    Splits the PDF into chunks of N pages.
    
    :param input_path: Path to the input PDF.
    :param n: Number of pages per split document.
    :param output_dir: Directory to save files.
    :return: List of absolute file paths created.
    """
    if n <= 0:
        raise ValueError("N must be a positive integer.")
    if not os.path.exists(input_path):
        raise FileNotFoundError(f"Input file not found: {input_path}")
        
    os.makedirs(output_dir, exist_ok=True)
    
    created_files = []
    with fitz.open(input_path) as doc:
        total_pages = len(doc)
        for i in range(0, total_pages, n):
            start = i
            end = min(i + n - 1, total_pages - 1)
            out_doc = fitz.open()
            out_doc.insert_pdf(doc, from_page=start, to_page=end)
            out_path = os.path.join(output_dir, f"pages_{start+1}_to_{end+1}.pdf")
            out_doc.save(out_path, garbage=4, deflate=True)
            out_doc.close()
            created_files.append(out_path)
            
    return created_files

def create_zip_archive(file_paths, zip_path):
    """
    Packages a list of files into a ZIP archive.
    
    :param file_paths: List of file paths to add.
    :param zip_path: Path where the ZIP should be saved.
    :return: The zip_path.
    """
    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zipf:
        for file in file_paths:
            if os.path.exists(file):
                zipf.write(file, os.path.basename(file))
    return zip_path

def split_pdf_by_bookmarks(input_path, output_dir):
    """
    Splits the PDF at top-level bookmarks.
    
    :param input_path: Path to the input PDF.
    :param output_dir: Directory to save the files.
    :return: List of absolute file paths created.
    """
    if not os.path.exists(input_path):
        raise FileNotFoundError(f"Input file not found: {input_path}")
        
    os.makedirs(output_dir, exist_ok=True)
    
    created_files = []
    with fitz.open(input_path) as doc:
        total_pages = len(doc)
        toc = doc.get_toc() # list of [level, title, page]
        
        # Filter for top-level bookmarks (level = 1)
        top_level_bookmarks = [item for item in toc if item[0] == 1]
        
        if not top_level_bookmarks:
            raise ValueError("No top-level bookmarks found in this PDF.")
            
        # Get start pages of each bookmark
        # page number in get_toc() is 1-indexed, convert to 0-indexed
        split_points = []
        for item in top_level_bookmarks:
            p_num = item[2] - 1
            if p_num >= 0 and p_num < total_pages:
                # Sanitise bookmark title
                title = item[1]
                split_points.append((title, p_num))
                
        # Sort split points by page number
        split_points.sort(key=lambda x: x[1])
        
        # De-duplicate page split points
        unique_splits = []
        for title, p in split_points:
            if not unique_splits or unique_splits[-1][1] != p:
                unique_splits.append((title, p))
                
        if not unique_splits:
            raise ValueError("No valid bookmark split points found.")
            
        # Append end point
        for i in range(len(unique_splits)):
            title, start = unique_splits[i]
            # End page is start of next split - 1, or total_pages - 1
            end = unique_splits[i+1][1] - 1 if i + 1 < len(unique_splits) else total_pages - 1
            
            # Skip if range is invalid
            if start > end:
                continue
                
            # Sanitise title for filename
            clean_title = "".join([c for c in title if c.isalnum() or c in (' ', '_', '-')]).strip()
            clean_title = clean_title.replace(' ', '_')[:30] # Limit length
            if not clean_title:
                clean_title = f"section_{i+1}"
                
            out_doc = fitz.open()
            out_doc.insert_pdf(doc, from_page=start, to_page=end)
            
            filename = f"split_{i+1}_{clean_title}.pdf"
            out_path = os.path.join(output_dir, filename)
            
            out_doc.save(out_path, garbage=4, deflate=True)
            out_doc.close()
            created_files.append(out_path)
            
    return created_files
