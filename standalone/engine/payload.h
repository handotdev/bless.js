#pragma once
#include <stddef.h>
#include <stdint.h>
enum { MANIFEST, PROGRAM, LICENSES, DETAILS };
struct item { const uint8_t *data; size_t size; };
struct item item_at(uint64_t index);
int32_t bless_open(void);
void bless_close(void);
uint64_t bless_size(uint64_t index);
int32_t bless_copy(uint64_t index, uint64_t offset, uint8_t *dst, size_t count);
int32_t bless_print(uint64_t index);
uint32_t bless_checksum(void);
