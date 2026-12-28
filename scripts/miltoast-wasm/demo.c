// Flat functions for JavaScript over the public API of miltoast.
// A negative result is the mt_status of the engine with a minus sign.
#include "miltoast.h"
#include <stdlib.h>

#define EXPORT(name) __attribute__((export_name(#name))) name
#define DIGITS 6

typedef struct { mt_db *db; size_t dim; int count; } index_t;

void *EXPORT(mt_demo_alloc)(size_t bytes) { return malloc(bytes); }

void EXPORT(mt_demo_free)(index_t *x) {
    mt_free(x->db);
    free(x);
}

// The reference search: exact, one binary64 distance for each record, then a full sort.
index_t *EXPORT(mt_demo_new)(size_t dim) {
    index_t *x = malloc(sizeof(*x));
    if (!x) return NULL;
    *x = (index_t){.db = mt_new(), .dim = dim};
    mt_options o = mt_reference_options();
    if (x->db && mt_create_ex(x->db, "demo", dim, MT_L2, &o) == MT_OK) return x;
    mt_demo_free(x);
    return NULL;
}

// Equal distances sort by id as text. The zeros in front keep that the same as the order of adding.
int EXPORT(mt_demo_add)(index_t *x, const float *v) {
    char id[DIGITS + 1] = {0};
    for (int i = DIGITS, n = x->count; i-- > 0; n /= 10) id[i] = (char)('0' + n % 10);
    mt_status s = mt_insert(x->db, "demo", id, v, x->dim);
    return s == MT_OK ? x->count++ : -(int)s;
}

int EXPORT(mt_demo_search)(index_t *x, const float *q, int k, int *index, double *distance) {
    mt_results r;
    mt_status s = mt_search(x->db, "demo", q, x->dim, k, &r);
    if (s != MT_OK) return -(int)s;
    for (size_t i = 0; i < r.count; ++i) {
        int n = 0;
        for (const char *p = r.hits[i].id; *p; ++p) n = n * 10 + (*p - '0');
        index[i] = n;
        distance[i] = r.hits[i].distance;
    }
    int count = (int)r.count;
    mt_results_free(&r);
    return count;
}
