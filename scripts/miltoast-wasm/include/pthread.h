#pragma once
typedef int pthread_t;
typedef int pthread_once_t;
#define PTHREAD_ONCE_INIT 0
int pthread_create(pthread_t *t, const void *attr, void *(*fn)(void *), void *arg);
int pthread_join(pthread_t t, void **out);
int pthread_once(pthread_once_t *once, void (*fn)(void));
