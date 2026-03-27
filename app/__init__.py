from quart import Quart
from .routes import routes


def create_app():
    app = Quart(__name__)
    
    # Configuración
    # MAX_CONTENT_LENGTH: límite de tamaño de archivos en bytes
    app.config["MAX_CONTENT_LENGTH"] = 300 * 1024 * 1024

    for blueprint in routes:
        app.register_blueprint(blueprint)
    
    return app
