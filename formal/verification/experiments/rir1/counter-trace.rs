// Host reference for the exact counter fixture. No Rust guest lowering.
#[allow(dead_code)]
mod actor_arena;
use actor_arena::{
    transfer::{Buffer, Error, Mailbox},
    FixedActorArena,
};
use std::fs::File;
use std::io::{BufWriter, Write};

type Arena = FixedActorArena<Buffer, 1>;
const COUNT: usize = 1_000_000;
const CAP: usize = 32;

fn amount(i: usize) -> u64 {
    (i as u64).wrapping_mul(0x9e3779b97f4a7c15).rotate_left(17)
}

fn deliver(mut state: u64, inverse: bool, out: &mut impl Write) -> std::io::Result<u64> {
    let id = if inverse { 3 } else { 2 };
    let mut receiver = Arena::new(id, 1, id).unwrap();
    let mut inbox = Mailbox::bounded(&receiver, CAP, CAP * 8);
    let mut stale = Arena::new(id, 2, id).unwrap();
    let index = |j| if inverse { COUNT - j } else { j + 1 };
    for base in (0..COUNT).step_by(CAP) {
        {
            let generation = (base + 1 + if inverse { COUNT } else { 0 }) as u64;
            let mut sender = Arena::new(1, generation, 1).unwrap();
            for j in base..base + CAP {
                let mut original = amount(index(j)).to_le_bytes();
                let key = sender.try_insert(Buffer::new(Box::new(original))).unwrap();
                original.fill(0);
                let _receipt = inbox.send(&mut sender, key).unwrap();
                assert!(sender.get(key).is_err());
            }
            assert_eq!(inbox.try_send_zeroed(1), Err(Error::Full));
        } // Retire the sender with a full mailbox before the first acceptance.
        assert!(matches!(
            inbox.accept(&mut stale),
            Err(Error::Destination(_))
        ));
        assert_eq!(
            (inbox.queued_messages(), inbox.queued_bytes()),
            (CAP, CAP * 8)
        );
        for j in base..base + CAP {
            let key = inbox.accept(&mut receiver).unwrap().unwrap();
            let buffer = receiver.take(key).unwrap();
            let m = u64::from_le_bytes(buffer.bytes().try_into().unwrap());
            assert_eq!(m, amount(index(j)));
            state = if inverse {
                (state ^ m).wrapping_sub(m)
            } else {
                state.wrapping_add(m) ^ m
            };
            out.write_all(&state.to_le_bytes())?;
        }
        assert!(receiver.is_empty());
        assert_eq!((inbox.queued_messages(), inbox.queued_bytes()), (0, 0));
    }
    inbox.close();
    assert!(matches!(inbox.accept(&mut receiver), Err(Error::Closed)));
    Ok(state)
}

fn main() -> std::io::Result<()> {
    let mut out = BufWriter::new(File::create_new(std::env::args_os().nth(1).unwrap())?);
    let checkpoint = deliver(1, false, &mut out)?;
    assert_eq!(checkpoint, 769974851575993129);
    assert_eq!(deliver(checkpoint, true, &mut out)?, 1);
    out.flush()
}
