//! The live program natively: lines from standard input, answers to
//! standard output, exactly as the page runs it (the same store, the same
//! interpreter). `scripts/check.sh` compares it with `xetal run`.
use std::io::BufRead;

fn main() {
    let (mut live, printed) = match tonnetz_live::Live::start() {
        Ok(x) => x,
        Err(e) => {
            eprintln!("{e}");
            std::process::exit(1);
        }
    };
    print!("{printed}");
    for line in std::io::stdin().lock().lines() {
        let Ok(line) = line else { break };
        match live.ask(&line) {
            Ok(answer) => print!("{answer}"),
            Err(e) => {
                println!("{e}");
                break;
            }
        }
    }
}
