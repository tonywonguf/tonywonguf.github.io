// The part of libc that the miltoast engine needs, for a module with no imports.
#include <ctype.h>
#include <math.h>
#include <pthread.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

// One free list for each power of two. A query frees one id per record in the order of the
// result, so each free must take constant time: there is no search and no merge.
typedef union block { size_t order; union block *next; double align; } block;
extern unsigned char __heap_base;
static block *lists[32];
static uintptr_t top;

void *malloc(size_t n) {
    if (n > (size_t)1 << 30) return NULL;
    size_t order = 4;
    while (((size_t)1 << order) < n + sizeof(block)) ++order;
    block *b = lists[order];
    if (b) lists[order] = b->next;
    else {
        if (!top) top = ((uintptr_t)&__heap_base + 15) & ~(uintptr_t)15;
        uint64_t end = (uint64_t)top + ((uint64_t)1 << order);
        uint64_t have = (uint64_t)__builtin_wasm_memory_size(0) << 16;
        if (end > have && __builtin_wasm_memory_grow(0, (size_t)((end - have + 65535) >> 16)) == (size_t)-1) return NULL;
        b = (block *)top;
        top = (uintptr_t)end;
    }
    b->order = order;
    return b + 1;
}
void free(void *p) {
    if (!p) return;
    block *b = (block *)p - 1;
    size_t order = b->order;
    b->next = lists[order];
    lists[order] = b;
}
void *calloc(size_t n, size_t size) {
    size_t bytes;
    if (__builtin_mul_overflow(n, size, &bytes)) return NULL;
    void *p = malloc(bytes);
    if (p) memset(p, 0, bytes);
    return p;
}
void *realloc(void *p, size_t n) {
    if (!p) return malloc(n);
    size_t room = ((size_t)1 << ((block *)p - 1)->order) - sizeof(block);
    if (n <= room) return p;
    void *q = malloc(n);
    if (!q) return NULL;
    memcpy(q, p, room);
    free(p);
    return q;
}

void *memcpy(void *restrict to, const void *restrict from, size_t n) { return __builtin_memcpy(to, from, n); }
void *memset(void *to, int byte, size_t n) { return __builtin_memset(to, byte, n); }
void *memchr(const void *p, int byte, size_t n) {
    const unsigned char *s = p;
    for (; n; --n, ++s) if (*s == (unsigned char)byte) return (void *)s;
    return NULL;
}
int memcmp(const void *a, const void *b, size_t n) {
    const unsigned char *x = a, *y = b;
    for (; n; --n, ++x, ++y) if (*x != *y) return *x - *y;
    return 0;
}
int strcmp(const char *a, const char *b) {
    while (*a && *a == *b) { ++a; ++b; }
    return (unsigned char)*a - (unsigned char)*b;
}
size_t strlen(const char *s) {
    size_t n = 0;
    while (s[n]) ++n;
    return n;
}

static void swap(char *a, char *b, size_t size) {
    for (; size; --size, ++a, ++b) { char t = *a; *a = *b; *b = t; }
}
static void sift(char *v, size_t at, size_t n, size_t size, int (*cmp)(const void *, const void *)) {
    for (size_t kid; (kid = 2 * at + 1) < n; at = kid) {
        if (kid + 1 < n && cmp(v + kid * size, v + (kid + 1) * size) < 0) ++kid;
        if (cmp(v + at * size, v + kid * size) >= 0) return;
        swap(v + at * size, v + kid * size, size);
    }
}
// Heapsort is not stable. The engine compares ids after distances, so no two items are equal.
void qsort(void *base, size_t n, size_t size, int (*cmp)(const void *, const void *)) {
    char *v = base;
    for (size_t i = n / 2; i-- > 0;) sift(v, i, n, size, cmp);
    for (size_t end = n; end-- > 1;) { swap(v, v + end * size, size); sift(v, 0, end, size, cmp); }
}

int isalnum(int c) { return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z'); }
int tolower(int c) { return c >= 'A' && c <= 'Z' ? c + 32 : c; }

// Only the graph index and the keyword search use these two. The demo has both switched off.
double exp(double x) { (void)x; __builtin_trap(); }
double log(double x) { (void)x; __builtin_trap(); }

// No threads: when pthread_create fails, the engine does the work on the calling thread.
int pthread_create(pthread_t *t, const void *attr, void *(*fn)(void *), void *arg) { (void)t; (void)attr; (void)fn; (void)arg; return 1; }
int pthread_join(pthread_t t, void **out) { (void)t; (void)out; return 1; }
int pthread_once(pthread_once_t *once, void (*fn)(void)) {
    if (!*once) { *once = 1; fn(); }
    return 0;
}
