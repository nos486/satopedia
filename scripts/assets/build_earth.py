"""Builds the Earth textures in public/earth from public domain data. Run by hand only.

    earth-topology.png    NASA elevation map, as shipped in the npm package three-globe
    countries-50m.json    Natural Earth, from the npm package world-atlas; turned into GeoJSON
                          land.json (objects.land) and borders.json (topojson mesh of inner borders)

    python3 scripts/assets/build_earth.py earth-topology.png land.json borders.json
"""

import json
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

WIDTH, HEIGHT = 4096, 2048
OCEAN_DEEP, OCEAN_COAST = (13, 33, 45), (27, 66, 82)
LAND_LOW, LAND_MID, LAND_HIGH = (74, 112, 104), (150, 147, 117), (226, 220, 201)
BORDER = (15, 30, 36)


def pixels(points, scale):
    """The outline in pixels, once for each way it can wrap around the 180th meridian."""
    unwrapped, shift, previous = [], 0, None
    for lon, lat, *_ in points:
        if previous is not None and abs(lon - previous) > 180 and lat > -85:
            shift += 360 if lon < previous else -360
        previous = lon
        unwrapped.append((lon + shift, lat))
    for turn in (-360, 0, 360):
        yield [
            ((lon + turn + 180) / 360 * WIDTH * scale, (90 - lat) / 180 * HEIGHT * scale) for lon, lat in unwrapped
        ]


def land_mask(path):
    mask = Image.new("L", (WIDTH * 2, HEIGHT * 2), 0)
    draw = ImageDraw.Draw(mask)
    data = json.load(open(path))
    for feature in data.get("features", [data]):
        geometry = feature["geometry"]
        polygons = geometry["coordinates"] if geometry["type"] == "MultiPolygon" else [geometry["coordinates"]]
        for outer, *holes in polygons:
            for outline in pixels(outer, 2):
                draw.polygon(outline, fill=255)
            for hole in holes:
                for outline in pixels(hole, 2):
                    draw.polygon(outline, fill=0)
    draw.rectangle((0, int(HEIGHT * 2 * 174.5 / 180), WIDTH * 2, HEIGHT * 2), fill=255)  # the South Pole
    return mask.resize((WIDTH, HEIGHT), Image.LANCZOS)


def border_mask(path):
    mask = Image.new("L", (WIDTH * 2, HEIGHT * 2), 0)
    draw = ImageDraw.Draw(mask)
    for line in json.load(open(path))["coordinates"]:
        for outline in pixels(line, 2):
            draw.line(outline, fill=255, width=3)
    return mask.resize((WIDTH, HEIGHT), Image.LANCZOS)


def ramp(value, stops):
    positions = [p for p, _ in stops]
    return np.stack([np.interp(value, positions, [c[i] for _, c in stops]) for i in range(3)], -1).astype(np.float32)


def main(topology, land_path, borders_path):
    relief = Image.open(topology).convert("L").resize((WIDTH, HEIGHT), Image.BICUBIC).filter(ImageFilter.GaussianBlur(1))
    height = np.asarray(relief, np.float32) / 255
    dy, dx = np.gradient(height)
    shade = np.clip(1 + (dx + dy) * 9, 0.6, 1.35)[..., None]  # light from the north-west
    land = land_mask(land_path)
    # Shallow water glows a little around the coasts. The wide blur is done small.
    coast = land.resize((WIDTH // 8, HEIGHT // 8), Image.BOX).filter(ImageFilter.GaussianBlur(5))
    coast = np.asarray(coast.resize((WIDTH, HEIGHT), Image.BICUBIC), np.float32) / 255
    ocean = ramp(np.clip(coast * 1.7, 0, 1), [(0, OCEAN_DEEP), (1, OCEAN_COAST)])
    ground = ramp(height, [(0, LAND_LOW), (0.22, LAND_MID), (0.6, LAND_HIGH)]) * shade
    alpha = np.asarray(land, np.float32)[..., None] / 255
    image = ocean * (1 - alpha) + ground * alpha
    line = np.asarray(border_mask(borders_path), np.float32)[..., None] / 255 * 0.55
    image = image * (1 - line) + np.array(BORDER, np.float32) * line
    full = Image.fromarray(np.clip(image, 0, 255).astype(np.uint8))
    full.save("public/earth/earth-4096.webp", quality=72, method=6)
    full.resize((2048, 1024), Image.LANCZOS).save("public/earth/earth-2048.webp", quality=74, method=6)


main(*sys.argv[1:4])
