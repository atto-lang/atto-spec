using System;
using System.IO;
using System.Numerics;

static class CounterTrace
{
    const int Count = 1_000_000;
    static ulong Run(ulong initial, bool inverse, BinaryWriter output)
    {
        Span<ulong> slots = stackalloc ulong[2];
        slots[0] = initial;
        for (int j = 0; j < Count; ++j)
        {
            ulong index = (ulong)(inverse ? Count - j : j + 1);
            ulong mail = BitOperations.RotateLeft(unchecked(index * 0x9e3779b97f4a7c15UL), 17);
            slots[1] = mail;
            if (inverse) Rir2.Inverse(slots);
            else Rir2.Forward(slots);
            if (slots[1] != mail) throw new InvalidDataException("input changed");
            output.Write(slots[0]);
        }
        return slots[0];
    }

    static void Main(string[] args)
    {
        using var output = new BinaryWriter(File.Open(args[0], FileMode.CreateNew));
        ulong checkpoint = Run(1, false, output);
        if (checkpoint != 769974851575993129UL || Run(checkpoint, true, output) != 1)
            throw new InvalidDataException("bad checkpoint or recovery");
    }
}
