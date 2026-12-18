//! Decode bytes from the stdout/stderr pipe across arbitrary read boundaries.
use std::io;

#[derive(Default)]
pub struct ConsoleText {
    pending: Vec<u8>,
}

impl ConsoleText {
    pub fn write(&mut self, bytes: &[u8], mut show: impl FnMut(&str) -> io::Result<()>) -> io::Result<()> {
        if bytes.is_empty() {
            return Ok(());
        }
        self.pending.extend_from_slice(bytes);
        let mut consumed = 0;
        while consumed < self.pending.len() {
            let chunk = &self.pending[consumed..];
            match std::str::from_utf8(chunk) {
                Ok(valid) => {
                    show(valid)?;
                    consumed = self.pending.len();
                }
                Err(problem) => {
                    let valid_up_to = problem.valid_up_to();
                    if valid_up_to != 0 {
                        // valid_up_to is a byte boundary and the prefix was validated above.
                        let valid = std::str::from_utf8(&chunk[..valid_up_to])
                            .map_err(|err| io::Error::new(io::ErrorKind::InvalidData, err))?;
                        show(valid)?;
                    }
                    consumed += valid_up_to;
                    if let Some(invalid_bytes) = problem.error_len() {
                        show("�")?;
                        consumed += invalid_bytes;
                    } else {
                        break;
                    }
                }
            }
        }
        self.pending.drain(..consumed);
        Ok(())
    }

    pub fn finish(&self, truncated: bool, mut show: impl FnMut(&str) -> io::Result<()>) -> io::Result<()> {
        // A prefix cut by the byte cap is not malformed text produced by the learner.
        if !truncated && !self.pending.is_empty() {
            show(&String::from_utf8_lossy(&self.pending))?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn decode(chunks: &[&[u8]], truncated: bool) -> String {
        let mut decoder = ConsoleText::default();
        let mut output = String::new();
        let mut show = |text: &str| {
            output.push_str(text);
            Ok(())
        };
        for chunk in chunks {
            decoder.write(chunk, &mut show).unwrap();
        }
        decoder.finish(truncated, &mut show).unwrap();
        output
    }

    #[test]
    fn multibyte_output_survives_any_pipe_boundary() {
        let text = "Answer: café | اردو | 🙂\r\n";
        let bytes = text.as_bytes();
        for i in 0..=bytes.len() {
            assert_eq!(decode(&[&bytes[..i], &bytes[i..]], false), text);
        }
        let single_bytes: Vec<_> = bytes.chunks(1).collect();
        assert_eq!(decode(&single_bytes, false), text);
    }

    #[test]
    fn bad_utf8_keeps_valid_text_before_and_after() {
        assert_eq!(decode(&[b"ok \xf0\x9f", b"\xffZ\xc3", b"\xa9"], false), "ok ��Zé");
    }

    #[test]
    fn incomplete_utf8_at_end_differs_from_truncation() {
        let partial = &[&b"cap \xf0\x9f"[..]];
        assert_eq!(decode(partial, false), "cap �");
        assert_eq!(decode(partial, true), "cap ");
    }

    #[test]
    fn console_write_errors_are_propagated() {
        let mut decoder = ConsoleText::default();
        let err = decoder.write(b"text", |_| Err(io::ErrorKind::BrokenPipe.into())).unwrap_err();
        assert_eq!(err.kind(), io::ErrorKind::BrokenPipe);
    }
}
