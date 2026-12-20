/* Rastrerar trianglarna i UV-rummet: för varje bildpunkt i texturen interpoleras läget (bilens koordinater) och normalen
   ur triangeln som täcker punkten. hit[i] = 1 där en triangel täcker punkten (resten fylls i Python med närmaste träff).
   gcc -O3 -shared -fPIC -o texrast.so texrast.c */
#include <math.h>
#include <stdint.h>
void rast(const float *uv, const float *q, const float *nr, const int32_t *tri, int64_t ntri, int size, float *pos, float *nrm, uint8_t *hit) {
  for (int64_t t = 0; t < ntri; t++) {
    const int32_t a = tri[t * 3], b = tri[t * 3 + 1], c = tri[t * 3 + 2];
    float x0 = uv[a * 2] * size, y0 = uv[a * 2 + 1] * size, x1 = uv[b * 2] * size, y1 = uv[b * 2 + 1] * size, x2 = uv[c * 2] * size, y2 = uv[c * 2 + 1] * size;
    float d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2); if (fabsf(d) < 1e-12f) continue;
    int xa = (int)floorf(fminf(x0, fminf(x1, x2))), xb = (int)ceilf(fmaxf(x0, fmaxf(x1, x2))), ya = (int)floorf(fminf(y0, fminf(y1, y2))), yb = (int)ceilf(fmaxf(y0, fmaxf(y1, y2)));
    if (xa < 0) xa = 0; if (ya < 0) ya = 0; if (xb > size - 1) xb = size - 1; if (yb > size - 1) yb = size - 1;
    for (int y = ya; y <= yb; y++) for (int x = xa; x <= xb; x++) {
      float px = x + 0.5f, py = y + 0.5f, w0 = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) / d, w1 = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) / d, w2 = 1 - w0 - w1;
      const float e = -1e-4f; if (w0 < e || w1 < e || w2 < e) continue;
      int64_t i = (int64_t)y * size + x;
      for (int k = 0; k < 3; k++) { pos[i * 3 + k] = w0 * q[a * 3 + k] + w1 * q[b * 3 + k] + w2 * q[c * 3 + k]; nrm[i * 3 + k] = w0 * nr[a * 3 + k] + w1 * nr[b * 3 + k] + w2 * nr[c * 3 + k]; }
      hit[i] = 1;
    }
  }
}
