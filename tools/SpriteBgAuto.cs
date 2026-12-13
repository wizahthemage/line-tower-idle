// Background removal for raw DALL-E exports (opaque near-white or near-black backdrop, no alpha).
// Recreated in v7.0 after the original scratchpad copy was lost; same parameters and behavior:
//   1. Flood-fill from every border pixel through "background-colored" pixels only, so light
//      areas INSIDE the character (skin, highlights) are never touched (the v5.11 lesson).
//   2. Background pixels become alpha 0.
//   3. Only pixels within `feather` px of the background get a soft alpha ramp based on how
//      background-like they are; everything else is forced fully opaque (the v5.13 lesson —
//      feathering every pixel by its own noisy color leaves a dotted texture).
//   4. Resize to the requested square size with high-quality bicubic.
// Usage from PowerShell: see tools/process-sprites.ps1.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class SpriteBgAuto {
    static byte[] ReadArgb(Bitmap bmp, out int stride) {
        var rect = new Rectangle(0, 0, bmp.Width, bmp.Height);
        var bd = bmp.LockBits(rect, ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
        stride = bd.Stride;
        var px = new byte[bd.Stride * bmp.Height];
        Marshal.Copy(bd.Scan0, px, 0, px.Length);
        bmp.UnlockBits(bd);
        return px;
    }

    // Average brightness of the four 8x8 corner patches; < 128 means a dark backdrop.
    public static bool IsDarkBackground(Bitmap bmp) {
        int stride; var px = ReadArgb(bmp, out stride);
        int w = bmp.Width, h = bmp.Height, n = 0; long sum = 0;
        int[][] corners = { new[] { 0, 0 }, new[] { w - 8, 0 }, new[] { 0, h - 8 }, new[] { w - 8, h - 8 } };
        foreach (var c in corners)
            for (int y = c[1]; y < c[1] + 8; y++)
                for (int x = c[0]; x < c[0] + 8; x++) {
                    int i = y * stride + x * 4;
                    sum += (px[i] + px[i + 1] + px[i + 2]) / 3; n++;
                }
        return sum / n < 128;
    }

    // dark=false: background = min(r,g,b) >= floodThresh; ramp alphaFloor (opaque) .. alphaCeil (clear)
    // dark=true:  background = max(r,g,b) <= floodThresh; ramp alphaFloor (opaque) .. alphaCeil (clear)
    static Bitmap Strip(Bitmap src, bool dark, int floodThresh, int alphaFloor, int alphaCeil, int feather) {
        int w = src.Width, h = src.Height, stride;
        var px = ReadArgb(src, out stride);
        Func<int, int, int> key = (x, y) => {
            int i = y * stride + x * 4;
            int b = px[i], g = px[i + 1], r = px[i + 2];
            return dark ? Math.Max(r, Math.Max(g, b)) : Math.Min(r, Math.Min(g, b));
        };
        Func<int, bool> isBg = k => dark ? k <= floodThresh : k >= floodThresh;

        var bg = new bool[w * h];
        var q = new Queue<int>();
        Action<int, int> seed = (x, y) => { int id = y * w + x; if (!bg[id] && isBg(key(x, y))) { bg[id] = true; q.Enqueue(id); } };
        for (int x = 0; x < w; x++) { seed(x, 0); seed(x, h - 1); }
        for (int y = 0; y < h; y++) { seed(0, y); seed(w - 1, y); }
        while (q.Count > 0) {
            int id = q.Dequeue(), x = id % w, y = id / w;
            if (x > 0) seed(x - 1, y); if (x < w - 1) seed(x + 1, y);
            if (y > 0) seed(x, y - 1); if (y < h - 1) seed(x, y + 1);
        }

        // distance (in px, chessboard metric, capped at feather+1) from the nearest background pixel
        var dist = new int[w * h];
        var dq = new Queue<int>();
        for (int i = 0; i < w * h; i++) { if (bg[i]) { dist[i] = 0; dq.Enqueue(i); } else dist[i] = int.MaxValue; }
        while (dq.Count > 0) {
            int id = dq.Dequeue(), x = id % w, y = id / w, d = dist[id];
            if (d > feather) continue;
            for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
                int nx = x + dx, ny = y + dy;
                if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
                int nid = ny * w + nx;
                if (dist[nid] > d + 1) { dist[nid] = d + 1; dq.Enqueue(nid); }
            }
        }

        var outBmp = new Bitmap(w, h, PixelFormat.Format32bppArgb);
        var rect = new Rectangle(0, 0, w, h);
        var od = outBmp.LockBits(rect, ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
        var op = new byte[od.Stride * h];
        for (int y = 0; y < h; y++)
            for (int x = 0; x < w; x++) {
                int id = y * w + x, i = y * stride + x * 4, o = y * od.Stride + x * 4;
                int a;
                if (bg[id]) a = 0;
                else if (dist[id] <= feather) {
                    int k = key(x, y);
                    double t = dark ? (double)(k - alphaCeil) / (alphaFloor - alphaCeil)   // k<=ceil clear, k>=floor opaque
                                    : (double)(alphaCeil - k) / (alphaCeil - alphaFloor);  // k>=ceil clear, k<=floor opaque
                    a = (int)Math.Round(255 * Math.Max(0, Math.Min(1, t)));
                } else a = 255;
                op[o] = px[i]; op[o + 1] = px[i + 1]; op[o + 2] = px[i + 2]; op[o + 3] = (byte)a;
            }
        Marshal.Copy(op, 0, od.Scan0, op.Length);
        outBmp.UnlockBits(od);
        return outBmp;
    }

    static Bitmap ResizeSquare(Bitmap src, int size) {
        var dst = new Bitmap(size, size, PixelFormat.Format32bppArgb);
        using (var g = Graphics.FromImage(dst)) {
            g.CompositingMode = CompositingMode.SourceCopy;
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;
            g.SmoothingMode = SmoothingMode.HighQuality;
            using (var wrap = new ImageAttributes()) {
                wrap.SetWrapMode(WrapMode.TileFlipXY);
                g.DrawImage(src, new Rectangle(0, 0, size, size), 0, 0, src.Width, src.Height, GraphicsUnit.Pixel, wrap);
            }
        }
        return dst;
    }

    // Square art: strip (auto light/dark) at full resolution, then resize. Returns "light" or "dark".
    public static string ProcessAuto(string srcPath, string dstPath, int size,
        int floodMin, int alphaFloor, int alphaCeil, int floodMax, int alphaFloorDark, int alphaCeilDark, int feather) {
        using (var raw = new Bitmap(srcPath))
        using (var src = new Bitmap(raw.Width, raw.Height, PixelFormat.Format32bppArgb)) {
            using (var g = Graphics.FromImage(src)) g.DrawImage(raw, 0, 0, raw.Width, raw.Height);
            bool dark = IsDarkBackground(src);
            using (var stripped = dark ? Strip(src, true, floodMax, alphaFloorDark, alphaCeilDark, feather)
                                       : Strip(src, false, floodMin, alphaFloor, alphaCeil, feather))
            using (var outBmp = ResizeSquare(stripped, size)) {
                outBmp.Save(dstPath, ImageFormat.Png);
            }
            string mode = dark ? "dark" : "light";
            Console.WriteLine(System.IO.Path.GetFileName(srcPath) + " [" + mode + "] -> " + size + "x" + size);
            return mode;
        }
    }

    // Non-square art (emblems): pad into a transparent square first so every output has the same size.
    public static string ProcessEmblemAuto(string srcPath, string dstPath, int size,
        int floodMin, int alphaFloor, int alphaCeil, int floodMax, int alphaFloorDark, int alphaCeilDark, int feather) {
        using (var raw = new Bitmap(srcPath))
        using (var src = new Bitmap(raw.Width, raw.Height, PixelFormat.Format32bppArgb)) {
            using (var g = Graphics.FromImage(src)) g.DrawImage(raw, 0, 0, raw.Width, raw.Height);
            bool dark = IsDarkBackground(src);
            using (var stripped = dark ? Strip(src, true, floodMax, alphaFloorDark, alphaCeilDark, feather)
                                       : Strip(src, false, floodMin, alphaFloor, alphaCeil, feather)) {
                int side = Math.Max(stripped.Width, stripped.Height);
                using (var sq = new Bitmap(side, side, PixelFormat.Format32bppArgb)) {
                    using (var g = Graphics.FromImage(sq)) {
                        g.Clear(Color.Transparent);
                        g.DrawImage(stripped, (side - stripped.Width) / 2, (side - stripped.Height) / 2, stripped.Width, stripped.Height);
                    }
                    using (var outBmp = ResizeSquare(sq, size)) outBmp.Save(dstPath, ImageFormat.Png);
                }
            }
            string mode = dark ? "dark" : "light";
            Console.WriteLine(System.IO.Path.GetFileName(srcPath) + " [" + mode + "] -> " + size + "x" + size);
            return mode;
        }
    }
}
