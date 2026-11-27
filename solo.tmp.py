import sys; sys.path.insert(0, "tests/e2e")
from comun import correr
import test_tarea9 as t
correr([t.zoom_touchpad, t.pdf_web])
