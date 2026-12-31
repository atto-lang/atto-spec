import java.io.BufferedOutputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;

// Generated Rir2 methods, driven directly without an actor scheduler.
public final class CounterTrace {
    private static final int COUNT = 1_000_000;

    private static long run(long initial, boolean inverse, DataOutputStream out) throws IOException {
        long[] slots = {initial, 0};
        for (int j = 0; j < COUNT; ++j) {
            int index = inverse ? COUNT - j : j + 1;
            long mail = Long.rotateLeft(index * 0x9e3779b97f4a7c15L, 17);
            slots[1] = mail;
            if (inverse) Rir2.inverse(slots);
            else Rir2.forward(slots);
            if (slots[1] != mail) throw new AssertionError("input changed");
            out.writeLong(Long.reverseBytes(slots[0]));
        }
        return slots[0];
    }

    public static void main(String[] args) throws IOException {
        try (var out = new DataOutputStream(new BufferedOutputStream(
                Files.newOutputStream(Path.of(args[0]), StandardOpenOption.CREATE_NEW)))) {
            long checkpoint = run(1, false, out);
            if (checkpoint != 769974851575993129L || run(checkpoint, true, out) != 1)
                throw new AssertionError("bad checkpoint or recovery");
        }
    }
}
