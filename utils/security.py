import fitz

def encrypt_pdf(input_path, output_path, user_password, owner_password=None, current_password=None, 
                allow_printing=True, allow_copying=True, allow_editing=True):
    """
    Encrypts a PDF file with user and owner passwords, setting specific permissions.
    """
    doc = fitz.open(input_path)
    try:
        # If input is already encrypted, authenticate it first to modify security settings
        if doc.is_encrypted:
            if current_password:
                success = doc.authenticate(current_password)
                if not success:
                    raise ValueError("Incorrect password provided for the encrypted input file.")
            else:
                raise ValueError("Input file is password-protected. Current password is required.")
        
        # PDF standard permission bit values:
        PDF_PERM_PRINT = 4
        PDF_PERM_MODIFY = 8
        PDF_PERM_COPY = 16
        PDF_PERM_ANNOTATE = 32
        PDF_PERM_FILL_FORM = 256
        PDF_PERM_ACCESSIBILITY = 512
        PDF_PERM_ASSEMBLE = 1024
        PDF_PERM_PRINT_HQ = 2048
        
        permissions = 0
        
        if allow_printing:
            permissions |= PDF_PERM_PRINT | PDF_PERM_PRINT_HQ
        if allow_copying:
            permissions |= PDF_PERM_COPY | PDF_PERM_ACCESSIBILITY
        if allow_editing:
            permissions |= PDF_PERM_MODIFY | PDF_PERM_ANNOTATE | PDF_PERM_FILL_FORM | PDF_PERM_ASSEMBLE

        # Save with encryption (AES 256 bit by default in modern PyMuPDF, or fitz.PDF_ENCRYPT_AES_256)
        doc.save(
            output_path, 
            user_pw=user_password, 
            owner_pw=owner_password or user_password, 
            permissions=permissions, 
            encryption=fitz.PDF_ENCRYPT_AES_256,
            garbage=4, 
            deflate=True
        )
    finally:
        doc.close()

def decrypt_pdf(input_path, output_path, password):
    """
    Removes password protection from a PDF file.
    """
    doc = fitz.open(input_path)
    try:
        if doc.is_encrypted:
            success = doc.authenticate(password)
            if not success:
                raise ValueError("Incorrect password.")
        
        # Save without any password parameters to decrypt it
        doc.save(output_path, user_pw=None, owner_pw=None, garbage=4, deflate=True)
    finally:
        doc.close()

def is_pdf_encrypted(pdf_path):
    """
    Checks if a PDF file is encrypted/password protected.
    """
    doc = fitz.open(pdf_path)
    try:
        val = doc.is_encrypted
    finally:
        doc.close()
    return val
