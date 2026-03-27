from pathlib import Path
import math


PAGE_WIDTH = 595.28   # A4 portrait
PAGE_HEIGHT = 841.89
MARGIN_X = 42
TOP_MARGIN = 46
BOTTOM_MARGIN = 40


def escape_pdf_text(text: str) -> bytes:
    raw = text.encode("cp1252", errors="replace")
    raw = raw.replace(b"\\", b"\\\\").replace(b"(", b"\\(").replace(b")", b"\\)")
    return raw


def estimate_width(text: str, font_size: float) -> float:
    narrow = set(" .,:;|!ilIjtfr[]()")
    wide = set("MWQG@#%&")
    total = 0.0
    for ch in text:
        if ch in narrow:
            total += 0.32
        elif ch in wide:
            total += 0.9
        else:
            total += 0.56
    return total * font_size


def wrap_text(text: str, font_size: float, max_width: float) -> list[str]:
    words = text.split()
    lines: list[str] = []
    current = ""
    for word in words:
        candidate = word if not current else f"{current} {word}"
        if estimate_width(candidate, font_size) <= max_width:
            current = candidate
        else:
            if current:
                lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines


def layout_content(body_size: float, header_size: float):
    content_width = PAGE_WIDTH - (MARGIN_X * 2)
    bullet_width = 12

    sections = [
        (
            "Que es",
            [
                (
                    "text",
                    "Aplicacion web asincrona construida con Quart que agrupa herramientas utiles en una sola interfaz. "
                    "Actualmente expone un generador de codigos QR y una utilidad para unir archivos PDF desde el navegador.",
                )
            ],
        ),
        (
            "A quien va dirigido",
            [
                (
                    "text",
                    "Usuarios que necesitan herramientas web sencillas para generar QR y combinar PDFs sin salir del navegador. "
                    "Perfil formal o segmentacion detallada: No encontrado en el repositorio.",
                )
            ],
        ),
        (
            "Que hace",
            [
                ("bullet", "Muestra una pagina principal con un catalogo de utilidades."),
                ("bullet", "Genera un codigo QR a partir de un enlace enviado en formulario."),
                ("bullet", "Devuelve el QR en la vista y permite descargarlo como PNG."),
                ("bullet", "Permite seleccionar o arrastrar multiples archivos PDF."),
                ("bullet", "Genera vistas previas del primer folio en el navegador con pdf.js."),
                ("bullet", "Permite reordenar y eliminar archivos antes de unirlos."),
                ("bullet", "Une los PDFs en servidor con validaciones y descarga el resultado."),
            ],
        ),
        (
            "Como funciona",
            [
                (
                    "bullet",
                    "Una app factory de Quart crea la aplicacion, fija un limite de carga de 300 MB y registra tres blueprints: main, qr y pdf.",
                ),
                (
                    "bullet",
                    "La interfaz usa plantillas Jinja, estilos Tailwind ya compilados y un script cliente para seleccion, vista previa y ordenamiento de PDFs.",
                ),
                (
                    "bullet",
                    "Flujo QR: POST a /qr/, generacion con qrcode y respuesta como PNG embebido en Base64. "
                    "Flujo PDF: el navegador envia FormData a /pdf/unir, el backend valida extension y firma %PDF, fusiona con pypdf en un hilo aparte y devuelve un adjunto.",
                ),
            ],
        ),
        (
            "Como se ejecuta",
            [
                ("bullet", "Instalar dependencias Python: pip install -r requirements.txt"),
                ("bullet", "Opcional para estilos: npm install y npm run dev:css"),
                ("bullet", "Iniciar la app con python main.py"),
                ("bullet", "Abrir la ruta principal / en el navegador."),
            ],
        ),
        (
            "No encontrado",
            [
                (
                    "text",
                    "README, pruebas automatizadas, configuracion de despliegue y persistencia de datos no aparecen en el repositorio.",
                )
            ],
        ),
    ]

    lines = []
    total_height = 0.0
    section_gap = 7
    line_gap = 2
    body_leading = body_size + line_gap
    header_leading = header_size + 2

    for title, items in sections:
        lines.append(("header", title))
        total_height += header_leading
        for kind, value in items:
            if kind == "text":
                wrapped = wrap_text(value, body_size, content_width)
                for line in wrapped:
                    lines.append(("text", line))
                    total_height += body_leading
            else:
                wrapped = wrap_text(value, body_size, content_width - bullet_width)
                for idx, line in enumerate(wrapped):
                    lines.append(("bullet", line if idx == 0 else f"  {line}"))
                    total_height += body_leading
        total_height += section_gap
        lines.append(("gap", ""))

    available_height = PAGE_HEIGHT - TOP_MARGIN - BOTTOM_MARGIN - 24
    return lines, total_height <= available_height


def build_stream(lines, body_size: float, header_size: float) -> bytes:
    y = PAGE_HEIGHT - TOP_MARGIN
    commands: list[bytes] = []

    def add_text(x: float, y_pos: float, font: str, size: float, text: str):
        commands.append(
            b"BT "
            + f"/{font} {size:.2f} Tf 1 0 0 1 {x:.2f} {y_pos:.2f} Tm (".encode("ascii")
            + escape_pdf_text(text)
            + b") Tj ET"
        )

    add_text(MARGIN_X, y, "F2", 16, "Resumen de la aplicacion")
    y -= 24

    for kind, value in lines:
        if kind == "header":
            add_text(MARGIN_X, y, "F2", header_size, value)
            y -= header_size + 2
        elif kind == "text":
            add_text(MARGIN_X, y, "F1", body_size, value)
            y -= body_size + 2
        elif kind == "bullet":
            if value.startswith("  "):
                add_text(MARGIN_X + 12, y, "F1", body_size, value.strip())
            else:
                add_text(MARGIN_X, y, "F1", body_size, f"- {value}")
            y -= body_size + 2
        else:
            y -= 7

    return b"\n".join(commands) + b"\n"


def make_pdf(output_path: Path):
    selected = None
    for body_size, header_size in [(9.7, 11.3), (9.4, 11.0), (9.1, 10.8), (8.8, 10.5)]:
        lines, fits = layout_content(body_size, header_size)
        if fits:
            selected = (lines, body_size, header_size)
            break

    if not selected:
        raise RuntimeError("No fue posible ajustar el contenido a una pagina.")

    lines, body_size, header_size = selected
    content_stream = build_stream(lines, body_size, header_size)

    objects = []
    objects.append(b"<< /Type /Catalog /Pages 2 0 R >>")
    objects.append(b"<< /Type /Pages /Count 1 /Kids [3 0 R] >>")
    objects.append(
        f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {PAGE_WIDTH:.2f} {PAGE_HEIGHT:.2f}] "
        "/Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>".encode("ascii")
    )
    objects.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")
    objects.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>")
    objects.append(b"<< /Length " + str(len(content_stream)).encode("ascii") + b" >>\nstream\n" + content_stream + b"endstream")
    objects.append(
        b"<< /Title (Resumen de la aplicacion) /Producer (Codex minimal PDF writer) /Creator (Codex) >>"
    )

    pdf = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = [0]
    for i, obj in enumerate(objects, start=1):
        offsets.append(len(pdf))
        pdf.extend(f"{i} 0 obj\n".encode("ascii"))
        pdf.extend(obj)
        pdf.extend(b"\nendobj\n")

    xref_pos = len(pdf)
    pdf.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    pdf.extend(b"0000000000 65535 f \n")
    for offset in offsets[1:]:
        pdf.extend(f"{offset:010d} 00000 n \n".encode("ascii"))
    pdf.extend(
        (
            f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R /Info 7 0 R >>\n"
            f"startxref\n{xref_pos}\n%%EOF\n"
        ).encode("ascii")
    )

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_bytes(pdf)


if __name__ == "__main__":
    make_pdf(Path("output/pdf/resumen_aplicacion_qr.pdf"))
