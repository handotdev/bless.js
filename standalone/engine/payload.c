#include "payload.h"
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <sys/stat.h>
#include <unistd.h>
#include <zlib.h>
#ifdef __APPLE__
#include <mach-o/dyld.h>
#endif

// Patched in place by the packager before signing. Offsets are absolute and
// little endian. Neither the process name nor cwd participates in resolution.
static const volatile uint8_t locator[64] = "BLESS-SINGLE-EXECUTABLE!";
static uint8_t *mapping;
static size_t file_size;
static size_t count;
static uint32_t checksum;
uint32_t bless_checksum(void) { return checksum; }
static struct item *items;

static int open_self(void) {
#ifdef __APPLE__
    uint32_t n = 0;
    _NSGetExecutablePath(NULL, &n);
    char *path = malloc(n);
    if (!path) return -1;
    int fd = _NSGetExecutablePath(path, &n) == 0 ? open(path, O_RDONLY | O_CLOEXEC) : -1;
    free(path);
    return fd;
#else
    return open("/proc/self/exe", O_RDONLY | O_CLOEXEC);
#endif
}

static uint32_t get32(const uint8_t *p) {
    uint32_t v; memcpy(&v, p, 4); return v;
}
static uint64_t get64(const uint8_t *p) {
    uint64_t v; memcpy(&v, p, 8); return v;
}
static int invalid(const char *reason) {
    fprintf(stderr, "Bless standalone: %s. Rebuild with bless build --standalone.\n", reason);
    bless_close();
    return -1;
}

int32_t bless_open(void) {
    uint8_t slot[28];
    for (size_t i = 0; i < sizeof slot; ++i) slot[i] = locator[i+24];
    if (get32(slot) != 1) return invalid("unsupported or missing executable format version");
    count = get32(slot+4);
    uint64_t start = get64(slot+8), len = get64(slot+16);
    if (count < 4 || count > 131072 || start < 64 || len > (1u<<30)) return invalid("invalid payload dimensions");
    int fd = open_self();
    if (fd < 0) return invalid("cannot read executable");
    struct stat st;
    if (fstat(fd, &st) || st.st_size < 0 || start > (uint64_t)st.st_size || len > (uint64_t)st.st_size - start) {
        close(fd);
        return invalid("truncated executable");
    }
    file_size = st.st_size;
    mapping = mmap(NULL, file_size, PROT_READ, MAP_PRIVATE, fd, 0);
    close(fd);
    if (mapping == MAP_FAILED) { mapping = NULL; return invalid("cannot map executable"); }
    const uint8_t *data = mapping+start;
    checksum = get32(slot+24);
    if (crc32(0, data, (uInt)len) != checksum) return invalid("payload checksum mismatch");
    items = calloc(count, sizeof *items);
    if (!items) return invalid("insufficient memory for manifest");
    for (size_t i = 0; i < count; ++i) {
        if (len < 5) return invalid("truncated item table");
        size_t n = get32(data);
        if (n > len-5 || data[4+n] != 0) return invalid("invalid item length");
        items[i] = (struct item){data+4, n};
        data += n+5;
        len -= n+5;
    }
    if (len || !items[MANIFEST].size || !items[PROGRAM].size) return invalid("corrupt item table");
    return 0;
}
void bless_close(void) {
    free(items); items = NULL; count = 0;
    if (mapping) munmap(mapping, file_size);
    mapping = NULL;
}
struct item item_at(uint64_t index) {
    return index < count ? items[index] : (struct item){0};
}
uint64_t bless_size(uint64_t index) { return item_at(index).size; }
int32_t bless_copy(uint64_t index, uint64_t offset, uint8_t *dst, size_t n) {
    struct item it = item_at(index);
    if (!it.data || offset > it.size || n > it.size-offset) return -1;
    if (n) memcpy(dst, it.data+offset, n);
    return 0;
}
int32_t bless_print(uint64_t index) {
    struct item it = item_at(index);
    return it.data && fwrite(it.data, 1, it.size, stdout) == it.size ? 0 : -1;
}
