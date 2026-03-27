import asyncio
import io
import tempfile

from quart import Blueprint, Response, render_template, request

try:
    from pypdf import PdfReader as _PdfReader
except ImportError:
    from PyPDF2 import PdfReader as _PdfReader


pdf_bp = Blueprint("pdf", __name__, url_prefix="/pdf")

ALLOWED_EXTENSIONS = {'pdf'}

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

# Helpers
def is_valid_pdf_bytes(content: bytes) -> bool:
    return bool(content) and content.startswith(b"%PDF")

def merge_pdf_buffers(buffers):
    writer = None
    try:
        from pypdf import PdfWriter

        writer = PdfWriter()
    except ImportError:
        from PyPDF2 import PdfWriter

        writer = PdfWriter()

    for buf in buffers:
        reader = _PdfReader(buf, strict=False)
        for page in reader.pages:
            writer.add_page(page)

    out = io.BytesIO()
    writer.write(out)
    try:
        writer.close()
    except Exception:
        pass
    return out.getvalue()


@pdf_bp.route("/unir", methods=["GET", "POST"])
async def unir():
    # GET: render de la vista
    if request.method == "GET":
        return await render_template("pdf/unir.html", merged_file=None, error=None)
    
    # POST: unión de PDFs
    input_buffers = []
    try:
        # Límite de carga
        max_len = request.app.config.get("MAX_CONTENT_LENGTH")
        if max_len and request.content_length and request.content_length > max_len:
            return Response(
                "La carga excede el límite permitido. Reduce el tamaño total o une en varias tandas.",
                status=413,
                mimetype="text/plain",
            )

        files = await request.files
        pdf_files = files.getlist("pdf_files")
        
        # Validación de cantidad
        if len(pdf_files) < 2:
            return Response("Debes seleccionar al menos 2 archivos PDF", status=400, mimetype="text/plain")
        
        # Filtrar por extensión
        valid_files = [f for f in pdf_files if f and allowed_file(f.filename)]
        if len(valid_files) < 2:
            return Response("Todos los archivos deben ser PDFs válidos", status=400, mimetype="text/plain")
        
        # Lectura en memoria y validación de firma PDF
        total_bytes = 0
        for f in valid_files:
            buffer = tempfile.SpooledTemporaryFile(max_size=5 * 1024 * 1024)
            first_chunk = await f.read(1024 * 1024)
            if not is_valid_pdf_bytes(first_chunk):
                raise ValueError(f"El archivo '{f.filename}' no parece ser un PDF válido")
            buffer.write(first_chunk)
            total_bytes += len(first_chunk or b"")
            if max_len and total_bytes > max_len:
                return Response(
                    "La carga excede el límite permitido al sumar archivos.",
                    status=413,
                    mimetype="text/plain",
                )
            while True:
                chunk = await f.read(1024 * 1024)
                if not chunk:
                    break
                buffer.write(chunk)
                total_bytes += len(chunk)
                if max_len and total_bytes > max_len:
                    return Response(
                        "La carga excede el límite permitido al sumar archivos.",
                        status=413,
                        mimetype="text/plain",
                    )
            buffer.seek(0)
            input_buffers.append(buffer)

        # Unión (hilo separado para no bloquear el event loop)
        try:
            merged_content = await asyncio.to_thread(merge_pdf_buffers, input_buffers)
        except MemoryError:
            return Response(
                "No hay memoria suficiente para unir los PDFs seleccionados.",
                status=413,
                mimetype="text/plain",
            )
        except Exception as e:
            return Response(
                f"Error durante la unión de PDFs: {str(e)}",
                status=400,
                mimetype="text/plain",
            )
        if not is_valid_pdf_bytes(merged_content):
            raise ValueError("El PDF resultante parece estar corrupto")

        # Respuesta
        return Response(
            merged_content,
            mimetype='application/pdf',
            headers={'Content-Disposition': 'attachment; filename=pdf_unido.pdf'}
        )
        
    except Exception as e:
        return Response(f"Error al procesar los archivos: {str(e)}", status=400, mimetype="text/plain")
    finally:
        for b in input_buffers:
            try:
                b.close()
            except Exception:
                pass
