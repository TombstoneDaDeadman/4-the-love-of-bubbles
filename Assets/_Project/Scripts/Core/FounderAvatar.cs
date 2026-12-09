using System.Collections.Generic;
using UnityEngine;
namespace Bubbles.Core
{
    // Stylized low-poly founder built from primitives so it matches the workshop's art style.
    // Attached to the scene's "Founder placeholder"; the original box figure is switched off, not deleted.
    // Local space: the founder faces -Z (toward the management camera); +X is her left side.
    public sealed class FounderAvatar : MonoBehaviour
    {
        [Header("Palette")]
        public Color skinColor = new(.40f, .24f, .15f);
        public Color hairColor = new(.10f, .07f, .05f);
        public Color shirtColor = new(.46f, .28f, .70f);
        public Color trimColor = new(.97f, .96f, .98f);
        public Color denimColor = new(.15f, .24f, .42f);
        public Color shoeColor = new(.16f, .14f, .14f);
        public Color frameColor = new(.09f, .06f, .07f);
        public Color goldColor = new(.86f, .66f, .27f);
        public Color watchColor = new(.08f, .08f, .09f);
        [Header("Idle motion")]
        public bool animate = true;
        public float swayDegrees = 3f;

        Transform body;
        Material template;
        readonly Dictionary<Color, Material> materials = new();
        readonly List<Transform> bubbles = new();
        readonly List<float> bubbleOffsets = new();
        Vector3 bottleTop;

        void Awake()
        {
            // Reuse the placeholder's URP material as a template so the shader is guaranteed to be in builds.
            var existing = GetComponentInChildren<Renderer>(true);
            template = existing != null ? existing.sharedMaterial : null;
            foreach (Transform child in transform) child.gameObject.SetActive(false);
            Build();
        }

        void Update()
        {
            if (!animate || body == null) return;
            float t = Time.time;
            body.localRotation = Quaternion.Euler(0, Mathf.Sin(t * .7f) * swayDegrees, 0);
            body.localPosition = new Vector3(0, Mathf.Sin(t * 1.6f) * .006f, 0);
            for (int i = 0; i < bubbles.Count; i++)
            {
                float phase = Mathf.Repeat(t * .18f + bubbleOffsets[i], 1f);
                var b = bubbles[i];
                b.position = transform.TransformPoint(bottleTop) + new Vector3(Mathf.Sin((t + i) * 1.3f) * .06f, phase * .9f, Mathf.Cos((t + i) * 1.1f) * .04f);
                float size = Mathf.Lerp(.03f, .08f, (i % 3) / 2f) * Mathf.Clamp01(phase * 6f) * Mathf.Clamp01((1f - phase) * 4f);
                b.localScale = Vector3.one * size;
            }
        }

        void Build()
        {
            body = new GameObject("Founder avatar").transform;
            body.SetParent(transform, false);
            Material skin = Mat(skinColor), hair = Mat(hairColor), shirt = Mat(shirtColor), trim = Mat(trimColor),
                denim = Mat(denimColor), shoes = Mat(shoeColor), frame = Mat(frameColor), gold = Mat(goldColor, .7f),
                watch = Mat(watchColor, .5f), white = Mat(new(.98f, .97f, .95f)), eye = Mat(new(.08f, .05f, .04f)),
                lip = Mat(new(.42f, .19f, .19f));

            // Shoes and jeans.
            for (int s = -1; s <= 1; s += 2)
            {
                Part(PrimitiveType.Cube, "Shoe", new(s * .11f, .05f, -.03f), new(.15f, .1f, .26f), shoes);
                Limb("Jeans leg", new(s * .11f, .1f, 0), new(s * .12f, .86f, 0), .2f, denim);
            }
            Part(PrimitiveType.Sphere, "Hips", new(0, .88f, 0), new(.46f, .3f, .3f), denim);
            Part(PrimitiveType.Cylinder, "Waistband", new(0, .95f, 0), new(.45f, .025f, .29f), denim);

            // Purple ringer tee.
            Part(PrimitiveType.Capsule, "T-shirt", new(0, 1.15f, 0), new(.5f, .3f, .31f), shirt);
            Part(PrimitiveType.Sphere, "Chest", new(0, 1.24f, 0), new(.46f, .24f, .3f), shirt);
            Part(PrimitiveType.Cylinder, "Collar trim", new(0, 1.425f, 0), new(.2f, .018f, .17f), trim);
            Part(PrimitiveType.Cylinder, "Neck", new(0, 1.47f, 0), new(.12f, .05f, .12f), skin);

            // "For the Love of Bubbles" chest logo on a soap-cloud patch.
            var cloud = Mat(new(.92f, .9f, .99f));
            float logoZ = -.17f;
            Vector3[] puffs = { new(-.1f, 1.16f, 0), new(-.04f, 1.2f, 0), new(.04f, 1.21f, 0), new(.1f, 1.17f, 0), new(0, 1.14f, 0) };
            foreach (var p in puffs) Part(PrimitiveType.Sphere, "Logo cloud", p + new Vector3(0, 0, logoZ + .015f), new(.12f, .09f, .02f), cloud);
            var ink = shirtColor * .5f; ink.a = 1;
            Label("For the\nLove of\nBubbles", new(0, 1.19f, logoZ - .004f), .007f, ink);
            foreach (var p in new Vector3[] { new(-.13f, 1.24f, 0), new(.12f, 1.25f, 0), new(.14f, 1.08f, 0) })
                Part(PrimitiveType.Sphere, "Logo bubble", p + new Vector3(0, 0, logoZ + .02f), Vector3.one * .025f, Mat(new(.78f, .9f, .97f), .9f));

            // Gold necklace and pendant.
            for (int i = 0; i <= 6; i++)
            {
                float u = i / 6f - .5f;
                Part(PrimitiveType.Sphere, "Necklace link", new(u * .17f, 1.33f + Mathf.Abs(u) * .17f, -.14f - (.5f - Mathf.Abs(u)) * .07f), Vector3.one * .013f, gold);
            }
            Part(PrimitiveType.Sphere, "Pendant", new(0, 1.305f, -.18f), new(.025f, .03f, .012f), gold);

            // Head and face.
            Part(PrimitiveType.Sphere, "Head", new(0, 1.62f, 0), new(.25f, .29f, .26f), skin);
            for (int s = -1; s <= 1; s += 2)
            {
                Part(PrimitiveType.Sphere, "Ear", new(s * .125f, 1.62f, .01f), new(.04f, .06f, .04f), skin);
                Part(PrimitiveType.Sphere, "Earring", new(s * .128f, 1.585f, -.005f), Vector3.one * .02f, gold);
                Part(PrimitiveType.Sphere, "Eye", new(s * .052f, 1.655f, -.118f), new(.032f, .036f, .02f), eye);
                Part(PrimitiveType.Sphere, "Cheek", new(s * .07f, 1.595f, -.105f), new(.045f, .035f, .03f), Mat(skinColor * 1.12f));
                // Dark rectangular glasses: four bars per lens plus a temple arm.
                float cx = s * .055f, cy = 1.655f, z = -.133f;
                Part(PrimitiveType.Cube, "Glasses top", new(cx, cy + .028f, z), new(.085f, .012f, .012f), frame);
                Part(PrimitiveType.Cube, "Glasses bottom", new(cx, cy - .026f, z), new(.08f, .009f, .012f), frame);
                Part(PrimitiveType.Cube, "Glasses outer", new(cx + s * .04f, cy, z), new(.01f, .056f, .012f), frame);
                Part(PrimitiveType.Cube, "Glasses inner", new(cx - s * .038f, cy, z), new(.009f, .05f, .012f), frame);
                Part(PrimitiveType.Cube, "Glasses arm", new(s * .118f, cy + .02f, -.06f), new(.01f, .01f, .15f), frame);
            }
            Part(PrimitiveType.Cube, "Glasses bridge", new(0, 1.665f, -.137f), new(.03f, .008f, .01f), frame);
            Part(PrimitiveType.Sphere, "Nose", new(0, 1.615f, -.128f), new(.04f, .035f, .03f), skin);
            // Warm smile: teeth with a curved lower lip.
            Part(PrimitiveType.Cube, "Smile", new(0, 1.565f, -.123f), new(.07f, .016f, .012f), white);
            Part(PrimitiveType.Cube, "Lip", new(0, 1.553f, -.121f), new(.06f, .01f, .012f), lip);
            for (int s = -1; s <= 1; s += 2)
                Part(PrimitiveType.Cube, "Smile corner", new(s * .039f, 1.569f, -.119f), new(.018f, .01f, .012f), lip).localRotation = Quaternion.Euler(0, 0, s * 35f);

            // Curly hair, pulled up into a puff.
            Part(PrimitiveType.Sphere, "Hair back", new(0, 1.66f, .035f), new(.27f, .28f, .25f), hair);
            for (int i = 0; i < 5; i++) // Soft curly hairline above the glasses.
                Part(PrimitiveType.Sphere, "Hairline curl", new((i - 2) * .045f, 1.735f + Mathf.Abs(i - 2) * -.012f, -.075f + Mathf.Abs(i - 2) * .02f), new(.06f, .045f, .05f), hair);
            var rng = new System.Random(7);
            for (int i = 0; i < 26; i++)
            {
                float a = i * 2.39996f, h = (float)rng.NextDouble();
                float r = .085f + .045f * (float)rng.NextDouble();
                var p = new Vector3(Mathf.Cos(a) * r, 1.79f + h * .11f, .02f + Mathf.Sin(a) * r * .85f);
                Part(PrimitiveType.Sphere, "Curl", p, Vector3.one * (.07f + .035f * (float)rng.NextDouble()), hair);
            }
            for (int s = -1; s <= 1; s += 2)
                Part(PrimitiveType.Sphere, "Side curl", new(s * .11f, 1.7f, .02f), new(.07f, .09f, .08f), hair);

            // Left arm (+X): hand on hip, black watch.
            Vector3 lShoulder = new(.27f, 1.36f, 0), lElbow = new(.43f, 1.08f, .04f), lHand = new(.25f, .9f, -.03f);
            Sleeve(lShoulder, lElbow, shirt, trim);
            Limb("Upper arm", Vector3.Lerp(lShoulder, lElbow, .35f), lElbow, .1f, skin);
            Limb("Forearm", lElbow, lHand, .09f, skin);
            Part(PrimitiveType.Sphere, "Hand", lHand, new(.09f, .08f, .11f), skin);
            Band("Watch strap", Vector3.Lerp(lElbow, lHand, .78f), lHand - lElbow, .1f, .022f, watch);
            Part(PrimitiveType.Cylinder, "Watch face", Vector3.Lerp(lElbow, lHand, .78f) + new Vector3(.03f, .02f, -.03f), new(.04f, .006f, .04f), watch).localRotation = Quaternion.Euler(-60, 0, -40);

            // Right arm (-X): raised, holding the bubble bottle.
            Vector3 rShoulder = new(-.27f, 1.36f, 0), rElbow = new(-.37f, 1.06f, -.1f), rHand = new(-.33f, 1.33f, -.27f);
            Sleeve(rShoulder, rElbow, shirt, trim);
            Limb("Upper arm", Vector3.Lerp(rShoulder, rElbow, .35f), rElbow, .1f, skin);
            Limb("Forearm", rElbow, rHand, .09f, skin);
            Part(PrimitiveType.Sphere, "Hand", rHand, new(.1f, .1f, .09f), skin);
            BuildBottle(rHand + new Vector3(0, .04f, -.02f));
        }

        void BuildBottle(Vector3 grip)
        {
            Material glass = Mat(new(.85f, .93f, .97f), .95f), cork = Mat(new(.62f, .45f, .28f)), foam = Mat(new(.97f, .97f, 1f), .6f);
            Color[] layers = { new(.78f, .62f, .9f), new(.95f, .7f, .85f), new(.65f, .88f, .9f) };
            for (int i = 0; i < 3; i++)
                Part(PrimitiveType.Cylinder, "Bubble mix", grip + new Vector3(0, -.05f + i * .055f, 0), new(.11f, .028f, .11f), Mat(layers[i], .85f));
            Part(PrimitiveType.Cylinder, "Bottle shoulder", grip + new Vector3(0, .12f, 0), new(.1f, .02f, .1f), glass);
            Part(PrimitiveType.Cylinder, "Bottle neck", grip + new Vector3(0, .16f, 0), new(.045f, .035f, .045f), glass);
            Part(PrimitiveType.Cylinder, "Cork", grip + new Vector3(0, .205f, 0), new(.04f, .018f, .04f), cork);
            Part(PrimitiveType.Sphere, "Foam", grip + new Vector3(.02f, .135f, -.01f), Vector3.one * .05f, foam);
            Part(PrimitiveType.Sphere, "Foam", grip + new Vector3(-.025f, .125f, 0), Vector3.one * .04f, foam);
            Part(PrimitiveType.Sphere, "Fingers", grip + new Vector3(.01f, -.02f, -.05f), new(.08f, .06f, .04f), Mat(skinColor));
            bottleTop = grip + new Vector3(0, .24f, 0);
            Material bubble = Mat(new(.82f, .92f, 1f), .95f);
            for (int i = 0; i < 6; i++)
            {
                var b = Part(PrimitiveType.Sphere, "Floating bubble", bottleTop, Vector3.zero, bubble);
                b.SetParent(transform, true); // Bubbles drift independently of the idle sway.
                bubbles.Add(b); bubbleOffsets.Add(i / 6f);
            }
        }

        void Sleeve(Vector3 shoulder, Vector3 elbow, Material shirt, Material trim)
        {
            Vector3 end = Vector3.Lerp(shoulder, elbow, .42f);
            Part(PrimitiveType.Sphere, "Shoulder", shoulder + new Vector3(-Mathf.Sign(shoulder.x) * .02f, -.01f, 0), Vector3.one * .16f, shirt);
            Limb("Sleeve", shoulder, end, .15f, shirt);
            Band("Sleeve trim", end, elbow - shoulder, .155f, .02f, trim);
        }

        Transform Part(PrimitiveType type, string name, Vector3 localPos, Vector3 scale, Material mat)
        {
            var g = GameObject.CreatePrimitive(type);
            g.name = name;
            // Decorative only: colliders would block clicks on the workstations behind her.
            var col = g.GetComponent<Collider>(); if (col != null) Destroy(col);
            g.transform.SetParent(body, false);
            g.transform.localPosition = localPos;
            g.transform.localScale = scale;
            var r = g.GetComponent<Renderer>(); r.sharedMaterial = mat;
            r.shadowCastingMode = scale.x < .06f ? UnityEngine.Rendering.ShadowCastingMode.Off : UnityEngine.Rendering.ShadowCastingMode.On;
            return g.transform;
        }

        Transform Limb(string name, Vector3 from, Vector3 to, float thickness, Material mat)
        {
            Vector3 dir = to - from;
            var t = Part(PrimitiveType.Capsule, name, (from + to) / 2, new(thickness, dir.magnitude / 2 + thickness * .25f, thickness), mat);
            t.localRotation = Quaternion.FromToRotation(Vector3.up, dir);
            return t;
        }

        void Band(string name, Vector3 center, Vector3 axis, float diameter, float height, Material mat)
        {
            var t = Part(PrimitiveType.Cylinder, name, center, new(diameter, height, diameter), mat);
            t.localRotation = Quaternion.FromToRotation(Vector3.up, axis);
        }

        void Label(string text, Vector3 localPos, float size, Color color)
        {
            var g = new GameObject("Shirt logo");
            g.transform.SetParent(body, false);
            g.transform.localPosition = localPos;
            var tm = g.AddComponent<TextMesh>();
            tm.text = text; tm.fontSize = 64; tm.characterSize = size; tm.lineSpacing = .85f;
            tm.anchor = TextAnchor.MiddleCenter; tm.alignment = TextAlignment.Center; tm.fontStyle = FontStyle.Bold; tm.color = color;
            var font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            if (font != null) { tm.font = font; g.GetComponent<MeshRenderer>().sharedMaterial = font.material; }
        }

        Material Mat(Color color, float smoothness = .25f)
        {
            color.a = 1;
            if (materials.TryGetValue(color, out var m)) return m;
            m = template != null ? new Material(template) : new Material(Shader.Find("Universal Render Pipeline/Lit"));
            m.name = "Founder " + ColorUtility.ToHtmlStringRGB(color);
            m.SetColor("_BaseColor", color); m.SetFloat("_Smoothness", smoothness);
            materials[color] = m;
            return m;
        }

        void OnDestroy()
        {
            foreach (var b in bubbles) if (b != null) Destroy(b.gameObject);
            foreach (var m in materials.Values) Destroy(m);
        }
    }
}
