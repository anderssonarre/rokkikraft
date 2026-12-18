// Minimal meshoptimizer-avkodare (EXT_meshopt_compression) för tools/kupe/inredning.py: vertexkodek v0, indexkodek (TRIANGLES), filter EXPONENTIAL/OCTAHEDRAL.
// usage: dec <in.bin> <offset> <length> <count> <stride> <mode A|T> <filter N|E|O> <out.bin>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
typedef unsigned char u8;
static u8 unzz(u8 v){ return (u8)(-(v & 1) ^ (v >> 1)); }
static const u8* group(const u8* d, u8* buf, int b){
  if (b == 0) { memset(buf, 0, 16); return d; }
  if (b == 3) { memcpy(buf, d, 16); return d + 16; }
  int bits = b == 1 ? 2 : 4, nbytes = b == 1 ? 4 : 8; const u8* dv = d + nbytes; int k = 0;
  for (int i = 0; i < nbytes; i++) { u8 byte = d[i];
    for (int s = 0; s < 8 / bits; s++) { u8 enc = byte >> (8 - bits); byte <<= bits; u8 esc = (1 << bits) - 1;
      if (enc == esc) buf[k++] = *dv++; else buf[k++] = enc; } }
  return dv;
}
static const u8* bytes(const u8* d, u8* buf, size_t n){
  const u8* h = d; size_t hs = (n / 16 + 3) / 4; d += hs;
  for (size_t i = 0; i < n; i += 16) { size_t ho = i / 16; int b = (h[ho / 4] >> ((ho % 4) * 2)) & 3; d = group(d, buf + i, b); }
  return d;
}
static int vtx(u8* out, size_t count, size_t vs, const u8* d, size_t len){
  const u8* end = d + len; if ((d[0] & 0xf0) != 0xa0) { fprintf(stderr, "header %x\n", d[0]); return -1; } if ((d[0] & 15) != 0) { fprintf(stderr, "version %d\n", d[0]&15); return -1; } d++;
  u8 last[256]; memcpy(last, end - vs, vs); size_t bs = 8192 / vs; bs &= ~(size_t)15; if (bs > 256) bs = 256;
  u8 buf[256]; u8* tr = malloc(8192);
  for (size_t off = 0; off < count; off += bs) { size_t n = off + bs < count ? bs : count - off, na = (n + 15) & ~(size_t)15;
    for (size_t k = 0; k < vs; k++) { d = bytes(d, buf, na); u8 p = last[k]; size_t vo = k; for (size_t i = 0; i < n; i++) { u8 v = unzz(buf[i]) + p; tr[vo] = v; p = v; vo += vs; } }
    memcpy(out + off * vs, tr, n * vs); memcpy(last, tr + vs * (n - 1), vs); }
  size_t tail = vs < 32 ? 32 : vs; if ((size_t)(end - d) != tail) fprintf(stderr, "tail mismatch %ld vs %ld\n", (long)(end - d), (long)tail);
  free(tr); return 0;
}
static unsigned vbyte(const u8** pd){ const u8* d = *pd; u8 lead = *d++; if (lead < 128) { *pd = d; return lead; } unsigned r = lead & 127, sh = 7;
  for (int i = 0; i < 4; i++) { u8 g = *d++; r |= (unsigned)(g & 127) << sh; sh += 7; if (g < 128) break; } *pd = d; return r; }
static unsigned didx(const u8** pd, unsigned last){ unsigned v = vbyte(pd); return last + ((v >> 1) ^ -(int)(v & 1)); }
static int tri(unsigned* out, size_t ic, const u8* buf, size_t len){
  if ((buf[0] & 0xf0) != 0xe0) { fprintf(stderr, "iheader %x\n", buf[0]); return -1; } int ver = buf[0] & 15;
  const u8* code = buf + 1; const u8* data = buf + 1 + ic / 3; const u8* aux = buf + len - 16;
  unsigned ef[16][2], vf[16]; memset(ef, 0xff, sizeof ef); memset(vf, 0xff, sizeof vf); size_t eo = 0, vo = 0; unsigned next = 0, last = 0; int fecmax = ver >= 1 ? 13 : 15;
#define PV(v, c) do { vf[vo] = (v); vo = (vo + (c)) & 15; } while (0)
#define PE(a, b) do { ef[eo][0] = (a); ef[eo][1] = (b); eo = (eo + 1) & 15; } while (0)
  for (size_t i = 0; i < ic; i += 3) { u8 ct = *code++; unsigned a, b, c;
    if (ct < 0xf0) { int fe = ct >> 4; a = ef[(eo - 1 - fe) & 15][0]; b = ef[(eo - 1 - fe) & 15][1]; int fec = ct & 15;
      if (fec < fecmax) { unsigned cf = vf[(vo - 1 - fec) & 15]; c = fec == 0 ? next : cf; int f0 = fec == 0; next += f0; out[i] = a; out[i+1] = b; out[i+2] = c; PV(c, f0); PE(c, b); PE(a, c); }
      else { c = (fec != 15) ? last + (fec - (fec ^ 3)) : didx(&data, last); last = c; out[i] = a; out[i+1] = b; out[i+2] = c; PV(c, 1); PE(c, b); PE(a, c); } }
    else if (ct < 0xfe) { u8 ca = aux[ct & 15]; int feb = ca >> 4, fec = ca & 15; a = next++; unsigned bf = vf[(vo - feb) & 15]; b = feb == 0 ? next : bf; int b0 = feb == 0; next += b0;
      unsigned cf = vf[(vo - fec) & 15]; c = fec == 0 ? next : cf; int c0 = fec == 0; next += c0; out[i] = a; out[i+1] = b; out[i+2] = c;
      PV(a, 1); PV(b, b0); PV(c, c0); PE(b, a); PE(c, b); PE(a, c); }
    else { u8 ca = *data++; int fea = ct == 0xfe ? 0 : 15, feb = ca >> 4, fec = ca & 15; if (ca == 0) next = 0;
      a = fea == 0 ? next++ : 0; b = feb == 0 ? next++ : vf[(vo - feb) & 15]; c = fec == 0 ? next++ : vf[(vo - fec) & 15];
      if (fea == 15) { last = a = didx(&data, last); } if (feb == 15) { last = b = didx(&data, last); } if (fec == 15) { last = c = didx(&data, last); }
      out[i] = a; out[i+1] = b; out[i+2] = c; PV(a, 1); PV(b, (feb == 0) | (feb == 15)); PV(c, (fec == 0) | (fec == 15)); PE(b, a); PE(c, b); PE(a, c); } }
  return 0;
}
int main(int argc, char** argv){
  FILE* f = fopen(argv[1], "rb"); long off = atol(argv[2]), len = atol(argv[3]); size_t count = atol(argv[4]), stride = atol(argv[5]); char mode = argv[6][0], filt = argv[7][0];
  u8* in = malloc(len); fseek(f, off, SEEK_SET); if (fread(in, 1, len, f) != (size_t)len) return 2; fclose(f);
  u8* out = calloc(count * stride, 1);
  if (mode == 'A') { if (vtx(out, count, stride, in, len)) return 3;
    if (filt == 'E') { unsigned* v = (unsigned*)out; size_t n = count * stride / 4; for (size_t i = 0; i < n; i++) { int m = (int)(v[i] << 8) >> 8; int e = (int)v[i] >> 24; union { float f; unsigned u; } q; q.u = (unsigned)(e + 127) << 23; q.f = q.f * (float)m; v[i] = q.u; } }
    if (filt == 'O' && stride == 4) { signed char* d = (signed char*)out; for (size_t i = 0; i < count; i++) { float x = d[i*4], y = d[i*4+1], z = d[i*4+2] - fabsf(x) - fabsf(y); float t = z >= 0 ? 0 : z; x += x >= 0 ? t : -t; y += y >= 0 ? t : -t; float l = sqrtf(x*x+y*y+z*z), s = 127.f / l; d[i*4] = (signed char)(int)(x*s + (x>=0?0.5f:-0.5f)); d[i*4+1] = (signed char)(int)(y*s + (y>=0?0.5f:-0.5f)); d[i*4+2] = (signed char)(int)(z*s + (z>=0?0.5f:-0.5f)); } } }
  else { if (tri((unsigned*)out, count, in, len)) return 4; }
  FILE* o = fopen(argv[8], "wb"); fwrite(out, 1, count * stride, o); fclose(o); return 0;
}
