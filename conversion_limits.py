"""Bound memory-intensive conversions on small deployments."""
import os
import subprocess
import sys
import fitz

MAX_PAGES = int(os.environ.get("MAX_WORD_PAGES", "30"))
MAX_IMAGE_PIXELS = 16000000
MAX_TOTAL_PIXELS = 60000000

def convert_pdf_to_docx(source, target):
    with fitz.open(source) as doc:
        if doc.needs_pass:
            raise ValueError("Desbloquea el PDF primero.")
        if len(doc) > MAX_PAGES:
            raise ValueError(f"Para convertir a Word, divide el PDF en partes de hasta {MAX_PAGES} páginas.")
        total = 0
        for page in doc:
            if page.rect.width > 2500 or page.rect.height > 2500:
                raise ValueError("Una página tiene dimensiones demasiado grandes.")
            for image in page.get_image_info():
                pixels = image["width"] * image["height"]
                total += pixels
                if pixels > MAX_IMAGE_PIXELS or total > MAX_TOTAL_PIXELS:
                    raise ValueError("El PDF contiene demasiadas imágenes de alta resolución. Comprímelo o divídelo primero.")
    # Separate process releases native allocations after each conversion.
    result = subprocess.run([sys.executable, os.path.abspath(__file__), os.fspath(source), os.fspath(target)],
                            timeout=180, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if result.returncode != 0:
        raise ValueError("No se pudo convertir el PDF con los recursos disponibles. Prueba con menos páginas.")

if __name__ == "__main__":
    from pdf2docx import Converter
    cv = Converter(sys.argv[1])
    try:
        cv.convert(sys.argv[2], multi_processing=False)
    finally:
        cv.close()
