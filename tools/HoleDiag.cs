// Counts fully-transparent pixels that are NOT connected to the image border — i.e. "holes"
// the background-removal flood fill punched inside the subject. A handful (0-20) is normal
// anti-aliasing noise; hundreds concentrated in one spot usually means a visible gap.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class HoleDiag {
    public static int CountEnclosedTransparent(string path) {
        using (var bmp = new Bitmap(path)) {
            int w = bmp.Width, h = bmp.Height;
            var bd = bmp.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
            var px = new byte[bd.Stride * h];
            Marshal.Copy(bd.Scan0, px, 0, px.Length);
            int stride = bd.Stride;
            bmp.UnlockBits(bd);
            Func<int, int, bool> clear = (x, y) => px[y * stride + x * 4 + 3] < 10;

            var seen = new bool[w * h];
            var q = new Queue<int>();
            Action<int, int> seed = (x, y) => { int id = y * w + x; if (!seen[id] && clear(x, y)) { seen[id] = true; q.Enqueue(id); } };
            for (int x = 0; x < w; x++) { seed(x, 0); seed(x, h - 1); }
            for (int y = 0; y < h; y++) { seed(0, y); seed(w - 1, y); }
            while (q.Count > 0) {
                int id = q.Dequeue(), x = id % w, y = id / w;
                if (x > 0) seed(x - 1, y); if (x < w - 1) seed(x + 1, y);
                if (y > 0) seed(x, y - 1); if (y < h - 1) seed(x, y + 1);
            }
            int holes = 0;
            for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) if (clear(x, y) && !seen[y * w + x]) holes++;
            return holes;
        }
    }
}
