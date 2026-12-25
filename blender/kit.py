"""Paper, cardboard and brass for Blender scenes, with a camera and lights.

An episode's art/blender.py imports this. `video-tools short blender` puts it on
the path and passes --output and --props.
"""

from __future__ import annotations

import argparse
import json
import math
import subprocess
import time
from pathlib import Path

import bpy
from mathutils import Euler, Vector

INTER = (
    Path(__file__).resolve().parents[1]
    / "remotion/node_modules/@fontsource/inter/files/inter-latin-600-normal.woff2"
)


def options(*names: str) -> argparse.Namespace:
    """--output and --props, plus the episode's own text options."""
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--props", type=Path)
    for name in names:
        parser.add_argument(f"--{name}", default="")
    args = parser.parse_args()
    args.data = json.loads(args.props.read_text("utf-8")) if args.props else {}
    return args


def frames_to_video(frames: Path, first: int, target: Path, fps: int = 30) -> None:
    """Join frame_000123.png files into a video any look can use as background."""
    command = ["ffmpeg", "-v", "error", "-y", "-framerate", str(fps)]
    command += ["-start_number", str(first), "-i", str(frames / "frame_%06d.png")]
    command += ["-vf", "scale=out_color_matrix=bt709:out_range=tv"]
    command += ["-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p"]
    command += ["-colorspace", "bt709", "-color_trc", "bt709"]
    command += ["-color_primaries", "bt709", "-movflags", "+faststart", str(target)]
    subprocess.run(command, check=True)


# Cut-paper & cardboard palette (linearized nicely under AgX)
PAL = {
    "kraft": (0.46, 0.30, 0.16, 1.0),
    "kraft_dark": (0.28, 0.17, 0.08, 1.0),
    "cream": (0.86, 0.78, 0.64, 1.0),
    "cream_warm": (0.78, 0.67, 0.50, 1.0),
    "terra": (0.64, 0.22, 0.12, 1.0),
    "crimson": (0.58, 0.11, 0.08, 1.0),
    "navy": (0.045, 0.08, 0.12, 1.0),
    "navy_mid": (0.09, 0.15, 0.21, 1.0),
    "aqua": (0.18, 0.44, 0.48, 1.0),
    "mustard": (0.72, 0.45, 0.09, 1.0),
    "charcoal": (0.035, 0.045, 0.055, 1.0),
}


def reset_scene(transparent: bool = False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 36
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 2
    scene.render.resolution_x = 1080
    scene.render.resolution_y = 1920
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA" if transparent else "RGB"
    scene.render.film_transparent = transparent
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except TypeError:  # this Blender build lacks the look
        print("AgX look not available; using the default contrast")
    scene.view_settings.exposure = 0.15

    world = bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.05, 0.042, 0.035, 1.0)
        bg.inputs[1].default_value = 0.22
    return scene


def make_paper_mat(
    name: str,
    color: tuple,
    roughness: float = 0.86,
    bump_scale: float = 55.0,
    bump_strength: float = 0.14,
):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = roughness
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.18

    # Procedural fibrous paper texture (fine pulp + subtle mottling)
    tex_coord = nodes.new("ShaderNodeTexCoord")
    noise_fine = nodes.new("ShaderNodeTexNoise")
    noise_fine.inputs["Scale"].default_value = bump_scale
    noise_fine.inputs["Detail"].default_value = 8.0
    noise_fine.inputs["Roughness"].default_value = 0.72

    noise_mottle = nodes.new("ShaderNodeTexNoise")
    noise_mottle.inputs["Scale"].default_value = 8.0
    noise_mottle.inputs["Detail"].default_value = 3.0

    mix_col = nodes.new("ShaderNodeMix")
    mix_col.data_type = "RGBA"
    mix_col.blend_type = "MULTIPLY"
    mix_col.inputs["Factor"].default_value = 0.18
    mix_col.inputs["A"].default_value = color

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (0.78, 0.75, 0.70, 1.0)
    ramp.color_ramp.elements[1].position = 0.8
    ramp.color_ramp.elements[1].color = (1.0, 1.0, 0.98, 1.0)

    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = bump_strength
    bump.inputs["Distance"].default_value = 0.008

    links.new(tex_coord.outputs["Object"], noise_fine.inputs["Vector"])
    links.new(tex_coord.outputs["Object"], noise_mottle.inputs["Vector"])
    links.new(noise_mottle.outputs["Fac"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], mix_col.inputs["B"])
    links.new(mix_col.outputs["Result"], bsdf.inputs["Base Color"])
    links.new(noise_fine.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_kraft_corrugated_mat(name: str = "KraftCorrugated"):
    mat = make_paper_mat(
        name, PAL["kraft"], roughness=0.9, bump_scale=42.0, bump_strength=0.22
    )
    return mat


def make_brass_mat(name: str = "AntiqueBrass"):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.76, 0.54, 0.20, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.92
    bsdf.inputs["Roughness"].default_value = 0.28
    return mat


def make_glow_mat(name: str, color: tuple, strength: float = 4.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Emission Color"].default_value = color
    bsdf.inputs["Emission Strength"].default_value = strength
    return mat


def add_bevel(obj, width: float = 0.012, segments: int = 2):
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = width
    mod.segments = segments


def add_cardboard_box(name: str, loc, size, mat, rot=(0, 0, 0), bevel=0.015):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (size[0], size[1], size[2])
    obj.rotation_euler = Euler(rot, "XYZ")
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=2)
    obj.data.materials.append(mat)
    return obj


def add_brass_brad(name: str, loc, rot=(math.pi / 2, 0, 0), radius=0.065, mat=None):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=16, ring_count=10, radius=radius, location=loc
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (1.0, 1.0, 0.42)
    obj.rotation_euler = Euler(rot, "XYZ")
    bpy.ops.object.shade_smooth()
    if mat:
        obj.data.materials.append(mat)
    return obj


def add_arch_cutout(
    name: str,
    y_pos: float,
    width: float,
    height: float,
    hole_w: float,
    hole_h: float,
    hole_z: float,
    thick: float,
    mat,
):
    """Build a solid cardboard theater wing/arch out of 4 crisp bevelled slabs."""
    objs = []
    side_w = (width - hole_w) * 0.5
    top_h = height - (hole_z + hole_h * 0.5)
    bot_h = max(0.2, hole_z - hole_h * 0.5)

    # Left & right pillars
    objs.append(
        add_cardboard_box(
            f"{name}_L",
            (-hole_w * 0.5 - side_w * 0.5, y_pos, height * 0.5),
            (side_w, thick, height),
            mat,
        )
    )
    objs.append(
        add_cardboard_box(
            f"{name}_R",
            (hole_w * 0.5 + side_w * 0.5, y_pos, height * 0.5),
            (side_w, thick, height),
            mat,
        )
    )
    # Top & bottom lintels
    if top_h > 0.1:
        objs.append(
            add_cardboard_box(
                f"{name}_T",
                (0, y_pos, height - top_h * 0.5),
                (hole_w + 0.04, thick, top_h),
                mat,
            )
        )
    if bot_h > 0.1:
        objs.append(
            add_cardboard_box(
                f"{name}_B", (0, y_pos, bot_h * 0.5), (hole_w + 0.04, thick, bot_h), mat
            )
        )
    return objs


def setup_camera(loc, target, lens=46.0, fstop=2.8):
    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = lens
    cam_data.dof.use_dof = True
    cam_data.dof.focus_distance = (Vector(target) - Vector(loc)).length
    cam_data.dof.aperture_fstop = fstop
    cam = bpy.data.objects.new("Cam", cam_data)
    bpy.context.scene.collection.objects.link(cam)
    cam.location = loc
    direction = Vector(target) - Vector(loc)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam
    return cam


def add_area_light(
    name: str, loc, target, energy: float, size: float, color=(1.0, 0.92, 0.80)
):
    ld = bpy.data.lights.new(name, type="AREA")
    ld.energy = energy
    ld.size = size
    ld.color = color
    lo = bpy.data.objects.new(name, ld)
    bpy.context.scene.collection.objects.link(lo)
    lo.location = loc
    lo.rotation_euler = (
        (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    )
    return lo


def render_to(folder: Path, filename: str):
    t0 = time.time()
    out = folder / filename
    bpy.context.scene.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)
    print(f"Rendered {filename} in {time.time() - t0:.1f}s")
