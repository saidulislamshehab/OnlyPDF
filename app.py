import os
import uuid
import time
import shutil
import threading
from flask import Flask, request, jsonify, render_template, send_from_directory, abort
from werkzeug.utils import secure_filename

from config import Config
from utils.preview import get_pdf_preview_data, get_single_page_image, format_file_size
from utils.merge import merge_pdfs
from utils.split import split_pdf_by_ranges, split_pdf_every_page, split_pdf_every_n_pages, create_zip_archive, split_pdf_by_bookmarks
from utils.compress import compress_pdf
from utils.rotate import rotate_pdf
from utils.extract import extract_pages
from utils.rearrange import rearrange_pages, delete_pdf_pages
from utils.converter import images_to_pdf, pdf_to_images, pdf_to_text, pdf_to_html, pdf_to_markdown
from utils.delete_special import delete_blank_pages, delete_duplicate_pages
from utils.editor import apply_pdf_edits
from utils.security import encrypt_pdf, decrypt_pdf
from utils.ocr import ocr_pdf_to_text, ocr_pdf_to_searchable_pdf, ocr_image_to_text, is_ocr_available
from utils.search import search_text_in_pdf
from utils.metadata import read_pdf_metadata, write_pdf_metadata

import mimetypes
mimetypes.init()
mimetypes.add_type('text/css', '.css')
mimetypes.add_type('application/javascript', '.js')

from werkzeug.middleware.proxy_fix import ProxyFix

app = Flask(__name__)
app.config.from_object(Config)
app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1, x_prefix=1)

# Ensure directories exist
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
os.makedirs(app.config['TEMP_FOLDER'], exist_ok=True)

def cleanup_temp_files(upload_dir, temp_dir, max_age_seconds=1800):
    """
    Background worker that runs indefinitely and deletes uploaded/processed files 
    older than max_age_seconds (30 minutes).
    """
    while True:
        try:
            now = time.time()
            for directory in [upload_dir, temp_dir]:
                if not os.path.exists(directory):
                    continue
                for filename in os.listdir(directory):
                    filepath = os.path.join(directory, filename)
                    # Leave gitkeep or hidden config files alone
                    if filename.startswith('.'):
                        continue
                    try:
                        mtime = os.path.getmtime(filepath)
                        if now - mtime > max_age_seconds:
                            if os.path.isdir(filepath):
                                shutil.rmtree(filepath)
                            else:
                                os.remove(filepath)
                    except OSError as e:
                        print(f"Error deleting file {filepath}: {e}")
        except Exception as e:
            print(f"Cleanup thread exception: {e}")
        # Check every 5 minutes
        time.sleep(300)

# Start temporary files clean-up thread
cleanup_thread = threading.Thread(
    target=cleanup_temp_files, 
    args=(app.config['UPLOAD_FOLDER'], app.config['TEMP_FOLDER']),
    daemon=True
)
cleanup_thread.start()

def allowed_file(filename, allowed_set):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in allowed_set

# --- Page Routes ---

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/merge')
def merge_page():
    return render_template('merge.html')

@app.route('/split')
def split_page():
    return render_template('split.html')

@app.route('/compress')
def compress_page():
    return render_template('compress.html')

@app.route('/rotate')
def rotate_page():
    return render_template('rotate.html')

@app.route('/delete')
def delete_page():
    return render_template('delete.html')

@app.route('/extract')
def extract_page():
    return render_template('extract.html')

@app.route('/rearrange')
def rearrange_page():
    return render_template('rearrange.html')

@app.route('/image_to_pdf')
def image_to_pdf_page():
    return render_template('image_to_pdf.html')

@app.route('/pdf_to_image')
def pdf_to_image_page():
    return render_template('pdf_to_image.html')

@app.route('/preview')
def preview_page():
    return render_template('preview.html')

@app.route('/edit')
def edit_page():
    return render_template('edit.html')

@app.route('/security')
def security_page():
    return render_template('security.html')

@app.route('/ocr')
def ocr_page():
    return render_template('ocr.html')

@app.route('/metadata')
def metadata_page():
    return render_template('metadata.html')

@app.route('/settings')
def settings_page():
    return render_template('settings.html')

# --- API Endpoints ---

@app.route('/api/upload', methods=['POST'])
def upload_file():
    """
    Accepts uploads of PDF or image files, saves them, and returns metadata.
    """
    if 'files' not in request.files:
        return jsonify({"error": "No file part in the request"}), 400
        
    uploaded_files = request.files.getlist('files')
    if not uploaded_files or uploaded_files[0].filename == '':
        return jsonify({"error": "No files selected for upload"}), 400
        
    saved_metadata = []
    
    # Combined allowed set for quick lookups
    allowed_images = app.config['ALLOWED_EXTENSIONS']['image']
    allowed_pdfs = app.config['ALLOWED_EXTENSIONS']['pdf']
    all_allowed = allowed_images.union(allowed_pdfs)
    
    for file in uploaded_files:
        filename = file.filename
        if not allowed_file(filename, all_allowed):
            return jsonify({"error": f"File type not allowed: {filename}"}), 400
            
        # Secure filename and add uuid prefix to avoid collisions
        secured = secure_filename(filename)
        unique_name = f"{uuid.uuid4().hex}_{secured}"
        filepath = os.path.join(app.config['UPLOAD_FOLDER'], unique_name)
        
        file.save(filepath)
        
        file_size_bytes = os.path.getsize(filepath)
        file_size_str = format_file_size(file_size_bytes)
        
        is_pdf = filename.rsplit('.', 1)[1].lower() == 'pdf'
        pages_count = 0
        
        if is_pdf:
            try:
                preview_data = get_pdf_preview_data(filepath, max_thumbnails=1)
                pages_count = preview_data['page_count']
            except Exception as e:
                # Cleanup if corrupted
                os.remove(filepath)
                return jsonify({"error": f"Failed to parse PDF file '{filename}': Corrupted or invalid structure."}), 400
                
        saved_metadata.append({
            "original_name": filename,
            "saved_name": unique_name,
            "size": file_size_str,
            "size_bytes": file_size_bytes,
            "is_pdf": is_pdf,
            "page_count": pages_count
        })
        
    return jsonify({"files": saved_metadata})

@app.route('/api/preview/<filename>')
def api_preview(filename):
    """
    Generates preview data (metadata & base64 thumbnails) for an uploaded PDF.
    """
    filepath = os.path.join(app.config['UPLOAD_FOLDER'], secure_filename(filename))
    if not os.path.exists(filepath):
        return jsonify({"error": "File not found"}), 404
        
    try:
        data = get_pdf_preview_data(filepath)
        return jsonify(data)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/page-image/<filename>/<int:page_num>')
def api_page_image(filename, page_num):
    """
    Returns a high quality PNG render of a specific PDF page.
    """
    filepath = os.path.join(app.config['UPLOAD_FOLDER'], secure_filename(filename))
    if not os.path.exists(filepath):
        abort(404)
        
    dpi = request.args.get('dpi', 150, type=int)
    try:
        img_bytes = get_single_page_image(filepath, page_num, dpi=dpi)
        from flask import make_response
        response = make_response(img_bytes)
        response.headers.set('Content-Type', 'image/png')
        return response
    except Exception as e:
        abort(500)

@app.route('/api/merge', methods=['POST'])
def api_merge():
    data = request.json
    if not data or 'files' not in data:
        return jsonify({"error": "Missing files list"}), 400
        
    file_list = data['files']
    if len(file_list) < 2 and not data.get('cover_page'):
        return jsonify({"error": "At least 2 files are required to merge."}), 400
        
    configs = []
    for item in file_list:
        if isinstance(item, str):
            configs.append({
                "path": os.path.join(app.config['UPLOAD_FOLDER'], secure_filename(item)),
                "pages": "all"
            })
        else:
            configs.append({
                "path": os.path.join(app.config['UPLOAD_FOLDER'], secure_filename(item.get('saved_name'))),
                "pages": item.get('pages', 'all')
            })
            
    cover_path = None
    if data.get('cover_page'):
        cover_path = os.path.join(app.config['UPLOAD_FOLDER'], secure_filename(data['cover_page']))
        
    preserve_bookmarks = data.get('preserve_bookmarks', True)
    preserve_metadata = data.get('preserve_metadata', True)
    
    output_name = f"merged_{uuid.uuid4().hex[:8]}.pdf"
    output_path = os.path.join(app.config['TEMP_FOLDER'], output_name)
    
    try:
        merge_pdfs(configs, output_path, cover_page_path=cover_path, preserve_bookmarks=preserve_bookmarks, preserve_metadata=preserve_metadata)
        return jsonify({"download_url": f"/download/{output_name}"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/split', methods=['POST'])
def api_split():
    data = request.json
    if not data or 'file' not in data or 'mode' not in data:
        return jsonify({"error": "Missing split parameters"}), 400
        
    filename = secure_filename(data['file'])
    mode = data['mode']
    input_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    
    if not os.path.exists(input_path):
        return jsonify({"error": "Source file not found"}), 404
        
    split_dir = os.path.join(app.config['TEMP_FOLDER'], f"split_{uuid.uuid4().hex}")
    os.makedirs(split_dir, exist_ok=True)
    
    try:
        if mode == 'range':
            ranges = data.get('range', '')
            if not ranges:
                return jsonify({"error": "Missing page range specification"}), 400
            created = split_pdf_by_ranges(input_path, ranges, split_dir)
        elif mode == 'every':
            created = split_pdf_every_page(input_path, split_dir)
        elif mode == 'every_n':
            n = int(data.get('n', 1))
            created = split_pdf_every_n_pages(input_path, n, split_dir)
        elif mode == 'bookmarks':
            created = split_pdf_by_bookmarks(input_path, split_dir)
        else:
            return jsonify({"error": "Invalid split mode"}), 400
            
        if not created:
            return jsonify({"error": "No pages split."}), 400
            
        # If single PDF created, serve it directly, otherwise create ZIP
        if len(created) == 1:
            dest_name = os.path.basename(created[0])
            dest_path = os.path.join(app.config['TEMP_FOLDER'], dest_name)
            shutil.move(created[0], dest_path)
            shutil.rmtree(split_dir)
            return jsonify({"download_url": f"/download/{dest_name}"})
        else:
            zip_name = f"split_{uuid.uuid4().hex[:8]}.zip"
            zip_path = os.path.join(app.config['TEMP_FOLDER'], zip_name)
            create_zip_archive(created, zip_path)
            shutil.rmtree(split_dir)
            return jsonify({"download_url": f"/download/{zip_name}"})
    except Exception as e:
        if os.path.exists(split_dir):
            shutil.rmtree(split_dir)
        return jsonify({"error": str(e)}), 500

@app.route('/api/compress', methods=['POST'])
def api_compress():
    data = request.json
    if not data or 'file' not in data or 'level' not in data:
        return jsonify({"error": "Missing parameters"}), 400
        
    filename = secure_filename(data['file'])
    level = data['level']
    input_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    
    if not os.path.exists(input_path):
        return jsonify({"error": "File not found"}), 404
        
    output_name = f"compressed_{uuid.uuid4().hex[:8]}.pdf"
    output_path = os.path.join(app.config['TEMP_FOLDER'], output_name)
    
    try:
        custom_scale = data.get('custom_scale')
        custom_quality = data.get('custom_quality')
        compress_images_only = data.get('compress_images_only', True)
        
        compress_pdf(
            input_path, 
            output_path, 
            level=level, 
            custom_scale=custom_scale, 
            custom_quality=custom_quality,
            compress_images_only=compress_images_only
        )
        
        orig_size = os.path.getsize(input_path)
        comp_size = os.path.getsize(output_path)
        
        return jsonify({
            "original_size": format_file_size(orig_size),
            "compressed_size": format_file_size(comp_size),
            "original_size_bytes": orig_size,
            "compressed_size_bytes": comp_size,
            "download_url": f"/download/{output_name}"
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/rotate', methods=['POST'])
def api_rotate():
    data = request.json
    if not data or 'file' not in data or 'degree' not in data:
        return jsonify({"error": "Missing parameters"}), 400
        
    filename = secure_filename(data['file'])
    degree = int(data['degree'])
    pages = data.get('pages', None)  # list of pages or None
    
    input_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    if not os.path.exists(input_path):
        return jsonify({"error": "File not found"}), 404
        
    output_name = f"rotated_{uuid.uuid4().hex[:8]}.pdf"
    output_path = os.path.join(app.config['TEMP_FOLDER'], output_name)
    
    try:
        rotate_pdf(input_path, output_path, degree, pages)
        return jsonify({"download_url": f"/download/{output_name}"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/delete', methods=['POST'])
def api_delete():
    data = request.json
    if not data or 'file' not in data or 'delete_str' not in data:
        return jsonify({"error": "Missing parameters"}), 400
        
    filename = secure_filename(data['file'])
    delete_str = data['delete_str']
    
    input_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    if not os.path.exists(input_path):
        return jsonify({"error": "File not found"}), 404
        
    output_name = f"deleted_pages_{uuid.uuid4().hex[:8]}.pdf"
    output_path = os.path.join(app.config['TEMP_FOLDER'], output_name)
    
    try:
        delete_pdf_pages(input_path, output_path, delete_str)
        return jsonify({"download_url": f"/download/{output_name}"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/extract', methods=['POST'])
def api_extract():
    data = request.json
    if not data or 'file' not in data or 'extract_str' not in data:
        return jsonify({"error": "Missing parameters"}), 400
        
    filename = secure_filename(data['file'])
    extract_str = data['extract_str']
    
    input_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    if not os.path.exists(input_path):
        return jsonify({"error": "File not found"}), 404
        
    output_name = f"extracted_{uuid.uuid4().hex[:8]}.pdf"
    output_path = os.path.join(app.config['TEMP_FOLDER'], output_name)
    
    try:
        extract_pages(input_path, output_path, extract_str)
        return jsonify({"download_url": f"/download/{output_name}"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/rearrange', methods=['POST'])
def api_rearrange():
    data = request.json
    if not data or 'file' not in data or 'order' not in data:
        return jsonify({"error": "Missing parameters"}), 400
        
    filename = secure_filename(data['file'])
    order = data['order']  # list of 0-based page numbers
    
    input_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    if not os.path.exists(input_path):
        return jsonify({"error": "File not found"}), 404
        
    output_name = f"rearranged_{uuid.uuid4().hex[:8]}.pdf"
    output_path = os.path.join(app.config['TEMP_FOLDER'], output_name)
    
    try:
        rearrange_pages(input_path, output_path, order)
        return jsonify({"download_url": f"/download/{output_name}"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/image-to-pdf', methods=['POST'])
def api_image_to_pdf():
    data = request.json
    if not data or 'files' not in data:
        return jsonify({"error": "Missing images list"}), 400
        
    file_list = data['files']
    if not file_list:
        return jsonify({"error": "At least 1 image is required."}), 400
        
    input_paths = [os.path.join(app.config['UPLOAD_FOLDER'], secure_filename(f)) for f in file_list]
    
    page_size = data.get('page_size', 'A4')
    orientation = data.get('orientation', 'Portrait')
    margin = int(data.get('margin', 36))  # margins in points
    
    output_name = f"converted_images_{uuid.uuid4().hex[:8]}.pdf"
    output_path = os.path.join(app.config['TEMP_FOLDER'], output_name)
    
    try:
        images_to_pdf(input_paths, output_path, page_size, orientation, margin)
        return jsonify({"download_url": f"/download/{output_name}"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/pdf-to-image', methods=['POST'])
def api_pdf_to_image():
    data = request.json
    if not data or 'file' not in data:
        return jsonify({"error": "Missing file"}), 400
        
    filename = secure_filename(data['file'])
    img_format = data.get('format', 'PNG').upper()
    dpi = int(data.get('dpi', 150))
    
    input_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    if not os.path.exists(input_path):
        return jsonify({"error": "File not found"}), 404
        
    convert_dir = os.path.join(app.config['TEMP_FOLDER'], f"conv_{uuid.uuid4().hex}")
    os.makedirs(convert_dir, exist_ok=True)
    
    try:
        created = pdf_to_images(input_path, convert_dir, img_format, dpi)
        
        if not created:
            return jsonify({"error": "Failed to convert any pages."}), 400
            
        zip_name = f"converted_pages_{uuid.uuid4().hex[:8]}.zip"
        zip_path = os.path.join(app.config['TEMP_FOLDER'], zip_name)
        create_zip_archive(created, zip_path)
        shutil.rmtree(convert_dir)
        
        return jsonify({"download_url": f"/download/{zip_name}"})
    except Exception as e:
        if os.path.exists(convert_dir):
            shutil.rmtree(convert_dir)
        return jsonify({"error": str(e)}), 500

@app.route('/download/<filename>')
def download_file(filename):
    """
    Downloads file from the temp directory.
    """
    filename = secure_filename(filename)
    path = os.path.join(app.config['TEMP_FOLDER'], filename)
    if not os.path.exists(path):
        abort(404)
    return send_from_directory(app.config['TEMP_FOLDER'], filename, as_attachment=True)

# --- OnlyPDF API Endpoints ---

@app.route('/api/ocr/status')
def api_ocr_status():
    return jsonify({"available": is_ocr_available()})

@app.route('/api/files/list')
def api_list_files():
    files = []
    folder = app.config['UPLOAD_FOLDER']
    if os.path.exists(folder):
        for filename in os.listdir(folder):
            if filename.startswith('.'):
                continue
            filepath = os.path.join(folder, filename)
            if os.path.isdir(filepath):
                continue
            try:
                file_size_bytes = os.path.getsize(filepath)
                file_size_str = format_file_size(file_size_bytes)
                
                is_pdf = filename.lower().endswith('.pdf')
                page_count = 0
                if is_pdf:
                    try:
                        with fitz.open(filepath) as doc:
                            page_count = len(doc)
                    except Exception:
                        pass
                        
                original_name = filename
                if '_' in filename:
                    parts = filename.split('_', 1)
                    if len(parts[0]) == 32:
                        original_name = parts[1]
                        
                creation_time = os.path.getctime(filepath)
                
                files.append({
                    "saved_name": filename,
                    "original_name": original_name,
                    "size": file_size_str,
                    "size_bytes": file_size_bytes,
                    "is_pdf": is_pdf,
                    "page_count": page_count,
                    "created_at": creation_time
                })
            except Exception as e:
                print(f"Error reading file {filename}: {e}")
    return jsonify({"files": files})

@app.route('/api/files/rename', methods=['POST'])
def api_rename_file():
    data = request.json
    if not data or 'filename' not in data or 'new_name' not in data:
        return jsonify({"error": "Missing parameters"}), 400
    filename = secure_filename(data['filename'])
    new_name = secure_filename(data['new_name'])
    
    _, ext = os.path.splitext(filename)
    new_name_base, _ = os.path.splitext(new_name)
    new_filename = f"{new_name_base}{ext}"
    
    uuid_prefix = ""
    if '_' in filename:
        parts = filename.split('_', 1)
        if len(parts[0]) == 32:
            uuid_prefix = parts[0] + "_"
            
    old_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    new_saved_name = f"{uuid_prefix}{new_filename}"
    new_path = os.path.join(app.config['UPLOAD_FOLDER'], new_saved_name)
    
    if not os.path.exists(old_path):
        return jsonify({"error": "File not found"}), 404
        
    try:
        os.rename(old_path, new_path)
        return jsonify({"success": True, "new_saved_name": new_saved_name})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/files/duplicate', methods=['POST'])
def api_duplicate_file():
    data = request.json
    if not data or 'filename' not in data:
        return jsonify({"error": "Missing parameter"}), 400
    filename = secure_filename(data['filename'])
    
    old_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    if not os.path.exists(old_path):
        return jsonify({"error": "File not found"}), 404
        
    try:
        _, ext = os.path.splitext(filename)
        raw_name = filename
        uuid_prefix = uuid.uuid4().hex
        if '_' in filename:
            parts = filename.split('_', 1)
            if len(parts[0]) == 32:
                raw_name = parts[1]
                
        name_base, _ = os.path.splitext(raw_name)
        new_saved_name = f"{uuid_prefix}_{name_base}_copy{ext}"
        new_path = os.path.join(app.config['UPLOAD_FOLDER'], new_saved_name)
        
        shutil.copy2(old_path, new_path)
        return jsonify({"success": True, "new_saved_name": new_saved_name})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/files/delete', methods=['POST'])
def api_delete_file():
    data = request.json
    if not data or 'filename' not in data:
        return jsonify({"error": "Missing parameter"}), 400
    filename = secure_filename(data['filename'])
    filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    
    if not os.path.exists(filepath):
        return jsonify({"error": "File not found"}), 404
        
    try:
        os.remove(filepath)
        return jsonify({"success": True})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/files/details/<filename>')
def api_file_details(filename):
    filename = secure_filename(filename)
    filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    if not os.path.exists(filepath):
        return jsonify({"error": "File not found"}), 404
    try:
        if filename.lower().endswith('.pdf'):
            details = read_pdf_metadata(filepath)
            return jsonify(details)
        else:
            file_size_bytes = os.path.getsize(filepath)
            from PIL import Image
            with Image.open(filepath) as img:
                w, h = img.size
                fmt = img.format
                mode = img.mode
            return jsonify({
                "is_pdf": False,
                "size_bytes": file_size_bytes,
                "size": format_file_size(file_size_bytes),
                "width": w,
                "height": h,
                "format": fmt,
                "mode": mode
            })
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/edit', methods=['POST'])
def api_edit_pdf():
    data = request.json
    if not data or 'file' not in data or 'edits' not in data:
        return jsonify({"error": "Missing parameters"}), 400
        
    filename = secure_filename(data['file'])
    input_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    if not os.path.exists(input_path):
        return jsonify({"error": "File not found"}), 404
        
    output_name = f"edited_{uuid.uuid4().hex[:8]}.pdf"
    output_path = os.path.join(app.config['TEMP_FOLDER'], output_name)
    
    edits_by_page = data['edits']
    global_edits = data.get('global_edits')
    
    # Convert signature/image edits to absolute paths
    for page_num, page_edits in edits_by_page.items():
        for edit in page_edits:
            if edit.get('type') in ('image', 'signature') and edit.get('image_data_url'):
                import base64
                data_url = edit['image_data_url']
                if ',' in data_url:
                    header, base64_data = data_url.split(',', 1)
                else:
                    base64_data = data_url
                img_bytes = base64.b64decode(base64_data)
                temp_img_name = f"edit_img_{uuid.uuid4().hex}.png"
                temp_img_path = os.path.join(app.config['TEMP_FOLDER'], temp_img_name)
                with open(temp_img_path, 'wb') as f:
                    f.write(img_bytes)
                edit['image_path'] = temp_img_path
            elif edit.get('type') in ('image', 'signature') and edit.get('saved_name'):
                edit['image_path'] = os.path.join(app.config['UPLOAD_FOLDER'], secure_filename(edit['saved_name']))
                
    try:
        apply_pdf_edits(input_path, output_path, edits_by_page, global_edits)
        return jsonify({"download_url": f"/download/{output_name}"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/delete-blank-duplicate', methods=['POST'])
def api_delete_blank_duplicate():
    data = request.json
    if not data or 'file' not in data or 'action' not in data:
        return jsonify({"error": "Missing parameters"}), 400
    filename = secure_filename(data['file'])
    action = data['action']
    
    input_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    if not os.path.exists(input_path):
        return jsonify({"error": "File not found"}), 404
        
    output_name = f"{action}_removed_{uuid.uuid4().hex[:8]}.pdf"
    output_path = os.path.join(app.config['TEMP_FOLDER'], output_name)
    
    try:
        if action == 'blank':
            delete_blank_pages(input_path, output_path)
        elif action == 'duplicate':
            delete_duplicate_pages(input_path, output_path)
        else:
            return jsonify({"error": "Invalid action"}), 400
            
        return jsonify({"download_url": f"/download/{output_name}"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/extract/images', methods=['POST'])
def api_extract_images():
    data = request.json
    if not data or 'file' not in data:
        return jsonify({"error": "Missing file parameter"}), 400
    filename = secure_filename(data['file'])
    input_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    if not os.path.exists(input_path):
        return jsonify({"error": "File not found"}), 404
        
    temp_extract_dir = os.path.join(app.config['TEMP_FOLDER'], f"extracted_img_{uuid.uuid4().hex}")
    os.makedirs(temp_extract_dir, exist_ok=True)
    
    try:
        doc = fitz.open(input_path)
        extracted_paths = []
        image_idx = 1
        for page_num in range(len(doc)):
            page = doc[page_num]
            image_list = page.get_images()
            for img in image_list:
                xref = img[0]
                base_image = doc.extract_image(xref)
                if base_image:
                    image_bytes = base_image["image"]
                    image_ext = base_image["ext"]
                    img_name = f"image_p{page_num+1}_{image_idx}.{image_ext}"
                    img_path = os.path.join(temp_extract_dir, img_name)
                    with open(img_path, "wb") as f:
                        f.write(image_bytes)
                    extracted_paths.append(img_path)
                    image_idx += 1
        doc.close()
        
        if not extracted_paths:
            shutil.rmtree(temp_extract_dir)
            return jsonify({"error": "No embedded images found in this PDF."}), 400
            
        zip_name = f"extracted_images_{uuid.uuid4().hex[:8]}.zip"
        zip_path = os.path.join(app.config['TEMP_FOLDER'], zip_name)
        create_zip_archive(extracted_paths, zip_path)
        shutil.rmtree(temp_extract_dir)
        
        return jsonify({"download_url": f"/download/{zip_name}"})
    except Exception as e:
        if os.path.exists(temp_extract_dir):
            shutil.rmtree(temp_extract_dir)
        return jsonify({"error": str(e)}), 500

@app.route('/api/extract/hyperlinks')
def api_extract_hyperlinks():
    filename = secure_filename(request.args.get('file', ''))
    filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    if not os.path.exists(filepath):
        return jsonify({"error": "File not found"}), 404
        
    try:
        doc = fitz.open(filepath)
        links = []
        for page_idx in range(len(doc)):
            page = doc[page_idx]
            page_links = page.get_links()
            for link in page_links:
                if link.get('uri'):
                    links.append({
                        "page": page_idx + 1,
                        "uri": link['uri'],
                        "rect": [link['from'].x0, link['from'].y0, link['from'].x1, link['from'].y1]
                    })
        doc.close()
        return jsonify({"links": links})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/convert-to-format', methods=['POST'])
def api_convert_to_format():
    data = request.json
    if not data or 'file' not in data or 'format' not in data:
        return jsonify({"error": "Missing parameters"}), 400
    filename = secure_filename(data['file'])
    fmt = data['format'].lower()
    
    input_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    if not os.path.exists(input_path):
        return jsonify({"error": "File not found"}), 404
        
    output_name = f"converted_{uuid.uuid4().hex[:8]}.{fmt}"
    output_path = os.path.join(app.config['TEMP_FOLDER'], output_name)
    
    try:
        if fmt == 'txt':
            pdf_to_text(input_path, output_path)
        elif fmt == 'html':
            pdf_to_html(input_path, output_path)
        elif fmt == 'md':
            pdf_to_markdown(input_path, output_path)
        else:
            return jsonify({"error": "Invalid format. Supported formats: txt, html, md"}), 400
            
        return jsonify({"download_url": f"/download/{output_name}"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/security/protect', methods=['POST'])
def api_security_protect():
    data = request.json
    if not data or 'file' not in data or 'password' not in data:
        return jsonify({"error": "Missing parameters"}), 400
    filename = secure_filename(data['file'])
    password = data['password']
    owner_password = data.get('owner_password')
    current_password = data.get('current_password')
    
    allow_print = data.get('allow_printing', True)
    allow_copy = data.get('allow_copying', True)
    allow_edit = data.get('allow_editing', True)
    
    input_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    if not os.path.exists(input_path):
        return jsonify({"error": "File not found"}), 404
        
    output_name = f"secured_{uuid.uuid4().hex[:8]}.pdf"
    output_path = os.path.join(app.config['TEMP_FOLDER'], output_name)
    
    try:
        encrypt_pdf(
            input_path, output_path, password, owner_password, current_password,
            allow_print, allow_copy, allow_edit
        )
        return jsonify({"download_url": f"/download/{output_name}"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/security/remove', methods=['POST'])
def api_security_remove():
    data = request.json
    if not data or 'file' not in data or 'password' not in data:
        return jsonify({"error": "Missing parameters"}), 400
    filename = secure_filename(data['file'])
    password = data['password']
    
    input_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    if not os.path.exists(input_path):
        return jsonify({"error": "File not found"}), 404
        
    output_name = f"unlocked_{uuid.uuid4().hex[:8]}.pdf"
    output_path = os.path.join(app.config['TEMP_FOLDER'], output_name)
    
    try:
        decrypt_pdf(input_path, output_path, password)
        return jsonify({"download_url": f"/download/{output_name}"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/ocr', methods=['POST'])
def api_ocr():
    data = request.json
    if not data or 'file' not in data or 'mode' not in data:
        return jsonify({"error": "Missing parameters"}), 400
    filename = secure_filename(data['file'])
    mode = data['mode']
    lang = data.get('lang', 'eng')
    
    input_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    if not os.path.exists(input_path):
        return jsonify({"error": "File not found"}), 404
        
    if not is_ocr_available():
        return jsonify({"error": "Tesseract OCR is not installed or configured on the server."}), 400
        
    try:
        if mode == 'text':
            ocr_text = ocr_pdf_to_text(input_path, lang)
            output_name = f"ocr_{uuid.uuid4().hex[:8]}.txt"
            output_path = os.path.join(app.config['TEMP_FOLDER'], output_name)
            with open(output_path, "w", encoding="utf-8") as f:
                f.write(ocr_text)
            return jsonify({"download_url": f"/download/{output_name}", "text": ocr_text})
        elif mode == 'searchable':
            output_name = f"ocr_searchable_{uuid.uuid4().hex[:8]}.pdf"
            output_path = os.path.join(app.config['TEMP_FOLDER'], output_name)
            ocr_pdf_to_searchable_pdf(input_path, output_path, lang)
            return jsonify({"download_url": f"/download/{output_name}"})
        else:
            return jsonify({"error": "Invalid OCR mode"}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/metadata/edit', methods=['POST'])
def api_edit_metadata():
    data = request.json
    if not data or 'file' not in data or 'metadata' not in data:
        return jsonify({"error": "Missing parameters"}), 400
    filename = secure_filename(data['file'])
    new_meta = data['metadata']
    
    input_path = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    if not os.path.exists(input_path):
        return jsonify({"error": "File not found"}), 404
        
    output_name = f"meta_updated_{uuid.uuid4().hex[:8]}.pdf"
    output_path = os.path.join(app.config['TEMP_FOLDER'], output_name)
    
    try:
        write_pdf_metadata(input_path, output_path, new_meta)
        return jsonify({"download_url": f"/download/{output_name}"})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/search-text', methods=['POST'])
def api_search_text():
    data = request.json
    if not data or 'file' not in data or 'query' not in data:
        return jsonify({"error": "Missing parameters"}), 400
    filename = secure_filename(data['file'])
    query = data['query']
    case_sensitive = data.get('case_sensitive', False)
    
    filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    if not os.path.exists(filepath):
        return jsonify({"error": "File not found"}), 404
        
    try:
        results = search_text_in_pdf(filepath, query, case_sensitive)
        return jsonify({"results": results})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.errorhandler(404)
def page_not_found(e):
    return render_template('404.html'), 404

if __name__ == '__main__':
    port = int(os.environ.get("PORT", 5000))
    app.run(debug=False, host='0.0.0.0', port=port)
