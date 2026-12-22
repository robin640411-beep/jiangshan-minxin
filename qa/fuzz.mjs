import * as E from "../dist/engine.mjs";
let count = +process.argv[2] || 20;
for (let sc = 1; sc <= 3; sc++) {
  let ok = 0;
  for (let r = 1; r <= count; r++) {
    let s = E.createGame(sc, 0, r),
      a,
      x,
      n = r;
    try {
      while (!s.end && s.serial < 4000) {
        a = E.legalActions(s);
        x = a[(n = (Math.imul(n, 16807) + 71) >>> 0) % a.length];
        E.applyAction(s, x, true);
        if (!s.sw.every(Number.isFinite) || (s.report && !Number.isFinite(s.report.A + s.report.B)))
          throw Error("nan");
        let l = s.b.flatMap((b) => b.l);
        if (l.length != new Set(l).size) throw Error("dup " + l.find((a, i) => l.indexOf(a) != i));
        for (let b of s.b)
          if (b.n + b.g + b.u > 0 != !!b.s || b.n < 0 || b.g < 0 || b.u < 0)
            throw Error("sp " + JSON.stringify(b));
      }
      if (!s.end) throw Error("loop");
      ok++;
    } catch (e) {
      console.log(sc, r, s.t, s.r, x, s.q[0]?.k, s.log.slice(0, 3), e.stack.split("\n").slice(0, 3));
      break;
    }
  }
  console.log(sc, "OK", ok);
}
