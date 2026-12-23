// IBBusy.hush stand-in for the adapter tests (not a test file itself): st.n = the reads in flight under it right now — the real one
// shows no «بنحمّل…» pill while it is above zero — and st.hushes = how many times it was asked. A response function of the stub
// client records st.n when its read is answered: 0 = a read the pill would take for the member's own click.
export function fakeBusy() {
  const st = { n: 0, hushes: 0 };
  return { st, hush(p) { st.hushes += 1; st.n += 1; const off = () => { st.n -= 1; }; Promise.resolve(p).then(off, off); return p; } };
}
