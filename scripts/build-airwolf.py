"""Export the editable helicopter with Blender in background mode.

Run from the repo root with blender -b --factory-startup --python-exit-code 1 -P scripts/build-airwolf.py
"""
from pathlib import Path

import bpy

scripts = Path(__file__).resolve().parent
output = scripts.parent / "dist" / "airwolf" / "airwolf.glb"
bpy.ops.wm.open_mainfile(filepath=str(scripts / "Airwolf.blend"), use_scripts=False)

# Bake curves and bevels in memory, preserving each rotor's local origin.
for name in ("Airwolf", "MainRotor", "TailRotor"):
    pivot = bpy.data.objects[name]
    bpy.ops.object.select_all(action="DESELECT")
    parts = [child for child in pivot.children if child.type in {"MESH", "CURVE"}]
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.convert(target="MESH")
    bpy.ops.object.join()
    bpy.context.object.name = name + " geometry"

bpy.ops.export_scene.gltf(
    filepath=str(output),
    export_format="GLB",
    export_animations=False,
    export_cameras=False,
    export_lights=False,
)
