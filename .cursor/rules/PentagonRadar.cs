using System.Collections.Generic;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

/// <summary>
/// Pentagon radar for the five element attributes. Draws a grid, a "required" polygon
/// and a "provided" polygon as one UGUI mesh (no sprites, one draw call).
/// Axis 0 is at the top, then clockwise. Pass values in the same order as your
/// attribute catalog (for example metal, wood, water, fire, earth).
/// </summary>
[AddComponentMenu("UI/Pentagon Radar")]
[RequireComponent(typeof(CanvasRenderer))]
public class PentagonRadar : MaskableGraphic
{
    public const int Axes = 5;

    [Header("Values (axis 0 = top, then clockwise)")]
    [SerializeField] float[] required = new float[Axes];
    [SerializeField] float[] provided = new float[Axes];
    [SerializeField, Min(0.01f)] float baseMax = 3f;
    [Tooltip("Enlarge the scale when a value exceeds Base Max, so nothing is clipped.")]
    [SerializeField] bool growToFit = true;

    [Header("Look")]
    [SerializeField, Range(0.3f, 1f)] float radiusScale = 0.8f;
    [SerializeField, Range(0, 5)] int gridRings = 3;
    [SerializeField, Min(0.5f)] float lineWidth = 2f;
    [SerializeField] Color gridColor = new Color(0.5f, 0.5f, 0.5f, 0.5f);
    [SerializeField] Color requiredFill = new Color(0.12f, 0.48f, 0.41f, 0.30f);
    [SerializeField] Color requiredLine = new Color(0.12f, 0.48f, 0.41f, 1f);
    [SerializeField] Color providedFill = new Color(0.72f, 0.50f, 0.10f, 0.25f);
    [SerializeField] Color providedLine = new Color(0.72f, 0.50f, 0.10f, 1f);

    [Header("Animation")]
    [Tooltip("0 = instant. Higher = snappier easing toward new values.")]
    [SerializeField, Min(0)] float smoothSpeed = 10f;

    [Header("Axis labels (optional: 5 TMP children, anchors and pivot centered)")]
    [SerializeField] TMP_Text[] axisLabels = new TMP_Text[Axes];
    [SerializeField] float labelDistance = 1.2f;

    readonly float[] shownReq = new float[Axes];
    readonly float[] shownProv = new float[Axes];

    // ---------- Public API ----------

    /// <summary>Set both profiles. Lists may be shorter than 5 (missing axes count as 0).</summary>
    public void SetValues(IReadOnlyList<float> requiredValues, IReadOnlyList<float> providedValues, bool snap = false)
    {
        Copy(requiredValues, ref required);
        Copy(providedValues, ref provided);
        if (snap || smoothSpeed <= 0f || !Application.isPlaying) SnapToTarget();
        SetVerticesDirty();
    }

    /// <summary>Per-axis coverage: sum(min(provided, required)) / sum(required), 0-100. Returns -1 if nothing is required.</summary>
    public static float Coverage(IReadOnlyList<float> requiredValues, IReadOnlyList<float> providedValues)
    {
        float total = 0f, got = 0f;
        for (int i = 0; i < Axes; i++)
        {
            float r = Mathf.Max(0f, i < requiredValues.Count ? requiredValues[i] : 0f);
            float p = Mathf.Max(0f, i < providedValues.Count ? providedValues[i] : 0f);
            total += r;
            got += Mathf.Min(r, p);
        }
        return total <= 0f ? -1f : 100f * got / total;
    }

    public float Coverage() => Coverage(required, provided);

    // ---------- Lifecycle ----------

    protected override void OnEnable()
    {
        base.OnEnable();
        SnapToTarget();
        UpdateLabels();
    }

    protected override void OnRectTransformDimensionsChange()
    {
        base.OnRectTransformDimensionsChange();
        UpdateLabels();
    }

#if UNITY_EDITOR
    protected override void Reset()
    {
        base.Reset();
        raycastTarget = false; // never steal clicks from the UI underneath
    }

    protected override void OnValidate()
    {
        base.OnValidate();
        SnapToTarget();
        UpdateLabels();
    }
#endif

    void Update()
    {
        if (!Application.isPlaying) return;
        float k = smoothSpeed <= 0f ? 1f : 1f - Mathf.Exp(-smoothSpeed * Time.unscaledDeltaTime);
        bool changed = false;
        for (int i = 0; i < Axes; i++)
        {
            changed |= Ease(ref shownReq[i], Get(required, i), k);
            changed |= Ease(ref shownProv[i], Get(provided, i), k);
        }
        if (changed) SetVerticesDirty();
    }

    [ContextMenu("Sample: need wood 3 + fire 2")]
    void Sample()
    {
        required = new float[] { 0, 3, 0, 2, 0 };
        provided = new float[] { 0, 3, 0, 1, 1 };
        SnapToTarget();
        SetVerticesDirty();
    }

    // ---------- Mesh ----------

    protected override void OnPopulateMesh(VertexHelper vh)
    {
        vh.Clear();
        Rect rect = GetPixelAdjustedRect();
        Vector2 c = rect.center;
        float radius = Mathf.Min(rect.width, rect.height) * 0.5f * radiusScale;

        float max = baseMax;
        if (growToFit)
            for (int i = 0; i < Axes; i++) max = Mathf.Max(max, shownReq[i], shownProv[i]);

        // Grid: rings and spokes.
        for (int ring = 1; ring <= gridRings; ring++)
        {
            Vector2[] pts = new Vector2[Axes];
            float rr = radius * ring / gridRings;
            for (int i = 0; i < Axes; i++) pts[i] = c + Dir(i) * rr;
            Outline(vh, pts, gridColor, lineWidth * 0.5f);
        }
        for (int i = 0; i < Axes; i++) Line(vh, c, c + Dir(i) * radius, gridColor, lineWidth * 0.5f, 0f);

        // Profiles: required first (below), provided on top.
        Vector2[] req = Points(c, radius, max, shownReq);
        Vector2[] prov = Points(c, radius, max, shownProv);
        Fill(vh, c, req, requiredFill);
        Fill(vh, c, prov, providedFill);
        Outline(vh, req, requiredLine, lineWidth);
        Outline(vh, prov, providedLine, lineWidth);
    }

    Vector2[] Points(Vector2 c, float radius, float max, float[] values)
    {
        Vector2[] pts = new Vector2[Axes];
        for (int i = 0; i < Axes; i++)
            pts[i] = c + Dir(i) * (radius * Mathf.Clamp01(values[i] / max));
        return pts;
    }

    void Fill(VertexHelper vh, Vector2 center, Vector2[] pts, Color col)
    {
        Color32 c32 = Tint(col);
        int start = vh.currentVertCount;
        vh.AddVert(center, c32, Vector2.zero);
        for (int i = 0; i < Axes; i++) vh.AddVert(pts[i], c32, Vector2.zero);
        for (int i = 0; i < Axes; i++)
            vh.AddTriangle(start, start + 1 + i, start + 1 + (i + 1) % Axes);
    }

    void Outline(VertexHelper vh, Vector2[] pts, Color col, float width)
    {
        for (int i = 0; i < Axes; i++)
            Line(vh, pts[i], pts[(i + 1) % Axes], col, width, width * 0.5f); // small extension closes the corners
    }

    void Line(VertexHelper vh, Vector2 a, Vector2 b, Color col, float width, float extend)
    {
        Vector2 d = b - a;
        float len = d.magnitude;
        if (len < 0.0001f) return;
        d /= len;
        Vector2 n = new Vector2(-d.y, d.x) * (width * 0.5f);
        a -= d * extend;
        b += d * extend;
        Color32 c32 = Tint(col);
        int s = vh.currentVertCount;
        vh.AddVert(a - n, c32, Vector2.zero);
        vh.AddVert(a + n, c32, Vector2.zero);
        vh.AddVert(b + n, c32, Vector2.zero);
        vh.AddVert(b - n, c32, Vector2.zero);
        vh.AddTriangle(s, s + 1, s + 2);
        vh.AddTriangle(s, s + 2, s + 3);
    }

    // ---------- Helpers ----------

    Color32 Tint(Color col) => col * color; // 'color' is the Graphic tint, so you can fade the whole radar

    static Vector2 Dir(int i)
    {
        float a = Mathf.PI * 0.5f - i * (2f * Mathf.PI / Axes);
        return new Vector2(Mathf.Cos(a), Mathf.Sin(a));
    }

    static float Get(float[] arr, int i) => arr != null && i < arr.Length ? Mathf.Max(0f, arr[i]) : 0f;

    static void Copy(IReadOnlyList<float> src, ref float[] dst)
    {
        if (dst == null || dst.Length != Axes) dst = new float[Axes];
        for (int i = 0; i < Axes; i++) dst[i] = src != null && i < src.Count ? src[i] : 0f;
    }

    static bool Ease(ref float shown, float target, float k)
    {
        float next = Mathf.Lerp(shown, target, k);
        if (Mathf.Abs(next - target) < 0.001f) next = target;
        if (Mathf.Approximately(next, shown)) return false;
        shown = next;
        return true;
    }

    void SnapToTarget()
    {
        for (int i = 0; i < Axes; i++)
        {
            shownReq[i] = Get(required, i);
            shownProv[i] = Get(provided, i);
        }
        SetVerticesDirty();
    }

    void UpdateLabels()
    {
        if (axisLabels == null) return;
        Rect rect = rectTransform.rect;
        float radius = Mathf.Min(rect.width, rect.height) * 0.5f * radiusScale;
        for (int i = 0; i < Mathf.Min(axisLabels.Length, Axes); i++)
        {
            if (axisLabels[i] == null) continue;
            Vector2 p = rect.center + Dir(i) * radius * labelDistance;
            axisLabels[i].rectTransform.localPosition = new Vector3(p.x, p.y, 0f);
        }
    }
}
