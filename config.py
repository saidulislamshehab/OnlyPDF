import os

class Config:
    SECRET_KEY = os.environ.get('SECRET_KEY', 'dev-key-pdf-toolkit-129384712934')
    
    # Workspace directories
    BASE_DIR = os.path.abspath(os.path.dirname(__file__))
    UPLOAD_FOLDER = os.path.join(BASE_DIR, 'static', 'uploads')
    TEMP_FOLDER = os.path.join(BASE_DIR, 'temp')
    
    # Max file size limit: 50MB
    MAX_CONTENT_LENGTH = 50 * 1024 * 1024
    
    # Allowed formats
    ALLOWED_EXTENSIONS = {
        'pdf': {'pdf'},
        'image': {'png', 'jpg', 'jpeg', 'webp', 'bmp', 'tiff'}
    }

    # Default Preferences for Premium Toolkit
    DEFAULT_DPI = 150
    DEFAULT_PAGE_SIZE = 'A4'  # A4, Letter, Legal
    DEFAULT_COMPRESSION = 'medium'  # low, medium, high
    DEFAULT_ACCENT = 'blue'  # blue, purple, emerald, amber, slate
