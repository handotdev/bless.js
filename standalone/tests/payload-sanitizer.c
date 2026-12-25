// Exercise the actual memory-mapped payload reader in an instrumented host.
#include "payload.h"
#include <assert.h>
#include <stdio.h>
#include <string.h>

int main(void) {
    enum { ASSET = DETAILS + 1 };
    for (int pass = 0; pass < 16; ++pass) {
        assert(bless_open() == 0);
        for (int index = MANIFEST; index <= ASSET; ++index) {
            const struct item item = item_at(index);
            uint8_t copy[256];
            assert(item.size == bless_size(index));
            assert(item.size > 0 && item.size <= sizeof copy);
            assert(item.data[item.size] == 0);
            const size_t split = item.size / 2;
            assert(bless_copy(index, 0, copy, split) == 0);
            assert(bless_copy(index, split, copy + split, item.size - split) == 0);
            assert(memcmp(copy, item.data, item.size) == 0);
            if (pass == 0) assert(bless_print(index) == 0);
        }
        bless_close();
    }
    return 0;
}
