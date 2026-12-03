import io
import os
import subprocess
import tempfile
from pathlib import Path
from flask import request, jsonify, render_template, send_file
from conversion_limits import convert_pdf_to_docx

def _send_disk_file(path, **kwargs):
    stream = open(path, "rb")
    try:
        response = send_file(stream, **kwargs)
        response.content_length = os.fstat(stream.fileno()).st_size
        return response
    except Exception:
        stream.close()
        raise

def register_word_editor(app):
    @app.get("/editor-word")
    def word_editor():
        return render_template("editor_word.html")

    @app.post("/api/word-editor/import")
    def word_import():
        file = request.files.get("file")
        if not file or not file.filename.lower().endswith((".pdf", ".docx")):
            return jsonify(error="Selecciona un PDF o DOCX."), 400
        try:
            with tempfile.TemporaryDirectory() as tmp:
                source = Path(tmp) / "source.pdf"
                target = Path(tmp) / "document.docx"
                if file.filename.lower().endswith(".docx"):
                    file.save(target)
                else:
                    file.save(source)
                    convert_pdf_to_docx(source, target)
                return _send_disk_file(target, mimetype="application/vnd.openxmlformats-officedocument.wordprocessingml.document", download_name="document.docx")
        except ValueError as exc:
            return jsonify(error=str(exc)), 400
        except Exception:
            return jsonify(error="No se pudo convertir el documento. Comprueba que no esté protegido."), 400

    @app.post("/api/word-editor/export")
    def word_export():
        file = request.files.get("file")
        if not file:
            return jsonify(error="Falta el documento editado."), 400
        try:
            with tempfile.TemporaryDirectory() as tmp:
                source = Path(tmp) / "document.html"
                file.save(source)
                if source.stat().st_size > 20 * 1024 * 1024:
                    return jsonify(error="El documento supera 20 MB."), 413
                # No network references, scripts or arbitrary file paths in exported HTML.
                from bs4 import BeautifulSoup
                import base64
                import re
                soup = BeautifulSoup(source.read_text(encoding="utf-8"), "html.parser")
                allowed = {"p","div","span","br","b","strong","i","em","u","s","strike","h1","h2","h3","h4","ul","ol","li","table","thead","tbody","tr","td","th","img","hr","sub","sup","blockquote","font"}
                for tag in list(soup.find_all(True)):
                    if tag.name is None:
                        continue
                    if tag.name in {"script","style","iframe","object","embed","svg","link","meta"}:
                        tag.decompose()
                    elif tag.name not in allowed:
                        tag.unwrap()
                    else:
                        for key in list(tag.attrs):
                            if key not in {"style","src","width","height","colspan","rowspan","align","color","face","size"}:
                                del tag.attrs[key]
                        if "style" in tag.attrs:
                            declarations = []
                            for item in tag["style"].split(";"):
                                key, sep, val = item.partition(":")
                                if sep and key.strip().lower() in {"font-family","font-size","font-weight","font-style","text-decoration","color","background-color","text-align","margin-left","margin-right","margin-top","margin-bottom","line-height","width","height","border","border-collapse","padding","vertical-align","page-break-before"} and re.fullmatch(r"[a-zA-Z0-9 #.,%()'\"-]+", val.strip()):
                                    declarations.append(key.strip()+":"+val.strip())
                            tag["style"] = ";".join(declarations)
                        if tag.name == "img":
                            match = re.fullmatch(r"data:image/(png|jpeg|gif);base64,([A-Za-z0-9+/=]+)", tag.get("src",""))
                            if not match:
                                tag.decompose()
                                continue
                            raw = base64.b64decode(match.group(2), validate=True)
                            if len(raw) > 5 * 1024 * 1024:
                                return jsonify(error="Una imagen supera 5 MB."), 413
                            from PIL import Image
                            with Image.open(io.BytesIO(raw)) as im:
                                if im.width * im.height > 16000000:
                                    return jsonify(error="Imagen demasiado grande (máximo 16 megapíxeles)."), 413
                                im.thumbnail((2400,2400))
                                name = "image-"+str(len(list(Path(tmp).glob("image-*.png"))))+".png"
                                im.save(Path(tmp)/name, "PNG")
                            tag["src"] = name
                        else:
                            tag.attrs.pop("src", None)
                source.write_text('<!DOCTYPE html><html><head><meta charset="utf-8"><style>@page {size:A4;margin:20mm;} body {font-family:Arial;font-size:11pt;} table {border-collapse:collapse;} td,th {border:1px solid #888;} img {max-width:100%;}</style></head><body>'+str(soup)+'</body></html>',encoding="utf-8")
                fmt = "docx" if request.form.get("format") == "docx" else "pdf"
                target = Path(tmp) / ("document."+fmt)
                subprocess.run(["libreoffice","-env:UserInstallation="+(Path(tmp)/"profile").as_uri(),"--headless","--convert-to",fmt,"--outdir",tmp,str(source)], check=True, timeout=90, capture_output=True)
                if not target.exists():
                    raise RuntimeError("conversion failed")
                return _send_disk_file(target, as_attachment=True, download_name="documento_editado."+fmt)
        except Exception:
            return jsonify(error="No se pudo exportar el documento."), 400
