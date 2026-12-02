# Spec: Ink-Wash Pentagon Radar Dice Roll (Unity UGUI)

> **For Cursor / AI coding agents.** Implement everything below in a Unity project. Read the whole document first, then follow section 15 ("Build order") step by step. Where this spec gives numbers, use them exactly; they were tuned in a working web prototype.
>
> **Visual ground truth:** a playable web prototype exists at `https://claude.ai/artifact/WZxyVpY244MRDziYJ1e1WR` (ask the project owner to open it for you or share screenshots). Match its look and feel.

---

## 1. What we are building

A character's five element attributes (金 Metal, 木 Wood, 水 Water, 火 Fire, 土 Earth) are drawn as a **pentagon radar chart** in an **ink-wash (水墨) Chinese painting style**. The chart shows two shapes:

- **Character area** (`provided`): the player's combined attributes from deployed items. Drawn as an ink wash.
- **Event shape** (`required`): the attributes an event demands. Drawn as a malachite-green (石绿) wash with a dashed outline.

When the player presses the confirm button:

1. An **ink drop** is launched inside the character area at high speed in a random direction.
2. It **bounces off the edges of the character area like a billiard ball**, with friction slowing it until it **comes to a complete stop** (about 3.6 s). It should feel like a rolled die.
3. Where it stops decides the result, in four tiers:

| Tier | Chinese | Rule |
|---|---|---|
| Critical Failure | 大失败 | Rests outside the event shape **and** outside an enlarged copy of it (the red zone) |
| Failure | 失败 | Rests outside the event shape but inside the enlarged copy |
| Success | 成功 | Rests inside the event shape |
| Critical Success | 大成功 | Rests inside a **smaller copy** of the event shape (the gold core) |

4. A result reveal plays: ink ripples, a brush-calligraphy result word, and a red seal stamp.

The critical zones are **visible on the chart** (gold core, red zone).

An alternative "internal roll" mode decides success by a random number first (probability = coverage %), then re-simulates the physics until the drop stops in a matching place. The radar is then purely visual, but the motion still looks like real physics.

---

## 2. Tech assumptions

- Unity 2021.3 LTS or newer (Unity 6 fine). **UGUI + TextMeshPro.** No third-party packages. C# 9 or lower.
- The project already has `PentagonRadar.cs` (a `MaskableGraphic` that draws grid + two polygons as one procedural mesh, with `required[]`, `provided[]`, `baseMax`, `growToFit`, `radiusScale`, `SetValues(...)`, `Coverage(...)`). **Extend it; do not throw it away.** Keep its public API working.
- Axis 0 is at the top, then clockwise. Axis order: Metal, Wood, Water, Fire, Earth. `Dir(i)` = `(cos(90° − i·72°), sin(90° − i·72°))`, which is y-up (already correct in the existing file).

---

## 3. Coordinate and unit conventions (IMPORTANT)

- All geometry works in the radar RectTransform's **local space, y up**, centered on `rect.center`.
- Chart radius `R = min(rect.width, rect.height) * 0.5 * radiusScale` (this is `ChartRadius`).
- **Design pixels:** every pixel number in this spec (line widths, speeds, radii) is in "design px" for a chart where **R = 163.2**. Convert with `u = R / 163.2`: `actualUnits = designPx * u`. Never hardcode raw pixels.
- Value scale: `mx = max(3, max(provided), max(required))`. A vertex for value `v` sits at distance `R * v / mx` along `Dir(i)`. Clamp values to `>= 0`.

---

## 4. Polygon construction rules

Both shapes use the same function `BuildPolygon(values)`:

1. Count `nz` = number of axes with value `> 0`.
2. If `nz == 0` → return an **empty polygon** (draw nothing).
3. For each axis in order:
   - If value `> 0` → add the vertex.
   - If value `<= 0`: **skip the axis** when `nz >= 3`; otherwise (`nz` is 1 or 2) use a **floor value of 0.3** so the shape still has area.
4. Result has 3 to 5 vertices in axis order.

**Why:** zero values must not become vertices at the center (that produced spikes and slivers). Example: Metal 1, Wood 3, Fire 1 must draw as a proper **triangle**.

### 4.1 Consequences you must respect

The polygon may **not contain the chart center** (e.g. Metal 3 + Wood 3 + Water 3). Therefore:

- **Never triangulate as a fan from the chart center.** Use **ear clipping** (section 4.2).
- **Scale "smaller/larger copies" about the polygon's own centroid**, not the chart center (section 4.3). The grid rings are the exception: they scale about the chart center.

### 4.2 Required geometry helpers (`PolyGeo` static class)

Implement these (≤ 5 vertices, so simple code is fine):

```csharp
public static class PolyGeo
{
    public static bool Inside(Vector2 p, IList<Vector2> poly)   // ray casting, even-odd
    {
        bool ins = false;
        for (int i = 0, j = poly.Count - 1; i < poly.Count; j = i++)
        {
            Vector2 a = poly[i], b = poly[j];
            if ((a.y > p.y) != (b.y > p.y) &&
                p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) ins = !ins;
        }
        return ins;
    }

    public static float Area(IList<Vector2> p)  // shoelace, absolute
    {
        float s = 0;
        for (int i = 0; i < p.Count; i++) { var a = p[i]; var b = p[(i + 1) % p.Count]; s += a.x * b.y - a.y * b.x; }
        return Mathf.Abs(s) * 0.5f;
    }

    public static Vector2 Centroid(IList<Vector2> p)   // area centroid; vertex mean if area ~ 0
    {
        float a = 0, x = 0, y = 0;
        for (int i = 0; i < p.Count; i++)
        {
            Vector2 u = p[i], v = p[(i + 1) % p.Count];
            float c = u.x * v.y - v.x * u.y;
            a += c; x += (u.x + v.x) * c; y += (u.y + v.y) * c;
        }
        if (Mathf.Abs(a) < 1e-6f)
        {
            Vector2 m = Vector2.zero; foreach (var q in p) m += q; return m / p.Count;
        }
        return new Vector2(x / (3f * a), y / (3f * a));
    }

    public static Vector2[] ScaleAbout(IList<Vector2> p, Vector2 c, float f)
    {
        var r = new Vector2[p.Count];
        for (int i = 0; i < p.Count; i++) r[i] = c + (p[i] - c) * f;
        return r;
    }

    // Ear clipping. Returns triangles as index triples into p. Handles either winding.
    public static List<int> Triangulate(IList<Vector2> p) { /* standard ear clipping:
        - compute winding sign from signed area
        - loop: find vertex whose triangle is convex (cross*sign > 0) and contains no other remaining vertex
        - emit the triangle, remove the vertex; stop at 3 vertices left
        - if no ear is found (degenerate), break */ }

    public static Vector2 RandomPointInPolygon(IList<Vector2> p) // area-weighted triangle, then uniform in triangle
    { /* triangulate; pick triangle by area; r1 = sqrt(rand), r2 = rand;
         pt = A*(1-r1) + B*(r1*(1-r2)) + C*(r1*r2) */ }
}
```

### 4.3 Zones derived from the event polygon `E` and character polygon `C`

Let `cE = Centroid(E)`, `cs` = **Core size** (default 0.35, range 0.10–0.90), `cf` = **Fail margin** (default 0.40, range 0.05–1.00).

- **Core** (critical success zone) = `ScaleAbout(E, cE, cs)`
- **Enlarged** = `ScaleAbout(E, cE, 1 + cf)`
- **Red zone** (critical failure zone) = points inside `C`, outside `Enlarged`, and outside `E`

---

## 5. Outcome evaluation

```csharp
public enum RollResult { CriticalFailure, Failure, Success, CriticalSuccess }

RollResult Evaluate(Vector2 p)
{
    if (requiredAllZero) return RollResult.Success;           // event requires nothing
    var E = BuildPolygon(required);
    if (PolyGeo.Inside(p, E))
        return PolyGeo.Inside(p, ScaleAbout(E, Centroid(E), cs)) ? RollResult.CriticalSuccess : RollResult.Success;
    return PolyGeo.Inside(p, ScaleAbout(E, Centroid(E), 1f + cf)) ? RollResult.Failure : RollResult.CriticalFailure;
}
```

---

## 6. Billiard physics

**Key idea:** simulate the whole path **up front at a fixed timestep**, store the points, then **replay by elapsed time** with linear interpolation. This is perfectly smooth at any frame rate and lets us re-simulate for the "internal roll" mode. Do **not** use Rigidbody2D or per-frame physics.

### 6.1 Constants (design px; multiply lengths by `u`)

| Name | Value |
|---|---|
| `DT` | 1/120 s |
| Initial speed `v0` | `2400 * (0.85 + rand01 * 0.30)` design px/s |
| Stop time target `STOP_T` | 3.6 s |
| Friction `k` | `ln(v0 / 3) / STOP_T` (speed decays as `v0·e^(−k·t)`) |
| Stop threshold | speed ≤ 3 design px/s |
| Max steps | 4000 |
| Max bounce iterations per step | 8 |
| Hit epsilon | segment parameter `t > 1e-6` |
| Post-bounce nudge | 0.05 design px along the new direction |
| Degenerate area | if `Area(C) < 4 * u²` → no motion; the dot sits at its start point |

### 6.2 Algorithm

```csharp
List<Vector2> Simulate(Vector2[] C)   // C = character polygon, local space
{
    var pts = new List<Vector2>();
    Vector2 pos = PolyGeo.RandomPointInPolygon(C);      // random interior start
    pts.Add(pos);
    if (PolyGeo.Area(C) < 4f * u * u) return pts;

    float ang = Random.value * Mathf.PI * 2f;
    Vector2 d = new Vector2(Mathf.Cos(ang), Mathf.Sin(ang));
    float v0 = 2400f * u * (0.85f + Random.value * 0.30f);
    float k = Mathf.Log(v0 / (3f * u)) / 3.6f;
    float speed = v0, decay = Mathf.Exp(-k * DT);

    for (int step = 0; step < 4000 && speed > 3f * u; step++)
    {
        float rem = speed * DT;
        for (int it = 0; it < 8 && rem > 1e-4f; it++)
        {
            Vector2 q = pos + d * rem;
            float bestT = 2f; int edge = -1;
            for (int e = 0; e < C.Length; e++)
            {
                float t = SegmentHit(pos, q, C[e], C[(e + 1) % C.Length]);   // returns -1 if none
                if (t > 0f && t < bestT) { bestT = t; edge = e; }
            }
            if (edge < 0) { pos = q; break; }

            Vector2 a = C[edge], b = C[(edge + 1) % C.Length];
            Vector2 ev = (b - a).normalized;
            Vector2 n = new Vector2(-ev.y, ev.x);
            pos += d * rem * bestT;
            d -= 2f * Vector2.Dot(d, n) * n;      // reflect
            d.Normalize();
            rem *= (1f - bestT);
            pos += d * (0.05f * u);               // nudge off the wall
        }
        pts.Add(pos);
        speed *= decay;
    }
    return pts;
}

// p + t*(q-p) = a + s*(b-a); valid if t in (1e-6, 1] and s in [0, 1]
static float SegmentHit(Vector2 p, Vector2 q, Vector2 a, Vector2 b)
{
    Vector2 r = q - p, s = b - a;
    float den = r.x * s.y - r.y * s.x;
    if (Mathf.Abs(den) < 1e-9f) return -1f;
    float t = ((a.x - p.x) * s.y - (a.y - p.y) * s.x) / den;
    float u2 = ((a.x - p.x) * r.y - (a.y - p.y) * r.x) / den;
    return (t > 1e-6f && t <= 1f && u2 >= 0f && u2 <= 1f) ? t : -1f;
}
```

The final point `pts[^1]` is the resting position. Works for any simple polygon, including dents and thin slivers.

### 6.3 Playback

```
f = elapsedUnscaledSeconds / DT
i = floor(f); if i >= pts.Count - 1 -> finished (snap to last point)
pos = Lerp(pts[i], pts[i+1], f - i)
```
Use `Time.unscaledDeltaTime`.

---

## 7. Landing modes (`OddsMode`)

- **Physics (default):** one `Simulate` call. The result is wherever the drop stops (`Evaluate(last)`).
- **InternalRoll:** `cov = Coverage(required, provided)` (existing function, returns −1 if nothing is required).
  - If `cov < 0` → `want = true`.
  - Else `want = Random.value < cov / 100f`.
  - Repeat `Simulate` up to **400 times** until `PolyGeo.Inside(last, E) == want`; keep the last attempt if none match.
  - The animation shown is a real simulated path, so it still looks physical.

Optional UI hint "Chance of success ≈ X%": in Physics mode, estimate by sampling 2000 `RandomPointInPolygon(C)` points and counting those inside `E`; in InternalRoll mode use `cov`.

---

## 8. Roll state machine and timing

States: `Idle → Rolling → Revealing → Idle`. Ignore `Roll()` unless `Idle`. Disable the confirm button while not `Idle`. `OnDisable` must stop everything and reset to `Idle`.

**Rolling** (about 3.6 s): replay the trajectory (section 6.3). While rolling:
- Draw the dot at the current position.
- Keep a **trail**: record the dot position each rendered frame, keep the most recent **0.35 s** of samples. Draw each as a circle with `k = (j+1)/count`: radius `8 * (0.3 + 0.5k)` design px, ink color alpha `k * 0.3`.

**Revealing** (0.9 s, `k = elapsed / 0.9`):
- **Punch scale** on the dot: `1 + (tier == CriticalSuccess ? 0.8 : 0.5) * sin(min(1, 2k) * π)`.
- **Ripples:** two rings at `q0 = k` and `q1 = max(0, k − 0.25)`. For each `q > 0`: circle radius `(12 + 75q)` design px, stroke color = tier color with alpha `(1 − q) * 0.8`, stroke width `1 + 4(1 − q)` design px.
- **Critical failure shake:** offset the radar RectTransform by `Random.insideUnitCircle * 12 * u * (1 − k)` each frame; restore the original position at the end.
- Show the **result word** and **seal stamp** at the start of the reveal (section 11.5).
- After the reveal ends, the dot stays at rest with a **tier-colored ring** of radius `dotRadius + 4` design px, width 2.5, alpha 0.9. Clear the ring and result when a new roll starts.

Fire events when the reveal **begins** or **ends** (pick one and be consistent; the prototype counts the result when the reveal ends).

---

## 9. Palette (use a ScriptableObject `InkTheme`; support light and dark)

| Token | Light (paper) | Dark (night ink) | Use |
|---|---|---|---|
| Paper | `#EFE6D2` | `#1B1A17` | background |
| Ink | `rgb(38,34,29)` | `rgb(226,219,200)` | character wash, text, grid, dot |
| Muted | `#7A6F5F` | `#9A917F` | secondary text |
| 石绿 Malachite (event) | `rgb(63,127,107)` | `rgb(111,181,156)` | event shape, "Success" |
| 藤黄 Gamboge (crit success) | `rgb(217,165,33)` | `rgb(227,179,65)` | gold core |
| Gold text | `#A77A0C` | `#E3B341` | "Critical Success" text only (legibility) |
| 朱砂 Cinnabar (crit failure) | `rgb(184,50,42)` | `rgb(214,87,76)` | red zone, seal, button |
| 赭石 Ochre (failure) | `rgb(154,91,46)` | `rgb(201,138,85)` | "Failure" text and ring |

Tier colors: CriticalFailure = Cinnabar, Failure = Ochre, Success = Malachite, CriticalSuccess = Gamboge (Gold text for labels).

---

## 10. Chart rendering spec (layers, bottom to top)

All widths in design px (scale by `u`). "ink α" means Ink color with that alpha.

1. **Paper background** (optional but recommended): a full-screen Image in Paper color with a subtle noise/fiber texture (a tiling grayscale noise sprite at about 6% opacity). Optional faint mountain ridges at the top: two silhouettes in Ink at α 0.07 and 0.12, faded out toward the bottom.
2. **Ensō (圆相) brush circle:** three open arcs, round caps, center = chart center, radius `228`, sweep `1.78π`:
   `(width 7, ink α .06, start .15π)`, `(width 4, α .07, start .12π)`, `(width 2, α .10, start .18π)`.
3. **Grid:** 3 pentagon rings = the full pentagon scaled about the chart center by 1/3, 2/3, 1. Stroke width 1.2; α 0.16 (outer ring α 0.30). Five spokes from center, **dotted** (dash 2, gap 6), ink α 0.28.
4. **Event wash:** fill `E` with Malachite α 0.20.
5. **Character ink wash:**
   - Fill `C` with a **radial gradient**: ink α 0.42 at the chart center fading to α 0.12 at distance `R`. (Implement via per-vertex alpha on the triangulated mesh, computed from each vertex's distance to chart center; subdivide long triangles if the gradient looks banded.)
   - A second copy of the fill, offset by (+3, −4) design px (y-up), ink α 0.05, for a layered wash feel.
6. **Zones** (drawn above the ink wash so the colors read clearly):
   - **Red zone:** Cinnabar at α 0.40 (flat).
   - **Gold core:** Gamboge, radial gradient centered at `Centroid(E)`: α 0.85 at the center to α 0.40 at distance `R * max(cs, 0.2) * 1.2`, plus a 1.5 px outline in Gamboge α 0.9.
   - **Recommended implementation (no dependencies):** bake a **256×256 RGBA texture** (`ZoneMask`) by testing each texel's local-space position with `PolyGeo.Inside` (red zone: inside `C`, not inside `Enlarged`, not inside `E`; gold: inside `Core`). Apply the colors and gradient above per texel. Show it with a `RawImage` sized to the radar rect (bilinear filtering). **Re-bake only when values or sliders change**, never per frame. Skip entirely if `E` is empty.
7. **Event outline:** `E` outline, **dashed** (dash 9, gap 6), width 2.2, Malachite α 0.95, round joins.
8. **Character ink outline (bleeding edge):**
   - Soft bleed: a ~12 px feathered band straddling the edge (vertex alpha 0.5 on the edge fading to 0 at ±6 px), plus a 4 px line at α 0.5.
   - Crisp core line: width 1.6, ink α 0.85, round joins.
9. **Axis labels (TMP):** the characters 金 木 水 火 土 at `1.2 * R` along `Dir(i)`, size 28 design px, semibold serif, ink α 0.8, centered.
10. **Dot, trail, ripples** (section 8). Dot parts:
    - Halo: radial gradient circle, radius `8 * 2.3`, ink α 0.45 to 0.
    - Core: solid circle radius **8** design px (times punch scale), ink α 0.95, with a 1.5 px outline in Paper color.

**Implementation notes**
- Keep the existing approach (one `OnPopulateMesh`, vertex colors, no sprites) for layers 3 to 5, 7, 8. Add helpers: `DashedPolyline`, `FeatherStrip`, `ArcStrip`, `FillTriangulated`.
- Layers 1, 2, 6, 10 can be separate child objects (Image / RawImage / small meshes). **Sibling order = draw order.** Suggested hierarchy:
  `RadarRoot > Paper, Back (PentagonRadar mesh: layers 2-5), ZoneMask (RawImage), Front (mesh: layers 7-8), Labels (5× TMP), Trail+Dot+Ripples, ResultPanel`.
- Generate soft-circle and ring sprites **procedurally** at startup (`Texture2D` 128×128, radial alpha falloff), so no art assets are needed. Cache and reuse them.
- Keep `raycastTarget = false` on all non-interactive graphics.

---

## 11. UI around the chart

### 11.1 Fonts (TextMeshPro)
- **Brush font** for the title, result word, seal, and cast button: *Ma Shan Zheng* (SIL OFL).
- **Serif font** for body and axis labels: *Noto Serif SC* (SIL OFL).
- Create **Dynamic SDF** TMP font assets (Atlas Population Mode = Dynamic) so CJK glyphs generate on demand. Set the serif font as a fallback for the brush font. Verify 大成功, 失败, 凶, 吉, 败, 成, 掷, 金木水火土 all render.

### 11.2 Cast button
Label `掷 · Cast` (brush font, letter spacing about 0.2em). Cinnabar background, near-white text, rounded corners (about 6 px), a faint inner highlight border (white α 0.18, 3 px). Disabled alpha 0.5.

### 11.3 Controls (for a debug/demo panel; the real game feeds values from items)
- Five sliders for each of Character and Event (0 to 3, step 0.5), labeled `金 Metal`, etc.
- **Core size** slider (10–90 %, default 35) and **Fail margin** slider (5–100 %, default 40).
- **Odds source** dropdown: Physics / Internal roll, plus the "Chance of success ≈ X%" label.
- Slider changes while idle: clear the dot and result, redraw, re-bake the zone mask.

### 11.4 Tally (optional): four counters with the Chinese tier names in tier colors.

### 11.5 Result panel
On reveal start show:
- **Result word** (brush font, about 3 rem), colored by tier, with an English subtitle (small caps, wide tracking, muted):

| Tier | Word | Subtitle | Seal char |
|---|---|---|---|
| CriticalFailure | 大失败 | Critical Failure | 凶 |
| Failure | 失败 | Failure | 败 |
| Success | 成功 | Success | 成 |
| CriticalSuccess | 大成功 | Critical Success | 吉 |

- **Seal:** a 52×52 cinnabar rounded square with a faint inner border, Paper-colored brush character (about 2 rem), rotated **−6°**. **Stamp animation, 0.35 s ease-out:** scale 1.9 → 1.0, rotation −14° → −6°, alpha 0 → 1. Hidden while rolling.

---

## 12. Public API

```csharp
public class PentagonRadarRoller : MonoBehaviour
{
    [SerializeField] PentagonRadar radar;
    [SerializeField] OddsMode oddsMode = OddsMode.Physics;      // Physics | InternalRoll
    [SerializeField, Range(0.10f, 0.90f)] float coreSize = 0.35f;
    [SerializeField, Range(0.05f, 1.00f)] float failMargin = 0.40f;
    [SerializeField] InkTheme theme;

    public UnityEvent onRollStarted;
    public UnityEvent<RollResult> onRollFinished;
    public UnityEvent onCriticalFailure, onFailure, onSuccess, onCriticalSuccess;

    public bool IsRolling { get; }
    public RollResult LastResult { get; }
    public void Roll();                         // hook to the confirm button
}
```

`PentagonRadar` additions (keep existing members): `ChartCenter`, `ChartRadius`, `GetPolygon(bool provided)` (uses section 4 rules and **target** values, not eased values), `static AxisDir(int)`, `Coverage()`.

When the player's deployed items change, sum their attributes into `provided`, then call `SetValues(...)`. The radar and roller use the combined polygon automatically.

---

## 13. Edge cases

- **Event requires nothing** (all required = 0): no event shape or zones drawn; result is `Success`.
- **Character has nothing** (all provided = 0): dot is placed at the chart center, does not move, and is evaluated normally (usually a Failure).
- **1 or 2 nonzero axes:** floor value 0.3 on the others (section 4).
- **Values above `baseMax`:** `growToFit` raises `mx` (section 3).
- **Polygon not containing the center:** must still work (triangulation by ear clipping, centroid scaling).
- **Re-entrancy:** ignore `Roll()` while busy.
- **Pause / timeScale 0:** the roll must still play (unscaled time).
- **Resolution changes:** recompute `R` and `u` in `OnRectTransformDimensionsChange`, and re-bake the zone mask.

---

## 14. Acceptance tests

Use these values (axis order Metal, Wood, Water, Fire, Earth):

1. `provided = [2, 3, 1.5, 2.5, 1]`, `required = [0, 3, 0, 2, 0]` → the character is a full pentagon. The event has only 2 nonzero axes (Wood, Fire), so the other three axes get the 0.3 floor and the event is a thin 5-vertex shape. The gold core and red zone are visible inside and around it.
2. `required = [1, 3, 0, 1, 0]` → event is a **proper triangle** (Metal, Wood, Fire), no spikes or lines.
3. `provided = [3, 3, 3, 0, 0]` → character area is a triangle that **does not contain the chart center**. The dot must start inside it, bounce only inside it, and the gold core must sit **inside the event shape**.
4. Run 1000 Physics-mode rolls on test 1 and log tier frequencies. Every resting point must lie inside `C`. The reported "Chance of success" should be within a few percent of the observed success rate.
5. InternalRoll mode with coverage 60 %: observed success rate over 1000 rolls ≈ 60 % (±4 %).
6. The dot's speed visibly **starts very fast (many bounces in the first second) and eases to a full stop around 3.6 s**. Motion is smooth at 30, 60, and 144 fps.
7. Critical failure shakes the chart briefly; critical success shows the larger punch and gold ripples.
8. Switching light/dark theme recolors everything with no leftover colors.

---

## 15. Build order (follow in this order, compile and test after each step)

1. **`PolyGeo`** static class with unit tests (Inside, Area, Centroid, ScaleAbout, Triangulate, RandomPointInPolygon; test with the three polygons from section 14).
2. **`PentagonRadar` changes:** `BuildPolygon` with zero-skipping and floor; replace the fan-from-center fill with `Triangulate`; add `GetPolygon`, `ChartCenter`, `ChartRadius`. Verify test 2 draws a triangle.
3. **Physics:** `Simulate` + playback in a throwaway scene that just draws the path as a polyline. Verify bounces, the stop at about 3.6 s, and that no point leaves `C`.
4. **`PentagonRadarRoller`:** state machine, `Evaluate`, both odds modes, events, and a simple dot.
5. **Ink-wash rendering:** palette/`InkTheme`, ensō, grid, wash gradient, bleed outline, dashed event outline.
6. **Zone mask texture** and the gold/red zones with the sliders.
7. **Dot polish:** halo, trail, ripples, ring, punch, crit-fail shake.
8. **Result UI:** TMP fonts, result word, seal stamp, cast button, tally, controls panel.
9. **Theme switching** and the acceptance tests in section 14.

### Pitfalls to avoid
- Do not fan-triangulate from the chart center. Do not scale zones about the chart center.
- Do not simulate physics per rendered frame; precompute at fixed `DT` and replay.
- Do not hardcode pixel sizes; always multiply by `u = R / 163.2`.
- Do not re-bake the zone texture every frame.
- Do not use `Time.deltaTime` for the roll; use unscaled time.
