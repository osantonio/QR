import base64
import io
import qrcode
from quart import Blueprint, render_template, request


qr_bp = Blueprint("qr", __name__, url_prefix="/qr")


@qr_bp.route("/", methods=["GET", "POST"])
async def crear():
    if request.method == "GET":
        return await render_template("qr/crear.html", qr_generado=None)

    if request.method == "POST":
        form = await request.form
        url = form.get("url")

        qr = qrcode.QRCode(
            version=1,
            error_correction=qrcode.constants.ERROR_CORRECT_M,
            box_size=10,
            border=4,
        )
        qr.add_data(url)
        qr.make(fit=True)

        img = qr.make_image(fill_color="black", back_color="white")

        buffer = io.BytesIO()
        img.save(buffer, format="PNG")
        base64_img = base64.b64encode(buffer.getvalue()).decode("utf-8")
        data_uri = f"data:image/png;base64,{base64_img}"

        return await render_template("qr/crear.html", qr_generado=data_uri)
