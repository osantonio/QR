from quart import Blueprint, render_template, request

main_bp = Blueprint("main", __name__)


@main_bp.route("/", methods=["GET"])
async def index():
    if request.method == "GET":
        return await render_template("index.html")
