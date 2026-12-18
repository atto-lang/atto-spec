/* Standalone portable WebAssembly reference; not compiled Atto guest. */
unsigned cycle_dead(unsigned enc, unsigned roots, unsigned pins, unsigned candidate) {
    if (enc >= 512u || (roots | pins | candidate) > 7u) return 255u;
    unsigned edges[3] = {enc & 7u, (enc >> 3) & 7u, (enc >> 6) & 7u};
    unsigned live = roots | pins | (7u & ~candidate);
    for (;;) {
        unsigned next = live;
        for (unsigned i = 0; i < 3; ++i) if (live & (1u << i)) next |= edges[i];
        if (next == live) return candidate & ~live;
        live = next;
    }
}
