// Förenklar ett triangelnät med kvadratiska felmått (Garland–Heckbert), i samma anda som "Fast Quadric Mesh
// Simplification" (Sven Forstmann): kanter med litet fel slås ihop i omgångar med växande tröskel. Kanter längs nätets
// kant slås bara ihop med andra kanthörn, och sammanslagningar som vänder en triangel görs inte.
//   gcc -O3 -o /tmp/qem tools/modeller/qem.c -lm
//   /tmp/qem in.bin out.bin <antal trianglar> [aggressivitet=7]
// in/out: int32 nv, int32 nt, float64 xyz[nv*3], int32 tri[nt*3]
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>

typedef struct { double m[10]; } Q;
typedef struct { int v[3]; double err[4]; int deleted, dirty; double n[3]; } Tri;
typedef struct { double p[3]; Q q; int tstart, tcount, border; } Vert;
typedef struct { int tid, tvertex; } Ref;

static Tri *T; static Vert *V; static Ref *R; static int nt, nv; static long nr, cap_r;

static Q qplane(double a, double b, double c, double d) { Q q = {{a*a, a*b, a*c, a*d, b*b, b*c, b*d, c*c, c*d, d*d}}; return q; }
static void qadd(Q *a, const Q *b) { for (int i = 0; i < 10; i++) a->m[i] += b->m[i]; }
static double qdet(const Q *q, int a11, int a12, int a13, int a21, int a22, int a23, int a31, int a32, int a33) {
  const double *m = q->m;
  return m[a11]*m[a22]*m[a33] + m[a13]*m[a21]*m[a32] + m[a12]*m[a23]*m[a31] - m[a13]*m[a22]*m[a31] - m[a11]*m[a23]*m[a32] - m[a12]*m[a21]*m[a33];
}
static double verr(const Q *q, double x, double y, double z) {
  const double *m = q->m;
  return m[0]*x*x + 2*m[1]*x*y + 2*m[2]*x*z + 2*m[3]*x + m[4]*y*y + 2*m[5]*y*z + 2*m[6]*y + m[7]*z*z + 2*m[8]*z + m[9];
}
static void cross(const double *a, const double *b, double *o) { o[0] = a[1]*b[2]-a[2]*b[1]; o[1] = a[2]*b[0]-a[0]*b[2]; o[2] = a[0]*b[1]-a[1]*b[0]; }
static double dot(const double *a, const double *b) { return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]; }
static void norm(double *a) { double l = sqrt(dot(a, a)); if (l > 0) { a[0] /= l; a[1] /= l; a[2] /= l; } }

static double cerr(int i0, int i1, double *p) {
  Q q = V[i0].q; qadd(&q, &V[i1].q); int border = V[i0].border & V[i1].border; double e = 0;
  double det = qdet(&q, 0, 1, 2, 1, 4, 5, 2, 5, 7);
  if (det != 0 && !border) {
    p[0] = -1/det*qdet(&q, 1, 2, 3, 4, 5, 6, 5, 7, 8); p[1] = 1/det*qdet(&q, 0, 2, 3, 1, 5, 6, 2, 7, 8); p[2] = -1/det*qdet(&q, 0, 1, 3, 1, 4, 6, 2, 5, 8);
    e = verr(&q, p[0], p[1], p[2]);
  } else {
    double *a = V[i0].p, *b = V[i1].p, m[3] = {(a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2};
    double e1 = verr(&q, a[0], a[1], a[2]), e2 = verr(&q, b[0], b[1], b[2]), e3 = verr(&q, m[0], m[1], m[2]);
    e = fmin(e1, fmin(e2, e3)); const double *s = e == e1 ? a : e == e2 ? b : m; p[0] = s[0]; p[1] = s[1]; p[2] = s[2];
  }
  return e;
}

static void push_ref(int tid, int tv) {
  if (nr >= cap_r) { cap_r = cap_r * 3 / 2 + 1024; R = realloc(R, cap_r * sizeof(Ref)); }
  R[nr].tid = tid; R[nr].tvertex = tv; nr++;
}

// vänder någon av hörnets trianglar (eller blir den urartad) om hörnet flyttas till p?
static int flipped(const double *p, int i1, Vert *v0, char *deleted) {
  for (int k = 0; k < v0->tcount; k++) {
    Ref r = R[v0->tstart + k]; Tri *t = &T[r.tid]; if (t->deleted) continue;
    int s = r.tvertex, id1 = t->v[(s+1)%3], id2 = t->v[(s+2)%3];
    if (id1 == i1 || id2 == i1) { deleted[k] = 1; continue; }
    double d1[3], d2[3], n[3];
    for (int c = 0; c < 3; c++) { d1[c] = V[id1].p[c] - p[c]; d2[c] = V[id2].p[c] - p[c]; }
    norm(d1); norm(d2); if (fabs(dot(d1, d2)) > 0.999) return 1;
    cross(d1, d2, n); norm(n); deleted[k] = 0; if (dot(n, t->n) < 0.2) return 1;
  }
  return 0;
}

static void update_tris(int i0, Vert *v, char *deleted, long *ndel) {
  double p[3];
  for (int k = 0; k < v->tcount; k++) {
    Ref r = R[v->tstart + k]; Tri *t = &T[r.tid]; if (t->deleted) continue;
    if (deleted[k]) { t->deleted = 1; (*ndel)++; continue; }
    t->v[r.tvertex] = i0; t->dirty = 1;
    t->err[0] = cerr(t->v[0], t->v[1], p); t->err[1] = cerr(t->v[1], t->v[2], p); t->err[2] = cerr(t->v[2], t->v[0], p);
    t->err[3] = fmin(t->err[0], fmin(t->err[1], t->err[2]));
    push_ref(r.tid, r.tvertex);
  }
}

static void update_mesh(int iteration) {
  if (iteration > 0) { int dst = 0; for (int i = 0; i < nt; i++) if (!T[i].deleted) T[dst++] = T[i]; nt = dst; }
  for (int i = 0; i < nv; i++) { V[i].tstart = 0; V[i].tcount = 0; }
  for (int i = 0; i < nt; i++) for (int j = 0; j < 3; j++) V[T[i].v[j]].tcount++;
  int ts = 0; for (int i = 0; i < nv; i++) { V[i].tstart = ts; ts += V[i].tcount; V[i].tcount = 0; }
  nr = 0; if (cap_r < (long)nt * 3) { cap_r = (long)nt * 3; R = realloc(R, cap_r * sizeof(Ref)); }
  for (int i = 0; i < nt; i++) for (int j = 0; j < 3; j++) { Vert *v = &V[T[i].v[j]]; R[v->tstart + v->tcount].tid = i; R[v->tstart + v->tcount].tvertex = j; v->tcount++; }
  nr = (long)nt * 3;
  if (iteration == 0) {
    // kanthörn: grannar som bara förekommer i en av hörnets trianglar
    int *vc = malloc(sizeof(int) * 64), *vid = malloc(sizeof(int) * 64), capn = 64;
    for (int i = 0; i < nv; i++) V[i].border = 0;
    for (int i = 0; i < nv; i++) {
      Vert *v = &V[i]; int n = 0;
      for (int k = 0; k < v->tcount; k++) { Tri *t = &T[R[v->tstart + k].tid];
        for (int j = 0; j < 3; j++) { int id = t->v[j], o = 0; while (o < n && vid[o] != id) o++;
          if (o == n) { if (n >= capn) { capn *= 2; vc = realloc(vc, sizeof(int) * capn); vid = realloc(vid, sizeof(int) * capn); } vc[n] = 1; vid[n] = id; n++; } else vc[o]++; } }
      for (int o = 0; o < n; o++) if (vc[o] == 1) V[vid[o]].border = 1;
    }
    free(vc); free(vid);
    for (int i = 0; i < nv; i++) memset(&V[i].q, 0, sizeof(Q));
    for (int i = 0; i < nt; i++) {
      Tri *t = &T[i]; double *p0 = V[t->v[0]].p, *p1 = V[t->v[1]].p, *p2 = V[t->v[2]].p, a[3], b[3], n[3];
      for (int c = 0; c < 3; c++) { a[c] = p1[c] - p0[c]; b[c] = p2[c] - p0[c]; }
      cross(a, b, n); norm(n); t->n[0] = n[0]; t->n[1] = n[1]; t->n[2] = n[2];
      Q q = qplane(n[0], n[1], n[2], -dot(n, p0)); for (int j = 0; j < 3; j++) qadd(&V[t->v[j]].q, &q);
    }
    double p[3];
    for (int i = 0; i < nt; i++) { Tri *t = &T[i];
      for (int j = 0; j < 3; j++) t->err[j] = cerr(t->v[j], t->v[(j+1)%3], p);
      t->err[3] = fmin(t->err[0], fmin(t->err[1], t->err[2])); }
  }
}

int main(int argc, char **argv) {
  if (argc < 4) { fprintf(stderr, "qem in.bin out.bin target [agg]\n"); return 1; }
  FILE *f = fopen(argv[1], "rb"); if (!f) return 2;
  if (fread(&nv, 4, 1, f) != 1 || fread(&nt, 4, 1, f) != 1) return 3;
  V = calloc(nv, sizeof(Vert)); T = calloc(nt, sizeof(Tri));
  for (int i = 0; i < nv; i++) if (fread(V[i].p, 8, 3, f) != 3) return 4;
  for (int i = 0; i < nt; i++) if (fread(T[i].v, 4, 3, f) != 3) return 5;
  fclose(f);
  long target = atol(argv[3]); double agg = argc > 4 ? atof(argv[4]) : 7;
  long ndel = 0; int count0 = nt; char *del0 = malloc(1 << 16), *del1 = malloc(1 << 16); int capd = 1 << 16;
  for (int iter = 0; iter < 200; iter++) {
    if (count0 - ndel <= target) break;
    if (iter % 5 == 0) update_mesh(iter);
    for (int i = 0; i < nt; i++) T[i].dirty = 0;
    double thr = 1e-9 * pow(iter + 3, agg);
    for (int i = 0; i < nt; i++) {
      Tri *t = &T[i]; if (t->err[3] > thr || t->deleted || t->dirty) continue;
      for (int j = 0; j < 3; j++) {
        if (t->err[j] >= thr) continue;
        int i0 = t->v[j], i1 = t->v[(j+1)%3]; Vert *v0 = &V[i0], *v1 = &V[i1];
        if (v0->border != v1->border) continue;
        double p[3]; cerr(i0, i1, p);
        int need = v0->tcount > v1->tcount ? v0->tcount : v1->tcount;
        if (need > capd) { capd = need * 2; del0 = realloc(del0, capd); del1 = realloc(del1, capd); }
        if (flipped(p, i1, v0, del0) || flipped(p, i0, v1, del1)) continue;
        v0->p[0] = p[0]; v0->p[1] = p[1]; v0->p[2] = p[2]; qadd(&v0->q, &v1->q);
        long tstart = nr;
        update_tris(i0, v0, del0, &ndel); update_tris(i0, v1, del1, &ndel);
        long tcount = nr - tstart;
        if (tcount <= v0->tcount) { if (tcount) memmove(&R[v0->tstart], &R[tstart], tcount * sizeof(Ref)); nr = tstart; }
        else v0->tstart = (int)tstart;
        v0->tcount = (int)tcount;
        break;
      }
      if (count0 - ndel <= target) break;
    }
    if (iter % 10 == 0) fprintf(stderr, "  varv %d: %ld trianglar (tröskel %.2e)\n", iter, count0 - ndel, thr);
  }
  // packa ihop: bara använda hörn
  int dst = 0; for (int i = 0; i < nt; i++) if (!T[i].deleted) T[dst++] = T[i]; nt = dst;
  int *map = malloc(sizeof(int) * nv); for (int i = 0; i < nv; i++) map[i] = -1;
  int nn = 0; for (int i = 0; i < nt; i++) for (int j = 0; j < 3; j++) { int v = T[i].v[j]; if (map[v] < 0) map[v] = nn++; }
  FILE *o = fopen(argv[2], "wb"); fwrite(&nn, 4, 1, o); fwrite(&nt, 4, 1, o);
  double *pp = malloc(sizeof(double) * 3 * nn); for (int i = 0; i < nv; i++) if (map[i] >= 0) memcpy(&pp[map[i]*3], V[i].p, 24);
  fwrite(pp, 8, (size_t)3 * nn, o);
  for (int i = 0; i < nt; i++) { int v[3] = {map[T[i].v[0]], map[T[i].v[1]], map[T[i].v[2]]}; fwrite(v, 4, 3, o); }
  fclose(o); fprintf(stderr, "klart: %d hörn, %d trianglar\n", nn, nt);
  return 0;
}
