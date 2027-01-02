// MODEL_ONLY: exhaustive reference checks for two-field admission and rollback.
#include <array>
#include <cassert>
#include <iostream>

struct Summary {
  unsigned may;
  unsigned must;
  bool reachable;
};

static Summary summarize(unsigned set) {
  const bool live = set != 0;
  const unsigned may = ((set & 10u) ? 1u : 0u) | ((set & 12u) ? 2u : 0u);
  const unsigned must = (live && !(set & 5u) ? 1u : 0u) |
                        (live && !(set & 3u) ? 2u : 0u);
  return {may, must, live};
}

struct Construction {
  unsigned owned;
  bool failed = false;
  std::array<unsigned, 2> releases{};
  void abort() {
    if (failed) return;
    failed = true;
    for (unsigned f = 0; f < 2; ++f) {
      const unsigned bit = 1u << f;
      if (owned & bit) {
        ++releases[f];
        owned &= ~bit;
      }
    }
  }
};

int main() {
  unsigned sets = 0, paths = 0, read_write_checks = 0, rollback_checks = 0;
  unsigned may_publish_defects = 0, must_cleanup_defects = 0, may_cleanup_defects = 0;
  for (unsigned set = 0; set < 16; ++set) {
    const Summary s = summarize(set);
    unsigned oracle_may = 0, oracle_must = set ? 3u : 0u;
    for (unsigned mask = 0; mask < 4; ++mask) {
      if (!(set & (1u << mask))) continue;
      oracle_may |= mask;
      oracle_must &= mask;
    }
    assert(s.reachable == (set != 0));
    assert(s.may == oracle_may && s.must == oracle_must);
    ++sets;
    for (unsigned mask = 0; mask < 4; ++mask) {
      if (!(set & (1u << mask))) continue;
      ++paths;
      for (unsigned bit : {1u, 2u}) {
        if (s.must & bit) assert(mask & bit);
        if (!(s.may & bit)) assert(!(mask & bit));
        read_write_checks += 2;
      }
      if (s.must == 3) assert(mask == 3);
      if (s.may == 3 && mask != 3) ++may_publish_defects;
      if (s.must != mask) ++must_cleanup_defects;
      if (s.may != mask) ++may_cleanup_defects;
      Construction c{mask};
      for (unsigned attempt = 0; attempt < 3; ++attempt) {
        c.abort();
        assert(c.failed && c.owned == 0);
        for (unsigned f = 0; f < 2; ++f)
          assert(c.releases[f] == ((mask >> f) & 1u));
        ++rollback_checks;
      }
    }
  }
  // Path correlation is lost by independent projections.
  const Summary exclusive = summarize(6), all = summarize(15);
  assert(exclusive.may == all.may && exclusive.must == all.must);
  assert((6u & (1u << 3)) == 0 && (15u & (1u << 3)) != 0);
  assert(sets == 16 && paths == 32 && read_write_checks == 128 && rollback_checks == 96);
  assert(may_publish_defects && must_cleanup_defects && may_cleanup_defects);
  std::cout << "sets=" << sets << " paths=" << paths << " read_write_checks=" << read_write_checks
            << " rollback_checks=" << rollback_checks << '\n';
  std::cout << "mutant_witnesses may_publish=" << may_publish_defects
            << " must_cleanup=" << must_cleanup_defects << " may_cleanup=" << may_cleanup_defects << '\n';
}
