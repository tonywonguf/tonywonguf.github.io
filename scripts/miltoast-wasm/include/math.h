#pragma once
#define INFINITY __builtin_inff()
#define isfinite(x) __builtin_isfinite(x)
#define fabs(x) __builtin_fabs(x)
#define floor(x) __builtin_floor(x)
#define nearbyint(x) __builtin_nearbyint(x)
#define sqrt(x) __builtin_sqrt(x)
double exp(double x);
double log(double x);
