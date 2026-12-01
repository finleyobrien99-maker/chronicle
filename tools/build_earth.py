"""Builds public/earth/earth.png, the game's Earth map, from public-domain sources.

Dev-only tool (players never run this). Needs Python 3 with Pillow and numpy.
Sources (put them in tools/earthsrc/ first, see README):
  - NASA Blue Marble imagery and topography (via the three-globe npm package)
  - Natural Earth 1:50m land, lakes and rivers (naturalearthdata.com, public domain)

Output: an RGB PNG, one pixel per map tile.
  R = biome (bits 0-3) | river size 0-3 (bits 4-5)
  G = elevation 0-255 (0 on water)
  B = resource bitmask (copper, tin, iron, coal, gold, horses, salt, stone-free bit reserved)
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageDraw

SRC = os.path.join(os.path.dirname(__file__), 'earthsrc')
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'earth')
W = 2048
DEG = 360 / W
LAT_N, LAT_S = 78.0, -56.0
H = round((LAT_N - LAT_S) / DEG)
SS = 4  # supersampling for polygon rasterising

DEEP, SHAL, LAKE, ICE, TUNDRA, TAIGA, FOREST, GRASS, STEPPE, DESERT, SAV, JUNGLE, MOUNT = range(13)
COP, TIN, IRON, COAL, GOLD, HORSE, SALT = 1, 2, 4, 8, 16, 32, 64

def to_px(lon, lat, s=1):
    return ((lon + 180) / DEG * s, (LAT_N - lat) / DEG * s)

def raster_polys(path, s=SS):
    img = Image.new('L', (W * s, H * s), 0)
    d = ImageDraw.Draw(img)
    for f in json.load(open(path))['features']:
        g = f['geometry']
        polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        for poly in polys:
            for k, ring in enumerate(poly):
                pts = [to_px(x, y, s) for x, y in ring]
                if len(pts) > 2:
                    d.polygon(pts, fill=0 if k else 255)
    return np.asarray(img.resize((W, H), Image.BOX)) > 127

def crop_global(arr2048x1024):
    """Source images cover 90N..90S; cut out our latitude band."""
    y0 = (90 - LAT_N) / DEG
    ys = np.clip((np.arange(H) + y0).astype(int), 0, arr2048x1024.shape[0] - 1)
    return arr2048x1024[ys]

def main():
    land = raster_polys(os.path.join(SRC, 'ne_50m_land.geojson'))
    lakes = raster_polys(os.path.join(SRC, 'ne_50m_lakes.geojson'))
    topo = np.asarray(Image.open(os.path.join(SRC, 'earth-topology.png')).convert('L'), dtype=np.float32)
    elev = crop_global(topo)
    bm = Image.open(os.path.join(SRC, 'earth-blue-marble.jpg')).convert('RGB').resize((2048, 1024), Image.BOX)
    col = crop_global(np.asarray(bm, dtype=np.float32))
    r, g, b = col[..., 0], col[..., 1], col[..., 2]
    br = (r + g + b) / 3
    sat = col.max(axis=2) - col.min(axis=2)
    lat = LAT_N - (np.arange(H)[:, None] + .5) * DEG + np.zeros((1, W))
    la = np.abs(lat)

    biome = np.full((H, W), DEEP, np.uint8)
    dense = (br < 78) & (g >= r - 6)
    desert = (r > 150) & (br > 128) & ((r - b) > 38)
    dry = (r > g + 2) & (br >= 78) & ~desert
    ice = (br > 196) & (sat < 30)
    L = land & ~lakes
    biome[L] = GRASS
    biome[L & dry] = np.where(la[L & dry] < 24, SAV, STEPPE)
    biome[L & desert] = DESERT
    biome[L & dense & (la < 20)] = JUNGLE
    biome[L & dense & (la >= 20) & (la < 50)] = FOREST
    biome[L & dense & (la >= 50)] = TAIGA
    biome[L & ~dense & (la > 62)] = TUNDRA
    biome[L & ~dense & (la > 55) & (br > 95) & (g < r + 4)] = TUNDRA
    snow = L & ice & ~((elev > 110) | (la > 73))  # seasonal snow in the imagery, not glaciers
    biome[snow] = np.where(la[snow] > 64, TUNDRA, np.where(la[snow] > 50, TAIGA, STEPPE))
    biome[L & ice & ((elev > 110) | (la > 73))] = ICE
    biome[L & (elev > 150)] = MOUNT
    biome[L & (elev > 200) & (la > 25)] = ICE
    biome[lakes & land] = LAKE
    # shallow sea: within 3 tiles of land
    near = L.copy()
    for _ in range(3):
        n = near.copy()
        n[1:] |= near[:-1]; n[:-1] |= near[1:]; n[:, 1:] |= near[:, :-1]; n[:, :-1] |= near[:, 1:]
        near = n
    biome[~land & near] = SHAL
    elev = np.where(L, np.clip(elev, 1, 255), 0).astype(np.uint8)

    # rivers
    river = np.zeros((H, W), np.uint8)
    for f in json.load(open(os.path.join(SRC, 'ne_50m_rivers_lake_centerlines.geojson')))['features']:
        sr = f['properties'].get('scalerank') or 6
        lvl = 3 if sr <= 2 else 2 if sr <= 4 else 1
        gm = f['geometry']
        if not gm: continue
        lines = gm['coordinates'] if gm['type'] == 'MultiLineString' else [gm['coordinates']]
        for line in lines:
            for (x0, y0), (x1, y1) in zip(line, line[1:]):
                a, b2 = to_px(x0, y0), to_px(x1, y1)
                n = int(max(abs(b2[0] - a[0]), abs(b2[1] - a[1])) * 2) + 1
                for t in range(n + 1):
                    px = int(a[0] + (b2[0] - a[0]) * t / n); py = int(a[1] + (b2[1] - a[1]) * t / n)
                    if 0 <= px < W and 0 <= py < H and L[py, px]:
                        river[py, px] = max(river[py, px], lvl)

    # resources: scattered geology plus famous historic deposits
    rng = np.random.default_rng(1856)
    res = np.zeros((H, W), np.uint8)
    rough = L & (elev > 40)
    def scatter(mask, bit, p):
        res[mask & (rng.random((H, W)) < p)] |= bit
    scatter(rough, COP, .010); scatter(rough, TIN, .003); scatter(rough, IRON, .012); scatter(L & (elev > 20), COAL, .006)
    scatter(rough, GOLD, .002); scatter(L & ((biome == STEPPE) | (biome == GRASS)) & (la > 30) & (la < 55), HORSE, .02)
    scatter(L & (biome == DESERT), SALT, .004)
    famous = [  # lon, lat, bits, radius in tiles
        (-5.0, 50.3, TIN | COP, 3), (33.0, 35.0, COP, 3), (34.0, 29.0, COP, 2), (35.0, 39.0, IRON | COP, 6), (-6.5, 37.6, COP | GOLD, 4),
        (13.0, 50.5, TIN, 3), (101.5, 4.5, TIN, 4), (-66.0, -19.5, TIN, 4), (-69.0, -22.5, COP, 5), (-88.0, 47.0, COP, 4),
        (27.5, -26.2, GOLD, 4), (-1.5, 6.5, GOLD, 4), (-3.9, 52.3, GOLD, 2), (-1.6, 55.0, COAL, 3), (7.0, 51.5, COAL | IRON, 3),
        (-77.0, 41.0, COAL, 5), (112.0, 37.0, COAL | IRON, 6), (20.2, 67.9, IRON, 4), (6.0, 49.2, IRON, 3), (118.5, -22.5, IRON, 6),
        (-92.5, 47.5, IRON, 4), (33.4, 47.9, IRON, 3), (45.0, 48.0, HORSE, 12), (60.0, 50.0, HORSE, 10), (105.0, 46.0, HORSE, 10),
        (-100.0, 40.0, HORSE, 10), (-60.0, -35.0, HORSE, 8), (56.0, 24.0, COP, 3), (86.0, 23.0, IRON, 4), (-75.0, 5.0, GOLD, 4),
        (150.0, -33.0, COAL | GOLD, 4), (-120.0, 38.5, GOLD, 4), (24.0, 44.5, GOLD | COP, 3), (14.0, 47.5, SALT, 2), (-2.5, 53.2, SALT, 2),
    ]
    for lon, latf, bits, rad in famous:
        cx, cy = to_px(lon, latf)
        for dy in range(-rad, rad + 1):
            for dx in range(-rad, rad + 1):
                x, y = int(cx) + dx, int(cy) + dy
                if 0 <= x < W and 0 <= y < H and L[y, x] and dx * dx + dy * dy <= rad * rad and rng.random() < .45:
                    res[y, x] |= bits
    res[~L] = 0

    R = (biome & 15) | (river << 4)
    out = np.dstack([R, elev, res]).astype(np.uint8)
    os.makedirs(OUT, exist_ok=True)
    Image.fromarray(out, 'RGB').save(os.path.join(OUT, 'earth.png'), optimize=True)
    json.dump({'w': W, 'h': H, 'latN': LAT_N, 'latS': LAT_S, 'deg': DEG}, open(os.path.join(OUT, 'earth.json'), 'w'))
    if '--preview' in sys.argv:
        pal = np.array([[20, 52, 68], [40, 96, 112], [60, 120, 150], [236, 240, 242], [150, 155, 135], [66, 94, 76], [58, 106, 56],
                        [118, 156, 80], [166, 162, 108], [214, 188, 130], [184, 168, 96], [36, 98, 56], [120, 108, 98]], np.uint8)
        pv = pal[biome]
        pv[river > 0] = [70, 130, 170]
        Image.fromarray(pv).save('/tmp/earth_preview.png')
    counts = np.bincount(biome.ravel(), minlength=13)
    print('grid', W, H, 'land', int(L.sum()), 'biomes', counts.tolist(), 'river tiles', int((river > 0).sum()))

main()
